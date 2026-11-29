# Privacy Policy — DMS Mulika Mwizi

**Effective Date:** November 26, 2026  
**Policy Version:** 2026.2  
**Data Controller:** KK Dynamic Enterprise Solutions Ltd.  
**Applicable Framework:** Aligned with Kenya's Data Protection Act, 2019 and Google Play User Data policies.

---

## 1. Zero Continuous Tracking Commitment
**DMS Mulika Mwizi** is engineered with strict privacy by design:
- **No Continuous Background Tracking:** While idle, DMS Mulika Mwizi does **not** continuously track your GPS location, record audio, or upload personal data. Only the lightweight local trigger listener checks incoming messages in memory against your hashed secret alert key.
- **Trigger-Only Activation:** GPS location, loud alarm, vibration, screen lock, and optional Recovery Portal uploads activate **only after your authenticated secret alert word/phrase is received**.

## 2. Information Processed Locally on Your Device
- **Application Device Identifier:** Randomly generated installation ID (`dms_...`). DMS Mulika Mwizi does **not** use IMEI or hardware serial numbers as your identity.
- **Hashed Security Credentials:** Your secret alert word/sentence/numbers, Local Recovery PIN, and offline backup codes are stored strictly as one-way salted **PBKDF2-HMAC-SHA256** hashes inside Android Keystore — never in plaintext.
- **Alarm & Recovery Preferences:** Chosen siren tone, volume, optional return phone number, and any optional voice announcement you explicitly record locally in Voice Studio.
- **Security Event Register:** Local audit trail of protection state changes and command verification outcomes (raw message bodies and secrets are never logged).
- **Recovery Locations:** GPS coordinates captured **exclusively during active Alert Mode** (or when you manually tap "Test GPS Fix").

## 3. Account, Subscription & Optional Recovery Portal Data
- **Account & Payment:** When you register or pay via M-Pesa (or request a free trial), your name, email/phone number, and license status are processed securely at `https://mulika.kkdes.co.ke` solely to manage your DMS Mulika Mwizi access.
- **Optional Recovery Portal Sync:** If you opt in to link your device to `https://mulika.kkdes.co.ke`, Alert Mode GPS coordinates, accuracy, battery level, and incident timestamps are transmitted over HTTPS (TLS) solely while Alert Mode is active.

## 4. Permissions & What Each Permission Does
- **SMS (`RECEIVE_SMS`):** Offline trigger listener checking incoming texts in memory for your hashed secret alert key.
- **Notification Access (`BIND_NOTIFICATION_LISTENER_SERVICE`):** Optional listener for WhatsApp/Email triggers when enabled by you.
- **Location (`ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`):** Activated exclusively during Alert Mode to help pinpoint a missing device.
- **Device Administrator (`BIND_DEVICE_ADMIN`):** Locks the screen immediately when triggered.
- **Display Over Apps & Full-Screen Intent:** Keeps the Alert Lock Screen visible and prevents volume lowering until unlocked.
- **Unrestricted Battery Usage:** Keeps the alert active during recovery and after a device restart (Direct Boot).
- **Camera & Flashlight (`CAMERA`, Alert Mode Only):** Inactive while idle. Exclusively while Alert Mode is active, flashes the rear camera torch on/off and captures front-camera recovery photos on activation, movement, or screen interaction for upload to your private Recovery Portal.
- **Microphone (Optional):** Only used inside Voice Studio if you record a local announcement.

## 5. Information DMS Mulika Mwizi NEVER Collects or Uploads
DMS Mulika Mwizi strictly **never** reads, retains, forwards, or uploads:
- Unrelated personal SMS messages, WhatsApp chats, or emails.
- Contacts, address book entries, or call history.
- Personal photo gallery, videos, idle/background camera captures, or covert microphone audio.
- Browser history or unrelated app activity.

## 6. Your Rights & Data Deletion
Under Kenya's Data Protection Act, 2019, you may:
- Delete local recovery & event history anytime in **Settings > Privacy & Data Protection**.
- Unenroll and immediately purge remote recovery data in **Locate > Web Recovery Portal Sync**.
- Uninstall DMS Mulika Mwizi at any time to remove all on-device data, or contact KK Dynamic Enterprise Solutions Ltd. via `https://mulika.kkdes.co.ke` for account deletion.
