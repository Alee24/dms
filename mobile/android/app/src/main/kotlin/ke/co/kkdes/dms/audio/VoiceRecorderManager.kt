package ke.co.kkdes.dms.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import java.io.File

/**
 * Local-only Voice Recording Studio manager.
 * - Microphone is activated ONLY when the owner explicitly starts a recording in the Voice Studio.
 * - NEVER activates automatically during Lost Mode.
 * - Recordings remain strictly local on device and are NEVER uploaded to any server.
 */
class VoiceRecorderManager(context: Context) {

    private val appContext = context.applicationContext
    private val recordingsDir: File by lazy {
        File(appContext.filesDir, "voice_recordings").apply { mkdirs() }
    }

    private var recorder: MediaRecorder? = null
    private var currentFile: File? = null
    private var previewPlayer: MediaPlayer? = null
    private var recordingStartMs: Long = 0L

    fun startRecording(name: String): Map<String, Any> {
        stopRecording()
        stopPreview()
        val safeName = name.replace(Regex("[^a-zA-Z0-9 _-]"), "").trim()
            .ifBlank { "Recovery_Message_${System.currentTimeMillis()}" }
        val file = File(recordingsDir, "$safeName.m4a")

        val mr = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(appContext)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }

        mr.apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setAudioSamplingRate(22050)
            setAudioEncodingBitRate(64000)
            setOutputFile(file.absolutePath)
            prepare()
            start()
        }
        recorder = mr
        currentFile = file
        recordingStartMs = System.currentTimeMillis()
        return mapOf("status" to "RECORDING", "path" to file.absolutePath, "name" to safeName)
    }

    fun pauseRecording(): Boolean {
        return runCatching {
            recorder?.pause()
            true
        }.getOrDefault(false)
    }

    fun resumeRecording(): Boolean {
        return runCatching {
            recorder?.resume()
            true
        }.getOrDefault(false)
    }

    fun stopRecording(): Map<String, Any?> {
        val file = currentFile
        val durationMs = if (recordingStartMs > 0L) System.currentTimeMillis() - recordingStartMs else 0L
        runCatching {
            recorder?.stop()
            recorder?.release()
        }
        recorder = null
        currentFile = null
        recordingStartMs = 0L
        return mapOf(
            "status" to "STOPPED",
            "path" to file?.absolutePath,
            "name" to file?.nameWithoutExtension,
            "durationMs" to durationMs
        )
    }

    fun listRecordings(): List<Map<String, Any>> {
        val files = recordingsDir.listFiles { f -> f.isFile && f.extension in setOf("m4a", "wav", "mp3") }
            ?: return emptyList()
        return files.sortedByDescending { it.lastModified() }.map { f ->
            mapOf(
                "name" to f.nameWithoutExtension,
                "path" to f.absolutePath,
                "sizeBytes" to f.length(),
                "modifiedAtMs" to f.lastModified()
            )
        }
    }

    fun renameRecording(oldPath: String, newName: String): Map<String, Any?> {
        val src = File(oldPath)
        if (!src.exists() || src.parentFile?.canonicalPath != recordingsDir.canonicalPath) {
            return mapOf("success" to false, "error" to "Recording not found.")
        }
        val safeName = newName.replace(Regex("[^a-zA-Z0-9 _-]"), "").trim()
        if (safeName.isBlank()) return mapOf("success" to false, "error" to "Invalid name.")
        val dest = File(recordingsDir, "$safeName.${src.extension}")
        val ok = src.renameTo(dest)
        return mapOf("success" to ok, "path" to if (ok) dest.absolutePath else oldPath, "name" to safeName)
    }

    fun deleteRecording(path: String): Boolean {
        val target = File(path)
        if (!target.exists() || target.parentFile?.canonicalPath != recordingsDir.canonicalPath) {
            return false
        }
        return target.delete()
    }

    fun previewRecording(path: String): Boolean {
        stopPreview()
        val target = File(path)
        if (!target.exists()) return false
        return runCatching {
            val mp = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                setDataSource(target.absolutePath)
                setOnCompletionListener {
                    it.release()
                    previewPlayer = null
                }
                prepare()
                start()
            }
            previewPlayer = mp
            true
        }.getOrDefault(false)
    }

    fun stopPreview() {
        runCatching {
            previewPlayer?.stop()
            previewPlayer?.release()
        }
        previewPlayer = null
    }
}
