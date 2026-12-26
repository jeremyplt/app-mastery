// Quand ouvrir le Skool (règle de Jeremy, 26/12/2026) : à partir de 1 000
// encaissés, dans la devise de la vente. Un premier versement de 300 € est un
// dépôt de garantie : il compte dans le total mais n'ouvre rien à lui seul.
// Une vente de moins de 1 000 s'ouvre une fois payée en entier.
export const SKOOL_MIN_PAID = 1000;

type Payment = { amount: number | string; paid: boolean };

const sum = (list: Payment[]) => Math.round(list.reduce((t, p) => t + Number(p.amount), 0) * 100) / 100;

export function paidTotal(payments: Payment[]): number {
  return sum(payments.filter((p) => p.paid));
}

export function enoughPaidForSkool(payments: Payment[]): boolean {
  const paid = paidTotal(payments);
  return paid > 0 && paid >= Math.min(SKOOL_MIN_PAID, sum(payments));
}
