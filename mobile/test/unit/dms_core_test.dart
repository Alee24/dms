import 'package:flutter_test/flutter_test.dart';
import 'package:dms_mobile/config/app_features.dart';
import 'package:dms_mobile/core/constants/app_branding.dart';
import 'package:dms_mobile/shared/models/dms_models.dart';

void main() {
  group('DMS Architectural Invariants', () {
    test('Feature flags strictly disable auth, registration, onboarding, and internet control', () {
      expect(AppFeatures.authenticationEnabled, isFalse);
      expect(AppFeatures.registrationEnabled, isFalse);
      expect(AppFeatures.mandatoryOnboarding, isFalse);
      expect(AppFeatures.cloudAccountRequired, isFalse);
      expect(AppFeatures.subscriptionEnabled, isFalse);
      expect(AppFeatures.internetRemoteControl, isFalse);
      expect(AppFeatures.smsProtectionEnabled, isTrue);
      expect(AppFeatures.locationRecoveryEnabled, isTrue);
      expect(AppFeatures.locationSyncEnabled, isTrue);
    });

    test('Branding uses DMS — Dead Man Switch and KK Dynamic Enterprise Solutions Ltd.', () {
      expect(AppBranding.appName, 'DMS');
      expect(AppBranding.fullName, 'Dead Man Switch');
      expect(AppBranding.tagline, 'One SMS. Total vigilance.');
      expect(AppBranding.developer, 'KK Dynamic Enterprise Solutions Ltd.');
      expect(AppBranding.packageId, 'ke.co.kkdes.dms');
    });

    test('ProtectionMode maps all 7 operating states cleanly', () {
      expect(ProtectionMode.fromNative('UNCONFIGURED'), ProtectionMode.unconfigured);
      expect(ProtectionMode.fromNative('NORMAL'), ProtectionMode.normal);
      expect(ProtectionMode.fromNative('PROTECTION_READY'), ProtectionMode.protectionReady);
      expect(ProtectionMode.fromNative('LOST_MODE'), ProtectionMode.lostMode);
      expect(ProtectionMode.fromNative('RECOVERY_PENDING'), ProtectionMode.recoveryPending);
      expect(ProtectionMode.fromNative('RECOVERED'), ProtectionMode.recovered);
      expect(ProtectionMode.fromNative('PROTECTION_DEGRADED'), ProtectionMode.protectionDegraded);
    });
  });
}
