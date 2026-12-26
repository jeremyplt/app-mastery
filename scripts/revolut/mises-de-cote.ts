// Mises de côté TVA et Closers, pour le serveur Harness (lancé par
// scripts/revolut/mises-de-cote.sh, qui donne les secrets au seul processus).
//   virer            vire les lignes « a_faire » vers TVA et Closers, SEULEMENT
//                    en mode auto (sinon : aucun appel à Revolut) ;
//                    en mode manuel, pointe les virements de Jeremy arrivés
//                    sur les réserves BGL (lus dans Odoo, une fois par heure)
//   apercu <clé>     ce que la mise de côté d'une facture du job donnerait
//                    (clé invoice_automation, ex. line-151), sans rien écrire
//   etat             interrupteur et lignes par statut, sans rien écrire
// Variables : NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ; pour virer,
// REVOLUT_TRANSFER_API_KEY et REVOLUT_TRANSFER_SIGNING_KEY (clé limitée aux
// virements entre nos comptes, filtrée sur l'IP du serveur) ; BREVO_API_KEY
// pour l'alerte par email (facultatif, le fil Harness reçoit tout).
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { sendBuiltEmail } from "@/lib/emails/send";
import { adminAlert } from "@/lib/emails/ventes";
import { esc } from "@/lib/emails/layout";
import { computeSetAsides, digestSection, type DigestRow } from "@/lib/mises-de-cote/calcul";
import { installmentContext, readMode, reserveRows } from "@/lib/mises-de-cote/enregistrement";
import { BGL_MARK, RESERVE_JOURNALS, amountsToMove, coveredRows, parseSnapshot, type ReserveSnapshot, type Totals } from "@/lib/mises-de-cote/reserves";
import { luxDate } from "@/lib/revolut/rapprochement";
import { runTransfers, transferApi, type TransferDeps, type TransferRow } from "@/lib/revolut/virements";
import type { AutomationRow } from "@/lib/facturation/pipeline";

const [cmd, ...args] = process.argv.slice(2);
const print = (x: unknown) => console.log(JSON.stringify(x, null, 2));
const ALERT_EMAIL = "jeremypltpro@gmail.com";

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquante");
  return createClient(url, key);
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(`Supabase : ${r.error.message}`);
  return r.data;
}

// Fil Harness, comme le job de factures (adapters.ts notifyPort), sans tirer
// tout le module des factures.
async function feed(title: string, body: string, level: "warning" | "error", dedupe: string) {
  try {
    await promisify(execFile)("maxxing", ["feed", "post", title, "--body", body, "--level", level, "--source", "mises-de-cote", "--dedupe", dedupe, "--quiet"]);
  } catch {
    console.error(`[notification] ${level} ${title} : ${body}`);
  }
}

