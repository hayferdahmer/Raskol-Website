import test from "node:test";
import assert from "node:assert/strict";
import worker from "../workers/real-estate-admin/src/index.js";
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
  const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  const vectors = [
    [59_000, "287082"],
    [1_111_111_109_000, "081804"],
    [1_111_111_111_000, "050471"],
    [1_234_567_890_000, "005924"],
    [2_000_000_000_000, "279037"],
    [20_000_000_000_000, "353130"],
  ];
  for (const [timestamp, code] of vectors) {
    assert.equal(await verifyTotp(rfcSecret, code, timestamp, 0), true, `RFC 6238 vector at ${timestamp}`);
  }
  assert.equal(await verifyTotp(rfcSecret, "287083", 59_000, 0), false);
  assert.equal(await verifyTotp(rfcSecret, "287082", 59_000, 3), false);
  assert.equal(await verifyTotp(rfcSecret, "287082", -1, 0), false);
  assert.equal(await verifyTotp(rfcSecret, "287082", 59_000 + 30_000, 1), true);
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

test("Worker protects CORS, keeps benchmark hidden and reports unbound D1", async () => {
  const forbidden = await worker.fetch(new Request("https://worker.example/api/admin/v1/health", { headers: { Origin: "https://evil.example" } }), { SITE_ORIGIN: "https://hayferdahmer.github.io" }, {});
  assert.equal(forbidden.status, 403);
  const hiddenBenchmark = await worker.fetch(new Request("https://worker.example/__internal/benchmark/pbkdf2", { method: "POST" }), {}, {});
  assert.equal(hiddenBenchmark.status, 404);
  const noDatabase = await worker.fetch(new Request("https://worker.example/api/admin/v1/health"), {}, {});
  assert.equal(noDatabase.status, 503);
});
