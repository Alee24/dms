import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { useTheme } from '../components/ThemeProvider';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export type LegalDocType = 'privacy' | 'terms' | 'delete-account';

interface Props {
  doc: LegalDocType;
  onNavigate: (path: string) => void;
}

const PERMISSIONS_TABLE = [
  {
    name: 'SMS (RECEIVE_SMS)',
    purpose:
      'Runs the lightweight offline trigger listener that checks incoming SMS messages in memory against your salted PBKDF2-HMAC-SHA256 secret alert key hash. Unrelated SMS messages are never read, saved, or uploaded.',
  },
  {
    name: 'Notification Access (BIND_NOTIFICATION_LISTENER_SERVICE)',
    purpose:
      'Optional trigger channel for WhatsApp and email alerts when explicitly enabled by an active subscriber. Unrelated notifications are ignored immediately in memory.',
  },
  {
    name: 'Location (ACCESS_FINE_LOCATION, ACCESS_BACKGROUND_LOCATION)',
    purpose:
      'Stays completely inactive during idle standby. Activates exclusively during active Alert Mode (or when you tap Test GPS Fix) to pinpoint a missing device.',
  },
  {
    name: 'Device Administrator (BIND_DEVICE_ADMIN)',
    purpose:
      'Locks the screen immediately upon receiving an authenticated alert trigger so an unauthorized holder cannot dismiss the siren.',
  },
  {
    name: 'Display Over Apps & Full-Screen Intent',
    purpose:
      'Keeps the Alert Lock Screen visible on top of all apps and intercepts hardware volume buttons until legitimate owner unlock.',
  },
  {
    name: 'Unrestricted Battery Usage',
    purpose:
      'Prevents the OS from silencing the active recovery siren and enables Android Direct Boot persistence across forced restarts.',
  },
  {
    name: 'Camera & Flashlight (CAMERA — Alert Mode Only)',
    purpose:
      'Completely inactive while idle. Exclusively while Alert Mode is active, flashes the rear flashlight on/off and captures front-camera recovery photos on trigger, movement, or screen interaction for upload to your private Recovery Portal.',
  },
  {
    name: 'Microphone (Optional)',
    purpose:
      'Used strictly inside Voice Studio if you voluntarily record a local return-to-owner announcement. Never used for covert recording.',
  },
];

