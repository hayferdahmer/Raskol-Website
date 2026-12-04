import test from "node:test";
import assert from "node:assert/strict";
import {
  createTotpSecret,
  decryptTotpSecret,
  encryptTotpSecret,
  hashPassword,
  passwordHashPolicy,
  sha256Base64Url,
  verifyPassword,
  verifyTotp,
} from "../workers/real-estate-admin/src/security.js";

const pepper = "test-password-pepper-value-at-least-32-bytes";
const encryptionKey = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

test("password hashes use a unique salt and verify only the matching password", async () => {
  const first = await hashPassword("Correct horse battery staple 2026", pepper);
  const second = await hashPassword("Correct horse battery staple 2026", pepper);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("Correct horse battery staple 2026", first, pepper), true);
  assert.equal(await verifyPassword("incorrect password", first, pepper), false);
  assert.equal(await verifyPassword("Correct horse battery staple 2026", first, "wrong-pepper-value-that-is-long-enough"), false);
  assert.equal(passwordHashPolicy.iterations, 600_000);
});

test("password hash parser rejects altered work factors and malformed encodings", async () => {
  const encoded = await hashPassword("Correct horse battery staple 2026", pepper);
  assert.equal(await verifyPassword("Correct horse battery staple 2026", encoded.replace("$600000$", "$1$"), pepper), false);
  assert.equal(await verifyPassword("Correct horse battery staple 2026", "not-a-hash", pepper), false);
});

test("TOTP secret generation and RFC 6238 SHA-1 test vector", async () => {
  const secret = createTotpSecret();
  assert.match(secret, /^[A-Z2-7]+$/);
  assert.equal(await verifyTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "287082", 59_000, 0), true);
  assert.equal(await verifyTotp("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "287083", 59_000, 0), false);
});

test("TOTP encryption binds ciphertext to its user ID", async () => {
  const secret = createTotpSecret();
  const encrypted = await encryptTotpSecret(secret, encryptionKey, "user-123");
  assert.equal(await decryptTotpSecret(encrypted, encryptionKey, "user-123"), secret);
  await assert.rejects(() => decryptTotpSecret(encrypted, encryptionKey, "user-456"));
});

test("SHA-256 token digest is deterministic", async () => {
  assert.equal(await sha256Base64Url("token"), await sha256Base64Url("token"));
  assert.notEqual(await sha256Base64Url("token"), await sha256Base64Url("other"));
});

test("Worker entrypoint is a valid ES module and keeps auth routes disabled", async () => {
  const response = await worker.fetch(new Request("https://worker.example/api/admin/v1/login", { method: "POST" }), {}, {});
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.equal(payload.error, "not_found");
});

test("Worker entrypoint is a valid ES module and keeps auth routes disabled", async () => {
  const response = await worker.fetch(new Request("https://worker.example/api/admin/v1/login", { method: "POST" }), {}, {});
  assert.equal(response.status, 404);
  const payload = await response.json();
  assert.equal(payload.error, "not_found");
});
