import assert from "node:assert/strict";
import { test } from "node:test";
import { billedWithoutVat } from "../residence-rules";
import { studentCommission } from "../mises-de-cote/calcul";

test("facturé hors taxe : particulier ou société hors UE, société de l'UE avec numéro de TVA", () => {
  assert.equal(billedWithoutVat({ Statut: "Particulier", Pays: "canada" }), true);
  assert.equal(billedWithoutVat({ Statut: "Particulier", Pays: "Maroc" }), true);
  assert.equal(billedWithoutVat({ Statut: "Société", Pays: "Suisse" }), true);
  assert.equal(billedWithoutVat({ Statut: "Société", Pays: "France", "N° de TVA": "FR12345678901" }), true);
});

test("avec TVA : particulier de l'UE, société luxembourgeoise, société de l'UE sans numéro, pays inconnu", () => {
  assert.equal(billedWithoutVat({ Statut: "Particulier", Pays: "France" }), false);
  assert.equal(billedWithoutVat({ Statut: "Société", Pays: "Luxembourg", "N° de TVA": "LU12345678" }), false);
  assert.equal(billedWithoutVat({ Statut: "Société", Pays: "Belgique" }), false);
  assert.equal(billedWithoutVat({ Statut: "Particulier", Pays: "Monaco" }), false);
  assert.equal(billedWithoutVat(null), false);
});

test("société de l'UE dont le champ TVA n'est pas un vrai numéro : avec TVA", () => {
  // Cas d'Alban (30/11/2026) : micro-entrepreneur en franchise en base.
  const micro = { Statut: "Société", Pays: "FRANCE", "N° de TVA": "aucun (franchise en base, art. 293 B du CGI)" };
  assert.equal(billedWithoutVat(micro), false);
  assert.equal(billedWithoutVat({ ...micro, "N° de TVA": "néant" }), false);
  assert.equal(billedWithoutVat({ ...micro, "N° de TVA": "898 944 541" }), false); // SIREN, pas un n° de TVA
  assert.equal(billedWithoutVat({ ...micro, "N° de TVA": "FR 12 898944541" }), true);
  assert.equal(billedWithoutVat({ Statut: "Société", Pays: "Belgique", "N° de TVA": "BE0123.456.789" }), true);
  assert.equal(billedWithoutVat({ Statut: "Société", Pays: "Grèce", "N° de TVA": "EL123456789" }), true);
});

test("mise de côté : sans montant enregistré, la commission suit la base de la vente", () => {
  const base = { closer_email: "c@x.fr", commission_amount: null, commission_rate: 20, commission_cancelled_at: null, total_amount: 3000, contract_status: "completed" };
  assert.equal(studentCommission(base, []).total, 512.82);
  assert.equal(studentCommission({ ...base, commission_sans_tva: true }, []).total, 600);
});
