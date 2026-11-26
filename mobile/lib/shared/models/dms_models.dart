import 'package:flutter/foundation.dart';

enum ProtectionMode {
  unconfigured,
  normal,
  protectionReady,
  lostMode,
  recoveryPending,
  recovered,
  protectionDegraded;

  static ProtectionMode fromNative(String? raw) {
    switch (raw?.toUpperCase()) {
      case 'NORMAL':
        return ProtectionMode.normal;
      case 'PROTECTION_READY':
        return ProtectionMode.protectionReady;
      case 'LOST_MODE':
        return ProtectionMode.lostMode;
      case 'RECOVERY_PENDING':
        return ProtectionMode.recoveryPending;
      case 'RECOVERED':
        return ProtectionMode.recovered;
      case 'PROTECTION_DEGRADED':
        return ProtectionMode.protectionDegraded;
      default:
        return ProtectionMode.unconfigured;
    }
  }

  String get displayLabel {
    switch (this) {
      case ProtectionMode.protectionReady:
        return 'Protection Ready';
      case ProtectionMode.lostMode:
        return 'Lost Mode Active';
      case ProtectionMode.protectionDegraded:
        return 'Protection Degraded';
      case ProtectionMode.recoveryPending:
        return 'Recovery Pending';
      case ProtectionMode.recovered:
        return 'Recovered';
      case ProtectionMode.normal:
        return 'Normal Mode';
      case ProtectionMode.unconfigured:
        return 'Protection Not Configured';
    }
  }
}

@immutable
class LocationSnapshot {
  const LocationSnapshot({
    required this.latitude,
    required this.longitude,
    required this.accuracyMeters,
    required this.provider,
    required this.recordedAt,
    this.batteryPercent,
  });

  final double latitude;
  final double longitude;
  final double accuracyMeters;
  final String provider;
  final String recordedAt;
  final int? batteryPercent;

  factory LocationSnapshot.fromMap(Map<Object?, Object?> map) {
    return LocationSnapshot(
      latitude: (map['latitude'] as num?)?.toDouble() ?? 0.0,
      longitude: (map['longitude'] as num?)?.toDouble() ?? 0.0,
      accuracyMeters: (map['accuracyMeters'] as num?)?.toDouble() ?? 0.0,
      provider: (map['provider'] as String?) ?? 'gnss',
      recordedAt: (map['recordedAt'] as String?) ?? '',
      batteryPercent: (map['batteryPercent'] as num?)?.toInt(),
    );
  }
}

@immutable
class DeviceStatusSnapshot {
  const DeviceStatusSnapshot({
    required this.appDeviceId,
    required this.protectionMode,
    this.activeIncidentId,
    required this.smsCredentialsConfigured,
    required this.emergencyPinConfigured,
    required this.deviceAdminEnabled,
    required this.deviceOwnerEnabled,
    required this.gpsProviderEnabled,
    required this.pendingLocationCount,
    required this.lastSyncTimestampMs,
    required this.lastTestTimestampMs,
    required this.batteryPercent,
    required this.isCharging,
    required this.ignoringBatteryOpt,
    required this.connectivityLabel,
    required this.hasInternet,
    required this.smsCapable,
    required this.manufacturer,
    required this.model,
    required this.androidVersion,
    required this.manufacturerGuidance,
    this.lastKnownLocation,
    this.nickname,
    this.portalEnrolled = false,
    this.serverBaseUrl,
    this.demoModeEnabled = false,
    this.setupCompleted = false,
    this.customKeyConfigured = false,
    this.notificationListenerEnabled = false,
    this.protectionArmed = false,
    this.smsTriggerEnabled = true,
    this.whatsappTriggerEnabled = true,
    this.emailTriggerEnabled = true,
    this.otherNotificationsEnabled = true,
  });

  final String appDeviceId;
  final ProtectionMode protectionMode;
  final String? activeIncidentId;
  final bool smsCredentialsConfigured;
  final bool emergencyPinConfigured;
  final bool deviceAdminEnabled;
  final bool deviceOwnerEnabled;
  final bool gpsProviderEnabled;
  final int pendingLocationCount;
  final int lastSyncTimestampMs;
  final int lastTestTimestampMs;
  final int batteryPercent;
  final bool isCharging;
  final bool ignoringBatteryOpt;
  final String connectivityLabel;
  final bool hasInternet;
  final bool smsCapable;
  final String manufacturer;
  final String model;
  final String androidVersion;
  final String manufacturerGuidance;
  final LocationSnapshot? lastKnownLocation;
  final String? nickname;
  final bool portalEnrolled;
  final String? serverBaseUrl;
  final bool demoModeEnabled;
  final bool setupCompleted;
  final bool customKeyConfigured;
  final bool notificationListenerEnabled;
  final bool protectionArmed;
  final bool smsTriggerEnabled;
  final bool whatsappTriggerEnabled;
  final bool emailTriggerEnabled;
  final bool otherNotificationsEnabled;

