// Autentikasi Owner memakai Web Crypto API agar berjalan di Cloudflare Workers.
// Tidak ada import node:crypto di folder worker.

const encoder = new TextEncoder();
const decoder = new TextDecoder();
// Cloudflare Workers Web Crypto menolak PBKDF2 di atas 100.000 iterasi.
// 100.000 tetap sesuai rekomendasi OWASP dan mendukung hash lama karena
// verifyPassword membaca jumlah iterasi dari string hash yang tersimpan.
const PBKDF2_ITERATIONS = 100000;

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlToBytes(value) {
  const normalized = String(value).replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function base64ToBytes(value) {
  const binary = atob(String(value));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function constantTimeEqual(left, right) {
  const a = left instanceof Uint8Array ? left : encoder.encode(String(left));
  const b = right instanceof Uint8Array ? right : encoder.encode(String(right));
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a[index] ^ b[index];
  }
  return difference === 0;
}

export function newId(prefix = "") {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}${id}` : id;
}

export function randomCode(bytes = 24) {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Hex(value) {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", encoder.encode(String(value))),
  );
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function derivePasswordKey(password, salt, iterations) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePasswordKey(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}

export async function verifyPassword(password, stored) {
  const parts = String(stored ?? "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;
  const salt = base64ToBytes(parts[2]);
  const expected = base64ToBytes(parts[3]);
  const actual = await derivePasswordKey(password, salt, iterations);
  return constantTimeEqual(actual, expected);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createOwnerToken(payload, secret) {
  const encodedPayload = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await hmacKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(encodedPayload)),
  );
  return `${encodedPayload}.${bytesToBase64Url(signature)}`;
}

async function verifySignedTokenPayload(token, secret) {
  const [encodedPayload, encodedSignature, ...rest] = String(token ?? "").split(".");
  if (!encodedPayload || !encodedSignature || rest.length > 0) return null;

  try {
    const key = await hmacKey(secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      base64UrlToBytes(encodedSignature),
      encoder.encode(encodedPayload),
    );
    if (!valid) return null;
    return JSON.parse(decoder.decode(base64UrlToBytes(encodedPayload)));
  } catch {
    return null;
  }
}

function payloadNotExpired(payload) {
  return Number.isFinite(Number(payload?.exp)) && Number(payload.exp) > Date.now();
}

export async function verifyOwnerToken(token, secret) {
  const payload = await verifySignedTokenPayload(token, secret);
  if (!payload) return null;
  if (payload.v !== 2) return null;
  if (!payload.uid || !payload.tid || !payload.jti) return null;
  if (!payloadNotExpired(payload)) return null;
  return payload;
}

export async function verifyCustomerToken(token, secret) {
  const payload = await verifySignedTokenPayload(token, secret);
  if (!payload) return null;
  if (payload.v !== 3 || payload.kind !== "customer") return null;
  if (!payload.cid || !payload.tid || !payload.jti) return null;
  if (!payloadNotExpired(payload)) return null;
  return payload;
}
