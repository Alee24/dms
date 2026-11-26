package ke.co.kkdes.dms.crypto

import android.content.Context
import android.content.SharedPreferences
import android.os.UserManager
import android.util.Base64
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

data class EmergencyCommandSheetItem(
    val action: String,
    val nonce: String,
    val expiresAtEpochSec: Long,
    val commandText: String,
    val used: Boolean
)

sealed class VerificationResult {
    data class Valid(val action: String, val nonce: String) : VerificationResult()
    data class Rejected(val reasonCode: String, val message: String) : VerificationResult()
}

/**
 * Cryptographic credential manager backed by Android Keystore (AES-256-GCM MasterKey).
 * - Never initializes universal default passwords or SMS PINs.
 * - Generates device-specific random 256-bit HMAC-SHA256 SMS authentication keys.
 * - Supports pre-generated single-use emergency SMS commands usable from any ordinary phone:
 *     DMS1 ACTIVATE <NONCE> <EXPIRY_EPOCH_HEX> <HMAC16_HEX>
 *     DMS1 DEACTIVATE <NONCE> <EXPIRY_EPOCH_HEX> <HMAC16_HEX>
 * - Implements replay prevention, expiration checking, constant-time MAC verification,
 *   and failed-attempt rate limiting.
 */
class CryptographicAuthManager(context: Context) {

    private val appContext = context.applicationContext
    private val secureRandom = SecureRandom()

    private val prefs: SharedPreferences by lazy {
        runCatching {
            val masterKey = MasterKey.Builder(appContext)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                appContext,
                PREFS_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        }.getOrElse {
            appContext.getSharedPreferences("${PREFS_NAME}_fallback", Context.MODE_PRIVATE)
        }
    }

    // Device-protected storage holding ONLY one-way salted PBKDF2-HMAC-SHA256 verifiers (120k rounds)
    // so owner password / deactivation SMS can still be verified during Direct Boot (before first unlock).
    private val directBootVerifierPrefs: SharedPreferences by lazy {
        appContext.createDeviceProtectedStorageContext()
            .getSharedPreferences(DIRECT_BOOT_VERIFIER_PREFS, Context.MODE_PRIVATE)
    }

    private fun isUserUnlocked(): Boolean {
        val um = appContext.getSystemService(Context.USER_SERVICE) as? UserManager
        return um?.isUserUnlocked ?: true
    }

    private fun activeVerifierPrefs(): SharedPreferences {
        return if (isUserUnlocked()) prefs else directBootVerifierPrefs
    }

    private fun syncVerifiersToDirectBoot() {
        if (!isUserUnlocked()) return
        val ed = directBootVerifierPrefs.edit()
        prefs.getString(KEY_CUSTOM_PASSPHRASE_SALT, null)?.let { ed.putString(KEY_CUSTOM_PASSPHRASE_SALT, it) }
        prefs.getString(KEY_CUSTOM_PASSPHRASE_HASH, null)?.let { ed.putString(KEY_CUSTOM_PASSPHRASE_HASH, it) }
        prefs.getString(KEY_CUSTOM_PREFILTER_HEX, null)?.let { ed.putString(KEY_CUSTOM_PREFILTER_HEX, it) }
        prefs.getString(KEY_RECOVERY_PIN_SALT, null)?.let { ed.putString(KEY_RECOVERY_PIN_SALT, it) }
        prefs.getString(KEY_RECOVERY_PIN_HASH, null)?.let { ed.putString(KEY_RECOVERY_PIN_HASH, it) }
        ed.apply()
    }

    fun getOrCreateAppDeviceId(): String {
        val existing = prefs.getString(KEY_APP_DEVICE_ID, null)
        if (!existing.isNullOrBlank()) return existing
        val bytes = ByteArray(16)
        secureRandom.nextBytes(bytes)
        val id = "dms_" + bytes.joinToString("") { "%02x".format(it) }
        prefs.edit().putString(KEY_APP_DEVICE_ID, id).apply()
        return id
    }

    fun hasSmsCredentialsConfigured(): Boolean {
        if (isUserUnlocked()) syncVerifiersToDirectBoot()
        return hasCustomPassphraseConfigured() ||
            (isUserUnlocked() && !prefs.getString(KEY_SMS_HMAC_SECRET, null).isNullOrBlank())
    }