function realDeps(): TransferDeps {
  const sb = db();
  const now = () => new Date().toISOString();
  return {
    setting: () => readMode(sb),
    async pending() {
      const rows = check(await sb.from("set_asides").select("id, kind, target_account, amount, currency, status, reference, student_name, schedule_position, schedule_count, transfer_started_at, revolut_transfer_id").eq("status", "a_faire").is("cancelled_at", null).order("created_at"));
      return ((rows ?? []) as TransferRow[]).map((r) => ({ ...r, amount: Number(r.amount) }));
    },
    async transferredToday(day) {
      const since = new Date(Date.now() - 36 * 3_600_000).toISOString();
      const rows = check(await sb.from("set_asides").select("amount, transfer_started_at").gte("transfer_started_at", since));
      return Math.round((rows ?? []).filter((r) => luxDate(r.transfer_started_at as string) === day).reduce((s, r) => s + Number(r.amount), 0) * 100) / 100;
    },
    async claim(id) {
      const rows = check(await sb.from("set_asides").update({ transfer_started_at: now(), updated_at: now() }).eq("id", id).eq("status", "a_faire").is("transfer_started_at", null).select("id"));
      return (rows ?? []).length === 1;
    },
    async noteTransfer(id, transferId, state) {
      check(await sb.from("set_asides").update({ revolut_transfer_id: transferId, revolut_transfer_state: state, updated_at: now() }).eq("id", id));
    },
    async done(id, transferId, at) {
      check(await sb.from("set_asides").update({ status: "vire", revolut_transfer_id: transferId, revolut_transfer_state: "completed", transferred_at: at, last_error: null, updated_at: now() }).eq("id", id).eq("status", "a_faire"));
    },
    async noteError(id, error) {
      check(await sb.from("set_asides").update({ last_error: error.slice(0, 500), updated_at: now() }).eq("id", id));
    },
    async halt(reason) {
      const row = check(await sb.from("site_settings").select("value").eq("key", "set_asides_mode").maybeSingle());
      const value = { ...((row?.value as Record<string, unknown>) ?? { mode: "auto" }), halted: { at: now(), reason: reason.slice(0, 500) } };
      check(await sb.from("site_settings").upsert({ key: "set_asides_mode", value, updated_at: now() }));
    },
    async alert(title, lines) {
      await feed(title, lines.join("\n"), title.startsWith("🛑") ? "error" : "warning", `mises-de-cote-${title}-${luxDate(now())}`);
      if (process.env.BREVO_API_KEY) {
        const r = await sendBuiltEmail({ email: ALERT_EMAIL, name: "Jeremy" }, adminAlert(title, lines.map(esc), "mises-de-cote-alerte", { label: "Ouvrir les factures", href: "https://www.jeremypitault.com/admin/factures" }));
        if (!r.ok) console.error(`Alerte email non envoyée : ${r.error}`);
      }
    },
    // Alertes déjà envoyées, dans site_settings (un seul passage à la fois, verrou flock).
    async firstTime(key) {
      const row = check(await sb.from("site_settings").select("value").eq("key", "set_asides_alerts_sent").maybeSingle());
      const sent = (row?.value as Record<string, string> | null) ?? {};
      if (sent[key]) return false;
      const cutoff = new Date(Date.now() - 60 * 86_400_000).toISOString();
      const kept = Object.fromEntries(Object.entries(sent).filter(([, at]) => at >= cutoff));
      check(await sb.from("site_settings").upsert({ key: "set_asides_alerts_sent", value: { ...kept, [key]: now() }, updated_at: now() }));
      return true;
    },
    api: () => transferApi(process.env),
    today: () => luxDate(now()),
    now: () => new Date(),
  };
}

// Lecture seule : la mise de côté qu'une facture du job donnerait.
async function apercu(key: string) {
  const sb = db();
  const row = check(await sb.from("invoice_automation").select("invoice_key, state, plan, number, odoo_invoice_id").eq("invoice_key", key).maybeSingle()) as (AutomationRow & { state: string }) | null;
  if (!row) throw new Error(`Facture du job inconnue : ${key}`);
  const plan = row.plan;
  if (!plan.studentId || !plan.schedulePosition) return print({ cle: key, note: "pas d'élève ou d'échéance : rien à mettre de côté automatiquement" });
  const ctx = await installmentContext(sb, plan.studentId);
  if (!ctx) throw new Error("Élève introuvable");
  const setting = await readMode(sb);
  const { drafts, notes } = computeSetAsides({
    studentId: plan.studentId,
    studentName: ctx.name,
    position: plan.schedulePosition,
    count: ctx.count,
    invoice: { number: row.number, odooId: row.odoo_invoice_id, key, tax: Number(plan.expectedTax), currency: "EUR" },
    commission: ctx.commission,
    revolutTransactionId: null,
    source: "factures",
  });
  const status = setting.mode === "simulation" ? "simule" : "a_faire";
  const digest = digestSection(drafts.map((d, i): DigestRow => ({ id: String(i), kind: d.kind, amount: d.amount, status, student_name: d.student_name, schedule_position: d.schedule_position, schedule_count: d.schedule_count, invoice_number: d.invoice_number })));
  print({
    cle: key,
    etat_facture: row.state,
    interrupteur: setting,
    lignes: drafts.map((d) => ({ type: d.kind, compte: d.target_account, montant: d.amount, reference: d.reference, statut: setting.mode === "off" ? "(rien, mode off)" : status, detail: d.detail })),
    notes,
    point_du_jour: digest ? [digest.headline, ...digest.lines.map((l) => `• ${l}`)] : null,
  });
}

