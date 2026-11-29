import 'package:flutter/services.dart';
import '../shared/models/dms_models.dart';

/// Typed Flutter -> Native Android Kotlin Platform Channel Bridge.
class NativeBridgeService {
  static const MethodChannel _channel = MethodChannel('ke.co.kkdes.dms/native');

  Future<DeviceStatusSnapshot> getDeviceIdentityAndStatus() async {
    final map = await _channel
        .invokeMapMethod<Object?, Object?>('getDeviceIdentityAndStatus');
    if (map == null) return DeviceStatusSnapshot.empty();

    final battery = (map['battery'] as Map?) ?? const {};
    final conn = (map['connectivity'] as Map?) ?? const {};
    final mfr = (map['manufacturerInfo'] as Map?) ?? const {};
    final lastLocRaw = map['lastKnownLocation'] as Map?;

    return DeviceStatusSnapshot(
      appDeviceId: (map['appDeviceId'] as String?) ?? 'unknown',
      protectionMode:
          ProtectionMode.fromNative(map['protectionMode'] as String?),
      activeIncidentId: map['activeIncidentId'] as String?,
      smsCredentialsConfigured:
          (map['smsCredentialsConfigured'] as bool?) ?? false,
      emergencyPinConfigured: (map['emergencyPinConfigured'] as bool?) ?? false,
      deviceAdminEnabled: (map['deviceAdminEnabled'] as bool?) ?? false,
      deviceOwnerEnabled: (map['deviceOwnerEnabled'] as bool?) ?? false,
      gpsProviderEnabled: (map['gpsProviderEnabled'] as bool?) ?? false,
      pendingLocationCount: (map['pendingLocationCount'] as num?)?.toInt() ?? 0,
      lastSyncTimestampMs: (map['lastSyncTimestampMs'] as num?)?.toInt() ?? 0,
      lastTestTimestampMs: (map['lastTestTimestampMs'] as num?)?.toInt() ?? 0,
      batteryPercent: (battery['percentage'] as num?)?.toInt() ?? -1,
      isCharging: (battery['isCharging'] as bool?) ?? false,
      ignoringBatteryOpt:
          (battery['ignoringBatteryOptimizations'] as bool?) ?? false,
      connectivityLabel: (conn['statusLabel'] as String?) ?? 'OFFLINE',
      hasInternet: (conn['hasInternet'] as bool?) ?? false,
      smsCapable: (conn['smsCapable'] as bool?) ?? false,
      manufacturer: (mfr['manufacturer'] as String?) ?? 'Android',
      model: (mfr['model'] as String?) ?? 'Unknown',
      androidVersion: (mfr['androidVersion'] as String?) ?? 'Unknown',
      manufacturerGuidance: (mfr['guidance'] as String?) ?? '',
      lastKnownLocation:
          lastLocRaw != null ? LocationSnapshot.fromMap(lastLocRaw) : null,
      demoModeEnabled: (map['demoModeEnabled'] as bool?) ?? false,
      setupCompleted: (map['setupCompleted'] as bool?) ?? false,
      customKeyConfigured: (map['customKeyConfigured'] as bool?) ?? false,
      notificationListenerEnabled:
          (map['notificationListenerEnabled'] as bool?) ?? false,
      protectionArmed: (map['protectionArmed'] as bool?) ?? false,
      smsTriggerEnabled: (map['smsTriggerEnabled'] as bool?) ?? true,
      whatsappTriggerEnabled: (map['whatsappTriggerEnabled'] as bool?) ?? true,
      emailTriggerEnabled: (map['emailTriggerEnabled'] as bool?) ?? true,
      otherNotificationsEnabled:
          (map['otherNotificationsEnabled'] as bool?) ?? true,
    );
  }

  Future<bool> setDemoMode(bool enabled) async {
    return (await _channel.invokeMethod<bool>(
          'setDemoMode',
          {'enabled': enabled},
        )) ??
        enabled;
  }

  Future<bool> setProtectionArmed(bool armed) async {
    return (await _channel.invokeMethod<bool>(
          'setProtectionArmed',
          {'armed': armed},
        )) ??
        armed;
  }

  Future<void> setTriggerChannelPreferences({
    required bool smsEnabled,
    required bool whatsappEnabled,
    required bool emailEnabled,
    required bool otherNotifEnabled,
  }) async {
    await _channel.invokeMethod('setTriggerChannelPreferences', {
      'smsEnabled': smsEnabled,
      'whatsappEnabled': whatsappEnabled,
      'emailEnabled': emailEnabled,
      'otherNotifEnabled': otherNotifEnabled,
    });
  }

  Future<void> setSetupCompleted(bool completed) async {
    await _channel.invokeMethod('setSetupCompleted', {'completed': completed});
  }

