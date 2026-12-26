import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMode, type ModeSetting } from "../mises-de-cote/calcul";
import { recordSetAsides, type NewSetAside } from "../mises-de-cote/enregistrement";
import { amountsToMove, coveredRows, parseSnapshot, weeklySection, type ReserveRow } from "../mises-de-cote/reserves";
import { classifyLine } from "../facturation/match";

// Élèves et montants fictifs : 145,30 € de TVA et 170,94 € de closer par mensualité.
const ZERO = { tva: 0, closers: 0 };
const tva = (id: string, amount = 145.3): ReserveRow => ({ id, kind: "tva", target_account: "tva", amount });
const closer = (id: string, amount = 170.94): ReserveRow => ({ id, kind: "closer", target_account: "closers", amount });
const MANUEL: ModeSetting = { mode: "manuel", since: null, halted: null, baseline: { tva: 6000, closers: 5000 } };
const base = { baseline: MANUEL.baseline, matched: ZERO, pending: [tva("a"), closer("b"), tva("c")] };

test("interrupteur : mode manuel et stock de départ lus, valeurs douteuses à zéro", () => {
  assert.equal(parseMode({ mode: "manuel" }).mode, "manuel");
  assert.deepEqual(parseMode({ mode: "manuel", baseline: { tva: "6037.21", closers: 5407.26 } }).baseline, { tva: 6037.21, closers: 5407.26 });
  assert.deepEqual(parseMode({ mode: "manuel", baseline: { tva: -5, closers: "x" } }).baseline, ZERO);
});

test("mode manuel : la mise de côté est enregistrée « a_faire »", async () => {
  const rows: NewSetAside[] = [];
  await recordSetAsides({ mode: async () => MANUEL, insert: async (r) => (rows.push(...r), r.length) }, {
    studentId: "s", studentName: "Alice Martinez", position: 1, count: 3,
    invoice: { number: "V", odooId: 1, key: "k", tax: 145.3, currency: "EUR" },
    commission: { total: 512.82, sources: ["vente"] }, revolutTransactionId: null, source: "factures",
  });
  assert.deepEqual(rows.map((r) => [r.kind, r.status]), [["tva", "a_faire"], ["closer", "a_faire"]]);
});

test("stock de départ arrivé : il reste exactement les nouvelles mises de côté", () => {
  const credits = { tva: 6000, closers: 5000 };
  assert.deepEqual(amountsToMove({ ...base, credits }), { tva: 290.6, closers: 170.94 });
  assert.deepEqual(coveredRows({ ...base, credits }), []);
});

test("stock pas encore viré : il est réclamé avec le reste, et ne couvre aucune ligne", () => {
  assert.deepEqual(amountsToMove({ ...base, credits: ZERO }), { tva: 6290.6, closers: 5170.94 });
  assert.deepEqual(coveredRows({ ...base, credits: { tva: 290.6, closers: 170.94 } }), []);
});

test("virement exact : toutes les lignes pointées, plus rien à virer", () => {
  const credits = { tva: 6290.6, closers: 5170.94 };
  assert.deepEqual(coveredRows({ ...base, credits }), ["a", "c", "b"]);
  assert.deepEqual(amountsToMove({ ...base, credits }), ZERO);
});

test("une fois pointées, les lignes ne sont pas recomptées", () => {
  const credits = { tva: 6290.6, closers: 5170.94 };
  const after = { baseline: MANUEL.baseline, matched: { tva: 290.6, closers: 170.94 }, pending: [tva("d")], credits };
  assert.deepEqual(amountsToMove(after), { tva: 145.3, closers: 0 });
  assert.deepEqual(coveredRows(after), []);
});

test("virement partiel ou arrondi : le reste ou le trop-perçu passe à la semaine suivante", () => {
  const partial = { ...base, credits: { tva: 6200, closers: 5000 } };
  assert.deepEqual(coveredRows(partial), ["a"]);
  assert.equal(amountsToMove(partial).tva, 90.6);
  const over = { ...base, pending: [tva("a"), tva("b")], credits: { tva: 6300, closers: 5000 } };
  assert.deepEqual(coveredRows(over), ["a", "b"]);
  assert.deepEqual(amountsToMove({ ...over, matched: { tva: 290.6, closers: 0 }, pending: [tva("z")] }), { tva: 135.9, closers: 0 });
});

const now = new Date("2026-12-28T08:00:00Z");
const section = (weekday: string, over: Partial<Parameters<typeof weeklySection>[0]> = {}) =>
  weeklySection({ weekday, setting: MANUEL, snapshot: { at: "2026-12-28T07:30:00Z", credits: { tva: 6000, closers: 5000 } }, matched: ZERO, pending: base.pending, now, ...over });

test("point du jour : montants le lundi, rappel le jeudi, rien les autres jours", () => {
  assert.match(section("Mon")?.headline ?? "", /^À virer chez BGL cette semaine : 290,60.€ vers TVA et 170,94.€ vers Closers$/);
  assert.match(section("Thu")?.headline ?? "", /pas encore arrivées/);
  for (const d of ["Tue", "Wed", "Fri", "Sat", "Sun"]) assert.equal(section(d), null);
  assert.equal(section("Mon", { pending: [] }), null);
  assert.equal(section("Mon", { setting: { ...MANUEL, mode: "auto" } }), null);
  assert.doesNotMatch(section("Mon", { pending: [tva("a")] })?.headline ?? "", /Closers/);
});

test("point du jour : repère BGL de chaque réserve à virer, et seulement celles-là", () => {
  for (const d of ["Mon", "Thu"]) {
    const both = section(d)?.lines.join("\n") ?? "";
    assert.match(both, /^TVA : .*0000/m);
    assert.match(both, /^Closers : .*4000/m);
    assert.doesNotMatch(section(d, { pending: [tva("a")] })?.lines.join("\n") ?? "", /Closers :/);
  }
});

test("lecture Odoo absente ou trop vieille : aucun montant annoncé", () => {
  assert.match(section("Mon", { snapshot: null })?.headline ?? "", /non calculés/);
  assert.match(section("Mon", { snapshot: { at: "2026-12-26T08:00:00Z", credits: ZERO } })?.headline ?? "", /non calculés/);
  assert.equal(parseSnapshot({ at: "2026-12-28T07:30:00Z", credits: { tva: 1 } }), null);
});

test("virement entre nos banques ignoré, élève qui cite notre nom gardé", () => {
  const line = (partner_name: string, payment_ref = "Virement") => classifyLine({ id: 1, date: "2026-12-28", amount: 1000, payment_ref, partner_name }).kind;
  for (const n of ["SDG STUDIO", "SDG STUDIO SARL-S", "SDG STUDIO S.à r.l.-S", "Pitault Media SARL-S"]) assert.equal(line(n), "ignore", n);
  assert.equal(line("Alice Martinez", "SDG STUDIO App Mastery Alice 2/3"), "client");
  assert.equal(line("SDG STUDIO Alice Martinez"), "client");
});
