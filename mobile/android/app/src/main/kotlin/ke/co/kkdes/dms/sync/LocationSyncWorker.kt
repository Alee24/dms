package ke.co.kkdes.dms.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import ke.co.kkdes.dms.crypto.CryptographicAuthManager
import ke.co.kkdes.dms.monitoring.BatteryMonitor
import ke.co.kkdes.dms.monitoring.ConnectivityMonitor
import ke.co.kkdes.dms.state.ProtectionStateStore
import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * One-way HTTPS Recovery Location & Status Synchronization Worker.
 * - Executes ONLY when internet connectivity is available and the device is explicitly enrolled.
 * - Uploads pending encrypted local location fixes in idempotent batches.
 * - NEVER processes remote device-control commands from the server.
 */
class LocationSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val auth = CryptographicAuthManager(applicationContext)
        val enrollment = auth.getSyncEnrollment() ?: return Result.success()
        val (serverBaseUrl, keyId, deviceSecret) = enrollment
        val appDeviceId = auth.getOrCreateAppDeviceId()

        val stateStore = ProtectionStateStore(applicationContext)
        val pending = stateStore.getPendingLocations()
        val pendingPhotos = stateStore.getPendingPhotos()
        val pendingRecordings = stateStore.getPendingRecordings()
        val activeIncidentId = stateStore.getActiveIncidentId()

        // STRICT PRIVACY GUARD: Only sync data from phones that have been triggered (or have queued
        // evidence from a triggered incident). Never upload telemetry from idle/untriggered phones.
        if (
            activeIncidentId.isNullOrBlank() &&
            pending.isEmpty() &&
            pendingPhotos.isEmpty() &&
            pendingRecordings.isEmpty()
        ) {
            return Result.success()
        }

        // 1. Upload active incident status if triggered
        if (!activeIncidentId.isNullOrBlank()) {
            val iso = isoUtc(stateStore.getActiveIncidentStartedMs().takeIf { it > 0 } ?: System.currentTimeMillis())
            val incidentBody = JSONObject().apply {
                put("clientIncidentId", activeIncidentId)
                put("status", "ACTIVE")
                put("triggerSource", "AUTHENTICATED_SMS")
                put("activatedAt", iso)
            }
            postJson("$serverBaseUrl/api/v1/sync/incidents", appDeviceId, keyId, deviceSecret, incidentBody)

            // 2. Upload battery/connectivity status snapshot ONLY while actively triggered
            val battery = BatteryMonitor(applicationContext).getBatterySnapshot()
            val conn = ConnectivityMonitor(applicationContext).getConnectivitySnapshot()
            val statusBody = JSONObject().apply {
                put("clientStatusId", "st_${UUID.randomUUID().toString().replace("-", "").take(16)}")
                put("protectionState", stateStore.getProtectionMode().name)
                put("batteryPercent", battery["percentage"])
                put("isCharging", battery["isCharging"])
                put("powerSaveMode", battery["powerSaveMode"])
                put("connectivityStatus", conn["statusLabel"])
                put("appVersion", "1.0.3")
                put("recordedAt", isoUtc(System.currentTimeMillis()))
            }
            postJson("$serverBaseUrl/api/v1/sync/status", appDeviceId, keyId, deviceSecret, statusBody)
        }

        // 3. Batch upload pending locations (up to 50 per batch)
        var needsRetry = false
        if (pending.isNotEmpty()) {
            val batch = pending.take(50)
            val batchPayload = JSONObject().apply {
                put("batchId", "batch_${UUID.randomUUID().toString().replace("-", "").take(20)}")
                put("records", JSONArray(batch))
            }

            val response = postJson(
                "$serverBaseUrl/api/v1/sync/locations",
                appDeviceId,
                keyId,
                deviceSecret,
                batchPayload
            )
            if (response == null) {
                needsRetry = true
            } else {
                val acknowledged = mutableSetOf<String>()
                response.optJSONArray("acceptedRecordIds")?.let { arr ->
                    for (i in 0 until arr.length()) acknowledged.add(arr.getString(i))
                }
                response.optJSONArray("duplicateRecordIds")?.let { arr ->
                    for (i in 0 until arr.length()) acknowledged.add(arr.getString(i))
                }
                response.optJSONArray("rejectedRecordIds")?.let { arr ->
                    for (i in 0 until arr.length()) acknowledged.add(arr.getString(i))
                }

                if (acknowledged.isNotEmpty()) {
                    stateStore.removeSyncedLocations(acknowledged)
                    stateStore.appendSecurityEvent(
                        category = "LOCATION_SYNC",
                        result = "SUCCESS",
                        details = "Synchronized ${acknowledged.size} recovery location record(s)."
                    )
                }
            }
        }

        // 4. Batch upload pending Alert-Mode front-camera recovery photos (up to 3 per batch)
        if (pendingPhotos.isNotEmpty()) {
            val photoBatch = pendingPhotos.take(3)
            val photoPayload = JSONObject().apply {
                put("batchId", "phbatch_${UUID.randomUUID().toString().replace("-", "").take(18)}")
                put("photos", JSONArray(photoBatch))
            }
            val photoRes = postJson(
                "$serverBaseUrl/api/v1/sync/photos",
                appDeviceId,
                keyId,
                deviceSecret,
                photoPayload
            )
            if (photoRes == null) {
                needsRetry = true
            } else {
                val ackPhotos = mutableSetOf<String>()
                photoRes.optJSONArray("acceptedPhotoIds")?.let { arr ->
                    for (i in 0 until arr.length()) ackPhotos.add(arr.getString(i))
                }
                photoRes.optJSONArray("duplicatePhotoIds")?.let { arr ->
                    for (i in 0 until arr.length()) ackPhotos.add(arr.getString(i))
                }
                photoRes.optJSONArray("rejectedPhotoIds")?.let { arr ->
                    for (i in 0 until arr.length()) ackPhotos.add(arr.getString(i))
                }
                if (ackPhotos.isNotEmpty()) {
                    stateStore.removeSyncedPhotos(ackPhotos)
                    stateStore.appendSecurityEvent(
                        category = "PHOTO_SYNC",
                        result = "SUCCESS",
                        details = "Uploaded ${ackPhotos.size} Alert Mode recovery photo(s) to Recovery Portal."
                    )
                }
            }
        }

        // 5. Batch upload pending Alert-Mode ambient audio recordings (up to 2 per batch)
        if (pendingRecordings.isNotEmpty()) {
            val recBatch = pendingRecordings.take(2)
            val recPayload = JSONObject().apply {
                put("batchId", "recbatch_${UUID.randomUUID().toString().replace("-", "").take(16)}")
                put("recordings", JSONArray(recBatch))
            }
            val recRes = postJson(
                "$serverBaseUrl/api/v1/sync/recordings",
                appDeviceId,
                keyId,
                deviceSecret,
                recPayload
            )
            if (recRes == null) {
                needsRetry = true
            } else {
                val ackRecs = mutableSetOf<String>()
                recRes.optJSONArray("acceptedRecordingIds")?.let { arr ->
                    for (i in 0 until arr.length()) ackRecs.add(arr.getString(i))
                }
                recRes.optJSONArray("duplicateRecordingIds")?.let { arr ->
                    for (i in 0 until arr.length()) ackRecs.add(arr.getString(i))
                }
                recRes.optJSONArray("rejectedRecordingIds")?.let { arr ->
                    for (i in 0 until arr.length()) ackRecs.add(arr.getString(i))
                }
                if (ackRecs.isNotEmpty()) {
                    stateStore.removeSyncedRecordings(ackRecs)
                    stateStore.appendSecurityEvent(
                        category = "AUDIO_SYNC",
                        result = "SUCCESS",
                        details = "Uploaded ${ackRecs.size} Alert Mode ambient audio clip(s) to Recovery Portal."
                    )
                }
            }
        }

        val stillPending = stateStore.getPendingLocations().isNotEmpty() ||
            stateStore.getPendingPhotos().isNotEmpty() ||
            stateStore.getPendingRecordings().isNotEmpty()
        return if (needsRetry || stillPending) Result.retry() else Result.success()
    }

    private fun postJson(
        endpoint: String,
        appDeviceId: String,
        keyId: String,
        secret: String,
        body: JSONObject
    ): JSONObject? {
        if (!endpoint.startsWith("https://")) {
            return null // Enforce TLS-only transport
        }
        return runCatching {
            val url = URL(endpoint)
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 15_000
                readTimeout = 20_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Authorization", "Bearer $secret")
                setRequestProperty("X-DMS-Device-Id", appDeviceId)
                setRequestProperty("X-DMS-Key-Id", keyId)
            }
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(body.toString())
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() } ?: ""
            conn.disconnect()
            if (code in 200..299) JSONObject(text) else null
        }.getOrNull()
    }

    private fun isoUtc(ms: Long): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date(ms))
    }

    companion object {
        private const val WORK_NAME = "dms_recovery_location_sync"

        fun enqueueSync(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = OneTimeWorkRequestBuilder<LocationSyncWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context.applicationContext)
                .enqueueUniqueWork(WORK_NAME, ExistingWorkPolicy.KEEP, req)
        }
    }
}
