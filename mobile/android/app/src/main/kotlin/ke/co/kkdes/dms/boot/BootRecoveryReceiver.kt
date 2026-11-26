package ke.co.kkdes.dms.boot

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.UserManager
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.service.LostModeForegroundService
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import ke.co.kkdes.dms.sync.LocationSyncWorker

/**
 * Full Direct-Boot-Aware Boot & Shutdown Recovery Receiver.
 * - On ACTION_SHUTDOWN / QUICKBOOT_POWEROFF: synchronously logs shutdown in Device Protected Storage.
 * - On ACTION_LOCKED_BOOT_COMPLETED (immediately after reboot, BEFORE the phone is unlocked):
 *   reads Device Protected Storage and immediately restarts LostModeForegroundService (max-volume
 *   siren, continuous vibration, WakeLock, Device Owner Lock Task, and Alert Lock Screen) without
 *   waiting for anyone to unlock the phone.
 * - On ACTION_BOOT_COMPLETED / ACTION_USER_UNLOCKED: reconciles any Direct Boot deactivation,
 *   upgrades Lost Mode to full GPS + offline sync queue, and flushes pending locations.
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
                    details = "Shutdown/reboot event ($action) observed; Lost Mode armed for Direct Boot auto-recovery."
                )
            }
            return
        }

        if (action !in setOf(
                Intent.ACTION_LOCKED_BOOT_COMPLETED,
                Intent.ACTION_BOOT_COMPLETED,
                Intent.ACTION_USER_UNLOCKED,
                Intent.ACTION_MY_PACKAGE_REPLACED
            )
        ) return

        val userManager = context.getSystemService(Context.USER_SERVICE) as UserManager
        if (!userManager.isUserUnlocked) {
            // Direct Boot (Before First Unlock): immediately resume Lost Mode siren & Alert Lock Screen
            // from Device Protected Storage without waiting for screen unlock!
            if (stateStore.isLostModeFlaggedForDirectBoot() && !stateStore.isDemoModeEnabledDirectBoot()) {
                val svcIntent = Intent(context, LostModeForegroundService::class.java).apply {
                    this.action = LostModeForegroundService.ACTION_START_LOST_MODE
                    putExtra(LostModeForegroundService.EXTRA_DIRECT_BOOT, true)
                }
                runCatching { ContextCompat.startForegroundService(context, svcIntent) }
            }
            return
        }

        // User is unlocked: reconcile if owner already deactivated during Direct Boot
        if (stateStore.reconcileDirectBootDeactivationIfNeeded()) {
            return
        }

        val previousMode = stateStore.getProtectionMode()
        stateStore.appendSecurityEvent(
            category = "DEVICE_REBOOT",
            result = "RESTORED",
            details = "Boot/unlock event ($action) processed; persisted state=$previousMode."
        )

        if (previousMode == ProtectionMode.LOST_MODE && !stateStore.isDemoModeEnabled()) {
            val svcIntent = Intent(context, LostModeForegroundService::class.java).apply {
                this.action = LostModeForegroundService.ACTION_START_LOST_MODE
                putExtra(LostModeForegroundService.EXTRA_DIRECT_BOOT, false)
            }
            runCatching {
                ContextCompat.startForegroundService(context, svcIntent)
            }.onFailure { ex ->
                stateStore.appendSecurityEvent(
                    category = "BOOT_RECOVERY",
                    result = "DEGRADED",
                    details = "Android restricted foreground service restart on boot: ${ex.message}"
                )
            }
        }

        if (stateStore.getPendingLocations().isNotEmpty()) {
            LocationSyncWorker.enqueueSync(context)
        }
    }
}
