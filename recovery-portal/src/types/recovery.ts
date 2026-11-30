export type Freshness = 'RECENT' | 'HISTORICAL';

export interface PortalSession {
  sessionToken: string;
  expiresAt: string;
  accessMode: 'READ_ONLY';
  device: {
    appDeviceId: string;
    nickname: string | null;
  };
}

export interface LocationPoint {
  id: string;
  clientRecordId?: string;
  incidentId?: string | null;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters?: number | null;
  speedMps?: number | null;
  provider: string;
  batteryPercent: number | null;
  connectivityStatus: string | null;
  recordedAt: string;
  uploadedAt: string;
  freshness: Freshness;
}

export interface IncidentSummary {
  id: string;
  clientIncidentId: string;
  status: 'ACTIVE' | 'RECOVERY_PENDING' | 'RECOVERED' | 'CLOSED';
  triggerSource: string;
  activatedAt: string;
  recoveredAt: string | null;
  recoveryMethod: string | null;
  locationCount: number;
  notes: string | null;
}

export interface DeviceOverview {
  accessMode: 'READ_ONLY';
  remoteControlSupported: false;
  device: {
    appDeviceId: string;
    nickname: string | null;
    manufacturer: string | null;
    model: string | null;
    androidVersion: string | null;
    appVersion: string | null;
    enrolledAt: string;
    lastSyncAt: string | null;
  };
  latestStatus: {
    protectionState: string;
    batteryPercent: number | null;
    isCharging: boolean | null;
    connectivityStatus: string | null;
    recordedAt: string;
    freshness: Freshness;
  } | null;
  lastKnownLocation: LocationPoint | null;
  activeIncident: {
    id: string;
    clientIncidentId: string;
    status: string;
    activatedAt: string;
    recoveredAt: string | null;
  } | null;
  incidentCount: number;
}

export interface RecoveryPhoto {
  id: string;
  clientPhotoId: string;
  incidentId: string | null;
  triggerReason: string;
  mimeType: string;
  imageDataUrl: string;
  byteSize: number;
  batteryPercent: number | null;
  recordedAt: string;
  uploadedAt: string;
}

export interface RecoveryRecording {
  id: string;
  clientRecordingId: string;
  incidentId: string | null;
  triggerReason: string;
  mimeType: string;
  audioDataUrl: string;
  durationSeconds: number;
  byteSize: number;
  batteryPercent: number | null;
  recordedAt: string;
  uploadedAt: string;
}
