# DMS — Dead Man Switch Implementation Tracker

Status vocabulary per specification: `Completed`, `In progress`, `Pending`, `Blocked`, `Unsupported by Android`, `Requires physical device verification`.

| Phase / Deliverable | Status | Notes |
|---|---|---|
| Phase 1: Project architecture, Material 3 design system, 5-tab navigation, 15-table SQLite schema, `AppFeatures` | Completed | All 15 normalized tables, Light/Dark/System themes, DMS branding, zero emojis. |
| Phase 2: First-launch initialization, Android Keystore credentials, 3-step minimal setup, Permission Manager | Completed | Immediate dashboard access; zero mandatory login/onboarding/PII collection. |
| Phase 3: Native Kotlin integration, Device Administration (`lockNow`), Android Enterprise capability report | Completed | Preserves existing OS PIN/pattern/password; transparent OEM & Enterprise reporting. |
| Phase 4: Native Offline SMS Command Engine (`DMS1`, HMAC-SHA256, nonces, expiry, replay/rate-limit, audit) | Completed | Ignores unrelated personal SMS; requires physical SIM/SMS verification. |
| Phase 5: Bundled offline alarms (5 WAVs), English/Kiswahili fallback WAVs, offline TTS, Voice Recording Studio | Completed | Playable WAVs bundled in Flutter assets and Android `res/raw/`; local-only voice studio. |
| Phase 6: Persistent Lost Mode state machine, ForegroundService, Recovery Overlay, Local Owner Recovery (PIN/Backup/Biometric) | Completed | Fault-isolated 14-step activation & 12-step deactivation; unobstructed Emergency Call. |
| Phase 7: Authorized Lost-Mode-only GNSS engine, encrypted offline queue, battery-adaptive intervals | Completed | 30s/60s/120s/300s/conservation tiers; preserves real fix timestamps. |
| Phase 8: NestJS + PostgreSQL + Prisma backend, SQL migrations, device-isolated enrollment & one-way sync API | Completed | Zero remote control endpoints; idempotent batch ingestion; scrypt + timingSafeEqual. |
| Phase 9: Read-only React + TypeScript + Leaflet/OpenStreetMap Recovery Web Portal | Completed | Device ID + recovery credential gate, route polyline, filters, JSON/CSV reports. |
| Phase 10: Future Authentication module (Flutter + NestJS + PostgreSQL schema) | Completed | Implemented and strictly disabled behind `AppFeatures.authenticationEnabled = false`. |
| Phase 11: Automated unit/widget tests & static checks | Completed | Unit/widget/integration tests authored across mobile, Kotlin, and NestJS backend. |
| Phase 11b: Mandatory Physical Device Acceptance Testing (Tests A–F across OEMs) | Requires physical device verification | Cannot execute real cellular SMS/GNSS/OEM battery tests without physical Android handsets. |
| Phase 12: Android Release APK (`dms-v1.0.0-release.apk`) | Completed | Built with Flutter 3.50.1 / Gradle 9.5.0 / AGP 9.3.1, R8 minified, verified via `apksigner` and `aapt2` (signed with local debug key until production `key.properties` is provided). |
| Hardware power-button / forced-restart / factory-reset bypass on unmanaged devices | Unsupported by Android | Documented transparently in app Capability Report and security documentation. |
