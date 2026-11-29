package ke.co.kkdes.dms.lostmode

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import ke.co.kkdes.dms.R
import ke.co.kkdes.dms.crypto.CryptographicAuthManager
import ke.co.kkdes.dms.state.AlarmConfig
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore

/**
 * Persistent Full-Screen TYPE_APPLICATION_OVERLAY Lockdown Shield attached directly by
 * LostModeForegroundService.
 *
 * Unlike a standard Activity, a TYPE_APPLICATION_OVERLAY window stays pinned on top of
 * Home, Recents, and every other app with zero delay (immune to Android's 5-second Home-button
 * activity-launch cooldown), making the phone virtually unusable until the rightful owner
 * unlocks it via Password/Secret Key/Recovery PIN, Biometrics/Phone PIN, or Deactivation SMS.
 *
 * Emergency calling (112/999/911) always remains accessible.
 */
class AlertOverlayWindowManager(context: Context) {

    private val appContext = context.applicationContext
    private val windowManager = appContext.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val stateStore = ProtectionStateStore(appContext)
    private val authManager = CryptographicAuthManager(appContext)

    private var overlayView: View? = null

    fun isShowing(): Boolean = overlayView != null

    fun show(
        alarmConfig: AlarmConfig,
        onAuthorizedUnlock: (String) -> Unit,
        onRequestBiometricUnlock: () -> Unit
    ) {
        if (overlayView != null) return
        if (!Settings.canDrawOverlays(appContext)) return

        val container = object : FrameLayout(appContext) {
            override fun dispatchKeyEvent(event: KeyEvent): Boolean {
                if (stateStore.getProtectionMode() == ProtectionMode.LOST_MODE) {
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
                            enforceMaxVolume()
                            return true
                        }
                    }
                }
                return super.dispatchKeyEvent(event)
            }
        }

        container.isFocusableInTouchMode = true
        container.addView(
            buildShieldView(
                cfg = alarmConfig,
                onAuthorizedUnlock = onAuthorizedUnlock,
                onRequestBiometricUnlock = onRequestBiometricUnlock
            )
        )

        val flags = (
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                or WindowManager.LayoutParams.FLAG_FULLSCREEN
                or WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            flags,
            PixelFormat.OPAQUE
        ).apply {
            gravity = Gravity.CENTER
            softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        runCatching {
            windowManager.addView(container, params)
            overlayView = container
            container.requestFocus()
        }
    }

    fun dismiss() {
        val v = overlayView ?: return
        overlayView = null
        runCatching { windowManager.removeViewImmediate(v) }
            .onFailure { runCatching { windowManager.removeView(v) } }
    }

    private fun enforceMaxVolume() {
        val am = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        runCatching {
            am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0)
            am.setStreamVolume(AudioManager.STREAM_MUSIC, am.getStreamMaxVolume(AudioManager.STREAM_MUSIC), 0)
        }
    }

    private fun buildShieldView(
        cfg: AlarmConfig,
        onAuthorizedUnlock: (String) -> Unit,
        onRequestBiometricUnlock: () -> Unit
    ): ScrollView {
        val scroll = ScrollView(appContext).apply {
            setBackgroundColor(Color.parseColor("#0D0307"))
            isFillViewport = true
        }

        val root = LinearLayout(appContext).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(52, 96, 52, 64)
        }

        val logo = ImageView(appContext).apply {
            setImageResource(R.drawable.mulika_splash_logo)
            layoutParams = LinearLayout.LayoutParams(160, 160).apply { bottomMargin = 16 }
        }
        root.addView(logo)

        val pillBg = GradientDrawable().apply {
            setColor(Color.parseColor("#DC2626"))
            cornerRadius = 40f
        }
        val statusPill = TextView(appContext).apply {
            text = "DMS MULIKA MWIZI — DEVICE LOCKED"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = pillBg
            setPadding(34, 12, 34, 12)
            textSize = 12f
            setTypeface(null, Typeface.BOLD)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 18 }
        }
        root.addView(statusPill)

        val heading = TextView(appContext).apply {
            text = "DEVICE REPORTED MISSING"
            setTextColor(Color.parseColor("#F8FAFC"))
            textSize = 22f
            setTypeface(null, Typeface.BOLD)
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 12 }
        }
        root.addView(heading)

        val bodyText = cfg.customMessage.ifBlank {
            "This device is locked by DMS Mulika Mwizi. Siren, flashlight strobe, GPS, and front-camera recovery capture remain active across restarts until unlocked by the rightful owner."
        }
        val body = TextView(appContext).apply {
            text = bodyText
            setTextColor(Color.parseColor("#E2E8F0"))
            textSize = 14f
            gravity = Gravity.CENTER
            setLineSpacing(4f, 1.15f)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 20 }
        }
        root.addView(body)

        if (cfg.displayRecoveryPhone && cfg.primaryRecoveryPhone.isNotBlank()) {
            val phoneCardBg = GradientDrawable().apply {
                setColor(Color.parseColor("#2A0B14"))
                setStroke(2, Color.parseColor("#EF4444"))
                cornerRadius = 22f
            }
            val phoneLabel = TextView(appContext).apply {
                text = "OWNER RECOVERY CONTACT"
                setTextColor(Color.parseColor("#FCA5A5"))
                textSize = 11.5f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
            }
            val phoneValue = TextView(appContext).apply {
                text = cfg.primaryRecoveryPhone
                setTextColor(Color.parseColor("#F8FAFC"))
                textSize = 20f
                setTypeface(null, Typeface.BOLD)
                gravity = Gravity.CENTER
                setPadding(24, 14, 24, 14)
                background = phoneCardBg
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = 8; bottomMargin = 20 }
            }
            root.addView(phoneLabel)
            root.addView(phoneValue)
        }

        val inputBg = GradientDrawable().apply {
            setColor(Color.parseColor("#111B2E"))
            setStroke(2, Color.parseColor("#38BDF8"))
            cornerRadius = 22f
        }
        val passwordInput = EditText(appContext).apply {
            hint = "Enter Deactivation Key or Recovery PIN"
            setHintTextColor(Color.parseColor("#94A3B8"))
            setTextColor(Color.parseColor("#F8FAFC"))
            background = inputBg
            setPadding(34, 26, 34, 26)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 12 }
        }
        root.addView(passwordInput)

        val errorLabel = TextView(appContext).apply {
            setTextColor(Color.parseColor("#FCA5A5"))
            textSize = 12.5f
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
        val unlockBtn = Button(appContext).apply {
            text = "Verify Key / PIN & Unlock"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = unlockBtnBg
            setPadding(30, 22, 30, 22)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 12 }
            setOnClickListener {
                val entered = passwordInput.text.toString()
                if (authManager.verifyEmergencyRecoveryCredential(entered)) {
                    dismiss()
                    Toast.makeText(
                        appContext,
                        "Verified. Alarm stopped & device unlocked.",
                        Toast.LENGTH_LONG
                    ).show()
                    onAuthorizedUnlock("OVERLAY_KEY_OR_PIN")
                } else {
                    passwordInput.text.clear()
                    errorLabel.text = "Incorrect key/PIN or rate-limited. Alarm remains active."
                    errorLabel.visibility = View.VISIBLE
                    enforceMaxVolume()
                    stateStore.appendSecurityEvent(
                        category = "LOCAL_RECOVERY_FAILED",
                        result = "DENIED",
                        details = "Invalid credential entered on persistent Alert overlay shield."
                    )
                }
            }
        }
        root.addView(unlockBtn)

        val bioBtnBg = GradientDrawable().apply {
            setColor(Color.parseColor("#0F766E"))
            cornerRadius = 56f
        }
        val bioBtn = Button(appContext).apply {
            text = "Unlock With Biometrics / Phone Lock"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = bioBtnBg
            setPadding(30, 20, 30, 20)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = 14 }
            setOnClickListener {
                // Temporarily lower overlay while BiometricPrompt Activity opens so user can touch prompt
                dismiss()
                onRequestBiometricUnlock()
            }
        }
        root.addView(bioBtn)

        val emergencyBtnBg = GradientDrawable().apply {
            setColor(Color.parseColor("#7F1D1D"))
            cornerRadius = 56f
        }
        val emergencyBtn = Button(appContext).apply {
            text = "Emergency Call (112 / 999)"
            setTextColor(Color.parseColor("#F8FAFC"))
            background = emergencyBtnBg
            setPadding(30, 18, 30, 18)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            setOnClickListener {
                // Temporarily drop overlay so emergency dialer is completely unobstructed
                dismiss()
                runCatching {
                    val intent = Intent("com.android.phone.EmergencyDialer.DIAL").apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    appContext.startActivity(intent)
                }.onFailure {
                    appContext.startActivity(
                        Intent(Intent.ACTION_DIAL, Uri.parse("tel:112")).apply {
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                    )
                }
            }
        }
        root.addView(emergencyBtn)

        scroll.addView(root)
        return scroll
    }
}
