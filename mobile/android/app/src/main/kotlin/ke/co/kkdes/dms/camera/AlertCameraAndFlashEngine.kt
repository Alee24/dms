package ke.co.kkdes.dms.camera

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.Base64
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.monitoring.BatteryMonitor
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Alert-Mode Camera Flashlight Strobe, Accelerometer Movement Listener, and Front-Camera Capture Engine.
 *
 * STRICT PRIVACY BOUNDARY:
 * - Never runs while the device is in idle/standby mode.
 * - Starts exclusively when LostModeForegroundService activates Alert Mode.
 * - Immediately stops torch, camera, and motion sensor when Alert Mode ends.
 */
class AlertCameraAndFlashEngine(context: Context) {

    private val appContext = context.applicationContext
    private val cameraManager = appContext.getSystemService(Context.CAMERA_SERVICE) as CameraManager
    private val sensorManager = appContext.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val stateStore = ProtectionStateStore(appContext)
    private val batteryMonitor = BatteryMonitor(appContext)

    private val mainHandler = Handler(Looper.getMainLooper())
    private var cameraThread: HandlerThread? = null
    private var cameraHandler: Handler? = null

    private var strobeActive = false
    private var torchOn = false
    private var torchCameraId: String? = null

    private val capturingNow = AtomicBoolean(false)
    private var movementMonitoringActive = false
    private var lastCaptureMs = 0L
    private var capturesInSession = 0
    private var onPhotoSavedCallback: (() -> Unit)? = null

    private val strobeRunnable = object : Runnable {
        override fun run() {
            if (!strobeActive) return
            val camId = torchCameraId ?: findTorchCameraId().also { torchCameraId = it }
            if (camId != null && !capturingNow.get()) {
                torchOn = !torchOn
                runCatching { cameraManager.setTorchMode(camId, torchOn) }
            }
            mainHandler.postDelayed(this, STROBE_INTERVAL_MS)
        }
    }

    private val motionListener = object : SensorEventListener {
        override fun onSensorChanged(event: SensorEvent) {
            if (!movementMonitoringActive) return
            val x = event.values[0]
            val y = event.values[1]
            val z = event.values[2]
            val magnitude = sqrt((x * x + y * y + z * z).toDouble())
            val linearDelta = abs(magnitude - SensorManager.GRAVITY_EARTH)
            if (linearDelta >= MOVEMENT_DELTA_THRESHOLD) {
                val now = System.currentTimeMillis()
                if (now - lastCaptureMs >= MOVEMENT_CAPTURE_COOLDOWN_MS) {
                    captureFrontPhoto("MOVEMENT_DETECTED", onPhotoSavedCallback)
                }
            }
        }

        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    }

    fun startFlashStrobe() {
        if (strobeActive) return
        torchCameraId = findTorchCameraId()
        if (torchCameraId == null) return
        strobeActive = true
        torchOn = false
        mainHandler.removeCallbacks(strobeRunnable)
        mainHandler.post(strobeRunnable)
        stateStore.appendSecurityEvent(
            category = "FLASHLIGHT_STROBE",
            result = "STARTED",
            details = "Rear camera flashlight strobe started for visual device location."
        )
    }

    fun stopFlashStrobe() {
        strobeActive = false
        mainHandler.removeCallbacks(strobeRunnable)
        val camId = torchCameraId
        if (camId != null && torchOn) {
            runCatching { cameraManager.setTorchMode(camId, false) }
        }
        torchOn = false
    }

    fun startMovementMonitoring(onPhotoSaved: (() -> Unit)? = null) {
        onPhotoSavedCallback = onPhotoSaved
        if (movementMonitoringActive) return
        val accel = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
        movementMonitoringActive = true
        sensorManager.registerListener(motionListener, accel, SensorManager.SENSOR_DELAY_NORMAL)
    }

    fun stopMovementMonitoring() {
        if (!movementMonitoringActive) return
        movementMonitoringActive = false
        runCatching { sensorManager.unregisterListener(motionListener) }
    }

