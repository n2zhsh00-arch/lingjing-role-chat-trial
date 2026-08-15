const encoder = new TextEncoder();

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function randomToken(bytes = 32) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return bytesToBase64(buffer).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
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
