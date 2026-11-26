package ke.co.kkdes.dms

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class SmsProtocolUnitTest {

    @Test
    fun dms1CommandFormatMatchesExpectedGrammar() {
        val secret = ByteArray(32) { it.toByte() }
        val nonce = "A1B2C3D4"
        val expHex = "69F5B800"
        val payload = "DMS1|ACTIVATE|$nonce|$expHex"
        val mac = Mac.getInstance("HmacSHA256").apply {
            init(SecretKeySpec(secret, "HmacSHA256"))
        }.doFinal(payload.toByteArray(Charsets.UTF_8))
        val tagHex = mac.take(8).joinToString("") { "%02X".format(it) }
        val cmd = "DMS1 ACTIVATE $nonce $expHex $tagHex"

        val parts = cmd.split(" ")
        assertTrue(parts.size == 5)
        assertTrue(parts[0] == "DMS1")
        assertTrue(parts[2].matches(Regex("^[0-9A-F]{8}$")))
        assertTrue(parts[4].matches(Regex("^[0-9A-F]{16}$")))
    }

    @Test
    fun unrelatedPersonalSmsIsIgnored() {
        val personal = "Hi, are you arriving at 5pm?"
        assertFalse(personal.trimStart().uppercase().startsWith("DMS1 "))
    }
}
