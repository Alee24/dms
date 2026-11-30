import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Camera,
  ChevronRight,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Smartphone,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DashboardData, enterpriseApi, StaffUser } from '../api/enterpriseApi';
import { DashboardModule } from '../components/DashboardModule';
import { EvidenceHubView } from '../components/EvidenceHubView';
import {
  MpesaSettingsView,
  ReportsView,
  StaffAccessView,
  SystemHealthView,
  SystemSettingsView,
  UsersAndBillingView,
} from '../components/GovernanceModules';
import {
  DeviceDetailsView,
  DevicesRegistryView,
  IncidentsView,
  RecoveryMapAndHistoryView,
  SecurityEventsAndSyncView,
} from '../components/OperationsModules';
import { useTheme } from '../components/ThemeProvider';
import {
  exportReportCsv,
  exportReportExcel,
  exportReportPdf,
} from '../utils/exportReports';

interface Props {
  token: string;
  adminUser: StaffUser;
  onSignOut: () => void;
}

type SectionKey =
  | 'dashboard'
  | 'devices'
  | 'device-details'
  | 'incidents'
  | 'map'
  | 'evidence'
  | 'locations'
  | 'security-events'
  | 'sync'
  | 'users-billing'
  | 'mpesa-api'
  | 'reports'
  | 'access'
  | 'health'
  | 'settings';

const SECTION_LABELS: Record<SectionKey, string> = {
  dashboard: 'Dashboard',
  devices: 'Devices',
  'device-details': 'Device Details',
  incidents: 'Incidents',
  map: 'Recovery Map',
  evidence: 'Evidence Hub',
  locations: 'Location History',
  'security-events': 'Security Events',
  sync: 'Sync Monitor',
  'users-billing': 'Users & Billing',
  'mpesa-api': 'M-Pesa API',
  reports: 'Reports',
  access: 'Staff & Access',
  health: 'System Health',
  settings: 'System Settings',
};

