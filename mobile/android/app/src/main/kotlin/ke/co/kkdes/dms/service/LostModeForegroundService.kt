package ke.co.kkdes.dms.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import ke.co.kkdes.dms.R
import ke.co.kkdes.dms.admin.DeviceLockManager
import ke.co.kkdes.dms.alarm.RecoveryAlarmEngine
import ke.co.kkdes.dms.audio.AlertAudioRecorder
import ke.co.kkdes.dms.camera.AlertCameraAndFlashEngine
import ke.co.kkdes.dms.capability.EnterpriseCapabilityManager
import ke.co.kkdes.dms.gps.GpsRecoveryEngine
import ke.co.kkdes.dms.lostmode.AlertOverlayWindowManager
import ke.co.kkdes.dms.lostmode.LostModeController
import ke.co.kkdes.dms.lostmode.LostModeOverlayActivity
import ke.co.kkdes.dms.monitoring.ConnectivityMonitor
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import ke.co.kkdes.dms.sync.LocationSyncWorker

/**
 * Independent Native Android Foreground Service for active Lost Mode.
 * - Holds PARTIAL_WAKE_LOCK so continuous alarm & GPS survive screen-off lockdown.
 * - Uses high-priority Full-Screen Intent + screen-wake BroadcastReceiver so whenever
 *   the screen wakes while Lost Mode is active, LostModeOverlayActivity stays in front
 *   and prevents normal phone operation until authorized owner recovery or deactivation SMS.
 */
class LostModeForegroundService : Service() {

    private lateinit var stateStore: ProtectionStateStore
    private lateinit var alarmEngine: RecoveryAlarmEngine
    private lateinit var cameraFlashEngine: AlertCameraAndFlashEngine
    private lateinit var audioRecorder: AlertAudioRecorder
    private lateinit var gpsEngine: GpsRecoveryEngine
    private lateinit var connectivityMonitor: ConnectivityMonitor
    private lateinit var lockManager: DeviceLockManager
    private lateinit var enterpriseManager: EnterpriseCapabilityManager
    private lateinit var overlayWindowManager: AlertOverlayWindowManager
    private lateinit var lostModeController: LostModeController

    private var wakeLock: PowerManager.WakeLock? = null
    private var screenReceiverRegistered = false
    private var overlayPausedUntilMs = 0L
    private val handler = Handler(Looper.getMainLooper())

    private val lockdownWatchdog = object : Runnable {
        override fun run() {
            if (stateStore.getProtectionMode() != ProtectionMode.LOST_MODE || stateStore.isDemoModeEnabled()) {
                overlayWindowManager.dismiss()
                return
            }
            // Continuously enforce maximum alarm/music volume so volume can never be lowered
            val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            am?.let {
                runCatching {
                    it.setStreamVolume(
                        AudioManager.STREAM_ALARM,
                        it.getStreamMaxVolume(AudioManager.STREAM_ALARM),
                        0
                    )
                    it.setStreamVolume(
                        AudioManager.STREAM_MUSIC,
                        it.getStreamMaxVolume(AudioManager.STREAM_MUSIC),
                        0
                    )
                }
            }
            // Keep full-screen TYPE_APPLICATION_OVERLAY shield pinned on top of Home/Recents/all apps
            if (System.currentTimeMillis() >= overlayPausedUntilMs && !overlayWindowManager.isShowing()) {
                attachPersistentOverlayShield()
            }
            handler.postDelayed(this, LOCKDOWN_WATCHDOG_MS)
        }
    }

    private val screenGuardReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (stateStore.getProtectionMode() != ProtectionMode.LOST_MODE) return
            if (stateStore.isDemoModeEnabled()) return

