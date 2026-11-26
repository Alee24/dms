package ke.co.kkdes.dms.monitoring

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.PowerManager

/**
 * Battery-aware monitoring helper for adaptive GPS intervals and alarm conservation.
 */
class BatteryMonitor(context: Context) {

    private val appContext = context.applicationContext
    private val powerManager = appContext.getSystemService(Context.POWER_SERVICE) as PowerManager

    fun getBatterySnapshot(): Map<String, Any> {
        val intent = appContext.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val percentage = if (level >= 0 && scale > 0) (level * 100) / scale else -1

        val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL

        val tempTenths = intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
        val tempCelsius = tempTenths / 10.0

        val isIgnoringBatteryOpt = powerManager.isIgnoringBatteryOptimizations(appContext.packageName)

        return mapOf(
            "percentage" to percentage,
            "isCharging" to isCharging,
            "powerSaveMode" to powerManager.isPowerSaveMode,
            "temperatureCelsius" to tempCelsius,
            "ignoringBatteryOptimizations" to isIgnoringBatteryOpt
        )
    }

    /**
     * Adaptive target reporting interval per specification Section 18:
     * 80-100%: 30s | 50-79%: 60s | 20-49%: 120s | 10-19%: 300s | <10%: conservation (600s)
     */
    fun computeAdaptiveIntervalSeconds(userPreferredSeconds: Int): Int {
        val snap = getBatterySnapshot()
        val pct = snap["percentage"] as? Int ?: 50
        val isCharging = snap["isCharging"] as? Boolean ?: false
        if (isCharging) return minOf(userPreferredSeconds, 30)

        val tierSeconds = when {
            pct >= 80 -> 30
            pct >= 50 -> 60
            pct >= 20 -> 120
            pct >= 10 -> 300
            else -> 600 // Battery conservation mode
        }
        return maxOf(tierSeconds, minOf(userPreferredSeconds, tierSeconds))
    }
}
