import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/constants/app_branding.dart';
import '../../database/dms_database.dart';
import '../../features/synchronization/data/recovery_sync_client.dart';
import '../../security/secure_credential_store.dart';
import '../../services/native_bridge_service.dart';
import '../models/dms_models.dart';

final nativeBridgeProvider = Provider<NativeBridgeService>((_) => NativeBridgeService());
final dmsDatabaseProvider = Provider<DmsDatabase>((_) => DmsDatabase.instance);
final credentialStoreProvider = Provider<SecureCredentialStore>((_) => SecureCredentialStore());
final syncClientProvider = Provider<RecoverySyncClient>((_) => RecoverySyncClient());

@immutable
class DmsAppState {
  const DmsAppState({
    required this.initialized,
    required this.loading,
    required this.status,
    required this.permissions,
    required this.capabilities,
    required this.events,
    required this.smsCommands,
    required this.alarmConfig,
    required this.voiceRecordings,
    required this.themeMode,
    required this.appLanguage,
    required this.reportingIntervalSec,
    this.errorMessage,
  });

  final bool initialized;
  final bool loading;
  final DeviceStatusSnapshot status;
  final List<PermissionEntry> permissions;
  final List<CapabilityEntry> capabilities;
  final List<SecurityEventEntry> events;
  final List<SmsEmergencyCommand> smsCommands;
  final AlarmConfiguration alarmConfig;
  final List<VoiceRecordingEntry> voiceRecordings;
  final ThemeMode themeMode;
  final String appLanguage;
  final int reportingIntervalSec;
  final String? errorMessage;

  factory DmsAppState.initial() => DmsAppState(
        initialized: false,
        loading: true,
        status: DeviceStatusSnapshot.empty(),
        permissions: const [],
        capabilities: const [],
        events: const [],
        smsCommands: const [],
        alarmConfig: const AlarmConfiguration(),
        voiceRecordings: const [],
        themeMode: ThemeMode.dark,
        appLanguage: 'en',
        reportingIntervalSec: 60,
      );

  DmsAppState copyWith({
    bool? initialized,
    bool? loading,
    DeviceStatusSnapshot? status,
    List<PermissionEntry>? permissions,
    List<CapabilityEntry>? capabilities,
    List<SecurityEventEntry>? events,
    List<SmsEmergencyCommand>? smsCommands,
    AlarmConfiguration? alarmConfig,
    List<VoiceRecordingEntry>? voiceRecordings,
    ThemeMode? themeMode,
    String? appLanguage,
    int? reportingIntervalSec,
    String? errorMessage,
  }) {
    return DmsAppState(
      initialized: initialized ?? this.initialized,
      loading: loading ?? this.loading,
      status: status ?? this.status,
      permissions: permissions ?? this.permissions,
      capabilities: capabilities ?? this.capabilities,
      events: events ?? this.events,
      smsCommands: smsCommands ?? this.smsCommands,
      alarmConfig: alarmConfig ?? this.alarmConfig,
      voiceRecordings: voiceRecordings ?? this.voiceRecordings,
      themeMode: themeMode ?? this.themeMode,
      appLanguage: appLanguage ?? this.appLanguage,
      reportingIntervalSec: reportingIntervalSec ?? this.reportingIntervalSec,
      errorMessage: errorMessage,
    );
  }
}

class DmsController extends StateNotifier<DmsAppState> {
  DmsController(this._ref) : super(DmsAppState.initial()) {
    initializeFirstLaunch();
  }

  final Ref _ref;

  NativeBridgeService get _bridge => _ref.read(nativeBridgeProvider);
  DmsDatabase get _db => _ref.read(dmsDatabaseProvider);
  SecureCredentialStore get _credStore => _ref.read(credentialStoreProvider);
  RecoverySyncClient get _syncClient => _ref.read(syncClientProvider);

  /// First-launch experience (Section 6):
  /// 1. Initialize local DB 2. Device ID & credentials 3. Default settings
  /// 4. Detect Android version/OEM 5. Detect capabilities 6. Assess permissions
  /// 7. Open Home Dashboard immediately (no mandatory login/onboarding).
  Future<void> initializeFirstLaunch() async {
    try {
      await _db.database;
      final savedTheme = await _db.getSetting('theme_mode');
      final savedLang = await _db.getSetting('app_language') ?? 'en';
      final savedInterval =
          int.tryParse(await _db.getSetting('reporting_interval_sec') ?? '') ?? 60;

      final themeMode = switch (savedTheme) {
        'light' => ThemeMode.light,
        'system' => ThemeMode.system,
        _ => ThemeMode.dark,
      };

      state = state.copyWith(
        themeMode: themeMode,
        appLanguage: savedLang,
        reportingIntervalSec: savedInterval,
      );

      await refreshAll();
      state = state.copyWith(initialized: true, loading: false);
    } catch (e) {
      state = state.copyWith(
        initialized: true,
        loading: false,
        errorMessage: 'Initialization notice: $e',
      );
    }
  }

