import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const CIPHER_VERSION = "v1";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const SALT = "compare-app-v1";

function getSecret(): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.trim().length < 32) {
    throw new Error("APP_SECRET must be set and at least 32 characters long");
  }
  return secret;
}

function deriveKey(): Buffer {
  return scryptSync(getSecret(), SALT, KEY_BYTES);
}

function fromBase64Url(value: string): Buffer {
  try {
    return Buffer.from(value, "base64url");
  } catch {
    throw new Error("Invalid encrypted value");
  }
}

export function encrypt(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    CIPHER_VERSION,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

export function decrypt(value: string): string {
  try {
    const parts = value.split(":");
    if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
      throw new Error("Invalid encrypted value");
    }

    const iv = fromBase64Url(parts[1] ?? "");
    const authTag = fromBase64Url(parts[2] ?? "");
    const ciphertext = fromBase64Url(parts[3] ?? "");
    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES || ciphertext.length === 0) {
      throw new Error("Invalid encrypted value");
    }

    const decipher = createDecipheriv("aes-256-gcm", deriveKey(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Unable to decrypt value");
  }
}

export function secureEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}