export const LegalPage: React.FC<Props> = ({ doc, onNavigate }) => {
  const { theme, setTheme } = useTheme();
  const [deleteEmail, setDeleteEmail] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleteSuccess(null);

    const emailTrimmed = deleteEmail.trim();
    if (!emailTrimmed || !emailTrimmed.includes('@')) {
      setDeleteError('Please enter a valid registered email address.');
      return;
    }
    if (!deletePassword) {
      setDeleteError('Please enter your account password to verify ownership.');
      return;
    }
    if (!confirmChecked) {
      setDeleteError('Please confirm that you understand account deletion is permanent.');
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/delete-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailTrimmed,
          password: deletePassword,
        }),
      });
      const text = await res.text();
      let payload: { message?: string | string[] } = {};
      try {
        payload = text ? (JSON.parse(text) as { message?: string | string[] }) : {};
      } catch {
        payload = { message: text };
      }
      if (!res.ok) {
        const msg = Array.isArray(payload.message)
          ? payload.message.join(', ')
          : payload.message || `Deletion failed (${res.status})`;
        throw new Error(msg);
      }
      setDeleteEmail('');
      setDeletePassword('');
      setConfirmChecked(false);
      setDeleteSuccess(
        (typeof payload.message === 'string' && payload.message) ||
          'Your DMS Mulika Mwizi account and all associated recovery data have been permanently deleted.',
      );
    } catch (err) {
      setDeleteError((err as Error).message || 'Could not delete account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const tabs: Array<{ id: LegalDocType; path: string; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'privacy', path: '/privacy', label: 'Privacy Policy', icon: ShieldCheck },
    { id: 'terms', path: '/terms', label: 'Terms of Service', icon: FileText },
    { id: 'delete-account', path: '/delete-account', label: 'Account Deletion', icon: Trash2 },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation Bar */}
      <header className="glass-topbar sticky top-0 z-40">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2.5 text-left hover:opacity-90"
            >
              <img src="/logo.png?v=2" alt="DMS Mulika Mwizi" className="h-9 w-9 rounded-lg object-contain" />
              <div>
                <p className="text-sm font-bold leading-tight tracking-tight">DMS Mulika Mwizi</p>
                <p className="text-[11px] text-muted">Legal &amp; Privacy Documentation</p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 px-3 py-1.5 text-xs font-medium hover:bg-white/5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/recovery')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
            >
              Recovery Portal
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
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        {/* Document Switcher */}
        <div className="mb-6 grid grid-cols-3 gap-2 rounded-xl border border-slate-500/20 bg-slate-900/30 p-1 text-xs">
          {tabs.map(({ id, path, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(path)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 font-medium transition ${
                doc === id
                  ? 'bg-primary font-semibold text-white'
                  : 'text-muted hover:bg-white/5'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* PRIVACY POLICY */}
        {doc === 'privacy' && (
          <article className="glass-card space-y-6 p-6 sm:p-8">
            <div className="border-b border-slate-500/20 pb-5">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-sky-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Kenya Data Protection Act, 2019 &amp; Google Play Compliant
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Privacy Policy — DMS Mulika Mwizi</h1>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                <span>Effective Date: November 26, 2026</span>
                <span>Policy Version: 2026.2</span>
                <span>Data Controller: KK Dynamic Enterprise Solutions Ltd.</span>
              </div>
            </div>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">1. Zero Continuous Tracking Commitment</h2>
              <p className="text-sm leading-relaxed text-muted">
                <strong className="text-[var(--text-primary)]">DMS Mulika Mwizi</strong> is engineered with strict privacy by design:
              </p>
              <ul className="space-y-2 text-sm leading-relaxed text-muted">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-successGreen" />
                  <span>
                    <strong className="text-[var(--text-primary)]">No Continuous Background Tracking:</strong> While idle, DMS Mulika Mwizi does <strong>not</strong> continuously track your GPS location, record audio, capture photos, or upload personal data. Only the lightweight local trigger listener checks incoming messages in memory against your hashed secret alert key.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-successGreen" />
                  <span>
                    <strong className="text-[var(--text-primary)]">Trigger-Only Activation:</strong> GPS location, loud alarm siren, vibration, screen lock, and optional Recovery Portal uploads activate <strong>only after your authenticated secret alert word or phrase is received</strong>.
                  </span>
                </li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">2. Information Processed Locally on Your Device</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>
                  <strong className="text-[var(--text-primary)]">Application Device Identifier:</strong> Randomly generated installation ID (<code className="rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-xs">dms_...</code>). DMS Mulika Mwizi does not use IMEI or hardware serial numbers as your identity.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Hashed Security Credentials:</strong> Your secret alert word/sentence/numbers, Local Recovery PIN, and offline backup codes are stored strictly as one-way salted <strong>PBKDF2-HMAC-SHA256</strong> hashes inside Android Keystore — never in plaintext.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Alarm &amp; Recovery Preferences:</strong> Chosen siren tone, volume level, optional return phone number, and any voice announcement you explicitly record locally in Voice Studio.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Security Event Register:</strong> Local audit trail of protection state changes and command verification outcomes (raw message bodies and secret words are never logged).
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Recovery Locations:</strong> GPS coordinates captured exclusively during active Alert Mode (or when you manually tap &ldquo;Test GPS Fix&rdquo;).
                </li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">3. Account, Subscription &amp; Optional Recovery Portal Data</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>
                  <strong className="text-[var(--text-primary)]">Account &amp; Payment:</strong> When you register an account or subscribe via M-Pesa (or request a free trial), your name, email/phone number, and license status are processed securely over HTTPS (TLS) at <code className="rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-xs">https://mulika.kkdes.co.ke</code> solely to manage your DMS Mulika Mwizi access.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Optional Recovery Portal Sync:</strong> If you opt in to link your device to <code className="rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-xs">https://mulika.kkdes.co.ke</code>, Alert Mode GPS coordinates, accuracy, battery level, and incident timestamps are transmitted over HTTPS (TLS) solely while Alert Mode is active.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">No Third-Party Sharing or Ads:</strong> DMS Mulika Mwizi contains zero third-party advertising SDKs and never sells or shares user data with third parties.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-semibold">4. Permissions &amp; What Each Permission Does</h2>
              <div className="overflow-hidden rounded-xl border border-slate-500/20">
                <div className="divide-y divide-slate-500/15">
                  {PERMISSIONS_TABLE.map((item) => (
                    <div key={item.name} className="grid gap-1 p-3.5 sm:grid-cols-3 sm:gap-4">
                      <p className="text-xs font-semibold text-sky-400">{item.name}</p>
                      <p className="text-xs leading-relaxed text-muted sm:col-span-2">{item.purpose}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">5. Information DMS Mulika Mwizi NEVER Collects or Uploads</h2>
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4 text-sm text-muted">
                <p className="mb-2 font-medium text-[var(--text-primary)]">
                  DMS Mulika Mwizi strictly never reads, retains, forwards, or uploads:
                </p>
                <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed">
                  <li>Unrelated personal SMS messages, WhatsApp chats, or emails.</li>
                  <li>Contacts, address book entries, or call history.</li>
                  <li>Personal photo gallery, videos, idle/background camera captures, or covert microphone audio.</li>
                  <li>Browser history or unrelated app activity.</li>
                </ul>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">6. Your Rights &amp; Data Deletion</h2>
              <p className="text-sm leading-relaxed text-muted">
                Under Kenya&apos;s Data Protection Act, 2019, you have full control over your data:
              </p>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>Delete local recovery and event history anytime in <strong>Settings &gt; Privacy &amp; Data Protection</strong>.</li>
                <li>Unenroll and immediately purge remote recovery data in <strong>Locate &gt; Web Recovery Portal Sync</strong>.</li>
                <li>
                  Uninstall DMS Mulika Mwizi at any time to remove all on-device data, or request full account deletion on our{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/delete-account')}
                    className="font-semibold text-sky-400 underline hover:text-sky-300"
                  >
                    Account Deletion page
                  </button>
                  .
                </li>
              </ul>
            </section>
          </article>
        )}

        {/* TERMS OF SERVICE */}
        {doc === 'terms' && (
          <article className="glass-card space-y-6 p-6 sm:p-8">
            <div className="border-b border-slate-500/20 pb-5">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-400">
                <FileText className="h-3.5 w-3.5" />
                User Agreement &amp; Recovery Scope
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Terms of Service — DMS Mulika Mwizi</h1>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                <span>Effective Date: November 26, 2026</span>
                <span>Policy Version: 2026.2</span>
                <span>Provider: KK Dynamic Enterprise Solutions Ltd.</span>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  Important Notice: Alert &amp; Recovery Assistance Only — Not a Recovery Guarantee
                </p>
                <p className="mt-1 text-muted">
                  DMS Mulika Mwizi must <strong>not</strong> be taken as a guarantee that your phone will be recovered. It is designed to be most effective immediately after a phone goes missing while still within or near the premises.
                </p>
              </div>
            </div>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">1. Alert &amp; Recovery Assistance Only (No Guarantee of Recovery)</h2>
              <p className="text-sm leading-relaxed text-muted">
                <strong className="text-[var(--text-primary)]">DMS Mulika Mwizi</strong> is provided strictly as an emergency alert and device recovery assistance tool.
              </p>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>DMS Mulika Mwizi must <strong>not</strong> be taken as a guarantee that a lost or stolen phone will be recovered.</li>
                <li>The application is best used immediately after a phone is misplaced or taken while the device is still within nearby premises, where the maximum-volume siren, vibration, and alert lock screen draw immediate attention.</li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">2. Responsible Secret Alert Word Selection</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>DMS Mulika Mwizi allows you to set any unique word, sentence, or series of numbers as your secret alert key.</li>
                <li>Because triggering DMS Mulika Mwizi sounds a loud siren at maximum volume and disables hardware volume buttons until unlocked, you are solely responsible for choosing a unique, unpredictable secret alert key that nobody could ever send you accidentally, preventing accidental public disturbance.</li>
                <li>You are responsible for storing a copy of your secret alert key and offline backup codes safely outside the protected phone (for example, with a trusted contact).</li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">3. Authorized Use Only</h2>
              <p className="text-sm leading-relaxed text-muted">
                DMS Mulika Mwizi may only be installed and used by legitimate device owners or explicitly authorized enterprise administrators on Android devices they own or have documented legal authority to manage. You must <strong>not</strong> use DMS Mulika Mwizi for:
              </p>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>Covert surveillance, stalking, or unauthorized tracking of any person.</li>
                <li>Controlling or locking a device without the legitimate owner&apos;s knowledge and consent.</li>
                <li>Violating applicable Kenyan or international telecommunications, privacy, or public-order laws.</li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">4. Platform &amp; Technical Limitations</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>Remote triggering depends on cellular SMS delivery (or network notifications for WhatsApp/Email when enabled), remaining battery charge, and required Android permissions.</li>
                <li>Once triggered, DMS Mulika Mwizi locks the screen, blocks hardware volume controls, and automatically resumes the siren across restarts (Android Direct Boot) until the rightful owner unlocks the phone with biometrics/screen security or enters the saved alert key/Recovery PIN — or until the device is physically destroyed or its operating system is wiped/reinstalled.</li>
                <li>An ordinary Android application cannot prevent battery depletion, SIM removal, radio jamming, physical destruction, or hardware-level factory resets / OS reflashing.</li>
                <li>DMS Mulika Mwizi never obstructs emergency calling (<code className="rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-xs">112</code> / <code className="rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-xs">999</code> / <code className="rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-xs">911</code>) or legitimate owner recovery.</li>
              </ul>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">5. Limitation of Liability</h2>
              <p className="text-sm leading-relaxed text-muted">
                To the maximum extent permitted by Kenyan and applicable law, KK Dynamic Enterprise Solutions Ltd. provides <strong>DMS Mulika Mwizi</strong> on an &ldquo;as-is&rdquo; alert-and-recovery assistance basis and is not liable for failure to recover a lost or stolen device or for disturbances caused by accidental triggering of a weak or shared alert key.
              </p>
            </section>
          </article>
        )}

        {/* ACCOUNT & DATA DELETION */}
        {doc === 'delete-account' && (
          <article className="glass-card space-y-6 p-6 sm:p-8">
            <div className="border-b border-slate-500/20 pb-5">
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-red-400/30 bg-red-500/10 px-3 py-1 text-[11px] font-semibold text-red-400">
                <Trash2 className="h-3.5 w-3.5" />
                Permanent Account &amp; Data Removal
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Delete My Account — DMS Mulika Mwizi</h1>
              <p className="mt-2 text-xs text-muted">
                KK Dynamic Enterprise Solutions Ltd. &bull; Aligned with Kenya Data Protection Act, 2019 &amp; Google Play Account Deletion Policy
              </p>
            </div>

            {/* Interactive Verified Account Deletion Form */}
            <section className="rounded-xl border border-red-500/30 bg-red-500/5 p-5 sm:p-6">
              <div className="mb-4 flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                <div>
                  <h2 className="text-base font-semibold">Verify Identity &amp; Permanently Delete Account</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Enter your registered <strong>email address</strong> and <strong>account password</strong> below to permanently delete your DMS Mulika Mwizi account, linked device enrollments, recovery GPS coordinates, and Alert Mode front-camera photos. This action cannot be undone.
                  </p>
                </div>
              </div>

              {deleteSuccess ? (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-xs text-emerald-300">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <p className="font-semibold text-emerald-200">Account Permanently Deleted</p>
                      <p className="mt-1">{deleteSuccess}</p>
                      <p className="mt-2 text-[11px] text-emerald-200/80">
                        You may now uninstall DMS Mulika Mwizi from your Android device to clear any remaining local keystore entries.
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleDeleteAccount} className="space-y-4 text-xs">
                  <label className="block space-y-1.5">
                    <span className="font-medium text-[var(--text-primary)]">
                      Registered Email Address <span className="text-red-400">*</span>
                    </span>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={deleteEmail}
                        onChange={(e) => setDeleteEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="field-input w-full pl-9"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="font-medium text-[var(--text-primary)]">
                      Account Password <span className="text-red-400">*</span>
                    </span>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter your account password"
                        className="field-input w-full pl-9 pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2 rounded p-1 text-muted hover:text-white"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-500/20 bg-slate-900/25 p-3">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="leading-relaxed text-muted">
                      I understand that deleting my account is <strong className="text-[var(--text-primary)]">permanent</strong> and immediately removes my profile, active license/subscription, linked devices, GPS history, and Alert Mode recovery photos.
                    </span>
                  </label>

                  {deleteError && (
                    <div className="rounded-lg border border-red-500/40 bg-red-500/15 p-3 text-red-300">
                      {deleteError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={deleting || !deleteEmail.trim() || !deletePassword || !confirmChecked}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3 text-sm font-semibold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    {deleting ? 'Verifying & Deleting Account...' : 'Permanently Delete My Account'}
                  </button>
                </form>
              )}
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-semibold">Additional Data Cleanup Options</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-500/20 bg-slate-900/25 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <Lock className="h-4 w-4 text-sky-400" />
                    On-Device Cleanup (Android App)
                  </div>
                  <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-muted">
                    <li>Open <strong>DMS Mulika Mwizi</strong> on your device.</li>
                    <li>Go to <strong>Settings &gt; Privacy &amp; Data Protection</strong> to clear local recovery and event logs.</li>
                    <li>Uninstall the app to remove all remaining local Android Keystore hashes and preferences.</li>
                  </ol>
                </div>

                <div className="rounded-xl border border-slate-500/20 bg-slate-900/25 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <Mail className="h-4 w-4 text-sky-400" />
                    Need Assistance?
                  </div>
                  <p className="text-xs leading-relaxed text-muted">
                    If you lost access to your password and need manual deletion support, email{' '}
                    <strong className="text-[var(--text-primary)]">privacy@kkdes.co.ke</strong> with subject{' '}
                    <strong>Delete My DMS Mulika Mwizi Account</strong> and your registered email or phone number.
                  </p>
                </div>
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="text-base font-semibold">What Data Is Deleted</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
                <li>
                  <strong className="text-[var(--text-primary)]">Immediately &amp; Permanently Deleted:</strong> Your user account profile (name, email, phone number), password hash, sessions, coupon redemptions, linked device enrollments, Recovery Portal credentials, incident history, GPS coordinates, and Alert Mode front-camera photos.
                </li>
                <li>
                  <strong className="text-[var(--text-primary)]">Audit Trail:</strong> A minimal anonymized deletion event timestamp (containing no email, phone, or personal data) is logged for security compliance.
                </li>
              </ul>
            </section>
          </article>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-500/15 py-6 text-center text-xs text-muted">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-6">
          <p>&copy; {new Date().getFullYear()} KK Dynamic Enterprise Solutions Ltd. &bull; DMS Mulika Mwizi</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-sky-400">
              Home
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
            <button type="button" onClick={() => onNavigate('/recovery')} className="hover:text-sky-400">
              Recovery Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
