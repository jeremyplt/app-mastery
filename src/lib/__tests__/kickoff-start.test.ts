import assert from "node:assert/strict";
import { test } from "node:test";
import { kickoffStartDate } from "../calendly-events";

const slot = "2026-12-03T15:00:00.000000Z";

test("premier kick-off : la date de début passe au jour du kick-off", () => {
  assert.equal(kickoffStartDate(slot, { start_date: "2026-12-01", kickoff: false, kickoff_call_at: null }), "2026-12-03");
  assert.equal(kickoffStartDate(slot, { start_date: null, kickoff: true, kickoff_call_at: null }), "2026-12-03");
  // Jour de Paris : 23 h 30 UTC le 3 = le 4 à Paris.
  assert.equal(kickoffStartDate("2026-12-03T23:30:00Z", { start_date: null, kickoff: false, kickoff_call_at: null }), "2026-12-04");
});

test("report d'un kick-off déjà calé : la date suit le nouveau créneau", () => {
  assert.equal(kickoffStartDate("2026-12-08T13:00:00Z", { start_date: "2026-12-03", kickoff: true, kickoff_call_at: slot }), "2026-12-08");
});

test("ancien élève déjà lancé : sa date ne bouge pas", () => {
  assert.equal(kickoffStartDate(slot, { start_date: "2026-10-26", kickoff: true, kickoff_call_at: null }), null);
  assert.equal(kickoffStartDate(slot, { start_date: "2026-10-16", kickoff: true, kickoff_call_at: "2026-10-19T12:30:00Z" }), null);
  assert.equal(kickoffStartDate(undefined, { start_date: null, kickoff: false, kickoff_call_at: null }), null);
});
