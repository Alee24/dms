package ke.co.kkdes.dms.alarm

import android.content.Context
import android.database.ContentObserver
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.audiofx.LoudnessEnhancer
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import ke.co.kkdes.dms.R
import ke.co.kkdes.dms.audio.RecoveryTtsManager
import ke.co.kkdes.dms.state.AlarmConfig
import java.io.File

/**
 * Offline Native Android Max-Volume Recovery Alarm & Continuous Vibration Engine.
 * - Forces device STREAM_ALARM (and STREAM_MUSIC) to 100% hardware maximum volume.
 * - Applies LoudnessEnhancer gain boost for maximum acoustic clarity.
 * - Drives continuous ALARM-usage vibration pattern until authorized deactivation.
 * - Registers ContentObserver + fast 400ms volume guard so pressing Volume Down
 *   cannot mute or reduce the alarm while Lost Mode is active.
 */
class RecoveryAlarmEngine(context: Context) {

    private val appContext = context.applicationContext
    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val ttsManager = RecoveryTtsManager(appContext)
    private val handler = Handler(Looper.getMainLooper())

    private var player: MediaPlayer? = null
    private var loudnessEnhancer: LoudnessEnhancer? = null
    private var volumeObserver: ContentObserver? = null
    @Volatile
    private var isCycleActive = false
    private var activeConfig: AlarmConfig = AlarmConfig()

    private val vibrator: Vibrator? by lazy {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vm?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            appContext.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
    }

    private val volumeGuardRunnable = object : Runnable {
        override fun run() {
            if (!isCycleActive) return
            enforceMaximumVolume()
            if (player == null || runCatching { player?.isPlaying != true }.getOrDefault(true)) {
                startContinuousAlarmSource(activeConfig)
            }
            handler.postDelayed(this, 400L)
        }
    }

    private val announcementRunnable = object : Runnable {
        override fun run() {
            if (!isCycleActive) return
            enforceMaximumVolume()
            ttsManager.speakAnnouncement(activeConfig)
            val intervalMs = (activeConfig.alarmDurationSec.coerceIn(15, 90)) * 1000L
            handler.postDelayed(this, intervalMs)
        }
    }

    fun previewAlarm(config: AlarmConfig) {
        stop()
        applyPreviewVolume(config.safeVolumePercent)
        when (config.profileId) {
            "tts_announcement" -> ttsManager.speakAnnouncement(config)
            "custom_voice" -> {
                if (config.activeVoiceRecordingPath.isNotBlank() && File(config.activeVoiceRecordingPath).exists()) {
                    playFile(config.activeVoiceRecordingPath, loop = false, boost = false)
                } else {
                    ttsManager.speakAnnouncement(config)
                }
            }
            "imported_audio" -> {
                if (config.importedAudioPath.isNotBlank() && File(config.importedAudioPath).exists()) {
                    playFile(config.importedAudioPath, loop = false, boost = false)
                } else {
                    playRawResource(R.raw.alarm_standard_siren, loop = false, boost = false)
                }
            }
            "combined_siren_voice" -> {
                playRawResource(R.raw.alarm_standard_siren, loop = false, boost = false) {
                    ttsManager.speakAnnouncement(config)
                }
            }
            else -> playRawResource(resolveRawRes(config.profileId), loop = false, boost = false)
        }
    }

    /**
     * Starts continuous MAX-VOLUME Lost Mode alarm + continuous vibration + volume lock guard.
     * Runs uninterrupted until authenticated deactivation SMS/notification or authorized PIN/biometric unlock.
     */
    fun startLostModeCycle(config: AlarmConfig) {
        stop()
        activeConfig = config
        isCycleActive = true

        enforceMaximumVolume()
        registerVolumeObserver()
        startContinuousVibration()
        startContinuousAlarmSource(config)

        // Rapid 400ms volume & playback self-healing loop
        handler.postDelayed(volumeGuardRunnable, 400L)

        // Periodic spoken recovery announcement + owner phone number
        val firstAnnouncementDelayMs = if (config.profileId == "tts_announcement") 500L else 6000L
        handler.postDelayed(announcementRunnable, firstAnnouncementDelayMs)
    }

    private fun startContinuousAlarmSource(config: AlarmConfig) {
        when (config.profileId) {
            "custom_voice" -> {
                if (config.activeVoiceRecordingPath.isNotBlank() && File(config.activeVoiceRecordingPath).exists()) {
                    playFile(config.activeVoiceRecordingPath, loop = true, boost = true)
                } else {
                    playRawResource(R.raw.alarm_standard_siren, loop = true, boost = true)
                }
            }
            "imported_audio" -> {
                if (config.importedAudioPath.isNotBlank() && File(config.importedAudioPath).exists()) {
                    playFile(config.importedAudioPath, loop = true, boost = true)
                } else {
                    playRawResource(R.raw.alarm_standard_siren, loop = true, boost = true)
                }
            }
            else -> {
                playRawResource(resolveRawRes(config.profileId), loop = true, boost = true)
            }
        }
    }

