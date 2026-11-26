/**
 * Centralized backend feature flags.
 * Non-negotiable architectural requirements:
 * - Internet remote device control is ALWAYS disabled.
 * - User authentication & registration remain disabled in the current release.
 */
export const BackendFeatures = {
  authenticationEnabled: process.env.AUTH_ENABLED === 'true' && false, // Locked disabled in v1.0 release
  registrationEnabled: process.env.REGISTRATION_ENABLED === 'true' && false,
  internetRemoteControl: false as const,
  smsProtectionEnabled: true as const,
  locationRecoveryEnabled: true as const,
  locationSyncEnabled: true as const,
};

export function isFutureAuthEnabled(): boolean {
  return process.env.DMS_ENABLE_FUTURE_AUTH_OVERRIDE === 'true';
}