  Future<bool> verifySetupCredentialOnly(String credential) async {
    final res = await _channel.invokeMapMethod<Object?, Object?>(
      'verifySetupCredentialOnly',
      {'credential': credential},
    );
    return (res?['verified'] as bool?) ?? false;
  }

  Future<void> configureCustomCommandKey(String key) async {
    await _channel.invokeMethod('configureCustomCommandKey', {'key': key});
  }

  Future<void> clearCustomCommandKey() async {
    await _channel.invokeMethod('clearCustomCommandKey');
  }

  Future<void> openNotificationListenerSettings() async {
    await _channel.invokeMethod('openNotificationListenerSettings');
  }

  Future<Map<Object?, Object?>> testIncomingCommandMessage(
    String message, {
    String source = 'MANUAL_TEST',
  }) async {
    return (await _channel.invokeMapMethod<Object?, Object?>(
          'testIncomingCommandMessage',
          {'message': message, 'source': source},
        )) ??
        const {};
  }

  Future<List<PermissionEntry>> getPermissionsReport() async {
    final list = await _channel.invokeListMethod<dynamic>('getPermissionsReport');
    if (list == null) return const [];
    return list.map((raw) {
      final m = raw as Map<Object?, Object?>;
      return PermissionEntry(
        id: m['id'] as String,
        name: m['name'] as String,
        granted: m['granted'] as bool,
        required: m['required'] as bool,
        purpose: m['purpose'] as String,
        consequence: m['consequence'] as String,
      );
    }).toList();
  }

  Future<List<CapabilityEntry>> getCapabilitiesReport() async {
    final list =
        await _channel.invokeListMethod<dynamic>('getCapabilitiesReport');
    if (list == null) return const [];
    return list.map((raw) {
      final m = raw as Map<Object?, Object?>;
      return CapabilityEntry(
        id: m['id'] as String,
        title: m['title'] as String,
        status: m['status'] as String,
        explanation: m['explanation'] as String,
      );
    }).toList();
  }

  Future<List<SecurityEventEntry>> getSecurityEvents() async {
    final list = await _channel.invokeListMethod<dynamic>('getSecurityEvents');
    if (list == null) return const [];
    return list.map((raw) {
      final m = raw as Map<Object?, Object?>;
      return SecurityEventEntry(
        id: m['id'] as String,
        category: m['category'] as String,
        timestampMs: (m['timestampMs'] as num).toInt(),
        incidentId: m['incidentId'] as String?,
        result: m['result'] as String,
        details: m['details'] as String,
      );
    }).toList();
  }

  Future<List<SmsEmergencyCommand>> generateSmsEmergencySheet({
    int validityDays = 365,
    int pairCount = 5,
  }) async {
    final list = await _channel.invokeListMethod<dynamic>(
      'generateSmsEmergencySheet',
      {'validityDays': validityDays, 'pairCount': pairCount},
    );
    return _mapSmsSheet(list);
  }

  Future<List<SmsEmergencyCommand>> getSmsEmergencySheet() async {
    final list = await _channel.invokeListMethod<dynamic>('getSmsEmergencySheet');
    return _mapSmsSheet(list);
  }

  List<SmsEmergencyCommand> _mapSmsSheet(List<dynamic>? list) {
    if (list == null) return const [];
    return list.map((raw) {
      final m = raw as Map<Object?, Object?>;
      return SmsEmergencyCommand(
        action: m['action'] as String,
        nonce: m['nonce'] as String,
        expiresAtEpochSec: (m['expiresAtEpochSec'] as num).toInt(),
        commandText: m['commandText'] as String,
        used: (m['used'] as bool?) ?? false,
      );
    }).toList();
  }

  Future<List<String>> configureEmergencyRecoveryPin(String pin) async {
    final res = await _channel.invokeMapMethod<Object?, Object?>(
      'configureEmergencyRecoveryPin',
      {'pin': pin},
    );
    final codes = (res?['backupCodes'] as List?) ?? const [];
    return codes.cast<String>();
  }

  Future<bool> verifyEmergencyRecovery(String credential) async {
    final res = await _channel.invokeMapMethod<Object?, Object?>(
      'verifyEmergencyRecovery',
      {'credential': credential},
    );
    return (res?['verified'] as bool?) ?? false;
  }

  Future<Map<Object?, Object?>> requestDeviceAdmin() async {
    return (await _channel.invokeMapMethod<Object?, Object?>('requestDeviceAdmin')) ??
        const {};
  }

  Future<Map<Object?, Object?>> testDeviceLock() async {
    return (await _channel.invokeMapMethod<Object?, Object?>('testDeviceLock')) ??
        const {};
  }

  Future<void> openBatteryOptimizationSettings() async {
    await _channel.invokeMethod('openBatteryOptimizationSettings');
  }

