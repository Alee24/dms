package ke.co.kkdes.dms.permissions

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.admin.DeviceLockManager

/**
 * Centralized Android Permission Manager.
 * Evaluates actual OS permission state transparently without requesting unrelated permissions
 * or misusing accessibility services.
 */
class PermissionManager(context: Context) {

    private val appContext = context.applicationContext
    private val lockManager = DeviceLockManager(appContext)
    private val powerManager = appContext.getSystemService(Context.POWER_SERVICE) as PowerManager

    private fun isGranted(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(appContext, permission) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun isNotificationListenerEnabled(): Boolean {
        return runCatching {
            NotificationManagerCompat.getEnabledListenerPackages(appContext)
                .contains(appContext.packageName)
        }.getOrDefault(false)
    }

    fun getPermissionReport(): List<Map<String, Any>> {
        val smsGranted = isGranted(Manifest.permission.RECEIVE_SMS)
        val notificationAccess = isNotificationListenerEnabled()
        val fineLocation = isGranted(Manifest.permission.ACCESS_FINE_LOCATION)
        val bgLocation = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            isGranted(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        } else {
            fineLocation
        }
        val notifications = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            isGranted(Manifest.permission.POST_NOTIFICATIONS)
        } else {
            true
        }
        val microphone = isGranted(Manifest.permission.RECORD_AUDIO)
        val camera = isGranted(Manifest.permission.CAMERA)
        val deviceAdmin = lockManager.isAdminActive()
        val overlayGranted = Settings.canDrawOverlays(appContext)
        val ignoringBatteryOpt = powerManager.isIgnoringBatteryOptimizations(appContext.packageName)

        return listOf(
            mapOf(
                "id" to "receive_sms",
                "name" to "SMS Reception",
                "granted" to smsGranted,
                "required" to true,
                "purpose" to "Primary offline trigger: receive authenticated DMS ACTIVATE and DMS DEACTIVATE SMS commands.",
                "consequence" to "Direct offline SMS command activation and deactivation cannot function."
            ),
            mapOf(
                "id" to "notification_listener",
                "name" to "Notification Access (WhatsApp / Email / SMS)",
                "granted" to notificationAccess,
                "required" to false,
                "purpose" to "Detect your authenticated DMS ACTIVATE / DMS DEACTIVATE command in WhatsApp, Email, SMS, or messaging notifications.",
                "consequence" to "DMS will still work via direct SMS, but will not trigger from WhatsApp or email notifications."
            ),
            mapOf(
                "id" to "device_admin",
                "name" to "Device Administration",
                "granted" to deviceAdmin,
                "required" to true,
                "purpose" to "Turn off and lock the screen immediately when an authenticated activation command arrives.",
                "consequence" to "Lost Mode alarm and GPS can still operate, but automatic screen-off locking will fail."
            ),
            mapOf(
                "id" to "overlay_permission",
                "name" to "Display Over Other Apps (Alert Lock Screen)",
                "granted" to overlayGranted,
                "required" to true,
                "purpose" to "Allow DMS to display the persistent Alert Mode lock screen from the background when triggered via SMS/WhatsApp/Email.",
                "consequence" to "Android 10+ may block the full-screen Alert Mode lock screen from appearing over other apps."
            ),
            mapOf(
                "id" to "notifications",
                "name" to "Notifications",
                "granted" to notifications,
                "required" to true,
                "purpose" to "Display mandatory Android foreground service notifications during active Lost Mode.",
                "consequence" to "Android may suppress protection status alerts or restrict foreground visibility."
            ),
            mapOf(
                "id" to "fine_location",
                "name" to "Precise Location (GPS/GNSS)",
                "granted" to fineLocation,
                "required" to true,
                "purpose" to "Acquire authorized recovery GPS coordinates exclusively during Lost Mode.",
                "consequence" to "Device coordinates cannot be recorded or synchronized during recovery."
            ),
            mapOf(
                "id" to "background_location",
                "name" to "Background Location",
                "granted" to bgLocation,
                "required" to false,
                "purpose" to "Maintain GNSS acquisition during Lost Mode while the screen is locked.",
                "consequence" to "Location updates may pause if Android restricts foreground service background location."
            ),
            mapOf(
                "id" to "battery_optimization",
                "name" to "Unrestricted Background Execution",
                "granted" to ignoringBatteryOpt,
                "required" to false,
                "purpose" to "Prevent Android/OEM battery managers from terminating active Lost Mode recovery services.",
                "consequence" to "Manufacturer battery savers may interrupt alarm playback or GPS collection."
            ),
            mapOf(
                "id" to "camera",
                "name" to "Camera & Flashlight (Alert Mode Only)",
                "granted" to camera,
                "required" to false,
                "purpose" to "Flashes the rear torch on/off and captures front-camera recovery photos ONLY while Alert Mode is active (on trigger, movement, or screen use).",
                "consequence" to "Flashlight strobe and Alert Mode front-camera recovery photos will be skipped."
            ),
            mapOf(
                "id" to "record_audio",
                "name" to "Microphone (Voice Studio Only)",
                "granted" to microphone,
                "required" to false,
                "purpose" to "Record a personal recovery announcement when you explicitly tap Record.",
                "consequence" to "Custom voice recording is unavailable; bundled English/Kiswahili announcements still work."
            )
        )
    }

    fun openInternetConnectivityPanelIntent(): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Intent(Settings.Panel.ACTION_INTERNET_CONNECTIVITY).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        } else {
            Intent(Settings.ACTION_WIFI_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
    }

    fun openBatteryOptimizationSettingsIntent(): Intent {
        return Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:${appContext.packageName}")
        }
    }

    fun openBatteryOptimizationListFallbackIntent(): Intent {
        return Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openNotificationListenerSettingsIntent(): Intent {
        return Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openAppNotificationSettingsIntent(): Intent {
        return Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, appContext.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openLocationSettingsIntent(): Intent {
        return Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openOverlayPermissionSettingsIntent(): Intent {
        return Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:${appContext.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openSecuritySettingsIntent(): Intent {
        return Intent(Settings.ACTION_SECURITY_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    fun openAppSettingsIntent(): Intent {
        return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${appContext.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }
}
