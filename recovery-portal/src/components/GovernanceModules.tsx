import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Lock,
  Plus,
  Server,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { adminApi, AdminPayment, AdminUser, BillingSettings } from '../api/adminApi';
import {
  enterpriseApi,
  StaffRole,
  StaffUser,
  SystemSettingsData,
} from '../api/enterpriseApi';
import {
  exportReportCsv,
  exportReportExcel,
  exportReportPdf,
} from '../utils/exportReports';

// ============================================================================
// 1. SUBSCRIBERS, TRIALS & M-PESA / DIRECT TRANSFER BILLING
// ============================================================================

export const UsersAndBillingView: React.FC<{
  token: string;
  canWrite: boolean;
  onNotify: (msg: string) => void;
}> = ({ token, canWrite, onNotify }) => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [subTab, setSubTab] = useState<'users' | 'payments'>('users');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countryCode, setCountryCode] = useState('KE');
  const [password, setPassword] = useState('');
  const [initialLicense, setInitialLicense] = useState<'TRIAL_ACTIVE' | 'PAID_LIFETIME' | 'UNPAID'>('TRIAL_ACTIVE');
  const [trialDays, setTrialDays] = useState(30);

  const load = useCallback(async () => {
    const [uRes, pRes] = await Promise.all([
      adminApi.listUsers(token, search, statusFilter),
      adminApi.listPayments(token, 'ALL'),
    ]);
    setUsers(uRes.users);
    setPayments(pRes.payments);
  }, [token, search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createUser(token, {
        fullName,
        email,
        phoneNumber,
        countryCode,
        password,
        initialLicense,
        trialDays,
      });
      setShowCreate(false);
      setFullName('');
      setEmail('');
      setPhoneNumber('');
      setPassword('');
      onNotify('User account created.');
      await load();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Subscribers, Trials &amp; Payments</h1>
          <p className="text-xs text-muted">
            Manage enrolled phone users, grant 30-day trials, and approve M-Pesa (KES 100) &amp; international ($1 USD) direct transfers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${
              subTab === 'users' ? 'bg-primary text-white' : 'border border-slate-500/25'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('payments')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${
              subTab === 'payments' ? 'bg-primary text-white' : 'border border-slate-500/25'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" /> Payments ({payments.filter((p) => p.status === 'PENDING').length} pending)
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <UserPlus className="h-3.5 w-3.5" /> Create User
            </button>
          )}
        </div>
      </div>

      {subTab === 'users' ? (
        <>
          <div className="glass-card flex flex-wrap gap-3 p-3.5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone number, or email..."
              className="field-input min-w-[220px] flex-1"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="field-input"
            >
              <option value="ALL">All License States</option>
              <option value="TRIAL_REQUESTED">Trial Requested</option>
              <option value="TRIAL_ACTIVE">Trial Active</option>
              <option value="PENDING_PAYMENT">Pending Payment</option>
              <option value="PAID_LIFETIME">Paid Lifetime</option>
              <option value="UNPAID">Unpaid</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
          <div className="glass-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-500/20 text-muted">
                  <th className="p-3 font-medium">User</th>
                  <th className="p-3 font-medium">Phone</th>
                  <th className="p-3 font-medium">Country</th>
                  <th className="p-3 font-medium">License / Trial</th>
                  <th className="p-3 font-medium">Alerts</th>
                  <th className="p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-500/15">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-white/5">
                    <td className="p-3">
                      <p className="font-semibold">{u.fullName}</p>
                      <p className="text-[11px] text-muted">{u.email}</p>
                    </td>
                    <td className="p-3 font-mono">{u.phoneNumber ?? '—'}</td>
                    <td className="p-3">{u.countryCode}</td>
                    <td className="p-3">
                      <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                        {u.licenseStatus.replace(/_/g, ' ')}
                      </span>
                      {u.licenseStatus === 'TRIAL_ACTIVE' && (
                        <p className="mt-0.5 text-[10px] text-muted">
                          {u.trialDaysRemaining}d left
                        </p>
                      )}
                    </td>
                    <td className="p-3 font-mono">{u.alertsCount ?? 0}</td>
                    <td className="p-3">
                      {canWrite && u.role !== 'ADMIN' && (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const raw = window.prompt('Grant trial duration (days):', '30');
                              if (!raw) return;
                              const res = await adminApi.grantTrial(token, u.id, Number(raw) || 30);
                              onNotify(res.message);
                              await load();
                            }}
                            className="rounded border border-sky-400/40 px-2 py-1 text-[11px] text-sky-400"
                          >
                            Grant Trial
                          </button>
                          {u.licenseStatus !== 'PAID_LIFETIME' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await adminApi.updateLicense(token, u.id, 'PAID_LIFETIME', false);
                                onNotify(`Activated lifetime license for ${u.fullName}.`);
                                await load();
                              }}
                              className="rounded border border-emerald-400/40 px-2 py-1 text-[11px] text-emerald-400"
                            >
                              Mark Paid
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="glass-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-500/20 text-muted">
                <th className="p-3 font-medium">User</th>
                <th className="p-3 font-medium">Amount</th>
                <th className="p-3 font-medium">Channel</th>
                <th className="p-3 font-medium">Reference</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="p-3">
                    <p className="font-semibold">{p.user?.fullName ?? '—'}</p>
                    <p className="font-mono text-[11px] text-muted">{p.payerPhone ?? p.user?.phoneNumber}</p>
                  </td>
                  <td className="p-3 font-mono font-semibold">
                    {p.currency} {p.amount}
                  </td>
                  <td className="p-3">{p.method.replace(/_/g, ' ')}</td>
                  <td className="p-3 font-mono">{p.transactionRef ?? 'Pending'}</td>
                  <td className="p-3">{p.status}</td>
                  <td className="p-3">
                    {canWrite && p.status === 'PENDING' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await adminApi.approvePayment(token, p.id);
                            onNotify(res.message);
                            await load();
                          }}
                          className="rounded border border-emerald-400/40 px-2 py-1 text-[11px] text-emerald-400"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.rejectPayment(token, p.id, 'Unverified reference');
                            onNotify('Payment rejected.');
                            await load();
                          }}
                          className="rounded border border-red-400/40 px-2 py-1 text-[11px] text-red-400"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted">
                    No payment submissions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-md p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Create User Account</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded border border-slate-500/25 px-2.5 py-1 text-xs"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <input
                required
                placeholder="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="field-input w-full"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input w-full"
              />
              <input
                required
                placeholder="Phone (+2547...)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="field-input w-full"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  placeholder="KE"
                  className="field-input"
                />
                <select
                  value={initialLicense}
                  onChange={(e) =>
                    setInitialLicense(e.target.value as 'TRIAL_ACTIVE' | 'PAID_LIFETIME' | 'UNPAID')
                  }
                  className="field-input"
                >
                  <option value="TRIAL_ACTIVE">Grant Trial</option>
                  <option value="PAID_LIFETIME">Paid Lifetime</option>
                  <option value="UNPAID">Unpaid</option>
                </select>
              </div>
              {initialLicense === 'TRIAL_ACTIVE' && (
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={trialDays}
                  onChange={(e) => setTrialDays(Number(e.target.value))}
                  className="field-input w-full"
                />
              )}
              <input
                required
                type="password"
                minLength={6}
                placeholder="Password (min 6 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field-input w-full"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-primary py-2.5 font-semibold text-white"
              >
                Create User
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. REPORTS & AUTHORIZED PDF / EXCEL / CSV EXPORTS
// ============================================================================

