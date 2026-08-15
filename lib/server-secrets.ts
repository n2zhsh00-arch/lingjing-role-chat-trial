import { getRuntimeEnv } from "./database";

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const AAD = encoder.encode("lingjing-provider-secret-v1");

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((value.length + 3) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

async function encryptionKey() {
  const encoded = getRuntimeEnv().CONFIG_ENCRYPTION_KEY?.trim();
  if (!encoded) throw new Error("CONFIG_ENCRYPTION_KEY is not configured on the server");
  const raw = base64UrlToBytes(encoded);
  if (raw.byteLength !== 32) throw new Error("CONFIG_ENCRYPTION_KEY must decode to 32 bytes");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptServerSecret(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: AAD },
    await encryptionKey(),
    encoder.encode(value),
  );
  return { ciphertext: bytesToBase64Url(new Uint8Array(ciphertext)), iv: bytesToBase64Url(iv) };
}

export async function decryptServerSecret(ciphertext: string, iv: string) {
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64UrlToBytes(iv), additionalData: AAD },
    await encryptionKey(),
    base64UrlToBytes(ciphertext),
  );
  return decoder.decode(plaintext);
}
