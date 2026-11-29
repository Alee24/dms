package ke.co.kkdes.dms.lostmode

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.R
import ke.co.kkdes.dms.admin.DeviceLockManager
import ke.co.kkdes.dms.crypto.CryptographicAuthManager
import ke.co.kkdes.dms.service.LostModeForegroundService
import ke.co.kkdes.dms.state.AlarmConfig
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore

/**
 * Persistent Full-Screen Immersive Lost Mode Lock Screen.
 * - Hides status & navigation bars (immersive sticky) to block casual Quick Settings access.
 * - When Device Owner is active, runs in official Android Enterprise Lock Task Mode
 *   (LOCK_TASK_FEATURE_NONE), disabling the long-press power-off menu, Quick Settings,
 *   Home, Recents, Volume, Airplane Mode, and Wi-Fi/Mobile Data toggling.
 * - Intercepts and blocks Volume Up/Down/Mute, Media, Back, Menu, and Search keys.
 * - Only keying in the authorized Deactivation Key / Recovery PIN (or receiving an
 *   authenticated deactivation SMS/notification) unlocks and silences the device.
 * - Emergency Call remains accessible for safety compliance.
 */
class LostModeOverlayActivity : AppCompatActivity() {

    private lateinit var stateStore: ProtectionStateStore
    private lateinit var authManager: CryptographicAuthManager
    private lateinit var controller: LostModeController
    private lateinit var lockManager: DeviceLockManager
    private var authorizedExit = false

