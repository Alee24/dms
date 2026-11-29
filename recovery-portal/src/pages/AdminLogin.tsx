import React, { useState } from 'react';
import { KeyRound, Lock, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react';
import { enterpriseApi, StaffUser } from '../api/enterpriseApi';
import { useTheme } from '../components/ThemeProvider';

interface Props {
  onAdminAuthenticated: (token: string, user: StaffUser) => void;
  onSwitchToRecovery: () => void;
  onNavigate?: (path: string) => void;
}

export const AdminLogin: React.FC<Props> = ({
  onAdminAuthenticated,
  onSwitchToRecovery,
  onNavigate,
}) => {
  const { theme, setTheme } = useTheme();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await enterpriseApi.login(
        identifier.trim(),
        password,
        mfaRequired ? totpCode.trim() : undefined,
      );
      if (res.mfaRequired) {
        setMfaRequired(true);
        return;
      }
      if (!res.accessToken || !res.user || res.user.role !== 'ADMIN') {
        setError('Administrator credentials required to access this console.');
        return;
      }
      onAdminAuthenticated(res.accessToken, res.user);
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="glass-card w-full max-w-md p-7 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png?v=2" alt="Mulika Mwizi" className="h-11 w-11 rounded-lg object-contain" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">Mulika Mwizi</h1>
              <p className="text-xs text-muted">Device Security Portal (DMS)</p>
            </div>
          </div>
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

        {/* Strict Separation Switcher */}
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-slate-500/20 bg-slate-900/30 p-1 text-xs">
          <button
            type="button"
            className="rounded-lg bg-primary py-2 font-semibold text-white"
          >
            Administrator Portal
          </button>
          <button
            type="button"
            onClick={onSwitchToRecovery}
            className="rounded-lg py-2 font-medium text-muted hover:bg-white/5"
          >
            Owner Recovery Portal
          </button>
        </div>

        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <div>
            <p className="font-semibold">Read-Only Recovery Infrastructure</p>
            <p className="mt-0.5 text-[11px] text-muted">
              SMS remains the exclusive remote control channel. This portal never sends remote lock or deactivation commands.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <label className="block space-y-1">
            <span className="text-muted">Administrator Email or Phone</span>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="mettoalex@gmail.com"
              required
              autoComplete="username"
              className="field-input w-full"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-muted">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              required
              autoComplete="current-password"
              className="field-input w-full"
            />
          </label>

          {mfaRequired && (
            <label className="block space-y-1">
              <span className="flex items-center gap-1.5 text-sky-400">
                <KeyRound className="h-3.5 w-3.5" /> 6-Digit Authenticator Code (MFA)
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="000000"
                required
                className="field-input w-full font-mono tracking-widest"
              />
            </label>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/15 p-2.5 text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {loading ? 'Authenticating...' : mfaRequired ? 'Verify Code & Sign In' : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-muted">
          KK Dynamic Enterprise Solutions Ltd. &bull; mulika.kkdes.co.ke
        </p>

        {onNavigate && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 border-t border-slate-500/15 pt-3 text-[11px] text-muted">
            <button type="button" onClick={() => onNavigate('/')} className="hover:text-sky-400">
              Home
            </button>
            <span>&bull;</span>
            <button type="button" onClick={() => onNavigate('/privacy')} className="hover:text-sky-400">
              Privacy Policy
            </button>
            <span>&bull;</span>
            <button type="button" onClick={() => onNavigate('/terms')} className="hover:text-sky-400">
              Terms of Service
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
