const encoder = new TextEncoder();
const PBKDF2_ITERATIONS = 600_000;
const PASSWORD_HASH_PREFIX = "pbkdf2-sha256";

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("invalid_base64url");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function equalBytes(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i += 1) difference |= left[i] ^ right[i];
  return difference === 0;
}

export function randomBytes(length = 32) {
  if (!Number.isInteger(length) || length < 12 || length > 128) {
    throw new Error("invalid_random_length");
  }
  return crypto.getRandomValues(new Uint8Array(length));
}

export function randomToken(length = 32) {
  return toBase64Url(randomBytes(length));
}

async function pepperPassword(password, pepper) {
  if (typeof pepper !== "string" || pepper.length < 32) {
    throw new Error("password_pepper_not_configured");
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(password)));
}

async function derivePasswordHash(password, pepper, salt, iterations) {
  if (typeof password !== "string" || password.length < 12 || encoder.encode(password).length > 1024) {
    throw new Error("invalid_password");
  }
  const material = await pepperPassword(password, pepper);
  const key = await crypto.subtle.importKey("raw", material, "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256,
  ));
}

export async function hashPassword(password, pepper) {
  const salt = randomBytes(16);
  const derived = await derivePasswordHash(password, pepper, salt, PBKDF2_ITERATIONS);
  return [PASSWORD_HASH_PREFIX, PBKDF2_ITERATIONS, "pepper-v1", toBase64Url(salt), toBase64Url(derived)].join("$");
}

export async function verifyPassword(password, encoded, pepper) {
  if (typeof encoded !== "string") return false;
  const parts = encoded.split("$");
  if (parts.length !== 5 || parts[0] !== PASSWORD_HASH_PREFIX ||
      parts[1] !== String(PBKDF2_ITERATIONS) || parts[2] !== "pepper-v1") return false;
  try {
    const salt = fromBase64Url(parts[3]);
    const expected = fromBase64Url(parts[4]);
    if (salt.length !== 16 || expected.length !== 32) return false;
    const actual = await derivePasswordHash(password, pepper, salt, PBKDF2_ITERATIONS);
    return equalBytes(actual, expected);
  } catch {
    return false;
  }
}

function decodeBase32(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = value.toUpperCase().replace(/=+$/g, "");
  let bits = "";
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("invalid_base32");
    bits += index.toString(2).padStart(5, "0");
  }
  const output = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    output.push(parseInt(bits.slice(offset, offset + 8), 2));
  }
  return new Uint8Array(output);
}

function encodeBase32(bytes) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0");
  let output = "";
  for (let offset = 0; offset < bits.length; offset += 5) {
    output += alphabet[parseInt(bits.slice(offset, offset + 5).padEnd(5, "0"), 2)];
  }
  return output;
}

export function createTotpSecret() {
  return encodeBase32(randomBytes(20));
}

async function totpAt(secret, counter) {
  const key = await crypto.subtle.importKey(
    "raw",
    decodeBase32(secret),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const message = new Uint8Array(8);
  let value = BigInt(counter);
  for (let i = 7; i >= 0; i -= 1) {
    message[i] = Number(value & 255n);
    value >>= 8n;
  }
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  const offset = mac[mac.length - 1] & 15;
  const binary = ((mac[offset] & 127) << 24) |
    ((mac[offset + 1] & 255) << 16) |
    ((mac[offset + 2] & 255) << 8) |
    (mac[offset + 3] & 255);
  return String(binary % 1_000_000).padStart(6, "0");
}

export async function verifyTotp(secret, code, now = Date.now(), window = 1) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code) ||
      !Number.isFinite(now) || now < 0 || !Number.isInteger(window) || window < 0 || window > 2) return false;
  const counter = Math.floor(now / 30_000);
  for (let delta = -window; delta <= window; delta += 1) {
    const expected = await totpAt(secret, counter + delta);
    if (equalBytes(encoder.encode(expected), encoder.encode(code))) return true;
  }
  return false;
}

export async function encryptTotpSecret(secret, encodedKey, userId) {
  const keyBytes = fromBase64Url(encodedKey);
  if (keyBytes.length !== 32 || !userId) throw new Error("totp_encryption_not_configured");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const nonce = randomBytes(12);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: encoder.encode(userId), tagLength: 128 },
    key,
    encoder.encode(secret),
  );
  return ["v1", toBase64Url(nonce), toBase64Url(new Uint8Array(ciphertext))].join(".");
}

export async function decryptTotpSecret(payload, encodedKey, userId) {
  const [version, noncePart, cipherPart, extra] = String(payload).split(".");
  if (version !== "v1" || !noncePart || !cipherPart || extra !== undefined || !userId) {
    throw new Error("invalid_totp_ciphertext");
  }
  const keyBytes = fromBase64Url(encodedKey);
  if (keyBytes.length !== 32) throw new Error("invalid_totp_key");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64Url(noncePart), additionalData: encoder.encode(userId), tagLength: 128 },
    key,
    fromBase64Url(cipherPart),
  );
  return new TextDecoder().decode(plaintext);
}

export async function sha256Base64Url(value) {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

export const passwordHashPolicy = Object.freeze({
  algorithm: "PBKDF2-HMAC-SHA-256",
  iterations: PBKDF2_ITERATIONS,
  saltBytes: 16,
  outputBytes: 32,
});

export async function benchmarkPbkdf2(iterations) {
  if (![100_000, 300_000, PBKDF2_ITERATIONS].includes(iterations)) {
    throw new Error("unsupported_benchmark_iterations");
  }
  const salt = new Uint8Array(16);
  salt.fill(0x5a);
  await derivePasswordHash("RASKOL-worker-benchmark-password", "benchmark-only-pepper-value-32-bytes-min", salt, iterations);
  return { algorithm: "PBKDF2-HMAC-SHA-256", iterations };
}
