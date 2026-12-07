// R2 disimpan per tenant. Path tenant tidak bisa ditebak lintas tenant.
const MAX_ASSET_BYTES = 5 * 1024 * 1024;

export function scopedAssetKey(tenantId, key) {
  const clean = String(key ?? "")
    .trim()
    .replace(/^\/+/, "")
    .replace(/\\/g, "/");
  if (!clean || clean.includes("..") || clean.length > 300) return null;

  if (clean.startsWith("tenants/")) {
    const expected = `tenants/${tenantId}/`;
    return clean.startsWith(expected) ? clean : null;
  }
  return `tenants/${tenantId}/products/${clean}`;
}

export function scopedPrivateKey(tenantId, key) {
  const clean = String(key ?? "").trim().replace(/^\/+/, "").replace(/\\/g, "/");
  if (!clean || clean.includes("..") || clean.length > 300) return null;
  const prefix = `tenants/${tenantId}/private/`;
  return clean.startsWith(prefix) ? clean : (prefix + clean);
}

function base64ToBytes(value) {
  const binary = atob(String(value));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export async function putR2Asset(env, tenantId, key, base64, contentType) {
  if (!env.ASSETS) throw new Error("Binding R2 ASSETS belum tersedia.");
  const scopedKey = scopedAssetKey(tenantId, key);
  if (!scopedKey) return null;
  let bytes;
  try {
    bytes = base64ToBytes(base64);
  } catch {
    return null;
  }
  if (bytes.length === 0 || bytes.length > MAX_ASSET_BYTES) return null;

  await env.ASSETS.put(scopedKey, bytes, {
    httpMetadata: {
      contentType: String(contentType || "application/octet-stream"),
    },
  });
  return scopedKey;
}

export async function getR2Asset(env, tenantId, key, { allowPrivate = false } = {}) {
  if (!env.ASSETS) return null;
  const scopedKey = scopedAssetKey(tenantId, key);
  if (!scopedKey) return null;
  if (!allowPrivate && scopedKey.includes('/private/')) return null;
  return env.ASSETS.get(scopedKey);
}

export async function putPrivateR2Asset(env, tenantId, relativeKey, base64, contentType) {
  if (!env.ASSETS) throw new Error("Binding R2 ASSETS belum tersedia.");
  const scopedKey = scopedPrivateKey(tenantId, relativeKey);
  if (!scopedKey) return null;
  let bytes;
  try {
    bytes = base64ToBytes(base64);
  } catch {
    return null;
  }
  if (bytes.length === 0 || bytes.length > MAX_ASSET_BYTES) return null;
  await env.ASSETS.put(scopedKey, bytes, { httpMetadata: { contentType: String(contentType || "application/octet-stream") } });
  return scopedKey;
}

export async function getPrivateR2Asset(env, tenantId, key) {
  if (!env.ASSETS) return null;
  const clean = String(key ?? "").trim().replace(/^\/+/, "").replace(/\\/g, "/");
  const expected = `tenants/${tenantId}/private/`;
  if (!clean.startsWith(expected) || clean.includes("..")) return null;
  return env.ASSETS.get(clean);
}
