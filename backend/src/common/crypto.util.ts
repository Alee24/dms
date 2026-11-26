import * as crypto from 'crypto';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function generateRecoveryCredential(): string {
  // Human-retainable high-entropy recovery credential grouped in 4-char blocks (128 bits entropy)
  const raw = crypto.randomBytes(16).toString('hex').toUpperCase();
  return `DMS-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}-${raw.slice(16, 20)}-${raw.slice(20, 24)}-${raw.slice(24, 28)}-${raw.slice(28, 32)}`;
}

export function generateSalt(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function hashSecret(secret: string, salt: string): string {
  return crypto
    .scryptSync(secret, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS)
    .toString('hex');
}

export function verifySecret(
  secret: string,
  salt: string,
  expectedHashHex: string,
): boolean {
  const derived = crypto.scryptSync(secret, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

const SENSITIVE_KEYS = new Set([
  'password',
  'secret',
  'token',
  'authorization',
  'recoverycredential',
  'devicesecret',
  'apikey',
  'credential',
  'pin',
  'hmac',
]);

export function redactSensitive<T>(input: T): T {
  if (input === null || input === undefined) {
    return input;
  }
  if (typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => redactSensitive(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      result[key] = '[REDACTED]';
    } else if (typeof val === 'object' && val !== null) {
      result[key] = redactSensitive(val);
    } else {
      result[key] = val;
    }
  }
  return result as T;
}