// Mode manuel : total des virements arrivés sur chaque réserve, lu dans Odoo,
// puis lignes couvertes marquées « vire ». Aucun virement n'est lancé.
async function pointer() {
  const sb = db();
  const setting = await readMode(sb);
  const last = check(await sb.from("site_settings").select("value").eq("key", "set_asides_reserves").maybeSingle());
  const before = parseSnapshot(last?.value);
  if (before && Date.now() - Date.parse(before.at) < 55 * 60_000) return { mode: "manuel", saute: `relu il y a moins d'une heure (${before.at})` };

  const { odooClient } = await import("@/lib/facturation/adapters");
  const { kw } = odooClient();
  const codes = Object.values(RESERVE_JOURNALS);
  const journals = await kw<{ id: number; code: string }[]>("account.journal", "search_read", [[["code", "in", codes]]], { fields: ["code"] });
  const credits: Totals = { tva: 0, closers: 0 };
  for (const account of ["tva", "closers"] as const) {
    const mine = journals.filter((j) => j.code === RESERVE_JOURNALS[account]);
    if (mine.length !== 1) throw new Error(`${mine.length} journal Odoo ${RESERVE_JOURNALS[account]} au lieu d'un`);
    const lines = await kw<{ amount: number }[]>("account.bank.statement.line", "search_read", [[["journal_id", "=", mine[0].id], ["amount", ">", 0]]], { fields: ["amount"] });
    credits[account] = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  }

  const { pending, matched } = await reserveRows(sb);
  const input = { baseline: setting.baseline, matched, pending, credits };
  const at = new Date().toISOString();
  const covered = coveredRows(input);
  for (const id of covered) {
    check(await sb.from("set_asides").update({ status: "vire", revolut_transfer_id: `${BGL_MARK}${at}`, revolut_transfer_state: "completed", transferred_at: at, last_error: null, updated_at: at }).eq("id", id).eq("status", "a_faire"));
  }
  const snapshot: ReserveSnapshot = { at, credits };
  check(await sb.from("site_settings").upsert({ key: "set_asides_reserves", value: snapshot, updated_at: at }));
  await surveillerBanques(kw);
  return { mode: "manuel", credits, pointees: covered.length, reste_a_virer: amountsToMove(input) };
}

// Sans synchro BGL, un élève qui a payé recevrait une relance : prévenir avant
// la fin de l'accès (90 à 180 jours) et dès qu'une connexion est coupée.
async function surveillerBanques(kw: <T>(model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>) => Promise<T>) {
  const deps = realDeps();
  const links = await kw<{ id: number; name: string; state: string; expiring_synchronization_date: string | false }[]>("account.online.link", "search_read", [[]], { fields: ["name", "state", "expiring_synchronization_date"] });
  for (const l of links) {
    const days = l.expiring_synchronization_date ? Math.floor((Date.parse(l.expiring_synchronization_date) - Date.now()) / 86_400_000) : null;
    if (l.state === "connected" && (days === null || days > 10)) continue;
    const why = l.state !== "connected" ? "la connexion est coupée" : `l'accès expire dans ${Math.max(0, days as number)} jours`;
    const slot = l.state !== "connected" ? `coupee-${deps.today()}` : `expire-${l.expiring_synchronization_date}`;
    if (await deps.firstTime(`banque-${l.id}-${slot}`)) await deps.alert(`🏦 ${l.name} dans Odoo : à reconnecter`, [`${l.name} : ${why}. Sans elle, les paiements des élèves ne sont plus vus.`, "Odoo > Comptabilité > tableau de bord > Reconnecter."]);
  }
}

async function etat() {
  const sb = db();
  const rows = check(await sb.from("set_asides").select("status, kind, amount, last_error"));
  const parts: Record<string, { lignes: number; montant: number }> = {};
  for (const r of rows ?? []) {
    const k = `${r.status} ${r.kind}`;
    parts[k] = { lignes: (parts[k]?.lignes ?? 0) + 1, montant: Math.round(((parts[k]?.montant ?? 0) + Number(r.amount)) * 100) / 100 };
  }
  print({ interrupteur: await readMode(sb), lignes: parts, erreurs: (rows ?? []).filter((r) => r.last_error).length });
}

async function main() {
  switch (cmd) {
    case "virer":
      if ((await readMode(db())).mode === "manuel") return print(await pointer());
      return print(await runTransfers(realDeps()));
    case "apercu":
      if (!args[0]) throw new Error("Usage : apercu <clé de facture du job>");
      return apercu(args[0]);
    case "etat":
      return etat();
    default:
      throw new Error("Commande inconnue : virer, apercu <clé>, etat");
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
