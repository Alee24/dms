import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Gift,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Smartphone,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import {
  adminApi,
  AdminCoupon,
  AdminPayment,
  AdminUser,
  BillingSettings,
  MpesaTestStatusResponse,
  MpesaTestStkResponse,
} from '../api/adminApi';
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
  const [coupons, setCoupons] = useState<AdminCoupon[]>([]);
  const [subTab, setSubTab] = useState<'users' | 'payments' | 'coupons'>('users');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [showBulkLifetime, setShowBulkLifetime] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkIdentifiersText, setBulkIdentifiersText] = useState('');
  const [bulkNote, setBulkNote] = useState('');

  // Create Coupon state
  const [couponCode, setCouponCode] = useState('');
  const [couponBenefit, setCouponBenefit] = useState<'LIFETIME' | 'TRIAL_DAYS'>('LIFETIME');
  const [couponDurationDays, setCouponDurationDays] = useState(30);
  const [couponMaxUses, setCouponMaxUses] = useState<string>('10');
  const [couponExpiresAt, setCouponExpiresAt] = useState('');
  const [couponNote, setCouponNote] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countryCode, setCountryCode] = useState('KE');
  const [password, setPassword] = useState('');
  const [initialLicense, setInitialLicense] = useState<'TRIAL_ACTIVE' | 'PAID_LIFETIME' | 'UNPAID'>('TRIAL_ACTIVE');
  const [trialDays, setTrialDays] = useState(30);

  const load = useCallback(async () => {
    const [uRes, pRes, cRes] = await Promise.all([
      adminApi.listUsers(token, search, statusFilter),
      adminApi.listPayments(token, 'ALL'),
      adminApi.listCoupons(token).catch(() => ({ coupons: [] as AdminCoupon[] })),
    ]);
    setUsers(uRes.users);
    setPayments(pRes.payments);
    setCoupons(cRes.coupons);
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

  const handleGrantSelectedLifetime = async () => {
    if (selectedUserIds.length === 0) return;
    try {
      const res = await adminApi.grantLifetimeBulk(token, {
        userIds: selectedUserIds,
        note: 'Free lifetime access granted from Admin Console',
      });
      setSelectedUserIds([]);
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleBulkIdentifiersGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifiers = bulkIdentifiersText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (identifiers.length === 0) {
      onNotify('Enter at least one email address or phone number.');
      return;
    }
    try {
      const res = await adminApi.grantLifetimeBulk(token, {
        identifiers,
        note: bulkNote.trim() || 'Free lifetime access granted via bulk admin grant',
      });
      setBulkIdentifiersText('');
      setBulkNote('');
      setShowBulkLifetime(false);
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsedMax = couponMaxUses.trim() ? Number(couponMaxUses.trim()) : undefined;
      const res = await adminApi.createCoupon(token, {
        code: couponCode.trim() || undefined,
        benefitType: couponBenefit,
        durationDays: couponBenefit === 'TRIAL_DAYS' ? couponDurationDays : undefined,
        maxUses: parsedMax && parsedMax > 0 ? parsedMax : undefined,
        expiresAt: couponExpiresAt ? new Date(couponExpiresAt).toISOString() : undefined,
        note: couponNote.trim() || undefined,
      });
      setCouponCode('');
      setCouponNote('');
      onNotify(res.message);
      await load();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const toggleUserSelection = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Subscribers, Free Lifetime Access &amp; Coupons</h1>
          <p className="text-xs text-muted">
            Grant free lifetime access to any number of users, issue redeemable coupon codes for the mobile app, and manage trials &amp; payments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => setSubTab('coupons')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${
              subTab === 'coupons' ? 'bg-primary text-white' : 'border border-slate-500/25'
            }`}
          >
            <Ticket className="h-3.5 w-3.5" /> Coupons ({coupons.filter((c) => c.isActive).length} active)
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
            <>
              <button
                type="button"
                onClick={() => setShowBulkLifetime(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Gift className="h-3.5 w-3.5" /> Bulk Free Lifetime
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <UserPlus className="h-3.5 w-3.5" /> Create User
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'users' && (
        <>
          <div className="glass-card flex flex-wrap items-center gap-3 p-3.5">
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
              <option value="PAID_LIFETIME">Lifetime Access</option>
              <option value="UNPAID">Unpaid</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
            {canWrite && selectedUserIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleGrantSelectedLifetime()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Gift className="h-3.5 w-3.5" />
                Grant Free Lifetime to Selected ({selectedUserIds.length})
              </button>
            )}
          </div>
          <div className="glass-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-500/20 text-muted">
                  {canWrite && <th className="w-8 p-3" />}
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
                    {canWrite && (
                      <td className="p-3">
                        {u.role !== 'ADMIN' && (
                          <input
                            type="checkbox"
                            checked={selectedUserIds.includes(u.id)}
                            onChange={() => toggleUserSelection(u.id)}
                            aria-label={`Select ${u.fullName}`}
                          />
                        )}
                      </td>
                    )}
                    <td className="p-3">
                      <p className="font-semibold">{u.fullName}</p>
                      <p className="text-[11px] text-muted">{u.email}</p>
                    </td>
                    <td className="p-3 font-mono">{u.phoneNumber ?? '—'}</td>
                    <td className="p-3">{u.countryCode}</td>
                    <td className="p-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          u.licenseStatus === 'PAID_LIFETIME'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-sky-500/20 text-sky-400'
                        }`}
                      >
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
                                const res = await adminApi.grantLifetimeBulk(token, {
                                  userIds: [u.id],
                                  note: `Free lifetime access granted to ${u.email}`,
                                });
                                onNotify(res.message);
                                await load();
                              }}
                              className="rounded border border-emerald-400/40 px-2 py-1 text-[11px] text-emerald-400"
                            >
                              Grant Free Lifetime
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
      )}

      {subTab === 'coupons' && (
        <div className="grid gap-4 lg:grid-cols-12">
          {canWrite && (
            <div className="glass-card p-5 lg:col-span-4">
              <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <Ticket className="h-4 w-4 text-sky-400" /> Generate Coupon Code
              </h2>
              <p className="mb-4 text-[11px] text-muted">
                Users enter this code on the Subscription screen in the DMS Mulika Mwizi Android app to unlock free access immediately.
              </p>
              <form onSubmit={handleCreateCoupon} className="space-y-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-muted">Custom Code (leave blank to auto-generate)</span>
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MULIKA-VIP-2026"
                    className="field-input w-full font-mono uppercase"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-muted">Benefit</span>
                    <select
                      value={couponBenefit}
                      onChange={(e) =>
                        setCouponBenefit(e.target.value as 'LIFETIME' | 'TRIAL_DAYS')
                      }
                      className="field-input w-full"
                    >
                      <option value="LIFETIME">Free Lifetime Access</option>
                      <option value="TRIAL_DAYS">Free Trial Days</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-muted">Max Uses (blank = ∞)</span>
                    <input
                      type="number"
                      min={1}
                      value={couponMaxUses}
                      onChange={(e) => setCouponMaxUses(e.target.value)}
                      placeholder="Unlimited"
                      className="field-input w-full"
                    />
                  </label>
                </div>
                {couponBenefit === 'TRIAL_DAYS' && (
                  <label className="block space-y-1">
                    <span className="text-muted">Free Trial Duration (Days)</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={couponDurationDays}
                      onChange={(e) => setCouponDurationDays(Number(e.target.value))}
                      className="field-input w-full"
                    />
                  </label>
                )}
                <label className="block space-y-1">
                  <span className="text-muted">Expiry Date (Optional)</span>
                  <input
                    type="date"
                    value={couponExpiresAt}
                    onChange={(e) => setCouponExpiresAt(e.target.value)}
                    className="field-input w-full"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-muted">Campaign / Internal Note</span>
                  <input
                    value={couponNote}
                    onChange={(e) => setCouponNote(e.target.value)}
                    placeholder="e.g. Launch partners / Family & friends"
                    className="field-input w-full"
                  />
                </label>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary py-2.5 font-semibold text-white hover:bg-blue-500"
                >
                  <Plus className="h-4 w-4" /> Create Coupon Code
                </button>
              </form>
            </div>
          )}

          <div className={`glass-card overflow-x-auto ${canWrite ? 'lg:col-span-8' : 'lg:col-span-12'}`}>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-500/20 text-muted">
                  <th className="p-3 font-medium">Code</th>
                  <th className="p-3 font-medium">Benefit</th>
                  <th className="p-3 font-medium">Redemptions</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-500/15">
                {coupons.map((c) => (
                  <tr key={c.id} className="hover:bg-white/5">
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-bold text-sky-400">{c.code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(c.code);
                            onNotify(`Copied coupon ${c.code}`);
                          }}
                          title="Copy code"
                          className="rounded p-1 text-muted hover:bg-white/10 hover:text-white"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {c.note && <p className="text-[11px] text-muted">{c.note}</p>}
                    </td>
                    <td className="p-3">
                      {c.benefitType === 'LIFETIME' ? (
                        <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          FREE LIFETIME
                        </span>
                      ) : (
                        <span className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                          {c.durationDays ?? 30} DAYS FREE
                        </span>
                      )}
                    </td>
                    <td className="p-3 font-mono">
                      {c.usedCount} / {c.maxUses ?? '∞'}
                      {c.expiresAt && (
                        <p className="font-sans text-[10px] text-muted">
                          Exp: {new Date(c.expiresAt).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          c.isActive
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-slate-500/20 text-muted'
                        }`}
                      >
                        {c.isActive ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </td>
                    <td className="p-3">
                      {canWrite && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await adminApi.toggleCoupon(token, c.id);
                              onNotify(res.message);
                              await load();
                            }}
                            className="rounded border border-sky-400/40 px-2 py-1 text-[11px] text-sky-400"
                          >
                            {c.isActive ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Delete coupon ${c.code}?`)) return;
                              const res = await adminApi.deleteCoupon(token, c.id);
                              onNotify(res.message);
                              await load();
                            }}
                            className="rounded border border-red-400/40 px-2 py-1 text-[11px] text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {coupons.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted">
                      No coupon codes created yet. Generate one on the left to share with users.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'payments' && (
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

      {showBulkLifetime && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-lg p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Gift className="h-4 w-4 text-emerald-400" /> Grant Free Lifetime Access (Bulk)
              </h2>
              <button
                type="button"
                onClick={() => setShowBulkLifetime(false)}
                className="rounded border border-slate-500/25 px-2.5 py-1 text-xs"
              >
                Close
              </button>
            </div>
            <p className="mb-3 text-xs text-muted">
              Paste any number of registered user emails or phone numbers (separated by commas or new lines) to unlock free lifetime protection immediately.
            </p>
            <form onSubmit={handleBulkIdentifiersGrant} className="space-y-3 text-xs">
              <textarea
                rows={5}
                required
                placeholder={'user1@example.com\n+254712345678\nuser2@example.com'}
                value={bulkIdentifiersText}
                onChange={(e) => setBulkIdentifiersText(e.target.value)}
                className="field-input w-full font-mono"
              />
              <input
                placeholder="Optional note (e.g. Early Adopters / Corporate Fleet)"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                className="field-input w-full"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-500"
              >
                Grant Free Lifetime Access
              </button>
            </form>
          </div>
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
      adminApi.getBillingSettings(token),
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
            const updated = await adminApi.updateBillingSettings(token, {
              feeKes: billing.feeKes,
              feeUsd: billing.feeUsd,
              defaultTrialDays: billing.defaultTrialDays,
              mpesaPaybill: billing.mpesaPaybill,
              mpesaAccountName: billing.mpesaAccountName,
              mpesaInstructions: billing.mpesaInstructions,
              bankTransferInstructions: billing.bankTransferInstructions,
              usdPaymentLink: billing.usdPaymentLink,
            });
            setBilling(updated);
            onNotify('One-time fee & billing settings saved.');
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

// ============================================================================
// 6. M-PESA STK PUSH & PAYMENT API CONFIGURATION
// ============================================================================

export const MpesaSettingsView: React.FC<{
  token: string;
  isSuperAdmin: boolean;
  onNotify: (msg: string) => void;
}> = ({ token, isSuperAdmin, onNotify }) => {
  const [settings, setSettings] = useState<BillingSettings | null>(null);
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    environment: string;
    message: string;
  } | null>(null);

  // Live End-to-End Test STK Push state
  const [testPhone, setTestPhone] = useState('');
  const [testAmount, setTestAmount] = useState(1);
  const [sendingStk, setSendingStk] = useState(false);
  const [stkResult, setStkResult] = useState<MpesaTestStkResponse | null>(null);
  const [checkingStkStatus, setCheckingStkStatus] = useState(false);
  const [stkStatusRes, setStkStatusRes] = useState<MpesaTestStatusResponse | null>(null);

  // Editable form state
  const [feeKes, setFeeKes] = useState(100);
  const [feeUsd, setFeeUsd] = useState(1);
  const [defaultTrialDays, setDefaultTrialDays] = useState(30);
  const [mpesaAccountName, setMpesaAccountName] = useState('MULIKA MWIZI');

  const [mpesaEnv, setMpesaEnv] = useState<'production' | 'sandbox'>('production');
  const [mpesaTransactionType, setMpesaTransactionType] = useState<string>(
    'CustomerPayBillOnline',
  );
  const [mpesaShortcode, setMpesaShortcode] = useState('');
  const [mpesaPartyB, setMpesaPartyB] = useState('');
  const [mpesaCallbackUrl, setMpesaCallbackUrl] = useState(
    'https://mulika.kkdes.co.ke/api/v1/billing/mpesa/callback',
  );

  // Saved Daraja credentials — populated from server for Super Admin and kept visible after Save
  const [consumerKey, setConsumerKey] = useState('');
  const [consumerSecret, setConsumerSecret] = useState('');
  const [passkey, setPasskey] = useState('');
  const [showSecrets, setShowSecrets] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, payRes] = await Promise.all([
        adminApi.getBillingSettings(token),
        adminApi.listPayments(token, 'ALL'),
      ]);
      setSettings(cfg);
      setPayments(payRes.payments);
      setFeeKes(cfg.feeKes);
      setFeeUsd(cfg.feeUsd);
      setDefaultTrialDays(cfg.defaultTrialDays);
      setMpesaAccountName(cfg.mpesaAccountName || 'MULIKA MWIZI');
      setMpesaEnv(cfg.mpesaEnv === 'sandbox' ? 'sandbox' : 'production');
      setMpesaTransactionType(cfg.mpesaTransactionType || 'CustomerPayBillOnline');
      setMpesaShortcode(cfg.mpesaShortcode || cfg.mpesaPaybill || '');
      setMpesaPartyB(cfg.mpesaPartyB || '');
      setMpesaCallbackUrl(
        cfg.mpesaCallbackUrl || 'https://mulika.kkdes.co.ke/api/v1/billing/mpesa/callback',
      );
      if (cfg.mpesaConsumerKey !== undefined) setConsumerKey(cfg.mpesaConsumerKey);
      if (cfg.mpesaConsumerSecret !== undefined) setConsumerSecret(cfg.mpesaConsumerSecret);
      if (cfg.mpesaPasskey !== undefined) setPasskey(cfg.mpesaPasskey);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestResult(null);
    try {
      const cleanKey = consumerKey.replace(/\s+/g, '');
      const cleanSecret = consumerSecret.replace(/\s+/g, '');
      const cleanPasskey = passkey.replace(/\s+/g, '');
      const payload = {
        feeKes: Number(feeKes) || 100,
        feeUsd: Number(feeUsd) || 1,
        defaultTrialDays: Number(defaultTrialDays) || 30,
        mpesaAccountName: mpesaAccountName.trim() || 'MULIKA MWIZI',
        mpesaEnv,
        mpesaTransactionType,
        mpesaShortcode: mpesaShortcode.replace(/\s+/g, ''),
        mpesaPaybill: mpesaShortcode.replace(/\s+/g, ''),
        mpesaPartyB: (mpesaPartyB || mpesaShortcode).replace(/\s+/g, ''),
        mpesaCallbackUrl: mpesaCallbackUrl.trim(),
        ...(cleanKey ? { mpesaConsumerKey: cleanKey } : {}),
        ...(cleanSecret ? { mpesaConsumerSecret: cleanSecret } : {}),
        ...(cleanPasskey ? { mpesaPasskey: cleanPasskey } : {}),
      };
      const updated = await adminApi.updateBillingSettings(token, payload);
      setSettings(updated);
      if (updated.mpesaConsumerKey !== undefined) setConsumerKey(updated.mpesaConsumerKey);
      if (updated.mpesaConsumerSecret !== undefined) setConsumerSecret(updated.mpesaConsumerSecret);
      if (updated.mpesaPasskey !== undefined) setPasskey(updated.mpesaPasskey);
      onNotify('M-Pesa Daraja API & pricing settings saved securely (AES-256 encrypted).');
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const cleanKey = consumerKey.replace(/\s+/g, '');
      const cleanSecret = consumerSecret.replace(/\s+/g, '');
      const cleanPasskey = passkey.replace(/\s+/g, '');
      // Save any pending edits in the form before testing OAuth so we always test what's shown on screen
      const hasPendingFormEdits =
        isSuperAdmin &&
        Boolean(settings) &&
        (cleanKey !== (settings?.mpesaConsumerKey ?? '') ||
          cleanSecret !== (settings?.mpesaConsumerSecret ?? '') ||
          cleanPasskey !== (settings?.mpesaPasskey ?? '') ||
          mpesaEnv !== (settings?.mpesaEnv ?? 'production') ||
          mpesaShortcode.replace(/\s+/g, '') !== (settings?.mpesaShortcode ?? '') ||
          mpesaPartyB.replace(/\s+/g, '') !== (settings?.mpesaPartyB ?? '') ||
          mpesaTransactionType !== (settings?.mpesaTransactionType ?? 'CustomerPayBillOnline') ||
          mpesaCallbackUrl.trim() !== (settings?.mpesaCallbackUrl ?? ''));
      if (hasPendingFormEdits) {
        const updated = await adminApi.updateBillingSettings(token, {
          mpesaEnv,
          mpesaTransactionType,
          mpesaShortcode: mpesaShortcode.replace(/\s+/g, ''),
          mpesaPaybill: mpesaShortcode.replace(/\s+/g, ''),
          mpesaPartyB: (mpesaPartyB || mpesaShortcode).replace(/\s+/g, ''),
          mpesaCallbackUrl: mpesaCallbackUrl.trim(),
          ...(cleanKey ? { mpesaConsumerKey: cleanKey } : {}),
          ...(cleanSecret ? { mpesaConsumerSecret: cleanSecret } : {}),
          ...(cleanPasskey ? { mpesaPasskey: cleanPasskey } : {}),
        });
        setSettings(updated);
        if (updated.mpesaConsumerKey !== undefined) setConsumerKey(updated.mpesaConsumerKey);
        if (updated.mpesaConsumerSecret !== undefined) setConsumerSecret(updated.mpesaConsumerSecret);
        if (updated.mpesaPasskey !== undefined) setPasskey(updated.mpesaPasskey);
      }
      const res = await adminApi.testMpesaConnection(token);
      setTestResult(res);
      onNotify(res.message);
    } catch (err) {
      const msg = (err as Error).message;
      setTestResult({ ok: false, environment: mpesaEnv, message: msg });
      onNotify(msg);
    } finally {
      setTesting(false);
    }
  };

  const handleSendTestStk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (testPhone.trim().length < 9) {
      onNotify('Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678).');
      return;
    }
    setSendingStk(true);
    setStkResult(null);
    setStkStatusRes(null);
    try {
      const res = await adminApi.testMpesaStkPush(token, {
        phoneNumber: testPhone.trim(),
        amount: Math.max(1, Number(testAmount) || 1),
      });
      setStkResult(res);
      onNotify(res.message);
    } catch (err) {
      const msg = (err as Error).message;
      setStkResult({ ok: false, environment: mpesaEnv, message: msg });
      onNotify(msg);
    } finally {
      setSendingStk(false);
    }
  };

  const handleCheckTestStkStatus = async () => {
    if (!stkResult?.checkoutRequestId) return;
    setCheckingStkStatus(true);
    try {
      const res = await adminApi.queryTestMpesaStkStatus(token, stkResult.checkoutRequestId);
      setStkStatusRes(res);
      onNotify(res.message);
    } catch (err) {
      const msg = (err as Error).message;
      setStkStatusRes({ ok: false, status: 'ERROR', message: msg });
      onNotify(msg);
    } finally {
      setCheckingStkStatus(false);
    }
  };

  if (loading && !settings) {
    return (
      <div className="glass-card p-8 text-center text-xs text-muted">
        Loading M-Pesa API configuration...
      </div>
    );
  }

  const mpesaPayments = payments.filter(
    (p) => p.method === 'MPESA_STK' || p.method === 'MPESA_MANUAL',
  );

  return (
    <div className="space-y-5">
      {/* Header & Live Configuration Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            M-Pesa STK Push &amp; Payment API
          </h1>
          <p className="text-xs text-muted">
            Configure Safaricom Daraja API credentials, verify live OAuth &amp; real STK Push
            prompts, and monitor automated lifetime activations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
              settings?.mpesaStkConfigured
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-300'
            }`}
          >
            {settings?.mpesaStkConfigured ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" /> M-Pesa API Ready (
                {(settings.mpesaEnv || 'production').toUpperCase()})
              </>
            ) : (
              <>
                <AlertCircle className="h-3.5 w-3.5" /> Incomplete M-Pesa Setup
              </>
            )}
          </span>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestConnection()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            {testing ? 'Testing OAuth...' : 'Test OAuth Connection'}
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600/60 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>
      </div>

      {testResult && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs shadow-xs ${
            testResult.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-900 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-200'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          )}
          <div>
            <p className="font-bold">
              Safaricom Daraja OAuth ({testResult.environment.toUpperCase()}):{' '}
              {testResult.ok ? 'Connection Verified' : 'Connection Failed'}
            </p>
            <p className="mt-0.5 opacity-90">{testResult.message}</p>
          </div>
        </div>
      )}

      {/* Configuration Form */}
      <form onSubmit={handleSave} className="space-y-4 text-xs">
        {/* Section 1: Pricing & Trial Defaults */}
        <div className="glass-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <CreditCard className="h-4 w-4 text-blue-600 dark:text-sky-400" />
              License Pricing &amp; Default Trial Period
            </h2>
            <span className="text-[11px] text-muted">
              Applied immediately on the mobile app &amp; public website pricing
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5">
              <span className="font-medium text-muted">Kenya One-Time Fee (KES)</span>
              <input
                disabled={!isSuperAdmin}
                type="number"
                min={1}
                value={feeKes}
                onChange={(e) => setFeeKes(Number(e.target.value))}
                className="field-input w-full font-mono"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-muted">International Fee (USD $)</span>
              <input
                disabled={!isSuperAdmin}
                type="number"
                min={0.5}
                step="0.5"
                value={feeUsd}
                onChange={(e) => setFeeUsd(Number(e.target.value))}
                className="field-input w-full font-mono"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-muted">Default Free Trial (Days)</span>
              <input
                disabled={!isSuperAdmin}
                type="number"
                min={1}
                max={365}
                value={defaultTrialDays}
                onChange={(e) => setDefaultTrialDays(Number(e.target.value))}
                className="field-input w-full font-mono"
              />
            </label>
            <label className="space-y-1.5">
              <span className="font-medium text-muted">M-Pesa Account Reference</span>
              <input
                disabled={!isSuperAdmin}
                maxLength={12}
                value={mpesaAccountName}
                onChange={(e) => setMpesaAccountName(e.target.value)}
                placeholder="MULIKA MWIZI"
                className="field-input w-full uppercase"
              />
            </label>
          </div>
        </div>

        {/* Section 2: Safaricom Daraja API Credentials */}
        <div className="glass-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <KeyRound className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Safaricom M-Pesa Daraja API Credentials
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setShowSecrets((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {showSecrets ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Hide Codes
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Show Saved Codes
                    </>
                  )}
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" /> AES-256-GCM
                Encrypted at Rest
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5">
              <span className="font-medium text-muted">Safaricom Environment</span>
              <select
                disabled={!isSuperAdmin}
                value={mpesaEnv}
                onChange={(e) =>
                  setMpesaEnv(e.target.value === 'sandbox' ? 'sandbox' : 'production')
                }
                className="field-input w-full"
              >
                <option value="production">Production (Live)</option>
                <option value="sandbox">Sandbox (Testing)</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-medium text-muted">Transaction Type</span>
              <select
                disabled={!isSuperAdmin}
                value={mpesaTransactionType}
                onChange={(e) => setMpesaTransactionType(e.target.value)}
                className="field-input w-full"
              >
                <option value="CustomerPayBillOnline">PayBill (CustomerPayBillOnline)</option>
                <option value="CustomerBuyGoodsOnline">Buy Goods / Till</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="font-medium text-muted">Business Shortcode / Store No.</span>
              <input
                disabled={!isSuperAdmin}
                value={mpesaShortcode}
                onChange={(e) => setMpesaShortcode(e.target.value)}
                placeholder="e.g. 4007897"
                className="field-input w-full font-mono"
              />
            </label>

            <label className="space-y-1.5">
              <span className="font-medium text-muted">Party B / Till Number (Optional)</span>
              <input
                disabled={!isSuperAdmin}
                value={mpesaPartyB}
                onChange={(e) => setMpesaPartyB(e.target.value)}
                placeholder="Defaults to Shortcode"
                className="field-input w-full font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="font-medium text-muted">Safaricom STK Callback URL (HTTPS required)</span>
            <div className="flex gap-2">
              <input
                disabled={!isSuperAdmin}
                value={mpesaCallbackUrl}
                onChange={(e) => setMpesaCallbackUrl(e.target.value)}
                placeholder="https://mulika.kkdes.co.ke/api/v1/billing/mpesa/callback"
                className="field-input flex-1 font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(mpesaCallbackUrl);
                  onNotify('Copied M-Pesa callback URL.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>
            </div>
          </label>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <label className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-muted">Daraja Consumer Key</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    settings?.hasConsumerKey
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  {settings?.hasConsumerKey ? 'Saved' : 'Missing'}
                </span>
              </div>
              <input
                disabled={!isSuperAdmin}
                type={showSecrets ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={consumerKey}
                onChange={(e) => setConsumerKey(e.target.value)}
                placeholder="Paste Safaricom Consumer Key"
                className="field-input w-full font-mono"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-muted">Daraja Consumer Secret</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    settings?.hasConsumerSecret
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  {settings?.hasConsumerSecret ? 'Saved' : 'Missing'}
                </span>
              </div>
              <input
                disabled={!isSuperAdmin}
                type={showSecrets ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={consumerSecret}
                onChange={(e) => setConsumerSecret(e.target.value)}
                placeholder="Paste Safaricom Consumer Secret"
                className="field-input w-full font-mono"
              />
            </label>

            <label className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-muted">Lipa Na M-Pesa Online Passkey</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    settings?.hasPasskey
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  {settings?.hasPasskey ? 'Saved' : 'Missing'}
                </span>
              </div>
              <input
                disabled={!isSuperAdmin}
                type={showSecrets ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                value={passkey}
                onChange={(e) => setPasskey(e.target.value)}
                placeholder="Paste Safaricom Online Passkey"
                className="field-input w-full font-mono"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-700/60">
            <p className="max-w-xl text-[11px] text-muted">
              Once saved, users on the mobile app enter their phone number, confirm their M-Pesa
              PIN, and their lifetime license activates automatically via callback &amp; live status
              query.
            </p>
            {isSuperAdmin ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTestConnection()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 dark:border-sky-400/40 dark:bg-sky-500/15 dark:text-sky-300"
                >
                  <Zap className="h-4 w-4" />
                  {testing ? 'Testing...' : 'Test OAuth Config'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {saving ? 'Saving Credentials...' : 'Save M-Pesa API Settings'}
                </button>
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Only Super Admins can edit M-Pesa API credentials.
              </span>
            )}
          </div>
        </div>
      </form>

      {/* Section 3: LIVE END-TO-END TEST STK PUSH (Verify Users Can Actually Pay!) */}
      {isSuperAdmin && (
        <form onSubmit={handleSendTestStk} className="glass-card space-y-4 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Send className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                Live End-to-End Payment Verification (Send Test M-Pesa Prompt)
              </h2>
              <p className="mt-0.5 text-[11px] text-muted">
                Send a real KES 1 M-Pesa PIN prompt to your own Safaricom phone to prove your
                Shortcode, Party B, Passkey, and Callback URL work end-to-end for users.
              </p>
            </div>
            <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-300">
              LIVE DARAJA STK CHECK
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <label className="space-y-1 sm:col-span-5">
              <span className="font-medium text-muted">Test Safaricom Phone Number</span>
              <input
                required
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="e.g. 0712345678 or 254712345678"
                className="field-input w-full font-mono"
              />
            </label>
            <label className="space-y-1 sm:col-span-3">
              <span className="font-medium text-muted">Test Amount (KES)</span>
              <input
                type="number"
                min={1}
                max={10000}
                value={testAmount}
                onChange={(e) => setTestAmount(Number(e.target.value))}
                className="field-input w-full font-mono"
              />
            </label>
            <div className="flex items-end sm:col-span-4">
              <button
                type="submit"
                disabled={sendingStk || !settings?.mpesaStkConfigured}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {sendingStk
                  ? 'Sending M-Pesa Prompt...'
                  : `Send Test Prompt (KES ${Math.max(1, Number(testAmount) || 1)})`}
              </button>
            </div>
          </div>

          {stkResult && (
            <div
              className={`space-y-2.5 rounded-xl border p-4 ${
                stkResult.ok
                  ? 'border-emerald-200 bg-emerald-50/90 text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-100'
                  : 'border-red-200 bg-red-50/90 text-red-950 dark:border-red-400/40 dark:bg-red-500/15 dark:text-red-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-bold">
                  {stkResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                  )}
                  {stkResult.ok
                    ? `STK Prompt Delivered (${stkResult.environment.toUpperCase()})`
                    : `STK Push Failed (${stkResult.stage ?? 'ERROR'}${stkResult.errorCode ? ` • ${stkResult.errorCode}` : ''})`}
                </p>
                {stkResult.ok && stkResult.checkoutRequestId && (
                  <button
                    type="button"
                    disabled={checkingStkStatus}
                    onClick={() => void handleCheckTestStkStatus()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${checkingStkStatus ? 'animate-spin' : ''}`}
                    />
                    {checkingStkStatus ? 'Querying Safaricom...' : 'Check Live Prompt Status'}
                  </button>
                )}
              </div>
              <p>{stkResult.message}</p>
              {stkResult.checkoutRequestId && (
                <p className="font-mono text-[11px] opacity-80">
                  CheckoutRequestID: {stkResult.checkoutRequestId} &bull; Shortcode:{' '}
                  {stkResult.shortcode} &bull; Type: {stkResult.transactionType}
                </p>
              )}
              {stkStatusRes && (
                <div className="rounded-lg border border-slate-300/60 bg-white/80 p-2.5 text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/50 dark:text-slate-100">
                  <strong>Live Safaricom Query ({stkStatusRes.status}):</strong>{' '}
                  {stkStatusRes.message}
                  {stkStatusRes.resultCode ? ` (Code: ${stkStatusRes.resultCode})` : ''}
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {/* Section 4: Recent M-Pesa Transactions */}
      <div className="glass-card overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 dark:border-slate-700/60">
          <h2 className="text-sm font-bold">
            Recent M-Pesa Transactions ({mpesaPayments.length})
          </h2>
          <span className="text-[11px] text-muted">
            Completed M-Pesa transactions activate PAID_LIFETIME automatically
          </span>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-muted dark:border-slate-700/60 dark:bg-slate-900/40">
              <th className="p-3 font-semibold">User</th>
              <th className="p-3 font-semibold">M-Pesa Phone</th>
              <th className="p-3 font-semibold">Amount</th>
              <th className="p-3 font-semibold">Receipt / Ref</th>
              <th className="p-3 font-semibold">Status</th>
              <th className="p-3 font-semibold">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/40">
            {mpesaPayments.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                <td className="p-3">
                  <p className="font-semibold">{p.user?.fullName ?? '—'}</p>
                  <p className="text-[11px] text-muted">{p.user?.email ?? ''}</p>
                </td>
                <td className="p-3 font-mono">{p.payerPhone ?? p.user?.phoneNumber ?? '—'}</td>
                <td className="p-3 font-mono font-semibold">
                  {p.currency} {p.amount}
                </td>
                <td className="p-3 font-mono">
                  {p.transactionRef ?? <span className="text-muted">Awaiting PIN</span>}
                </td>
                <td className="p-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      p.status === 'COMPLETED'
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/30'
                        : p.status === 'PENDING'
                          ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:ring-amber-500/30'
                          : 'bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/20 dark:text-red-300 dark:ring-red-500/30'
                    }`}
                  >
                    {p.status}
                  </span>
                  {p.notes && (
                    <p
                      className="mt-0.5 max-w-[220px] truncate text-[10px] text-muted"
                      title={p.notes}
                    >
                      {p.notes}
                    </p>
                  )}
                </td>
                <td className="p-3 text-muted">{new Date(p.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {mpesaPayments.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted">
                  No M-Pesa transactions yet. Once users pay from the mobile app, receipts appear
                  here automatically.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
