import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  BellOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  EyeOff,
  FileText,
  Fingerprint,
  Flashlight,
  Gift,
  KeyRound,
  Lock,
  MapPin,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Power,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Ticket,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { useTheme } from '../components/ThemeProvider';

interface Props {
  onNavigate: (path: string) => void;
}

interface PublicBillingConfig {
  feeKes: number;
  feeUsd: number;
  defaultTrialDays: number;
  mpesaStkConfigured?: boolean;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

const CORE_FEATURES = [
  {
    icon: MessageSquare,
    accent: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-sky-400',
    title: 'Offline Secret-Word SMS Trigger',
    description:
      'Works without Wi-Fi or mobile data. Text your custom secret alert word, phrase, or number from any phone to fire Alert Mode immediately. Stored locally as a salted PBKDF2-HMAC-SHA256 hash inside Android Keystore.',
  },
  {
    icon: Flashlight,
    accent: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
    title: 'Max-Volume Siren & Camera Flash Strobe',
    description:
      'Overrides silent and vibrate modes to blast a piercing siren while rapidly strobing the rear camera flashlight so you can hear and visually locate your phone in a room, crowd, office, or matatu.',
  },
  {
    icon: Camera,
    accent: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
    title: 'Automatic Front-Camera Thief Photos',
    description:
      'Captures front-camera photos the moment Alert Mode triggers and routinely whenever movement or screen interaction is detected, automatically syncing recovery evidence to your private Recovery Portal.',
  },
  {
    icon: VolumeX,
    accent: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400',
    title: 'Hardened Lockdown & Volume-Key Block',
    description:
      'Locks Android via Device Administrator, pins a persistent full-screen Alert Lock Screen over all apps, disables hardware volume buttons, and enforces maximum alarm volume continuously.',
  },
  {
    icon: RefreshCw,
    accent: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
    title: 'Survives Restarts (Direct Boot)',
    description:
      'If a thief powers off or restarts the phone, Android Direct Boot reloads DMS Mulika Mwizi immediately at boot and resumes the loud siren, flash strobe, and lock screen before unlock.',
  },
  {
    icon: MapPin,
    accent: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    title: 'Alert-Only Live GPS & Recovery Portal',
    description:
      'Zero background GPS tracking while idle. Only when an alert is active does the phone stream live GPS coordinates, accuracy radius, battery level, and captured photos to mulika.kkdes.co.ke/recovery.',
  },
  {
    icon: Fingerprint,
    accent: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-400',
    title: 'Password-Locked Live Mode & Biometrics',
    description:
      'Disarming Live Protection Mode requires your account password. Stopping an active alarm requires your fingerprint/face biometrics, screen lock, Secret Alert Key, or Local Recovery PIN.',
  },
  {
    icon: Wifi,
    accent: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
    title: 'Offline Evidence Queue & Smart Sync',
    description:
      'Even if the phone loses internet briefly, GPS fixes and recovery photos queue safely on-device and upload automatically over HTTPS the moment mobile data or Wi-Fi reconnects.',
  },
  {
    icon: Radio,
    accent: 'bg-teal-50 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400',
    title: 'Safe Demo Mode & Optional Channels',
    description:
      'Preview the siren and strobe safely for 15 seconds anytime with Safe Demo Mode. Subscribers can also opt into WhatsApp or Email notification triggers alongside the always-on offline SMS trigger.',
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    icon: KeyRound,
    title: 'Set Your Secret Alert Key',
    description:
      'Create an unpredictable word, phrase, or number sequence. It is hashed locally in Android Keystore and never uploaded to our servers in plaintext.',
  },
  {
    step: '02',
    icon: Users,
    title: 'Share With Someone Trusted',
    description:
      'Save a copy of your Secret Alert Key and Recovery Portal credentials off-device — with a spouse, close family member, or secure password manager.',
  },
  {
    step: '03',
    icon: ShieldCheck,
    title: 'Arm Live Protection',
    description:
      'Activate your one-time license (via M-Pesa, Coupon, or Free Trial), complete permissions, test Safe Demo Mode, and arm Live Mode. Zero GPS runs while idle.',
  },
  {
    step: '04',
    icon: Volume2,
    title: 'Trigger Instantly From Any Phone',
    description:
      'Text your exact Secret Alert Key to your missing phone from any handset. Siren, flash strobe, screen lock, front-camera capture, and live GPS fire in seconds.',
  },
];

const APP_SCREENS = [
  {
    image: '/screenshots/home-armed.png',
    badge: 'Live Protection',
    title: 'Armed Home Dashboard',
    caption: 'Clear armed status, subscription tier, recovery portal link, and password-protected disarming.',
  },
  {
    image: '/screenshots/alert-lock.png',
    badge: 'Alert Mode',
    title: 'Hardened Alert Lock Screen',
    caption: 'Full-screen lock overlay with max-volume siren, strobe flash, blocked volume keys, and biometric/PIN unlock.',
  },
  {
    image: '/screenshots/mpesa-payment.png',
    badge: 'Instant Activation',
    title: 'M-Pesa, Coupons & Free Trial',
    caption: 'Enter your M-Pesa number for automatic activation, redeem a free access coupon, or request a trial.',
  },
  {
    image: '/screenshots/locate-portal.png',
    badge: 'Live Recovery',
    title: 'Locate & Recovery Portal',
    caption: 'Link your phone to view live GPS trail, battery telemetry, and captured thief photos in any browser.',
  },
];

const LOCK_MECHANISMS = [
  {
    icon: Volume2,
    title: 'Max-Volume Siren & Flash Strobe',
    detail:
      'Overrides silent and vibrate modes while rapidly strobing the rear camera LED so bystanders and owners spot the phone immediately.',
  },
  {
    icon: VolumeX,
    title: 'Hardware Volume Buttons Blocked',
    detail:
      'Pressing Volume Down or Volume Up is intercepted while Alert Mode is active — the alarm cannot be muted or turned down.',
  },
  {
    icon: Lock,
    title: 'Device Admin Lock & Overlay Shield',
    detail:
      'Immediately locks the screen via Android Device Administrator and pins a persistent overlay window over all apps.',
  },
  {
    icon: RefreshCw,
    title: 'Direct Boot Restart Persistence',
    detail:
      'Restarting the phone does not stop the alarm. Direct Boot automatically reloads the siren, strobe, and lock screen before unlock.',
  },
];

const ONLY_STOP_CONDITIONS = [
  {
    icon: Fingerprint,
    accent: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/30',
    title: '1. Rightful Owner Unlocks the Phone',
    detail:
      'Stops cleanly when you verify with fingerprint/face biometrics, unlock your device screen lock, or enter your Secret Alert Key, Local Recovery PIN, or offline backup code.',
  },
  {
    icon: Power,
    accent: 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-500/10 dark:border-amber-500/30',
    title: '2. Device Is Physically Destroyed or Drained',
    detail:
      'Complete battery drain or hardware destruction halts power — however, if recharged and powered back on later, Direct Boot immediately resumes Alert Mode.',
  },
  {
    icon: Cpu,
    accent: 'text-red-700 bg-red-50 border-red-200 dark:text-red-400 dark:bg-red-500/10 dark:border-red-500/30',
    title: '3. Full OS Wipe / Software Reinstall',
    detail:
      'A hardware-level factory reset or firmware reflash removes all installed user apps. No standard Android application can survive an OS reinstall.',
  },
];

const BEST_PRACTICES = [
  {
    icon: Clock,
    title: 'Trigger Immediately While Still Nearby',
    body: 'DMS Mulika Mwizi is most effective the moment you realize your phone is missing — in a room, matatu, office, or event — so you can follow the loud siren and flashing camera light right away. If stolen for days, use live GPS and front-camera photos on the Recovery Portal.',
  },
  {
    icon: MessageSquare,
    title: 'Use a Unique, Unpredictable Alert Word',
    body: 'Avoid everyday words like "hello", "help", or "call me". Pick a memorable phrase or number sequence nobody would ever text you by accident.',
  },
  {
    icon: KeyRound,
    title: 'Keep Keys & Portal Credentials Off-Device',
    body: 'If your phone is gone, you cannot read notes saved inside it. Share your Secret Alert Key and Recovery Portal ID with a trusted person so they can trigger SMS and track live coordinates immediately.',
  },
  {
    icon: BatteryCharging,
    title: 'Grant All Permissions & Test Demo Mode',
    body: 'Enable SMS, Location, Camera, Device Admin, Overlay, and Unrestricted Battery permissions during setup, then run Safe Demo Mode to confirm everything works before an emergency.',
  },
  {
    icon: MapPin,
    title: 'Enroll in the Read-Only Recovery Portal',
    body: 'Connect your device inside the Locate tab so live GPS locations, battery percentage, and front-camera photos stream securely to mulika.kkdes.co.ke/recovery during an alert.',
  },
  {
    icon: ShieldAlert,
    title: 'Prioritize Personal Safety',
    body: 'Treat DMS Mulika Mwizi as recovery assistance — not a guarantee. Never put yourself in physical danger confronting a thief; involve premises security or local police when safe.',
  },
];

const PERMISSIONS_PREVIEW = [
  {
    label: 'SMS Listener',
    desc: 'Checks incoming texts strictly in memory against your hashed Secret Alert Key. Never reads or uploads personal messages.',
  },
  {
    label: 'Location (Alert-Only)',
    desc: 'Completely inactive while idle. Turns on solely during active Alert Mode to stream recovery fixes.',
  },
  {
    label: 'Camera & Flashlight',
    desc: 'Drives the rear flash strobe and front-camera movement evidence capture strictly while an emergency alert is active.',
  },
  {
    label: 'Device Admin, Overlay & Battery',
    desc: 'Locks the phone immediately, pins the alert screen with volume keys disabled, and survives restarts via Direct Boot.',
  },
];

const FAQS = [
  {
    q: 'Does DMS Mulika Mwizi track my location or drain my battery every day?',
    a: 'No. While armed in standby, zero GPS tracking, zero camera capture, and zero background uploads run. Only a lightweight local listener waits for your hashed Secret Alert Key.',
  },
  {
    q: 'Do I need internet or mobile data on my lost phone to trigger the alarm?',
    a: 'No. Standard SMS is the primary trigger channel and works completely offline even if Wi-Fi and mobile data are switched off. When data/Wi-Fi is available, GPS fixes and front-camera photos sync to your Recovery Portal.',
  },
  {
    q: 'Can a thief silence the siren using the volume buttons or by restarting the phone?',
    a: 'No. Hardware volume buttons are blocked while Alert Mode is active, and Android Direct Boot automatically restarts the siren, flash strobe, and lock screen immediately after any reboot.',
  },
  {
    q: 'How much does DMS Mulika Mwizi cost? Are there monthly subscriptions?',
    a: 'There are NO recurring monthly fees. You pay a single one-time lifetime fee via M-Pesa right inside the app (or redeem an admin-issued coupon code / request a free trial period to test first).',
  },
  {
    q: 'How does M-Pesa payment work in the app?',
    a: 'Open Subscription & Payment inside the app, enter your Safaricom M-Pesa phone number, and tap Pay. Confirm the automatic M-Pesa PIN prompt on your phone — your Lifetime Protection activates automatically in seconds.',
  },
  {
    q: 'How do I turn off the alarm once I recover my phone, or delete my account?',
    a: 'Authenticate with your fingerprint/face biometrics, unlock your screen, or enter your Secret Alert Key / Local Recovery PIN. To disarm standby Live Mode, enter your account password. You can also permanently delete your account anytime at mulika.kkdes.co.ke/delete-account.',
  },
];

export const LandingPage: React.FC<Props> = ({ onNavigate }) => {
  const { theme, setTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [pricing, setPricing] = useState<PublicBillingConfig>({
    feeKes: 100,
    feeUsd: 1,
    defaultTrialDays: 30,
    mpesaStkConfigured: true,
  });

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/v1/billing/config`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicBillingConfig | null) => {
        if (!active || !data) return;
        setPricing({
          feeKes: Number(data.feeKes) || 100,
          feeUsd: Number(data.feeUsd) || 1,
          defaultTrialDays: Number(data.defaultTrialDays) || 30,
          mpesaStkConfigured: data.mpesaStkConfigured,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const navLinks = [
    { href: '#features', label: 'Features' },
    { href: '#how-it-works', label: 'How It Works' },
    { href: '#app-preview', label: 'App Preview' },
    { href: '#pricing', label: 'Pricing' },
    { href: '#faq', label: 'FAQ' },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      {/* Sticky Navigation Bar */}
      <header className="glass-topbar sticky top-0 z-40">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src="/logo.png?v=2"
              alt="DMS Mulika Mwizi"
              className="h-10 w-10 rounded-xl object-contain shadow-sm"
            />
            <div>
              <p className="text-sm font-extrabold leading-tight tracking-tight">
                DMS Mulika Mwizi
              </p>
              <p className="text-[11px] text-muted">KK Dynamic Enterprise Solutions Ltd.</p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-5 text-xs font-semibold text-muted lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="transition hover:text-blue-600 dark:hover:text-sky-400"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="transition hover:text-blue-600 dark:hover:text-sky-400"
            >
              Privacy
            </button>
          </nav>

          {/* Actions + Theme Switcher */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/recovery')}
              className="hidden items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:inline-flex"
            >
              <MapPin className="h-3.5 w-3.5" />
              Recovery Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-300 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600/50 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-700/60 md:inline-flex"
            >
              <Lock className="h-3.5 w-3.5" />
              Admin
            </button>

            <div className="flex items-center rounded-lg border border-slate-300/80 bg-white/70 p-0.5 dark:border-slate-600/50 dark:bg-slate-900/60">
              {(
                [
                  ['light', Sun],
                  ['dark', Moon],
                  ['system', Monitor],
                ] as const
              ).map(([m, Icon]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTheme(m)}
                  title={`Theme: ${m}`}
                  aria-label={`Switch to ${m} theme`}
                  className={`rounded-md p-1.5 transition ${
                    theme === m
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-muted hover:text-slate-900 dark:hover:text-white'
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
              className="inline-flex rounded-lg border border-slate-300/80 p-2 dark:border-slate-600/50 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200/80 bg-white/95 px-4 py-4 dark:border-slate-700/60 dark:bg-midnight/95 lg:hidden">
            <div className="flex flex-col gap-1.5 text-xs font-semibold">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-muted hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-white/5 dark:hover:text-sky-400"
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
                className="rounded-lg px-3 py-2 text-left text-muted hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-white/5 dark:hover:text-sky-400"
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
                  className="rounded-lg border border-slate-300 py-2.5 text-center font-semibold dark:border-slate-600"
                >
                  Admin Login
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* ================================================================ */}
        {/* HERO SECTION                                                     */}
        {/* ================================================================ */}
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="lg:col-span-7">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-blue-700 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Android Anti-Theft Siren, Lockdown &amp; Live Recovery
              </div>

              <h1 className="text-3xl font-extrabold leading-[1.14] tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-[2.85rem]">
                Expose and recover your stolen phone{' '}
                <span className="bg-gradient-to-r from-blue-600 to-cyan-500 bg-clip-text text-transparent dark:from-sky-400 dark:to-cyan-300">
                  within seconds
                </span>
                .
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
                <strong className="text-[var(--text-primary)]">DMS Mulika Mwizi</strong> stays
                completely silent with{' '}
                <strong className="text-[var(--text-primary)]">zero daily GPS tracking</strong>.
                The instant you text your secret alert word from any phone, it blasts a max-volume
                siren, strobes the camera flash, snaps front-camera photos on movement, locks the
                screen, survives restarts, and streams live GPS coordinates to your private Recovery
                Portal.
              </p>

              {/* CTA Buttons */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href="#pricing"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700"
                >
                  <Sparkles className="h-4 w-4" />
                  View Pricing — KES {pricing.feeKes} One-Time
                  <ArrowRight className="h-4 w-4" />
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/recovery')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 dark:border-slate-600/60 dark:bg-slate-800/70 dark:text-white dark:hover:bg-slate-800"
                >
                  <MapPin className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                  Owner Recovery Portal
                </button>
              </div>

              {/* Trust Highlights Strip */}
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Offline Trigger', value: 'Works via SMS' },
                  { label: 'Daily Privacy', value: 'Zero Idle GPS' },
                  { label: 'Restart Proof', value: 'Direct Boot' },
                  { label: 'Pricing', value: `KES ${pricing.feeKes} Once` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200/90 bg-white/90 px-3.5 py-2.5 shadow-xs dark:border-slate-700/60 dark:bg-slate-900/50"
                  >
                    <p className="text-[11px] font-medium text-muted">{stat.label}</p>
                    <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white sm:text-sm">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Visual Phone Showcase */}
            <div className="lg:col-span-5">
              <div className="relative mx-auto max-w-[340px]">
                {/* Ambient halo behind phone */}
                <div className="pointer-events-none absolute -inset-4 rounded-[36px] bg-gradient-to-tr from-blue-500/20 via-cyan-400/15 to-emerald-400/20 blur-2xl dark:from-blue-500/25 dark:via-cyan-500/20 dark:to-emerald-500/15" />

                <div className="glass-card relative overflow-hidden p-4 shadow-xl">
                  <div className="mb-3 flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <img
                        src="/logo.png?v=2"
                        alt="DMS Mulika Mwizi"
                        className="h-7 w-7 rounded-lg object-contain"
                      />
                      <div>
                        <p className="text-xs font-bold">DMS Mulika Mwizi</p>
                        <p className="text-[10px] text-muted">Android App &bull; Live Preview</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      Armed &amp; Ready
                    </span>
                  </div>

                  {/* Real App Screenshot */}
                  <div className="mx-auto overflow-hidden rounded-[22px] border-[5px] border-slate-900 bg-slate-950 shadow-lg dark:border-slate-700">
                    <img
                      src="/screenshots/home-armed.png"
                      alt="DMS Mulika Mwizi Home Dashboard showing active protection"
                      className="block w-full object-cover"
                    />
                  </div>

                  {/* Quick Capability Pills */}
                  <div className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[10px] font-semibold">
                    <div className="surface-subtle rounded-lg px-2 py-1.5 text-slate-700 dark:text-slate-200">
                      Flash Strobe
                    </div>
                    <div className="surface-subtle rounded-lg px-2 py-1.5 text-slate-700 dark:text-slate-200">
                      Thief Photos
                    </div>
                    <div className="surface-subtle rounded-lg px-2 py-1.5 text-slate-700 dark:text-slate-200">
                      Volume Lock
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 1: COMPLETE FEATURES                                     */}
        {/* ================================================================ */}
        <section
          id="features"
          className="border-t border-slate-200/80 bg-white/60 py-16 dark:border-slate-800/80 dark:bg-slate-950/20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                Built for Real-World Phone Recovery
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Every defense layer working together
              </h2>
              <p className="mt-2.5 text-sm text-muted">
                From instant sound-and-flash exposure in a crowded room to front-camera movement
                photos and live GPS tracking if the phone leaves the area.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {CORE_FEATURES.map(({ icon: Icon, accent, title, description }) => (
                <div
                  key={title}
                  className="glass-card flex flex-col p-5 transition hover:-translate-y-0.5"
                >
                  <div
                    className={`mb-3.5 flex h-11 w-11 items-center justify-center rounded-xl ${accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 2: HOW IT WORKS + ACTIVATE & DEACTIVATE                  */}
        {/* ================================================================ */}
        <section id="how-it-works" className="border-t border-slate-200/80 py-16 dark:border-slate-800/80">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                How DMS Mulika Mwizi Works
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Four simple steps from setup to instant recovery
              </h2>
              <p className="mt-2 text-sm text-muted">
                Designed for clarity and speed: your phone stays completely private during normal
                daily use and locks down hard the moment you need it.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map(({ step, icon: Icon, title, description }) => (
                <div key={step} className="glass-card flex flex-col p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-primary/20 dark:text-sky-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      STEP {step}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold">{title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{description}</p>
                </div>
              ))}
            </div>

            {/* Activate vs Deactivate Operational Guide */}
            <div id="activate-deactivate" className="mt-10 grid gap-6 lg:grid-cols-2">
              {/* ACTIVATE */}
              <div className="glass-card p-6">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">How to Activate &amp; Trigger</h3>
                    <p className="text-xs text-muted">Arming Live Mode and firing the emergency alarm</p>
                  </div>
                </div>

                <ol className="space-y-3 text-xs leading-relaxed text-muted">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-mono text-[11px] font-bold text-blue-700 dark:bg-primary/20 dark:text-sky-400">
                      1
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Arm Live Mode in the App:</strong>{' '}
                      Sign in once (the app remembers your session), activate your license or trial,
                      grant permissions, and toggle <strong>Arm Protection</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-mono text-[11px] font-bold text-blue-700 dark:bg-primary/20 dark:text-sky-400">
                      2
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Send Your Secret Word via SMS:</strong>{' '}
                      Text your exact Secret Alert Key from <strong>any other phone</strong> to your
                      phone number. Works completely offline without internet or Wi-Fi.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-mono text-[11px] font-bold text-blue-700 dark:bg-primary/20 dark:text-sky-400">
                      3
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Instant Siren, Strobe &amp; Photos:</strong>{' '}
                      The phone blasts max volume, flashes the rear camera LED, locks the screen, and
                      captures front-camera photos whenever moved or touched.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 font-mono text-[11px] font-bold text-blue-700 dark:bg-primary/20 dark:text-sky-400">
                      4
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Track Live Map &amp; Photos:</strong>{' '}
                      Open{' '}
                      <button
                        type="button"
                        onClick={() => onNavigate('/recovery')}
                        className="font-semibold text-blue-600 underline dark:text-sky-400"
                      >
                        mulika.kkdes.co.ke/recovery
                      </button>{' '}
                      from any browser to see live GPS coordinates, battery status, and captured
                      recovery photos.
                    </span>
                  </li>
                </ol>
              </div>

              {/* DEACTIVATE */}
              <div className="glass-card p-6">
                <div className="mb-4 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400">
                    <BellOff className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">How to Deactivate &amp; Disarm</h3>
                    <p className="text-xs text-muted">Only the rightful owner can silence or turn off Live Mode</p>
                  </div>
                </div>

                <ol className="space-y-3 text-xs leading-relaxed text-muted">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">
                      1
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Stop Siren With Biometrics or Screen Lock:</strong>{' '}
                      Once your phone is back in your hands, authenticate with your registered{' '}
                      <strong>fingerprint / face unlock</strong> or Android{' '}
                      <strong>PIN / pattern / password</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">
                      2
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Or Enter Alert Key / Recovery PIN:</strong>{' '}
                      Enter your saved <strong>Secret Alert Key</strong>,{' '}
                      <strong>Local Recovery PIN</strong>, or one-time <strong>offline backup code</strong>{' '}
                      on the Alert Lock Screen.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">
                      3
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Password Required to Disarm Live Mode:</strong>{' '}
                      Turning off Live Protection Mode in the app requires your account password so
                      nobody holding your unlocked phone can silently disable protection.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">
                      4
                    </span>
                    <span>
                      <strong className="text-[var(--text-primary)]">Strict Read-Only Web Portal:</strong>{' '}
                      The web portal never sends remote silence or unlock commands — keeping your
                      device protected against web hijackers.
                    </span>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 3: INSIDE THE APP — REAL SCREENSHOTS                     */}
        {/* ================================================================ */}
        <section
          id="app-preview"
          className="border-t border-slate-200/80 bg-white/60 py-16 dark:border-slate-800/80 dark:bg-slate-950/20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                Inside the Android App
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Clean, fast, and built for high-stress emergencies
              </h2>
              <p className="mt-2.5 text-sm text-muted">
                See exactly what you get inside DMS Mulika Mwizi — from instant arming and M-Pesa
                activation to the hardened full-screen Alert Lock Screen.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {APP_SCREENS.map((item) => (
                <div key={item.title} className="glass-card flex flex-col p-4">
                  <div className="mb-3 overflow-hidden rounded-[20px] border-[4px] border-slate-900 bg-slate-950 shadow-md dark:border-slate-700">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      className="block w-full object-cover"
                    />
                  </div>
                  <span className="w-fit rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
                    {item.badge}
                  </span>
                  <h3 className="mt-2 text-sm font-bold">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{item.caption}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 4: LOCKDOWN & PERSISTENCE ARCHITECTURE                   */}
        {/* ================================================================ */}
        <section id="lock-persistence" className="border-t border-slate-200/80 py-16 dark:border-slate-800/80">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
                Locking &amp; Persistence Architecture
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                How the phone locks down — and why the alarm won&apos;t stop
              </h2>
              <p className="mt-2 text-sm text-muted">
                Once triggered, DMS Mulika Mwizi makes the phone virtually unusable for a thief.
                Lowering volume, pressing Back/Home, or rebooting will not silence the siren.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {LOCK_MECHANISMS.map(({ icon: Icon, title, detail }) => (
                <div
                  key={title}
                  className="glass-card border-red-200/80 p-5 dark:border-red-500/20"
                >
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-bold">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{detail}</p>
                </div>
              ))}
            </div>

            {/* The Only 3 Ways It Stops */}
            <div className="glass-card mt-6 p-6">
              <div className="mb-4 flex flex-col justify-between gap-2 border-b border-slate-200/80 pb-4 dark:border-slate-700/60 sm:flex-row sm:items-center">
                <div>
                  <h3 className="text-base font-bold">
                    The Alarm Keeps Running Until One of Three Things Happens
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    Full honesty about what stops Alert Mode and Android&apos;s technical boundaries.
                  </p>
                </div>
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-300">
                  Emergency calls (112 / 999 / 911) always allowed
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                {ONLY_STOP_CONDITIONS.map(({ icon: Icon, accent, title, detail }) => (
                  <div key={title} className="surface-subtle rounded-xl p-4">
                    <div
                      className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border ${accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <h4 className="text-sm font-bold">{title}</h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">{detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 5: PRICING                                               */}
        {/* ================================================================ */}
        <section
          id="pricing"
          className="border-t border-slate-200/80 bg-white/70 py-16 dark:border-slate-800/80 dark:bg-slate-950/25"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Simple, Honest Pricing
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Pay once. Protect your phone for life.
              </h2>
              <p className="mt-2.5 text-sm text-muted">
                No hidden monthly subscriptions or surprise renewals. Activate instantly inside the
                app with M-Pesa, redeem a free access coupon code, or start with a free trial.
              </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Plan 1: Free Trial */}
              <div className="glass-card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Evaluation
                    </span>
                    <Clock className="h-5 w-5 text-slate-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold">Free Trial Period</h3>
                  <p className="mt-1 text-xs text-muted">
                    Experience full anti-theft protection before committing.
                  </p>
                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold">KES 0</span>
                    <span className="text-xs font-medium text-muted">
                      / {pricing.defaultTrialDays} days
                    </span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-xs text-muted">
                    {[
                      `Full ${pricing.defaultTrialDays}-day trial access once approved`,
                      'Offline Secret-Word SMS trigger & max siren',
                      'Rear camera flash strobe & front-camera photos',
                      'Direct Boot restart persistence & screen lock',
                      'Read-only live GPS Recovery Portal access',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 border-t border-slate-200/80 pt-4 text-xs text-muted dark:border-slate-700/60">
                  Request directly inside the <strong>DMS Mulika Mwizi</strong> Android app under{' '}
                  <strong>Subscription &amp; Payment</strong>.
                </div>
              </div>

              {/* Plan 2: Lifetime License (Featured) */}
              <div className="relative flex flex-col justify-between rounded-2xl border-2 border-primary bg-white p-6 shadow-xl shadow-blue-600/10 dark:bg-surface">
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3.5 py-1 text-[11px] font-bold text-white shadow-sm">
                  MOST POPULAR &bull; ONE-TIME FEE
                </div>
                <div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                      Lifetime License
                    </span>
                    <ShieldCheck className="h-5 w-5 text-primary dark:text-sky-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold">Lifetime Protection</h3>
                  <p className="mt-1 text-xs text-muted">
                    One single payment unlocks permanent protection — never pay monthly again.
                  </p>
                  <div className="mt-5 flex flex-wrap items-baseline gap-2">
                    <span className="text-4xl font-extrabold text-slate-900 dark:text-white">
                      KES {pricing.feeKes}
                    </span>
                    <span className="text-xs font-semibold text-muted">
                      one-time (Kenya) &bull; USD ${pricing.feeUsd.toFixed(2)} Intl.
                    </span>
                  </div>

                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                    <strong>Instant M-Pesa Activation:</strong> Enter your M-Pesa phone number in
                    the app, confirm your PIN, and Lifetime Protection unlocks automatically.
                  </div>

                  <ul className="mt-5 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                    {[
                      'Permanent lifetime license — zero recurring fees',
                      'Offline SMS trigger + optional WhatsApp & Email triggers',
                      'Max-volume siren, flash strobe & blocked volume buttons',
                      'Front-camera thief photo capture on movement & touch',
                      'Direct Boot lockdown that survives device restarts',
                      'Password-protected Live Mode + Biometric/PIN recovery',
                      '24/7 read-only Recovery Portal map & photo gallery',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => onNavigate('/recovery')}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700"
                  >
                    <Smartphone className="h-4 w-4" />
                    Already Installed? Open Recovery Portal
                  </button>
                </div>
              </div>

              {/* Plan 3: Coupons & Group / Fleet Access */}
              <div className="glass-card flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-bold text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                      Coupons &amp; Teams
                    </span>
                    <Gift className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold">Coupons &amp; Bulk Access</h3>
                  <p className="mt-1 text-xs text-muted">
                    Redeemable access codes and bulk lifetime licensing for families, schools, and
                    organizations.
                  </p>
                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold">Redeem Code</span>
                  </div>
                  <ul className="mt-6 space-y-2.5 text-xs text-muted">
                    {[
                      'Redeem administrator-issued coupon codes right inside the app',
                      'Supports both Free Lifetime coupons and Bonus Trial Day coupons',
                      'Bulk lifetime activation for company or family Android fleets',
                      'Dedicated Enterprise Admin Console for authorized recovery teams',
                      'CSV, Excel, and PDF audit & incident reporting',
                    ].map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-6 border-t border-slate-200/80 pt-4 text-xs text-muted dark:border-slate-700/60">
                  Have a coupon? Open <strong>Subscription &amp; Payment</strong> in the app and tap{' '}
                  <strong>Redeem Coupon Code</strong>.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 6: BEST PRACTICES & PERMISSIONS TRANSPARENCY             */}
        {/* ================================================================ */}
        <section id="best-practices" className="border-t border-slate-200/80 py-16 dark:border-slate-800/80">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Recovery Playbook
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Best practices to recover your phone fast
              </h2>
              <p className="mt-2 text-sm text-muted">
                Reaction speed and preparation are everything. Follow these proven habits before and
                during a missing-phone incident.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {BEST_PRACTICES.map(({ icon: Icon, title, body }) => (
                <div key={title} className="glass-card p-5">
                  <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-primary/20 dark:text-sky-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-bold">{title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>

            {/* Permissions & Privacy Box */}
            <div className="glass-card mt-10 p-6 sm:p-8">
              <div className="grid items-center gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                    <EyeOff className="h-3.5 w-3.5" />
                    Privacy-First Permissions
                  </div>
                  <h3 className="mt-1.5 text-xl font-extrabold tracking-tight">
                    Every Android permission explained clearly
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    DMS Mulika Mwizi never reads unrelated messages, contacts, call logs, personal
                    gallery photos, or browsing history. Built to comply with Kenya&apos;s Data
                    Protection Act, 2019.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate('/privacy')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Privacy Policy
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/terms')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Terms of Service
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/delete-account')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800/60 dark:text-slate-200"
                    >
                      Delete My Account
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
                  {PERMISSIONS_PREVIEW.map((perm) => (
                    <div key={perm.label} className="surface-subtle rounded-xl p-4">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        {perm.label}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">{perm.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Honest Scope & Disclaimer Banner */}
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-5 text-xs leading-relaxed dark:border-amber-500/35 dark:bg-amber-500/10">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                  Important Recovery Disclaimer
                </p>
                <p className="mt-1 text-amber-900/90 dark:text-muted">
                  <strong>DMS Mulika Mwizi</strong> is strictly an alert and recovery assistance
                  tool and{' '}
                  <strong>must not be taken as a guarantee that your phone will be recovered</strong>.
                  It works best when triggered immediately while the device is still within or near
                  the premises, powered on, and able to receive SMS. Always review our{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/terms')}
                    className="font-semibold text-amber-800 underline dark:text-amber-300"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/privacy')}
                    className="font-semibold text-amber-800 underline dark:text-amber-300"
                  >
                    Privacy Policy
                  </button>
                  .
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* SECTION 7: FAQ                                                   */}
        {/* ================================================================ */}
        <section
          id="faq"
          className="border-t border-slate-200/80 bg-white/60 py-16 dark:border-slate-800/80 dark:bg-slate-950/20"
        >
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="mb-8 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                Frequently Asked Questions
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Everything you need to know
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="glass-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted transition-transform ${
                          isOpen ? 'rotate-180 text-primary' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-slate-200/70 px-5 py-3.5 text-xs leading-relaxed text-muted dark:border-slate-700/60">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white/80 py-9 text-xs text-muted dark:border-slate-800/80 dark:bg-midnight/80">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png?v=2"
              alt="DMS Mulika Mwizi"
              className="h-9 w-9 rounded-xl object-contain"
            />
            <div>
              <p className="font-bold text-[var(--text-primary)]">DMS Mulika Mwizi</p>
              <p className="text-[11px] text-muted">
                &copy; {new Date().getFullYear()} KK Dynamic Enterprise Solutions Ltd. &bull;
                Nairobi, Kenya
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-medium">
            <button
              type="button"
              onClick={() => onNavigate('/recovery')}
              className="hover:text-blue-600 dark:hover:text-sky-400"
            >
              Owner Recovery Portal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/admin')}
              className="hover:text-blue-600 dark:hover:text-sky-400"
            >
              Administrator Console
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="hover:text-blue-600 dark:hover:text-sky-400"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/terms')}
              className="hover:text-blue-600 dark:hover:text-sky-400"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/delete-account')}
              className="hover:text-blue-600 dark:hover:text-sky-400"
            >
              Delete My Account
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
