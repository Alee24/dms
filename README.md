# DMS — Dead Man Switch

**One SMS. Total vigilance.**

Developed by **KK Dynamic Enterprise Solutions Ltd.**

DMS — Dead Man Switch is a production-architecture, offline-first Android anti-theft and device recovery platform. A legitimate device owner remotely activates or deactivates Lost Mode by sending a locally authenticated, single-use cryptographic SMS (`DMS1`) from any ordinary mobile phone—without requiring internet connectivity, cloud accounts, or backend availability.

---

## Core Architectural Invariants

- **SMS is the exclusive remote control channel** (`ACTIVATE` / `DEACTIVATE`).
- **Zero internet-based device control**: no Firebase Cloud Messaging, no cloud command queues, no remote lock/alarm/camera/microphone endpoints.
- **No mandatory login, registration, onboarding, or personal data collection**: opens immediately to the Home Dashboard. Future authentication is implemented behind disabled feature flags (`AppFeatures.authenticationEnabled = false`).
- **Native offline execution**: SMS reception, HMAC-SHA256 verification, Android `DevicePolicyManager` locking, bundled offline alarms/announcements, and offline GNSS acquisition run in native Kotlin services independently of the Flutter UI.
- **Read-only Recovery Web Portal**: Internet is used exclusively for optional, one-way HTTPS synchronization of authorized Lost Mode coordinates and read-only viewing via an owner-held recovery credential.

---

## Repository Structure

```text
dms/
├── mobile/                # Flutter (Material 3, Riverpod, GoRouter, SQLite) + Native Kotlin Android (ke.co.kkdes.dms)
├── backend/               # NestJS + TypeScript + PostgreSQL + Prisma ORM (one-way sync & read-only portal API)
├── recovery-portal/       # React + TypeScript + Leaflet/OpenStreetMap read-only web portal
├── infrastructure/        # Nginx TLS & Apache VirtualHost reverse proxy configs + TLS scripts
├── documentation/         # Security assessment, OEM compatibility, privacy policy, ToS, deployment & release docs
└── docker-compose.yml     # Production stack: PostgreSQL, NestJS backend, React portal, Nginx TLS proxy
```

---

## Documentation Index

- [Implementation Tracker](documentation/IMPLEMENTATION_TRACKER.md)
- [Security Assessment & Threat Model](documentation/SECURITY_ASSESSMENT.md)
- [Physical Device Compatibility & Acceptance Testing](documentation/PHYSICAL_DEVICE_COMPATIBILITY.md)
- [Installation & Production Deployment Guide](documentation/INSTALLATION_AND_DEPLOYMENT.md)
- [Privacy Policy (Kenya DPA 2019 Aligned)](documentation/PRIVACY_POLICY.md)
- [Terms of Service](documentation/TERMS_OF_SERVICE.md)
- [Production Release Checklist](documentation/PRODUCTION_RELEASE_CHECKLIST.md)
