import React, { useCallback, useEffect, useState } from 'react';
import { StaffUser } from './api/enterpriseApi';
import { ThemeProvider } from './components/ThemeProvider';
import { AccessGate } from './pages/AccessGate';
import { AdminDashboard } from './pages/AdminDashboard';
import { AdminLogin } from './pages/AdminLogin';
import { LandingPage } from './pages/LandingPage';
import { LegalDocType, LegalPage } from './pages/LegalPage';
import { PortalDashboard } from './pages/PortalDashboard';
import { PortalSession } from './types/recovery';

type AppRoute = 'home' | 'recovery' | 'admin' | LegalDocType;

function resolveRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/recovery' || clean.startsWith('/recovery/')) return 'recovery';
  if (clean === '/admin' || clean.startsWith('/admin/') || clean === '/login') return 'admin';
  if (clean === '/privacy' || clean === '/privacy-policy') return 'privacy';
  if (clean === '/terms' || clean === '/terms-of-service') return 'terms';
  if (clean === '/delete-account' || clean === '/account-deletion') return 'delete-account';
  return 'home';
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  home: 'DMS Mulika Mwizi — Emergency Device Recovery Alert System',
  recovery: 'Owner Recovery Portal — DMS Mulika Mwizi',
  admin: 'Administrator Console — DMS Mulika Mwizi',
  privacy: 'Privacy Policy — DMS Mulika Mwizi',
  terms: 'Terms of Service — DMS Mulika Mwizi',
  'delete-account': 'Account & Data Deletion — DMS Mulika Mwizi',
};

const PortalRouter: React.FC = () => {
  const [route, setRoute] = useState<AppRoute>(() => resolveRoute(window.location.pathname));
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

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setRoute(resolveRoute(path));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(resolveRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    document.title = ROUTE_TITLES[route];
  }, [route]);

  if (route === 'home') {
    return <LandingPage onNavigate={navigate} />;
  }

  if (route === 'privacy' || route === 'terms' || route === 'delete-account') {
    return <LegalPage doc={route} onNavigate={navigate} />;
  }

  if (route === 'recovery') {
    if (!recoverySession) {
      return (
        <AccessGate
          onAuthenticated={setRecoverySession}
          onSwitchToAdmin={() => navigate('/admin')}
          onNavigate={navigate}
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
      onSwitchToRecovery={() => navigate('/recovery')}
      onNavigate={navigate}
    />
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <PortalRouter />
  </ThemeProvider>
);

export default App;