  Future<void> refreshAll() async {
    try {
      final results = await Future.wait([
        _bridge.getDeviceIdentityAndStatus(),
        _bridge.getPermissionsReport(),
        _bridge.getCapabilitiesReport(),
        _bridge.getSecurityEvents(),
        _bridge.getSmsEmergencySheet(),
        _bridge.getAlarmConfig(),
        _bridge.listVoiceRecordings(),
      ]);

      var status = results[0] as DeviceStatusSnapshot;
      final identityRow = await _db.getDeviceIdentity();
      final enrollment = await _credStore.readEnrollment();

      await _db.upsertDeviceIdentity(
        appDeviceId: status.appDeviceId,
        manufacturer: status.manufacturer,
        model: status.model,
        androidVersion: status.androidVersion,
        appVersion: AppBranding.appVersion,
        portalEnrolled: enrollment != null,
        serverBaseUrl: enrollment?.serverUrl,
      );

      status = status.copyWith(
        nickname: identityRow?['nickname'] as String?,
        portalEnrolled: enrollment != null,
        serverBaseUrl: enrollment?.serverUrl,
      );

      state = state.copyWith(
        loading: false,
        status: status,
        permissions: results[1] as List<PermissionEntry>,
        capabilities: results[2] as List<CapabilityEntry>,
        events: results[3] as List<SecurityEventEntry>,
        smsCommands: results[4] as List<SmsEmergencyCommand>,
        alarmConfig: results[5] as AlarmConfiguration,
        voiceRecordings: results[6] as List<VoiceRecordingEntry>,
        errorMessage: null,
      );
    } catch (e) {
      state = state.copyWith(loading: false, errorMessage: e.toString());
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    final raw = switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
    };
    await _db.setSetting('theme_mode', raw);
    state = state.copyWith(themeMode: mode);
  }

  Future<void> setAppLanguage(String lang) async {
    await _db.setSetting('app_language', lang);
    state = state.copyWith(appLanguage: lang);
  }

  Future<void> setDeviceNickname(String nickname) async {
    await _db.upsertDeviceIdentity(
      appDeviceId: state.status.appDeviceId,
      nickname: nickname.trim(),
    );
    state = state.copyWith(status: state.status.copyWith(nickname: nickname.trim()));
  }

  Future<List<SmsEmergencyCommand>> generateSmsSheet({
    int validityDays = 365,
    int pairCount = 5,
  }) async {
    final sheet = await _bridge.generateSmsEmergencySheet(
      validityDays: validityDays,
      pairCount: pairCount,
    );
    await refreshAll();
    return sheet;
  }

  Future<List<String>> configureRecoveryPin(String pin) async {
    final codes = await _bridge.configureEmergencyRecoveryPin(pin);
    await refreshAll();
    return codes;
  }

  Future<void> saveAlarmConfig(AlarmConfiguration config) async {
    await _bridge.saveAlarmConfig(config);
    state = state.copyWith(alarmConfig: config);
  }

  Future<void> setReportingInterval(int seconds) async {
    await _db.setSetting('reporting_interval_sec', seconds.toString());
    await _bridge.setReportingIntervalSec(seconds);
    state = state.copyWith(reportingIntervalSec: seconds);
  }

  Future<void> setDemoMode(bool enabled) async {
    await _bridge.setDemoMode(enabled);
    await refreshAll();
  }

  Future<void> setProtectionArmed(bool armed) async {
    await _bridge.setProtectionArmed(armed);
    await refreshAll();
  }

  Future<void> setTriggerChannelPreferences({
    required bool smsEnabled,
    required bool whatsappEnabled,
    required bool emailEnabled,
    required bool otherNotifEnabled,
  }) async {
    await _bridge.setTriggerChannelPreferences(
      smsEnabled: smsEnabled,
      whatsappEnabled: whatsappEnabled,
      emailEnabled: emailEnabled,
      otherNotifEnabled: otherNotifEnabled,
    );
    await refreshAll();
  }

  Future<void> saveCustomCommandKey(String key) async {
    await _bridge.configureCustomCommandKey(key);
    await refreshAll();
  }

  Future<void> clearCustomCommandKey() async {
    await _bridge.clearCustomCommandKey();
    await refreshAll();
  }

  Future<void> markSetupCompleted() async {
    await _bridge.setSetupCompleted(true);
    await refreshAll();
  }

  Future<EnrollmentResult> enrollInRecoveryPortal(String serverBaseUrl) async {
    final res = await _syncClient.enrollDevice(
      serverBaseUrl: serverBaseUrl,
      appDeviceId: state.status.appDeviceId,
      nickname: state.status.nickname,
      manufacturer: state.status.manufacturer,
      model: state.status.model,
      androidVersion: state.status.androidVersion,
    );
    await _credStore.saveEnrollment(
      serverUrl: serverBaseUrl,
      keyId: res.keyId,
      deviceSecret: res.deviceSecret,
    );
    await _bridge.saveSyncEnrollment(
      serverUrl: serverBaseUrl,
      keyId: res.keyId,
      secret: res.deviceSecret,
    );
    await refreshAll();
    return res;
  }

  Future<void> unenrollFromRecoveryPortal({bool purge = true}) async {
    final enrolled = await _credStore.readEnrollment();
    if (enrolled != null) {
      try {
        await _syncClient.unenrollDevice(
          serverBaseUrl: enrolled.serverUrl,
          appDeviceId: state.status.appDeviceId,
          keyId: enrolled.keyId,
          deviceSecret: enrolled.deviceSecret,
          purge: purge,
        );
      } catch (_) {
        // Proceed with local unenrollment even when offline
      }
    }
    await _credStore.clearEnrollment();
    await _bridge.clearSyncEnrollment();
    await refreshAll();
  }
}

final dmsControllerProvider =
    StateNotifierProvider<DmsController, DmsAppState>((ref) {
  return DmsController(ref);
});
