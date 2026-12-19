import test from "node:test";
import assert from "node:assert/strict";
import { lienHttps } from "../types";

test("seuls les vrais liens https passent", () => {
  assert.equal(lienHttps("testflight.apple.com/join/abc"), "https://testflight.apple.com/join/abc");
  for (const x of ["javascript:alert(1)", "data:text/html,x", "https://moi:secret@exemple.fr", "bonjour", ""]) assert.equal(lienHttps(x), null, x);
});
