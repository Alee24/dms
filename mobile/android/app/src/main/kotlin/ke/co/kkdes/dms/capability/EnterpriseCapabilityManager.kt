package ke.co.kkdes.dms.capability

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.UserManager
import ke.co.kkdes.dms.admin.DmsDeviceAdminReceiver

enum class CapabilityStatus {
    SUPPORTED_AND_ENABLED,
    SUPPORTED_BUT_DISABLED,
    REQUIRES_AUTHORIZATION,
    REQUIRES_MANAGED_PROVISIONING,
    RESTRICTED_BY_ANDROID,
    UNSUPPORTED_BY_MANUFACTURER
}

data class CapabilityItem(
    val id: String,
    val title: String,
    val status: CapabilityStatus,
    val explanation: String
)

/**
 * Android Enterprise & OEM Capability Assessment Module.
 * Transparently distinguishes ordinary consumer app capabilities from explicitly provisioned
 * Android Enterprise Device Owner capabilities. Never claims unauthorized hardware/shutdown prevention.
 */
class EnterpriseCapabilityManager(context: Context) {

    private val appContext = context.applicationContext
    private val dpm = appContext.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val adminComponent = ComponentName(appContext, DmsDeviceAdminReceiver::class.java)

    fun assessAllCapabilities(): List<Map<String, Any>> {
        val isAdmin = dpm.isAdminActive(adminComponent)
        val isDeviceOwner = dpm.isDeviceOwnerApp(appContext.packageName)
        val hasTelephony = appContext.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
        val hasGps = appContext.packageManager.hasSystemFeature(PackageManager.FEATURE_LOCATION_GPS)

        val items = listOf(
            CapabilityItem(
                id = "sms_telephony",
                title = "Cellular SMS Reception",
                status = if (hasTelephony) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.UNSUPPORTED_BY_MANUFACTURER,
                explanation = if (hasTelephony) {
                    "Device hardware supports cellular SMS broadcasts required for offline activation and deactivation."
                } else {
                    "Device does not report telephony hardware; SMS activation is unavailable."
                }
            ),
            CapabilityItem(
                id = "device_lock",
                title = "Supported Android Device Locking",
                status = if (isAdmin) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.REQUIRES_AUTHORIZATION,
                explanation = if (isAdmin) {
                    "DevicePolicyManager.lockNow() is authorized and preserves your Android PIN/pattern/password."
                } else {
                    "Enable DMS Device Administration to allow immediate OS-level screen locking on Lost Mode activation."
                }
            ),
            CapabilityItem(
                id = "gnss_gps",
                title = "Offline GNSS / GPS Location Acquisition",
                status = if (hasGps) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.UNSUPPORTED_BY_MANUFACTURER,
                explanation = "Acquires GNSS coordinates during Lost Mode without requiring internet connectivity."
            ),
            CapabilityItem(
                id = "device_owner",
                title = "Android Enterprise Device Owner Administration",
                status = if (isDeviceOwner) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.REQUIRES_MANAGED_PROVISIONING,
                explanation = "Requires explicit Android Enterprise managed-device provisioning on an unmanaged device."
            ),
            CapabilityItem(
                id = "lock_task_mode",
                title = "Managed Kiosk Lockdown (Power Menu, Quick Settings & Nav Lock)",
                status = if (isDeviceOwner) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.REQUIRES_MANAGED_PROVISIONING,
                explanation = "When Device Owner is active, LOCK_TASK_FEATURE_NONE officially disables the long-press power-off menu, status bar/Quick Settings (Wi-Fi, Mobile Data, Airplane Mode), Home, Recents, and Volume."
            ),
            CapabilityItem(
                id = "uninstall_restriction",
                title = "Managed Application Removal Restriction",
                status = if (isDeviceOwner) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.REQUIRES_MANAGED_PROVISIONING,
                explanation = "Ordinary Android apps cannot block uninstallation by the device user; requires Device Owner policy."
            ),
            CapabilityItem(
                id = "managed_recovery_message",
                title = "System Lock-Screen Owner Info Message",
                status = if (isDeviceOwner) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.REQUIRES_MANAGED_PROVISIONING,
                explanation = "On unmanaged devices, DMS displays a high-contrast recovery interface without replacing the Android lock screen."
            ),
            CapabilityItem(
                id = "factory_reset_restriction",
                title = "System Settings Factory Reset Restriction",
                status = if (isDeviceOwner) CapabilityStatus.SUPPORTED_AND_ENABLED else CapabilityStatus.REQUIRES_MANAGED_PROVISIONING,
                explanation = "Managed Device Owner policy can restrict Settings factory reset; hardware recovery resets remain controlled by Android/OEM."
            ),
            CapabilityItem(
                id = "hardware_power_override",
                title = "Forced Hardware Restart / Shutdown Prevention",
                status = CapabilityStatus.RESTRICTED_BY_ANDROID,
                explanation = "Android intentionally prevents apps from disabling forced hardware restarts, power-off safeguards, or emergency calling."
            )
        )

        return items.map {
            mapOf(
                "id" to it.id,
                "title" to it.title,
                "status" to it.status.name,
                "explanation" to it.explanation
            )
        }
    }