    private val closeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == ACTION_CLOSE_OVERLAY) {
                authorizedExit = true
                runCatching { stopLockTask() }
                finishAndRemoveTask()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        stateStore = ProtectionStateStore(this)
        authManager = CryptographicAuthManager(this)
        controller = LostModeController(this)
        lockManager = DeviceLockManager(this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        // Block Back button completely while Lost Mode is active
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (stateStore.getProtectionMode() != ProtectionMode.LOST_MODE || authorizedExit) {
                    finish()
                } else {
                    lockManager.lockDeviceNow()
                }
            }
        })

        val filter = IntentFilter(ACTION_CLOSE_OVERLAY)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(closeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            registerReceiver(closeReceiver, filter)
        }

        val alarmCfg = stateStore.getAlarmConfig()
        setContentView(buildRecoveryView(alarmCfg))
        applyImmersiveLockdownChrome()

        // Engage official Android Enterprise Lock Task Mode (blocks Power-Off menu, Quick Settings, Home, Recents)
        if (lockManager.isDeviceOwner()) {
            runCatching { startLockTask() }
        }

        if (intent?.getBooleanExtra(EXTRA_PROMPT_BIOMETRIC, false) == true) {
            window.decorView.postDelayed({ launchBiometricOwnerPrompt() }, 250L)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra(EXTRA_PROMPT_BIOMETRIC, false)) {
            launchBiometricOwnerPrompt()
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveLockdownChrome()
        }
    }

    private fun applyImmersiveLockdownChrome() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let { ctrl ->
                ctrl.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                ctrl.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (!authorizedExit && stateStore.getProtectionMode() == ProtectionMode.LOST_MODE) {
            when (event.keyCode) {
                KeyEvent.KEYCODE_VOLUME_DOWN,
                KeyEvent.KEYCODE_VOLUME_UP,
                KeyEvent.KEYCODE_VOLUME_MUTE,
                KeyEvent.KEYCODE_MUTE,
                KeyEvent.KEYCODE_MEDIA_PAUSE,
                KeyEvent.KEYCODE_MEDIA_STOP,
                KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
                KeyEvent.KEYCODE_HEADSETHOOK,
                KeyEvent.KEYCODE_BACK,
                KeyEvent.KEYCODE_MENU,
                KeyEvent.KEYCODE_SEARCH -> {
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
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (!authorizedExit &&
            stateStore.getProtectionMode() == ProtectionMode.LOST_MODE &&
            !stateStore.isDemoModeEnabled()
        ) {
            reassertLockdown()
        }
    }

    override fun onStop() {
        super.onStop()
        if (!authorizedExit &&
            stateStore.getProtectionMode() == ProtectionMode.LOST_MODE &&
            !stateStore.isDemoModeEnabled()
        ) {
            // Immediately re-assert the top-level TYPE_APPLICATION_OVERLAY shield so Home/Recents cannot be used
            runCatching {
                startService(
                    Intent(this, LostModeForegroundService::class.java).apply {
                        action = LostModeForegroundService.ACTION_REASSERT_OVERLAY
                    }
                )
            }
        }
    }

    private fun reassertLockdown() {
        lockManager.lockDeviceNow()
        runCatching {
            startService(
                Intent(this, LostModeForegroundService::class.java).apply {
                    action = LostModeForegroundService.ACTION_REASSERT_OVERLAY
                }
            )
        }
        val relaunch = Intent(this, LostModeOverlayActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }
        runCatching { startActivity(relaunch) }
    }

    private fun launchBiometricOwnerPrompt() {
        val authenticators =
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL

        val canAuth = BiometricManager.from(this).canAuthenticate(authenticators)
        if (canAuth != BiometricManager.BIOMETRIC_SUCCESS) {
            Toast.makeText(
                this,
                "Device biometrics/lock not available yet. Enter your Deactivation Key or Recovery PIN.",
                Toast.LENGTH_LONG
            ).show()
            return
        }

        val executor = ContextCompat.getMainExecutor(this)
        val prompt = BiometricPrompt(
            this,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    completeAuthorizedUnlock("BIOMETRIC_OR_DEVICE_LOCK")
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    // User cancelled or failed — re-assert persistent overlay shield immediately
                    runCatching {
                        startService(
                            Intent(this@LostModeOverlayActivity, LostModeForegroundService::class.java).apply {
                                action = LostModeForegroundService.ACTION_REASSERT_OVERLAY
                            }
                        )
                    }
                }
            }
        )

        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Owner Verification — DMS Mulika Mwizi")
            .setSubtitle("Verify your fingerprint, face, or phone screen lock to stop the alarm")
            .setAllowedAuthenticators(authenticators)
            .build()

        runCatching { prompt.authenticate(promptInfo) }
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(closeReceiver) }
        super.onDestroy()
    }

    private fun buildRecoveryView(cfg: AlarmConfig): ScrollView {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#0D0307"))
            isFillViewport = true
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(52, 72, 52, 60)
        }

        val logo = ImageView(this).apply {
            setImageResource(R.drawable.mulika_splash_logo)
            layoutParams = LinearLayout.LayoutParams(180, 180).apply { bottomMargin = 18 }
        }
        root.addView(logo)

        val pillBg = GradientDrawable().apply {
            setColor(Color.parseColor("#DC2626"))
            cornerRadius = 40f
        }
        val statusPill = TextView(this).apply {
            text = "MULIKA MWIZI — DEVICE LOCKED"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = pillBg
            setPadding(34, 12, 34, 12)
            textSize = 12f
            setTypeface(null, Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 20 }
        }
        root.addView(statusPill)

        val heading = TextView(this).apply {
            text = "DEVICE REPORTED MISSING"
            setTextColor(Color.parseColor("#F8FAFC"))
            textSize = 23f
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14 }
        }
        root.addView(heading)

        val bodyText = cfg.customMessage.ifBlank {
            "This device is locked by Mulika Mwizi. Volume, navigation, and settings are restricted. Enter the owner's deactivation password or send the deactivation SMS to unlock."
        }
        val body = TextView(this).apply {
            text = bodyText
            setTextColor(Color.parseColor("#E2E8F0"))
            textSize = 14.5f
            gravity = Gravity.CENTER
            setLineSpacing(5f, 1.15f)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 22 }
        }
        root.addView(body)

        if (cfg.displayRecoveryPhone && cfg.primaryRecoveryPhone.isNotBlank()) {
            val phoneCardBg = GradientDrawable().apply {
                setColor(Color.parseColor("#2A0B14"))
                setStroke(2, Color.parseColor("#EF4444"))
                cornerRadius = 24f
            }
            val phoneLabel = TextView(this).apply {
                text = "OWNER RECOVERY CONTACT"
                setTextColor(Color.parseColor("#FCA5A5"))
                textSize = 11.5f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
            }
            val phoneValue = TextView(this).apply {
                text = cfg.primaryRecoveryPhone
                setTextColor(Color.parseColor("#F8FAFC"))
                textSize = 21f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                setPadding(24, 16, 24, 16)
                background = phoneCardBg
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = 8; bottomMargin = 22 }
            }
            root.addView(phoneLabel)
            root.addView(phoneValue)
        }

        // Inline Password / Deactivation Key / Recovery PIN Input (primary unlock action)
        val inputBg = GradientDrawable().apply {
            setColor(Color.parseColor("#111B2E"))
            setStroke(2, Color.parseColor("#38BDF8"))
            cornerRadius = 24f
        }
        val passwordInput = EditText(this).apply {
            hint = "Enter Deactivation Key or Recovery PIN"
            setHintTextColor(Color.parseColor("#94A3B8"))
            setTextColor(Color.parseColor("#F8FAFC"))
            background = inputBg
            setPadding(36, 28, 36, 28)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14 }
        }
        root.addView(passwordInput)

        val errorLabel = TextView(this).apply {
            setTextColor(Color.parseColor("#FCA5A5"))
            textSize = 13f
            gravity = Gravity.CENTER
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 12 }
        }
        root.addView(errorLabel)

        val unlockBtnBg = GradientDrawable().apply {
            setColor(Color.parseColor("#2563EB"))
            cornerRadius = 56f
        }
        val unlockBtn = Button(this).apply {
            text = "Verify Password & Unlock"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = unlockBtnBg
            setPadding(32, 24, 32, 24)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 18 }
            setOnClickListener {
                val entered = passwordInput.text.toString()
                if (authManager.verifyEmergencyRecoveryCredential(entered)) {
                    completeAuthorizedUnlock("LOCAL_PASSWORD_OR_KEY")
                } else {
                    passwordInput.text.clear()
                    errorLabel.text = "Incorrect password/key or rate-limited. Alarm remains active."
                    errorLabel.visibility = View.VISIBLE
                    stateStore.appendSecurityEvent(
                        category = "LOCAL_RECOVERY_FAILED",
                        result = "DENIED",
                        details = "Invalid password entered on locked Alert screen."
                    )
                }
            }
        }
        root.addView(unlockBtn)

        // Biometric / Device Screen Lock Owner Unlock Button
        val bioBtnBg = GradientDrawable().apply {
            setColor(Color.parseColor("#0F766E"))
            cornerRadius = 56f
        }
        val bioBtn = Button(this).apply {
            text = "Unlock With Biometrics / Phone Lock"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = bioBtnBg
            setPadding(32, 22, 32, 22)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14 }
            setOnClickListener { launchBiometricOwnerPrompt() }
        }
        root.addView(bioBtn)

        // Emergency Call Button (always unobstructed for safety compliance)
        val emergencyBtnBg = GradientDrawable().apply {
            setColor(Color.parseColor("#7F1D1D"))
            cornerRadius = 56f
        }
        val emergencyBtn = Button(this).apply {
            text = "Emergency Call"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = emergencyBtnBg
            setPadding(32, 20, 32, 20)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            setOnClickListener {
                runCatching {
                    val intent = Intent("com.android.phone.EmergencyDialer.DIAL").apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                }.onFailure {
                    startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")))
                }
            }
        }
        root.addView(emergencyBtn)

        scroll.addView(root)
        return scroll
    }

    private fun completeAuthorizedUnlock(method: String) {
        authorizedExit = true
        runCatching { stopLockTask() }
        controller.deactivateLostMode(method)
        Toast.makeText(this, "Password verified. Alarm stopped & device unlocked.", Toast.LENGTH_LONG).show()
        finishAndRemoveTask()
    }

    companion object {
        const val ACTION_CLOSE_OVERLAY = "ke.co.kkdes.dms.action.CLOSE_LOST_MODE_OVERLAY"
        const val EXTRA_PROMPT_BIOMETRIC = "ke.co.kkdes.dms.extra.PROMPT_BIOMETRIC"
    }
}