export const ReportsView: React.FC<{
  token: string;
  onNotify: (msg: string) => void;
}> = ({ token, onNotify }) => {
  const [busy, setBusy] = useState<string | null>(null);

  const catalog = [
    {
      type: 'incidents',
      title: 'Recovery Incidents Report',
      desc: 'All Lost Mode activations, recovery durations, resolution methods, and case statuses.',
    },
    {
      type: 'recovery_stats',
      title: '30-Day Recovery Statistics',
      desc: 'Executive KPI summary of device enrollment, active alerts, and recovery rates.',
    },
    {
      type: 'device_inventory',
      title: 'Device Inventory Registry',
      desc: 'Complete enrolled Android fleet with manufacturers, models, OS versions, and sync state.',
    },
    {
      type: 'location_history',
      title: 'Authorized Location History',
      desc: 'GPS coordinate history enforcing active case-based staff location authorization.',
    },
    {
      type: 'sync_report',
      title: 'Synchronization Telemetry Report',
      desc: 'Batch uploads, deduplication counts, latency metrics, and failed batch history.',
    },
    {
      type: 'compatibility',
      title: 'Device Compatibility Report',
      desc: 'Android version distribution and reported Device Admin / Device Owner capability snapshots.',
    },
    {
      type: 'security_audit',
      title: 'Security & Compliance Audit Log',
      desc: 'Immutable audit register of logins, role changes, case authorizations, and exports.',
    },
  ];

  const handleExport = async (type: string, format: 'pdf' | 'xlsx' | 'csv') => {
    setBusy(`${type}:${format}`);
    try {
      const report = await enterpriseApi.fetchReport(token, type);
      if (format === 'pdf') exportReportPdf(report);
      else if (format === 'xlsx') exportReportExcel(report);
      else exportReportCsv(report);
      onNotify(`Exported ${report.title} (${format.toUpperCase()}) — logged in Audit Register.`);
    } catch (e) {
      onNotify((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Reports &amp; Authorized Exports</h1>
        <p className="text-xs text-muted">
          Every export is authenticated, role-authorized, and permanently recorded in the audit log.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {catalog.map((item) => (
          <div key={item.type} className="glass-card flex flex-col justify-between p-4">
            <div>
              <h2 className="text-sm font-semibold">{item.title}</h2>
              <p className="mt-1 text-xs text-muted">{item.desc}</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleExport(item.type, 'pdf')}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <FileText className="h-3.5 w-3.5" /> PDF
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleExport(item.type, 'xlsx')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-400/10 disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleExport(item.type, 'csv')}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 px-2.5 py-1.5 text-[11px] font-semibold text-sky-400 hover:bg-sky-400/10 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ============================================================================
// 3. ADMINISTRATOR MANAGEMENT (RBAC, MFA, SESSIONS, CASE AUTH, AUDIT LOGS)
// ============================================================================

export const StaffAccessView: React.FC<{
  token: string;
  currentUser: StaffUser;
  onNotify: (msg: string) => void;
}> = ({ token, currentUser, onNotify }) => {
  const isSuperAdmin = (currentUser.staffRole ?? 'SUPER_ADMIN') === 'SUPER_ADMIN';
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [auths, setAuths] = useState<
    Awaited<ReturnType<typeof enterpriseApi.listLocationAuthorizations>>['authorizations']
  >([]);
  const [sessions, setSessions] = useState<
    Awaited<ReturnType<typeof enterpriseApi.listSessions>>['sessions']
  >([]);
  const [audits, setAudits] = useState<
    Awaited<ReturnType<typeof enterpriseApi.listAuditLogs>>['auditLogs']
  >([]);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [mfaActive, setMfaActive] = useState(currentUser.mfaEnabled);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('SUPPORT_OFFICER');

  const load = useCallback(async () => {
    const [st, au, se, lg] = await Promise.all([
      enterpriseApi.listStaff(token),
      enterpriseApi.listLocationAuthorizations(token),
      enterpriseApi.listSessions(token),
      enterpriseApi.listAuditLogs(token),
    ]);
    setStaff(st.staff);
    setAuths(au.authorizations);
    setSessions(se.sessions);
    setAudits(lg.auditLogs);
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await enterpriseApi.createStaff(token, {
        fullName: newName,
        email: newEmail,
        password: newPass,
        staffRole: newRole,
      });
      setNewName('');
      setNewEmail('');
      setNewPass('');
      onNotify(`Created ${newRole.replace('_', ' ')} account.`);
      await load();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">Administrators, RBAC, MFA &amp; Audit Logs</h1>
        <p className="text-xs text-muted">
          Role-Based Access Control (Super Administrator, Support Officer, Auditor), TOTP MFA, active session management, and case-based location authorizations.
        </p>
      </div>

      {/* MFA + Active Sessions */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-card space-y-3 p-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="h-4 w-4 text-sky-400" /> Multifactor Authentication (TOTP)
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                mfaActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {mfaActive ? 'Enabled' : 'Not Enabled'}
            </span>
          </div>
          {!mfaActive ? (
            <>
              {!mfaSetup ? (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await enterpriseApi.setupMfa(token);
                    setMfaSetup(res);
                  }}
                  className="rounded-lg bg-primary px-3.5 py-2 font-semibold text-white"
                >
                  Generate Authenticator Secret
                </button>
              ) : (
                <div className="space-y-2">
                  <p className="text-muted">
                    Add this Base32 secret to Google Authenticator, Authy, or 1Password, then enter the 6-digit code:
                  </p>
                  <div className="rounded-lg bg-slate-950/60 p-2.5 font-mono text-sky-400">
                    {mfaSetup.secret}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="6-digit code"
                      className="field-input flex-1 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await enterpriseApi.enableMfa(token, mfaCode);
                          setMfaActive(res.mfaEnabled);
                          setMfaSetup(null);
                          setMfaCode('');
                          onNotify(res.message);
                        } catch (e) {
                          onNotify((e as Error).message);
                        }
                      }}
                      className="rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white"
                    >
                      Verify &amp; Enable
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex gap-2">
              <input
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="Current 6-digit code to disable"
                className="field-input flex-1 font-mono"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await enterpriseApi.disableMfa(token, mfaCode);
                    setMfaActive(res.mfaEnabled);
                    setMfaCode('');
                    onNotify(res.message);
                  } catch (e) {
                    onNotify((e as Error).message);
                  }
                }}
                className="rounded-lg border border-red-400/40 px-3 py-2 text-red-400"
              >
                Disable MFA
              </button>
            </div>
          )}
        </div>

        <div className="glass-card space-y-2.5 p-4 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="h-4 w-4 text-sky-400" /> Active Admin Sessions ({sessions.length})
          </h2>
          <div className="max-h-44 space-y-2 overflow-y-auto">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-500/15 p-2"
              >
                <div className="min-w-0">
                  <p className="font-mono text-[11px]">
                    {s.clientIp ?? 'Unknown IP'} {s.isCurrent ? '(Current)' : ''}
                  </p>
                  <p className="truncate text-[10px] text-muted">{s.userAgent ?? 'Browser'}</p>
                </div>
                {!s.isCurrent && (
                  <button
                    type="button"
                    onClick={async () => {
                      await enterpriseApi.revokeSession(token, s.id);
                      onNotify('Session revoked.');
                      await load();
                    }}
                    className="rounded border border-red-400/40 px-2 py-1 text-[10px] text-red-400"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Staff Accounts & Add Staff */}
      <div className="glass-card space-y-4 p-4 text-xs">
        <h2 className="text-sm font-semibold">Staff Accounts ({staff.length})</h2>
        {isSuperAdmin && (
          <form onSubmit={handleCreateStaff} className="grid grid-cols-1 gap-2.5 md:grid-cols-5">
            <input
              required
              placeholder="Staff Full Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="field-input"
            />
            <input
              required
              type="email"
              placeholder="Staff Email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="field-input"
            />
            <input
              required
              type="password"
              minLength={8}
              placeholder="Password (8+ chars)"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="field-input"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as StaffRole)}
              className="field-input"
            >
              <option value="SUPER_ADMIN">Super Administrator</option>
              <option value="SUPPORT_OFFICER">Support Officer</option>
              <option value="AUDITOR">Auditor (Read-Only)</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-primary px-3 py-2 font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add Staff
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-500/20 text-muted">
                <th className="py-2 pr-3">Name &amp; Email</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">MFA</th>
                <th className="py-2 pr-3">Sessions</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {staff.map((st) => (
                <tr key={st.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold">{st.fullName}</p>
                    <p className="text-[11px] text-muted">{st.email}</p>
                  </td>
                  <td className="py-2.5 pr-3">
                    {isSuperAdmin && st.id !== currentUser.id ? (
                      <select
                        value={st.staffRole ?? 'SUPER_ADMIN'}
                        onChange={async (e) => {
                          await enterpriseApi.updateStaffRole(token, st.id, {
                            staffRole: e.target.value as StaffRole,
                          });
                          onNotify(`Updated role for ${st.email}.`);
                          await load();
                        }}
                        className="field-input py-1 text-xs"
                      >
                        <option value="SUPER_ADMIN">Super Administrator</option>
                        <option value="SUPPORT_OFFICER">Support Officer</option>
                        <option value="AUDITOR">Auditor</option>
                      </select>
                    ) : (
                      <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                        {st.staffRole ?? 'SUPER_ADMIN'}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">{st.mfaEnabled ? 'Active' : 'Off'}</td>
                  <td className="py-2.5 pr-3 font-mono">{st.activeSessionsCount ?? 0}</td>
                  <td className="py-2.5">
                    {st.disabled ? (
                      <span className="text-red-400">Disabled</span>
                    ) : (
                      <span className="text-emerald-400">Active</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case-Based Location Authorizations & Audit Logs */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-card p-4 text-xs">
          <h2 className="mb-3 text-sm font-semibold">
            Case-Based Location Authorizations ({auths.length})
          </h2>
          {auths.length === 0 ? (
            <p className="text-muted">
              No active case authorizations. Open any Device Details page to grant time-limited location access.
            </p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {auths.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-500/20 p-2.5">
                  <div>
                    <p className="font-mono font-semibold">
                      {a.caseReference} — {a.device.appDeviceId}
                    </p>
                    <p className="text-[11px] text-muted">
                      Staff: {a.staffUser.email} &bull; Expires {new Date(a.expiresAt).toLocaleString()}
                    </p>
                  </div>
                  {isSuperAdmin && !a.revokedAt && (
                    <button
                      type="button"
                      onClick={async () => {
                        await enterpriseApi.revokeLocationAuthorization(token, a.id);
                        onNotify('Location authorization revoked.');
                        await load();
                      }}
                      className="rounded border border-red-400/40 px-2 py-1 text-[10px] text-red-400"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card p-4 text-xs">
          <h2 className="mb-3 text-sm font-semibold">Security &amp; Admin Audit Log ({audits.length})</h2>
          <div className="max-h-60 space-y-1.5 overflow-y-auto">
            {audits.slice(0, 30).map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 border-b border-slate-500/10 py-1.5">
                <div className="min-w-0">
                  <p className="truncate font-mono font-semibold text-sky-400">{a.action}</p>
                  <p className="truncate text-[10px] text-muted">
                    {a.actorType} &bull; {a.outcome} &bull; {a.clientIp ?? 'internal'}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-muted">
                  {new Date(a.createdAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 4. SYSTEM HEALTH & SYSTEM SETTINGS
// ============================================================================

export const SystemHealthView: React.FC<{ token: string }> = ({ token }) => {
  const [health, setHealth] = useState<Awaited<
    ReturnType<typeof enterpriseApi.getSystemHealth>
  > | null>(null);

  useEffect(() => {
    void enterpriseApi.getSystemHealth(token).then(setHealth);
  }, [token]);

  if (!health) return <div className="glass-card p-8 text-center text-xs text-muted">Probing system telemetry...</div>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">System Health &amp; Infrastructure</h1>
        <p className="text-xs text-muted">Live PostgreSQL connectivity, storage footprint, Node runtime memory, and sync error metrics.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <Server className="h-3.5 w-3.5 text-emerald-400" /> API Runtime
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-400">{health.status}</p>
          <p className="text-[11px] text-muted">
            {health.api.nodeVersion} &bull; Uptime {Math.floor(health.api.uptimeSeconds / 60)}m
          </p>
        </div>
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <Database className="h-3.5 w-3.5 text-sky-400" /> PostgreSQL
          </p>
          <p className="mt-1 text-xl font-bold">{health.database.pingLatencyMs} ms</p>
          <p className="text-[11px] text-muted">Storage: {health.database.storageMb} MB</p>
        </div>
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <Activity className="h-3.5 w-3.5 text-sky-400" /> Memory Usage
          </p>
          <p className="mt-1 text-xl font-bold">{health.api.rssMb} MB RSS</p>
          <p className="text-[11px] text-muted">
            Heap {health.api.heapUsedMb} / {health.api.heapTotalMb} MB
          </p>
        </div>
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Backup &amp; Sync
          </p>
          <p className="mt-1 text-lg font-bold">{health.backup.status}</p>
          <p className="text-[11px] text-muted">
            Failed sync batches: {health.synchronization.failedBatches}
          </p>
        </div>
      </div>

      <div className="glass-card p-4 text-xs">
        <h2 className="mb-3 text-sm font-semibold">Normalized Table Row Counts</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {Object.entries(health.database.counts).map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-500/20 p-3">
              <p className="capitalize text-muted">{k}</p>
              <p className="mt-1 font-mono text-lg font-bold">{v}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const SystemSettingsView: React.FC<{
  token: string;
  isSuperAdmin: boolean;
  onNotify: (msg: string) => void;
}> = ({ token, isSuperAdmin, onNotify }) => {
  const [sys, setSys] = useState<SystemSettingsData | null>(null);
  const [billing, setBilling] = useState<BillingSettings | null>(null);

  useEffect(() => {
    void Promise.all([
      enterpriseApi.getSystemSettings(token),
      adminApi.getOverview(token).then((o) => o.billingSettings),
    ]).then(([s, b]) => {
      setSys(s);
      setBilling(b);
    });
  }, [token]);

  if (!sys || !billing) {
    return <div className="glass-card p-8 text-center text-xs text-muted">Loading configuration...</div>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold">System &amp; Billing Configuration</h1>
        <p className="text-xs text-muted">
          Configure branding, retention policies, map tiles, security guardrails, and one-time licensing fees. Remote mobile-device control cannot be enabled here.
        </p>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const updated = await enterpriseApi.updateSystemSettings(token, sys);
            setSys(updated);
            onNotify('System settings saved.');
          } catch (err) {
            onNotify((err as Error).message);
          }
        }}
        className="glass-card space-y-4 p-5 text-xs"
      >
        <h2 className="text-sm font-semibold">Branding, Retention, Map &amp; API Security</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="space-y-1">
            <span className="text-muted">Application Name</span>
            <input
              disabled={!isSuperAdmin}
              value={sys.appName}
              onChange={(e) => setSys({ ...sys, appName: e.target.value })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Subtitle / Tagline</span>
            <input
              disabled={!isSuperAdmin}
              value={sys.tagline}
              onChange={(e) => setSys({ ...sys, tagline: e.target.value })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Default Theme</span>
            <select
              disabled={!isSuperAdmin}
              value={sys.defaultTheme}
              onChange={(e) =>
                setSys({ ...sys, defaultTheme: e.target.value as 'dark' | 'light' | 'system' })
              }
              className="field-input w-full"
            >
              <option value="dark">Dark (Midnight Navy)</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-muted">Location Retention (Days)</span>
            <input
              disabled={!isSuperAdmin}
              type="number"
              min={7}
              max={365}
              value={sys.locationRetentionDays}
              onChange={(e) => setSys({ ...sys, locationRetentionDays: Number(e.target.value) })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Security Event Retention (Days)</span>
            <input
              disabled={!isSuperAdmin}
              type="number"
              min={7}
              max={730}
              value={sys.eventRetentionDays}
              onChange={(e) => setSys({ ...sys, eventRetentionDays: Number(e.target.value) })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">API Rate Limit (req/min)</span>
            <input
              disabled={!isSuperAdmin}
              type="number"
              min={20}
              max={2000}
              value={sys.rateLimitPerMinute}
              onChange={(e) => setSys({ ...sys, rateLimitPerMinute: Number(e.target.value) })}
              className="field-input w-full"
            />
          </label>
        </div>
        <label className="flex items-center gap-2">
          <input
            disabled={!isSuperAdmin}
            type="checkbox"
            checked={sys.requireCaseAuthForStaff}
            onChange={(e) => setSys({ ...sys, requireCaseAuthForStaff: e.target.checked })}
          />
          <span>Require explicit case-based authorization before staff can view exact GPS coordinates</span>
        </label>
        {isSuperAdmin && (
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 font-semibold text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Save System Settings
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await enterpriseApi.purgeRetention(token);
                onNotify(res.message);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 px-4 py-2 font-semibold text-amber-300"
            >
              <Trash2 className="h-3.5 w-3.5" /> Purge Expired Records Now
            </button>
          </div>
        )}
      </form>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const updated = await adminApi.updateBillingSettings(token, billing);
            setBilling(updated);
            onNotify('One-time fee & M-Pesa/Transfer billing settings saved.');
          } catch (err) {
            onNotify((err as Error).message);
          }
        }}
        className="glass-card space-y-4 p-5 text-xs"
      >
        <h2 className="text-sm font-semibold">One-Time License Fee, Trial &amp; M-Pesa Configuration</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="space-y-1">
            <span className="text-muted">Kenya One-Time Fee (KES)</span>
            <input
              disabled={!isSuperAdmin}
              type="number"
              value={billing.feeKes}
              onChange={(e) => setBilling({ ...billing, feeKes: Number(e.target.value) })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">International One-Time Fee (USD $)</span>
            <input
              disabled={!isSuperAdmin}
              type="number"
              step="0.5"
              value={billing.feeUsd}
              onChange={(e) => setBilling({ ...billing, feeUsd: Number(e.target.value) })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Default Trial Duration (Days)</span>
            <input
              disabled={!isSuperAdmin}
              type="number"
              value={billing.defaultTrialDays}
              onChange={(e) => setBilling({ ...billing, defaultTrialDays: Number(e.target.value) })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">M-Pesa Paybill / Till Number</span>
            <input
              disabled={!isSuperAdmin}
              value={billing.mpesaPaybill}
              onChange={(e) => setBilling({ ...billing, mpesaPaybill: e.target.value })}
              className="field-input w-full"
            />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-muted">M-Pesa Account Reference Name</span>
            <input
              disabled={!isSuperAdmin}
              value={billing.mpesaAccountName}
              onChange={(e) => setBilling({ ...billing, mpesaAccountName: e.target.value })}
              className="field-input w-full"
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-muted">M-Pesa Instructions</span>
          <textarea
            disabled={!isSuperAdmin}
            rows={2}
            value={billing.mpesaInstructions}
            onChange={(e) => setBilling({ ...billing, mpesaInstructions: e.target.value })}
            className="field-input w-full"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-muted">Direct Money Transfer / International Instructions</span>
          <textarea
            disabled={!isSuperAdmin}
            rows={2}
            value={billing.bankTransferInstructions}
            onChange={(e) => setBilling({ ...billing, bankTransferInstructions: e.target.value })}
            className="field-input w-full"
          />
        </label>
        {isSuperAdmin && (
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Save Billing &amp; Payment Settings
          </button>
        )}
      </form>
    </div>
  );
};
