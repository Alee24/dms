import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  BellOff,
  CheckCircle2,
  Clock,
  Cpu,
  EyeOff,
  FileText,
  Fingerprint,
  KeyRound,
  Lock,
  MapPin,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Power,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useTheme } from '../components/ThemeProvider';

interface Props {
  onNavigate: (path: string) => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    icon: KeyRound,
    title: 'Set Your Secret Alert Key',
    description:
      'Choose any unique word, sentence, or number sequence — no special prefix required. It is saved exclusively on your phone as a one-way salted PBKDF2-HMAC-SHA256 hash inside Android Keystore.',
  },
  {
    step: '02',
    icon: Users,
    title: 'Share With Someone Trusted',
    description:
      'Store a copy of your secret alert key, Recovery Portal ID, and offline backup codes outside the protected phone — with a trusted partner, family member, or password manager.',
  },
  {
    step: '03',
    icon: ShieldCheck,
    title: 'Arm Protection & Test in Demo Mode',
    description:
      'Once subscribed, tap Arm Protection. While idle, zero GPS tracking runs — only the lightweight local listener stays ready. Use Safe Demo Mode anytime to preview the siren without triggering an incident.',
  },
  {
    step: '04',
    icon: Volume2,
    title: 'Trigger Instantly From Any Phone',
    description:
      'If your phone goes missing, send your exact secret alert word by SMS from any phone. Instantly the loud siren blasts, volume keys lock, the alert screen takes over, and GPS begins updating the Recovery Portal.',
  },
];

const LOCK_MECHANISMS = [
  {
    icon: Volume2,
    title: 'Maximum-Volume Siren & Camera Flash Strobe',
    detail:
      'Overrides silent and vibrate modes to blast maximum-volume audio while flashing the rear camera torch on and off so you can hear and spot the phone immediately.',
  },
  {
    icon: VolumeX,
    title: 'Volume Buttons Disabled',
    detail:
      'Hardware volume-down and volume-up buttons are intercepted while Alert Mode is active. Pressing volume keys cannot silence or soften the alarm.',
  },
  {
    icon: Lock,
    title: 'Instant Device Admin Lock & Overlay',
    detail:
      'Locks the Android screen immediately via Device Administrator and pins a persistent full-screen Alert Lock Screen over all apps to prevent casual dismissal.',
  },
  {
    icon: RefreshCw,
    title: 'Survives Restarts (Direct Boot)',
    detail:
      'If someone forces a restart or powers the phone off and back on, Android Direct Boot automatically restarts the loud siren and alert screen before the phone is even unlocked.',
  },
];

const ONLY_STOP_CONDITIONS = [
  {
    icon: Fingerprint,
    accent: 'text-successGreen border-emerald-500/30 bg-emerald-500/10',
    title: '1. Rightful Owner Unlocks the Phone',
    detail:
      'The alert stops cleanly when you authenticate with your phone biometrics (fingerprint / face), unlock your device screen lock, or enter your saved Secret Alert Key / Local Recovery PIN / offline backup code.',
  },
  {
    icon: Power,
    accent: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
    title: '2. Device Is Physically Destroyed or Fully Drained',
    detail:
      'Physical hardware destruction or complete battery depletion halts execution — however, if the battery is later recharged and the phone turns back on, Direct Boot immediately resumes the alarm.',
  },
  {
    icon: Cpu,
    accent: 'text-red-400 border-red-500/30 bg-red-500/10',
    title: '3. Operating System Wipe / Software Reinstall',
    detail:
      'A full hardware-level factory reset or operating system reflash removes all user-installed Android software. No standard Android app can survive an OS reinstall.',
  },
];

