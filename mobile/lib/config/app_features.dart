/// Centralized application feature flags for Mulika Mwizi.
/// User registration, trial requests, and one-time fee licensing are connected
/// to mulika.kkdes.co.ke, while core SMS anti-theft protection continues to
/// operate 100% offline once armed on the device.
class AppFeatures {
  static const bool authenticationEnabled = true;
  static const bool registrationEnabled = true;
  static const bool mandatoryOnboarding = false;
  static const bool cloudAccountRequired = false;
  static const bool subscriptionEnabled = true;
  static const bool internetRemoteControl = false;
  static const bool smsProtectionEnabled = true;
  static const bool locationRecoveryEnabled = true;
  static const bool locationSyncEnabled = true;

  static const String defaultBackendUrl = 'https://mulika.kkdes.co.ke';
}
