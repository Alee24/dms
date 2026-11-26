import { ReportPayload } from '../utils/exportReports';

export type StaffRole = 'SUPER_ADMIN' | 'SUPPORT_OFFICER' | 'AUDITOR';

export interface StaffUser {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  countryCode: string;
  role: 'USER' | 'ADMIN';
  staffRole: StaffRole | null;
  mfaEnabled: boolean;
  licenseStatus: string;
  disabled: boolean;
  createdAt: string;
  activeSessionsCount?: number;
}

export interface DashboardData {
  periodDays: number;
  kpis: {
    totalDevices: number;
    devicesAddedPeriod: number;
    activeIncidents: number;
    incidentsAddedPeriod: number;
    recoveredDevices: number;
    recoveredAddedPeriod: number;
    locationUpdates: number;
    locationsAddedPeriod: number;
    pendingTrials: number;
    pendingPayments: number;
  };
  deviceHealth: {
    total: number;
    normal: number;
    lostMode: number;
    recovered: number;
    inactive: number;
  };
  incidentTrends: Array<{ date: string; incidents: number; recovered: number }>;
  activeIncidents: Array<{
    id: string;
    clientIncidentId: string;
    status: string;
    triggerSource: string;
    activatedAt: string;
    device: {
      id: string;
      appDeviceId: string;
      nickname: string | null;
      manufacturer: string | null;
      model: string | null;
      batteryPercent: number | null;
    };
    latestLocation: LocationRecordItem | null;
  }>;
  recentLocations: LocationRecordItem[];
  recentActivity: Array<{
    id: string;
    type: string;
    title: string;
    subtitle: string;
    timestamp: string;
  }>;
  systemHealth: {
    apiStatus: string;
    databaseStatus: string;
    dbPingMs: number;
    uptimeSeconds: number;
    syncFailures24h: number;
    requireCaseAuthForStaff: boolean;
  };
  branding: {
    appName: string;
    tagline: string;
    logoUrl: string;
    defaultTheme: 'dark' | 'light' | 'system';
    mapTileUrl: string;
    mapLightTileUrl: string;
    mapAttribution: string;
    defaultCenterLat: number;
    defaultCenterLng: number;
  };
}

export interface LocationRecordItem {
  id: string;
  deviceId: string;
  incidentId: string | null;
  clientRecordId: string;
  preciseAuthorized: boolean;
  latitude: number | null;
  longitude: number | null;
  approximateLabel: string;
  accuracyMeters: number;
  altitudeMeters: number | null;
  speedMps: number | null;
  provider: string;
  batteryPercent: number | null;
  connectivityStatus: string | null;
  recordedAt: string;
  uploadedAt: string;
  freshness: 'RECENT' | 'HISTORICAL';
  ageMinutes: number;
  device?: {
    id: string;
    appDeviceId: string;
    nickname: string | null;
    manufacturer: string | null;
    model: string | null;
  };
  incident?: {
    id: string;
    clientIncidentId: string;
    status: string;
  } | null;
  incidentStatus?: string;
}

export interface DeviceRegistryItem {
  id: string;
  appDeviceId: string;
  nickname: string | null;
  manufacturer: string | null;
  model: string | null;
  androidVersion: string | null;
  appVersion: string | null;
  enrollmentStatus: string;
  enrolledAt: string;
  lastSyncAt: string | null;
  lastProtectionState: string;
  lastBatteryPercent: number | null;
  lastConnectivity: string | null;
  incidentsCount: number;
  locationsCount: number;
  securityEventsCount: number;
  owner: { id: string; fullName: string; phoneNumber: string | null; email: string } | null;
}

export interface IncidentItem {
  id: string;
  clientIncidentId: string;
  status: string;
  triggerSource: string;
  activatedAt: string;
  recoveredAt: string | null;
  recoveryMethod: string | null;
  notes: string | null;
  durationMinutes: number;
  locationsCount: number;
  device: {
    id: string;
    appDeviceId: string;
    nickname: string | null;
    manufacturer: string | null;
    model: string | null;
  };
  owner: { id: string; fullName: string; phoneNumber: string | null; email: string } | null;
}

