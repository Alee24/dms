package ke.co.kkdes.dms.state

import android.content.Context
import android.content.SharedPreferences
import android.os.UserManager
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

enum class ProtectionMode {
    UNCONFIGURED,
    NORMAL,
    PROTECTION_READY,
    LOST_MODE,
    RECOVERY_PENDING,
    RECOVERED,
    PROTECTION_DEGRADED
}

data class AlarmConfig(
    val profileId: String = "alarm_standard_siren",
    val safeVolumePercent: Int = 85,
    val alarmDurationSec: Int = 30,
    val pauseDurationSec: Int = 15,
    val voiceAnnouncementEveryCycles: Int = 1,
    val ttsLanguage: String = "en",
    val customMessage: String = DEFAULT_RECOVERY_MESSAGE_EN,
    val primaryRecoveryPhone: String = "",
    val alternativeRecoveryPhone: String = "",
    val displayRecoveryPhone: Boolean = true,
    val announceRecoveryPhone: Boolean = true,
    val activeVoiceRecordingPath: String = "",
    val importedAudioPath: String = "",
    val batteryConservationEnabled: Boolean = true
) {
    companion object {
        const val DEFAULT_RECOVERY_MESSAGE_EN =
            "Security alert. This device is protected by Mulika Mwizi and has been reported missing. Please return it to its rightful owner."
        const val DEFAULT_RECOVERY_MESSAGE_SW =
            "Tahadhari ya usalama. Simu hii inalindwa na Mulika Mwizi na imeripotiwa kupotea. Tafadhali irudishe kwa mwenyewe."
    }
}

/**
 * Transactional, encrypted local persistence for protection state, active recovery incident,
 * offline location queue, security event register, and Direct Boot mirror.
 */
class ProtectionStateStore(context: Context) {

    private val appContext = context.applicationContext

    private val encryptedPrefs: SharedPreferences by lazy {
        runCatching {
            val masterKey = MasterKey.Builder(appContext)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                appContext,
                ENC_PREFS_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        }.getOrElse {
            appContext.getSharedPreferences("${ENC_PREFS_NAME}_fallback", Context.MODE_PRIVATE)
        }
    }

    // Device-protected storage (non-sensitive Lost Mode state + alert display mirror)
    // Available immediately after reboot BEFORE the user unlocks Android (Direct Boot).
    private val directBootPrefs: SharedPreferences by lazy {
        appContext.createDeviceProtectedStorageContext()
            .getSharedPreferences(DIRECT_BOOT_PREFS, Context.MODE_PRIVATE)
    }

    fun isUserUnlocked(): Boolean {
        val um = appContext.getSystemService(Context.USER_SERVICE) as? UserManager
        return um?.isUserUnlocked ?: true
    }

    @Synchronized
    fun getProtectionMode(): ProtectionMode {
        if (!isUserUnlocked()) {
            return if (isLostModeFlaggedForDirectBoot()) {
                ProtectionMode.LOST_MODE
            } else {
                ProtectionMode.PROTECTION_READY
            }
        }
        val raw = encryptedPrefs.getString(KEY_MODE, ProtectionMode.UNCONFIGURED.name)
        return runCatching { ProtectionMode.valueOf(raw ?: ProtectionMode.UNCONFIGURED.name) }
            .getOrDefault(ProtectionMode.UNCONFIGURED)
    }

