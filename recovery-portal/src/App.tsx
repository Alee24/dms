import React, { useState } from 'react';
import { AdminUser } from './api/adminApi';
import { AccessGate } from './pages/AccessGate';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLogin } from './pages/AdminLogin';
import { PortalDashboard } from './pages/PortalDashboard';
import { PortalSession } from './types/recovery';

type PortalMode = 'admin' | 'recovery';

export const App: React.FC = () => {
  const [mode, setMode] = useState<PortalMode>('admin');
  const [recoverySession, setRecoverySession] = useState<PortalSession | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    sessionStorage.getItem('mulika_admin_token'),
  );
  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => {
    const raw = sessionStorage.getItem('mulika_admin_user');
    try {
      return raw ? (JSON.parse(raw) as AdminUser) : null;
    } catch {
      return null;
    }
  });

  if (mode === 'admin') {
    if (adminToken && adminUser) {
      return (
        <AdminDashboard
          token={adminToken}
          adminUser={adminUser}
          onSignOut={() => {
            sessionStorage.removeItem('mulika_admin_token');
            sessionStorage.removeItem('mulika_admin_user');
            setAdminToken(null);
            setAdminUser(null);
          }}
        />
      );
    }
    return (
      <AdminLogin
        onAdminAuthenticated={(token, user) => {
          sessionStorage.setItem('mulika_admin_token', token);
          sessionStorage.setItem('mulika_admin_user', JSON.stringify(user));
          setAdminToken(token);
          setAdminUser(user);
        }}
        onSwitchToRecovery={() => setMode('recovery')}
      />
    );
  }

  if (!recoverySession) {
    return (
      <div>
        <div className="mode-switch-bar">
          <button
            type="button"
            className="btn-small"
            onClick={() => setMode('admin')}
          >
            &larr; Back to Admin Console Login
          </button>
        </div>
        <AccessGate onAuthenticated={setRecoverySession} />
      </div>
    );
  }

  return (
    <PortalDashboard
      session={recoverySession}
      onSignOut={() => setRecoverySession(null)}
    />
  );
};

export default App;
