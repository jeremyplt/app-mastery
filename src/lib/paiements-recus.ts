// Virements reçus sur Revolut mais pas cochés tout seuls (montant différent,
// dollars...) : Jeremy doit trancher. En attendant, l'échéance n'est pas « en
// retard » et le client ne reçoit aucune relance. Calculs purs, sans base.

export type AlertedTransaction = { student_id: string | null; schedule_position: number | null; amount: number | string | null; currency: string | null };

export type ReceivedPayment = { amount: number; currency: string };

// Clé : "<id élève>:<position de l'échéance>".
export type ReceivedMap = Map<string, ReceivedPayment>;

export const receivedKey = (studentId: string, position: number) => `${studentId}:${position}`;

export function receivedMap(rows: AlertedTransaction[]): ReceivedMap {
  const out: ReceivedMap = new Map();
  for (const r of rows) {
    if (!r.student_id || !r.schedule_position) continue;
    out.set(receivedKey(r.student_id, r.schedule_position), { amount: Number(r.amount ?? 0), currency: r.currency ?? "EUR" });
  }
  return out;
}

// Position d'un paiement saisi à la main sur la fiche élève, comptée comme
// loadStudents (lib/facturation/crm) : dans l'ordre de la fiche, sans les
// lignes incomplètes. 0 si la ligne est incomplète.
export function manualPosition<T extends { date: string; amount: number | null }>(payments: T[], payment: T): number {
  return payments.filter((p) => p.date && p.amount).indexOf(payment) + 1;
}