    fun applyManagedLostModeRestrictions(recoveryMessage: String): Boolean {
        if (!dpm.isDeviceOwnerApp(appContext.packageName)) return false
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                dpm.setDeviceOwnerLockScreenInfo(adminComponent, recoveryMessage)
            }
            // Official Android Enterprise Lock Task with LOCK_TASK_FEATURE_NONE:
            // Disables Global Actions (long-press power-off menu), Status Bar / Quick Settings,
            // Home button, and Recents/Overview while Lost Mode is active.
            dpm.setLockTaskPackages(adminComponent, arrayOf(appContext.packageName))
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                dpm.setLockTaskFeatures(adminComponent, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
            }
            dpm.setStatusBarDisabled(adminComponent, true)

            // Block volume changes, Airplane Mode, Wi-Fi/Mobile Data toggling, Safe Boot & Factory Reset
            dpm.addUserRestriction(adminComponent, UserManager.DISALLOW_ADJUST_VOLUME)
            dpm.addUserRestriction(adminComponent, UserManager.DISALLOW_AIRPLANE_MODE)
            dpm.addUserRestriction(adminComponent, UserManager.DISALLOW_CONFIG_WIFI)
            dpm.addUserRestriction(adminComponent, UserManager.DISALLOW_CONFIG_MOBILE_NETWORKS)
            dpm.addUserRestriction(adminComponent, UserManager.DISALLOW_SAFE_BOOT)
            dpm.addUserRestriction(adminComponent, UserManager.DISALLOW_FACTORY_RESET)
            dpm.setUninstallBlocked(adminComponent, appContext.packageName, true)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun clearManagedLostModeRestrictions(): Boolean {
        if (!dpm.isDeviceOwnerApp(appContext.packageName)) return false
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                dpm.setDeviceOwnerLockScreenInfo(adminComponent, null)
            }
            dpm.setStatusBarDisabled(adminComponent, false)
            dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_ADJUST_VOLUME)
            dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_AIRPLANE_MODE)
            dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_CONFIG_WIFI)
            dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_CONFIG_MOBILE_NETWORKS)
            dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_SAFE_BOOT)
            dpm.clearUserRestriction(adminComponent, UserManager.DISALLOW_FACTORY_RESET)
            true
        } catch (_: SecurityException) {
            false
        }
    }

    fun getManufacturerGuidance(): Map<String, String> {
        val mfr = Build.MANUFACTURER.lowercase()
        val guidance = when {
            mfr.contains("samsung") ->
                "Samsung One UI: Settings > Battery > Background usage limits > Add DMS to 'Never sleeping apps'."
            mfr.contains("xiaomi") || mfr.contains("redmi") || mfr.contains("poco") ->
                "Xiaomi HyperOS/MIUI: Enable Autostart for DMS and set Battery Saver to 'No restrictions'."
            mfr.contains("oppo") || mfr.contains("realme") || mfr.contains("oneplus") ->
                "ColorOS/OxygenOS: Enable 'Allow background activity' and 'Allow auto-launch' in App Info > Battery usage."
            mfr.contains("tecno") || mfr.contains("infinix") || mfr.contains("itel") ->
                "HiOS/XOS: Open Phone Master > Auto-start management > Allow DMS and exclude DMS from Battery Optimization."
            mfr.contains("vivo") ->
                "Funtouch OS: Settings > Battery > Background power consumption management > Allow high background power usage for DMS."
            mfr.contains("google") ->
                "Google Pixel: App Info > App battery usage > Allow background usage > Unrestricted."
            mfr.contains("motorola") ->
                "Motorola Android: App Info > Battery > Unrestricted and disable Adaptive Battery restrictions for DMS."
            else ->
                "Standard Android: App Info > Battery > Unrestricted so Lost Mode services are not terminated in the background."
        }
        return mapOf(
            "manufacturer" to Build.MANUFACTURER,
            "model" to Build.MODEL,
            "androidVersion" to Build.VERSION.RELEASE,
            "sdkInt" to Build.VERSION.SDK_INT.toString(),
            "guidance" to guidance
        )
    }
}
