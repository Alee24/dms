package ke.co.kkdes.dms.audio

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.monitoring.BatteryMonitor
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Alert-Mode Ambient Audio Recording Engine.
 *
 * STRICT PRIVACY BOUNDARY:
 * - Never records while the device is idle or un-triggered.
 * - Operates ONLY when ProtectionMode == LOST_MODE AND an active incident ID exists.
 * - Captures short, compact 12-second AAC (.m4a) clips (~36 KB each) so evidence uploads
 *   reliably even on weak cellular networks.
 * - Immediately stops and releases MediaRecorder when Alert Mode ends.
 */
class AlertAudioRecorder(context: Context) {

    private val appContext = context.applicationContext
    private val stateStore = ProtectionStateStore(appContext)
    private val batteryMonitor = BatteryMonitor(appContext)
    private val mainHandler = Handler(Looper.getMainLooper())

    private val recordingNow = AtomicBoolean(false)
    private var recorder: MediaRecorder? = null
    private var activeTempFile: File? = null
    private var activeReason: String = "ALERT_ACTIVATED"
    private var activeStartedMs: Long = 0L
    private var onSavedCallback: (() -> Unit)? = null

    private var lastRecordingMs = 0L
    private var clipsInSession = 0

    private val finishClipRunnable = Runnable {
        finishAndSaveCurrentClip()
    }

    fun captureAmbientClip(reason: String, onSaved: (() -> Unit)? = null) {
        if (onSaved != null) onSavedCallback = onSaved
        if (!stateStore.isUserUnlocked()) return
        if (stateStore.getProtectionMode() != ProtectionMode.LOST_MODE) return
        val incidentId = stateStore.getActiveIncidentId()
        if (incidentId.isNullOrBlank()) return
        if (clipsInSession >= MAX_CLIPS_PER_SESSION) return

        val now = System.currentTimeMillis()
        val cooldown = if (reason == "ALERT_ACTIVATED") 0L else MIN_RECORD_COOLDOWN_MS
        if (cooldown > 0L && now - lastRecordingMs < cooldown) return

        val hasPerm = ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPerm) {
            stateStore.appendSecurityEvent(
                category = "RECOVERY_AUDIO",
                result = "PERMISSION_MISSING",
                details = "Ambient audio clip skipped ($reason): RECORD_AUDIO permission not granted."
            )
            return
        }

        if (!recordingNow.compareAndSet(false, true)) return
        lastRecordingMs = now
        activeReason = reason
        activeStartedMs = now

        val tempFile = File(appContext.cacheDir, "alert_audio_${UUID.randomUUID().toString().take(10)}.m4a")
        activeTempFile = tempFile

        val started = runCatching {
            val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(appContext)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            mr.setAudioSource(MediaRecorder.AudioSource.MIC)
            mr.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            mr.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            mr.setAudioSamplingRate(16_000)
            mr.setAudioEncodingBitRate(24_000)
            mr.setAudioChannels(1)
            mr.setOutputFile(tempFile.absolutePath)
            mr.prepare()
            mr.start()
            recorder = mr
            true
        }.getOrElse { err ->
            cleanupRecorder(deleteTemp = true)
            stateStore.appendSecurityEvent(
                category = "RECOVERY_AUDIO",
                result = "FAILED",
                details = "Unable to start Alert Mode audio clip ($reason): ${err.message ?: "hardware busy"}"
            )
            false
        }

        if (started) {
            mainHandler.removeCallbacks(finishClipRunnable)
            mainHandler.postDelayed(finishClipRunnable, CLIP_DURATION_MS)
        }
    }

    private fun finishAndSaveCurrentClip() {
        val mr = recorder
        val file = activeTempFile
        val reason = activeReason
        val durationSec = maxOf(1, ((System.currentTimeMillis() - activeStartedMs) / 1000L).toInt())

        recorder = null
        activeTempFile = null

        runCatching { mr?.stop() }
        runCatching { mr?.reset() }
        runCatching { mr?.release() }

        val saved = if (
            file != null &&
            file.exists() &&
            file.length() > 512L &&
            stateStore.getProtectionMode() == ProtectionMode.LOST_MODE &&
            !stateStore.getActiveIncidentId().isNullOrBlank()
        ) {
            runCatching {
                val bytes = file.readBytes()
                if (bytes.size <= MAX_CLIP_BYTES) {
                    val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
                    val battery = batteryMonitor.getBatterySnapshot()
                    val recId = "rec_${UUID.randomUUID().toString().replace("-", "").take(16)}"
                    val record = JSONObject().apply {
                        put("clientRecordingId", recId)
                        stateStore.getActiveIncidentId()?.let { put("clientIncidentId", it) }
                        put("triggerReason", reason)
                        put("mimeType", "audio/mp4")
                        put("audioBase64", b64)
                        put("durationSeconds", durationSec)
                        put("batteryPercent", battery["percentage"])
                        put("recordedAt", isoUtc(System.currentTimeMillis()))
                    }
                    stateStore.enqueuePendingRecording(record)
                    clipsInSession++
                    stateStore.appendSecurityEvent(
                        category = "RECOVERY_AUDIO_CAPTURED",
                        result = reason,
                        details = "Alert Mode ambient audio clip queued (${bytes.size / 1024} KB, ${durationSec}s)."
                    )
                    true
                } else {
                    false
                }
            }.getOrDefault(false)
        } else {
            false
        }

        runCatching { file?.delete() }
        recordingNow.set(false)

        if (saved) {
            mainHandler.post { onSavedCallback?.invoke() }
        }
    }

    fun stopAll() {
        mainHandler.removeCallbacks(finishClipRunnable)
        cleanupRecorder(deleteTemp = true)
        clipsInSession = 0
        onSavedCallback = null
    }

    private fun cleanupRecorder(deleteTemp: Boolean) {
        runCatching { recorder?.stop() }
        runCatching { recorder?.reset() }
        runCatching { recorder?.release() }
        recorder = null
        if (deleteTemp) {
            runCatching { activeTempFile?.delete() }
        }
        activeTempFile = null
        recordingNow.set(false)
    }

    private fun isoUtc(ms: Long): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date(ms))
    }

    companion object {
        private const val CLIP_DURATION_MS = 12_000L
        private const val MIN_RECORD_COOLDOWN_MS = 45_000L
        private const val MAX_CLIPS_PER_SESSION = 10
        private const val MAX_CLIP_BYTES = 1_500_000
    }
}