    @SuppressLint("MissingPermission")
    fun captureFrontPhoto(reason: String, onSaved: (() -> Unit)? = null) {
        if (onSaved != null) onPhotoSavedCallback = onSaved
        if (!stateStore.isUserUnlocked()) return
        if (stateStore.getProtectionMode() != ProtectionMode.LOST_MODE) return
        if (stateStore.getActiveIncidentId().isNullOrBlank()) return
        if (capturesInSession >= MAX_CAPTURES_PER_SESSION) return

        val now = System.currentTimeMillis()
        val cooldown = if (reason == "ALERT_ACTIVATED") 0L else MIN_CAPTURE_COOLDOWN_MS
        if (cooldown > 0L && now - lastCaptureMs < cooldown) return

        val hasPerm = ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPerm) {
            stateStore.appendSecurityEvent(
                category = "RECOVERY_PHOTO",
                result = "PERMISSION_MISSING",
                details = "Front-camera recovery photo skipped ($reason): CAMERA permission not granted."
            )
            return
        }

        val frontCamId = findFrontCameraId() ?: return
        if (!capturingNow.compareAndSet(false, true)) return
        lastCaptureMs = now

        ensureCameraThread()
        val handler = cameraHandler ?: run {
            capturingNow.set(false)
            return
        }

        // Briefly pause rear torch if active so dual-camera HALs never conflict
        val wasTorchOn = torchOn
        if (wasTorchOn && torchCameraId != null) {
            runCatching { cameraManager.setTorchMode(torchCameraId!!, false) }
            torchOn = false
        }

