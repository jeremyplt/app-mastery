import assert from "node:assert/strict";
import { test } from "node:test";
import { manualPosition, receivedKey, receivedMap } from "../paiements-recus";

test("virement signalé : retrouvé par élève et échéance", () => {
  const m = receivedMap([{ student_id: "a", schedule_position: 2, amount: "900.00", currency: "EUR" }]);
  assert.deepEqual(m.get(receivedKey("a", 2)), { amount: 900, currency: "EUR" });
  assert.equal(m.has(receivedKey("a", 1)), false);
  assert.equal(m.has(receivedKey("b", 2)), false);
});

test("virement sans élève ou sans échéance : ne bloque aucune relance", () => {
  assert.equal(receivedMap([{ student_id: null, schedule_position: 1, amount: 1, currency: "EUR" }, { student_id: "a", schedule_position: null, amount: 1, currency: "EUR" }]).size, 0);
});

test("position d'un paiement saisi à la main : lignes incomplètes sautées", () => {
  const p = [{ date: "2026-10-01", amount: 500 }, { date: "2026-11-01", amount: null }, { date: "2026-12-01", amount: 500 }];
  assert.deepEqual(p.map((x) => manualPosition(p, x)), [1, 0, 2]);
});