  Future<void> openAppSettings() async {
    await _channel.invokeMethod('openAppSettings');
  }

  Future<void> openAppNotificationSettings() async {
    await _channel.invokeMethod('openAppNotificationSettings');
  }

  Future<void> openLocationSettings() async {
    await _channel.invokeMethod('openLocationSettings');
  }

  Future<void> openSecuritySettings() async {
    await _channel.invokeMethod('openSecuritySettings');
  }

  Future<void> openOverlayPermissionSettings() async {
    await _channel.invokeMethod('openOverlayPermissionSettings');
  }

  Future<void> openInternetConnectivityPanel() async {
    await _channel.invokeMethod('openInternetConnectivityPanel');
  }

  Future<AlarmConfiguration> getAlarmConfig() async {
    final m = await _channel.invokeMapMethod<Object?, Object?>('getAlarmConfig');
    if (m == null) return const AlarmConfiguration();
    return AlarmConfiguration.fromMap(m);
  }

  Future<void> saveAlarmConfig(AlarmConfiguration config) async {
    await _channel.invokeMethod('saveAlarmConfig', config.toMap());
  }

  Future<void> previewAlarm(AlarmConfiguration config) async {
    await _channel.invokeMethod('previewAlarm', config.toMap());
  }

  Future<void> stopAlarm() async {
    await _channel.invokeMethod('stopAlarm');
  }

  Future<void> previewVoiceAnnouncement(AlarmConfiguration config) async {
    await _channel.invokeMethod('previewVoiceAnnouncement', config.toMap());
  }

  Future<Map<Object?, Object?>> startVoiceRecording(String name) async {
    return (await _channel.invokeMapMethod<Object?, Object?>(
          'startVoiceRecording',
          {'name': name},
        )) ??
        const {};
  }

  Future<bool> pauseVoiceRecording() async =>
      (await _channel.invokeMethod<bool>('pauseVoiceRecording')) ?? false;

  Future<bool> resumeVoiceRecording() async =>
      (await _channel.invokeMethod<bool>('resumeVoiceRecording')) ?? false;

  Future<Map<Object?, Object?>> stopVoiceRecording() async {
    return (await _channel.invokeMapMethod<Object?, Object?>(
          'stopVoiceRecording',
        )) ??
        const {};
  }

  Future<List<VoiceRecordingEntry>> listVoiceRecordings() async {
    final list = await _channel.invokeListMethod<dynamic>('listVoiceRecordings');
    if (list == null) return const [];
    return list.map((raw) {
      final m = raw as Map<Object?, Object?>;
      return VoiceRecordingEntry(
        name: m['name'] as String,
        path: m['path'] as String,
        sizeBytes: (m['sizeBytes'] as num).toInt(),
        modifiedAtMs: (m['modifiedAtMs'] as num).toInt(),
      );
    }).toList();
  }

  Future<bool> renameVoiceRecording(String path, String newName) async {
    final res = await _channel.invokeMapMethod<Object?, Object?>(
      'renameVoiceRecording',
      {'path': path, 'newName': newName},
    );
    return (res?['success'] as bool?) ?? false;
  }

  Future<bool> deleteVoiceRecording(String path) async =>
      (await _channel.invokeMethod<bool>('deleteVoiceRecording', {'path': path})) ??
      false;

  Future<bool> previewVoiceRecording(String path) async =>
      (await _channel.invokeMethod<bool>('previewVoiceRecording', {'path': path})) ??
      false;

  Future<void> stopVoicePreview() async =>
      _channel.invokeMethod('stopVoicePreview');

  Future<Map<Object?, Object?>> testGpsAcquisition() async {
    return (await _channel.invokeMapMethod<Object?, Object?>(
          'testGpsAcquisition',
        )) ??
        const {};
  }

  Future<void> setReportingIntervalSec(int seconds) async {
    await _channel.invokeMethod('setReportingIntervalSec', {'seconds': seconds});
  }

  Future<Map<Object?, Object?>> runControlledSmsSelfTest(String action) async {
    return (await _channel.invokeMapMethod<Object?, Object?>(
          'runControlledSmsSelfTest',
          {'action': action},
        )) ??
        const {};
  }

  Future<void> markProtectionTestPassed() async {
    await _channel.invokeMethod('markProtectionTestPassed');
  }

  Future<void> saveSyncEnrollment({
    required String serverUrl,
    required String keyId,
    required String secret,
  }) async {
    await _channel.invokeMethod('saveSyncEnrollment', {
      'serverUrl': serverUrl,
      'keyId': keyId,
      'secret': secret,
    });
  }

  Future<void> clearSyncEnrollment() async {
    await _channel.invokeMethod('clearSyncEnrollment');
  }

  Future<void> triggerImmediateSync() async {
    await _channel.invokeMethod('triggerImmediateSync');
  }
}
