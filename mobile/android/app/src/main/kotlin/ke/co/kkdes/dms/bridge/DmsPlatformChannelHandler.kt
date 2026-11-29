package ke.co.kkdes.dms.bridge

import android.app.Activity
import android.content.Intent
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import ke.co.kkdes.dms.admin.DeviceLockManager
import ke.co.kkdes.dms.alarm.RecoveryAlarmEngine
import ke.co.kkdes.dms.audio.RecoveryTtsManager
import ke.co.kkdes.dms.audio.VoiceRecorderManager
import ke.co.kkdes.dms.capability.EnterpriseCapabilityManager
import ke.co.kkdes.dms.crypto.CryptographicAuthManager
import ke.co.kkdes.dms.gps.GpsRecoveryEngine
import ke.co.kkdes.dms.lostmode.LostModeController
import ke.co.kkdes.dms.monitoring.BatteryMonitor
import ke.co.kkdes.dms.monitoring.ConnectivityMonitor
import ke.co.kkdes.dms.permissions.PermissionManager
import ke.co.kkdes.dms.service.LostModeForegroundService
import ke.co.kkdes.dms.sms.SmsCommandEngine
import ke.co.kkdes.dms.state.AlarmConfig
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import ke.co.kkdes.dms.sync.LocationSyncWorker

/**
 * Typed Flutter <-> Kotlin MethodChannel Contract (ke.co.kkdes.dms/native).
 * Returns explicit structured responses (success, failure, unsupported).
 */
