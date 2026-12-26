import assert from "node:assert/strict";
import { test } from "node:test";
import { contractHtml, dateLongue, enLettres, prixChiffresLettres, prixLettresChiffres } from "../contrat";

// Texte lisible du contrat généré (sans balises ni espaces insécables).
function text(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/ /g, " ")
    .replace(/\s+/g, " ");
}

const today = "2026-12-16";

test("nombres en lettres", () => {
  assert.equal(enLettres(1000), "mille");
  assert.equal(enLettres(2500), "deux mille cinq cents");
  assert.equal(enLettres(3000), "trois mille");
  assert.equal(enLettres(4000), "quatre mille");
  assert.equal(enLettres(1333), "mille trois cent trente-trois");
  assert.equal(enLettres(80), "quatre-vingts");
  assert.equal(enLettres(80_000), "quatre-vingt mille");
  assert.equal(enLettres(200_000), "deux cent mille");
  assert.equal(enLettres(71), "soixante et onze");
  assert.equal(enLettres(91), "quatre-vingt-onze");
  assert.equal(enLettres(21), "vingt et un");
});

test("prix en chiffres et en lettres", () => {
  assert.equal(prixChiffresLettres(4000).replace(/ /g, " "), "4 000 euros (quatre mille euros)");
  assert.equal(prixLettresChiffres(1000).replace(/ /g, " "), "mille (1 000) euros");
  assert.equal(
    prixLettresChiffres(1333.34).replace(/ /g, " "),
    "mille trois cent trente-trois euros et trente-quatre centimes (1 333,34 euros)",
  );
  assert.equal(dateLongue("2027-01-05"), "5 janvier 2027");
  assert.equal(dateLongue("2027-02-01"), "1er février 2027");
});

test("1 fois payé à la signature : texte du contrat comptant", () => {
  const { title, html } = contractHtml({ fullName: "A B", payments: [{ amount: 3000, due_date: today }], startDate: "2027-01-05", today });
  const t = text(html);
  assert.equal(title.replace(/ /g, " "), "Contrat App Mastery – 3 000 € en 1 fois");
  assert.match(t, /Le prix de la prestation est de 3 000 euros \(trois mille euros\) toutes taxes comprises/);
  assert.match(t, /payable comptant, en une seule fois, à la signature du présent contrat/);
  assert.doesNotMatch(t, /PARTIE III/);
  assert.match(t, /Article 29 – Droit applicable/);
  assert.match(t, /\(i\) défaut de paiement du prix/);
});

test("1 fois à 4 000 € payé plus tard : la date convenue est dans le contrat", () => {
  const t = text(contractHtml({ fullName: "Dimitri Borghesi", payments: [{ amount: 4000, due_date: "2027-01-05" }], startDate: "2027-01-05", today }).html);
  assert.match(t, /4 000 euros \(quatre mille euros\) toutes taxes comprises/);
  assert.match(t, /payable en une seule fois, au plus tard le 5 janvier 2027/);
});

test("2 fois inégales : première et seconde, Partie III avec les vraies dates", () => {
  const { html: h } = contractHtml({
    fullName: "A B",
    payments: [{ amount: 1000, due_date: today }, { amount: 2000, due_date: "2027-02-05" }],
    startDate: null,
    today,
  });
  const t = text(h);
  assert.match(t, /payable en deux \(2\) échéances, la première de mille \(1 000\) euros et la seconde de deux mille \(2 000\) euros, selon l'échéancier/);
  assert.match(t, /Paiement en deux échéances/);
  assert.match(t, /1ère échéance À la signature 1 000 €/);
  assert.match(t, /2ème échéance 5 février 2027 2 000 €/);
  assert.match(t, /somme totale de 3 000 euros \(trois mille euros\)/);
  assert.match(t, /Article 38 – Droit applicable/);
  assert.match(t, /Date de Début de la mission : à la date de signature du présent contrat/);
  assert.doesNotMatch(h, /name="Date de début"/);
});

test("3 fois égales : « chacune » et clauses d'échéancier", () => {
  const { html: h } = contractHtml({
    fullName: "A B",
    payments: [
      { amount: 1000, due_date: today },
      { amount: 1000, due_date: "2027-02-05" },
      { amount: 1000, due_date: "2027-03-05" },
    ],
    startDate: "2027-01-05",
    today,
  });
  const t = text(h);
  assert.match(t, /en trois \(3\) échéances de mille \(1 000\) euros chacune/);
  assert.match(t, /Les échéances restent intégralement dues nonobstant tout abandon/);
  assert.match(t, /\(i\) impayé non régularisé dans les conditions de l'échéancier de paiement/);
  assert.match(t, /en ce compris la totalité des échéances prévues à la Partie III,/);
  assert.match(h, /name="Date de début"/);
  assert.match(h, /condition="Statut:Société"/);
});

test("échéancier vide ou invalide refusé", () => {
  assert.throws(() => contractHtml({ fullName: "A", payments: [], today }));
  assert.throws(() => contractHtml({ fullName: "A", payments: [{ amount: 0, due_date: today }], today }));
});

test("signature manuscrite de Jeremy dans la case du Prestataire", () => {
  const { html } = contractHtml({ fullName: "A B", payments: [{ amount: 3000, due_date: today }], today });
  const prestataire = html.match(/<td><p><b>Le Prestataire<\/b>[\s\S]*?<\/td>/)?.[0] ?? "";
  assert.match(prestataire, /<img class="sig" src="data:image\/png;base64,[A-Za-z0-9+/=]{1000,}"/);
  const client = html.match(/<td><p><b>Le Client<\/b>[\s\S]*?<\/td>/)?.[0] ?? "";
  assert.doesNotMatch(client, /<img/);
});

test("coordonnées bancaires : compte BGL, plus rien de Revolut", () => {
  for (const payments of [[{ amount: 3000, due_date: today }], [{ amount: 1500, due_date: today }, { amount: 1500, due_date: "2027-02-05" }]]) {
    const t = text(contractHtml({ fullName: "A B", payments, today }).html);
    assert.match(t, /IBAN : LU76 0030 7574 8672 5000 BIC : BGLLLULL/);
    assert.doesNotMatch(t, /LT60|REVOLT|CHASDEFX/);
  }
});
