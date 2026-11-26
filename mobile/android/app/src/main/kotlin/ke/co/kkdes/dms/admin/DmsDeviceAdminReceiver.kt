package ke.co.kkdes.dms.admin

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent
import ke.co.kkdes.dms.state.ProtectionStateStore

class DmsDeviceAdminReceiver : DeviceAdminReceiver() {

    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
        ProtectionStateStore(context).appendSecurityEvent(
            category = "DEVICE_ADMIN",
            result = "ENABLED",
            details = "DMS Device Administration enabled by device owner."
        )
    }

    override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
        return "Disabling DMS Device Administration will prevent DMS from locking this device during Lost Mode."
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
        ProtectionStateStore(context).appendSecurityEvent(
            category = "DEVICE_ADMIN",
            result = "DISABLED",
            details = "DMS Device Administration was disabled. Device locking capability degraded."
        )
    }
}