class DmsPlatformChannelHandler(
    private val activity: Activity
) : MethodChannel.MethodCallHandler {

    private val ctx = activity.applicationContext
    private val authManager by lazy { CryptographicAuthManager(ctx) }
    private val stateStore by lazy { ProtectionStateStore(ctx) }
    private val lockManager by lazy { DeviceLockManager(ctx) }
    private val enterpriseManager by lazy { EnterpriseCapabilityManager(ctx) }
    private val alarmEngine by lazy { RecoveryAlarmEngine(ctx) }
    private val ttsManager by lazy { RecoveryTtsManager(ctx) }
    private val voiceRecorder by lazy { VoiceRecorderManager(ctx) }
    private val gpsEngine by lazy { GpsRecoveryEngine(ctx) }
    private val batteryMonitor by lazy { BatteryMonitor(ctx) }
    private val connectivityMonitor by lazy { ConnectivityMonitor(ctx) }
    private val permissionManager by lazy { PermissionManager(ctx) }
    private val lostModeController by lazy { LostModeController(ctx) }
    private val smsEngine by lazy { SmsCommandEngine(ctx) }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        try {
            when (call.method) {
                "getDeviceIdentityAndStatus" -> {
                    val lastLoc = stateStore.getLastKnownLocation()
                    val payload = mapOf(
                        "appDeviceId" to authManager.getOrCreateAppDeviceId(),
                        "demoModeEnabled" to stateStore.isDemoModeEnabled(),
                        "setupCompleted" to stateStore.isSetupCompleted(),
                        "protectionArmed" to stateStore.isProtectionArmed(),
                        "smsTriggerEnabled" to stateStore.isSmsTriggerEnabled(),
                        "whatsappTriggerEnabled" to stateStore.isWhatsappTriggerEnabled(),
                        "emailTriggerEnabled" to stateStore.isEmailTriggerEnabled(),
                        "otherNotificationsEnabled" to stateStore.isOtherNotificationsTriggerEnabled(),
                        "protectionMode" to stateStore.getProtectionMode().name,
                        "activeIncidentId" to stateStore.getActiveIncidentId(),
                        "smsCredentialsConfigured" to authManager.hasSmsCredentialsConfigured(),
                        "customKeyConfigured" to authManager.hasCustomPassphraseConfigured(),
                        "notificationListenerEnabled" to permissionManager.isNotificationListenerEnabled(),
                        "emergencyPinConfigured" to authManager.hasEmergencyRecoveryPinConfigured(),
                        "deviceAdminEnabled" to lockManager.isAdminActive(),
                        "deviceOwnerEnabled" to lockManager.isDeviceOwner(),
                        "gpsProviderEnabled" to gpsEngine.isGpsProviderEnabled(),
                        "pendingLocationCount" to stateStore.getPendingLocations().size,
                        "lastSyncTimestampMs" to stateStore.getLastSyncTimestampMs(),
                        "lastTestTimestampMs" to stateStore.getLastTestTimestampMs(),
                        "battery" to batteryMonitor.getBatterySnapshot(),
                        "connectivity" to connectivityMonitor.getConnectivitySnapshot(),
                        "manufacturerInfo" to enterpriseManager.getManufacturerGuidance(),
                        "lastKnownLocation" to lastLoc?.let {
                            mapOf(
                                "latitude" to it.optDouble("latitude"),
                                "longitude" to it.optDouble("longitude"),
                                "accuracyMeters" to it.optDouble("accuracyMeters"),
                                "provider" to it.optString("provider"),
                                "recordedAt" to it.optString("recordedAt"),
                                "batteryPercent" to it.optInt("batteryPercent", -1)
                            )
                        }
                    )
                    result.success(payload)
                }

                "getPermissionsReport" -> result.success(permissionManager.getPermissionReport())
                "getCapabilitiesReport" -> result.success(enterpriseManager.assessAllCapabilities())
                "getSecurityEvents" -> result.success(stateStore.getSecurityEvents())

                "generateSmsEmergencySheet" -> {
                    val days = call.argument<Int>("validityDays") ?: 365
                    val pairs = call.argument<Int>("pairCount") ?: 5
                    val items = authManager.generateSmsKeyAndEmergencySheet(days, pairs)
                    stateStore.appendSecurityEvent(
                        category = "PROTECTION_CONFIGURED",
                        result = "SUCCESS",
                        details = "Generated new device-specific HMAC SMS key and $pairs emergency command pairs."
                    )
                    recalculateReadiness()
                    result.success(
                        items.map {
                            mapOf(
                                "action" to it.action,
                                "nonce" to it.nonce,
                                "expiresAtEpochSec" to it.expiresAtEpochSec,
                                "commandText" to it.commandText,
                                "used" to it.used
                            )
                        }
                    )
                }

                "getSmsEmergencySheet" -> {
                    val items = authManager.getIssuedEmergencySheet()
                    result.success(
                        items.map {
                            mapOf(
                                "action" to it.action,
                                "nonce" to it.nonce,
                                "expiresAtEpochSec" to it.expiresAtEpochSec,
                                "commandText" to it.commandText,
                                "used" to it.used
                            )
                        }
                    )
                }

                "configureEmergencyRecoveryPin" -> {
                    val pin = call.argument<String>("pin")
                        ?: return result.error("INVALID_ARG", "PIN is required", null)
                    val backupCodes = authManager.configureEmergencyRecoveryPin(pin)
                    stateStore.appendSecurityEvent(
                        category = "EMERGENCY_RECOVERY_CONFIGURED",
                        result = "SUCCESS",
                        details = "Local emergency recovery PIN and 6 offline backup codes configured."
                    )
                    recalculateReadiness()
                    result.success(mapOf("success" to true, "backupCodes" to backupCodes))
                }

                "verifyEmergencyRecovery" -> {
                    val credential = call.argument<String>("credential") ?: ""
                    val ok = authManager.verifyEmergencyRecoveryCredential(credential)
                    if (ok && stateStore.getProtectionMode() == ProtectionMode.LOST_MODE) {
                        lostModeController.deactivateLostMode("LOCAL_EMERGENCY_PIN")
                    }
                    result.success(mapOf("verified" to ok))
                }

                "requestDeviceAdmin" -> {
                    val launchedDirect = runCatching {
                        @Suppress("DEPRECATION")
                        activity.startActivityForResult(
                            lockManager.createActivationIntent(),
                            REQ_DEVICE_ADMIN
                        )
                        true
                    }.getOrDefault(false)

                    if (!launchedDirect) {
                        runCatching {
                            activity.startActivity(lockManager.createSecuritySettingsFallbackIntent())
                        }.onFailure {
                            activity.startActivity(permissionManager.openAppSettingsIntent())
                        }
                    }
                    result.success(
                        mapOf(
                            "launched" to true,
                            "directPrompt" to launchedDirect,
                            "alreadyEnabled" to lockManager.isAdminActive()
                        )
                    )
                }

                "testDeviceLock" -> {
                    val lockRes = lockManager.lockDeviceNow()
                    stateStore.appendSecurityEvent(
                        category = "PROTECTION_TEST_LOCK",
                        result = if (lockRes.success) "SUCCESS" else "FAILED",
                        details = lockRes.message
                    )
                    result.success(
                        mapOf(
                            "success" to lockRes.success,
                            "code" to lockRes.code,
                            "message" to lockRes.message
                        )
                    )
                }

                "openBatteryOptimizationSettings" -> {
                    val ok = runCatching {
                        activity.startActivity(permissionManager.openBatteryOptimizationSettingsIntent())
                        true
                    }.getOrElse {
                        runCatching {
                            activity.startActivity(permissionManager.openBatteryOptimizationListFallbackIntent())
                            true
                        }.getOrElse {
                            activity.startActivity(permissionManager.openAppSettingsIntent())
                            true
                        }
                    }
                    result.success(ok)
                }

                "openAppSettings" -> {
                    activity.startActivity(permissionManager.openAppSettingsIntent())
                    result.success(true)
                }

                "openNotificationListenerSettings" -> {
                    runCatching {
                        activity.startActivity(permissionManager.openNotificationListenerSettingsIntent())
                    }.onFailure {
                        activity.startActivity(permissionManager.openAppSettingsIntent())
                    }
                    result.success(true)
                }

                "openAppNotificationSettings" -> {
                    runCatching {
                        activity.startActivity(permissionManager.openAppNotificationSettingsIntent())
                    }.onFailure {
                        activity.startActivity(permissionManager.openAppSettingsIntent())
                    }
                    result.success(true)
                }

                "openLocationSettings" -> {
                    runCatching {
                        activity.startActivity(permissionManager.openLocationSettingsIntent())
                    }.onFailure {
                        activity.startActivity(permissionManager.openAppSettingsIntent())
                    }
                    result.success(true)
                }

                "openSecuritySettings" -> {
                    runCatching {
                        activity.startActivity(permissionManager.openSecuritySettingsIntent())
                    }.onFailure {
                        activity.startActivity(permissionManager.openAppSettingsIntent())
                    }
                    result.success(true)
                }

                "openOverlayPermissionSettings" -> {
                    runCatching {
                        activity.startActivity(permissionManager.openOverlayPermissionSettingsIntent())
                    }.onFailure {
                        activity.startActivity(permissionManager.openAppSettingsIntent())
                    }
                    result.success(true)
                }

                "openInternetConnectivityPanel" -> {
                    runCatching {
                        activity.startActivity(permissionManager.openInternetConnectivityPanelIntent())
                    }.onFailure {
                        activity.startActivity(permissionManager.openAppSettingsIntent())
                    }
                    result.success(true)
                }

                "configureCustomCommandKey" -> {
                    val key = call.argument<String>("key")
                        ?: return result.error("INVALID_ARG", "Custom key is required", null)
                    authManager.configureCustomPassphrase(key)
                    stateStore.appendSecurityEvent(
                        category = "CUSTOM_KEY_CONFIGURED",
                        result = "SUCCESS",
                        details = "Owner configured memorable DMS ACTIVATE / DMS DEACTIVATE command key (stored hashed in Keystore)."
                    )
                    recalculateReadiness()
                    result.success(mapOf("success" to true))
                }

                "clearCustomCommandKey" -> {
                    authManager.clearCustomPassphrase()
                    stateStore.appendSecurityEvent(
                        category = "CUSTOM_KEY_CLEARED",
                        result = "SUCCESS",
                        details = "Custom memorable DMS command key removed."
                    )
                    recalculateReadiness()
                    result.success(true)
                }

                "testIncomingCommandMessage" -> {
                    val messageText = call.argument<String>("message") ?: ""
                    val source = call.argument<String>("source") ?: "MANUAL_TEST"
                    val outcome = smsEngine.processIncomingSms(messageText, source = source)
                    result.success(
                        mapOf(
                            "matchedDmsProtocol" to outcome.matchedDmsProtocol,
                            "accepted" to outcome.accepted,
                            "action" to outcome.action,
                            "reasonCode" to outcome.reasonCode,
                            "message" to outcome.message
                        )
                    )
                }

                "getAlarmConfig" -> {
                    val cfg = stateStore.getAlarmConfig()
                    result.success(
                        mapOf(
                            "profileId" to cfg.profileId,
                            "safeVolumePercent" to cfg.safeVolumePercent,
                            "alarmDurationSec" to cfg.alarmDurationSec,
                            "pauseDurationSec" to cfg.pauseDurationSec,
                            "voiceAnnouncementEveryCycles" to cfg.voiceAnnouncementEveryCycles,
                            "ttsLanguage" to cfg.ttsLanguage,
                            "customMessage" to cfg.customMessage,
                            "primaryRecoveryPhone" to cfg.primaryRecoveryPhone,
                            "alternativeRecoveryPhone" to cfg.alternativeRecoveryPhone,
                            "displayRecoveryPhone" to cfg.displayRecoveryPhone,
                            "announceRecoveryPhone" to cfg.announceRecoveryPhone,
                            "activeVoiceRecordingPath" to cfg.activeVoiceRecordingPath,
                            "importedAudioPath" to cfg.importedAudioPath,
                            "batteryConservationEnabled" to cfg.batteryConservationEnabled
                        )
                    )
                }

                "saveAlarmConfig" -> {
                    val cfg = parseAlarmConfig(call)
                    stateStore.saveAlarmConfig(cfg)
                    result.success(true)
                }

                "previewAlarm" -> {
                    val cfg = parseAlarmConfig(call)
                    alarmEngine.previewAlarm(cfg)
                    result.success(true)
                }

                "stopAlarm" -> {
                    alarmEngine.stop()
                    val silenceIntent = Intent(ctx, LostModeForegroundService::class.java).apply {
                        action = LostModeForegroundService.ACTION_SILENCE_ALARM_ONLY
                    }
                    if (stateStore.getProtectionMode() == ProtectionMode.LOST_MODE) {
                        runCatching { ctx.startService(silenceIntent) }
                    }
                    result.success(true)
                }

                "previewVoiceAnnouncement" -> {
                    val cfg = parseAlarmConfig(call)
                    ttsManager.speakAnnouncement(cfg)
                    result.success(true)
                }

                "startVoiceRecording" -> {
                    val name = call.argument<String>("name") ?: "Recovery_Message"
                    result.success(voiceRecorder.startRecording(name))
                }

                "pauseVoiceRecording" -> result.success(voiceRecorder.pauseRecording())
                "resumeVoiceRecording" -> result.success(voiceRecorder.resumeRecording())
                "stopVoiceRecording" -> result.success(voiceRecorder.stopRecording())
                "listVoiceRecordings" -> result.success(voiceRecorder.listRecordings())
                "renameVoiceRecording" -> {
                    val path = call.argument<String>("path") ?: ""
                    val newName = call.argument<String>("newName") ?: ""
                    result.success(voiceRecorder.renameRecording(path, newName))
                }
                "deleteVoiceRecording" -> {
                    val path = call.argument<String>("path") ?: ""
                    result.success(voiceRecorder.deleteRecording(path))
                }
                "previewVoiceRecording" -> {
                    val path = call.argument<String>("path") ?: ""
                    result.success(voiceRecorder.previewRecording(path))
                }
                "stopVoicePreview" -> {
                    voiceRecorder.stopPreview()
                    result.success(true)
                }

                "testGpsAcquisition" -> result.success(gpsEngine.acquireSingleFixForTest())

                "setReportingIntervalSec" -> {
                    val sec = call.argument<Int>("seconds") ?: 60
                    stateStore.setReportingIntervalSec(sec)
                    result.success(true)
                }

                "runControlledSmsSelfTest" -> {
                    val action = call.argument<String>("action") ?: "ACTIVATE"
                    if (stateStore.isDemoModeEnabled()) {
                        if (!authManager.hasSmsCredentialsConfigured()) {
                            authManager.generateSmsKeyAndEmergencySheet(365, 5)
                        }
                        val signedCmd = authManager.generateSingleSignedCommand(action, 120)!!
                        val outcome = smsEngine.processIncomingSms(signedCmd)
                        if (outcome.accepted && action == "DEACTIVATE") {
                            stateStore.setLastTestTimestampMs(System.currentTimeMillis())
                        }
                        result.success(
                            mapOf(
                                "accepted" to outcome.accepted,
                                "action" to outcome.action,
                                "reasonCode" to outcome.reasonCode,
                                "message" to outcome.message
                            )
                        )
                    } else if (!authManager.hasEmergencyRecoveryPinConfigured()) {
                        result.success(
                            mapOf(
                                "accepted" to false,
                                "reasonCode" to "RECOVERY_PIN_REQUIRED",
                                "message" to "Configure your Local Emergency Recovery PIN before running a controlled Lost Mode test."
                            )
                        )
                    } else {
                        val signedCmd = authManager.generateSingleSignedCommand(action, 120)
                            ?: return result.success(
                                mapOf("accepted" to false, "reasonCode" to "UNCONFIGURED", "message" to "SMS keys not configured.")
                            )
                        val outcome = smsEngine.processIncomingSms(signedCmd)
                        if (outcome.accepted && action == "DEACTIVATE") {
                            stateStore.setLastTestTimestampMs(System.currentTimeMillis())
                        }
                        result.success(
                            mapOf(
                                "accepted" to outcome.accepted,
                                "action" to outcome.action,
                                "reasonCode" to outcome.reasonCode,
                                "message" to outcome.message
                            )
                        )
                    }
                }

                "markProtectionTestPassed" -> {
                    stateStore.setLastTestTimestampMs(System.currentTimeMillis())
                    recalculateReadiness()
                    result.success(true)
                }

                "saveSyncEnrollment" -> {
                    val serverUrl = call.argument<String>("serverUrl") ?: ""
                    val keyId = call.argument<String>("keyId") ?: ""
                    val secret = call.argument<String>("secret") ?: ""
                    authManager.saveSyncEnrollment(serverUrl, keyId, secret)
                    LocationSyncWorker.enqueueSync(ctx)
                    result.success(true)
                }

                "clearSyncEnrollment" -> {
                    authManager.clearSyncEnrollment()
                    result.success(true)
                }

                "setDemoMode" -> {
                    val enabled = call.argument<Boolean>("enabled") ?: false
                    stateStore.setDemoModeEnabled(enabled)
                    result.success(enabled)
                }

                "setProtectionArmed" -> {
                    val armed = call.argument<Boolean>("armed") ?: false
                    stateStore.setProtectionArmed(armed)
                    result.success(armed)
                }

                "setTriggerChannelPreferences" -> {
                    val sms = call.argument<Boolean>("smsEnabled") ?: true
                    val whatsapp = call.argument<Boolean>("whatsappEnabled") ?: true
                    val email = call.argument<Boolean>("emailEnabled") ?: true
                    val other = call.argument<Boolean>("otherNotifEnabled") ?: true
                    stateStore.setTriggerChannelPreferences(sms, whatsapp, email, other)
                    result.success(true)
                }

                "setSetupCompleted" -> {
                    val completed = call.argument<Boolean>("completed") ?: true
                    stateStore.setSetupCompleted(completed)
                    if (completed) {
                        stateStore.setDemoModeEnabled(false)
                        recalculateReadiness()
                    }
                    result.success(true)
                }

                "verifySetupCredentialOnly" -> {
                    val input = call.argument<String>("credential") ?: ""
                    val ok = authManager.verifyEmergencyRecoveryCredential(input)
                    result.success(mapOf("verified" to ok))
                }

                "triggerImmediateSync" -> {
                    LocationSyncWorker.enqueueSync(ctx)
                    result.success(true)
                }

                else -> result.notImplemented()
            }
        } catch (ex: Exception) {
            result.error("NATIVE_ERROR", ex.message ?: "Unexpected native error", null)
        }
    }

    private fun parseAlarmConfig(call: MethodCall): AlarmConfig {
        val current = stateStore.getAlarmConfig()
        return AlarmConfig(
            profileId = call.argument<String>("profileId") ?: current.profileId,
            safeVolumePercent = call.argument<Int>("safeVolumePercent") ?: current.safeVolumePercent,
            alarmDurationSec = call.argument<Int>("alarmDurationSec") ?: current.alarmDurationSec,
            pauseDurationSec = call.argument<Int>("pauseDurationSec") ?: current.pauseDurationSec,
            voiceAnnouncementEveryCycles = call.argument<Int>("voiceAnnouncementEveryCycles")
                ?: current.voiceAnnouncementEveryCycles,
            ttsLanguage = call.argument<String>("ttsLanguage") ?: current.ttsLanguage,
            customMessage = call.argument<String>("customMessage") ?: current.customMessage,
            primaryRecoveryPhone = call.argument<String>("primaryRecoveryPhone") ?: current.primaryRecoveryPhone,
            alternativeRecoveryPhone = call.argument<String>("alternativeRecoveryPhone") ?: current.alternativeRecoveryPhone,
            displayRecoveryPhone = call.argument<Boolean>("displayRecoveryPhone") ?: current.displayRecoveryPhone,
            announceRecoveryPhone = call.argument<Boolean>("announceRecoveryPhone") ?: current.announceRecoveryPhone,
            activeVoiceRecordingPath = call.argument<String>("activeVoiceRecordingPath") ?: current.activeVoiceRecordingPath,
            importedAudioPath = call.argument<String>("importedAudioPath") ?: current.importedAudioPath,
            batteryConservationEnabled = call.argument<Boolean>("batteryConservationEnabled")
                ?: current.batteryConservationEnabled
        )
    }

    private fun recalculateReadiness() {
        if (stateStore.getProtectionMode() == ProtectionMode.LOST_MODE) return
        val perms = permissionManager.getPermissionReport()
        val requiredOk = perms.filter { it["required"] == true }.all { it["granted"] == true }
        val credsOk = authManager.hasSmsCredentialsConfigured() && authManager.hasEmergencyRecoveryPinConfigured()
        val next = when {
            !credsOk -> ProtectionMode.UNCONFIGURED
            !requiredOk -> ProtectionMode.PROTECTION_DEGRADED
            else -> ProtectionMode.PROTECTION_READY
        }
        stateStore.transitionMode(next, "Readiness recalculated")
    }

    companion object {
        private const val REQ_DEVICE_ADMIN = 9104
    }
}