  factory DeviceStatusSnapshot.empty() => const DeviceStatusSnapshot(
        appDeviceId: 'initializing...',
        protectionMode: ProtectionMode.unconfigured,
        smsCredentialsConfigured: false,
        emergencyPinConfigured: false,
        deviceAdminEnabled: false,
        deviceOwnerEnabled: false,
        gpsProviderEnabled: false,
        pendingLocationCount: 0,
        lastSyncTimestampMs: 0,
        lastTestTimestampMs: 0,
        batteryPercent: -1,
        isCharging: false,
        ignoringBatteryOpt: false,
        connectivityLabel: 'UNKNOWN',
        hasInternet: false,
        smsCapable: false,
        manufacturer: 'Android',
        model: 'Device',
        androidVersion: '10+',
        manufacturerGuidance: '',
      );

  DeviceStatusSnapshot copyWith({
    String? nickname,
    bool? portalEnrolled,
    String? serverBaseUrl,
    bool? demoModeEnabled,
  }) {
    return DeviceStatusSnapshot(
      appDeviceId: appDeviceId,
      protectionMode: protectionMode,
      activeIncidentId: activeIncidentId,
      smsCredentialsConfigured: smsCredentialsConfigured,
      emergencyPinConfigured: emergencyPinConfigured,
      deviceAdminEnabled: deviceAdminEnabled,
      deviceOwnerEnabled: deviceOwnerEnabled,
      gpsProviderEnabled: gpsProviderEnabled,
      pendingLocationCount: pendingLocationCount,
      lastSyncTimestampMs: lastSyncTimestampMs,
      lastTestTimestampMs: lastTestTimestampMs,
      batteryPercent: batteryPercent,
      isCharging: isCharging,
      ignoringBatteryOpt: ignoringBatteryOpt,
      connectivityLabel: connectivityLabel,
      hasInternet: hasInternet,
      smsCapable: smsCapable,
      manufacturer: manufacturer,
      model: model,
      androidVersion: androidVersion,
      manufacturerGuidance: manufacturerGuidance,
      lastKnownLocation: lastKnownLocation,
      nickname: nickname ?? this.nickname,
      portalEnrolled: portalEnrolled ?? this.portalEnrolled,
      serverBaseUrl: serverBaseUrl ?? this.serverBaseUrl,
      demoModeEnabled: demoModeEnabled ?? this.demoModeEnabled,
      setupCompleted: setupCompleted,
      customKeyConfigured: customKeyConfigured,
      notificationListenerEnabled: notificationListenerEnabled,
      protectionArmed: protectionArmed,
      smsTriggerEnabled: smsTriggerEnabled,
      whatsappTriggerEnabled: whatsappTriggerEnabled,
      emailTriggerEnabled: emailTriggerEnabled,
      otherNotificationsEnabled: otherNotificationsEnabled,
    );
  }
}

@immutable
class PermissionEntry {
  const PermissionEntry({
    required this.id,
    required this.name,
    required this.granted,
    required this.required,
    required this.purpose,
    required this.consequence,
  });

  final String id;
  final String name;
  final bool granted;
  final bool required;
  final String purpose;
  final String consequence;
}

@immutable
class CapabilityEntry {
  const CapabilityEntry({
    required this.id,
    required this.title,
    required this.status,
    required this.explanation,
  });

  final String id;
  final String title;
  final String status;
  final String explanation;
}

@immutable
class SmsEmergencyCommand {
  const SmsEmergencyCommand({
    required this.action,
    required this.nonce,
    required this.expiresAtEpochSec,
    required this.commandText,
    required this.used,
  });

  final String action;
  final String nonce;
  final int expiresAtEpochSec;
  final String commandText;
  final bool used;
}

@immutable
class SecurityEventEntry {
  const SecurityEventEntry({
    required this.id,
    required this.category,
    required this.timestampMs,
    this.incidentId,
    required this.result,
    required this.details,
  });

  final String id;
  final String category;
  final int timestampMs;
  final String? incidentId;
  final String result;
  final String details;
}

@immutable
class VoiceRecordingEntry {
  const VoiceRecordingEntry({
    required this.name,
    required this.path,
    required this.sizeBytes,
    required this.modifiedAtMs,
  });

  final String name;
  final String path;
  final int sizeBytes;
  final int modifiedAtMs;
}

@immutable
class AlarmConfiguration {
  const AlarmConfiguration({
    this.profileId = 'alarm_standard_siren',
    this.safeVolumePercent = 100,
    this.alarmDurationSec = 30,
    this.pauseDurationSec = 15,
    this.voiceAnnouncementEveryCycles = 1,
    this.ttsLanguage = 'en',
    this.customMessage =
        'Security alert. This device is protected by Mulika Mwizi and has been reported missing. Please return it to its rightful owner.',
    this.primaryRecoveryPhone = '',
    this.alternativeRecoveryPhone = '',
    this.displayRecoveryPhone = true,
    this.announceRecoveryPhone = true,
    this.activeVoiceRecordingPath = '',
    this.importedAudioPath = '',
    this.batteryConservationEnabled = true,
  });

