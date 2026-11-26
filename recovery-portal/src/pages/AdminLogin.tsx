import React, { useState } from 'react';
import { adminApi, AdminUser } from '../api/adminApi';

interface Props {
  onAdminAuthenticated: (token: string, user: AdminUser) => void;
  onSwitchToRecovery: () => void;
}

export const AdminLogin: React.FC<Props> = ({
  onAdminAuthenticated,
  onSwitchToRecovery,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.login(identifier.trim(), password);
      if (res.user.role !== 'ADMIN') {
        setError('This console requires an Administrator account.');
        return;
      }
      onAdminAuthenticated(res.accessToken, res.user);
    } catch (err) {
      setError((err as Error).message || 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="gate-wrapper">
      <div className="gate-card glass-panel">
        <div className="brand-header">
          <img src="/logo.png" alt="Mulika Mwizi" className="brand-logo" />
          <div>
            <h1>Mulika Mwizi</h1>
            <p className="subtitle">Admin Console &amp; Recovery Portal</p>
          </div>
        </div>

        <div className="mode-tabs">
          <button type="button" className="mode-tab active">
            Admin Console
          </button>
          <button
            type="button"
            className="mode-tab"
            onClick={onSwitchToRecovery}
          >
            Device Recovery Map
          </button>
        </div>

        <div className="readonly-banner">
          <strong>mulika.kkdes.co.ke — Management Console</strong>
          <span>
            Manage enrolled users, grant 30-day trials, approve M-Pesa &amp;
            direct transfers, configure one-time fees, and inspect recovery
            alerts.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="gate-form">
          <label>
            Admin Email or Phone
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="mettoalex@gmail.com"
              required
              autoComplete="username"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              required
              autoComplete="current-password"
            />
          </label>

          {error && <div className="error-box">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Signing In...' : 'Sign In to Admin Console'}
          </button>
        </form>

        <div className="gate-footer">
          KK Dynamic Enterprise Solutions Ltd. &bull; Mulika Mwizi Platform
        </div>
      </div>
    </div>
  );
};
