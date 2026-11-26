# DMS — Dead Man Switch Production Release Checklist

## Architecture & Security Gates
- [x] `AppFeatures.authenticationEnabled == false`, `registrationEnabled == false`, `mandatoryOnboarding == false`, `internetRemoteControl == false`
- [x] Immediate Home Dashboard launch without login/registration/onboarding
- [x] Zero Firebase Cloud Messaging, cloud command queues, or internet device-control endpoints
- [x] `DMS1` SMS HMAC-SHA256 authentication with Android Keystore secret, single-use nonces, expiration, and rate limiting
- [x] Unrelated personal SMS messages ignored without storage or logging
- [x] `DevicePolicyManager` requests only `<force-lock />`; preserves existing OS PIN/pattern/password
- [x] Local Emergency Recovery PIN (PBKDF2-HMAC-SHA256) + 6 offline backup codes + BiometricPrompt
- [x] High-contrast Lost Mode Recovery screen with unobstructed Emergency Call button
- [x] All 5 default alarm WAVs and English/Kiswahili fallback WAVs bundled offline in Flutter assets and Android `res/raw/`
- [x] Voice Recording Studio local-only; microphone requested only on explicit Record tap; never auto-activated in Lost Mode
- [x] Read-only Recovery Web Portal with zero device-control buttons and explicit `RECENT` vs `HISTORICAL` markers
- [x] Strict device-level data isolation in PostgreSQL & NestJS guards
- [x] No production signing keys, `.env`, or recovery secrets committed to Git

## Pre-Release Build & Hardware Verification Gates (Required Before Public Ship)
- [ ] Run `flutter pub get && flutter analyze && flutter test` on a build machine with Flutter stable SDK installed
- [ ] Run `npm ci && npx prisma generate && npm run build && npm test` in `backend/` and `npm ci && npm run build` in `recovery-portal/`
- [ ] Sign release APK and AAB with production upload keystore via external `mobile/android/key.properties`
- [ ] Execute Physical Device Acceptance Tests A–F across target OEM matrix (Samsung, Pixel, Xiaomi, Oppo, Tecno, Infinix, Vivo, Motorola) and record results in `PHYSICAL_DEVICE_COMPATIBILITY.md`
- [ ] Complete Google Play Permissions Declaration review (or prepare signed direct/enterprise APK distribution channel)
- [ ] Provision production CA-signed TLS certificates in `infrastructure/certs/` and verify `https://<domain>/api/v1/health`
