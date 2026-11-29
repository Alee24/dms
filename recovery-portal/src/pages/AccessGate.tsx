import React, { useState } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { portalApi } from '../api/portalApi';
import { PortalSession } from '../types/recovery';

interface Props {
  onAuthenticated: (session: PortalSession) => void;
  onSwitchToAdmin?: () => void;
  onNavigate?: (path: string) => void;
}

/**
 * Account-Free Device Owner Recovery Portal Access Gate.
 * Strictly isolated from platform administration: authenticates solely with
 * App Device ID + owner Recovery Credential. Zero remote device control.
 */
export const AccessGate: React.FC<Props> = ({
  onAuthenticated,
  onSwitchToAdmin,
  onNavigate,
}) => {
  const [appDeviceId, setAppDeviceId] = useState('');
  const [recoveryCredential, setRecoveryCredential] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await portalApi.login(
        appDeviceId.trim(),
        recoveryCredential.trim(),
      );
      onAuthenticated(session);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="glass-card w-full max-w-md p-7 shadow-2xl">
        <div className="mb-5 flex items-center gap-3">
          <img src="/logo.png?v=2" alt="Mulika Mwizi" className="h-11 w-11 rounded-lg object-contain" />
          <div>
            <h1 className="text-lg font-bold tracking-tight">Mulika Mwizi</h1>
            <p className="text-xs text-muted">Account-Free Device Owner Recovery Portal</p>
          </div>
        </div>

        {onSwitchToAdmin && (
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl border border-slate-500/20 bg-slate-900/30 p-1 text-xs">
            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="rounded-lg py-2 font-medium text-muted hover:bg-white/5"
            >
              Administrator Portal
            </button>
            <button
              type="button"
              className="rounded-lg bg-primary py-2 font-semibold text-white"
            >
              Owner Recovery Portal
            </button>
          </div>
        )}

        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-xs">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <div>
            <p className="font-semibold">Read-Only Owner Recovery Access</p>
            <p className="mt-0.5 text-[11px] text-muted">
              No account registration required. Displays only your authorized device&apos;s recovery locations and status. Remote activation and deactivation happen exclusively via SMS.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <label className="block space-y-1">
            <span className="text-muted">App Device ID</span>
            <input
              type="text"
              value={appDeviceId}
              onChange={(e) => setAppDeviceId(e.target.value)}
              placeholder="dms_a1b2c3d4..."
              required
              className="field-input w-full font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-muted">Device Recovery Portal Credential</span>
            <input
              type="password"
              value={recoveryCredential}
              onChange={(e) => setRecoveryCredential(e.target.value)}
              placeholder="DMS-XXXX-XXXX-..."
              required
              className="field-input w-full font-mono"
            />
          </label>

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
            <KeyRound className="h-4 w-4" />
            {loading ? 'Verifying Credential...' : 'Open Device Recovery View'}
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-muted">
          KK Dynamic Enterprise Solutions Ltd. &bull; Strict Single-Device Isolation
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
