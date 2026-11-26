package ke.co.kkdes.dms.admin

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build

data class LockResult(
    val success: Boolean,
    val code: String,
    val message: String
)

/**
 * Supported Android DevicePolicyManager locking helper.
 * Preserves existing user PIN/password/pattern and never alters or resets OS credentials.
 */
class DeviceLockManager(context: Context) {

    private val appContext = context.applicationContext
    private val dpm = appContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val adminComponent = ComponentName(appContext, DmsDeviceAdminReceiver::class.java)

    fun isAdminActive(): Boolean = dpm.isAdminActive(adminComponent)

    fun isDeviceOwner(): Boolean = dpm.isDeviceOwnerApp(appContext.packageName)

    fun createActivationIntent(): Intent {
        // Do NOT set FLAG_ACTIVITY_NEW_TASK here: Android's DeviceAdminAdd requires
        // startActivityForResult from the foreground Activity to verify caller identity.
        return Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
            putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "DMS requires Device Administration solely to lock the screen using Android's built-in security when an authenticated Lost Mode command is received."
            )
        }
    }

    fun createSecuritySettingsFallbackIntent(): Intent {
        return Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun lockDeviceNow(): LockResult {
        val stateStore = ke.co.kkdes.dms.state.ProtectionStateStore(appContext)
        if (stateStore.isDemoModeEnabled()) {
            return LockResult(
                success = true,
                code = "DEMO_LOCK_SIMULATED",
                message = "Safe Demo Mode active: Android lock simulated safely — your phone was NOT locked."
            )
        }
        if (!isAdminActive()) {
            return LockResult(
                success = false,
                code = "DEVICE_ADMIN_NOT_ENABLED",
                message = "Device Administration is not enabled; Android device locking could not execute."
            )
        }
        return try {
            dpm.lockNow()
            LockResult(
                success = true,
                code = "LOCKED",
                message = "Device locked via Android DevicePolicyManager."
            )
        } catch (se: SecurityException) {
            LockResult(
                success = false,
                code = "SECURITY_EXCEPTION",
                message = se.message ?: "Android rejected lockNow() call."
            )
        }
    }

    fun applyManagedRecoveryMessage(message: String?): Boolean {
        if (!isDeviceOwner()) return false
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                dpm.setDeviceOwnerLockScreenInfo(adminComponent, message)
                true
            } else {
                false
            }
        } catch (_: SecurityException) {
            false
        }
    }
}
