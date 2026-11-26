import {
  generateRecoveryCredential,
  generateSalt,
  hashSecret,
  redactSensitive,
  verifySecret,
} from '../src/common/crypto.util';
import { BackendFeatures } from '../src/config/app-features';
import { AuthFutureService } from '../src/modules/auth-future/auth-future.service';

describe('DMS Backend Security & Architecture Invariants', () => {
  test('Feature flags enforce disabled authentication and zero internet device control', () => {
    expect(BackendFeatures.authenticationEnabled).toBe(false);
    expect(BackendFeatures.registrationEnabled).toBe(false);
    expect(BackendFeatures.internetRemoteControl).toBe(false);
    expect(BackendFeatures.smsProtectionEnabled).toBe(true);
    expect(BackendFeatures.locationSyncEnabled).toBe(true);
  });

  test('Recovery credentials have strong entropy and verify via scrypt timing-safe check', () => {
    const cred = generateRecoveryCredential();
    expect(cred).toMatch(/^DMS(-[0-9A-F]{4}){8}$/);
    const salt = generateSalt();
    const hash = hashSecret(cred, salt);
    expect(verifySecret(cred, salt, hash)).toBe(true);
    expect(verifySecret(cred + 'X', salt, hash)).toBe(false);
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

  test('Future auth endpoints reject requests while disabled', async () => {
    const svc = new AuthFutureService({} as never);
    await expect(svc.login('owner@example.com', 'LongSecurePassword123')).rejects.toThrow(
      /disabled/i,
    );
  });
});
