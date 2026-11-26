import React, { useCallback, useEffect, useState } from 'react';
import {
  AdminAlert,
  adminApi,
  AdminOverview,
  AdminPayment,
  AdminUser,
  BillingSettings,
} from '../api/adminApi';

interface Props {
  token: string;
  adminUser: AdminUser;
  onSignOut: () => void;
}

type TabKey = 'overview' | 'users' | 'payments' | 'alerts' | 'settings';

export const AdminDashboard: React.FC<Props> = ({
  token,
  adminUser,
  onSignOut,
}) => {
  const [tab, setTab] = useState<TabKey>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [settings, setSettings] = useState<BillingSettings | null>(null);

  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create User Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCountry, setNewCountry] = useState('KE');
  const [newPassword, setNewPassword] = useState('');
  const [newLicense, setNewLicense] = useState<'UNPAID' | 'TRIAL_ACTIVE' | 'PAID_LIFETIME'>('TRIAL_ACTIVE');
  const [newTrialDays, setNewTrialDays] = useState(30);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, uRes, pRes, aRes] = await Promise.all([
        adminApi.getOverview(token),
        adminApi.listUsers(token, search, userFilter),
        adminApi.listPayments(token, paymentFilter),
        adminApi.listAlerts(token),
      ]);
      setOverview(ov);
      setSettings(ov.billingSettings);
      setUsers(uRes.users);
      setPayments(pRes.payments);
      setAlerts(aRes.alerts);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, search, userFilter, paymentFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.createUser(token, {
        fullName: newName.trim(),
        email: newEmail.trim(),
        phoneNumber: newPhone.trim(),
        countryCode: newCountry.trim().toUpperCase(),
        password: newPassword,
        initialLicense: newLicense,
        trialDays: newTrialDays,
      });
      setShowCreateModal(false);
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      notify('User created successfully.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleGrantTrial = async (user: AdminUser) => {
    const defaultDays = settings?.defaultTrialDays ?? 30;
    const raw = window.prompt(
      `Grant free trial to ${user.fullName} (${user.phoneNumber ?? user.email}).\nEnter trial duration in days:`,
      String(defaultDays),
    );
    if (!raw) return;
    const days = Math.max(1, Math.min(365, parseInt(raw, 10) || defaultDays));
    try {
      const res = await adminApi.grantTrial(token, user.id, days, false);
      notify(res.message);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSetLicense = async (
    user: AdminUser,
    licenseStatus: AdminUser['licenseStatus'],
  ) => {
    try {
      await adminApi.updateLicense(
        token,
        user.id,
        licenseStatus,
        licenseStatus === 'SUSPENDED',
      );
      notify(`Updated ${user.fullName} to ${licenseStatus.replace(/_/g, ' ')}.`);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleApprovePayment = async (p: AdminPayment) => {
    try {
      const res = await adminApi.approvePayment(token, p.id);
      notify(res.message);
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleRejectPayment = async (p: AdminPayment) => {
    const reason = window.prompt('Reason for rejecting payment:', 'Transaction reference not found');
    if (reason === null) return;
    try {
      await adminApi.rejectPayment(token, p.id, reason);
      notify('Payment rejected.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await adminApi.updateBillingSettings(token, {
        feeKes: Number(settings.feeKes),
        feeUsd: Number(settings.feeUsd),
        defaultTrialDays: Number(settings.defaultTrialDays),
        mpesaPaybill: settings.mpesaPaybill,
        mpesaAccountName: settings.mpesaAccountName,
        mpesaInstructions: settings.mpesaInstructions,
        bankTransferInstructions: settings.bankTransferInstructions,
        usdPaymentLink: settings.usdPaymentLink,
      });
      setSettings(updated);
      notify('One-time fee, trial duration, and payment settings saved.');
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const badgeClass = (status: string) => {
    switch (status) {
      case 'PAID_LIFETIME':
      case 'COMPLETED':
      case 'RECOVERED':
        return 'badge badge-green';
      case 'TRIAL_ACTIVE':
        return 'badge badge-cyan';
      case 'TRIAL_REQUESTED':
      case 'PENDING_PAYMENT':
      case 'PENDING':
        return 'badge badge-amber';
      case 'ACTIVE':
      case 'SUSPENDED':
      case 'REJECTED':
      case 'FAILED':
        return 'badge badge-recent';
      default:
        return 'badge badge-muted';
    }
  };

  const m = overview?.metrics;

  return (
    <div className="admin-shell">
      <header className="portal-topbar">
        <div className="topbar-brand">
          <img src="/logo.png" alt="Mulika Mwizi" className="topbar-logo" />
          <div>
            <div className="topbar-title">Mulika Mwizi — Admin Console</div>
            <div className="topbar-sub">
              mulika.kkdes.co.ke &bull; Signed in as {adminUser.email}
            </div>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void loadAll()}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            + Create User
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={() => {
              void adminApi.logout(token).catch(() => undefined);
              onSignOut();
            }}
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="portal-main">
        <nav className="admin-nav">
          {(
            [
              ['overview', 'Overview'],
              ['users', `Users & Trials (${m?.totalUsers ?? users.length})`],
              ['payments', `Payments (${m?.pendingPayments ?? 0} pending)`],
              ['alerts', `Alerts & Devices (${m?.totalAlerts ?? alerts.length})`],
              ['settings', 'Fees & Payment Settings'],
            ] as [TabKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip ${tab === key ? 'active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        {toast && <div className="toast-banner">{toast}</div>}
        {error && <div className="error-box">{error}</div>}

        {tab === 'overview' && m && (
          <>
            <section className="summary-grid">
              <div className="metric-card">
                <span className="metric-label">Enrolled Users</span>
                <strong className="metric-value metric-big">{m.totalUsers}</strong>
                <span className="metric-meta">
                  {m.paidUsers} paid lifetime &bull; {m.activeTrials} on active trial
                </span>
              </div>
              <div className="metric-card">
                <span className="metric-label">Pending Approvals</span>
                <strong className="metric-value metric-big status-amber">
                  {m.trialRequests + m.pendingPayments}
                </strong>
                <span className="metric-meta">
                  {m.trialRequests} trial request(s) &bull; {m.pendingPayments} payment(s)
                </span>
              </div>
              <div className="metric-card">
                <span className="metric-label">Alerts Given (Total)</span>
                <strong className="metric-value metric-big status-red">
                  {m.totalAlerts}
                </strong>
                <span className="metric-meta">
                  {m.activeAlerts} currently active &bull; {m.totalDevices} linked device(s)
                </span>
              </div>
              <div className="metric-card">
                <span className="metric-label">Confirmed Revenue</span>
                <strong className="metric-value metric-big status-green">
                  KES {m.revenueKes.toLocaleString()}
                </strong>
                <span className="metric-meta">
                  USD ${m.revenueUsd.toFixed(2)} international &bull; Fee: KES{' '}
                  {overview?.billingSettings.feeKes} / ${overview?.billingSettings.feeUsd}
                </span>
              </div>
            </section>

            <section className="table-panel">
              <div className="panel-header">
                <h2>Action Needed: Trial Requests &amp; Pending Payments</h2>
                <button
                  type="button"
                  className="btn-small"
                  onClick={() => setTab('users')}
                >
                  Manage All Users
                </button>
              </div>
              {users.filter(
                (u) =>
                  u.licenseStatus === 'TRIAL_REQUESTED' ||
                  u.licenseStatus === 'PENDING_PAYMENT',
              ).length === 0 ? (
                <p className="empty-state">
                  No pending trial requests or unverified payments right now.
                </p>
              ) : (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Phone</th>
                        <th>Country</th>
                        <th>Status</th>
                        <th>Note</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users
                        .filter(
                          (u) =>
                            u.licenseStatus === 'TRIAL_REQUESTED' ||
                            u.licenseStatus === 'PENDING_PAYMENT',
                        )
                        .map((u) => (
                          <tr key={u.id}>
                            <td>
                              <strong>{u.fullName}</strong>
                              <div className="muted">{u.email}</div>
                            </td>
                            <td className="mono">{u.phoneNumber ?? '—'}</td>
                            <td>{u.countryCode}</td>
                            <td>
                              <span className={badgeClass(u.licenseStatus)}>
                                {u.licenseStatus.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="muted">{u.trialRequestNote ?? '—'}</td>
                            <td>
                              <div className="report-actions">
                                <button
                                  type="button"
                                  className="btn-small btn-cyan"
                                  onClick={() => void handleGrantTrial(u)}
                                >
                                  Grant Trial
                                </button>
                                <button
                                  type="button"
                                  className="btn-small btn-green"
                                  onClick={() =>
                                    void handleSetLicense(u, 'PAID_LIFETIME')
                                  }
                                >
                                  Mark Paid
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'users' && (
          <section className="table-panel">
            <div className="panel-header">
              <h2>Enrolled Users, Phone Numbers, Trials &amp; Alert Counts</h2>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setShowCreateModal(true)}
              >
                + Create User
              </button>
            </div>
            <div className="filter-bar" style={{ marginBottom: 14 }}>
              <input
                type="search"
                placeholder="Search by name, phone, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ minWidth: 260 }}
              />
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="TRIAL_REQUESTED">Trial Requested</option>
                <option value="TRIAL_ACTIVE">Trial Active</option>
                <option value="PENDING_PAYMENT">Pending Payment</option>
                <option value="PAID_LIFETIME">Paid Lifetime</option>
                <option value="UNPAID">Unpaid</option>
                <option value="SUSPENDED">Suspended</option>
              </select>
            </div>

            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Name &amp; Email</th>
                    <th>Phone Number</th>
                    <th>Country</th>
                    <th>License / Trial</th>
                    <th>Devices</th>
                    <th>Alerts Given</th>
                    <th>Enrolled</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.fullName || 'Unnamed'}</strong>{' '}
                        {u.role === 'ADMIN' && (
                          <span className="badge badge-cyan">ADMIN</span>
                        )}
                        <div className="muted">{u.email}</div>
                      </td>
                      <td className="mono">{u.phoneNumber ?? '—'}</td>
                      <td>{u.countryCode}</td>
                      <td>
                        <span className={badgeClass(u.licenseStatus)}>
                          {u.licenseStatus.replace(/_/g, ' ')}
                        </span>
                        {u.licenseStatus === 'TRIAL_ACTIVE' && (
                          <div className="muted">
                            {u.trialDaysRemaining}d left (ends{' '}
                            {u.trialExpiresAt?.slice(0, 10)})
                          </div>
                        )}
                      </td>
                      <td>{u.devicesCount ?? 0}</td>
                      <td>
                        <strong
                          className={
                            (u.alertsCount ?? 0) > 0 ? 'status-red' : ''
                          }
                        >
                          {u.alertsCount ?? 0}
                        </strong>
                      </td>
                      <td className="muted">{u.createdAt.slice(0, 10)}</td>
                      <td>
                        {u.role !== 'ADMIN' && (
                          <div className="report-actions">
                            <button
                              type="button"
                              className="btn-small btn-cyan"
                              onClick={() => void handleGrantTrial(u)}
                            >
                              Grant Trial
                            </button>
                            {u.licenseStatus !== 'PAID_LIFETIME' && (
                              <button
                                type="button"
                                className="btn-small btn-green"
                                onClick={() =>
                                  void handleSetLicense(u, 'PAID_LIFETIME')
                                }
                              >
                                Activate Paid
                              </button>
                            )}
                            {u.licenseStatus !== 'SUSPENDED' ? (
                              <button
                                type="button"
                                className="btn-small btn-red"
                                onClick={() =>
                                  void handleSetLicense(u, 'SUSPENDED')
                                }
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-small"
                                onClick={() =>
                                  void handleSetLicense(u, 'UNPAID')
                                }
                              >
                                Unsuspend
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={8} className="empty-state">
                        No users found. Click &ldquo;+ Create User&rdquo; or let
                        users sign up from the Mulika Mwizi Android app.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'payments' && (
          <section className="table-panel">
            <div className="panel-header">
              <h2>M-Pesa &amp; Direct Money Transfer Payments</h2>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="chip"
              >
                <option value="ALL">All Payments</option>
                <option value="PENDING">Pending Approval</option>
                <option value="COMPLETED">Completed</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Payer Phone</th>
                    <th>Reference / M-Pesa Code</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.user?.fullName ?? '—'}</strong>
                        <div className="muted">{p.user?.phoneNumber ?? p.user?.email}</div>
                      </td>
                      <td className="mono">
                        <strong>
                          {p.currency} {p.amount}
                        </strong>
                      </td>
                      <td>{p.method.replace(/_/g, ' ')}</td>
                      <td className="mono">{p.payerPhone ?? '—'}</td>
                      <td className="mono">{p.transactionRef ?? 'Awaiting STK'}</td>
                      <td>
                        <span className={badgeClass(p.status)}>{p.status}</span>
                      </td>
                      <td className="muted">{p.createdAt.slice(0, 16).replace('T', ' ')}</td>
                      <td>
                        {p.status === 'PENDING' && (
                          <div className="report-actions">
                            <button
                              type="button"
                              className="btn-small btn-green"
                              onClick={() => void handleApprovePayment(p)}
                            >
                              Approve &amp; Activate
                            </button>
                            <button
                              type="button"
                              className="btn-small btn-red"
                              onClick={() => void handleRejectPayment(p)}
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
                      <td colSpan={8} className="empty-state">
                        No payment submissions yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'alerts' && (
          <section className="table-panel">
            <div className="panel-header">
              <h2>Recovery Alerts &amp; Triggered Devices ({alerts.length})</h2>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>User &amp; Phone</th>
                    <th>Device</th>
                    <th>Trigger</th>
                    <th>Activated At</th>
                    <th>Last Coordinates</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <span className={badgeClass(a.status)}>{a.status}</span>
                      </td>
                      <td>
                        <strong>{a.owner?.fullName ?? 'Unlinked Device'}</strong>
                        <div className="muted mono">
                          {a.owner?.phoneNumber ?? a.owner?.email ?? '—'}
                        </div>
                      </td>
                      <td>
                        {a.device.manufacturer} {a.device.model ?? a.device.nickname}
                        <div className="muted mono">{a.device.appDeviceId}</div>
                      </td>
                      <td>{a.triggerSource}</td>
                      <td className="muted">
                        {a.activatedAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td>
                        {a.latestLocation ? (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${a.latestLocation.latitude}&mlon=${a.latestLocation.longitude}#map=16/${a.latestLocation.latitude}/${a.latestLocation.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-small btn-cyan"
                          >
                            {a.latestLocation.latitude.toFixed(4)},{' '}
                            {a.latestLocation.longitude.toFixed(4)}
                          </a>
                        ) : (
                          <span className="muted">No GPS synced yet</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {alerts.length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No recovery alerts recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'settings' && settings && (
          <section className="table-panel">
            <div className="panel-header">
              <h2>One-Time License Fee, Trial Duration &amp; Payment Channels</h2>
            </div>
            <form onSubmit={handleSaveSettings} className="settings-form">
              <div className="form-grid">
                <label>
                  Kenya One-Time Fee (KES)
                  <input
                    type="number"
                    min={1}
                    step="1"
                    value={settings.feeKes}
                    onChange={(e) =>
                      setSettings({ ...settings, feeKes: Number(e.target.value) })
                    }
                    required
                  />
                </label>
                <label>
                  International One-Time Fee (USD $)
                  <input
                    type="number"
                    min={0.5}
                    step="0.5"
                    value={settings.feeUsd}
                    onChange={(e) =>
                      setSettings({ ...settings, feeUsd: Number(e.target.value) })
                    }
                    required
                  />
                </label>
                <label>
                  Default Trial Duration (Days)
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={settings.defaultTrialDays}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        defaultTrialDays: Number(e.target.value),
                      })
                    }
                    required
                  />
                </label>
                <label>
                  M-Pesa Paybill / Buy Goods Till Number
                  <input
                    type="text"
                    value={settings.mpesaPaybill}
                    onChange={(e) =>
                      setSettings({ ...settings, mpesaPaybill: e.target.value })
                    }
                    placeholder="e.g. 400200 or Till 123456"
                  />
                </label>
                <label>
                  M-Pesa Account Name / Reference
                  <input
                    type="text"
                    value={settings.mpesaAccountName}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        mpesaAccountName: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Optional International Payment URL (PayPal/Stripe/Flutterwave)
                  <input
                    type="url"
                    value={settings.usdPaymentLink}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        usdPaymentLink: e.target.value,
                      })
                    }
                    placeholder="https://..."
                  />
                </label>
              </div>
              <label>
                M-Pesa Payment Instructions (shown in Android app)
                <textarea
                  rows={3}
                  value={settings.mpesaInstructions}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      mpesaInstructions: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Direct Money Transfer / Bank / International USD Instructions
                <textarea
                  rows={3}
                  value={settings.bankTransferInstructions}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      bankTransferInstructions: e.target.value,
                    })
                  }
                />
              </label>
              <div>
                <button type="submit" className="btn-primary">
                  Save Pricing &amp; Payment Settings
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      {showCreateModal && (
        <div className="modal-backdrop">
          <div className="modal-card glass-panel">
            <div className="panel-header">
              <h2>Create Enrolled User</h2>
              <button
                type="button"
                className="btn-small"
                onClick={() => setShowCreateModal(false)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="gate-form">
              <label>
                Full Name
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </label>
              <label>
                Phone Number (with country code or 07xx)
                <input
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+254712345678"
                  required
                />
              </label>
              <div className="form-grid">
                <label>
                  Country Code
                  <input
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    placeholder="KE"
                    maxLength={8}
                  />
                </label>
                <label>
                  Initial License
                  <select
                    value={newLicense}
                    onChange={(e) =>
                      setNewLicense(
                        e.target.value as 'UNPAID' | 'TRIAL_ACTIVE' | 'PAID_LIFETIME',
                      )
                    }
                  >
                    <option value="TRIAL_ACTIVE">Grant Trial Now</option>
                    <option value="PAID_LIFETIME">Paid Lifetime</option>
                    <option value="UNPAID">Unpaid (Requires Payment)</option>
                  </select>
                </label>
              </div>
              {newLicense === 'TRIAL_ACTIVE' && (
                <label>
                  Trial Duration (Days)
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={newTrialDays}
                    onChange={(e) => setNewTrialDays(Number(e.target.value))}
                  />
                </label>
              )}
              <label>
                Temporary Password (min 6 chars)
                <input
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </label>
              <button type="submit" className="btn-primary">
                Create User Account
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
