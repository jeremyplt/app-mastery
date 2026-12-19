import test from "node:test";
import assert from "node:assert/strict";
import { bilan } from "../bilan";
import { doitAnalyser, lignesPosts } from "../brouillons";
import { apresEchec, lireTikwm, lireYtdlp, MAX_ESSAIS, prochainReleve } from "../releves";
import { lienHttps } from "../types";

const now = Date.parse("2026-12-19T12:00:00Z");
const posts = (vues: (number | null)[], date = "2026-12-01T00:00:00Z") => vues.map((v, i) => ({ id: String(i), vues: v, date }));

test("même règle que l'espace élève : 10 posts, deux jours, 10 000 vues", () => {
  assert.equal(bilan(posts([50_000]), now).etat, "en_cours");
  assert.equal(bilan(posts(Array(10).fill(900)), now).etat, "ne_marche_pas");
  assert.equal(bilan(posts(Array(10).fill(900), "2026-12-18T12:00:00Z"), now).etat, "trop_tot");
  assert.equal(bilan(posts([...Array(9).fill(900), 12_000]), now).etat, "marche");
  assert.equal(bilan(posts([...Array(9).fill(900), null]), now).etat, "vues_manquantes");
});

test("une analyse à 10 posts, puis seulement tous les 5 posts, jamais en boucle", () => {
  const f = { statut: "en_cours", bilan_posts: null, bilan_essais: 0 };
  const dix = bilan(posts(Array(10).fill(900)), now);
  assert.equal(doitAnalyser(f, dix), true);
  assert.equal(doitAnalyser({ ...f, bilan_posts: 10 }, dix), false);
  assert.equal(doitAnalyser({ ...f, bilan_posts: 10 }, bilan(posts(Array(15).fill(900)), now)), true);
  assert.equal(doitAnalyser({ ...f, statut: "arrete" }, dix), false);
  assert.equal(doitAnalyser({ ...f, bilan_essais: 3 }, dix), false);
  assert.equal(doitAnalyser(f, bilan(posts(Array(9).fill(900)), now)), false);
});

test("le relevé ralentit avec l'âge du post et s'arrête", () => {
  const le = (d: string, plateforme: "tiktok" | "instagram" = "tiktok") => prochainReleve({ plateforme, publie_le: d, created_at: d }, now);
  assert.equal(le("2026-12-18T00:00:00Z"), "2026-12-20T00:00:00.000Z");
  assert.equal(le("2026-12-01T00:00:00Z"), "2026-12-20T12:00:00.000Z");
  assert.equal(le("2026-10-25T00:00:00Z"), "2026-12-26T12:00:00.000Z");
  assert.match(le("2026-08-01T00:00:00Z"), /^9999/);
  assert.match(le("2026-12-18T00:00:00Z", "instagram"), /^9999/);
  assert.equal(apresEchec(1, now), "2026-12-19T13:00:00.000Z");
  assert.match(apresEchec(MAX_ESSAIS, now), /^9999/);
});

test("les réponses des plateformes sont lues sans rien inventer", () => {
  const lu = lireTikwm({ code: 0, data: { id: "7711032318328163597", play_count: 289581, digg_count: 19700, title: " Salut ", create_time: 1765000000, author: { unique_id: "moi" }, images: ["a"] } });
  assert.deepEqual([lu?.vues, lu?.likes, lu?.partages, lu?.legende, lu?.cle, lu?.url], [289581, 19700, null, "Salut", "tiktok:7711032318328163597", "https://www.tiktok.com/@moi/photo/7711032318328163597"]);
  assert.equal(lireTikwm({ code: -1, msg: "Free Api Limit" }), null);
  assert.equal(lireTikwm({ code: 0, data: {} }), null);
  assert.equal(lireYtdlp({ view_count: null, like_count: 5555, description: "x" }).vues, null);
  assert.match(lignesPosts([{ id: "1", format_id: "f", url: "u", vues: null, likes: null, legende: null, publie_le: null, created_at: "2026-12-01T00:00:00Z" }]), /vues inconnues, 2026-12-01 : sans légende/);
});

test("seuls les vrais liens https passent", () => {
  assert.equal(lienHttps("testflight.apple.com/join/abc"), "https://testflight.apple.com/join/abc");
  for (const x of ["javascript:alert(1)", "data:text/html,x", "https://moi:secret@exemple.fr", "bonjour", ""]) assert.equal(lienHttps(x), null, x);
});
