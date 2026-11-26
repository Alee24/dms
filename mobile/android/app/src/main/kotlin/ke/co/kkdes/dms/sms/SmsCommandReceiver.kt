package ke.co.kkdes.dms.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/**
 * BroadcastReceiver for Telephony.Sms.Intents.SMS_RECEIVED_ACTION.
 * Protected by android.permission.BROADCAST_SMS in AndroidManifest so third-party apps
 * cannot forge SMS broadcasts.
 */
class SmsCommandReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        // Reassemble multipart SMS segments
        val fullBody = buildString {
            for (sms in messages) {
                append(sms.messageBody ?: "")
            }
        }

        val engine = SmsCommandEngine(context)
        if (!engine.isDmsCommandCandidate(fullBody)) {
            return
        }

        val pendingResult = goAsync()
        Thread {
            try {
                engine.processIncomingSms(fullBody)
            } finally {
                pendingResult.finish()
            }
        }.start()
    }
}
