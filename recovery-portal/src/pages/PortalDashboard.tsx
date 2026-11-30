import React, { useEffect, useState } from 'react';
import {
  Battery,
  Camera,
  Clock,
  Copy,
  Download,
  ExternalLink,
  LogOut,
  MapPin,
  Mic,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { LocationRecordItem } from '../api/enterpriseApi';
import { portalApi } from '../api/portalApi';
import { EnterpriseMap } from '../components/EnterpriseMap';
import {
  DeviceOverview,
  IncidentSummary,
  LocationPoint,
  PortalSession,
  RecoveryPhoto,
  RecoveryRecording,
} from '../types/recovery';

interface Props {
  session: PortalSession;
  onSignOut: () => void;
}

/**
 * Account-Free Device Owner Recovery Portal Dashboard.
 * Strict single-device isolation: never exposes other devices, admin tools,
 * or any remote activation, deactivation, microphone, or camera controls.
 */
export const PortalDashboard: React.FC<Props> = ({ session, onSignOut }) => {
  const [summary, setSummary] = useState<DeviceOverview | null>(null);
  const [locations, setLocations] = useState<LocationPoint[]>([]);
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [photos, setPhotos] = useState<RecoveryPhoto[]>([]);
  const [recordings, setRecordings] = useState<RecoveryRecording[]>([]);
  const [selectedPhoto, setSelectedPhoto] = useState<RecoveryPhoto | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const deviceId = session.device.appDeviceId;

  const load = async () => {
    setLoading(true);
    try {
      const [sum, locs, incs, phs, recs] = await Promise.all([
        portalApi.getDeviceOverview(session.sessionToken),
        portalApi.getLocations(session.sessionToken, { limit: 200 }),
        portalApi.getIncidents(session.sessionToken),
        portalApi.getPhotos(session.sessionToken, 24).catch(() => ({ photos: [] as RecoveryPhoto[] })),
        portalApi
          .getRecordings(session.sessionToken, 24)
          .catch(() => ({ recordings: [] as RecoveryRecording[] })),
      ]);
      setSummary(sum);
      setLocations(locs.records);
      setIncidents(incs.incidents);
      setPhotos(phs.photos);
      setRecordings(recs.recordings);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [session.sessionToken]);

  const mapLocations: LocationRecordItem[] = locations.map((l) => {
    const ageMs = Date.now() - new Date(l.recordedAt).getTime();
    return {
      id: l.id,
      deviceId,
      incidentId: l.incidentId ?? null,
      clientRecordId: l.clientRecordId ?? l.id,
      preciseAuthorized: true,
      latitude: l.latitude,
      longitude: l.longitude,
      approximateLabel: `${l.latitude.toFixed(5)}, ${l.longitude.toFixed(5)}`,
      accuracyMeters: l.accuracyMeters,
      altitudeMeters: l.altitudeMeters ?? null,
      speedMps: l.speedMps ?? null,
      provider: l.provider,
      batteryPercent: l.batteryPercent ?? null,
      connectivityStatus: l.connectivityStatus ?? null,
      recordedAt: l.recordedAt,
      uploadedAt: l.uploadedAt,
      freshness: ageMs <= 15 * 60_000 ? 'RECENT' : 'HISTORICAL',
      ageMinutes: Math.max(0, Math.round(ageMs / 60_000)),
      device: {
        id: deviceId,
        appDeviceId: deviceId,
        nickname: summary?.device.nickname ?? session.device.nickname,
        manufacturer: summary?.device.manufacturer ?? null,
        model: summary?.device.model ?? null,
      },
      incidentStatus: summary?.activeIncident ? 'ACTIVE' : 'RECOVERED',
    };
  });

  const latest = mapLocations[0] ?? null;

  return (
    <div className="min-h-screen">
      <header className="glass-topbar sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
        <div className="flex items-center gap-3">
          <img src="/logo.png?v=2" alt="Mulika Mwizi" className="h-9 w-9 rounded-lg object-contain" />
          <div>
            <p className="text-sm font-bold">Mulika Mwizi — Owner Recovery View</p>
            <p className="font-mono text-[11px] text-muted">Device: {deviceId}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-sky-400/35 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-sky-400 sm:inline-flex">
            READ-ONLY OWNER PORTAL
          </span>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-500/25 px-3 py-1.5 text-xs hover:bg-white/5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              void portalApi.logout(session.sessionToken).catch(() => undefined);
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 p-4 lg:p-6">
        <div className="glass-card flex items-start gap-3 border-blue-500/30 p-3.5 text-xs">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
          <p className="text-muted">
            This portal is strictly read-only. To activate or deactivate Lost Mode on your phone, send your authenticated SMS command from any mobile phone.
          </p>
        </div>

        {/* Device Overview Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card p-4 text-xs">
            <p className="flex items-center gap-1.5 text-muted">
              <Smartphone className="h-3.5 w-3.5 text-sky-400" /> Device
            </p>
            <p className="mt-1 font-semibold">
              {summary?.device.manufacturer ?? 'Android'} {summary?.device.model ?? ''}
            </p>
            <p className="text-[11px] text-muted">{summary?.device.nickname ?? deviceId}</p>
          </div>
          <div className="glass-card p-4 text-xs">
            <p className="flex items-center gap-1.5 text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Recovery State
            </p>
            <p
              className={`mt-1 text-base font-bold ${
                summary?.activeIncident ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {summary?.activeIncident ? 'LOST MODE ACTIVE' : 'NORMAL / RECOVERED'}
            </p>
          </div>
          <div className="glass-card p-4 text-xs">
            <p className="flex items-center gap-1.5 text-muted">
              <Battery className="h-3.5 w-3.5 text-emerald-400" /> Last Battery
            </p>
            <p className="mt-1 text-base font-bold">
              {summary?.latestStatus?.batteryPercent !== null &&
              summary?.latestStatus?.batteryPercent !== undefined
                ? `${summary.latestStatus.batteryPercent}%`
                : 'Not reported'}
            </p>
          </div>
          <div className="glass-card p-4 text-xs">
            <p className="flex items-center gap-1.5 text-muted">
              <Clock className="h-3.5 w-3.5 text-sky-400" /> Last Sync
            </p>
            <p className="mt-1 font-medium">
              {summary?.device.lastSyncAt
                ? new Date(summary.device.lastSyncAt).toLocaleString()
                : 'No sync received yet'}
            </p>
          </div>
        </section>

        {/* Map + Last Known Location */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="glass-card p-4 lg:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <MapPin className="h-4 w-4 text-sky-400" /> Movement History &amp; Route Playback ({mapLocations.length} pts)
            </h2>
            <EnterpriseMap locations={mapLocations} heightClass="h-96" showPlayback allowFullscreen />
          </div>

          <div className="glass-card space-y-4 p-4 text-xs">
            <h2 className="text-sm font-semibold">Last Known Location</h2>
            {latest ? (
              <>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                    latest.freshness === 'RECENT'
                      ? 'bg-red-500/20 text-red-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}
                >
                  {latest.freshness === 'RECENT'
                    ? `Recent (${latest.ageMinutes}m ago)`
                    : `Historical (${latest.ageMinutes}m ago — NOT live)`}
                </span>
                <div className="space-y-2 rounded-xl border border-slate-500/20 bg-slate-900/30 p-3 font-mono">
                  <p>Lat: {latest.latitude!.toFixed(6)}</p>
                  <p>Lng: {latest.longitude!.toFixed(6)}</p>
                  <p>Accuracy: ±{Math.round(latest.accuracyMeters)}m</p>
                  <p>Recorded: {new Date(latest.recordedAt).toLocaleString()}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${latest.latitude}, ${latest.longitude}`);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2500);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 font-semibold text-white"
                  >
                    <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy Coordinates'}
                  </button>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${latest.latitude}&mlon=${latest.longitude}#map=16/${latest.latitude}/${latest.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 px-3 py-2 font-semibold text-sky-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> OpenStreetMap
                  </a>
                </div>
              </>
            ) : (
              <p className="text-muted">No recovery GPS locations uploaded yet.</p>
            )}

            <div className="border-t border-slate-500/15 pt-3">
              <h3 className="mb-2 text-xs font-semibold">Recovery Timeline ({incidents.length})</h3>
              <div className="max-h-44 space-y-2 overflow-y-auto">
                {incidents.map((inc) => (
                  <div key={inc.id} className="rounded-lg border border-slate-500/15 p-2">
                    <div className="flex justify-between">
                      <span className="font-mono font-semibold">{inc.clientIncidentId}</span>
                      <span className="text-[10px] text-sky-400">{inc.status}</span>
                    </div>
                    <p className="text-[10px] text-muted">
                      Activated: {new Date(inc.activatedAt).toLocaleString()}
                    </p>
                  </div>
                ))}
                {incidents.length === 0 && (
                  <p className="text-muted">No recovery incidents recorded.</p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Alert Mode Front-Camera Recovery Photos */}
        <section className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Camera className="h-4 w-4 text-sky-400" />
              Alert Mode Front-Camera Recovery Photos ({photos.length})
            </h2>
            <span className="text-[11px] text-muted">
              Captured only while Alert Mode is active (on trigger, movement, or screen use)
            </span>
          </div>
          {photos.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">
              No Alert Mode recovery photos uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSelectedPhoto(photo)}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left transition hover:border-blue-400 dark:border-slate-700/60 dark:bg-slate-900/40 dark:hover:border-sky-400/60"
                >
                  <img
                    src={photo.imageDataUrl}
                    alt={`Recovery capture ${photo.triggerReason}`}
                    className="h-32 w-full object-cover transition group-hover:scale-105"
                  />
                  <div className="p-2 text-[10px]">
                    <p className="truncate font-semibold text-blue-700 dark:text-sky-400">
                      {photo.triggerReason.replace(/_/g, ' ')}
                    </p>
                    <p className="text-muted">
                      {new Date(photo.recordedAt).toLocaleString()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Alert Mode Ambient Audio Recordings */}
        <section className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Mic className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              Alert Mode Ambient Audio Recordings ({recordings.length})
            </h2>
            <span className="text-[11px] text-muted">
              Captured only while Alert Mode is active on your triggered phone
            </span>
          </div>
          {recordings.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">
              No Alert Mode audio recordings uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {recordings.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700/60 dark:bg-slate-900/40"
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Download className="h-3 w-3" /> Save
                    </a>
                  </div>
                  <audio controls preload="metadata" src={rec.audioDataUrl} className="h-9 w-full" />
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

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
                <p className="font-semibold text-sky-400">
                  {selectedPhoto.triggerReason.replace(/_/g, ' ')}
                </p>
                <p className="text-muted">
                  Captured: {new Date(selectedPhoto.recordedAt).toLocaleString()}
                  {selectedPhoto.batteryPercent !== null
                    ? ` • Battery ${selectedPhoto.batteryPercent}%`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhoto(null)}
                className="rounded-lg border border-slate-500/25 p-1.5 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={selectedPhoto.imageDataUrl}
              alt="Alert Mode front-camera recovery capture"
              className="max-h-[70vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
