# DMS — Dead Man Switch Security Assessment & Threat Model

**Organization:** KK Dynamic Enterprise Solutions Ltd.  
**Application Package:** `ke.co.kkdes.dms`  
**Version:** 1.0.0

---

## 1. Cryptographic Architecture

### 1.1 Offline SMS Command Protocol (`DMS1`)
Format:
```text
DMS1 <ACTION> <NONCE_HEX8> <EXPIRY_EPOCH_HEX> <HMAC_SHA256_TRUNC16_HEX>
```
- **Key Storage:** 256-bit random per-device secret generated via `java.security.SecureRandom` and persisted inside `EncryptedSharedPreferences` backed by Android Keystore (`AES256_GCM` MasterKey). No universal default credentials exist.
- **Authentication:** `HMAC-SHA256(deviceSecret, "DMS1|<ACTION>|<NONCE>|<EXPIRY_HEX>")`, verified in constant time via `MessageDigest.isEqual`.
- **Replay & Expiration Protection:** Every consumed 32-bit nonce is persisted atomically in encrypted storage. Expired timestamps and previously used nonces are rejected immediately.
- **Rate Limiting:** 5 invalid attempts trigger a 10-minute authentication lockout, preventing brute-force SMS probing.
- **Privacy:** `SmsCommandReceiver` and `SmsCommandEngine` inspect only the prefix `DMS1 `; unrelated personal SMS messages are never read, stored, logged, or uploaded.

### 1.2 Local Emergency Recovery
- Owner PIN (6–16 characters) and 6 single-use offline backup codes (`REC-XXXX-XXXX-XXXX`) are hashed with unique random salts using `PBKDF2WithHmacSHA256` (120,000 iterations, 256-bit output).
- Supports Android `BiometricPrompt` (`BIOMETRIC_STRONG`) where enrolled.
- Rate-limited after 5 consecutive failures.

### 1.3 Backend & Portal Credentials
- Device sync secrets and owner-held Recovery Portal credentials (128-bit random hex grouped `DMS-XXXX-...`) are hashed server-side using `crypto.scryptSync` (`N=16384, r=8, p=1`) with unique 24-byte random salts and verified using `crypto.timingSafeEqual`.
- Recovery Portal sessions use opaque 288-bit random tokens stored server-side only as SHA-256 digests with 4-hour expiration and explicit logout revocation.
- TLS 1.2/1.3 (`https://`) is enforced on both Android `network_security_config.xml` (`cleartextTrafficPermitted="false"`) and Flutter/Kotlin HTTP clients.

---

## 2. Threat Model

| Threat Scenario | Attack Vector | DMS Mitigation |
|---|---|---|
| 1. Unauthorized Device Enrollment | Attacker enrolls a victim's device ID or overwrites an enrolled device | Already-enrolled `appDeviceId` rejects duplicate enrollment (`409 Conflict`). Rotation/unenrollment requires authenticated `DeviceAuthGuard` credentials. |
| 2. Malicious / Spoofed SMS Commands | Attacker sends fake SMS or uses rogue Android app to broadcast `SMS_RECEIVED` | `SmsCommandReceiver` enforces `android:permission="android.permission.BROADCAST_SMS"` (system-only). All commands require valid 256-bit HMAC-SHA256 tag. |
| 3. Replayed SMS Commands | Attacker intercepts a previously sent `DMS1 ACTIVATE` SMS and resends it later | Single-use nonces are persisted atomically on consumption; replays are rejected with `REPLAY_DETECTED` and logged. |
| 4. Credential Theft (Device Storage) | Unauthorized extraction of app files | `android:allowBackup="false"`, Keystore AES-256-GCM encrypted prefs, PBKDF2-hashed recovery PIN, zero SMS secrets in SQLite or audit logs. |
| 5. Device Impersonation | Compromised device attempts to upload fake locations for another device | `DeviceAuthGuard` binds every sync request to the database `deviceId` owning the verified `keyId` + scrypt-verified secret and checks route parameter equality. |
| 6. Unauthorized Location Access | Attacker guesses a public `appDeviceId` on the web portal | Public `appDeviceId` alone never grants access; requires high-entropy owner-held `recoveryCredential`, per-credential lockout (5 attempts -> 15 min lock), and IP rate limiting. |
| 7. Backend Compromise | Attacker compromises recovery backend server | **Zero internet device control:** Android app never polls or accepts control commands from the server. Attacker cannot activate Lost Mode, lock phones, trigger alarms, or access microphone/camera. |
| 8. Recovery Portal Misuse | Unauthorized viewer attempts to stalk or control a device | Portal is strictly read-only, displays explicit `RECENT` vs `HISTORICAL` badges, has no control UI, and devices only collect GPS during Lost Mode. |
| 9. Accidental Owner Lockout | Owner activates Lost Mode without SIM/cellular signal | Controlled tests require Local Emergency Recovery PIN first. PIN, 6 offline backup codes, and Biometric recovery deactivate Lost Mode offline; Android's existing lock-screen PIN/pattern is never modified. |

---

## 3. Component Exposure Audit
- `MainActivity`: `exported="true"` (LAUNCHER only).
- `SmsCommandReceiver`: `exported="true"`, strictly restricted by `android.permission.BROADCAST_SMS`.
- `DmsDeviceAdminReceiver`: `exported="true"`, strictly restricted by `android.permission.BIND_DEVICE_ADMIN`, requests only `<force-lock />`.
- `BootRecoveryReceiver`: `exported="true"`, listens only to system boot/package-replace intents and respects `UserManager.isUserUnlocked`.
- `LostModeForegroundService` & `LostModeOverlayActivity`: `exported="false"` (unreachable by third-party apps).
