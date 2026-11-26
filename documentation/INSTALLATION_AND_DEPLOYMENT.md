# DMS — Dead Man Switch Installation & Deployment Guide

## 1. Prerequisites
- **Mobile Build Machine:** Flutter stable SDK (3.24+), Dart 3.4+, OpenJDK 17, Android SDK API 35 (compileSdk/targetSdk 35, minSdk 29).
- **Backend & Portal Server:** Docker 24+, Docker Compose v2, valid TLS certificates (e.g., Let's Encrypt) for your recovery domain.

---

## 2. Android Release Signing & Build (APK & AAB)

> Never commit production `.jks` keystores or `key.properties` to source control.

1. Generate a production upload keystore outside the repository:
   ```bash
   keytool -genkey -v \
     -keystore ~/secure-keys/dms-release-keystore.jks \
     -keyalg RSA -keysize 4096 -validity 10000 \
     -alias dms-release
   ```
2. Copy `mobile/android/key.properties.example` to `mobile/android/key.properties` and set `storeFile`, `storePassword`, `keyPassword`, and `keyAlias`.
3. Fetch dependencies, verify tests, and build signed release artifacts:
   ```bash
   cd dms/mobile
   flutter pub get
   flutter analyze
   flutter test
   flutter build apk --release
   flutter build appbundle --release
   ```
   Outputs:
   - APK: `mobile/build/app/outputs/flutter-apk/app-release.apk`
   - AAB: `mobile/build/app/outputs/bundle/release/app-release.aab`

---

## 3. Backend, PostgreSQL & Read-Only Recovery Portal Deployment (Docker + Nginx TLS)

1. Configure environment variables:
   ```bash
   cd dms
   cp .env.example .env
   # Edit .env with a strong 32+ character POSTGRES_PASSWORD and your HTTPS CORS_ORIGINS
   ```
2. Provision TLS certificates into `dms/infrastructure/certs/`:
   - Production: place `fullchain.pem` and `privkey.pem` from Let's Encrypt / your CA.
   - Local testing only: run `./infrastructure/scripts/generate-dev-certs.sh`.
3. Launch the stack:
   ```bash
   docker compose up -d --build
   ```
   On startup, the `backend` container automatically runs `npx prisma migrate deploy` against PostgreSQL before listening on port 3000 behind the Nginx TLS proxy.
4. Verify service health:
   ```bash
   curl -fsS https://your-domain/api/v1/health
   ```
   Confirm `"status": "ok"`, `"database": "ok"`, and `"internetRemoteControl": false`.

### Alternative Apache Deployment
If deploying behind Apache HTTP Server instead of Nginx, copy `infrastructure/apache/dms-vhost.conf` into `/etc/apache2/sites-available/`, enable `ssl`, `proxy`, `proxy_http`, `headers`, and `rewrite`, build `recovery-portal` (`npm ci && npm run build`) into `/var/www/dms-recovery-portal`, and proxy `/api/` to `http://127.0.0.1:3000/api/`.