            when (intent.action) {
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    // Re-assert persistent overlay shield immediately (0ms lag over Home/Recents)
                    if (System.currentTimeMillis() >= overlayPausedUntilMs) {
                        attachPersistentOverlayShield()
                    }
                    // Keep the Lost Mode Alert screen in front whenever the screen wakes
                    launchLostModeOverlay(promptBiometric = false)
                    // Capture front-camera recovery photo & short ambient clip when screen wakes during Alert Mode
                    if (stateStore.isUserUnlocked()) {
                        cameraFlashEngine.captureFrontPhoto("SCREEN_INTERACTION") {
                            LocationSyncWorker.enqueueSync(this@LostModeForegroundService)
                        }
                        audioRecorder.captureAmbientClip("SCREEN_INTERACTION") {
                            LocationSyncWorker.enqueueSync(this@LostModeForegroundService)
                        }
                    }
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        stateStore = ProtectionStateStore(this)
        alarmEngine = RecoveryAlarmEngine(this)
        cameraFlashEngine = AlertCameraAndFlashEngine(this)
        audioRecorder = AlertAudioRecorder(this)
        gpsEngine = GpsRecoveryEngine(this)
        connectivityMonitor = ConnectivityMonitor(this)
        lockManager = DeviceLockManager(this)
        enterpriseManager = EnterpriseCapabilityManager(this)
        overlayWindowManager = AlertOverlayWindowManager(this)
        lostModeController = LostModeController(this)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_LOST_MODE -> {
                stopProtectionEngines()
                sendBroadcast(Intent(LostModeOverlayActivity.ACTION_CLOSE_OVERLAY).setPackage(packageName))
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_SILENCE_ALARM_ONLY -> {
                alarmEngine.stop()
                stateStore.appendSecurityEvent(
                    category = "ALARM_STOPPED",
                    result = "AUTHORIZED_SILENCE",
                    details = "Alarm silenced while maintaining active Lost Mode state."
                )
                return START_STICKY
            }

            ACTION_REASSERT_OVERLAY -> {
                if (stateStore.getProtectionMode() == ProtectionMode.LOST_MODE && !stateStore.isDemoModeEnabled()) {
                    overlayPausedUntilMs = 0L
                    attachPersistentOverlayShield()
                }
                return START_STICKY
            }

            else -> {
                val isDirectBoot = intent?.getBooleanExtra(EXTRA_DIRECT_BOOT, false) == true ||
                    !stateStore.isUserUnlocked()
                overlayPausedUntilMs = 0L
                acquireWakeLock()
                registerScreenGuard()
                startAsForeground(isDirectBoot)
                // Re-apply Device Owner lockdown (Power-Off menu, Status Bar, Wi-Fi/Data/Airplane, Volume)
                val alarmCfg = stateStore.getAlarmConfig()
                enterpriseManager.applyManagedLostModeRestrictions(alarmCfg.customMessage)
                startProtectionEngines(isDirectBoot)
                // Attach persistent full-screen TYPE_APPLICATION_OVERLAY shield immediately
                attachPersistentOverlayShield()
                handler.removeCallbacks(lockdownWatchdog)
                handler.postDelayed(lockdownWatchdog, LOCKDOWN_WATCHDOG_MS)
                // On live trigger lock screen immediately; on Direct Boot wake up Alert Lock Screen right over keyguard
                if (!isDirectBoot) {
                    lockManager.lockDeviceNow()
                }
                handler.postDelayed({
                    if (stateStore.getProtectionMode() == ProtectionMode.LOST_MODE) {
                        launchLostModeOverlay(promptBiometric = false)
                    }
                }, 300L)
                return START_STICKY
            }
        }
    }

