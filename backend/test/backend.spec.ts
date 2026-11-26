import {
  buildTotpUri,
  computeTotpAt,
  decryptSensitiveField,
  encryptSensitiveField,
  generateRecoveryCredential,
  generateSalt,
  generateTotpSecret,
  hashSecret,
  redactSensitive,
  verifySecret,
  verifyTotpCode,
} from '../src/common/crypto.util';
import { BackendFeatures } from '../src/config/app-features';

describe('Mulika Mwizi Backend Security & Architecture Invariants', () => {
  test('Zero internet remote device control is enforced by architecture', () => {
    expect(BackendFeatures.internetRemoteControl).toBe(false);
    expect(BackendFeatures.smsProtectionEnabled).toBe(true);
    expect(BackendFeatures.locationSyncEnabled).toBe(true);
  });

  test('Recovery credentials have strong 128-bit entropy and verify via timing-safe scrypt', () => {
    const cred = generateRecoveryCredential();
    expect(cred).toMatch(/^DMS(-[0-9A-F]{4}){8}$/);
    const salt = generateSalt();
    const hash = hashSecret(cred, salt);
    expect(verifySecret(cred, salt, hash)).toBe(true);
    expect(verifySecret(cred + 'X', salt, hash)).toBe(false);
  });

  test('AES-256-GCM field encryption protects GPS coordinates and TOTP secrets at rest', () => {
    const payload = JSON.stringify({ lat: -1.286389, lng: 36.817223 });
    const encrypted = encryptSensitiveField(payload);
    expect(encrypted).not.toContain('-1.286389');
    expect(encrypted.split('.')).toHaveLength(3);
    expect(decryptSensitiveField(encrypted)).toBe(payload);
  });

  test('RFC 6238 TOTP MFA generates valid Base32 secrets, otpauth URI, and verifies codes', () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(32);
    const uri = buildTotpUri('mettoalex@gmail.com', secret, 'Mulika Mwizi');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain(`secret=${secret}`);
    const step = Math.floor(Date.now() / 1000 / 30);
    const validCode = computeTotpAt(secret, step);
    expect(verifyTotpCode(secret, validCode)).toBe(true);
    expect(verifyTotpCode(secret, '000000')).toBe(false);
  });

  test('Sensitive fields are redacted before structured logging', () => {
    const redacted = redactSensitive({
      appDeviceId: 'dms_dev_123456',
      recoveryCredential: 'DMS-ABCD-1234',
      nested: { password: 'secret', token: 'tok', safe: 'ok' },
    });
    expect(redacted.appDeviceId).toBe('dms_dev_123456');
    expect(redacted.recoveryCredential).toBe('[REDACTED]');
    expect(redacted.nested.password).toBe('[REDACTED]');
    expect(redacted.nested.token).toBe('[REDACTED]');
    expect(redacted.nested.safe).toBe('ok');
  });
});