export const AdminDashboard: React.FC<Props> = ({ token, adminUser, onSignOut }) => {
  const { theme, setTheme } = useTheme();
  const [section, setSection] = useState<SectionKey>('dashboard');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [openEnrollOnDevices, setOpenEnrollOnDevices] = useState(false);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [showNotif, setShowNotif] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const [periodDays, setPeriodDays] = useState(7);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const staffRole = adminUser.staffRole ?? 'SUPER_ADMIN';
  const isSuperAdmin = staffRole === 'SUPER_ADMIN';
  const canWrite = staffRole === 'SUPER_ADMIN' || staffRole === 'SUPPORT_OFFICER';

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await enterpriseApi.getDashboard(token, periodDays);
      setDashboard(res);
    } catch (err) {
      notify((err as Error).message);
    }
  }, [token, periodDays, notify]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleQuickReport = async (type: string, format: 'pdf' | 'csv' | 'xlsx') => {
    try {
      const report = await enterpriseApi.fetchReport(token, type);
      if (format === 'pdf') exportReportPdf(report);
      else if (format === 'xlsx') exportReportExcel(report);
      else exportReportCsv(report);
      notify(`Exported ${report.title} (${format.toUpperCase()}).`);
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const openDevice = (id: string) => {
    setSelectedDeviceId(id);
    setSection('device-details');
  };

  const navItems: Array<{
    key: SectionKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'devices', label: 'Devices', icon: Smartphone },
    {
      key: 'incidents',
      label: 'Incidents',
      icon: AlertTriangle,
      badge: dashboard?.kpis.activeIncidents || 0,
    },
    { key: 'map', label: 'Recovery Map', icon: MapIcon },
    { key: 'evidence', label: 'Evidence Hub', icon: Camera },
    { key: 'locations', label: 'Location History', icon: History },
    { key: 'security-events', label: 'Security Events', icon: ShieldAlert },
    { key: 'sync', label: 'Sync Monitor', icon: Radio },
    { key: 'users-billing', label: 'Users & Billing', icon: CreditCard },
    { key: 'mpesa-api', label: 'M-Pesa API', icon: Wallet },
    { key: 'reports', label: 'Reports', icon: BarChart3 },
    { key: 'access', label: 'Staff & Access', icon: Users },
    { key: 'health', label: 'System Health', icon: Activity },
    { key: 'settings', label: 'System Settings', icon: Settings },
  ];

  const notifCount =
    (dashboard?.kpis.activeIncidents ?? 0) +
    (dashboard?.kpis.pendingTrials ?? 0) +
    (dashboard?.kpis.pendingPayments ?? 0);

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-500/15 px-4 py-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <img src="/logo.png?v=2" alt="Mulika Mwizi" className="h-9 w-9 shrink-0 rounded-lg object-contain" />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight">
                {dashboard?.branding.appName ?? 'Mulika Mwizi'}
              </p>
              <p className="truncate text-[10px] text-muted">
                {dashboard?.branding.tagline ?? 'Device Security Portal (DMS)'}
              </p>
            </div>
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            section === item.key ||
            (section === 'device-details' && item.key === 'devices');
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setSection(item.key);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
              }`}
              title={collapsed && !isMobile ? item.label : undefined}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </span>
              {(!collapsed || isMobile) && item.badge && item.badge > 0 ? (
                <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Quick Actions */}
      {(!collapsed || isMobile) && canWrite && (
        <div className="space-y-2 border-t border-slate-500/15 p-3">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
            Quick Actions
          </p>
          <button
            type="button"
            onClick={() => {
              setOpenEnrollOnDevices(true);
              setSection('devices');
              setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 dark:border-sky-400/40 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
          >
            <Smartphone className="h-3.5 w-3.5" /> Enroll New Device
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('evidence');
              setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-600/50 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-700/60"
          >
            <Camera className="h-3.5 w-3.5" /> Evidence Hub
          </button>
        </div>
      )}

      {/* Footer */}
      {(!collapsed || isMobile) && (
        <div className="border-t border-slate-500/15 px-4 py-3 text-[10px] text-muted">
          <p className="font-semibold">DMS v2.0.0</p>
          <p>KK Dynamic Enterprise Solutions Ltd</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Persistent Collapsible Desktop Sidebar */}
      <aside
        className={`glass-sidebar sticky top-0 hidden h-screen shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="glass-sidebar h-full w-64 shadow-2xl">
            {renderSidebarContent(true)}
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Fixed Top Navigation Bar */}
        <header className="glass-topbar sticky top-0 z-30 flex h-16 items-center justify-between gap-3 px-4 lg:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-500/20 p-2 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden rounded-lg border border-slate-500/20 p-2 text-muted hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white lg:inline-flex"
              aria-label="Toggle sidebar"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {/* Breadcrumbs */}
            <div className="hidden items-center gap-1.5 text-xs sm:flex">
              <span className="text-muted">Portal</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted" />
              <span className="font-semibold">{SECTION_LABELS[section]}</span>
            </div>
          </div>

          {/* Global Search */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (globalSearch.trim()) setSection('devices');
            }}
            className="relative hidden max-w-md flex-1 md:block"
          >
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search device, incident or location..."
              className="field-input w-full pl-9 text-xs"
            />
          </form>

          {/* Right Utilities: Notifications, Theme Selector, Admin Profile */}
          <div className="flex items-center gap-2">
            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotif((v) => !v);
                  setShowProfileMenu(false);
                }}
                className="relative rounded-lg border border-slate-500/20 p-2 hover:bg-slate-100 dark:hover:bg-white/5"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {notifCount}
                  </span>
                )}
              </button>
              {showNotif && (
                <div className="glass-card absolute right-0 mt-2 w-72 space-y-2 p-3 text-xs shadow-2xl">
                  <p className="font-semibold">Operational Alerts</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('incidents');
                      setShowNotif(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 p-2 hover:bg-slate-100 dark:bg-slate-900/40 dark:hover:bg-white/10"
                  >
                    <span>Active Lost Mode Incidents</span>
                    <span className="font-mono font-bold text-red-600 dark:text-red-400">
                      {dashboard?.kpis.activeIncidents ?? 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('users-billing');
                      setShowNotif(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 p-2 hover:bg-slate-100 dark:bg-slate-900/40 dark:hover:bg-white/10"
                  >
                    <span>Pending Trial Requests</span>
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                      {dashboard?.kpis.pendingTrials ?? 0}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('users-billing');
                      setShowNotif(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg bg-slate-50 p-2 hover:bg-slate-100 dark:bg-slate-900/40 dark:hover:bg-white/10"
                  >
                    <span>Pending M-Pesa / Transfers</span>
                    <span className="font-mono font-bold text-blue-600 dark:text-sky-400">
                      {dashboard?.kpis.pendingPayments ?? 0}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Theme Selector */}
            <div className="hidden items-center rounded-lg border border-slate-500/20 p-0.5 sm:flex">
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
                    theme === m
                      ? 'bg-primary text-white'
                      : 'text-muted hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            {/* Admin Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu((v) => !v);
                  setShowNotif(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-500/20 px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">
                  {(adminUser.fullName || adminUser.email).slice(0, 1).toUpperCase()}
                </span>
                <div className="hidden sm:block">
                  <p className="max-w-[110px] truncate text-xs font-semibold leading-tight">
                    {adminUser.fullName || 'Admin'}
                  </p>
                  <p className="text-[10px] text-muted">{staffRole.replace('_', ' ')}</p>
                </div>
              </button>
              {showProfileMenu && (
                <div className="glass-card absolute right-0 mt-2 w-56 space-y-2 p-3 text-xs shadow-2xl">
                  <div className="border-b border-slate-500/15 pb-2">
                    <p className="truncate font-semibold">{adminUser.email}</p>
                    <p className="text-[10px] text-blue-600 dark:text-sky-400">
                      Role: {staffRole.replace('_', ' ')} &bull; MFA:{' '}
                      {adminUser.mfaEnabled ? 'On' : 'Off'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('access');
                      setShowProfileMenu(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-white/10"
                  >
                    <Shield className="h-3.5 w-3.5 text-blue-600 dark:text-sky-400" /> MFA &amp; Sessions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void enterpriseApi.logout(token).catch(() => undefined);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {toast && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
              {toast}
            </div>
          )}

          {section === 'dashboard' && dashboard && (
            <DashboardModule
              data={dashboard}
              periodDays={periodDays}
              onChangePeriod={setPeriodDays}
              onNavigate={(s) => setSection(s as SectionKey)}
              onOpenDevice={openDevice}
              onQuickReport={handleQuickReport}
            />
          )}

          {section === 'devices' && (
            <DevicesRegistryView
              token={token}
              canWrite={canWrite}
              globalSearch={globalSearch}
              openEnrollOnMount={openEnrollOnDevices}
              onConsumedEnroll={() => setOpenEnrollOnDevices(false)}
              onSelectDevice={openDevice}
              onExportInventory={() => void handleQuickReport('device_inventory', 'xlsx')}
              onNotify={notify}
            />
          )}

          {section === 'device-details' && selectedDeviceId && (
            <DeviceDetailsView
              token={token}
              deviceId={selectedDeviceId}
              isSuperAdmin={isSuperAdmin}
              onBack={() => setSection('devices')}
              onNotify={notify}
            />
          )}

          {section === 'incidents' && (
            <IncidentsView
              token={token}
              canWrite={canWrite}
              onOpenDevice={openDevice}
              onNotify={notify}
            />
          )}

          {section === 'map' && (
            <RecoveryMapAndHistoryView
              token={token}
              mode="map"
              onOpenDevice={openDevice}
            />
          )}

          {section === 'evidence' && (
            <EvidenceHubView
              token={token}
              onOpenDevice={openDevice}
              onNotify={notify}
            />
          )}

          {section === 'locations' && (
            <RecoveryMapAndHistoryView
              token={token}
              mode="history"
              onOpenDevice={openDevice}
            />
          )}

          {section === 'security-events' && (
            <SecurityEventsAndSyncView token={token} mode="security" />
          )}

          {section === 'sync' && (
            <SecurityEventsAndSyncView token={token} mode="sync" />
          )}

          {section === 'users-billing' && (
            <UsersAndBillingView token={token} canWrite={canWrite} onNotify={notify} />
          )}

          {section === 'mpesa-api' && (
            <MpesaSettingsView token={token} isSuperAdmin={isSuperAdmin} onNotify={notify} />
          )}

          {section === 'reports' && <ReportsView token={token} onNotify={notify} />}

          {section === 'access' && (
            <StaffAccessView token={token} currentUser={adminUser} onNotify={notify} />
          )}

          {section === 'health' && <SystemHealthView token={token} />}

          {section === 'settings' && (
            <SystemSettingsView token={token} isSuperAdmin={isSuperAdmin} onNotify={notify} />
          )}
        </main>
      </div>
    </div>
  );
};