    fun stop() {
        isCycleActive = false
        handler.removeCallbacksAndMessages(null)
        unregisterVolumeObserver()
        stopVibration()
        stopPlayerOnly()
        ttsManager.stop()
    }

    fun isPlaying(): Boolean = isCycleActive || (player?.isPlaying == true)

    fun enforceMaximumVolume() {
        runCatching {
            val maxAlarm = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            if (audioManager.getStreamVolume(AudioManager.STREAM_ALARM) < maxAlarm) {
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, maxAlarm, 0)
            }
        }
        runCatching {
            val maxMusic = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
            if (audioManager.getStreamVolume(AudioManager.STREAM_MUSIC) < maxMusic) {
                audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, maxMusic, 0)
            }
        }
        runCatching {
            player?.setVolume(1.0f, 1.0f)
        }
    }

    private fun registerVolumeObserver() {
        unregisterVolumeObserver()
        val obs = object : ContentObserver(handler) {
            override fun onChange(selfChange: Boolean) {
                if (isCycleActive) {
                    enforceMaximumVolume()
                }
            }
        }
        volumeObserver = obs
        runCatching {
            appContext.contentResolver.registerContentObserver(
                Settings.System.CONTENT_URI,
                true,
                obs
            )
        }
    }

    private fun unregisterVolumeObserver() {
        volumeObserver?.let {
            runCatching { appContext.contentResolver.unregisterContentObserver(it) }
        }
        volumeObserver = null
    }

    private fun startContinuousVibration() {
        val vib = vibrator ?: return
        if (!vib.hasVibrator()) return
        runCatching {
            val timings = longArrayOf(0, 800, 220, 800, 220)
            val amplitudes = intArrayOf(0, 255, 0, 255, 0)
            val effect = VibrationEffect.createWaveform(timings, amplitudes, 0)
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                @Suppress("DEPRECATION")
                vib.vibrate(effect, attrs)
            } else {
                @Suppress("DEPRECATION")
                vib.vibrate(effect, attrs)
            }
        }
    }

    private fun stopVibration() {
        runCatching { vibrator?.cancel() }
    }

    private fun stopPlayerOnly() {
        runCatching {
            loudnessEnhancer?.enabled = false
            loudnessEnhancer?.release()
        }
        loudnessEnhancer = null
        runCatching {
            player?.stop()
            player?.release()
        }
        player = null
    }

    private fun attachLoudnessBoost(mp: MediaPlayer) {
        runCatching {
            loudnessEnhancer?.release()
            loudnessEnhancer = LoudnessEnhancer(mp.audioSessionId).apply {
                setTargetGain(650) // +6.5 dB clean loudness boost
                enabled = true
            }
        }
    }

    private fun applyPreviewVolume(percent: Int) {
        runCatching {
            val clamped = percent.coerceIn(20, 100)
            val maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            val targetVol = ((maxVol * clamped) / 100.0).toInt().coerceAtLeast(1)
            audioManager.setStreamVolume(AudioManager.STREAM_ALARM, targetVol, 0)
        }
    }

    private fun resolveRawRes(profileId: String): Int {
        return when (profileId) {
            "alarm_electronic_alert" -> R.raw.alarm_electronic_alert
            "alarm_pulsating" -> R.raw.alarm_pulsating
            "alarm_repeating_warning" -> R.raw.alarm_repeating_warning
            "alarm_alternating" -> R.raw.alarm_alternating
            else -> R.raw.alarm_standard_siren
        }
    }

    private fun playRawResource(resId: Int, loop: Boolean, boost: Boolean, onDone: (() -> Unit)? = null) {
        stopPlayerOnly()
        runCatching {
            val afd = appContext.resources.openRawResourceFd(resId)
            val mp = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                )
                setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                afd.close()
                isLooping = loop
                setVolume(1.0f, 1.0f)
                setOnCompletionListener {
                    if (!loop) {
                        it.release()
                        player = null
                        onDone?.invoke()
                    }
                }
                prepare()
                if (boost) attachLoudnessBoost(this)
                start()
            }
            player = mp
        }
    }

    private fun playFile(path: String, loop: Boolean, boost: Boolean) {
        stopPlayerOnly()
        runCatching {
            val mp = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                setDataSource(path)
                isLooping = loop
                setVolume(1.0f, 1.0f)
                setOnCompletionListener {
                    if (!loop) {
                        it.release()
                        player = null
                    }
                }
                prepare()
                if (boost) attachLoudnessBoost(this)
                start()
            }
            player = mp
        }
    }
}
