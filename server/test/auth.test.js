import test from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, hashPassword, safeEqualStrings, verifyPassword, verifySessionToken } from "../src/auth.js";

test("team passwords verify only against their salted hash", async () => {
  const hash = await hashPassword("team-password-123");

  assert.notEqual(hash, "team-password-123");
  assert.equal(await verifyPassword("team-password-123", hash), true);
  assert.equal(await verifyPassword("another-password", hash), false);
  assert.equal(await verifyPassword("team-password-123", "invalid"), false);
});

test("session tokens validate signatures, role, and expiry", () => {
  const token = createSessionToken({ role: "team", teamId: "team-123" }, "test-secret", 60);

  assert.deepEqual(verifySessionToken(token, "test-secret")?.teamId, "team-123");
  assert.equal(verifySessionToken(token, "wrong-secret"), null);
  assert.equal(verifySessionToken(`${token.split(".")[0]}.invalid`, "test-secret"), null);
  assert.equal(verifySessionToken(createSessionToken({ role: "other" }, "test-secret"), "test-secret"), null);
  assert.equal(verifySessionToken(createSessionToken({ role: "admin" }, "test-secret", 0), "test-secret"), null);
});

test("admin credential comparison rejects unequal values", () => {
  assert.equal(safeEqualStrings("auction-admin", "auction-admin"), true);
  assert.equal(safeEqualStrings("auction-admin", "auction-admin2"), false);
});
