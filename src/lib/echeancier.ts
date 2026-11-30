// Échéancier d'une vente : les numéros suivent l'ordre des dates. Une échéance
// déjà payée garde son numéro (factures et mises de côté s'appuient dessus) :
// une modification qui le changerait est refusée.
export type ScheduleRow = { id: string; position: number; due_date: string; amount: number; paid: boolean };

export function scheduleOrder(rows: ScheduleRow[]): ScheduleRow[] {
  return [...rows].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.position - b.position);
}

export function paidMoved(rows: ScheduleRow[]): string | null {
  const moved = scheduleOrder(rows).find((r, i) => r.paid && r.position !== i + 1);
  return moved ? "Une échéance déjà payée changerait de numéro : décoche-la d'abord, ou garde l'ordre des dates." : null;
}