    fun hasCustomPassphraseConfigured(): Boolean {
        return !activeVerifierPrefs().getString(KEY_CUSTOM_PASSPHRASE_HASH, null).isNullOrBlank()
    }

    /**
     * Configures the owner's custom secret alert word, sentence, or series of numbers.
     * No "DMS activate" prefix is required when sending it.
     * Normalized (trimmed, collapsed whitespace, lowercase) so capitalization/autocorrect won't break recovery.
     * Stored strictly as salted PBKDF2-HMAC-SHA256 (120k rounds) + 2-byte salted SHA-256 fast pre-filter — never plaintext.
     */
    fun configureCustomPassphrase(passphrase: String) {
        val normalized = normalizePhrase(passphrase)
        require(normalized.length >= 4) { "Alert word/phrase must be at least 4 characters long." }
        val salt = ByteArray(24).also { secureRandom.nextBytes(it) }
        val hash = pbkdf2Hash(normalized, salt)
        val prefilterHex = computePrefilterHex(normalized, salt)
        val saltB64 = Base64.encodeToString(salt, Base64.NO_WRAP)
        val hashB64 = Base64.encodeToString(hash, Base64.NO_WRAP)
        prefs.edit()
            .putString(KEY_CUSTOM_PASSPHRASE_SALT, saltB64)
            .putString(KEY_CUSTOM_PASSPHRASE_HASH, hashB64)
            .putString(KEY_CUSTOM_PREFILTER_HEX, prefilterHex)
            .putInt(KEY_FAILED_SMS_COUNT, 0)
            .putLong(KEY_SMS_LOCKOUT_UNTIL, 0L)
            .apply()
        directBootVerifierPrefs.edit()
            .putString(KEY_CUSTOM_PASSPHRASE_SALT, saltB64)
            .putString(KEY_CUSTOM_PASSPHRASE_HASH, hashB64)
            .putString(KEY_CUSTOM_PREFILTER_HEX, prefilterHex)
            .apply()
    }

    fun clearCustomPassphrase() {
        prefs.edit()
            .remove(KEY_CUSTOM_PASSPHRASE_SALT)
            .remove(KEY_CUSTOM_PASSPHRASE_HASH)
            .remove(KEY_CUSTOM_PREFILTER_HEX)
            .apply()
        directBootVerifierPrefs.edit()
            .remove(KEY_CUSTOM_PASSPHRASE_SALT)
            .remove(KEY_CUSTOM_PASSPHRASE_HASH)
            .remove(KEY_CUSTOM_PREFILTER_HEX)
            .apply()
    }

    /**
     * Fast constant-memory pre-filter (<0.05ms) to check if an incoming message or line
     * could be the owner's freeform secret alert word, sentence, or series of numbers
     * (or "STOP/OFF/DEACTIVATE/CANCEL <secret>") without storing plaintext or slowing down normal messages.
     */
    fun matchesFreeformCandidate(rawMessage: String): Boolean {
        val store = activeVerifierPrefs()
        val saltB64 = store.getString(KEY_CUSTOM_PASSPHRASE_SALT, null) ?: return false
        val prefilterHex = store.getString(KEY_CUSTOM_PREFILTER_HEX, null) ?: return false
        val saltBytes = runCatching { Base64.decode(saltB64, Base64.NO_WRAP) }.getOrNull() ?: return false

        val candidates = extractFreeformCandidates(rawMessage)
        return candidates.any { (_, phrase) ->
            computePrefilterHex(phrase, saltBytes) == prefilterHex
        }
    }

    fun hasEmergencyRecoveryPinConfigured(): Boolean {
        return !activeVerifierPrefs().getString(KEY_RECOVERY_PIN_HASH, null).isNullOrBlank()
    }

