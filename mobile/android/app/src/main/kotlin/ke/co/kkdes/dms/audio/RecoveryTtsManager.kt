package ke.co.kkdes.dms.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Bundle
import android.speech.tts.TextToSpeech
import ke.co.kkdes.dms.R
import ke.co.kkdes.dms.state.AlarmConfig
import java.util.Locale

/**
 * Offline recovery announcement engine.
 * - Uses Android offline TextToSpeech for English, Kiswahili, and installed offline voices.
 * - Speaks configured recovery phone number clearly digit-by-digit when authorized.
 * - Automatically falls back to bundled offline audio resources if TTS is unavailable.
 */
class RecoveryTtsManager(context: Context) {

    private val appContext = context.applicationContext
    private var tts: TextToSpeech? = null
    @Volatile
    private var initialized = false
    private var fallbackPlayer: MediaPlayer? = null

    fun speakAnnouncement(
        config: AlarmConfig,
        overrideText: String? = null,
        onComplete: (() -> Unit)? = null
    ) {
        val text = overrideText ?: buildAnnouncementScript(config)
        val locale = when (config.ttsLanguage.lowercase()) {
            "sw", "sw-ke", "sw_ke" -> Locale("sw", "KE")
            else -> Locale.ENGLISH
        }

        if (tts != null && initialized) {
            speakOrFallback(text, locale, config.ttsLanguage, onComplete)
            return
        }

        tts = TextToSpeech(appContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                initialized = true
                speakOrFallback(text, locale, config.ttsLanguage, onComplete)
            } else {
                playBundledFallback(config.ttsLanguage, onComplete)
            }
        }
    }

    fun buildAnnouncementScript(config: AlarmConfig): String {
        val base = when {
            config.customMessage.isNotBlank() -> config.customMessage.trim()
            config.ttsLanguage.lowercase().startsWith("sw") -> AlarmConfig.DEFAULT_RECOVERY_MESSAGE_SW
            else -> AlarmConfig.DEFAULT_RECOVERY_MESSAGE_EN
        }

        if (!config.announceRecoveryPhone || config.primaryRecoveryPhone.isBlank()) {
            return base
        }

        val digitSpoken = formatPhoneDigitByDigit(config.primaryRecoveryPhone)
        val phonePrompt = if (config.ttsLanguage.lowercase().startsWith("sw")) {
            "Tafadhali wasiliana na mwenyewe kupitia nambari ya simu: $digitSpoken."
        } else {
            "Please contact the rightful owner using the following recovery telephone number. $digitSpoken."
        }
        return "$base $phonePrompt"
    }

    fun formatPhoneDigitByDigit(rawPhone: String): String {
        return rawPhone.trim().mapNotNull { ch ->
            when {
                ch == '+' -> "plus"
                ch.isDigit() -> ch.toString()
                else -> null
            }
        }.joinToString(", ")
    }

    private fun speakOrFallback(
        text: String,
        locale: Locale,
        langCode: String,
        onComplete: (() -> Unit)?
    ) {
        val engine = tts
        if (engine == null) {
            playBundledFallback(langCode, onComplete)
            return
        }

        val langAvail = engine.isLanguageAvailable(locale)
        if (langAvail == TextToSpeech.LANG_MISSING_DATA || langAvail == TextToSpeech.LANG_NOT_SUPPORTED) {
            playBundledFallback(langCode, onComplete)
            return
        }

        engine.language = locale
        engine.setSpeechRate(0.92f)
        engine.setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build()
        )
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 0.9f)
        }
        val queued = engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, "dms_recovery_tts")
        if (queued != TextToSpeech.SUCCESS) {
            playBundledFallback(langCode, onComplete)
        } else {
            onComplete?.invoke()
        }
    }

    private fun playBundledFallback(langCode: String, onComplete: (() -> Unit)?) {
        stopFallbackPlayer()
        val resId = if (langCode.lowercase().startsWith("sw")) {
            R.raw.announcement_sw
        } else {
            R.raw.announcement_en
        }
        runCatching {
            val afd = appContext.resources.openRawResourceFd(resId)
            val mp = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                afd.close()
                setOnCompletionListener {
                    it.release()
                    fallbackPlayer = null
                    onComplete?.invoke()
                }
                prepare()
                start()
            }
            fallbackPlayer = mp
        }.onFailure {
            onComplete?.invoke()
        }
    }

    fun stop() {
        runCatching { tts?.stop() }
        stopFallbackPlayer()
    }

    fun release() {
        stop()
        runCatching { tts?.shutdown() }
        tts = null
        initialized = false
    }

    private fun stopFallbackPlayer() {
        runCatching {
            fallbackPlayer?.stop()
            fallbackPlayer?.release()
        }
        fallbackPlayer = null
    }
}
