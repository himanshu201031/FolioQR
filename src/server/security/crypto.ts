import crypto from 'node:crypto';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomFromAlphabet(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}

export function generatePublicCode(length = 8): string {
  return randomFromAlphabet(length);
}

export function generateBatchCode(): string {
  return `B-${randomFromAlphabet(6)}`;
}

export function generateActivationSecret(): string {
  const part1 = randomFromAlphabet(4);
  const part2 = randomFromAlphabet(4);
  const part3 = randomFromAlphabet(4);
  return `ACT-${part1}-${part2}-${part3}`;
}

export function normalizeActivationSecret(raw: string): string {
  return raw.trim().toUpperCase();
}

export function formatSecretHint(rawSecret: string): string {
  const clean = normalizeActivationSecret(rawSecret);
  const tail = clean.slice(-4);
  return `••••-${tail}`;
}

export function hashActivationSecret(rawSecret: string): string {
  const normalized = normalizeActivationSecret(rawSecret);
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyActivationSecret(rawSecret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const normalized = normalizeActivationSecret(rawSecret);
  const derived = crypto.scryptSync(normalized, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}