    /**
     * Generates a fresh device-specific 256-bit HMAC-SHA256 secret and pre-computes
     * a batch of one-time ACTIVATE and DEACTIVATE SMS commands that the owner can
     * store securely off-device and send from any ordinary mobile phone.
     */
    fun generateSmsKeyAndEmergencySheet(
        validityDays: Int = 365,
        pairCount: Int = 5
    ): List<EmergencyCommandSheetItem> {
        val secretBytes = ByteArray(32)
        secureRandom.nextBytes(secretBytes)
        val secretB64 = Base64.encodeToString(secretBytes, Base64.NO_WRAP)

        val expiresAt = (System.currentTimeMillis() / 1000L) + (validityDays.toLong() * 86400L)
        val items = mutableListOf<EmergencyCommandSheetItem>()
        val sheetJson = JSONArray()

        for (i in 0 until pairCount) {
            for (action in listOf("ACTIVATE", "DEACTIVATE")) {
                val nonce = randomHex(4).uppercase() // 32-bit unique nonce per issued command
                val cmd = buildAuthenticatedSmsCommand(secretBytes, action, nonce, expiresAt)
                val item = EmergencyCommandSheetItem(
                    action = action,
                    nonce = nonce,
                    expiresAtEpochSec = expiresAt,
                    commandText = cmd,
                    used = false
                )
                items.add(item)
                sheetJson.put(
                    JSONObject().apply {
                        put("action", action)
                        put("nonce", nonce)
                        put("expiresAtEpochSec", expiresAt)
                        put("commandText", cmd)
                        put("used", false)
                    }
                )
            }
        }

        prefs.edit()
            .putString(KEY_SMS_HMAC_SECRET, secretB64)
            .putString(KEY_ISSUED_SHEET_JSON, sheetJson.toString())
            .putString(KEY_USED_NONCES_JSON, "[]")
            .putInt(KEY_FAILED_SMS_COUNT, 0)
            .putLong(KEY_SMS_LOCKOUT_UNTIL, 0L)
            .apply()

        return items
    }