const BEST_PRACTICES = [
  {
    icon: Clock,
    title: 'Trigger Immediately While Still on the Premises',
    body: 'DMS Mulika Mwizi is most effective within seconds or minutes of realizing your phone is missing — in a room, office, matatu, or event — so you can hear the siren and spot the flashing camera strobe. If stolen for days, rely on live GPS and front-camera recovery photos at mulika.kkdes.co.ke/recovery.',
  },
  {
    icon: MessageSquare,
    title: 'Pick an Unpredictable Secret Alert Word',
    body: 'Avoid common words like "hello", "call me", or "locate". Choose a clever phrase or number sequence nobody could ever text you accidentally, so you never disturb the peace in public.',
  },
  {
    icon: KeyRound,
    title: 'Keep Your Key & Portal Credential Off-Device',
    body: 'If your phone is taken, you cannot read notes stored on it. Give your secret alert word and Recovery Portal credential to a trusted person so they can trigger the SMS and open the live map from any browser.',
  },
  {
    icon: BatteryCharging,
    title: 'Complete All Permissions & Run Demo Mode First',
    body: 'Grant SMS, Location, Device Admin, Overlay, and Unrestricted Battery permissions during setup, then run Safe Demo Mode so you are 100% confident everything fires smoothly before an actual emergency.',
  },
  {
    icon: MapPin,
    title: 'Enroll in the Read-Only Recovery Portal',
    body: 'Link your phone under Locate in the app so that once an alert triggers, live GPS coordinates, accuracy radius, and battery status stream over HTTPS to mulika.kkdes.co.ke/recovery.',
  },
  {
    icon: ShieldAlert,
    title: 'Treat It as Recovery Assistance — Not a Guarantee',
    body: 'Act quickly and involve security or local authorities when safe. Never put yourself in physical danger to confront a thief; use the siren and GPS coordinates responsibly.',
  },
];

const PERMISSIONS_PREVIEW = [
  { label: 'SMS Listener', desc: 'Checks incoming texts in memory for your hashed secret alert word only.' },
  { label: 'Location (Alert-Only)', desc: 'Inactive while idle; activates strictly during active Alert Mode.' },
  { label: 'Device Admin & Overlay', desc: 'Locks the screen and holds the alert overlay with volume keys blocked.' },
  { label: 'Unrestricted Battery', desc: 'Keeps the alarm running reliably and resumes across restarts (Direct Boot).' },
];

