package ke.co.kkdes.dms.gps

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import androidx.core.content.ContextCompat
import ke.co.kkdes.dms.monitoring.BatteryMonitor
import ke.co.kkdes.dms.monitoring.ConnectivityMonitor
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Authorized Recovery-Only GNSS/GPS Acquisition Engine.
 * - Operates ONLY during active Lost Mode or explicit owner-triggered GPS diagnostics test.
 * - Supports offline GNSS acquisition (GPS_PROVIDER) and network-assisted fallback when available.
 * - Adapts interval dynamically based on battery level.
 */
class GpsRecoveryEngine(context: Context) {

    private val appContext = context.applicationContext
    private val locationManager = appContext.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val stateStore = ProtectionStateStore(appContext)
    private val batteryMonitor = BatteryMonitor(appContext)
    private val connectivityMonitor = ConnectivityMonitor(appContext)

    private var activeListener: LocationListener? = null
    private var onFixCaptured: ((JSONObject) -> Unit)? = null

    fun hasLocationPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun isGpsProviderEnabled(): Boolean {
        return runCatching { locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) }
            .getOrDefault(false)
    }

    @SuppressLint("MissingPermission")
    fun startTracking(onNewLocation: ((JSONObject) -> Unit)? = null): Boolean {
        if (!hasLocationPermission()) {
            stateStore.appendSecurityEvent(
                category = "GPS_ACQUISITION",
                result = "FAILED",
                details = "ACCESS_FINE_LOCATION permission not granted."
            )
            return false
        }

        stopTracking()
        onFixCaptured = onNewLocation

        val preferredSec = stateStore.getReportingIntervalSec()
        val adaptiveSec = batteryMonitor.computeAdaptiveIntervalSeconds(preferredSec)
        val minTimeMs = adaptiveSec * 1000L

        val listener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                persistLocationFix(location)
            }

            @Deprecated("Deprecated in Java")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
            override fun onProviderEnabled(provider: String) {}
            override fun onProviderDisabled(provider: String) {}
        }
        activeListener = listener

        var registeredAny = false
        if (runCatching { locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) }.getOrDefault(false)) {
            locationManager.requestLocationUpdates(
                LocationManager.GPS_PROVIDER,
                minTimeMs,
                5f,
                listener,
                Looper.getMainLooper()
            )
            registeredAny = true
        }
        if (runCatching { locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) }.getOrDefault(false)) {
            locationManager.requestLocationUpdates(
                LocationManager.NETWORK_PROVIDER,
                minTimeMs,
                15f,
                listener,
                Looper.getMainLooper()
            )
            registeredAny = true
        }

        // Preserve best recent last known fix immediately if available (marked with its real timestamp!)
        captureBestLastKnown()?.let { persistLocationFix(it) }

        stateStore.appendSecurityEvent(
            category = "GPS_ACQUISITION",
            result = if (registeredAny) "STARTED" else "DEGRADED",
            details = "GPS tracking requested (target interval ${adaptiveSec}s, providersActive=$registeredAny)."
        )
        return registeredAny
    }

    @SuppressLint("MissingPermission")
    fun acquireSingleFixForTest(): Map<String, Any?> {
        if (!hasLocationPermission()) {
            return mapOf("success" to false, "error" to "Location permission not granted.")
        }
        val loc = captureBestLastKnown()
            ?: return mapOf(
                "success" to false,
                "error" to "No GPS fix available yet. Ensure Location Services are enabled and try outdoors."
            )
        // Only enqueue for cloud upload if the device is actively triggered in Alert Mode
        if (stateStore.getProtectionMode() == ProtectionMode.LOST_MODE && !stateStore.getActiveIncidentId().isNullOrBlank()) {
            persistLocationFix(loc)
        }
        return mapOf(
            "success" to true,
            "latitude" to loc.latitude,
            "longitude" to loc.longitude,
            "accuracyMeters" to loc.accuracy.toDouble(),
            "provider" to (loc.provider ?: "gnss"),
            "recordedAtMs" to loc.time
        )
    }

    fun stopTracking() {
        activeListener?.let {
            runCatching { locationManager.removeUpdates(it) }
        }
        activeListener = null
        onFixCaptured = null
    }

    @SuppressLint("MissingPermission")
    private fun captureBestLastKnown(): Location? {
        val gps = runCatching { locationManager.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull()
        val net = runCatching { locationManager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull()
        return when {
            gps != null && net != null -> if (gps.time >= net.time) gps else net
            gps != null -> gps
            else -> net
        }
    }

    private fun persistLocationFix(location: Location) {
        // Strict privacy rule: never store or sync GPS coordinates from untriggered/idle devices
        val incidentId = stateStore.getActiveIncidentId()
        if (stateStore.getProtectionMode() != ProtectionMode.LOST_MODE || incidentId.isNullOrBlank()) {
            return
        }
        val battery = batteryMonitor.getBatterySnapshot()
        val conn = connectivityMonitor.getConnectivitySnapshot()
        val isoFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val record = JSONObject().apply {
            put("clientRecordId", "loc_${UUID.randomUUID().toString().replace("-", "").take(20)}")
            put("clientIncidentId", incidentId)
            put("latitude", location.latitude)
            put("longitude", location.longitude)
            put("accuracyMeters", location.accuracy.toDouble())
            if (location.hasAltitude()) put("altitudeMeters", location.altitude)
            if (location.hasSpeed()) put("speedMps", location.speed.toDouble())
            put("provider", location.provider ?: "gnss")
            put("batteryPercent", battery["percentage"] as? Int ?: JSONObject.NULL)
            put("connectivityStatus", conn["statusLabel"] as? String ?: "OFFLINE")
            put("recordedAt", isoFormat.format(Date(location.time)))
        }
        stateStore.enqueueOfflineLocation(record)
        stateStore.appendSecurityEvent(
            category = "LOCATION_ACQUIRED",
            result = "SUCCESS",
            details = "Fix captured (±${location.accuracy.toInt()}m, provider=${location.provider})."
        )
        onFixCaptured?.invoke(record)
    }
}
