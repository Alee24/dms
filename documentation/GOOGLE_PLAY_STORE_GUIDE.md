# Google Play Store Publishing Guide — DMS Mulika Mwizi

**App Name:** DMS Mulika Mwizi  
**Application ID (Package Name):** `ke.co.kkdes.dms`  
**Developer:** KK Dynamic Enterprise Solutions Ltd.  
**Backend & Privacy Policy Domain:** `https://mulika.kkdes.co.ke`

---

## Step 1: Create Your Google Play Console Developer Account
1. Go to [Google Play Console](https://play.google.com/console/signup).
2. Register as an **Organization** (recommended for KK Dynamic Enterprise Solutions Ltd. — requires a D-U-N-S number and business verification) or an **Individual** account (note: new personal accounts require **12 testers opted in for 14 consecutive days** in Closed Testing before Production access).
3. Pay the one-time **USD $25** Google Play registration fee and complete identity verification.

---

## Step 2: Generate a Production Upload Keystore (Do This Once & Back It Up!)
Never publish with a debug key. Generate a permanent release upload keystore on your machine:

```bash
keytool -genkey -v \
  -keystore ~/dms-mulika-upload-keystore.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias dms_upload
```

> **CRITICAL:** Back up `~/dms-mulika-upload-keystore.jks` and its passwords in at least two secure offline locations. Never commit the `.jks` or `key.properties` file to GitHub.

Create `mobile/android/key.properties`:
```properties
storePassword=YOUR_STORE_PASSWORD
keyPassword=YOUR_KEY_PASSWORD
keyAlias=dms_upload
storeFile=/Users/alex/dms-mulika-upload-keystore.jks
```

Update `mobile/android/app/build.gradle.kts` to load `key.properties` for `signingConfigs.release` (instead of debug signing).

---

## Step 3: Build the Play Store Android App Bundle (`.aab`)
Google Play requires **`.aab`** (Android App Bundle) rather than `.apk`:

```bash
cd /Users/alex/Desktop/Code/mine/dms/mobile
flutter clean
flutter pub get
flutter build appbundle --release
```

Output bundle path:
`mobile/build/app/outputs/bundle/release/app-release.aab`

For every subsequent update, increment `version:` in `mobile/pubspec.yaml` (e.g., `1.0.0+1` → `1.0.1+2` — the number after `+` is `versionCode` and **must increase every upload**).

---

## Step 4: Host Your Public Privacy Policy & Account Deletion URL
Google Play requires a **live, publicly accessible HTTPS Privacy Policy URL** and an **Account Deletion URL** (because DMS Mulika Mwizi has user accounts).

1. Publish `documentation/PRIVACY_POLICY.md` and `documentation/TERMS_OF_SERVICE.md` on your website/portal (e.g., `https://mulika.kkdes.co.ke/privacy` and `https://mulika.kkdes.co.ke/terms`).
2. Add a simple public page or contact instructions at `https://mulika.kkdes.co.ke/delete-account` explaining how users can request account & payment record deletion.
3. Verify both URLs return HTTP `200 OK` without requiring login.

---

## Step 5: Complete Play Console App Content & Store Listing
In Play Console → **Create App** → **DMS Mulika Mwizi**:

### Store Listing Assets Required
- **App Icon:** `512 × 512 px` PNG (32-bit, transparent or solid, under 1 MB).
- **Feature Graphic:** `1024 × 500 px` PNG/JPG.
- **Phone Screenshots:** At least **4–8 screenshots** (`1080 × 1920` or `1080 × 2400`) showing:
  1. Pre-login onboarding & 4-step overview
  2. Home screen (Arm button + zero-continuous-tracking panel)
  3. Secret Alert Key screen
  4. Loud Alarm selector
  5. Locate map preview
  6. Safe Demo Alert Lock Screen preview
- **Short Description (max 80 chars):**  
  `Trigger a loud phone alarm & recovery alert with your secret word.`
- **Full Description:** Clearly state that DMS Mulika Mwizi is an **alert and immediate-premises recovery aid**, **not a guarantee of recovery**, and does **not** continuously track the user while idle.

### App Content Declarations (Policy → App Content)
- **Privacy Policy:** Paste `https://mulika.kkdes.co.ke/privacy`.
- **App Access (Test Credentials):** Provide a test reviewer email + password (and pre-approve a test license/trial on your backend) so Google reviewers can test BOTH Demo Mode and Armed Live Mode!
- **Data Safety Form:**
  - Declare collected account info (Name, Email/Phone — for Account Management & Fraud Prevention).
  - Declare **Approximate/Precise Location**: Collected **optionally** and **only during active Alert Mode** (User-initiated / Emergency recovery).
  - Confirm **Data is encrypted in transit (HTTPS/TLS)** and **Users can request deletion**.
  - Confirm **No data shared with third parties** and **No advertising SDKs**.
- **Payments Policy Note (Important for M-Pesa!):**
  - Google Play's Payments Policy requires digital features unlocked inside a Play Store app to offer **Google Play Billing** (or User Choice Billing where available in Kenya).
  - If you only use direct M-Pesa STK Push without Google Play Billing, Play Review may reject the submission for *Payments policy*. Before submitting to Play Store, either:
    - Integrate **`in_app_purchase` (Google Play Billing)** as the in-app unlock method (Google Play supports M-Pesa directly inside Play Billing in Kenya!), **OR**
    - Distribute the direct M-Pesa APK outside Play Store (e.g. via `https://mulika.kkdes.co.ke/download`) while using Google Play Billing on the Play Store build.

---

## Step 6: Sensitive Permissions Declarations & Demo Video (MOST IMPORTANT!)
Because **DMS Mulika Mwizi** uses high-risk anti-theft permissions, Google Play requires formal declarations in **Policy → App Content** plus a **short unlisted YouTube demo video** (60–120 seconds, recorded on a real Android phone):

| Permission | Play Console Declaration & Review Guidance |
|---|---|
| `RECEIVE_SMS` | **Critical:** Google strictly limits `RECEIVE_SMS` to default SMS apps or approved **Anti-theft / Device Automation / Physical Safety** exceptions. Select the closest **Anti-theft / Alert** use case and clearly show in your demo video how the user sets a secret alert word and triggers the loud alarm offline via SMS. *(Note: if Play rejects `RECEIVE_SMS`, you can ship a Play-compliant flavor using Notification Listener + Push/FCM while keeping full offline SMS in your direct download APK.)* |
| `ACCESS_BACKGROUND_LOCATION` | Declare **Anti-theft / Lost Device Recovery**. Your video MUST show the **in-app prominent disclosure** (now shown on our Pre-Login Onboarding screen!) BEFORE the runtime location prompt, proving GPS only activates when triggered. |
| `BIND_DEVICE_ADMIN` | Explain that Device Admin is used strictly to lock the screen (`lockNow()`) upon owner-triggered Alert Mode, and show how the user can disable Device Admin cleanly in Settings. |
| `SYSTEM_ALERT_WINDOW` & `USE_FULL_SCREEN_INTENT` | Explain that full-screen alert overlay is needed for urgent anti-theft siren lock screen so the finder sees the return phone number and cannot silence the alarm with volume buttons. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Explain it prevents Android Doze from killing the active emergency siren and Direct Boot restart recovery. |

---

## Step 7: Upload to Internal Testing → Closed Testing → Production
1. **Internal Testing:** Upload `app-release.aab` first, add your own Gmail as a tester, install from the Play Store opt-in link, and test **Pre-login Onboarding → Sign In → Demo Mode → Subscription → Live Alarm → Reboot Recovery**.
2. **Closed Testing (Required for Personal Accounts):** Add at least 12 testers, keep them opted in for 14 continuous days, and address any pre-launch report warnings in Play Console (**Release → Testing → Pre-launch report**).
3. **Production Rollout:** Start with a **staged rollout (20% → 50% → 100%)** and monitor **Android Vitals** for crashes or ANRs.
