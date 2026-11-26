package ke.co.kkdes.dms

import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import ke.co.kkdes.dms.bridge.DmsPlatformChannelHandler

/**
 * Main Flutter host activity for DMS — Dead Man Switch.
 * Extends FlutterFragmentActivity so AndroidX BiometricPrompt is supported seamlessly.
 */
class MainActivity : FlutterFragmentActivity() {

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            CHANNEL_NAME
        ).setMethodCallHandler(DmsPlatformChannelHandler(this))
    }

    companion object {
        private const val CHANNEL_NAME = "ke.co.kkdes.dms/native"
    }
}
