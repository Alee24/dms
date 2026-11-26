package ke.co.kkdes.dms.sms

import android.app.Notification
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import ke.co.kkdes.dms.state.ProtectionMode
import ke.co.kkdes.dms.state.ProtectionStateStore

/**
 * Official Android NotificationListenerService for DMS commands arriving via
 * WhatsApp, Email (Gmail/Outlook/etc.), Telegram, SMS notifications, or any messaging app.
 *
 * Privacy-strict:
 * - Ignores DMS's own notifications.
 * - Immediately discards any notification that does not match "DMS ACTIVATE ..." / "DMS DEACTIVATE ..." / "DMS1 ...".
 * - Never stores, forwards, or logs personal notification content.
 */
class DmsNotificationTriggerService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        // Ignore our own notifications to prevent loops
        if (pkg == applicationContext.packageName) return

        val notification = sbn.notification ?: return
        val extras = notification.extras ?: return

        val extractedChunks = extractNotificationTexts(extras)
        if (extractedChunks.isEmpty()) return

        val stateStore = ProtectionStateStore(applicationContext)
        val sourceLabel = classifySourcePackage(pkg)
        val inLostMode = stateStore.getProtectionMode() == ProtectionMode.LOST_MODE

        // Respect owner's per-channel notification preferences for activation (always allow deactivation in Lost Mode)
        if (!inLostMode) {
            if (!stateStore.isProtectionArmed()) return
            val channelAllowed = when (sourceLabel) {
                "NOTIFICATION_WHATSAPP" -> stateStore.isWhatsappTriggerEnabled()
                "NOTIFICATION_EMAIL" -> stateStore.isEmailTriggerEnabled()
                "NOTIFICATION_SMS" -> stateStore.isSmsTriggerEnabled()
                else -> stateStore.isOtherNotificationsTriggerEnabled()
            }
            if (!channelAllowed) return
        }

        val engine = SmsCommandEngine(applicationContext)
        for (chunk in extractedChunks) {
            if (engine.isDmsCommandCandidate(chunk)) {
                engine.processIncomingSms(chunk, source = sourceLabel)
                return
            }
        }
    }

    private fun extractNotificationTexts(extras: Bundle): List<String> {
        val texts = mutableListOf<String>()
        fun addText(cs: CharSequence?) {
            val s = cs?.toString()?.trim()
            if (!s.isNullOrEmpty()) texts.add(s)
        }

        addText(extras.getCharSequence(Notification.EXTRA_TEXT))
        addText(extras.getCharSequence(Notification.EXTRA_BIG_TEXT))
        addText(extras.getCharSequence(Notification.EXTRA_TITLE))
        addText(extras.getCharSequence(Notification.EXTRA_SUB_TEXT))
        addText(extras.getCharSequence(Notification.EXTRA_SUMMARY_TEXT))

        extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)?.forEach { line ->
            addText(line)
        }

        // MessagingStyle notifications (WhatsApp, Google Messages, Telegram, etc.)
        val messages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            extras.getParcelableArray(Notification.EXTRA_MESSAGES, Bundle::class.java)
        } else {
            @Suppress("DEPRECATION")
            extras.getParcelableArray(Notification.EXTRA_MESSAGES)
        }
        messages?.forEach { item ->
            if (item is Bundle) {
                addText(item.getCharSequence("text"))
            }
        }

        return texts
    }

    private fun classifySourcePackage(pkg: String): String {
        val lower = pkg.lowercase()
        return when {
            lower.contains("whatsapp") -> "NOTIFICATION_WHATSAPP"
            lower.contains("gm") || lower.contains("mail") || lower.contains("outlook") -> "NOTIFICATION_EMAIL"
            lower.contains("messaging") || lower.contains("mms") || lower.contains("sms") -> "NOTIFICATION_SMS"
            lower.contains("telegram") -> "NOTIFICATION_TELEGRAM"
            else -> "NOTIFICATION_${pkg.substringAfterLast('.').uppercase().take(16)}"
        }
    }
}