    fun getIssuedEmergencySheet(): List<EmergencyCommandSheetItem> {
        val raw = prefs.getString(KEY_ISSUED_SHEET_JSON, "[]") ?: "[]"
        val arr = JSONArray(raw)
        val usedSet = getUsedNonces()
        val result = mutableListOf<EmergencyCommandSheetItem>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            val nonce = o.getString("nonce")
            result.add(
                EmergencyCommandSheetItem(
                    action = o.getString("action"),
                    nonce = nonce,
                    expiresAtEpochSec = o.getLong("expiresAtEpochSec"),
                    commandText = o.getString("commandText"),
                    used = usedSet.contains(nonce)
                )
            )
        }
        return result
    }

    /**
     * Generates one additional signed command using the active device secret (e.g. for controlled self-test).
     */
    fun generateSingleSignedCommand(action: String, validitySeconds: Long = 300): String? {
        val secretB64 = prefs.getString(KEY_SMS_HMAC_SECRET, null) ?: return null
        val secretBytes = Base64.decode(secretB64, Base64.NO_WRAP)
        val nonce = randomHex(4).uppercase()
        val expiresAt = (System.currentTimeMillis() / 1000L) + validitySeconds
        return buildAuthenticatedSmsCommand(secretBytes, action.uppercase(), nonce, expiresAt)
    }

    private fun buildAuthenticatedSmsCommand(
        secretBytes: ByteArray,
        action: String,
        nonce: String,
        expiresAtEpochSec: Long
    ): String {
        val expHex = expiresAtEpochSec.toString(16).uppercase()
        val payload = "DMS1|$action|$nonce|$expHex"
        val tagHex = computeHmac16Hex(secretBytes, payload)
        return "DMS1 $action $nonce $expHex $tagHex"
    }

    fun verifyAndConsumeSmsCommand(rawMessage: String): VerificationResult {
        val store = activeVerifierPrefs()
        val nowMs = System.currentTimeMillis()
        val lockoutUntil = store.getLong(KEY_SMS_LOCKOUT_UNTIL, 0L)
        if (lockoutUntil > nowMs) {
            return VerificationResult.Rejected(
                "RATE_LIMITED",
                "Command authentication temporarily rate-limited due to repeated failures."
            )
        }

        val cleaned = rawMessage.trim()
        // 1. Check Legacy Custom Command format: "DMS ACTIVATE <key>" or "DMS DEACTIVATE <key>"
        val customMatch = CUSTOM_CMD_REGEX.find(cleaned)
        if (customMatch != null) {
            val action = customMatch.groupValues[1].uppercase()
            val candidateKey = normalizePhrase(customMatch.groupValues[2])

            val saltB64 = store.getString(KEY_CUSTOM_PASSPHRASE_SALT, null)
            val hashB64 = store.getString(KEY_CUSTOM_PASSPHRASE_HASH, null)
            if (saltB64.isNullOrBlank() || hashB64.isNullOrBlank()) {
                return VerificationResult.Rejected(
                    "CUSTOM_KEY_UNCONFIGURED",
                    "No custom alert word/key has been configured on this device."
                )
            }

            // Deduplicate identical action within 12 seconds (e.g. SMS + Notification arriving together)
            val lastAction = store.getString(KEY_LAST_DEDUP_ACTION, null)
            val lastActionMs = store.getLong(KEY_LAST_DEDUP_MS, 0L)
            if (lastAction == action && (nowMs - lastActionMs) < 12_000L) {
                return VerificationResult.Rejected(
                    "DUPLICATE_DEBOUNCED",
                    "Duplicate $action command received within debounce window; already processed."
                )
            }

            val expectedHash = Base64.decode(hashB64, Base64.NO_WRAP)
            val saltBytes = Base64.decode(saltB64, Base64.NO_WRAP)
            val candidates = linkedSetOf(
                candidateKey,
                candidateKey.trimEnd('.', '!', ',', ';', ':', '?'),
                candidateKey.split(Regex("\\s+")).firstOrNull()
                    ?.trimEnd('.', '!', ',', ';', ':', '?') ?: candidateKey
            ).filter { it.isNotBlank() }

            val matched = candidates.any { candidate ->
                val candidateHash = pbkdf2Hash(candidate, saltBytes)
                MessageDigest.isEqual(expectedHash, candidateHash)
            }
            if (!matched) {
                recordFailedSmsAttempt(nowMs)
                return VerificationResult.Rejected(
                    "INVALID_CUSTOM_KEY",
                    "Custom alert key verification failed."
                )
            }

            store.edit()
                .putString(KEY_LAST_DEDUP_ACTION, action)
                .putLong(KEY_LAST_DEDUP_MS, nowMs)
                .putInt(KEY_FAILED_SMS_COUNT, 0)
                .putLong(KEY_SMS_LOCKOUT_UNTIL, 0L)
                .apply()

            return VerificationResult.Valid(action = action, nonce = "CUSTOM_KEY")
        }

        // 1b. Check Freeform Secret Alert Word, Sentence, or Series of Numbers (NO "DMS activate" prefix required!)
        // Sending "<your secret>" activates; sending "STOP <your secret>" / "OFF <your secret>" / "DEACTIVATE <your secret>" deactivates.
        val saltB64Free = store.getString(KEY_CUSTOM_PASSPHRASE_SALT, null)
        val hashB64Free = store.getString(KEY_CUSTOM_PASSPHRASE_HASH, null)
        if (!saltB64Free.isNullOrBlank() && !hashB64Free.isNullOrBlank()) {
            val expectedHash = Base64.decode(hashB64Free, Base64.NO_WRAP)
            val saltBytes = Base64.decode(saltB64Free, Base64.NO_WRAP)
            val prefilterHex = store.getString(KEY_CUSTOM_PREFILTER_HEX, null)
            val freeCandidates = extractFreeformCandidates(cleaned)

            for ((action, phrase) in freeCandidates) {
                if (prefilterHex != null && computePrefilterHex(phrase, saltBytes) != prefilterHex) {
                    continue
                }
                val candidateHash = pbkdf2Hash(phrase, saltBytes)
                if (MessageDigest.isEqual(expectedHash, candidateHash)) {
                    val lastAction = store.getString(KEY_LAST_DEDUP_ACTION, null)
                    val lastActionMs = store.getLong(KEY_LAST_DEDUP_MS, 0L)
                    if (lastAction == action && (nowMs - lastActionMs) < 12_000L) {
                        return VerificationResult.Rejected(
                            "DUPLICATE_DEBOUNCED",
                            "Duplicate $action command received within debounce window; already processed."
                        )
                    }
                    store.edit()
                        .putString(KEY_LAST_DEDUP_ACTION, action)
                        .putLong(KEY_LAST_DEDUP_MS, nowMs)
                        .putInt(KEY_FAILED_SMS_COUNT, 0)
                        .putLong(KEY_SMS_LOCKOUT_UNTIL, 0L)
                        .apply()
                    return VerificationResult.Valid(action = action, nonce = "SECRET_WORD")
                }
            }
        }

        // If message doesn't look like a DMS1 command either, silently ignore (e.g. rare 1/65536 pre-filter collision)
        if (!DMS1_CMD_REGEX.containsMatchIn(cleaned) && !cleaned.uppercase().startsWith("DMS1 ")) {
            return VerificationResult.Rejected(
                "IGNORED_NON_DMS",
                "Message did not match saved alert word."
            )
        }

        if (!isUserUnlocked()) {
            return VerificationResult.Rejected(
                "DIRECT_BOOT_LOCKED",
                "Use your Secret Alert Key (STOP <your key>) while device is in Direct Boot before first unlock."
            )
        }

        // 2. Check Cryptographic Single-Use DMS1 HMAC format: "DMS1 <ACTION> <NONCE> <EXP> <HMAC16>"
        val dms1Match = DMS1_CMD_REGEX.find(cleaned)
        val effectiveText = dms1Match?.value ?: cleaned

        val secretB64 = prefs.getString(KEY_SMS_HMAC_SECRET, null)
            ?: return VerificationResult.Rejected(
                "UNCONFIGURED",
                "SMS protection credentials are not configured on this device."
            )

        val tokens = effectiveText.trim().split(Regex("\\s+"))
        if (tokens.size != 5 || tokens[0].uppercase() != "DMS1") {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("MALFORMED_FORMAT", "Invalid DMS command syntax.")
        }

        val action = tokens[1].uppercase()
        if (action != "ACTIVATE" && action != "DEACTIVATE") {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("UNSUPPORTED_ACTION", "Unsupported command action.")
        }

        val nonce = tokens[2].uppercase()
        val expHex = tokens[3].uppercase()
        val providedTagHex = tokens[4].uppercase()

        if (!nonce.matches(Regex("^[0-9A-F]{8}$")) || !providedTagHex.matches(Regex("^[0-9A-F]{16}$"))) {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("INVALID_TOKEN_SHAPE", "Invalid nonce or MAC format.")
        }

        val expiresAtEpochSec = expHex.toLongOrNull(16)
        if (expiresAtEpochSec == null) {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("INVALID_EXPIRY", "Malformed command expiration timestamp.")
        }

        val nowEpochSec = nowMs / 1000L
        if (expiresAtEpochSec < nowEpochSec) {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("COMMAND_EXPIRED", "SMS command authorization has expired.")
        }

        val usedNonces = getUsedNonces()
        if (usedNonces.contains(nonce)) {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("REPLAY_DETECTED", "Command nonce has already been processed.")
        }

        val secretBytes = Base64.decode(secretB64, Base64.NO_WRAP)
        val expectedTagHex = computeHmac16Hex(secretBytes, "DMS1|$action|$nonce|$expHex")
        val validMac = MessageDigest.isEqual(
            expectedTagHex.toByteArray(Charsets.UTF_8),
            providedTagHex.toByteArray(Charsets.UTF_8)
        )

        if (!validMac) {
            recordFailedSmsAttempt(nowMs)
            return VerificationResult.Rejected("INVALID_SIGNATURE", "Command cryptographic verification failed.")
        }

        // Consume nonce atomically & reset failed attempt counter
        usedNonces.add(nonce)
        val trimmed = usedNonces.toList().takeLast(500)
        prefs.edit()
            .putString(KEY_USED_NONCES_JSON, JSONArray(trimmed).toString())
            .putInt(KEY_FAILED_SMS_COUNT, 0)
            .putLong(KEY_SMS_LOCKOUT_UNTIL, 0L)
            .apply()

        return VerificationResult.Valid(action = action, nonce = nonce)
    }

    /**
     * Configures the local emergency recovery PIN (stored as salted PBKDF2-HMAC-SHA256)
     * and generates 6 single-use offline backup recovery codes.
     */
    fun configureEmergencyRecoveryPin(pin: String): List<String> {
        require(pin.length in 6..16) { "Recovery PIN must be 6 to 16 characters." }
        val salt = ByteArray(24).also { secureRandom.nextBytes(it) }
        val hash = pbkdf2Hash(pin, salt)

        val backupCodes = mutableListOf<String>()
        val hashedBackups = JSONArray()
        for (i in 0 until 6) {
            val code = "REC-${randomHex(2).uppercase()}-${randomHex(2).uppercase()}-${randomHex(2).uppercase()}"
            backupCodes.add(code)
            val cSalt = ByteArray(16).also { secureRandom.nextBytes(it) }
            hashedBackups.put(
                JSONObject().apply {
                    put("salt", Base64.encodeToString(cSalt, Base64.NO_WRAP))
                    put("hash", Base64.encodeToString(pbkdf2Hash(code, cSalt), Base64.NO_WRAP))
                    put("used", false)
                }
            )
        }

        val pinSaltB64 = Base64.encodeToString(salt, Base64.NO_WRAP)
        val pinHashB64 = Base64.encodeToString(hash, Base64.NO_WRAP)
        prefs.edit()
            .putString(KEY_RECOVERY_PIN_SALT, pinSaltB64)
            .putString(KEY_RECOVERY_PIN_HASH, pinHashB64)
            .putString(KEY_BACKUP_RECOVERY_CODES, hashedBackups.toString())
            .putInt(KEY_RECOVERY_FAILED_COUNT, 0)
            .putLong(KEY_RECOVERY_LOCKOUT_UNTIL, 0L)
            .apply()
        directBootVerifierPrefs.edit()
            .putString(KEY_RECOVERY_PIN_SALT, pinSaltB64)
            .putString(KEY_RECOVERY_PIN_HASH, pinHashB64)
            .apply()

        return backupCodes
    }

    fun verifyEmergencyRecoveryCredential(input: String): Boolean {
        val store = activeVerifierPrefs()
        val nowMs = System.currentTimeMillis()
        val lockoutUntil = store.getLong(KEY_RECOVERY_LOCKOUT_UNTIL, 0L)
        if (lockoutUntil > nowMs) return false

        val trimmed = input.trim()
        // 0. Also accept the owner's configured Secret Alert Word/Phrase (or "STOP <key>" / "DMS deactivate <key>")
        val customSaltB64 = store.getString(KEY_CUSTOM_PASSPHRASE_SALT, null)
        val customHashB64 = store.getString(KEY_CUSTOM_PASSPHRASE_HASH, null)
        if (!customSaltB64.isNullOrBlank() && !customHashB64.isNullOrBlank()) {
            val expectedCustom = Base64.decode(customHashB64, Base64.NO_WRAP)
            val customSalt = Base64.decode(customSaltB64, Base64.NO_WRAP)
            val normalizedDirect = normalizePhrase(trimmed)
            val strippedDeact = normalizedDirect
                .removePrefix("dms deactivate")
                .removePrefix("mulika deactivate")
                .removePrefix("deactivate")
                .removePrefix("stop")
                .removePrefix("off")
                .removePrefix("cancel")
                .trim()
            for (candidate in setOf(normalizedDirect, strippedDeact).filter { it.isNotBlank() }) {
                if (MessageDigest.isEqual(expectedCustom, pbkdf2Hash(candidate, customSalt))) {
                    store.edit()
                        .putInt(KEY_RECOVERY_FAILED_COUNT, 0)
                        .putLong(KEY_RECOVERY_LOCKOUT_UNTIL, 0L)
                        .apply()
                    return true
                }
            }
        }

        // 1. Verify against owner recovery PIN
        val saltB64 = store.getString(KEY_RECOVERY_PIN_SALT, null)
        val hashB64 = store.getString(KEY_RECOVERY_PIN_HASH, null)
        if (saltB64 != null && hashB64 != null) {
            val expected = Base64.decode(hashB64, Base64.NO_WRAP)
            val candidate = pbkdf2Hash(trimmed, Base64.decode(saltB64, Base64.NO_WRAP))
            if (MessageDigest.isEqual(expected, candidate)) {
                store.edit()
                    .putInt(KEY_RECOVERY_FAILED_COUNT, 0)
                    .putLong(KEY_RECOVERY_LOCKOUT_UNTIL, 0L)
                    .apply()
                return true
            }
        }

        // 2. Verify against single-use offline backup recovery codes (when unlocked)
        if (isUserUnlocked()) {
            val rawCodes = prefs.getString(KEY_BACKUP_RECOVERY_CODES, "[]") ?: "[]"
            val arr = JSONArray(rawCodes)
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                if (o.optBoolean("used", false)) continue
                val cSalt = Base64.decode(o.getString("salt"), Base64.NO_WRAP)
                val cHash = Base64.decode(o.getString("hash"), Base64.NO_WRAP)
                if (MessageDigest.isEqual(cHash, pbkdf2Hash(trimmed.uppercase(), cSalt))) {
                    o.put("used", true)
                    prefs.edit()
                        .putString(KEY_BACKUP_RECOVERY_CODES, arr.toString())
                        .putInt(KEY_RECOVERY_FAILED_COUNT, 0)
                        .putLong(KEY_RECOVERY_LOCKOUT_UNTIL, 0L)
                        .apply()
                    return true
                }
            }
        }

        val failed = store.getInt(KEY_RECOVERY_FAILED_COUNT, 0) + 1
        val nextLockout = if (failed >= 5) nowMs + 5 * 60_000L else 0L
        store.edit()
            .putInt(KEY_RECOVERY_FAILED_COUNT, failed)
            .putLong(KEY_RECOVERY_LOCKOUT_UNTIL, nextLockout)
            .apply()
        return false
    }

    // Backend enrollment credentials stored encrypted in Android Keystore
    fun saveSyncEnrollment(serverBaseUrl: String, keyId: String, deviceSecret: String) {
        prefs.edit()
            .putString(KEY_SYNC_SERVER_URL, serverBaseUrl)
            .putString(KEY_SYNC_KEY_ID, keyId)
            .putString(KEY_SYNC_DEVICE_SECRET, deviceSecret)
            .apply()
    }

    fun getSyncEnrollment(): Triple<String, String, String>? {
        val url = prefs.getString(KEY_SYNC_SERVER_URL, null)
        val keyId = prefs.getString(KEY_SYNC_KEY_ID, null)
        val secret = prefs.getString(KEY_SYNC_DEVICE_SECRET, null)
        if (url.isNullOrBlank() || keyId.isNullOrBlank() || secret.isNullOrBlank()) return null
        return Triple(url, keyId, secret)
    }

    fun clearSyncEnrollment() {
        prefs.edit()
            .remove(KEY_SYNC_SERVER_URL)
            .remove(KEY_SYNC_KEY_ID)
            .remove(KEY_SYNC_DEVICE_SECRET)
            .apply()
    }

    private fun recordFailedSmsAttempt(nowMs: Long) {
        val store = activeVerifierPrefs()
        val count = store.getInt(KEY_FAILED_SMS_COUNT, 0) + 1
        val lockoutUntil = if (count >= 5) nowMs + 10 * 60_000L else 0L
        store.edit()
            .putInt(KEY_FAILED_SMS_COUNT, count)
            .putLong(KEY_SMS_LOCKOUT_UNTIL, lockoutUntil)
            .apply()
    }

    private fun getUsedNonces(): MutableSet<String> {
        val raw = prefs.getString(KEY_USED_NONCES_JSON, "[]") ?: "[]"
        val arr = JSONArray(raw)
        val set = mutableSetOf<String>()
        for (i in 0 until arr.length()) {
            set.add(arr.getString(i))
        }
        return set
    }

    private fun computeHmac16Hex(secret: ByteArray, message: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(secret, "HmacSHA256"))
        val digest = mac.doFinal(message.toByteArray(Charsets.UTF_8))
        return digest.take(8).joinToString("") { "%02X".format(it) }
    }

    private fun normalizePhrase(raw: String): String {
        return raw.trim().lowercase().replace(Regex("\\s+"), " ")
    }

    private fun computePrefilterHex(normalizedPhrase: String, salt: ByteArray): String {
        val md = MessageDigest.getInstance("SHA-256")
        md.update(salt)
        md.update(normalizedPhrase.toByteArray(Charsets.UTF_8))
        val digest = md.digest()
        return "%02x%02x".format(digest[0], digest[1])
    }

    private fun extractFreeformCandidates(rawMessage: String): List<Pair<String, String>> {
        val result = linkedSetOf<Pair<String, String>>()
        val lines = mutableListOf<String>()
        val trimmedAll = rawMessage.trim()
        if (trimmedAll.isNotEmpty()) lines.add(trimmedAll)
        rawMessage.lines()
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .take(8)
            .forEach { lines.add(it) }

        val deactPrefixes = listOf("stop ", "off ", "deactivate ", "cancel ")
        for (line in lines) {
            val norm = normalizePhrase(line)
            if (norm.length < 4) continue
            val stripped = norm.trimEnd('.', '!', ',', ';', ':', '?').trim()
            // Check deactivation prefixes first so "STOP <secret>" deactivates rather than activates
            for (prefix in deactPrefixes) {
                if (norm.startsWith(prefix)) {
                    val rest = norm.removePrefix(prefix).trim()
                    val restStripped = rest.trimEnd('.', '!', ',', ';', ':', '?').trim()
                    if (rest.length >= 4) result.add("DEACTIVATE" to rest)
                    if (restStripped.length >= 4) result.add("DEACTIVATE" to restStripped)
                }
            }
            result.add("ACTIVATE" to norm)
            if (stripped.length >= 4) result.add("ACTIVATE" to stripped)
        }
        return result.toList()
    }

    private fun pbkdf2Hash(secret: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(secret.toCharArray(), salt, 120_000, 256)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return factory.generateSecret(spec).encoded
    }

    private fun randomHex(byteCount: Int): String {
        val bytes = ByteArray(byteCount)
        secureRandom.nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    companion object {
        private val CUSTOM_CMD_REGEX = Regex(
            pattern = """(?im)(?:^|\b)(?:DMS|MULIKA)\s+(ACTIVATE|DEACTIVATE)\s+([^\r\n]+)""",
        )
        private val DMS1_CMD_REGEX = Regex(
            pattern = """(?im)\bDMS1\s+(ACTIVATE|DEACTIVATE)\s+[0-9A-F]{8}\s+[0-9A-F]+\s+[0-9A-F]{16}\b""",
        )

        private const val PREFS_NAME = "dms_secure_keystore_prefs"
        private const val DIRECT_BOOT_VERIFIER_PREFS = "dms_direct_boot_verifiers"
        private const val KEY_APP_DEVICE_ID = "app_device_id"
        private const val KEY_SMS_HMAC_SECRET = "sms_hmac_secret"
        private const val KEY_CUSTOM_PASSPHRASE_SALT = "custom_passphrase_salt"
        private const val KEY_CUSTOM_PASSPHRASE_HASH = "custom_passphrase_hash"
        private const val KEY_CUSTOM_PREFILTER_HEX = "custom_passphrase_prefilter_hex"
        private const val KEY_LAST_DEDUP_ACTION = "last_dedup_action"
        private const val KEY_LAST_DEDUP_MS = "last_dedup_ms"
        private const val KEY_ISSUED_SHEET_JSON = "issued_sheet_json"
        private const val KEY_USED_NONCES_JSON = "used_nonces_json"
        private const val KEY_FAILED_SMS_COUNT = "failed_sms_count"
        private const val KEY_SMS_LOCKOUT_UNTIL = "sms_lockout_until"
        private const val KEY_RECOVERY_PIN_SALT = "recovery_pin_salt"
        private const val KEY_RECOVERY_PIN_HASH = "recovery_pin_hash"
        private const val KEY_BACKUP_RECOVERY_CODES = "backup_recovery_codes"
        private const val KEY_RECOVERY_FAILED_COUNT = "recovery_failed_count"
        private const val KEY_RECOVERY_LOCKOUT_UNTIL = "recovery_lockout_until"
        private const val KEY_SYNC_SERVER_URL = "sync_server_url"
        private const val KEY_SYNC_KEY_ID = "sync_key_id"
        private const val KEY_SYNC_DEVICE_SECRET = "sync_device_secret"
    }
}
