# Privacy Policy — DMS (Dead Man Switch)

**Effective Date:** November 25, 2026  
**Policy Version:** 2026.1  
**Data Controller:** KK Dynamic Enterprise Solutions Ltd.  
**Applicable Framework:** Aligned with Kenya's Data Protection Act, 2019 and international privacy-by-design standards.

---

## 1. Core Privacy Commitment
DMS — Dead Man Switch is engineered to protect your Android device **without requiring a user account, email address, national ID, name, or personal profile**. All essential anti-theft operations run strictly locally on your device.

## 2. Information Processed Locally on Your Device
- **Application Device Identifier:** Randomly generated installation-specific ID (`dms_...`). DMS does **not** use IMEI or hardware serial numbers as your identity.
- **Cryptographic Credentials:** Device-specific SMS HMAC key, salted Local Emergency Recovery PIN hash, and offline backup codes stored exclusively inside Android Keystore encrypted storage.
- **Protection & Alarm Preferences:** Selected alarm tone, optional recovery telephone number, custom announcement text, and locally recorded voice messages.
- **Security Event Register:** Local audit trail of protection state changes, lock requests, and command verification results (SMS authentication secrets are never logged).
- **Recovery Locations:** GNSS/GPS coordinates acquired **exclusively during active Lost Mode** (never continuously during Normal Mode).

## 3. Information Transmitted to the Recovery Server (Optional Enrollment Only)
If—and only if—you explicitly enroll your device in the optional Recovery Portal, DMS transmits over HTTPS (TLS):
- Application Device Identifier, optional nickname, manufacturer/model, Android version, and app version.
- Authorized Lost Mode recovery incident timestamps and status.
- Lost Mode GPS coordinates, horizontal accuracy, timestamps, battery percentage, and connectivity label.
- Consent timestamp and policy version.

## 4. Information DMS NEVER Collects or Uploads
DMS strictly never reads, retains, forwards, or uploads:
- Unrelated personal SMS messages.
- Contacts or address book entries.
- Call history.
- Private photographs or covert camera images.
- Voice recordings or covert microphone audio.
- Browser history or unrelated application usage.

## 5. Data Retention, Deletion & Your Rights
Under Kenya's Data Protection Act, 2019, you retain full rights to access, rectify, withdraw consent, and erase your data:
- **Local Deletion:** Delete local recovery history anytime in *Settings > Privacy & Data Protection*, or uninstall DMS to remove all app-private data.
- **Remote Unenrollment & Purge:** Tap *Unenroll & Purge Remote Data* in *Locate* to revoke server credentials and delete synchronized recovery locations and incidents immediately.
- **Configurable Retention:** Default retention is 30 days for synchronized locations and 90 days for local security events.
