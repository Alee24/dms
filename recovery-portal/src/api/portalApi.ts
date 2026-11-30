import {
  DeviceOverview,
  IncidentSummary,
  LocationPoint,
  PortalSession,
  RecoveryPhoto,
  RecoveryRecording,
} from '../types/recovery';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error?.message) {
        message = Array.isArray(body.error.message)
          ? body.error.message.join(', ')
          : body.error.message;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }

  return res.json() as Promise<T>;
}

export const portalApi = {
  login(appDeviceId: string, recoveryCredential: string): Promise<PortalSession> {
    return request<PortalSession>('/api/v1/portal/auth/login', {
      method: 'POST',
      body: JSON.stringify({ appDeviceId, recoveryCredential }),
    });
  },

  logout(token: string): Promise<{ loggedOut: boolean }> {
    return request('/api/v1/portal/auth/logout', { method: 'POST' }, token);
  },

  getDeviceOverview(token: string): Promise<DeviceOverview> {
    return request('/api/v1/portal/device', { method: 'GET' }, token);
  },

  getLocations(
    token: string,
    params: { from?: string; to?: string; incidentId?: string; limit?: number },
  ): Promise<{ total: number; records: LocationPoint[] }> {
    const qs = new URLSearchParams();
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.incidentId) qs.set('incidentId', params.incidentId);
    if (params.limit) qs.set('limit', String(params.limit));
    return request(`/api/v1/portal/locations?${qs.toString()}`, { method: 'GET' }, token);
  },

  getIncidents(token: string): Promise<{ incidents: IncidentSummary[] }> {
    return request('/api/v1/portal/incidents', { method: 'GET' }, token);
  },

  getPhotos(token: string, limit = 24): Promise<{ photos: RecoveryPhoto[] }> {
    return request(`/api/v1/portal/photos?limit=${limit}`, { method: 'GET' }, token);
  },

  getRecordings(token: string, limit = 24): Promise<{ recordings: RecoveryRecording[] }> {
    return request(`/api/v1/portal/recordings?limit=${limit}`, { method: 'GET' }, token);
  },

  async downloadIncidentReport(
    token: string,
    incidentId: string,
    format: 'json' | 'csv',
  ): Promise<void> {
    const res = await fetch(
      `${API_BASE}/api/v1/portal/incidents/${encodeURIComponent(incidentId)}/report?format=${format}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (!res.ok) {
      throw new Error(`Unable to download report (${res.status})`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dms-incident-${incidentId}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
