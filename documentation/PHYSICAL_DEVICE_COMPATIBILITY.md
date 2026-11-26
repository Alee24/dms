# Physical Device Compatibility Report & Acceptance Test Protocol

**Target Range:** Android 10 (API 29) through Android 15 (API 35)  
**Verification Status:** **Requires physical device verification** — no physical Android handsets are attached to the build host. No untested check is marked as passed.

---

## 1. OEM Compatibility & Background Execution Matrix

Android OEMs enforce different background execution, autostart, and battery optimization policies. DMS detects the device manufacturer at runtime and surfaces tailored setup guidance inside the **Capabilities** screen.

| Manufacturer / OS | Known Platform Constraints | DMS Guidance & Mitigation | Physical Verification |
|---|---|---|---|
| **Google Pixel (Stock Android)** | Standard Doze & App Standby; Android 14+ foreground service type enforcement | Declares `location\|mediaPlayback` FGS types; request Unrestricted battery mode. | Requires physical device verification |
| **Samsung One UI** | "Deep sleeping apps" can freeze receivers and background services | Add DMS to *Battery > Background usage limits > Never sleeping apps*. | Requires physical device verification |
| **Xiaomi HyperOS / MIUI** | Blocks background auto-start and broadcast wakeups by default | Enable *Autostart* and set *Battery saver > No restrictions* for DMS. | Requires physical device verification |
| **Oppo ColorOS / OnePlus** | Aggressive background process killing when screen turns off | Enable *Allow background activity* and *Allow auto-launch* in App Info. | Requires physical device verification |
| **Tecno HiOS / Infinix XOS** | Phone Master auto-start manager restricts boot and SMS receivers | Whitelist DMS in *Phone Master > Auto-start* and exclude from Battery Optimization. | Requires physical device verification |
| **Vivo Funtouch OS** | Restricts high background power consumption by default | Enable *Allow high background power usage* for DMS in Battery settings. | Requires physical device verification |
| **Motorola Android** | Adaptive Battery throttling | Set DMS battery usage to *Unrestricted*. | Requires physical device verification |

### Documented Android Platform Limitations
1. **Shutdown / Forced Restart:** Ordinary Android applications cannot block hardware power-button forced restarts or battery depletion.
2. **Factory Reset:** Hardware recovery-mode resets cannot be blocked by an unmanaged consumer app (only Android Enterprise Device Owner can restrict Settings-menu factory reset).
3. **Force Stop:** If a user manually taps *Force Stop* in Android Settings, Android suspends broadcast receivers until the app is manually launched again.
4. **Google Play SMS Policy:** Distribution via Google Play requires completing the Permissions Declaration Form for `RECEIVE_SMS` (or distributing via direct signed APK / enterprise MDM channel if Play policy restricts anti-theft SMS receivers).

---

## 2. Mandatory Physical Device Acceptance Test Plan (Tests A–F)

Execute each test on target physical devices and record observed results prior to production sign-off:

- **Test A (Fresh Installation Offline):** Install signed APK with Wi-Fi and mobile data OFF. Confirm immediate Home Dashboard launch (no login, no registration), navigate all 5 tabs, generate SMS sheet + Recovery PIN, grant permissions, run controlled tests. *Status: Requires physical device verification.*
- **Test B (Offline SMS Activation):** Disable Wi-Fi & mobile data while keeping cellular SIM active. Send an unused `DMS1 ACTIVATE ...` SMS from a second phone without DMS installed. Verify Lost Mode state, `lockNow()`, bundled offline alarm + voice announcement, GNSS fix capture, and encrypted local queue storage. *Status: Requires physical device verification.*
- **Test C (Location Synchronization):** Restore Wi-Fi/mobile data on an enrolled device after offline Lost Mode capture. Verify automatic `LocationSyncWorker` batch upload, duplicate prevention, accurate timestamps, and read-only Recovery Portal map display. *Status: Requires physical device verification.*
- **Test D (Offline SMS Deactivation):** Disable internet again. Send an unused `DMS1 DEACTIVATE ...` SMS. Verify alarm, voice, and GPS stop immediately, state transitions to Recovered/Protection Ready, and original Android lock PIN/pattern remains intact. *Status: Requires physical device verification.*
- **Test E (Security Negative Tests):** Send malformed, expired, replayed, and wrong-MAC SMS commands; test 5+ wrong Recovery PIN attempts; test unauthorized and cross-device portal access; revoke SMS/Location permissions and confirm status degrades accurately. *Status: Requires physical device verification.*
- **Test F (Resilience):** Test device reboot during active Lost Mode (Direct Boot & post-unlock restore), screen-off operation, low battery (<15% conservation scaling), SIM removal + local PIN/backup-code recovery, and backend outage. *Status: Requires physical device verification.*
