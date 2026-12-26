import assert from "node:assert/strict";
import { test } from "node:test";
import { enoughPaidForSkool } from "../skool-seuil";

const plan = (...p: [number, boolean][]) => p.map(([amount, paid]) => ({ amount, paid }));

test("dépôt de garantie de 300 € : pas de Skool", () => {
  assert.equal(enoughPaidForSkool(plan([300, true], [700, false], [1000, false], [1000, false])), false);
});

test("300 + 700 = 1 000 € encaissés : Skool", () => {
  assert.equal(enoughPaidForSkool(plan([300, true], [700, true], [1000, false], [1000, false])), true);
});

test("999,99 € non, 1 000 € oui, paiement en une fois oui", () => {
  assert.equal(enoughPaidForSkool(plan([999.99, true], [2000, false])), false);
  assert.equal(enoughPaidForSkool(plan([1000, true], [2000, false])), true);
  assert.equal(enoughPaidForSkool(plan([2500, true])), true);
});

test("rien d'encaissé : non ; petite vente payée en entier : oui", () => {
  assert.equal(enoughPaidForSkool([]), false);
  assert.equal(enoughPaidForSkool(plan([3000, false])), false);
  assert.equal(enoughPaidForSkool(plan([500, true])), true);
});