export const LandingPage: React.FC<Props> = ({ onNavigate }) => {
  const { theme, setTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { href: '#how-it-works', label: 'How It Works' },
    { href: '#activate-deactivate', label: 'Activate & Deactivate' },
    { href: '#lock-persistence', label: 'Lock & Persistence' },
    { href: '#best-practices', label: 'Recovery Best Practices' },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Navigation Bar */}
      <header className="glass-topbar sticky top-0 z-40">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <img src="/logo.png" alt="DMS Mulika Mwizi" className="h-9 w-9 rounded-lg object-contain" />
            <div>
              <p className="text-sm font-bold leading-tight tracking-tight">DMS Mulika Mwizi</p>
              <p className="text-[11px] text-muted">KK Dynamic Enterprise Solutions Ltd.</p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-5 text-xs font-medium text-muted lg:flex">
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} className="transition hover:text-sky-400">
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="transition hover:text-sky-400"
            >
              Privacy Policy
            </button>
          </nav>

          {/* Actions + Theme Switcher */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/recovery')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <MapPin className="h-3.5 w-3.5" />
              Recovery Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 px-3 py-2 text-xs font-medium hover:bg-white/5"
            >
              <Lock className="h-3.5 w-3.5" />
              Admin
            </button>

            <div className="flex items-center rounded-lg border border-slate-500/20 p-0.5">
              {(
                [
                  ['dark', Moon],
                  ['light', Sun],
                  ['system', Monitor],
                ] as const
              ).map(([m, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTheme(m)}
                  title={`Theme: ${m}`}
                  className={`rounded-md p-1.5 ${
                    theme === m ? 'bg-primary text-white' : 'text-muted hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="inline-flex rounded-lg border border-slate-500/20 p-2 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-500/15 px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-2 text-xs font-medium">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-muted hover:bg-white/5 hover:text-sky-400"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/privacy');
                }}
                className="rounded-lg px-3 py-2 text-left text-muted hover:bg-white/5 hover:text-sky-400"
              >
                Privacy Policy &amp; Terms
              </button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('/recovery');
                  }}
                  className="rounded-lg bg-primary py-2.5 text-center font-semibold text-white"
                >
                  Recovery Portal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('/admin');
                  }}
                  className="rounded-lg border border-slate-500/25 py-2.5 text-center font-medium"
                >
                  Admin Login
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-12 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Android Emergency Alert &amp; Device Recovery Assistance
              </div>
              <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[2.65rem]">
                Reclaim your missing phone immediately — before it leaves the premises.
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
                <strong className="text-[var(--text-primary)]">DMS Mulika Mwizi</strong> stays silent and private with{' '}
                <strong className="text-[var(--text-primary)]">zero continuous GPS tracking</strong> while idle. The moment
                your secret alert word arrives by SMS from any phone, it blasts a maximum-volume siren, disables hardware
                volume keys, locks the screen, survives restarts, and transmits live GPS coordinates to your private
                Recovery Portal.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/recovery')}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-blue-500"
                >
                  <MapPin className="h-4 w-4" />
                  Open Owner Recovery Portal
                  <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-500/30 px-5 py-3 text-sm font-medium hover:bg-white/5"
                >
                  See How It Works
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/privacy')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-sky-400 hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Privacy Policy &amp; Terms
                </button>
              </div>
            </div>

            {/* Right Status Summary Panel */}
            <div className="lg:col-span-5">
              <div className="glass-card p-6 shadow-2xl">
                <div className="mb-4 flex items-center justify-between border-b border-slate-500/20 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <Smartphone className="h-5 w-5 text-sky-400" />
                    <div>
                      <p className="text-sm font-semibold">Privacy-First Trigger Architecture</p>
                      <p className="text-[11px] text-muted">Offline SMS control &bull; Read-only web portal</p>
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-successGreen">
                    Standby Safe
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex items-start gap-3 rounded-xl border border-slate-500/15 bg-slate-900/25 p-3">
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                    <div>
                      <p className="font-semibold">Zero Continuous Background Tracking</p>
                      <p className="mt-0.5 text-muted">
                        GPS, siren, and uploads stay completely off until your authenticated secret alert word arrives.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-slate-500/15 bg-slate-900/25 p-3">
                    <VolumeX className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                    <div>
                      <p className="font-semibold">Cannot Be Silenced With Volume Keys or Reboots</p>
                      <p className="mt-0.5 text-muted">
                        Direct Boot restarts the alarm automatically until owner unlock, hardware destruction, or OS wipe.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-xl border border-slate-500/15 bg-slate-900/25 p-3">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-successGreen" />
                    <div>
                      <p className="font-semibold">Strict Portal Isolation</p>
                      <p className="mt-0.5 text-muted">
                        The web portal at <code className="font-mono">mulika.kkdes.co.ke</code> only displays authorized recovery data and never remotely triggers or stops your device.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1: HOW THE APP WORKS */}
        <section id="how-it-works" className="border-t border-slate-500/15 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">How DMS Mulika Mwizi Works</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight">Four simple steps from setup to emergency response</h2>
              <p className="mt-2 text-sm text-muted">
                Designed for speed and transparency: only the lightweight trigger listener runs in standby, keeping battery usage low and your daily privacy intact.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map(({ step, icon: Icon, title, description }) => (
                <div key={step} className="glass-card flex flex-col p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-sky-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-xs font-bold text-muted">STEP {step}</span>
                  </div>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 2: HOW TO ACTIVATE & DEACTIVATE */}
        <section id="activate-deactivate" className="border-t border-slate-500/15 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">Operational Guide</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight">How to activate and deactivate DMS Mulika Mwizi</h2>
              <p className="mt-2 text-sm text-muted">
                SMS remains the exclusive remote activation channel — no internet connection is required to trigger your phone&apos;s alarm.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* ACTIVATE */}
              <div className="glass-card p-6">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-500/30 bg-red-500/15 text-red-400">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Activating Protection &amp; Triggering an Alert</h3>
                    <p className="text-xs text-muted">Arming the app and firing the emergency siren</p>
                  </div>
                </div>

                <ol className="space-y-3 text-xs leading-relaxed text-muted">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/20 font-mono text-[11px] font-bold text-sky-400">
                      1
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Arm the App After Subscribing:</strong> Sign in on your phone, complete your subscription, grant the required Android permissions, and toggle <strong>Arm Protection</strong> on the home dashboard.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/20 font-mono text-[11px] font-bold text-sky-400">
                      2
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Send Your Secret Alert Word via SMS:</strong> If your phone goes missing, text your exact secret alert word, sentence, or number sequence to your phone number from <strong>any other phone</strong> (works completely offline without data or Wi-Fi).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/20 font-mono text-[11px] font-bold text-sky-400">
                      3
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Optional Notification Channels:</strong> Active subscribers who explicitly enable WhatsApp or Email notification triggers can also fire the alert through those channels when the phone has internet access.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/20 font-mono text-[11px] font-bold text-sky-400">
                      4
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Monitor Live Recovery Coordinates:</strong> Open{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/recovery')}
                        className="font-semibold text-sky-400 underline"
                      >
                        mulika.kkdes.co.ke/recovery
                      </button>{' '}
                      with your App Device ID and Recovery Credential to view live GPS fixes and battery status.
                    </span>
                  </li>
                </ol>
              </div>

              {/* DEACTIVATE */}
              <div className="glass-card p-6">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-successGreen">
                    <BellOff className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Deactivating an Active Alert or Pausing Protection</h3>
                    <p className="text-xs text-muted">How the rightful owner silences the siren or disarms standby</p>
                  </div>
                </div>

                <ol className="space-y-3 text-xs leading-relaxed text-muted">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-mono text-[11px] font-bold text-successGreen">
                      1
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Stop an Active Siren — Biometrics or Screen Unlock:</strong> Once you recover your phone, authenticate with your registered <strong>fingerprint / face unlock</strong> or your <strong>Android device PIN / pattern / password</strong> to verify ownership and stop the alarm immediately.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-mono text-[11px] font-bold text-successGreen">
                      2
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Stop an Active Siren — Alert Key or Recovery PIN:</strong> Alternatively, enter your configured <strong>Secret Alert Key</strong>, <strong>Local Recovery PIN</strong>, or a one-time <strong>offline backup code</strong> directly on the Alert Lock Screen.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-mono text-[11px] font-bold text-successGreen">
                      3
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Temporarily Disarm Standby Protection:</strong> Lending your phone or taking it for repair? Open DMS Mulika Mwizi and tap <strong>Disarm / Deactivate</strong> on the home screen to pause the trigger listener until you re-arm it.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-mono text-[11px] font-bold text-successGreen">
                      4
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">No Remote Web Deactivation:</strong> For security, the web portal never sends remote unlock or silence commands — only the legitimate owner physically holding the device can stop an active alert.
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: HOW THE APP LOCKS & CANNOT STOP */}
        <section id="lock-persistence" className="border-t border-slate-500/15 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-3xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-red-400">Locking &amp; Persistence Architecture</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight">
                How the app locks down and why the alarm cannot be stopped easily
              </h2>
              <p className="mt-2 text-sm text-muted">
                Once triggered, DMS Mulika Mwizi enters hardened Alert Mode. Turning the volume down, switching apps, or restarting the phone will not silence the siren.
              </p>
            </div>

            {/* 4 Lock Mechanisms */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {LOCK_MECHANISMS.map(({ icon: Icon, title, detail }) => (
                <div key={title} className="glass-card border-red-500/20 p-5">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{detail}</p>
                </div>
              ))}
            </div>

            {/* The Only 3 Ways It Stops */}
            <div className="glass-card mt-6 p-6">
              <div className="mb-4 flex flex-col justify-between gap-2 border-b border-slate-500/20 pb-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-bold">The Alarm Keeps Running Until One of Three Things Happens</h3>
                  <p className="mt-0.5 text-xs text-muted">
                    Full transparency on what stops Alert Mode — and Android&apos;s real-world technical boundaries.
                  </p>
                </div>
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-sky-400">
                  Emergency calls (112 / 999 / 911) always allowed
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {ONLY_STOP_CONDITIONS.map(({ icon: Icon, accent, title, detail }) => (
                  <div key={title} className="rounded-xl border border-slate-500/20 bg-slate-900/25 p-4">
                    <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border ${accent}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <h4 className="text-sm font-semibold">{title}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">{detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: BEST PRACTICES TO RECOVER YOUR PHONE */}
        <section id="best-practices" className="border-t border-slate-500/15 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-successGreen">Recovery Playbook</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight">Best practices to recover your phone fast</h2>
              <p className="mt-2 text-sm text-muted">
                Preparation and reaction speed make all the difference. Follow these practical guidelines before and during an incident.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BEST_PRACTICES.map(({ icon: Icon, title, body }) => (
                <div key={title} className="glass-card p-5">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-sky-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>

            {/* Honest Scope & Disclaimer Banner */}
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs leading-relaxed">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Important Recovery Disclaimer
                </p>
                <p className="mt-1 text-muted">
                  <strong>DMS Mulika Mwizi</strong> is strictly an alert and recovery assistance tool and{' '}
                  <strong>must not be taken as a guarantee that your phone will be recovered</strong>. It works best when
                  triggered immediately while the device is still within or near the premises, powered on, and able to receive
                  SMS. Always review our{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/terms')}
                    className="font-semibold text-amber-300 underline"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/privacy')}
                    className="font-semibold text-amber-300 underline"
                  >
                    Privacy Policy
                  </button>
                  .
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: PERMISSIONS & PRIVACY TRANSPARENCY */}
        <section className="border-t border-slate-500/15 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="glass-card p-6 sm:p-8">
              <div className="grid items-center gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                    Full Transparency Before You Install
                  </p>
                  <h2 className="mt-1.5 text-xl font-bold tracking-tight">
                    Every Android permission explained clearly
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    DMS Mulika Mwizi never reads unrelated messages, contacts, call logs, photos, or browser history. Every
                    permission serves a single documented anti-theft purpose compliant with Kenya&apos;s Data Protection Act,
                    2019.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('/privacy')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Read Full Privacy Policy
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/terms')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 px-4 py-2 text-xs font-medium hover:bg-white/5"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Terms of Service
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/delete-account')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 px-4 py-2 text-xs font-medium hover:bg-white/5"
                    >
                      Account Deletion
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
                  {PERMISSIONS_PREVIEW.map((perm) => (
                    <div key={perm.label} className="rounded-xl border border-slate-500/20 bg-slate-900/25 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-successGreen" />
                        {perm.label}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">{perm.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-500/15 py-8 text-xs text-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="DMS Mulika Mwizi" className="h-7 w-7 rounded object-contain" />
            <div>
              <p className="font-semibold text-[var(--text-primary)]">DMS Mulika Mwizi</p>
              <p className="text-[11px] text-muted">
                &copy; {new Date().getFullYear()} KK Dynamic Enterprise Solutions Ltd. &bull; Nairobi, Kenya
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button type="button" onClick={() => onNavigate('/recovery')} className="hover:text-sky-400">
              Owner Recovery Portal
            </button>
            <button type="button" onClick={() => onNavigate('/admin')} className="hover:text-sky-400">
              Administrator Console
            </button>
            <button type="button" onClick={() => onNavigate('/privacy')} className="hover:text-sky-400">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigate('/terms')} className="hover:text-sky-400">
              Terms of Service
            </button>
            <button type="button" onClick={() => onNavigate('/delete-account')} className="hover:text-sky-400">
              Account Deletion
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
