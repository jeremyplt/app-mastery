import { euros, type ModeSetting, type SetAsideKind, type TargetAccount } from "./calcul";

// Mode « manuel » : les réserves TVA et Closers sont deux comptes BGL. BGL ne
// permet pas de virer par API : le système calcule, Jeremy vire une fois par
// semaine, et le serveur vérifie l'arrivée de l'argent dans Odoo (journaux
// reliés aux deux comptes). Fonctions pures.
//
// Tout part d'un seul compte, par réserve :
//   attendu = stock de départ (repris de Revolut) + mises de côté déjà pointées
//             + mises de côté à faire
//   à virer = attendu − total des virements arrivés sur la réserve
// Un virement en retard, partiel, arrondi ou groupé est donc toujours bien
// compté. Les sorties (closers payés, TVA reversée) ne comptent pas.

// Codes des journaux Odoo des deux réserves.
export const RESERVE_JOURNALS: Record<TargetAccount, string> = { tva: "RTVA", closers: "RCLO" };
// Repères des deux comptes dans l'espace BGL, qui ne permet pas de les renommer.
const RESERVE_HINTS: Record<TargetAccount, string> = {
  tva: "TVA : 1re ligne chez BGL, compte qui finit par 0000.",
  closers: "Closers : 2e ligne chez BGL, compte qui finit par 4000.",
};
// Marque des lignes pointées ici (colonne revolut_transfer_id, faite pour l'API Revolut).
export const BGL_MARK = "bgl-";

const cents = (n: number) => Math.round(Number(n) * 100);

export type Totals = Record<TargetAccount, number>;
// Photo des réserves, écrite par le serveur dans site_settings « set_asides_reserves ».
export type ReserveSnapshot = { at: string; credits: Totals };
export type ReserveRow = { id: string; kind: SetAsideKind; target_account: TargetAccount; amount: number };

export function parseSnapshot(value: unknown): ReserveSnapshot | null {
  const v = (value && typeof value === "object" ? value : {}) as { at?: unknown; credits?: Partial<Record<TargetAccount, unknown>> };
  const tva = Number(v.credits?.tva ?? NaN);
  const closers = Number(v.credits?.closers ?? NaN);
  if (typeof v.at !== "string" || Number.isNaN(Date.parse(v.at)) || !Number.isFinite(tva) || !Number.isFinite(closers)) return null;
  return { at: v.at, credits: { tva, closers } };
}

// Ce qu'il reste à virer sur chaque réserve. Jamais négatif.
export function amountsToMove(input: { baseline: Totals; matched: Totals; pending: ReserveRow[]; credits: Totals }): Totals {
  const due = (account: TargetAccount) => {
    const pending = input.pending.filter((r) => r.target_account === account).reduce((s, r) => s + cents(r.amount), 0);
    return Math.max(0, cents(input.baseline[account]) + cents(input.matched[account]) + pending - cents(input.credits[account])) / 100;
  };
  return { tva: due("tva"), closers: due("closers") };
}

// Lignes couvertes par l'argent arrivé, les plus anciennes d'abord (pending est
// trié). On s'arrête à la première ligne pas couverte en entier.
export function coveredRows(input: { baseline: Totals; matched: Totals; pending: ReserveRow[]; credits: Totals }): string[] {
  const out: string[] = [];
  for (const account of ["tva", "closers"] as const) {
    let left = cents(input.credits[account]) - cents(input.baseline[account]) - cents(input.matched[account]);
    for (const r of input.pending) {
      if (r.target_account !== account) continue;
      if (cents(r.amount) > left) break;
      left -= cents(r.amount);
      out.push(r.id);
    }
  }
  return out;
}

const STALE_MS = 36 * 3_600_000;

// Section du point du jour : le lundi, les montants à virer ; le jeudi, un
// rappel s'il en manque. Rien les autres jours, ni quand tout est viré.
export function weeklySection(input: { weekday: string; setting: ModeSetting; snapshot: ReserveSnapshot | null; matched: Totals; pending: ReserveRow[]; now: Date }): { headline: string; lines: string[] } | null {
  const monday = input.weekday === "Mon";
  if (input.setting.mode !== "manuel" || (!monday && input.weekday !== "Thu")) return null;
  if (!input.snapshot || input.now.getTime() - Date.parse(input.snapshot.at) > STALE_MS) {
    return { headline: "Mises de côté : montants à virer non calculés", lines: ["Les comptes TVA et Closers n'ont pas été relus dans Odoo depuis plus d'un jour et demi. Ne vire rien avant vérification."] };
  }
  const due = amountsToMove({ baseline: input.setting.baseline, matched: input.matched, pending: input.pending, credits: input.snapshot.credits });
  const parts = [due.tva > 0 ? `${euros(due.tva)} vers TVA` : null, due.closers > 0 ? `${euros(due.closers)} vers Closers` : null].filter(Boolean);
  if (!parts.length) return null;
  return {
    headline: monday ? `À virer chez BGL cette semaine : ${parts.join(" et ")}` : `Mises de côté pas encore arrivées chez BGL : ${parts.join(" et ")}`,
    lines: [
      ...(["tva", "closers"] as const).filter((account) => due[account] > 0).map((account) => RESERVE_HINTS[account]),
      monday ? "Depuis ton compte BGL principal (3e ligne, finit par 5000). Les virements sont reconnus tout seuls une fois visibles dans Odoo." : "Si tu as viré hier ou aujourd'hui, ignore ce rappel : la banque met un peu de temps à remonter dans Odoo.",
    ],
  };
}
