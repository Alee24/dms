package ke.co.kkdes.dms.lostmode

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.admin.DeviceLockManager
import ke.co.kkdes.dms.capability.EnterpriseCapabilityManager
import ke.co.kkdes.dms.service.LostModeForegroundService
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import ke.co.kkdes.dms.sync.LocationSyncWorker

/**
 * Orchestrates the complete offline-first Lost Mode Activation & Deactivation workflows.
 * Fault-isolated: if any individual step (e.g. Device Admin locking) fails, remaining supported
 * protection actions still execute and exact results are audited.
 */
class LostModeController(context: Context) {

    private val appContext = context.applicationContext
    private val stateStore = ProtectionStateStore(appContext)
    private val lockManager = DeviceLockManager(appContext)
    private val enterpriseManager = EnterpriseCapabilityManager(appContext)

    fun activateLostMode(triggerSource: String = "AUTHENTICATED_SMS"): String {
        val incidentId = stateStore.startIncident(triggerSource)
        stateStore.transitionMode(ProtectionMode.LOST_MODE, "Triggered by $triggerSource")

        val outcomes = mutableListOf<String>()

        if (stateStore.isDemoModeEnabled()) {
            stateStore.appendSecurityEvent(
                category = "DEVICE_LOCK",
                result = "DEMO_SIMULATED",
                details = "Safe Demo Mode active: screen lock and overlay skipped so your phone is not locked.",
                incidentId = incidentId
            )
            stateStore.appendSecurityEvent(
                category = "LOST_MODE_ACTIVATED",
                result = "DEMO_ACTIVE",
                details = "Demo Lost Mode activated safely (phone NOT locked).",
                incidentId = incidentId
            )
            return "Safe Demo Mode: Lost Mode simulated cleanly (phone NOT locked)."
        }

        // 1. Supported Android Device Locking (preserves user PIN/pattern/password)
        val lockResult = lockManager.lockDeviceNow()
        stateStore.appendSecurityEvent(
            category = "DEVICE_LOCK",
            result = if (lockResult.success) "SUCCESS" else "FAILED",
            details = lockResult.message,
            incidentId = incidentId
        )
        outcomes.add("lock=${lockResult.code}")

        // 2. Apply supported managed-device recovery message & restrictions if Device Owner
        val alarmCfg = stateStore.getAlarmConfig()
        val managedApplied = enterpriseManager.applyManagedLostModeRestrictions(alarmCfg.customMessage)
        if (managedApplied) {
            stateStore.appendSecurityEvent(
                category = "MANAGED_RESTRICTIONS",
                result = "APPLIED",
                details = "Applied Device Owner recovery lock message and temporary restrictions.",
                incidentId = incidentId
            )
            outcomes.add("managed=APPLIED")
        }

        // 3. Start independent native LostModeForegroundService (Alarm, Voice, GPS, Sync)
        val svcIntent = Intent(appContext, LostModeForegroundService::class.java).apply {
            action = LostModeForegroundService.ACTION_START_LOST_MODE
        }
        val svcStarted = runCatching {
            ContextCompat.startForegroundService(appContext, svcIntent)
            true
        }.getOrElse { ex ->
            stateStore.appendSecurityEvent(
                category = "FOREGROUND_SERVICE",
                result = "FAILED",
                details = "Failed to start LostModeForegroundService: ${ex.message}",
                incidentId = incidentId
            )
            false
        }
        outcomes.add("service=${if (svcStarted) "STARTED" else "FAILED"}")

        // 4. Launch high-contrast Lost Mode Recovery Information Interface (informational, never replaces OS lock)
        runCatching {
            val overlayIntent = Intent(appContext, LostModeOverlayActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            appContext.startActivity(overlayIntent)
        }

        // 5. Enqueue opportunistic sync when internet becomes available (requires unlocked storage)
        if (stateStore.isUserUnlocked()) {
            LocationSyncWorker.enqueueSync(appContext)
        }

        stateStore.appendSecurityEvent(
            category = "LOST_MODE_ACTIVATED",
            result = "ACTIVE",
            details = "Lost Mode active (${outcomes.joinToString(", ")}).",
            incidentId = incidentId
        )
        return "Lost Mode activated (${outcomes.joinToString(", ")})"
    }

    fun deactivateLostMode(recoveryMethod: String): String {
        stateStore.transitionMode(ProtectionMode.RECOVERY_PENDING, "Recovery via $recoveryMethod")

        // 1. Stop ForegroundService (terminates alarm, TTS, GPS acquisition, WakeLock & closes overlay)
        val stopIntent = Intent(appContext, LostModeForegroundService::class.java).apply {
            action = LostModeForegroundService.ACTION_STOP_LOST_MODE
        }
        runCatching { appContext.startService(stopIntent) }
        runCatching { appContext.stopService(Intent(appContext, LostModeForegroundService::class.java)) }
        runCatching {
            appContext.sendBroadcast(
                Intent(LostModeOverlayActivity.ACTION_CLOSE_OVERLAY).setPackage(appContext.packageName)
            )
        }

        // 2. Clear temporary managed restrictions if Device Owner
        enterpriseManager.clearManagedLostModeRestrictions()

        // 3. Close recovery incident and restore Normal/Protection Ready state
        val closed = stateStore.closeActiveIncident(recoveryMethod)
        stateStore.transitionMode(ProtectionMode.RECOVERED, "Completed via $recoveryMethod")
        stateStore.transitionMode(ProtectionMode.PROTECTION_READY, "Normal operation restored")

        stateStore.appendSecurityEvent(
            category = "LOST_MODE_TERMINATED",
            result = "RECOVERED",
            details = "Lost Mode terminated via $recoveryMethod (incident=${closed?.get("clientIncidentId")})."
        )

        // 4. Queue final synchronization when internet is available (requires unlocked storage)
        if (stateStore.isUserUnlocked()) {
            LocationSyncWorker.enqueueSync(appContext)
        }
        return "Lost Mode terminated via $recoveryMethod"
    }
}
