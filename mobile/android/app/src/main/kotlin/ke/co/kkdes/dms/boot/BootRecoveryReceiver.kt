package ke.co.kkdes.dms.boot

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.UserManager
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.lostmode.LostModeOverlayActivity
import ke.co.kkdes.dms.service.LostModeForegroundService
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import ke.co.kkdes.dms.sync.LocationSyncWorker

/**
 * Full Direct-Boot-Aware Boot & Shutdown Recovery Receiver.
 * - On ACTION_SHUTDOWN / QUICKBOOT_POWEROFF: synchronously logs shutdown in Device Protected Storage.
 * - On ACTION_LOCKED_BOOT_COMPLETED (immediately after reboot, BEFORE the phone is unlocked):
 *   reads Device Protected Storage and IMMEDIATELY restarts LostModeForegroundService (siren,
 *   flashlight strobe, persistent SYSTEM_ALERT_WINDOW shield, WakeLock, Device Owner Lock Task)
 *   AND launches LostModeOverlayActivity directly so the phone cannot be used on restart.
 * - On ACTION_BOOT_COMPLETED / QUICKBOOT_POWERON / USER_UNLOCKED / USER_PRESENT:
 *   reconciles any Direct Boot deactivation, upgrades Alert Mode to full GPS + front-camera
 *   movement capture + sync, and immediately locks down if still in Alert Mode.
 */
class BootRecoveryReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        val stateStore = ProtectionStateStore(context)

        if (action == Intent.ACTION_SHUTDOWN || action == "android.intent.action.QUICKBOOT_POWEROFF") {
            stateStore.recordShutdownAttemptForDirectBoot()
            if (stateStore.isUserUnlocked()) {
                stateStore.appendSecurityEvent(
                    category = "DEVICE_SHUTDOWN",
                    result = "RECORDED",
                    details = "Shutdown/reboot event ($action) observed; Alert Mode armed for immediate Direct Boot recovery."
                )
            }
            return
        }

        if (action !in setOf(
                Intent.ACTION_LOCKED_BOOT_COMPLETED,
                Intent.ACTION_BOOT_COMPLETED,
                "android.intent.action.QUICKBOOT_POWERON",
                "com.htc.intent.action.QUICKBOOT_POWERON",
                Intent.ACTION_REBOOT,
                Intent.ACTION_USER_UNLOCKED,
                Intent.ACTION_USER_PRESENT,
                Intent.ACTION_MY_PACKAGE_REPLACED
            )
        ) return

        val userManager = context.getSystemService(Context.USER_SERVICE) as UserManager
        if (!userManager.isUserUnlocked) {
            // Direct Boot (Before First Unlock): immediately resume Alert Mode siren, strobe & lock screen!
            if (stateStore.isLostModeFlaggedForDirectBoot() && !stateStore.isDemoModeEnabledDirectBoot()) {
                startAlertServiceAndScreen(context, directBoot = true)
            }
            return
        }

        // User is unlocked: reconcile if owner already deactivated during Direct Boot
        if (stateStore.reconcileDirectBootDeactivationIfNeeded()) {
            return
        }

        val previousMode = stateStore.getProtectionMode()
        if (action != Intent.ACTION_USER_PRESENT) {
            stateStore.appendSecurityEvent(
                category = "DEVICE_REBOOT",
                result = "RESTORED",
                details = "Boot/unlock event ($action) processed; persisted state=$previousMode."
            )
        }

        if (previousMode == ProtectionMode.LOST_MODE && !stateStore.isDemoModeEnabled()) {
            startAlertServiceAndScreen(context, directBoot = false)
        }

        if (stateStore.getPendingLocations().isNotEmpty() || stateStore.getPendingPhotos().isNotEmpty()) {
            LocationSyncWorker.enqueueSync(context)
        }
    }

    private fun startAlertServiceAndScreen(context: Context, directBoot: Boolean) {
        val svcIntent = Intent(context, LostModeForegroundService::class.java).apply {
            this.action = LostModeForegroundService.ACTION_START_LOST_MODE
            putExtra(LostModeForegroundService.EXTRA_DIRECT_BOOT, directBoot)
        }
        runCatching {
            ContextCompat.startForegroundService(context, svcIntent)
        }.onFailure { ex ->
            val store = ProtectionStateStore(context)
            if (store.isUserUnlocked()) {
                store.appendSecurityEvent(
                    category = "BOOT_RECOVERY",
                    result = "DEGRADED",
                    details = "Android restricted foreground service restart on boot: ${ex.message}"
                )
            }
        }

        // Immediately bring up the Alert Lock Screen on restart (works with SYSTEM_ALERT_WINDOW / Direct Boot)
        runCatching {
            val overlayIntent = Intent(context, LostModeOverlayActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
            }
            context.startActivity(overlayIntent)
        }
    }
}
