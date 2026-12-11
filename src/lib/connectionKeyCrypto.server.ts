import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function encryptionKey(): Buffer {
  const encoded = process.env["APP_USER_CONNECTION_KEY_SECRET"];
  if (!encoded) throw new Error("Gmail connection encryption is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("Gmail connection encryption key is invalid.");
  return key;
}

export function encryptConnectionKey(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function decryptConnectionKey(ciphertext: string): string {
  const stored = Buffer.from(ciphertext, "base64");
  if (stored.length < 29) throw new Error("Stored Gmail connection is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), stored.subarray(0, 12));
  decipher.setAuthTag(stored.subarray(12, 28));
  return Buffer.concat([decipher.update(stored.subarray(28)), decipher.final()]).toString("utf8");
}