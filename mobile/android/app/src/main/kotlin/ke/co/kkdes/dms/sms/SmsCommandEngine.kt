package ke.co.kkdes.dms.sms

import android.content.Context
import ke.co.kkdes.dms.crypto.CryptographicAuthManager
import ke.co.kkdes.dms.crypto.VerificationResult
import ke.co.kkdes.dms.lostmode.LostModeController
import ke.co.kkdes.dms.state.ProtectionStateStore

data class SmsExecutionOutcome(
    val matchedDmsProtocol: Boolean,
    val accepted: Boolean,
    val action: String?,
    val reasonCode: String,
    val message: String
)

/**
 * Offline native Kotlin Command Engine supporting:
 * - Primary SMS triggers (SmsCommandReceiver)
 * - Authorized Notification triggers from WhatsApp, Email, SMS & messaging apps (DmsNotificationTriggerService)
 *
 * Supported formats:
 * - Custom memorable key: "DMS ACTIVATE <your_key>" / "DMS DEACTIVATE <your_key>"
 * - Cryptographic one-time sheet: "DMS1 ACTIVATE <NONCE> <EXP> <HMAC16>" / "DMS1 DEACTIVATE ..."
 *
 * Privacy guarantee: Immediately ignores all non-DMS messages/notifications without storing or logging them.
 */
class SmsCommandEngine(context: Context) {

    private val appContext = context.applicationContext
    private val authManager = CryptographicAuthManager(appContext)
    private val stateStore = ProtectionStateStore(appContext)
    private val lostModeController = LostModeController(appContext)

    fun isDmsCommandCandidate(body: String): Boolean {
        return CANDIDATE_REGEX.containsMatchIn(body) || authManager.matchesFreeformCandidate(body)
    }

    fun processIncomingSms(body: String, source: String = "SMS"): SmsExecutionOutcome {
        // Privacy requirement: never retain, log, or inspect unrelated personal messages/notifications
        if (!isDmsCommandCandidate(body)) {
            return SmsExecutionOutcome(
                matchedDmsProtocol = false,
                accepted = false,
                action = null,
                reasonCode = "IGNORED_NON_DMS",
                message = "Not a DMS Mulika Mwizi command."
            )
        }

        return when (val verification = authManager.verifyAndConsumeSmsCommand(body)) {
            is VerificationResult.Rejected -> {
                if (verification.reasonCode == "IGNORED_NON_DMS") {
                    return SmsExecutionOutcome(
                        matchedDmsProtocol = false,
                        accepted = false,
                        action = null,
                        reasonCode = "IGNORED_NON_DMS",
                        message = "Not a DMS Mulika Mwizi command."
                    )
                }
                // Never log command secrets or raw message body
                if (verification.reasonCode != "DUPLICATE_DEBOUNCED") {
                    stateStore.appendSecurityEvent(
                        category = "COMMAND_REJECTED",
                        result = verification.reasonCode,
                        details = "[$source] ${verification.message}"
                    )
                }
                SmsExecutionOutcome(
                    matchedDmsProtocol = true,
                    accepted = false,
                    action = null,
                    reasonCode = verification.reasonCode,
                    message = verification.message
                )
            }

            is VerificationResult.Valid -> {
                when (verification.action) {
                    "ACTIVATE" -> {
                        if (source == "SMS" && !stateStore.isSmsTriggerEnabled()) {
                            return SmsExecutionOutcome(
                                matchedDmsProtocol = true,
                                accepted = false,
                                action = "ACTIVATE",
                                reasonCode = "CHANNEL_DISABLED",
                                message = "SMS trigger channel is disabled by owner."
                            )
                        }
                        if (source != "MANUAL_TEST" && !stateStore.isProtectionArmed()) {
                            stateStore.appendSecurityEvent(
                                category = "TRIGGER_IGNORED",
                                result = "DISARMED",
                                details = "[$source] Activation command ignored because Mulika Mwizi is currently disarmed."
                            )
                            return SmsExecutionOutcome(
                                matchedDmsProtocol = true,
                                accepted = false,
                                action = "ACTIVATE",
                                reasonCode = "PROTECTION_DISARMED",
                                message = "Mulika Mwizi is currently disarmed. Arm the app to enable trigger activation."
                            )
                        }
                        stateStore.appendSecurityEvent(
                            category = "ACTIVATE_COMMAND_VALID",
                            result = "ACCEPTED",
                            details = "[$source] Authenticated activation command verified (${verification.nonce})."
                        )
                        val activationSummary = lostModeController.activateLostMode(
                            triggerSource = source
                        )
                        SmsExecutionOutcome(
                            matchedDmsProtocol = true,
                            accepted = true,
                            action = "ACTIVATE",
                            reasonCode = "ACTIVATED",
                            message = activationSummary
                        )
                    }

                    "DEACTIVATE" -> {
                        stateStore.appendSecurityEvent(
                            category = "DEACTIVATE_COMMAND_VALID",
                            result = "ACCEPTED",
                            details = "[$source] Authenticated deactivation command verified (${verification.nonce})."
                        )
                        val deactivationSummary = lostModeController.deactivateLostMode(
                            recoveryMethod = source
                        )
                        SmsExecutionOutcome(
                            matchedDmsProtocol = true,
                            accepted = true,
                            action = "DEACTIVATE",
                            reasonCode = "DEACTIVATED",
                            message = deactivationSummary
                        )
                    }

                    else -> SmsExecutionOutcome(
                        matchedDmsProtocol = true,
                        accepted = false,
                        action = null,
                        reasonCode = "UNKNOWN_ACTION",
                        message = "Unknown verified action."
                    )
                }
            }
        }
    }

    companion object {
        private val CANDIDATE_REGEX = Regex(
            pattern = """(?im)\b(?:DMS1?|MULIKA)\s+(ACTIVATE|DEACTIVATE)\s+\S+"""
        )
    }
}
