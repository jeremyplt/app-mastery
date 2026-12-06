import assert from "node:assert/strict";
import { test } from "node:test";
import { partnerFromContract } from "../pipeline";
import { decideTax, POSITION, TAX } from "../rules";

const addr = { "Adresse postale": "3 rue d'Eupatoria", "Code postal": "75020", "Ville": "Paris", "Pays": "FRANCE" };
const make = (b: Record<string, string>) => partnerFromContract("Alban Asseko", "a@b.fr", b);
// Le taux qu'Odoo appliquera à la fiche créée (pays déjà résolu par Odoo).
const tax = (v: ReturnType<typeof make>, countryCode: string) => decideTax({ isCompany: v?.isCompany === true, countryCode, vat: v?.vat ?? null, hasResidenceProof: false });

test("fiche client : particulier", () => {
  assert.deepEqual(make({ ...addr, Statut: "Particulier" }), { name: "Alban Asseko", street: "3 rue d'Eupatoria", zip: "75020", city: "Paris", countryName: "FRANCE", email: "a@b.fr" });
});

test("fiche client : micro-entrepreneur de l'UE sans numéro de TVA = particulier, 17 %", () => {
  const v = make({ ...addr, Statut: "Société", "Dénomination sociale": "Asseko Alban", "N° de TVA": "aucun (franchise en base, art. 293 B du CGI)" });
  assert.equal(v?.isCompany, undefined);
  assert.equal(v?.name, "Alban Asseko");
  const t = tax(v, "FR");
  assert.ok(t.ok && t.rate === 0.17 && t.positionId === POSITION.EU_PRIVATE && t.taxId === TAX.S17);
});

test("fiche client : société de l'UE avec numéro de TVA = autoliquidation", () => {
  const v = make({ ...addr, Statut: "Société", "Dénomination sociale": "Studio SAS", "N° de TVA": "fr 12 345 678 901" });
  assert.deepEqual({ name: v?.name, isCompany: v?.isCompany, vat: v?.vat }, { name: "Studio SAS", isCompany: true, vat: "FR12345678901" });
  const t = tax(v, "FR");
  assert.ok(t.ok && t.rate === 0 && t.positionId === POSITION.EU_COMPANY);
});

test("fiche client : société luxembourgeoise et hors UE", () => {
  const lu = make({ ...addr, Pays: "Luxembourg", Statut: "Société", "Dénomination sociale": "Lux SARL", "N° de TVA": "LU12345678" });
  assert.deepEqual({ isCompany: lu?.isCompany, vat: lu?.vat, name: lu?.name }, { isCompany: true, vat: "LU12345678", name: "Lux SARL" });
  assert.ok(((t) => t.ok && t.rate === 0.17)(tax(lu, "LU")));
  const ch = make({ ...addr, Pays: "Suisse", Statut: "Société", "Dénomination sociale": "Swiss AG", "N° de TVA": "" });
  assert.deepEqual({ isCompany: ch?.isCompany, vat: ch?.vat }, { isCompany: true, vat: null });
  assert.ok(((t) => t.ok && t.rate === 0)(tax(ch, "CH")));
});

test("fiche client : infos insuffisantes = Jeremy s'en occupe", () => {
  assert.equal(make({ ...addr, Ville: "", Statut: "Particulier" }), null);
  assert.equal(make({ ...addr, Statut: "" }), null);
  assert.equal(make({ ...addr, Pays: "Atlantide", Statut: "Société" }), null);
});
