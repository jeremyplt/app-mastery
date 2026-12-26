import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { brevoDelivery, sendBuiltEmail } from "../emails/send";

const mail = { subject: "Avant de démarrer", html: "<p>Salut</p>", tag: "eleve-questionnaire" };
const to = { email: "Eleve@Example.com" };
let blocked: { email: string; reason: { code: string } }[] = [];
let events: { event: string; date: string }[] = [];
let calls: string[] = [];

process.env.BREVO_API_KEY = "faux";
globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
  const { pathname } = new URL(input);
  const method = init.method ?? "GET";
  calls.push(`${method} ${pathname.replace("/v3/smtp/", "")}`);
  const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
  if (pathname.endsWith("/events")) return json({ events });
  if (method === "DELETE") return json(null, 204);
  if (method === "POST") return json({ messageId: "x" }, 201);
  return json({ contacts: blocked });
}) as typeof fetch;

beforeEach(() => {
  blocked = [];
  events = [];
  calls = [];
});

test("adresse libre : le mail d'accès part directement", async () => {
  assert.equal((await sendBuiltEmail(to, mail, { mustArrive: true })).ok, true);
  assert.deepEqual(calls, ["GET blockedContacts", "POST email"]);
});

test("élève désinscrit : blocage levé, puis envoi", async () => {
  for (const code of ["unsubscribedViaEmail", "unsubscribedViaMA", "contactFlaggedAsSpam"]) {
    calls = [];
    blocked = [{ email: "eleve@example.com", reason: { code } }];
    assert.equal((await sendBuiltEmail(to, mail, { mustArrive: true })).ok, true);
    assert.deepEqual(calls, ["GET blockedContacts", "DELETE blockedContacts/eleve%40example.com", "POST email"]);
  }
});

test("adresse en échec : rien ne part, l'erreur est rendue", async () => {
  blocked = [{ email: "eleve@example.com", reason: { code: "hardBounce" } }];
  const r = await sendBuiltEmail(to, mail, { mustArrive: true });
  assert.equal(r.ok, false);
  assert.match(r.error ?? "", /adresse en échec/);
  assert.deepEqual(calls, ["GET blockedContacts"]);
});

test("les autres emails (factures) ne lèvent jamais un blocage", async () => {
  blocked = [{ email: "eleve@example.com", reason: { code: "unsubscribedViaEmail" } }];
  assert.equal((await sendBuiltEmail(to, mail, { checkBlocked: true })).ok, false);
  assert.deepEqual(calls, ["GET blockedContacts"]);
});

test("suivi : arrivé, refusé ou pas encore connu, sans compter un ancien envoi", async () => {
  const since = new Date("2026-12-26T10:00:00Z");
  const check = () => brevoDelivery(to.email, mail.tag, since);
  assert.equal(await check(), "pending");
  events = [{ event: "requests", date: "2026-12-26T10:00:05Z" }, { event: "delivered", date: "2026-12-20T10:00:00Z" }];
  assert.equal(await check(), "pending");
  events.push({ event: "hardBounces", date: "2026-12-26T10:00:09Z" });
  assert.equal(await check(), "failed");
  events.push({ event: "delivered", date: "2026-12-26T10:20:00Z" });
  assert.equal(await check(), "delivered");
});
