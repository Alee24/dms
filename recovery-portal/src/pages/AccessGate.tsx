import React, { useState } from 'react';
import { portalApi } from '../api/portalApi';
import { PortalSession } from '../types/recovery';

interface AccessGateProps {
  onAuthenticated: (session: PortalSession) => void;
}

export const AccessGate: React.FC<AccessGateProps> = ({ onAuthenticated }) => {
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
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="gate-wrapper">
      <div className="gate-card">
        <div className="brand-header">
          <img src="/logo.png" alt="Mulika Mwizi logo" className="brand-logo" />
          <div>
            <h1>Mulika Mwizi</h1>
            <p className="subtitle">Anti-Theft &amp; Device Recovery Portal</p>
          </div>
        </div>

        <div className="readonly-banner">
          <strong>READ-ONLY RECOVERY PORTAL</strong>
          <span>
            This portal displays synchronized recovery locations and incident records only.
            Remote activation and deactivation occur exclusively via authenticated SMS.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="gate-form">
          <label>
            <span>Application Device Identifier</span>
            <input
              type="text"
              required
              autoComplete="off"
              placeholder="e.g. dms_a9f4c21e88b0..."
              value={appDeviceId}
              onChange={(e) => setAppDeviceId(e.target.value)}
            />
          </label>

          <label>
            <span>Owner Recovery Credential</span>
            <input
              type="password"
              required
              autoComplete="off"
              placeholder="DMS-XXXX-XXXX-XXXX-XXXX-..."
              value={recoveryCredential}
              onChange={(e) => setRecoveryCredential(e.target.value)}
            />
          </label>

          {error && <div className="error-box">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Verifying Credential...' : 'Access Recovery Records'}
          </button>
        </form>

        <footer className="gate-footer">
          KK Dynamic Enterprise Solutions Ltd. &bull; Device-Isolated Encrypted Access
        </footer>
      </div>
    </div>
  );
};
