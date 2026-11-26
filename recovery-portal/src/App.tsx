import React, { useState } from 'react';
import { StaffUser } from './api/enterpriseApi';
import { ThemeProvider } from './components/ThemeProvider';
import { AccessGate } from './pages/AccessGate';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLogin } from './pages/AdminLogin';
import { PortalDashboard } from './pages/PortalDashboard';
import { PortalSession } from './types/recovery';

type PortalMode = 'admin' | 'recovery';

const PortalRouter: React.FC = () => {
  const [mode, setMode] = useState<PortalMode>(() =>
    window.location.pathname.startsWith('/recovery') ? 'recovery' : 'admin',
  );
  const [recoverySession, setRecoverySession] = useState<PortalSession | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    sessionStorage.getItem('mulika_admin_token'),
  );
  const [adminUser, setAdminUser] = useState<StaffUser | null>(() => {
    const raw = sessionStorage.getItem('mulika_admin_user');
    try {
      return raw ? (JSON.parse(raw) as StaffUser) : null;
    } catch {
      return null;
    }
  });

  if (mode === 'recovery') {
    if (!recoverySession) {
      return (
        <AccessGate
          onAuthenticated={setRecoverySession}
          onSwitchToAdmin={() => {
            window.history.replaceState(null, '', '/');
            setMode('admin');
          }}
        />
      );
    }
    return (
      <PortalDashboard
        session={recoverySession}
        onSignOut={() => setRecoverySession(null)}
      />
    );
  }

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
      onSwitchToRecovery={() => {
        window.history.replaceState(null, '', '/recovery');
        setMode('recovery');
      }}
    />
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <PortalRouter />
  </ThemeProvider>
);

export default App;
