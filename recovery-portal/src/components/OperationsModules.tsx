import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Battery,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  KeyRound,
  Lock,
  MapPin,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import { adminApi, RecoveryPhotoItem, RecoveryRecordingItem } from '../api/adminApi';
import {
  DeviceRegistryItem,
  enterpriseApi,
  IncidentItem,
  LocationRecordItem,
} from '../api/enterpriseApi';
import { EnterpriseMap } from './EnterpriseMap';

// ============================================================================
// 1. DEVICE REGISTRY (10-Row Pagination, Search, Sort, Filters, Enroll Modal)
// ============================================================================

export const DevicesRegistryView: React.FC<{
  token: string;
  canWrite: boolean;
  globalSearch: string;
  openEnrollOnMount?: boolean;
  onConsumedEnroll?: () => void;
  onSelectDevice: (deviceId: string) => void;
  onExportInventory: () => void;
  onNotify: (msg: string) => void;
}> = ({
  token,
  canWrite,
  globalSearch,
  openEnrollOnMount,
  onConsumedEnroll,
  onSelectDevice,
  onExportInventory,
  onNotify,
}) => {
  const [search, setSearch] = useState(globalSearch);
  const [status, setStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('enrolledAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<DeviceRegistryItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [showEnroll, setShowEnroll] = useState(false);
  const [appDeviceId, setAppDeviceId] = useState('');
  const [nickname, setNickname] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [androidVersion, setAndroidVersion] = useState('');
  const [ownerAuthorized, setOwnerAuthorized] = useState(false);
  const [enrolledCreds, setEnrolledCreds] = useState<{
    keyId: string;
    secret: string;
    recoveryCredential: string;
    appDeviceId: string;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (globalSearch) setSearch(globalSearch);
  }, [globalSearch]);

  useEffect(() => {
    if (openEnrollOnMount && canWrite) {
      setShowEnroll(true);
      onConsumedEnroll?.();
    }
  }, [openEnrollOnMount, canWrite, onConsumedEnroll]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await enterpriseApi.listDevices(token, {
        search,
        status,
        sortBy,
        sortDir,
        page,
        pageSize: 10,
      });
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, search, status, sortBy, sortDir, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const res = await enterpriseApi.enrollDevice(token, {
        appDeviceId,
        nickname,
        manufacturer,
        model,
        androidVersion,
        appVersion: '1.0.0',
        ownerAuthorized,
      });
      setEnrolledCreds({
        appDeviceId: res.device.appDeviceId,
        keyId: res.deviceCredential.keyId,
        secret: res.deviceCredential.secret,
        recoveryCredential: res.recoveryPortalCredential,
      });
      setAppDeviceId('');
      setNickname('');
      setManufacturer('');
      setModel('');
      setAndroidVersion('');
      setOwnerAuthorized(false);
      onNotify(`Device ${res.device.appDeviceId} enrolled successfully.`);
      await load();
    } catch (e2) {
      setErr((e2 as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Device Registry</h1>
          <p className="text-xs text-muted">
            {total} enrolled Android device(s) — 10-row paginated view with cryptographic device isolation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportInventory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 px-3 py-2 text-xs font-medium hover:bg-white/5"
          >
            <Download className="h-3.5 w-3.5" /> Export Inventory
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={() => {
                setEnrolledCreds(null);
                setShowEnroll(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
            >
              <Plus className="h-3.5 w-3.5" /> Enroll New Device
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="glass-card flex flex-wrap items-center gap-3 p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search Device ID, nickname, manufacturer, model..."
            className="field-input w-full pl-9"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="field-input"
        >
          <option value="ALL">All Enrollment States</option>
          <option value="ENROLLED">Enrolled</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="UNENROLLED">Unenrolled</option>
        </select>
        <select
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => {
            const [field, dir] = e.target.value.split(':');
            setSortBy(field);
            setSortDir(dir as 'asc' | 'desc');
          }}
          className="field-input"
        >
          <option value="enrolledAt:desc">Newest Enrolled</option>
          <option value="lastSyncAt:desc">Recent Sync First</option>
          <option value="model:asc">Model A–Z</option>
          <option value="appDeviceId:asc">Device ID A–Z</option>
        </select>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg border border-slate-500/25 p-2 hover:bg-white/5"
          title="Refresh"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {err && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/15 p-3 text-xs text-red-300">
          {err}
        </div>
      )}

      {/* Desktop Table */}
      <div className="glass-card hidden overflow-x-auto md:block">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-500/20 text-muted">
              <th className="p-3 font-medium">Device ID</th>
              <th className="p-3 font-medium">Hardware / Android</th>
              <th className="p-3 font-medium">App Ver</th>
              <th className="p-3 font-medium">Protection State</th>
              <th className="p-3 font-medium">Last Sync</th>
              <th className="p-3 font-medium">Incidents</th>
              <th className="p-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-500/15">
            {items.map((d) => (
              <tr
                key={d.id}
                onClick={() => onSelectDevice(d.id)}
                className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5"
              >
                <td className="p-3">
                  <p className="font-mono font-semibold">{d.appDeviceId}</p>
                  {d.nickname && <p className="text-[11px] text-muted">{d.nickname}</p>}
                </td>
                <td className="p-3">
                  <p>
                    {d.manufacturer ?? 'Android'} {d.model ?? ''}
                  </p>
                  <p className="text-[11px] text-muted">Android {d.androidVersion ?? '—'}</p>
                </td>
                <td className="p-3 font-mono">{d.appVersion ?? '—'}</td>
                <td className="p-3">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      d.lastProtectionState === 'LOST_MODE'
                        ? 'border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/20 dark:text-red-400'
                        : d.lastProtectionState === 'RECOVERED'
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-400'
                          : 'border border-blue-200 bg-blue-50 text-blue-700 dark:border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-400'
                    }`}
                  >
                    {d.lastProtectionState}
                  </span>
                </td>
                <td className="p-3 text-muted">
                  {d.lastSyncAt ? new Date(d.lastSyncAt).toLocaleString() : 'Never'}
                </td>
                <td className="p-3 font-mono">{d.incidentsCount}</td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDevice(d.id);
                    }}
                    className="rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-300 dark:hover:bg-sky-400/20"
                  >
                    Inspect
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted">
                  No enrolled devices match the current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Responsive Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {items.map((d) => (
          <div
            key={d.id}
            onClick={() => onSelectDevice(d.id)}
            className="glass-card cursor-pointer space-y-2 p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold">{d.appDeviceId}</p>
                <p className="text-xs text-muted">
                  {d.manufacturer ?? 'Android'} {d.model ?? ''} (Android {d.androidVersion ?? '—'})
                </p>
              </div>
              <span className="rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-400">
                {d.lastProtectionState}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>Incidents: {d.incidentsCount}</span>
              <span>
                Last Sync: {d.lastSyncAt ? new Date(d.lastSyncAt).toLocaleDateString() : 'Never'}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* 10-Row Pagination */}
      <div className="flex items-center justify-between text-xs text-muted">
        <span>
          Page {page} of {totalPages} ({total} total devices)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-500/25 px-2.5 py-1.5 disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-500/25 px-2.5 py-1.5 disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Enroll Device Modal */}
      {showEnroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-lg p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold">Enroll Authorized Android Device</h2>
              <button
                type="button"
                onClick={() => setShowEnroll(false)}
                className="rounded-lg border border-slate-500/25 px-2.5 py-1 text-xs"
              >
                Close
              </button>
            </div>

            {enrolledCreds ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 p-3 text-emerald-300">
                  Device enrolled! Copy and deliver the Recovery Portal Credential to the legitimate owner now — it cannot be shown again.
                </div>
                <div className="space-y-2 rounded-xl border border-slate-500/20 bg-slate-900/50 p-3 font-mono">
                  <p>Device ID: {enrolledCreds.appDeviceId}</p>
                  <p>Sync Key ID: {enrolledCreds.keyId}</p>
                  <p>Sync Secret: {enrolledCreds.secret}</p>
                  <p className="text-sky-400">
                    Owner Recovery Credential: {enrolledCreds.recoveryCredential}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(
                      `Device ID: ${enrolledCreds.appDeviceId}\nRecovery Credential: ${enrolledCreds.recoveryCredential}\nKey ID: ${enrolledCreds.keyId}\nSync Secret: ${enrolledCreds.secret}`,
                    );
                    onNotify('Enrollment credentials copied to clipboard.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 font-semibold text-white"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy All Credentials
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnroll} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block text-muted">App Device ID *</label>
                  <input
                    required
                    value={appDeviceId}
                    onChange={(e) => setAppDeviceId(e.target.value)}
                    placeholder="e.g. dms_ke_0145"
                    className="field-input w-full font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-muted">Nickname</label>
                    <input
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="Field Phone 01"
                      className="field-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-muted">Manufacturer</label>
                    <input
                      value={manufacturer}
                      onChange={(e) => setManufacturer(e.target.value)}
                      placeholder="Samsung"
                      className="field-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-muted">Model</label>
                    <input
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      placeholder="Galaxy A54"
                      className="field-input w-full"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-muted">Android Version</label>
                    <input
                      value={androidVersion}
                      onChange={(e) => setAndroidVersion(e.target.value)}
                      placeholder="14"
                      className="field-input w-full"
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
                  <input
                    type="checkbox"
                    checked={ownerAuthorized}
                    onChange={(e) => setOwnerAuthorized(e.target.checked)}
                    required
                    className="mt-0.5"
                  />
                  <span>
                    I confirm explicit legitimate-owner consent under Kenya Data Protection Act (2019) to enroll this device for offline SMS anti-theft and authorized recovery sync.
                  </span>
                </label>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-primary py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Enroll Device &amp; Generate Recovery Credential
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. DEVICE DETAILS VIEW
// ============================================================================

export const DeviceDetailsView: React.FC<{
  token: string;
  deviceId: string;
  isSuperAdmin: boolean;
  onBack: () => void;
  onNotify: (msg: string) => void;
}> = ({ token, deviceId, isSuperAdmin, onBack, onNotify }) => {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [photos, setPhotos] = useState<RecoveryPhotoItem[]>([]);
  const [recordings, setRecordings] = useState<RecoveryRecordingItem[]>([]);
  const [selectedPhoto, setSelectedPhoto] = useState<RecoveryPhotoItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [caseRef, setCaseRef] = useState('');
  const [justification, setJustification] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, phRes, recRes] = await Promise.all([
        enterpriseApi.getDeviceDetails(token, deviceId),
        adminApi.listDevicePhotos(token, deviceId).catch(() => ({ photos: [] as RecoveryPhotoItem[] })),
        adminApi
          .listDeviceRecordings(token, deviceId)
          .catch(() => ({ recordings: [] as RecoveryRecordingItem[] })),
      ]);
      setData(res);
      setPhotos(phRes.photos);
      setRecordings(recRes.recordings);
    } finally {
      setLoading(false);
    }
  }, [token, deviceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGrantCaseAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await enterpriseApi.createLocationAuthorization(token, {
        deviceId,
        caseReference: caseRef,
        justification,
        durationHours: 24,
      });
      setCaseRef('');
      setJustification('');
      onNotify('24-hour case-based location authorization granted and audited.');
      await load();
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  if (loading || !data) {
    return <div className="glass-card p-8 text-center text-xs text-muted">Loading device telemetry...</div>;
  }

  const device = data.device as Record<string, unknown>;
  const latestStatus = data.latestStatus as Record<string, unknown> | null;
  const incidents = (data.incidents as Array<Record<string, unknown>>) ?? [];
  const locations = (data.locations as LocationRecordItem[]) ?? [];
  const syncLogs = (data.syncLogs as Array<Record<string, unknown>>) ?? [];
  const securityEvents = (data.securityEvents as Array<Record<string, unknown>>) ?? [];
  const preciseAuthorized = Boolean(data.preciseLocationAuthorized);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-500/25 px-3 py-1.5 text-xs hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Devices
          </button>
          <div>
            <h1 className="font-mono text-lg font-semibold">{String(device.appDeviceId)}</h1>
            <p className="text-xs text-muted">
              {String(device.manufacturer ?? 'Android')} {String(device.model ?? '')} &bull; Android{' '}
              {String(device.androidVersion ?? '—')} &bull; App v{String(device.appVersion ?? '—')}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-400">
          {String(latestStatus?.protectionState ?? device.enrollmentStatus)}
        </span>
      </div>

      {/* Telemetry Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <Battery className="h-3.5 w-3.5 text-emerald-400" /> Last Battery
          </p>
          <p className="mt-1 text-lg font-bold">
            {latestStatus?.batteryPercent !== undefined && latestStatus?.batteryPercent !== null
              ? `${String(latestStatus.batteryPercent)}%`
              : 'Not reported'}
          </p>
        </div>
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <Wifi className="h-3.5 w-3.5 text-sky-400" /> Last Connectivity
          </p>
          <p className="mt-1 text-lg font-bold">
            {String(latestStatus?.connectivityStatus ?? 'Offline / Unknown')}
          </p>
        </div>
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" /> Incidents
          </p>
          <p className="mt-1 text-lg font-bold">{incidents.length}</p>
        </div>
        <div className="glass-card p-4 text-xs">
          <p className="flex items-center gap-1.5 text-muted">
            <MapPin className="h-3.5 w-3.5 text-sky-400" /> Location Access
          </p>
          <p className="mt-1 text-sm font-semibold">
            {preciseAuthorized ? (
              <span className="text-emerald-400">Case Authorized</span>
            ) : (
              <span className="text-amber-400">Protected (Masked)</span>
            )}
          </p>
        </div>
      </div>

      {/* Case Authorization Gate if Masked */}
      {!preciseAuthorized && isSuperAdmin && (
        <form onSubmit={handleGrantCaseAuth} className="glass-card space-y-3 border-amber-500/40 p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <Lock className="h-4 w-4" /> Explicit Case-Based Authorization Required for Precise GPS
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              required
              value={caseRef}
              onChange={(e) => setCaseRef(e.target.value)}
              placeholder="Case Reference (e.g. CASE-2026-041)"
              className="field-input"
            />
            <input
              required
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Owner-verified recovery justification (min 8 chars)"
              className="field-input"
            />
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 font-semibold text-white hover:bg-amber-500"
            >
              Authorize 24h Location Access
            </button>
          </div>
        </form>
      )}

      {/* Map + Capability Report */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="glass-card p-4 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Authorized Device Locations ({locations.length})</h2>
          <EnterpriseMap locations={locations} heightClass="h-72" showPlayback />
        </div>
        <div className="glass-card p-4 text-xs">
          <h2 className="mb-3 text-sm font-semibold">Protection Capability Snapshot</h2>
          {device.capabilityReport ? (
            <pre className="max-h-64 overflow-auto rounded-lg bg-slate-950/60 p-3 font-mono text-[11px] text-sky-300">
              {JSON.stringify(device.capabilityReport, null, 2)}
            </pre>
          ) : (
            <p className="text-muted">
              Capability report will populate when the Android app uploads its next status telemetry record.
            </p>
          )}
        </div>
      </div>

      {/* Incidents, Sync Logs & Security Events */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-card p-4 text-xs">
          <h2 className="mb-3 text-sm font-semibold">Incident History ({incidents.length})</h2>
          {incidents.length === 0 ? (
            <p className="text-muted">No recovery incidents reported for this device.</p>
          ) : (
            <div className="space-y-2">
              {incidents.map((inc) => (
                <div key={String(inc.id)} className="rounded-lg border border-slate-500/20 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{String(inc.clientIncidentId)}</span>
                    <span className="rounded bg-blue-500/20 px-2 py-0.5 text-[10px] font-semibold">
                      {String(inc.status)}
                    </span>
                  </div>
                  <p className="mt-1 text-muted">
                    Trigger: {String(inc.triggerSource)} &bull; Duration: {String(inc.durationMinutes)}m
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card p-4 text-xs">
          <h2 className="mb-3 text-sm font-semibold">
            Security Events ({securityEvents.length}) &amp; Sync Logs ({syncLogs.length})
          </h2>
          {securityEvents.length === 0 && syncLogs.length === 0 ? (
            <p className="text-muted">No synchronized security events or batch logs yet.</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {securityEvents.slice(0, 10).map((ev) => (
                <div key={String(ev.id)} className="rounded-lg border border-slate-500/15 p-2">
                  <div className="flex justify-between">
                    <span className="font-semibold text-sky-400">{String(ev.category)}</span>
                    <span className="text-[10px] text-muted">{String(ev.outcome)}</span>
                  </div>
                  <p className="text-muted">{String(ev.details)}</p>
                </div>
              ))}
              {syncLogs.slice(0, 8).map((lg) => (
                <div key={String(lg.id)} className="rounded-lg border border-slate-500/15 p-2">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>{String(lg.recordType)} ({String(lg.status)})</span>
                    <span>+{String(lg.acceptedCount)} / dup {String(lg.duplicateCount)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Captured Alert Mode Front-Camera Photos & Ambient Audio Recordings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="glass-card p-4 text-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Camera className="h-4 w-4 text-blue-600 dark:text-sky-400" />
              Alert Mode Photos ({photos.length})
            </h2>
            <span className="text-[11px] text-muted">Triggered phones only</span>
          </div>
          {photos.length === 0 ? (
            <p className="py-4 text-muted">No recovery photos uploaded for this device yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPhoto(p)}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left transition hover:border-blue-400 dark:border-slate-700/60 dark:bg-slate-900/50 dark:hover:border-sky-400"
                >
                  <img
                    src={p.imageDataUrl}
                    alt={p.triggerReason}
                    className="h-28 w-full object-cover transition group-hover:scale-105"
                  />
                  <div className="p-2 text-[10px]">
                    <p className="truncate font-semibold text-blue-700 dark:text-sky-400">
                      {p.triggerReason.replace(/_/g, ' ')}
                    </p>
                    <p className="text-muted">{new Date(p.recordedAt).toLocaleString()}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="glass-card p-4 text-xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Mic className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Alert Mode Audio Recordings ({recordings.length})
            </h2>
            <span className="text-[11px] text-muted">Triggered phones only</span>
          </div>
          {recordings.length === 0 ? (
            <p className="py-4 text-muted">No ambient audio clips uploaded for this device yet.</p>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {recordings.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700/60 dark:bg-slate-900/50"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-rose-700 dark:text-rose-400">
                        {rec.triggerReason.replace(/_/g, ' ')}
                        {rec.durationSeconds ? ` (${rec.durationSeconds}s)` : ''}
                      </p>
                      <p className="text-[10px] text-muted">
                        {new Date(rec.recordedAt).toLocaleString()} &bull;{' '}
                        {Math.max(1, Math.round(rec.byteSize / 1024))} KB
                      </p>
                    </div>
                    <a
                      href={rec.audioDataUrl}
                      download={`mulika-audio-${rec.clientRecordingId}.m4a`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Download className="h-3 w-3" /> Save
                    </a>
                  </div>
                  <audio controls preload="metadata" src={rec.audioDataUrl} className="h-9 w-full" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedPhoto(null)}
        >
          <div
            className="glass-card max-w-lg overflow-hidden p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between text-xs">
              <div>
                <p className="font-semibold text-blue-700 dark:text-sky-400">
                  {selectedPhoto.triggerReason.replace(/_/g, ' ')}
                </p>
                <p className="text-muted">
                  Captured: {new Date(selectedPhoto.recordedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={selectedPhoto.imageDataUrl}
                  download={`mulika-photo-${selectedPhoto.clientPhotoId}.jpg`}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedPhoto(null)}
                  className="rounded-lg border border-slate-500/25 p-1.5 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={selectedPhoto.imageDataUrl}
              alt="Alert Mode recovery photo"
              className="max-h-[70vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. INCIDENTS MANAGEMENT (Administrative Case Closure — Never Controls Device)
// ============================================================================

export const IncidentsView: React.FC<{
  token: string;
  canWrite: boolean;
  onOpenDevice: (id: string) => void;
  onNotify: (msg: string) => void;
}> = ({ token, canWrite, onOpenDevice, onNotify }) => {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    const res = await enterpriseApi.listIncidents(token, status, search);
    setIncidents(res.incidents);
  }, [token, status, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCloseCase = async (inc: IncidentItem) => {
    const notes = window.prompt(
      `Administrative case note for ${inc.clientIncidentId}.\n(NOTE: Closing an admin case NEVER sends a remote deactivation command to the phone; SMS remains exclusive.)`,
      inc.notes ?? 'Administrative review completed.',
    );
    if (notes === null) return;
    try {
      const res = await enterpriseApi.updateIncidentCase(token, inc.id, {
        status: 'CLOSED',
        notes,
      });
      onNotify(res.notice);
      await load();
    } catch (e) {
      onNotify((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Incident Management</h1>
        <p className="text-xs text-muted">
          Authenticated device recovery incidents. Administrative case updates never remotely activate or deactivate any Android device.
        </p>
      </div>

      <div className="glass-card flex flex-wrap gap-3 p-3.5">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Incident ID, Device ID, or model..."
          className="field-input min-w-[220px] flex-1"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="field-input">
          <option value="ALL">All Incident States</option>
          <option value="ACTIVE">Active (Lost Mode)</option>
          <option value="RECOVERY_PENDING">Recovery Pending</option>
          <option value="RECOVERED">Recovered</option>
          <option value="CLOSED">Closed (Admin)</option>
        </select>
      </div>

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-500/20 text-muted">
              <th className="p-3 font-medium">Incident</th>
              <th className="p-3 font-medium">Device &amp; Owner</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Activated</th>
              <th className="p-3 font-medium">Recovered / Duration</th>
              <th className="p-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-500/15">
            {incidents.map((inc) => (
              <tr key={inc.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                <td className="p-3">
                  <p className="font-mono font-semibold">{inc.clientIncidentId}</p>
                  <p className="text-[11px] text-muted">{inc.triggerSource}</p>
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => onOpenDevice(inc.device.id)}
                    className="font-mono text-blue-700 hover:underline dark:text-sky-400"
                  >
                    {inc.device.appDeviceId}
                  </button>
                  <p className="text-[11px] text-muted">
                    {inc.owner ? `${inc.owner.fullName} (${inc.owner.phoneNumber ?? inc.owner.email})` : 'Account-free device'}
                  </p>
                </td>
                <td className="p-3">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      inc.status === 'ACTIVE'
                        ? 'border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/20 dark:text-red-400'
                        : inc.status === 'RECOVERED'
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-400'
                          : 'border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-600/40 dark:bg-slate-500/20 dark:text-slate-300'
                    }`}
                  >
                    {inc.status}
                  </span>
                </td>
                <td className="p-3 text-muted">{new Date(inc.activatedAt).toLocaleString()}</td>
                <td className="p-3">
                  <p>{inc.recoveredAt ? new Date(inc.recoveredAt).toLocaleString() : 'Still active'}</p>
                  <p className="text-[11px] text-muted">
                    {inc.durationMinutes} min &bull; {inc.locationsCount} GPS pts
                  </p>
                </td>
                <td className="p-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDevice(inc.device.id)}
                      className="rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-sky-400/40 dark:bg-sky-400/10 dark:text-sky-300"
                    >
                      Inspect
                    </button>
                    {canWrite && inc.status !== 'CLOSED' && (
                      <button
                        type="button"
                        onClick={() => void handleCloseCase(inc)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] hover:bg-slate-100 dark:border-slate-500/30 dark:hover:bg-white/5"
                      >
                        Close Case
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {incidents.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted">
                  No recovery incidents recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ============================================================================
// 4. RECOVERY MAP & LOCATION HISTORY VIEW (With Playback & Case Auth)
// ============================================================================

export const RecoveryMapAndHistoryView: React.FC<{
  token: string;
  mode: 'map' | 'history';
  onOpenDevice: (id: string) => void;
}> = ({ token, mode, onOpenDevice }) => {
  const [locations, setLocations] = useState<LocationRecordItem[]>([]);
  const [requireCaseAuth, setRequireCaseAuth] = useState(true);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(async () => {
    const res = await enterpriseApi.listLocations(token, { search, from, to });
    setLocations(res.locations);
    setRequireCaseAuth(res.requireCaseAuthForStaff);
  }, [token, search, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">
            {mode === 'map' ? 'Recovery Map & Route Playback' : 'Authorized Location History'}
          </h1>
          <p className="text-xs text-muted">
            Authorized Lost Mode GPS records only. Stale coordinates are explicitly labeled Historical and never misrepresented as live.
          </p>
        </div>
        {requireCaseAuth && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-[11px] font-medium text-amber-300">
            <KeyRound className="h-3.5 w-3.5" /> Case-Based Location Authorization Active
          </span>
        )}
      </div>

      <div className="glass-card flex flex-wrap items-center gap-3 p-3.5 text-xs">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by Device ID, model, or provider..."
          className="field-input min-w-[200px] flex-1"
        />
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="field-input"
          aria-label="Start date"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="field-input"
          aria-label="End date"
        />
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg bg-primary px-3.5 py-2 font-semibold text-white"
        >
          Apply Filter
        </button>
      </div>

      {mode === 'map' && (
        <div className="glass-card p-4">
          <EnterpriseMap
            locations={locations}
            heightClass="h-[480px]"
            showPlayback
            allowFullscreen
          />
        </div>
      )}

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-500/20 text-muted">
              <th className="p-3 font-medium">Recorded At</th>
              <th className="p-3 font-medium">Device</th>
              <th className="p-3 font-medium">Coordinates</th>
              <th className="p-3 font-medium">Accuracy</th>
              <th className="p-3 font-medium">Battery</th>
              <th className="p-3 font-medium">Freshness</th>
              <th className="p-3 font-medium">Incident</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-500/15">
            {locations.map((loc) => (
              <tr
                key={loc.id}
                onClick={() => onOpenDevice(loc.deviceId)}
                className="cursor-pointer hover:bg-white/5"
              >
                <td className="whitespace-nowrap p-3 text-muted">
                  {new Date(loc.recordedAt).toLocaleString()}
                </td>
                <td className="p-3 font-mono font-medium">
                  {loc.device?.appDeviceId ?? loc.deviceId.slice(0, 8)}
                </td>
                <td className="p-3 font-mono text-[11px]">{loc.approximateLabel}</td>
                <td className="p-3">±{Math.round(loc.accuracyMeters)}m</td>
                <td className="p-3">
                  {loc.batteryPercent !== null ? `${loc.batteryPercent}%` : '—'}
                </td>
                <td className="p-3">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      loc.freshness === 'RECENT'
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    {loc.freshness === 'RECENT' ? 'Recent' : `Historical (${loc.ageMinutes}m)`}
                  </span>
                </td>
                <td className="p-3 font-mono text-[11px]">
                  {loc.incident?.clientIncidentId ?? '—'}
                </td>
              </tr>
            ))}
            {locations.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted">
                  No synchronized location records found for the selected filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ============================================================================
// 5. SECURITY EVENTS & SYNCHRONIZATION MONITORING
// ============================================================================

export const SecurityEventsAndSyncView: React.FC<{
  token: string;
  mode: 'security' | 'sync';
}> = ({ token, mode }) => {
  const [events, setEvents] = useState<
    Array<{
      id: string;
      category: string;
      outcome: string;
      details: string;
      recordedAt: string;
      device: { appDeviceId: string; model: string | null };
    }>
  >([]);
  const [syncData, setSyncData] = useState<Awaited<
    ReturnType<typeof enterpriseApi.getSyncMonitoring>
  > | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (mode === 'security') {
      void enterpriseApi.listSecurityEvents(token, 'ALL', search).then((r) => setEvents(r.events));
    } else {
      void enterpriseApi.getSyncMonitoring(token).then(setSyncData);
    }
  }, [token, mode, search]);

  if (mode === 'security') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Security Events Register</h1>
          <p className="text-xs text-muted">
            Reported SMS activation/deactivation events, locking outcomes, alarm events, and permission changes. SMS secrets and personal SMS text are never stored.
          </p>
        </div>
        <div className="glass-card p-3.5">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by category, outcome, device ID, or details..."
            className="field-input w-full"
          />
        </div>
        <div className="glass-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-500/20 text-muted">
                <th className="p-3 font-medium">Timestamp</th>
                <th className="p-3 font-medium">Device</th>
                <th className="p-3 font-medium">Category</th>
                <th className="p-3 font-medium">Outcome</th>
                <th className="p-3 font-medium">Sanitized Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-500/15">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="whitespace-nowrap p-3 text-muted">
                    {new Date(ev.recordedAt).toLocaleString()}
                  </td>
                  <td className="p-3 font-mono">{ev.device.appDeviceId}</td>
                  <td className="p-3 font-semibold text-sky-400">{ev.category}</td>
                  <td className="p-3">{ev.outcome}</td>
                  <td className="p-3 text-muted">{ev.details}</td>
                </tr>
              ))}
              {events.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted">
                    No device security events uploaded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Synchronization Monitoring</h1>
        <p className="text-xs text-muted">
          {syncData?.summary.offlineNotice ??
            'Monitors idempotent HTTPS batch uploads, duplicate deduplication, latency, and last device communication.'}
        </p>
      </div>
      {syncData && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="glass-card p-4 text-xs">
              <p className="text-muted">Total Batches</p>
              <p className="mt-1 text-2xl font-bold">{syncData.summary.totalBatches}</p>
            </div>
            <div className="glass-card p-4 text-xs">
              <p className="text-muted">Accepted Records</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {syncData.summary.acceptedRecords}
              </p>
            </div>
            <div className="glass-card p-4 text-xs">
              <p className="text-muted">Duplicates Ignored</p>
              <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-sky-400">
                {syncData.summary.duplicateRecords}
              </p>
            </div>
            <div className="glass-card p-4 text-xs">
              <p className="text-muted">Failed Batches</p>
              <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">
                {syncData.summary.failedBatches}
              </p>
            </div>
            <div className="glass-card p-4 text-xs">
              <p className="text-muted">Avg Latency</p>
              <p className="mt-1 text-2xl font-bold">{syncData.summary.averageLatencyMs} ms</p>
            </div>
          </div>

          <div className="glass-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-500/20 text-muted">
                  <th className="p-3 font-medium">Time</th>
                  <th className="p-3 font-medium">Device</th>
                  <th className="p-3 font-medium">Type</th>
                  <th className="p-3 font-medium">Accepted / Dup / Rej</th>
                  <th className="p-3 font-medium">Latency</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-500/15">
                {syncData.logs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap p-3 text-muted">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3 font-mono">{l.device.appDeviceId}</td>
                    <td className="p-3">{l.recordType}</td>
                    <td className="p-3 font-mono">
                      {l.acceptedCount} / {l.duplicateCount} / {l.rejectedCount}
                    </td>
                    <td className="p-3 font-mono">{l.latencyMs ?? 0} ms</td>
                    <td className="p-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          l.status === 'ACCEPTED'
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-400'
                            : l.status === 'IGNORED_UNTRIGGERED'
                              ? 'border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300'
                              : 'border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/20 dark:text-red-400'
                        }`}
                      >
                        {l.status === 'ACCEPTED' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Shield className="h-3 w-3" />
                        )}
                        {l.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
                {syncData.logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted">
                      No synchronization batches received yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
