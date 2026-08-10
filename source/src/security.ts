import type { EncryptedBackupEnvelope, PinRecord } from "./types";

const DEFAULT_ITERATIONS = 240_000;
const BACKUP_ITERATIONS = 320_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

async function derivePinHash(
  pin: string,
  salt: Uint8Array,
  iterations: number,
): Promise<string> {
  const saltBuffer = salt.buffer.slice(
    salt.byteOffset,
    salt.byteOffset + salt.byteLength,
  ) as ArrayBuffer;
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: saltBuffer, iterations },
    keyMaterial,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

export async function createPinRecord(pin: string): Promise<PinRecord> {
  if (!/^\d{6,8}$/.test(pin))
    throw new Error("El PIN debe tener entre 6 y 8 dígitos.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    salt: bytesToBase64(salt),
    hash: await derivePinHash(pin, salt, DEFAULT_ITERATIONS),
    iterations: DEFAULT_ITERATIONS,
  };
}

export async function createLegacyPinRecord(
  pin: string,
): Promise<PinRecord | undefined> {
  if (!/^\d{4,8}$/.test(pin)) return undefined;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    salt: bytesToBase64(salt),
    hash: await derivePinHash(pin, salt, DEFAULT_ITERATIONS),
    iterations: DEFAULT_ITERATIONS,
  };
}

export async function verifyPin(
  pin: string,
  record: PinRecord,
): Promise<boolean> {
  const candidate = await derivePinHash(
    pin,
    base64ToBytes(record.salt),
    record.iterations,
  );
  if (candidate.length !== record.hash.length) return false;
  let difference = 0;
  for (let index = 0; index < candidate.length; index += 1) {
    difference |= candidate.charCodeAt(index) ^ record.hash.charCodeAt(index);
  }
  return difference === 0;
}

async function deriveBackupKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
) {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: toArrayBuffer(salt), iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptBackup(
  plainText: string,
  password: string,
): Promise<EncryptedBackupEnvelope> {
  if (password.length < 8)
    throw new Error(
      "La contraseña del respaldo debe tener al menos 8 caracteres.",
    );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(password, salt, BACKUP_ITERATIONS);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    new TextEncoder().encode(plainText),
  );
  return {
    product: "quinci-2-encrypted",
    schemaVersion: 1,
    algorithm: "AES-GCM",
    kdf: "PBKDF2-SHA-256",
    iterations: BACKUP_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function decryptBackup(
  text: string,
  password: string,
): Promise<string> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(text) as EncryptedBackupEnvelope;
  } catch {
    throw new Error("El archivo cifrado no contiene JSON válido.");
  }
  if (
    envelope.product !== "quinci-2-encrypted" ||
    envelope.schemaVersion !== 1 ||
    envelope.algorithm !== "AES-GCM" ||
    envelope.kdf !== "PBKDF2-SHA-256"
  ) {
    throw new Error("Este archivo no es un respaldo cifrado compatible.");
  }
  if (!password) throw new Error("Escribe la contraseña del respaldo.");
  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const key = await deriveBackupKey(password, salt, envelope.iterations);
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext),
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    throw new Error("La contraseña es incorrecta o el respaldo está dañado.");
  }
}

export function isEncryptedBackup(text: string): boolean {
  try {
    return (
      (JSON.parse(text) as { product?: string }).product ===
      "quinci-2-encrypted"
    );
  } catch {
    return false;
  }
}
