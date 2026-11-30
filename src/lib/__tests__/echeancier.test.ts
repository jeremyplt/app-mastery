import assert from "node:assert/strict";
import { test } from "node:test";
import { paidMoved, scheduleOrder, type ScheduleRow } from "../echeancier";

const row = (id: string, position: number, due_date: string, amount: number, paid = false): ScheduleRow => ({ id, position, due_date, amount, paid });

test("les échéances se rangent par date, puis par numéro à date égale", () => {
  const out = scheduleOrder([row("c", 3, "2027-01-28", 1000), row("a", 1, "2026-11-28", 300), row("b", 2, "2026-11-28", 700)]);
  assert.deepEqual(out.map((r) => r.id), ["a", "b", "c"]);
});

test("ajouter une échéance après un acompte payé est accepté", () => {
  // Cas de Jonathan : 300 payés le 28/11, puis 700, 1000, 1000.
  const rows = [row("a", 1, "2026-11-28", 300, true), row("c", 2, "2026-12-28", 1000), row("d", 3, "2027-01-28", 1000), row("new", 4, "2026-12-10", 700)];
  assert.equal(paidMoved(rows), null);
});

test("une modification qui ferait changer de numéro une échéance payée est refusée", () => {
  const rows = [row("a", 1, "2026-11-28", 1000, true), row("new", 2, "2026-11-01", 300)];
  assert.match(paidMoved(rows) ?? "", /déjà payée/);
});

test("des échéances non payées peuvent changer d'ordre librement", () => {
  assert.equal(paidMoved([row("a", 1, "2027-02-01", 1000), row("b", 2, "2026-12-01", 1000)]), null);
});