    private fun startAsForeground(isDirectBoot: Boolean) {
        val overlayIntent = Intent(this, LostModeOverlayActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }
        val openOverlay = PendingIntent.getActivity(
            this,
            100,
            overlayIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = runCatching {
            BitmapFactory.decodeResource(resources, R.drawable.mulika_splash_logo)
        }.getOrNull()

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("DMS Mulika Mwizi — ALERT MODE ACTIVE")
            .setContentText("Device locked by DMS Mulika Mwizi. Continuous alarm active until deactivation SMS or owner verification.")
            .setSmallIcon(R.drawable.ic_stat_mulika)
            .setLargeIcon(largeIcon)
            .setColor(Color.parseColor("#2563EB"))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setFullScreenIntent(openOverlay, true)
            .setContentIntent(openOverlay)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            if (isDirectBoot) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                )
            } else {
                val fullTypes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION or
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK or
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA or
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                } else {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION or
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                }
                runCatching {
                    startForeground(NOTIFICATION_ID, notification, fullTypes)
                }.onFailure {
                    runCatching {
                        startForeground(
                            NOTIFICATION_ID,
                            notification,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION or
                                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                        )
                    }.onFailure {
                        startForeground(
                            NOTIFICATION_ID,
                            notification,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                        )
                    }
                }
            }
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun attachPersistentOverlayShield() {
        val alarmCfg = stateStore.getAlarmConfig()
        overlayWindowManager.show(
            alarmConfig = alarmCfg,
            onAuthorizedUnlock = { method ->
                lostModeController.deactivateLostMode(method)
            },
            onRequestBiometricUnlock = {
                // Pause overlay for 25s while LostModeOverlayActivity displays Android BiometricPrompt;
                // if user cancels or leaves without unlocking, overlay snaps straight back!
                overlayPausedUntilMs = System.currentTimeMillis() + 25_000L
                launchLostModeOverlay(promptBiometric = true)
            }
        )
    }

    private fun launchLostModeOverlay(promptBiometric: Boolean = false) {
        runCatching {
            val intent = Intent(this, LostModeOverlayActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
                if (promptBiometric) {
                    putExtra(LostModeOverlayActivity.EXTRA_PROMPT_BIOMETRIC, true)
                }
            }
            startActivity(intent)
        }
    }

    private fun startProtectionEngines(isDirectBoot: Boolean) {
        val alarmCfg = stateStore.getAlarmConfig()
        alarmEngine.startLostModeCycle(alarmCfg)
        // Start rear camera flashlight strobe immediately so the phone is visible in dark/crowded areas
        cameraFlashEngine.startFlashStrobe()
        stateStore.appendSecurityEvent(
            category = "ALARM_STARTED",
            result = if (isDirectBoot) "DIRECT_BOOT_CONTINUOUS" else "CONTINUOUS",
            details = "Continuous max-volume Lost Mode alarm & flashlight strobe started (profile=${alarmCfg.profileId}, directBoot=$isDirectBoot)."
        )

        // WorkManager, camera capture & Credential-Encrypted queues require unlocked user storage.
        // Alarm, flashlight strobe, vibration, WakeLock, Device Owner lock, and Alert Lock Screen already run in Direct Boot.
        if (!isDirectBoot && stateStore.isUserUnlocked()) {
            gpsEngine.startTracking {
                LocationSyncWorker.enqueueSync(this)
            }

            // Capture immediate front-camera recovery photo + short ambient audio clip on alert activation
            cameraFlashEngine.captureFrontPhoto("ALERT_ACTIVATED") {
                LocationSyncWorker.enqueueSync(this)
            }
            audioRecorder.captureAmbientClip("ALERT_ACTIVATED") {
                LocationSyncWorker.enqueueSync(this)
            }
            cameraFlashEngine.startMovementMonitoring {
                LocationSyncWorker.enqueueSync(this)
            }

            connectivityMonitor.registerInternetAvailableCallback {
                stateStore.appendSecurityEvent(
                    category = "CONNECTIVITY_CHANGED",
                    result = "INTERNET_AVAILABLE",
                    details = "Internet connectivity restored; scheduling pending recovery location & photo sync."
                )
                LocationSyncWorker.enqueueSync(this)
            }
        }
    }

    private fun stopProtectionEngines() {
        handler.removeCallbacksAndMessages(null)
        overlayWindowManager.dismiss()
        alarmEngine.stop()
        cameraFlashEngine.stopAll()
        audioRecorder.stopAll()
        gpsEngine.stopTracking()
        connectivityMonitor.unregisterCallback()
        unregisterScreenGuard()
        releaseWakeLock()
    }

    private fun registerScreenGuard() {
        if (screenReceiverRegistered) return
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        registerReceiver(screenGuardReceiver, filter)
        screenReceiverRegistered = true
    }

    private fun unregisterScreenGuard() {
        if (!screenReceiverRegistered) return
        runCatching { unregisterReceiver(screenGuardReceiver) }
        screenReceiverRegistered = false
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ke.co.kkdes.dms:LostModeWakeLock").apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    private fun releaseWakeLock() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        wakeLock = null
    }

    override fun onDestroy() {
        stopProtectionEngines()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "DMS Alert Mode Protection",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Active Lost Mode lockdown, continuous alarm, and GPS recovery."
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    companion object {
        const val CHANNEL_ID = "dms_lost_mode_channel_v2"
        const val NOTIFICATION_ID = 4109
        const val ACTION_START_LOST_MODE = "ke.co.kkdes.dms.action.START_LOST_MODE"
        const val ACTION_STOP_LOST_MODE = "ke.co.kkdes.dms.action.STOP_LOST_MODE"
        const val ACTION_SILENCE_ALARM_ONLY = "ke.co.kkdes.dms.action.SILENCE_ALARM_ONLY"
        const val ACTION_REASSERT_OVERLAY = "ke.co.kkdes.dms.action.REASSERT_OVERLAY"
        const val EXTRA_DIRECT_BOOT = "ke.co.kkdes.dms.extra.DIRECT_BOOT"
        private const val LOCKDOWN_WATCHDOG_MS = 1_500L
    }
}
