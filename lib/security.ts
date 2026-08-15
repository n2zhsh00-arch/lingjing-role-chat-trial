const encoder = new TextEncoder();

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function toBase64Url(value: string) {
  return value.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function randomToken(bytes = 32) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return toBase64Url(bytesToBase64(buffer));
}

export async function sha256Base64Url(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toBase64Url(bytesToBase64(new Uint8Array(digest)));
}

export function constantTimeEqual(left: string, right: string) {
  const length = Math.max(left.length, right.length);
  let mismatch = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    mismatch |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return mismatch === 0;
}

async function derivePasswordHash(password: string, salt: string, iterations: number) {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations },
    keyMaterial,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

export async function hashPassword(password: string, salt = randomToken(18)) {
  return { salt, hash: await derivePasswordHash(password, salt, 100_000) };
}

export async function verifyPassword(password: string, salt: string, expected: string) {
  const right = base64ToBytes(expected);
  // 100k is Cloudflare Workers' supported ceiling. The 120k fallback keeps
  // passwords created by early local trial builds usable outside Workers.
  for (const iterations of [100_000, 120_000]) {
    try {
      const left = base64ToBytes(await derivePasswordHash(password, salt, iterations));
      if (left.length !== right.length) continue;
      let mismatch = 0;
      for (let index = 0; index < left.length; index += 1) mismatch |= left[index] ^ right[index];
      if (mismatch === 0) return true;
    } catch {
      // Workers reject iteration counts above their ceiling; the current hash
      // has already been checked before reaching the compatibility fallback.
    }
  }
  return false;
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}