        handler.post {
            var openedDevice: CameraDevice? = null
            var reader: ImageReader? = null
            val finished = AtomicBoolean(false)

            fun cleanup() {
                if (!finished.compareAndSet(false, true)) return
                runCatching { openedDevice?.close() }
                runCatching { reader?.close() }
                openedDevice = null
                reader = null
                capturingNow.set(false)
            }

            // Safety watchdog so a stuck camera never holds capturingNow forever
            handler.postDelayed({ cleanup() }, 10_000L)

            runCatching {
                reader = ImageReader.newInstance(CAPTURE_WIDTH, CAPTURE_HEIGHT, ImageFormat.JPEG, 2)
                reader!!.setOnImageAvailableListener({ ir ->
                    val img = runCatching { ir.acquireLatestImage() }.getOrNull()
                    if (img != null) {
                        try {
                            val buf = img.planes[0].buffer
                            val bytes = ByteArray(buf.remaining())
                            buf.get(bytes)
                            saveCapturedJpeg(bytes, reason)
                            capturesInSession++
                            mainHandler.post { onPhotoSavedCallback?.invoke() }
                        } finally {
                            img.close()
                            cleanup()
                        }
                    } else {
                        cleanup()
                    }
                }, handler)

                cameraManager.openCamera(
                    frontCamId,
                    object : CameraDevice.StateCallback() {
                        override fun onOpened(camera: CameraDevice) {
                            openedDevice = camera
                            val targetSurface = reader?.surface ?: run {
                                cleanup()
                                return
                            }
                            runCatching {
                                @Suppress("DEPRECATION")
                                camera.createCaptureSession(
                                    listOf(targetSurface),
                                    object : CameraCaptureSession.StateCallback() {
                                        override fun onConfigured(session: CameraCaptureSession) {
                                            runCatching {
                                                val req = camera.createCaptureRequest(
                                                    CameraDevice.TEMPLATE_STILL_CAPTURE
                                                ).apply {
                                                    addTarget(targetSurface)
                                                    set(
                                                        CaptureRequest.CONTROL_AE_MODE,
                                                        CaptureRequest.CONTROL_AE_MODE_ON
                                                    )
                                                    set(
                                                        CaptureRequest.CONTROL_AF_MODE,
                                                        CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE
                                                    )
                                                    set(CaptureRequest.JPEG_QUALITY, 72.toByte())
                                                }.build()
                                                // Small delay lets auto-exposure settle on dark/bright scenes
                                                handler.postDelayed({
                                                    runCatching { session.capture(req, null, handler) }
                                                        .onFailure { cleanup() }
                                                }, 350L)
                                            }.onFailure { cleanup() }
                                        }

                                        override fun onConfigureFailed(session: CameraCaptureSession) {
                                            cleanup()
                                        }
                                    },
                                    handler
                                )
                            }.onFailure { cleanup() }
                        }

                        override fun onDisconnected(camera: CameraDevice) = cleanup()
                        override fun onError(camera: CameraDevice, error: Int) = cleanup()
                    },
                    handler
                )
            }.onFailure { cleanup() }
        }
    }

    private fun saveCapturedJpeg(rawJpeg: ByteArray, reason: String) {
        val compactBytes = recompressIfLarge(rawJpeg)
        val b64 = Base64.encodeToString(compactBytes, Base64.NO_WRAP)
        val battery = batteryMonitor.getBatterySnapshot()
        val photoId = "ph_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val record = JSONObject().apply {
            put("clientPhotoId", photoId)
            stateStore.getActiveIncidentId()?.let { put("clientIncidentId", it) }
            put("triggerReason", reason)
            put("mimeType", "image/jpeg")
            put("imageBase64", b64)
            put("batteryPercent", battery["percentage"])
            put("recordedAt", isoUtc(System.currentTimeMillis()))
        }
        stateStore.enqueuePendingPhoto(record)
        stateStore.appendSecurityEvent(
            category = "RECOVERY_PHOTO_CAPTURED",
            result = reason,
            details = "Front-camera recovery photo queued for upload (${compactBytes.size / 1024} KB)."
        )
    }

    private fun recompressIfLarge(raw: ByteArray): ByteArray {
        if (raw.size <= 95_000) return raw
        return runCatching {
            val bmp = BitmapFactory.decodeByteArray(raw, 0, raw.size) ?: return raw
            val maxDim = 640
            val scaled = if (bmp.width > maxDim || bmp.height > maxDim) {
                val ratio = minOf(maxDim.toFloat() / bmp.width, maxDim.toFloat() / bmp.height)
                Bitmap.createScaledBitmap(
                    bmp,
                    maxOf(1, (bmp.width * ratio).toInt()),
                    maxOf(1, (bmp.height * ratio).toInt()),
                    true
                )
            } else {
                bmp
            }
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 70, out)
            if (scaled !== bmp) scaled.recycle()
            bmp.recycle()
            out.toByteArray()
        }.getOrDefault(raw)
    }

    fun stopAll() {
        stopFlashStrobe()
        stopMovementMonitoring()
        capturesInSession = 0
        onPhotoSavedCallback = null
        runCatching { cameraThread?.quitSafely() }
        cameraThread = null
        cameraHandler = null
    }

    private fun ensureCameraThread() {
        if (cameraThread != null && cameraThread!!.isAlive) return
        cameraThread = HandlerThread("dms_alert_camera_thread").apply { start() }
        cameraHandler = Handler(cameraThread!!.looper)
    }

    private fun findTorchCameraId(): String? {
        return runCatching {
            val ids = cameraManager.cameraIdList
            // Prefer rear camera with flash
            ids.firstOrNull { id ->
                val c = cameraManager.getCameraCharacteristics(id)
                val hasFlash = c.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
                val facing = c.get(CameraCharacteristics.LENS_FACING)
                hasFlash && facing == CameraCharacteristics.LENS_FACING_BACK
            } ?: ids.firstOrNull { id ->
                cameraManager.getCameraCharacteristics(id)
                    .get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            }
        }.getOrNull()
    }

    private fun findFrontCameraId(): String? {
        return runCatching {
            cameraManager.cameraIdList.firstOrNull { id ->
                cameraManager.getCameraCharacteristics(id)
                    .get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
            }
        }.getOrNull()
    }

    private fun isoUtc(ms: Long): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date(ms))
    }

    companion object {
        private const val STROBE_INTERVAL_MS = 350L
        private const val MOVEMENT_DELTA_THRESHOLD = 2.2
        private const val MOVEMENT_CAPTURE_COOLDOWN_MS = 25_000L
        private const val MIN_CAPTURE_COOLDOWN_MS = 8_000L
        private const val MAX_CAPTURES_PER_SESSION = 20
        private const val CAPTURE_WIDTH = 640
        private const val CAPTURE_HEIGHT = 480
    }
}
