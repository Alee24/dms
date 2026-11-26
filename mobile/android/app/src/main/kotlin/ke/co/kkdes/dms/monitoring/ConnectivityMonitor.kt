package ke.co.kkdes.dms.monitoring

import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.provider.Settings
import android.telephony.TelephonyManager

/**
 * Connectivity Monitor.
 * Explicitly distinguishes internet connectivity (used ONLY for authorized location sync)
 * from cellular SMS availability (required for offline SMS commands).
 */
class ConnectivityMonitor(context: Context) {

    private val appContext = context.applicationContext
    private val cm = appContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    private val tm = appContext.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
    private var callback: ConnectivityManager.NetworkCallback? = null

    fun getConnectivitySnapshot(): Map<String, Any> {
        val activeNetwork = cm.activeNetwork
        val caps = activeNetwork?.let { cm.getNetworkCapabilities(it) }
        val hasWifi = caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
        val hasCellularData = caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true
        val hasInternet = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)

        val airplaneMode = Settings.Global.getInt(
            appContext.contentResolver,
            Settings.Global.AIRPLANE_MODE_ON,
            0
        ) != 0

        val hasTelephony = appContext.packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
        val simState = tm?.simState ?: TelephonyManager.SIM_STATE_UNKNOWN
        val simReady = simState == TelephonyManager.SIM_STATE_READY
        val smsServiceLikelyAvailable = hasTelephony && simReady && !airplaneMode

        val label = when {
            airplaneMode -> "AIRPLANE_MODE"
            hasWifi && hasInternet -> "WIFI_ONLINE"
            hasCellularData && hasInternet -> "CELLULAR_ONLINE"
            smsServiceLikelyAvailable -> "CELLULAR_SMS_ONLY_OFFLINE"
            else -> "OFFLINE"
        }

        return mapOf(
            "statusLabel" to label,
            "hasInternet" to hasInternet,
            "hasWifi" to hasWifi,
            "hasCellularData" to hasCellularData,
            "airplaneMode" to airplaneMode,
            "simReady" to simReady,
            "smsCapable" to smsServiceLikelyAvailable
        )
    }

    fun registerInternetAvailableCallback(onOnline: () -> Unit) {
        unregisterCallback()
        val req = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                onOnline()
            }
        }
        callback = cb
        runCatching { cm.registerNetworkCallback(req, cb) }
    }

    fun unregisterCallback() {
        callback?.let {
            runCatching { cm.unregisterNetworkCallback(it) }
        }
        callback = null
    }
}