  final String profileId;
  final int safeVolumePercent;
  final int alarmDurationSec;
  final int pauseDurationSec;
  final int voiceAnnouncementEveryCycles;
  final String ttsLanguage;
  final String customMessage;
  final String primaryRecoveryPhone;
  final String alternativeRecoveryPhone;
  final bool displayRecoveryPhone;
  final bool announceRecoveryPhone;
  final String activeVoiceRecordingPath;
  final String importedAudioPath;
  final bool batteryConservationEnabled;

  AlarmConfiguration copyWith({
    String? profileId,
    int? safeVolumePercent,
    int? alarmDurationSec,
    int? pauseDurationSec,
    int? voiceAnnouncementEveryCycles,
    String? ttsLanguage,
    String? customMessage,
    String? primaryRecoveryPhone,
    String? alternativeRecoveryPhone,
    bool? displayRecoveryPhone,
    bool? announceRecoveryPhone,
    String? activeVoiceRecordingPath,
    String? importedAudioPath,
    bool? batteryConservationEnabled,
  }) {
    return AlarmConfiguration(
      profileId: profileId ?? this.profileId,
      safeVolumePercent: safeVolumePercent ?? this.safeVolumePercent,
      alarmDurationSec: alarmDurationSec ?? this.alarmDurationSec,
      pauseDurationSec: pauseDurationSec ?? this.pauseDurationSec,
      voiceAnnouncementEveryCycles:
          voiceAnnouncementEveryCycles ?? this.voiceAnnouncementEveryCycles,
      ttsLanguage: ttsLanguage ?? this.ttsLanguage,
      customMessage: customMessage ?? this.customMessage,
      primaryRecoveryPhone: primaryRecoveryPhone ?? this.primaryRecoveryPhone,
      alternativeRecoveryPhone:
          alternativeRecoveryPhone ?? this.alternativeRecoveryPhone,
      displayRecoveryPhone: displayRecoveryPhone ?? this.displayRecoveryPhone,
      announceRecoveryPhone:
          announceRecoveryPhone ?? this.announceRecoveryPhone,
      activeVoiceRecordingPath:
          activeVoiceRecordingPath ?? this.activeVoiceRecordingPath,
      importedAudioPath: importedAudioPath ?? this.importedAudioPath,
      batteryConservationEnabled:
          batteryConservationEnabled ?? this.batteryConservationEnabled,
    );
  }

  Map<String, Object?> toMap() => {
        'profileId': profileId,
        'safeVolumePercent': safeVolumePercent,
        'alarmDurationSec': alarmDurationSec,
        'pauseDurationSec': pauseDurationSec,
        'voiceAnnouncementEveryCycles': voiceAnnouncementEveryCycles,
        'ttsLanguage': ttsLanguage,
        'customMessage': customMessage,
        'primaryRecoveryPhone': primaryRecoveryPhone,
        'alternativeRecoveryPhone': alternativeRecoveryPhone,
        'displayRecoveryPhone': displayRecoveryPhone,
        'announceRecoveryPhone': announceRecoveryPhone,
        'activeVoiceRecordingPath': activeVoiceRecordingPath,
        'importedAudioPath': importedAudioPath,
        'batteryConservationEnabled': batteryConservationEnabled,
      };

  factory AlarmConfiguration.fromMap(Map<Object?, Object?> m) {
    return AlarmConfiguration(
      profileId: (m['profileId'] as String?) ?? 'alarm_standard_siren',
      safeVolumePercent: (m['safeVolumePercent'] as num?)?.toInt() ?? 85,
      alarmDurationSec: (m['alarmDurationSec'] as num?)?.toInt() ?? 30,
      pauseDurationSec: (m['pauseDurationSec'] as num?)?.toInt() ?? 15,
      voiceAnnouncementEveryCycles:
          (m['voiceAnnouncementEveryCycles'] as num?)?.toInt() ?? 1,
      ttsLanguage: (m['ttsLanguage'] as String?) ?? 'en',
      customMessage: (m['customMessage'] as String?) ?? '',
      primaryRecoveryPhone: (m['primaryRecoveryPhone'] as String?) ?? '',
      alternativeRecoveryPhone:
          (m['alternativeRecoveryPhone'] as String?) ?? '',
      displayRecoveryPhone: (m['displayRecoveryPhone'] as bool?) ?? true,
      announceRecoveryPhone: (m['announceRecoveryPhone'] as bool?) ?? true,
      activeVoiceRecordingPath:
          (m['activeVoiceRecordingPath'] as String?) ?? '',
      importedAudioPath: (m['importedAudioPath'] as String?) ?? '',
      batteryConservationEnabled:
          (m['batteryConservationEnabled'] as bool?) ?? true,
    );
  }
}
