import assert from "node:assert/strict";
import { test } from "node:test";
import { isOnboarding, studentTodos, todoScore, unansweredSince, upcomingKickoffs, type TodoStudent } from "../student-todo";

const now = new Date("2026-12-02T09:00:00Z");

const base: TodoStudent = {
  archived: false,
  start_date: "2026-12-02",
  last_contact_at: null,
  whatsapp_threads: [],
  kickoff: false,
  kickoff_call_at: null,
  skool_invited_at: null,
  questionnaire_sent_at: null,
  questionnaire_answered_at: null,
  sales: { contract_status: "completed", contract_submission_id: "1", skool_invited_at: null },
};
const keys = (s: TodoStudent, late = false) => studentTodos(s, { latePayment: late }, now).map((t) => t.key);

test("nouvel élève sans rien : jamais contacté, kick-off, Skool, questionnaire", () => {
  assert.deepEqual(keys(base), ["never_contacted", "kickoff", "skool", "questionnaire"]);
});

test("élève bien lancé : plus rien à faire", () => {
  const s: TodoStudent = {
    ...base,
    kickoff: true,
    kickoff_call_at: "2026-12-03T15:00:00Z",
    last_contact_at: "2026-12-01T20:00:00Z",
    questionnaire_sent_at: "2026-12-01T10:00:00Z",
    questionnaire_answered_at: "2026-12-01T12:00:00Z",
    sales: { ...base.sales!, skool_invited_at: "2026-12-01T10:00:00Z" },
    whatsapp_threads: [{ last_inbound_at: "2026-12-01T20:00:00Z", last_outbound_at: "2026-12-01T21:00:00Z" }],
  };
  assert.deepEqual(keys(s), []);
});

test("Skool : seulement une fois l'accompagnement commencé", () => {
  assert.ok(!keys({ ...base, start_date: "2026-12-10" }).includes("skool"));
  assert.ok(!keys({ ...base, sales: null }).includes("skool"));
});

test("contrat pas envoyé / pas signé", () => {
  const s = (id: string | null) => studentTodos({ ...base, sales: { contract_status: "pending", contract_submission_id: id, skool_invited_at: "x" } }, {}, now);
  assert.equal(s(null).find((t) => t.key === "contract")?.label, "Contrat pas envoyé");
  assert.equal(s("12").find((t) => t.key === "contract")?.label, "Contrat pas encore signé");
});

test("questionnaire : pas relancé pour un ancien élève déjà lancé", () => {
  const old: TodoStudent = { ...base, start_date: "2026-10-01", kickoff: true, last_contact_at: "2026-11-30T10:00:00Z", sales: null };
  assert.deepEqual(keys(old), []);
  assert.equal(isOnboarding(old, now), false);
  const sent = studentTodos({ ...base, questionnaire_sent_at: "2026-11-30T10:00:00Z" }, {}, now).find((t) => t.key === "questionnaire");
  assert.equal(sent?.label, "Questionnaire pas rempli (envoyé il y a 2 jours)");
});

test("WhatsApp : message de l'élève plus récent que la réponse", () => {
  assert.equal(unansweredSince([{ last_inbound_at: "2026-12-01T22:14:00Z", last_outbound_at: "2026-12-01T21:11:00Z" }]), "2026-12-01T22:14:00Z");
  assert.equal(unansweredSince([{ last_inbound_at: "2026-12-01T20:00:00Z", last_outbound_at: "2026-12-01T21:11:00Z" }]), null);
  assert.equal(unansweredSince([{ last_inbound_at: "2026-12-01T20:00:00Z", last_outbound_at: null }]), "2026-12-01T20:00:00Z");
  assert.equal(unansweredSince([]), null);
  // Marqué « Traité » après le message : rien à faire.
  assert.equal(unansweredSince([{ last_inbound_at: "2026-12-01T20:00:00Z", last_outbound_at: null, handled_at: "2026-12-01T21:00:00Z" }]), null);
  // L'IA a jugé qu'un pouce n'appelle pas de réponse.
  assert.equal(unansweredSince([{ last_inbound_at: "2026-12-01T20:00:00Z", last_outbound_at: null, needs_reply: false, summarized_through: "2026-12-01T20:00:00Z" }]), null);
  // Nouveau message après ce résumé : à nouveau en attente.
  assert.equal(unansweredSince([{ last_inbound_at: "2026-12-01T22:00:00Z", last_outbound_at: null, needs_reply: false, summarized_through: "2026-12-01T20:00:00Z" }]), "2026-12-01T22:00:00Z");
  const t = studentTodos({ ...base, whatsapp_threads: [{ last_inbound_at: "2026-12-01T22:14:00Z", last_outbound_at: null }] }, {}, now);
  assert.equal(t.find((x) => x.key === "reply")?.label, "A écrit sur WhatsApp hier, sans réponse");
  assert.ok(!t.some((x) => x.key === "never_contacted"));
  // Au-delà de 3 jours : plus signalé.
  assert.ok(!keys({ ...base, whatsapp_threads: [{ last_inbound_at: "2026-11-28T10:00:00Z", last_outbound_at: null }] }).includes("reply"));
});

test("archivé : rien ; paiement en retard compté", () => {
  assert.deepEqual(keys({ ...base, archived: true }), []);
  assert.ok(keys(base, true).includes("late_payment"));
});

test("tri et kick-offs à venir", () => {
  assert.ok(todoScore(studentTodos(base, {}, now)) > todoScore([{ key: "reply", label: "", tone: "blue" }]));
  const list = [
    { ...base, kickoff_call_at: "2026-12-10T13:00:00Z" },
    { ...base, kickoff_call_at: "2026-12-03T13:00:00Z" },
    { ...base, kickoff_call_at: "2026-11-20T13:00:00Z" },
  ];
  assert.deepEqual(upcomingKickoffs(list, now).map((s) => s.kickoff_call_at), ["2026-12-03T13:00:00Z", "2026-12-10T13:00:00Z"]);
});