    @Synchronized
    fun isLostModeFlaggedForDirectBoot(): Boolean {
        return directBootPrefs.getBoolean(KEY_DIRECT_BOOT_LOST_MODE, false) &&
            !directBootPrefs.getBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, false)
    }

    @Synchronized
    fun isDemoModeEnabledDirectBoot(): Boolean {
        return directBootPrefs.getBoolean(KEY_DIRECT_BOOT_DEMO_MODE, false)
    }

    @Synchronized
    fun recordShutdownAttemptForDirectBoot() {
        directBootPrefs.edit()
            .putLong(KEY_DIRECT_BOOT_LAST_SHUTDOWN_MS, System.currentTimeMillis())
            .commit()
    }

    @Synchronized
    fun reconcileDirectBootDeactivationIfNeeded(): Boolean {
        if (!isUserUnlocked()) return false
        val pendingDeact = directBootPrefs.getBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, false)
        if (!pendingDeact) return false
        val method = directBootPrefs.getString(KEY_DIRECT_BOOT_DEACTIVATION_METHOD, "DIRECT_BOOT_RECOVERY")
            ?: "DIRECT_BOOT_RECOVERY"
        directBootPrefs.edit()
            .putBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, false)
            .putBoolean(KEY_DIRECT_BOOT_LOST_MODE, false)
            .remove(KEY_DIRECT_BOOT_DEACTIVATION_METHOD)
            .commit()
        closeActiveIncident(method)
        encryptedPrefs.edit()
            .putString(KEY_MODE, ProtectionMode.PROTECTION_READY.name)
            .putLong(KEY_LAST_STATE_CHANGE_MS, System.currentTimeMillis())
            .commit()
        appendSecurityEvent(
            category = "LOST_MODE_TERMINATED",
            result = "RECOVERED_DIRECT_BOOT",
            details = "Reconciled authorized deactivation completed during Direct Boot ($method)."
        )
        return true
    }

    @Synchronized
    fun transitionMode(newMode: ProtectionMode, reason: String): Boolean {
        if (!isUserUnlocked()) {
            val isLost = newMode == ProtectionMode.LOST_MODE
            val ed = directBootPrefs.edit()
                .putBoolean(KEY_DIRECT_BOOT_LOST_MODE, isLost)
            if (!isLost && (newMode == ProtectionMode.RECOVERED || newMode == ProtectionMode.PROTECTION_READY)) {
                ed.putBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, true)
                ed.putString(KEY_DIRECT_BOOT_DEACTIVATION_METHOD, reason)
            } else if (isLost) {
                ed.putBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, false)
            }
            ed.commit()
            return true
        }
        val current = getProtectionMode()
        if (current == newMode) {
            // Keep Direct Boot mirror synchronized even if state matches
            directBootPrefs.edit()
                .putBoolean(KEY_DIRECT_BOOT_LOST_MODE, newMode == ProtectionMode.LOST_MODE)
                .putBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, false)
                .commit()
            return false
        }
        encryptedPrefs.edit()
            .putString(KEY_MODE, newMode.name)
            .putLong(KEY_LAST_STATE_CHANGE_MS, System.currentTimeMillis())
            .commit()
        directBootPrefs.edit()
            .putBoolean(KEY_DIRECT_BOOT_LOST_MODE, newMode == ProtectionMode.LOST_MODE)
            .putBoolean(KEY_DIRECT_BOOT_DEACTIVATED_PENDING, false)
            .commit()
        appendSecurityEvent(
            category = "STATE_TRANSITION",
            result = "SUCCESS",
            details = "Transitioned $current -> $newMode ($reason)"
        )
        return true
    }

    @Synchronized
    fun startIncident(triggerSource: String = "AUTHENTICATED_SMS"): String {
        if (!isUserUnlocked()) return "inc_direct_boot"
        val existing = getActiveIncidentId()
        if (!existing.isNullOrBlank()) return existing
        val incidentId = "inc_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val now = System.currentTimeMillis()
        encryptedPrefs.edit()
            .putString(KEY_ACTIVE_INCIDENT_ID, incidentId)
            .putLong(KEY_ACTIVE_INCIDENT_STARTED_MS, now)
            .putString(KEY_ACTIVE_INCIDENT_TRIGGER, triggerSource)
            .commit()
        return incidentId
    }

    fun getActiveIncidentId(): String? =
        if (!isUserUnlocked()) null else encryptedPrefs.getString(KEY_ACTIVE_INCIDENT_ID, null)

    fun getActiveIncidentStartedMs(): Long =
        if (!isUserUnlocked()) 0L else encryptedPrefs.getLong(KEY_ACTIVE_INCIDENT_STARTED_MS, 0L)

    @Synchronized
    fun closeActiveIncident(recoveryMethod: String): Map<String, Any?>? {
        if (!isUserUnlocked()) return null
        val id = getActiveIncidentId() ?: return null
        val started = getActiveIncidentStartedMs()
        val now = System.currentTimeMillis()
        encryptedPrefs.edit()
            .remove(KEY_ACTIVE_INCIDENT_ID)
            .remove(KEY_ACTIVE_INCIDENT_STARTED_MS)
            .remove(KEY_ACTIVE_INCIDENT_TRIGGER)
            .commit()
        return mapOf(
            "clientIncidentId" to id,
            "activatedAtMs" to started,
            "recoveredAtMs" to now,
            "recoveryMethod" to recoveryMethod
        )
    }

    @Synchronized
    fun appendSecurityEvent(
        category: String,
        result: String,
        details: String,
        incidentId: String? = getActiveIncidentId()
    ) {
        if (!isUserUnlocked()) return
        val arr = JSONArray(encryptedPrefs.getString(KEY_EVENTS_JSON, "[]") ?: "[]")
        val evt = JSONObject().apply {
            put("id", UUID.randomUUID().toString())
            put("category", category)
            put("timestampMs", System.currentTimeMillis())
            put("incidentId", incidentId ?: JSONObject.NULL)
            put("result", result)
            put("details", details)
        }
        arr.put(evt)
        val trimmed = JSONArray()
        val start = maxOf(0, arr.length() - MAX_EVENTS)
        for (i in start until arr.length()) {
            trimmed.put(arr.getJSONObject(i))
        }
        encryptedPrefs.edit().putString(KEY_EVENTS_JSON, trimmed.toString()).apply()
    }

    fun getSecurityEvents(): List<Map<String, Any?>> {
        val arr = JSONArray(encryptedPrefs.getString(KEY_EVENTS_JSON, "[]") ?: "[]")
        val list = mutableListOf<Map<String, Any?>>()
        for (i in arr.length() - 1 downTo 0) {
            val o = arr.getJSONObject(i)
            list.add(
                mapOf(
                    "id" to o.getString("id"),
                    "category" to o.getString("category"),
                    "timestampMs" to o.getLong("timestampMs"),
                    "incidentId" to if (o.isNull("incidentId")) null else o.getString("incidentId"),
                    "result" to o.getString("result"),
                    "details" to o.getString("details")
                )
            )
        }
        return list
    }

    @Synchronized
    fun enqueueOfflineLocation(record: JSONObject) {
        val arr = JSONArray(encryptedPrefs.getString(KEY_PENDING_LOCATIONS_JSON, "[]") ?: "[]")
        val newClientId = record.optString("clientRecordId")
        for (i in 0 until arr.length()) {
            if (arr.getJSONObject(i).optString("clientRecordId") == newClientId) {
                return // Duplicate prevention
            }
        }
        arr.put(record)
        val bounded = JSONArray()
        val start = maxOf(0, arr.length() - MAX_PENDING_LOCATIONS)
        for (i in start until arr.length()) {
            bounded.put(arr.getJSONObject(i))
        }
        encryptedPrefs.edit()
            .putString(KEY_PENDING_LOCATIONS_JSON, bounded.toString())
            .putString(KEY_LAST_KNOWN_LOCATION_JSON, record.toString())
            .apply()
    }

    fun getPendingLocations(): List<JSONObject> {
        val arr = JSONArray(encryptedPrefs.getString(KEY_PENDING_LOCATIONS_JSON, "[]") ?: "[]")
        val list = mutableListOf<JSONObject>()
        for (i in 0 until arr.length()) {
            list.add(arr.getJSONObject(i))
        }
        return list
    }

    @Synchronized
    fun removeSyncedLocations(acknowledgedIds: Set<String>) {
        if (acknowledgedIds.isEmpty()) return
        val arr = JSONArray(encryptedPrefs.getString(KEY_PENDING_LOCATIONS_JSON, "[]") ?: "[]")
        val remaining = JSONArray()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            if (!acknowledgedIds.contains(o.optString("clientRecordId"))) {
                remaining.put(o)
            }
        }
        encryptedPrefs.edit()
            .putString(KEY_PENDING_LOCATIONS_JSON, remaining.toString())
            .putLong(KEY_LAST_SYNC_MS, System.currentTimeMillis())
            .apply()
    }

    fun getLastKnownLocation(): JSONObject? {
        val raw = encryptedPrefs.getString(KEY_LAST_KNOWN_LOCATION_JSON, null) ?: return null
        return runCatching { JSONObject(raw) }.getOrNull()
    }

    fun getLastSyncTimestampMs(): Long = encryptedPrefs.getLong(KEY_LAST_SYNC_MS, 0L)

    fun saveAlarmConfig(cfg: AlarmConfig) {
        val o = JSONObject().apply {
            put("profileId", cfg.profileId)
            put("safeVolumePercent", cfg.safeVolumePercent.coerceIn(10, 95))
            put("alarmDurationSec", cfg.alarmDurationSec.coerceIn(5, 120))
            put("pauseDurationSec", cfg.pauseDurationSec.coerceIn(5, 300))
            put("voiceAnnouncementEveryCycles", cfg.voiceAnnouncementEveryCycles.coerceIn(1, 10))
            put("ttsLanguage", cfg.ttsLanguage)
            put("customMessage", cfg.customMessage)
            put("primaryRecoveryPhone", cfg.primaryRecoveryPhone)
            put("alternativeRecoveryPhone", cfg.alternativeRecoveryPhone)
            put("displayRecoveryPhone", cfg.displayRecoveryPhone)
            put("announceRecoveryPhone", cfg.announceRecoveryPhone)
            put("activeVoiceRecordingPath", cfg.activeVoiceRecordingPath)
            put("importedAudioPath", cfg.importedAudioPath)
            put("batteryConservationEnabled", cfg.batteryConservationEnabled)
        }
        val jsonStr = o.toString()
        if (isUserUnlocked()) {
            encryptedPrefs.edit().putString(KEY_ALARM_CONFIG_JSON, jsonStr).apply()
        }
        // Mirror display/alarm settings to Device Protected Storage for Direct Boot reboot alarm
        directBootPrefs.edit().putString(KEY_DIRECT_BOOT_ALARM_JSON, jsonStr).apply()
    }

    fun getAlarmConfig(): AlarmConfig {
        val raw = if (isUserUnlocked()) {
            val enc = encryptedPrefs.getString(KEY_ALARM_CONFIG_JSON, null)
            if (enc != null) {
                if (!directBootPrefs.contains(KEY_DIRECT_BOOT_ALARM_JSON)) {
                    directBootPrefs.edit().putString(KEY_DIRECT_BOOT_ALARM_JSON, enc).apply()
                }
                enc
            } else {
                directBootPrefs.getString(KEY_DIRECT_BOOT_ALARM_JSON, null)
            }
        } else {
            directBootPrefs.getString(KEY_DIRECT_BOOT_ALARM_JSON, null)
        } ?: return AlarmConfig()

        return runCatching {
            val o = JSONObject(raw)
            AlarmConfig(
                profileId = o.optString("profileId", "alarm_standard_siren"),
                safeVolumePercent = o.optInt("safeVolumePercent", 85),
                alarmDurationSec = o.optInt("alarmDurationSec", 30),
                pauseDurationSec = o.optInt("pauseDurationSec", 15),
                voiceAnnouncementEveryCycles = o.optInt("voiceAnnouncementEveryCycles", 1),
                ttsLanguage = o.optString("ttsLanguage", "en"),
                customMessage = o.optString("customMessage", AlarmConfig.DEFAULT_RECOVERY_MESSAGE_EN),
                primaryRecoveryPhone = o.optString("primaryRecoveryPhone", ""),
                alternativeRecoveryPhone = o.optString("alternativeRecoveryPhone", ""),
                displayRecoveryPhone = o.optBoolean("displayRecoveryPhone", true),
                announceRecoveryPhone = o.optBoolean("announceRecoveryPhone", true),
                activeVoiceRecordingPath = o.optString("activeVoiceRecordingPath", ""),
                importedAudioPath = o.optString("importedAudioPath", ""),
                batteryConservationEnabled = o.optBoolean("batteryConservationEnabled", true)
            )
        }.getOrDefault(AlarmConfig())
    }

    fun setReportingIntervalSec(seconds: Int) {
        if (!isUserUnlocked()) return
        encryptedPrefs.edit().putInt(KEY_REPORTING_INTERVAL_SEC, seconds.coerceIn(30, 900)).apply()
    }

    fun getReportingIntervalSec(): Int =
        if (!isUserUnlocked()) 60 else encryptedPrefs.getInt(KEY_REPORTING_INTERVAL_SEC, 60)

    fun setLastTestTimestampMs(ts: Long) {
        if (!isUserUnlocked()) return
        encryptedPrefs.edit().putLong(KEY_LAST_TEST_MS, ts).apply()
    }

    fun getLastTestTimestampMs(): Long =
        if (!isUserUnlocked()) 0L else encryptedPrefs.getLong(KEY_LAST_TEST_MS, 0L)

    /**
     * Production default: Live Protection Mode (demoModeEnabled = false).
     * Hardware locking, max-volume alarm, vibration, and persistent Alert Screen are live by default.
     */
    fun isDemoModeEnabled(): Boolean {
        if (!isUserUnlocked()) return isDemoModeEnabledDirectBoot()
        val demo = encryptedPrefs.getBoolean(KEY_DEMO_MODE_ENABLED, false)
        directBootPrefs.edit().putBoolean(KEY_DIRECT_BOOT_DEMO_MODE, demo).apply()
        return demo
    }

    fun isSetupCompleted(): Boolean =
        if (!isUserUnlocked()) true else encryptedPrefs.getBoolean(KEY_SETUP_COMPLETED, false)

    fun setSetupCompleted(completed: Boolean) {
        if (!isUserUnlocked()) return
        encryptedPrefs.edit().putBoolean(KEY_SETUP_COMPLETED, completed).commit()
        appendSecurityEvent(
            category = "PRODUCTION_SETUP",
            result = if (completed) "VERIFIED_COMPLETE" else "RESET",
            details = if (completed) {
                "Owner verified recovery codes and completed production protection setup."
            } else {
                "Setup status reset."
            }
        )
    }

    fun setDemoModeEnabled(enabled: Boolean) {
        directBootPrefs.edit().putBoolean(KEY_DIRECT_BOOT_DEMO_MODE, enabled).commit()
        if (!isUserUnlocked()) return
        encryptedPrefs.edit().putBoolean(KEY_DEMO_MODE_ENABLED, enabled).commit()
        appendSecurityEvent(
            category = "MODE_SWITCH",
            result = if (enabled) "DEMO_MODE" else "LIVE_MODE",
            details = if (enabled) {
                "Safe Demo Mode enabled — hardware device locking disabled."
            } else {
                "Live Protection Mode enabled — supported Android locking armed."
            }
        )
    }

    fun isProtectionArmed(): Boolean {
        return directBootPrefs.getBoolean(KEY_PROTECTION_ARMED, false)
    }

    fun setProtectionArmed(armed: Boolean) {
        directBootPrefs.edit().putBoolean(KEY_PROTECTION_ARMED, armed).commit()
        if (isUserUnlocked()) {
            encryptedPrefs.edit().putBoolean(KEY_PROTECTION_ARMED, armed).commit()
            appendSecurityEvent(
                category = "PROTECTION_ARM_STATE",
                result = if (armed) "ARMED" else "DISARMED",
                details = if (armed) {
                    "Protection armed by owner. Lightweight SMS/notification code listener active."
                } else {
                    "Protection temporarily deactivated by owner."
                }
            )
        }
    }

    fun isSmsTriggerEnabled(): Boolean =
        directBootPrefs.getBoolean(KEY_TRIGGER_SMS, true)

    fun isWhatsappTriggerEnabled(): Boolean =
        directBootPrefs.getBoolean(KEY_TRIGGER_WHATSAPP, true)

    fun isEmailTriggerEnabled(): Boolean =
        directBootPrefs.getBoolean(KEY_TRIGGER_EMAIL, true)

    fun isOtherNotificationsTriggerEnabled(): Boolean =
        directBootPrefs.getBoolean(KEY_TRIGGER_OTHER_NOTIF, true)

    fun setTriggerChannelPreferences(
        smsEnabled: Boolean,
        whatsappEnabled: Boolean,
        emailEnabled: Boolean,
        otherNotifEnabled: Boolean
    ) {
        directBootPrefs.edit()
            .putBoolean(KEY_TRIGGER_SMS, smsEnabled)
            .putBoolean(KEY_TRIGGER_WHATSAPP, whatsappEnabled)
            .putBoolean(KEY_TRIGGER_EMAIL, emailEnabled)
            .putBoolean(KEY_TRIGGER_OTHER_NOTIF, otherNotifEnabled)
            .commit()
        if (isUserUnlocked()) {
            appendSecurityEvent(
                category = "TRIGGER_CHANNELS_UPDATED",
                result = "SAVED",
                details = "Channels updated: SMS=$smsEnabled, WhatsApp=$whatsappEnabled, Email=$emailEnabled, Other=$otherNotifEnabled."
            )
        }
    }

    private fun pendingPhotosFile(): File = File(appContext.filesDir, "pending_recovery_photos.json")

    @Synchronized
    fun enqueuePendingPhoto(record: JSONObject) {
        if (!isUserUnlocked()) return
        runCatching {
            val file = pendingPhotosFile()
            val arr = if (file.exists()) JSONArray(file.readText()) else JSONArray()
            val newId = record.optString("clientPhotoId")
            for (i in 0 until arr.length()) {
                if (arr.getJSONObject(i).optString("clientPhotoId") == newId) return
            }
            arr.put(record)
            val bounded = JSONArray()
            val start = maxOf(0, arr.length() - MAX_PENDING_PHOTOS)
            for (i in start until arr.length()) {
                bounded.put(arr.getJSONObject(i))
            }
            file.writeText(bounded.toString())
        }
    }

    @Synchronized
    fun getPendingPhotos(): List<JSONObject> {
        if (!isUserUnlocked()) return emptyList()
        return runCatching {
            val file = pendingPhotosFile()
            if (!file.exists()) return emptyList()
            val arr = JSONArray(file.readText())
            val list = mutableListOf<JSONObject>()
            for (i in 0 until arr.length()) {
                list.add(arr.getJSONObject(i))
            }
            list
        }.getOrDefault(emptyList())
    }

    @Synchronized
    fun removeSyncedPhotos(acknowledgedIds: Set<String>) {
        if (acknowledgedIds.isEmpty() || !isUserUnlocked()) return
        runCatching {
            val file = pendingPhotosFile()
            if (!file.exists()) return
            val arr = JSONArray(file.readText())
            val remaining = JSONArray()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                if (!acknowledgedIds.contains(obj.optString("clientPhotoId"))) {
                    remaining.put(obj)
                }
            }
            file.writeText(remaining.toString())
        }
    }

    private fun pendingRecordingsFile(): File =
        File(appContext.filesDir, "pending_recovery_recordings.json")

    @Synchronized
    fun enqueuePendingRecording(record: JSONObject) {
        if (!isUserUnlocked()) return
        runCatching {
            val file = pendingRecordingsFile()
            val arr = if (file.exists()) JSONArray(file.readText()) else JSONArray()
            val newId = record.optString("clientRecordingId")
            for (i in 0 until arr.length()) {
                if (arr.getJSONObject(i).optString("clientRecordingId") == newId) return
            }
            arr.put(record)
            val bounded = JSONArray()
            val start = maxOf(0, arr.length() - MAX_PENDING_RECORDINGS)
            for (i in start until arr.length()) {
                bounded.put(arr.getJSONObject(i))
            }
            file.writeText(bounded.toString())
        }
    }

    @Synchronized
    fun getPendingRecordings(): List<JSONObject> {
        if (!isUserUnlocked()) return emptyList()
        return runCatching {
            val file = pendingRecordingsFile()
            if (!file.exists()) return emptyList()
            val arr = JSONArray(file.readText())
            val list = mutableListOf<JSONObject>()
            for (i in 0 until arr.length()) {
                list.add(arr.getJSONObject(i))
            }
            list
        }.getOrDefault(emptyList())
    }

    @Synchronized
    fun removeSyncedRecordings(acknowledgedIds: Set<String>) {
        if (acknowledgedIds.isEmpty() || !isUserUnlocked()) return
        runCatching {
            val file = pendingRecordingsFile()
            if (!file.exists()) return
            val arr = JSONArray(file.readText())
            val remaining = JSONArray()
            for (i in 0 until arr.length()) {
                val obj = arr.getJSONObject(i)
                if (!acknowledgedIds.contains(obj.optString("clientRecordingId"))) {
                    remaining.put(obj)
                }
            }
            file.writeText(remaining.toString())
        }
    }

    companion object {
        private const val MAX_PENDING_PHOTOS = 20
        private const val MAX_PENDING_RECORDINGS = 15
        private const val ENC_PREFS_NAME = "dms_state_encrypted_store"
        private const val DIRECT_BOOT_PREFS = "dms_direct_boot_mirror"
        private const val KEY_DIRECT_BOOT_LOST_MODE = "direct_boot_lost_mode"
        private const val KEY_DIRECT_BOOT_DEMO_MODE = "direct_boot_demo_mode"
        private const val KEY_PROTECTION_ARMED = "protection_armed"
        private const val KEY_TRIGGER_SMS = "trigger_sms_enabled"
        private const val KEY_TRIGGER_WHATSAPP = "trigger_whatsapp_enabled"
        private const val KEY_TRIGGER_EMAIL = "trigger_email_enabled"
        private const val KEY_TRIGGER_OTHER_NOTIF = "trigger_other_notif_enabled"
        private const val KEY_DIRECT_BOOT_ALARM_JSON = "direct_boot_alarm_json"
        private const val KEY_DIRECT_BOOT_LAST_SHUTDOWN_MS = "direct_boot_last_shutdown_ms"
        private const val KEY_DIRECT_BOOT_DEACTIVATED_PENDING = "direct_boot_deactivated_pending"
        private const val KEY_DIRECT_BOOT_DEACTIVATION_METHOD = "direct_boot_deactivation_method"
        private const val KEY_DEMO_MODE_ENABLED = "demo_mode_enabled"
        private const val KEY_SETUP_COMPLETED = "setup_completed"
        private const val KEY_MODE = "protection_mode"
        private const val KEY_LAST_STATE_CHANGE_MS = "last_state_change_ms"
        private const val KEY_ACTIVE_INCIDENT_ID = "active_incident_id"
        private const val KEY_ACTIVE_INCIDENT_STARTED_MS = "active_incident_started_ms"
        private const val KEY_ACTIVE_INCIDENT_TRIGGER = "active_incident_trigger"
        private const val KEY_EVENTS_JSON = "security_events_json"
        private const val KEY_PENDING_LOCATIONS_JSON = "pending_locations_json"
        private const val KEY_LAST_KNOWN_LOCATION_JSON = "last_known_location_json"
        private const val KEY_LAST_SYNC_MS = "last_sync_ms"
        private const val KEY_ALARM_CONFIG_JSON = "alarm_config_json"
        private const val KEY_REPORTING_INTERVAL_SEC = "reporting_interval_sec"
        private const val KEY_LAST_TEST_MS = "last_test_ms"
        private const val MAX_EVENTS = 500
        private const val MAX_PENDING_LOCATIONS = 1000
    }
}