export interface SystemSettingsData {
  id: string;
  appName: string;
  tagline: string;
  logoUrl: string;
  defaultTheme: 'dark' | 'light' | 'system';
  locationRetentionDays: number;
  eventRetentionDays: number;
  auditRetentionDays: number;
  mapTileUrl: string;
  mapLightTileUrl: string;
  mapAttribution: string;
  defaultCenterLat: number;
  defaultCenterLng: number;
  requireCaseAuthForStaff: boolean;
  rateLimitPerMinute: number;
  lastBackupAt: string | null;
  backupStatus: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

async function req<T>(path: string, opts: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((opts.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { message: text };
  }
  if (!res.ok) {
    const raw =
      (parsed as { message?: string | string[]; error?: { message?: string } })?.message ??
      (parsed as { error?: { message?: string } })?.error?.message ??
      `Request failed (${res.status})`;
    throw new Error(Array.isArray(raw) ? raw.join(', ') : raw);
  }
  return parsed as T;
}

export const enterpriseApi = {
  login: (identifier: string, password: string, totpCode?: string) =>
    req<{
      mfaRequired?: boolean;
      message?: string;
      accessToken?: string;
      expiresAt?: string;
      user?: StaffUser;
    }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, ...(totpCode ? { totpCode } : {}) }),
    }),

  logout: (token: string) => req('/api/v1/auth/logout', { method: 'POST' }, token),

  setupMfa: (token: string) =>
    req<{ secret: string; otpauthUri: string }>('/api/v1/auth/mfa/setup', { method: 'POST' }, token),

  enableMfa: (token: string, code: string) =>
    req<{ mfaEnabled: boolean; message: string }>(
      '/api/v1/auth/mfa/enable',
      { method: 'POST', body: JSON.stringify({ code }) },
      token,
    ),

  disableMfa: (token: string, code: string) =>
    req<{ mfaEnabled: boolean; message: string }>(
      '/api/v1/auth/mfa/disable',
      { method: 'POST', body: JSON.stringify({ code }) },
      token,
    ),

  listSessions: (token: string) =>
    req<{
      sessions: Array<{
        id: string;
        clientIp: string | null;
        userAgent: string | null;
        createdAt: string;
        expiresAt: string;
        isCurrent: boolean;
      }>;
    }>('/api/v1/auth/sessions', {}, token),

  revokeSession: (token: string, id: string) =>
    req(`/api/v1/auth/sessions/${id}`, { method: 'DELETE' }, token),

  getDashboard: (token: string, days = 7) =>
    req<DashboardData>(`/api/v1/admin/dashboard?days=${days}`, {}, token),

  listDevices: (
    token: string,
    params: {
      search?: string;
      status?: string;
      sortBy?: string;
      sortDir?: string;
      page?: number;
      pageSize?: number;
    },
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return req<{
      items: DeviceRegistryItem[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>(`/api/v1/admin/devices?${qs.toString()}`, {}, token);
  },

  enrollDevice: (
    token: string,
    payload: {
      appDeviceId: string;
      nickname?: string;
      manufacturer?: string;
      model?: string;
      androidVersion?: string;
      appVersion?: string;
      ownerAuthorized: boolean;
    },
  ) =>
    req<{
      device: DeviceRegistryItem;
      deviceCredential: { keyId: string; secret: string };
      recoveryPortalCredential: string;
      warning: string;
    }>('/api/v1/admin/devices/enroll', { method: 'POST', body: JSON.stringify(payload) }, token),

  getDeviceDetails: (token: string, id: string) =>
    req<Record<string, unknown>>(`/api/v1/admin/devices/${id}`, {}, token),

  listIncidents: (token: string, status = 'ALL', search = '') => {
    const qs = new URLSearchParams();
    if (status !== 'ALL') qs.set('status', status);
    if (search.trim()) qs.set('search', search.trim());
    return req<{ incidents: IncidentItem[] }>(`/api/v1/admin/incidents?${qs.toString()}`, {}, token);
  },

  updateIncidentCase: (
    token: string,
    id: string,
    payload: { status?: string; notes?: string },
  ) =>
    req<{ notice: string }>(
      `/api/v1/admin/incidents/${id}/case`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),

  listLocations: (
    token: string,
    params: { deviceId?: string; from?: string; to?: string; search?: string } = {},
  ) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v && v !== 'ALL') qs.set(k, v);
    });
    return req<{
      requireCaseAuthForStaff: boolean;
      authorizedDeviceIds: string[];
      locations: LocationRecordItem[];
    }>(`/api/v1/admin/locations?${qs.toString()}`, {}, token);
  },

  listLocationAuthorizations: (token: string) =>
    req<{
      authorizations: Array<{
        id: string;
        caseReference: string;
        justification: string;
        expiresAt: string;
        revokedAt: string | null;
        createdAt: string;
        device: { id: string; appDeviceId: string; model: string | null };
        staffUser: { id: string; fullName: string; email: string; staffRole: string | null };
        grantedBy: { id: string; fullName: string; email: string };
      }>;
    }>('/api/v1/admin/location-authorizations', {}, token),

  createLocationAuthorization: (
    token: string,
    payload: {
      deviceId: string;
      staffUserId?: string;
      caseReference: string;
      justification: string;
      durationHours?: number;
    },
  ) =>
    req(
      '/api/v1/admin/location-authorizations',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  revokeLocationAuthorization: (token: string, id: string) =>
    req(`/api/v1/admin/location-authorizations/${id}`, { method: 'DELETE' }, token),

  listSecurityEvents: (token: string, category = 'ALL', search = '') => {
    const qs = new URLSearchParams();
    if (category !== 'ALL') qs.set('category', category);
    if (search.trim()) qs.set('search', search.trim());
    return req<{
      events: Array<{
        id: string;
        category: string;
        outcome: string;
        details: string;
        incidentRef: string | null;
        recordedAt: string;
        device: { id: string; appDeviceId: string; model: string | null };
      }>;
    }>(`/api/v1/admin/security-events?${qs.toString()}`, {}, token);
  },

  getSyncMonitoring: (token: string) =>
    req<{
      summary: {
        totalBatches: number;
        acceptedBatches: number;
        failedBatches: number;
        acceptedRecords: number;
        duplicateRecords: number;
        rejectedRecords: number;
        averageLatencyMs: number;
        offlineNotice: string;
      };
      logs: Array<{
        id: string;
        batchId: string;
        recordType: string;
        acceptedCount: number;
        duplicateCount: number;
        rejectedCount: number;
        latencyMs: number | null;
        errorMessage: string | null;
        status: string;
        createdAt: string;
        device: { id: string; appDeviceId: string; model: string | null; lastSyncAt: string | null };
      }>;
      deviceCommunication: Array<{
        id: string;
        appDeviceId: string;
        model: string | null;
        lastSyncAt: string | null;
        enrollmentStatus: string;
      }>;
    }>('/api/v1/admin/sync-monitoring', {}, token),

  fetchReport: (token: string, type: string) =>
    req<ReportPayload>(`/api/v1/admin/reports/${type}`, {}, token),

  listStaff: (token: string) =>
    req<{ staff: StaffUser[] }>('/api/v1/admin/staff', {}, token),

  createStaff: (
    token: string,
    payload: {
      fullName: string;
      email: string;
      phoneNumber?: string;
      password: string;
      staffRole: StaffRole;
    },
  ) =>
    req<{ staff: StaffUser }>(
      '/api/v1/admin/staff',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  updateStaffRole: (
    token: string,
    id: string,
    payload: { staffRole: StaffRole; disabled?: boolean },
  ) =>
    req<{ staff: StaffUser }>(
      `/api/v1/admin/staff/${id}/role`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),

  listRoles: (token: string) =>
    req<{
      roles: Array<{
        id: string;
        code: string;
        name: string;
        description: string;
        permissions: string[];
      }>;
    }>('/api/v1/admin/roles', {}, token),

  listAuditLogs: (token: string, action = 'ALL') => {
    const qs = action !== 'ALL' ? `?action=${encodeURIComponent(action)}` : '';
    return req<{
      auditLogs: Array<{
        id: string;
        actorType: string;
        actorId: string | null;
        action: string;
        outcome: string;
        clientIp: string | null;
        details: Record<string, unknown> | null;
        createdAt: string;
      }>;
    }>(`/api/v1/admin/audit-logs${qs}`, {}, token);
  },

  getSystemHealth: (token: string) =>
    req<{
      status: string;
      timestamp: string;
      api: { uptimeSeconds: number; nodeVersion: string; rssMb: number; heapUsedMb: number; heapTotalMb: number };
      database: {
        connected: boolean;
        pingLatencyMs: number;
        storageMb: number;
        counts: Record<string, number>;
      };
      synchronization: { totalBatches: number; failedBatches: number; averageBatchLatencyMs: number };
      backup: { status: string; lastBackupAt: string | null };
    }>('/api/v1/admin/system-health', {}, token),

  getSystemSettings: (token: string) =>
    req<SystemSettingsData>('/api/v1/admin/settings/system', {}, token),

  updateSystemSettings: (token: string, payload: Partial<SystemSettingsData>) =>
    req<SystemSettingsData>(
      '/api/v1/admin/settings/system',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),

  purgeRetention: (token: string) =>
    req<{ message: string; deletedLocations: number; deletedSecurityEvents: number }>(
      '/api/v1/admin/settings/purge-retention',
      { method: 'POST' },
      token,
    ),
};
