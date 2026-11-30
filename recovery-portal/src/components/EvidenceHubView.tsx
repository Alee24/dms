import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  Camera,
  Download,
  ExternalLink,
  MapPin,
  Mic,
  RefreshCw,
  Search,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import {
  adminApi,
  EvidenceHubResponse,
  EvidencePhotoEntry,
} from '../api/adminApi';
import { LocationRecordItem } from '../api/enterpriseApi';
import { EnterpriseMap } from './EnterpriseMap';

interface Props {
  token: string;
  onOpenDevice: (deviceId: string) => void;
  onNotify: (msg: string) => void;
}

type EvidenceTab = 'all' | 'photos' | 'recordings' | 'locations';

export const EvidenceHubView: React.FC<Props> = ({ token, onOpenDevice, onNotify }) => {
  const [data, setData] = useState<EvidenceHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<EvidenceTab>('all');
  const [deviceFilter, setDeviceFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [lightboxPhoto, setLightboxPhoto] = useState<EvidencePhotoEntry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.listAllEvidence(token, deviceFilter, search);
      setData(res);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, deviceFilter, search, onNotify]);

  useEffect(() => {
    void load();
  }, [load]);

  const mapLocations: LocationRecordItem[] = useMemo(() => {
    if (!data) return [];
    const now = Date.now();
    return data.locations.map((l) => {
      const ageMinutes = Math.max(0, Math.round((now - new Date(l.recordedAt).getTime()) / 60000));
      return {
        id: l.id,
        deviceId: l.deviceId,
        incidentId: l.incident?.id ?? null,
        clientRecordId: l.id,
        incidentStatus: l.incident?.status ?? 'ACTIVE',
        preciseAuthorized: true,
        latitude: l.latitude,
        longitude: l.longitude,
        approximateLabel: `${l.latitude.toFixed(5)}, ${l.longitude.toFixed(5)}`,
        accuracyMeters: l.accuracyMeters,
        altitudeMeters: null,
        speedMps: null,
        provider: l.provider,
        batteryPercent: l.batteryPercent,
        connectivityStatus: l.connectivityStatus,
        recordedAt: l.recordedAt,
        uploadedAt: l.uploadedAt,
        freshness: ageMinutes <= 30 ? 'RECENT' : 'HISTORICAL',
        ageMinutes,
        device: {
          id: l.deviceId,
          appDeviceId: l.appDeviceId,
          nickname: null,
          manufacturer: l.deviceLabel.split(' ')[0] ?? 'Android',
          model: l.deviceLabel.split(' ').slice(1).join(' ') || null,
        },
        incident: l.incident
          ? {
              id: l.incident.id,
              clientIncidentId: l.incident.clientIncidentId,
              status: l.incident.status,
            }
          : null,
      };
    });
  }, [data]);

  const summary = data?.summary ?? {
    totalPhotos: 0,
    totalRecordings: 0,
    totalLocations: 0,
    triggeredDevicesCount: 0,
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Triggered Evidence Hub — Photos, Audio &amp; Locations
          </h1>
          <p className="text-xs text-muted">
            Showing evidence strictly from triggered phones in Alert Mode. Idle devices never upload
            photos, audio, or GPS coordinates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-600/60 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Evidence
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="glass-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Front-Camera Photos</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-sky-400">
              <Camera className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">{summary.totalPhotos}</p>
          <p className="mt-0.5 text-[11px] text-muted">Captured on trigger, movement &amp; touch</p>
        </div>

        <div className="glass-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Audio Recordings</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
              <Mic className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">{summary.totalRecordings}</p>
          <p className="mt-0.5 text-[11px] text-muted">Ambient recovery clips from triggered phones</p>
        </div>

        <div className="glass-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Triggered GPS Fixes</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <MapPin className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">{summary.totalLocations}</p>
          <p className="mt-0.5 text-[11px] text-muted">Plotted live on OpenStreetMap</p>
        </div>

        <div className="glass-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Triggered Devices</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-mono text-2xl font-extrabold">{summary.triggeredDevicesCount}</p>
          <p className="mt-0.5 text-[11px] text-muted">Phones with recorded alarm incidents</p>
        </div>
      </div>

      {/* Filters & Tabs */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All Evidence'],
              ['photos', `Photos (${summary.totalPhotos})`],
              ['recordings', `Recordings (${summary.totalRecordings})`],
              ['locations', `Locations & Map (${summary.totalLocations})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === k
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter device or model..."
              className="field-input w-full pl-9 text-xs"
            />
          </div>
          <select
            value={deviceFilter}
            onChange={(e) => setDeviceFilter(e.target.value)}
            className="field-input text-xs"
          >
            <option value="ALL">All Triggered Devices</option>
            {(data?.devices ?? []).map((d) => (
              <option key={d.id} value={d.id}>
                {d.appDeviceId} {d.model ? `(${d.model})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SECTION A: LIVE OPENSTREETMAP FOR TRIGGERED ALARMS */}
      {(tab === 'all' || tab === 'locations') && (
        <div className="glass-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <MapPin className="h-4 w-4 text-red-600 dark:text-red-400" />
                Live Triggered Alarms on OpenStreetMap ({mapLocations.length} GPS fixes)
              </h2>
              <p className="text-[11px] text-muted">
                Pulsing red beacons mark active alarms. Click any marker for exact coordinates,
                battery, and direct OpenStreetMap navigation.
              </p>
            </div>
          </div>

          <EnterpriseMap
            locations={mapLocations}
            heightClass={tab === 'locations' ? 'h-[460px]' : 'h-80'}
            showPlayback
            onSelectLocation={(loc) => onOpenDevice(loc.deviceId)}
          />

          {tab === 'locations' && (data?.locations.length ?? 0) > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700/60">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-muted dark:border-slate-700/60 dark:bg-slate-900/40">
                    <th className="p-3 font-semibold">Device &amp; Owner</th>
                    <th className="p-3 font-semibold">Alarm Status</th>
                    <th className="p-3 font-semibold">Coordinates</th>
                    <th className="p-3 font-semibold">Battery</th>
                    <th className="p-3 font-semibold">Recorded</th>
                    <th className="p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/40">
                  {(data?.locations ?? []).slice(0, 60).map((loc) => {
                    const osmUrl = `https://www.openstreetmap.org/?mlat=${loc.latitude.toFixed(6)}&mlon=${loc.longitude.toFixed(6)}#map=17/${loc.latitude.toFixed(6)}/${loc.longitude.toFixed(6)}`;
                    const st = loc.incident?.status ?? 'ACTIVE';
                    return (
                      <tr key={loc.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => onOpenDevice(loc.deviceId)}
                            className="font-mono font-semibold text-blue-600 hover:underline dark:text-sky-400"
                          >
                            {loc.appDeviceId}
                          </button>
                          <p className="text-[11px] text-muted">
                            {loc.owner
                              ? `${loc.owner.fullName} (${loc.owner.phoneNumber ?? loc.owner.email})`
                              : loc.deviceLabel}
                          </p>
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              st === 'ACTIVE' || st === 'RECOVERY_PENDING'
                                ? 'bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/20 dark:text-red-300 dark:ring-red-500/30'
                                : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:ring-emerald-500/30'
                            }`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-[11px]">
                          {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}{' '}
                          <span className="text-muted">(±{Math.round(loc.accuracyMeters)}m)</span>
                        </td>
                        <td className="p-3 font-mono">
                          {loc.batteryPercent !== null ? `${loc.batteryPercent}%` : '—'}
                        </td>
                        <td className="p-3 text-muted">
                          {new Date(loc.recordedAt).toLocaleString()}
                        </td>
                        <td className="p-3">
                          <a
                            href={osmUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-300"
                          >
                            Open OSM <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SECTION B: CAPTURED FRONT-CAMERA PHOTOS */}
      {(tab === 'all' || tab === 'photos') && (
        <div className="glass-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Camera className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                Captured Front-Camera Recovery Photos ({data?.photos.length ?? 0})
              </h2>
              <p className="text-[11px] text-muted">
                Click any photo to inspect full size or download as evidence.
              </p>
            </div>
          </div>

          {(data?.photos.length ?? 0) === 0 ? (
            <div className="surface-subtle rounded-xl p-8 text-center text-xs text-muted">
              No front-camera recovery photos captured yet. Photos upload automatically the moment
              a phone is triggered or moved in Alert Mode.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {(data?.photos ?? []).map((p) => (
                <div
                  key={p.id}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:shadow-md dark:border-slate-700/60 dark:bg-slate-900/50"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(p)}
                    className="relative block w-full overflow-hidden bg-slate-950"
                  >
                    <img
                      src={p.imageDataUrl}
                      alt={p.triggerReason}
                      className="h-44 w-full object-cover transition duration-200 group-hover:scale-105"
                    />
                    <span className="absolute left-2 top-2 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                      {p.triggerReason.replace(/_/g, ' ')}
                    </span>
                    {p.batteryPercent !== null && (
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 backdrop-blur">
                        <Battery className="h-3 w-3" /> {p.batteryPercent}%
                      </span>
                    )}
                  </button>
                  <div className="space-y-1.5 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDevice(p.deviceId)}
                        className="truncate font-mono text-[11px] font-bold text-blue-600 hover:underline dark:text-sky-400"
                      >
                        {p.appDeviceId}
                      </button>
                      <a
                        href={p.imageDataUrl}
                        download={`mulika-photo-${p.clientPhotoId}.jpg`}
                        title="Download photo"
                        className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                    <p className="truncate text-[11px] text-muted">
                      {p.owner ? p.owner.fullName : p.deviceLabel}
                    </p>
                    <p className="text-[10px] text-muted">
                      {new Date(p.recordedAt).toLocaleString()} &bull;{' '}
                      {Math.max(1, Math.round(p.byteSize / 1024))} KB
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION C: AMBIENT AUDIO RECORDINGS */}
      {(tab === 'all' || tab === 'recordings') && (
        <div className="glass-card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Volume2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                Captured Ambient Audio Recordings ({data?.recordings.length ?? 0})
              </h2>
              <p className="text-[11px] text-muted">
                Recorded strictly when Alert Mode is triggered. Play directly in your browser or
                download for law enforcement evidence.
              </p>
            </div>
          </div>

          {(data?.recordings.length ?? 0) === 0 ? (
            <div className="surface-subtle rounded-xl p-8 text-center text-xs text-muted">
              No audio recordings uploaded yet. When a phone running v1.0.2+ triggers Alert Mode
              with microphone permission granted, short ambient recovery clips appear here
              automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              {(data?.recordings ?? []).map((rec) => (
                <div
                  key={rec.id}
                  className="surface-subtle flex flex-col gap-3 rounded-xl p-4 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                        <Mic className="h-4 w-4" />
                      </span>
                      <div>
                        <button
                          type="button"
                          onClick={() => onOpenDevice(rec.deviceId)}
                          className="font-mono font-bold text-blue-600 hover:underline dark:text-sky-400"
                        >
                          {rec.appDeviceId}
                        </button>
                        <p className="text-[11px] text-muted">
                          {rec.owner ? `${rec.owner.fullName} • ` : ''}
                          {rec.deviceLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                        {rec.durationSeconds}s &bull; {rec.triggerReason.replace(/_/g, ' ')}
                      </span>
                      <a
                        href={rec.audioDataUrl}
                        download={`mulika-audio-${rec.clientRecordingId}.m4a`}
                        title="Download audio recording"
                        className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>

                  <audio controls preload="none" src={rec.audioDataUrl} className="h-9 w-full" />

                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Recorded: {new Date(rec.recordedAt).toLocaleString()}</span>
                    <span>
                      {Math.max(1, Math.round(rec.byteSize / 1024))} KB
                      {rec.batteryPercent !== null ? ` • Battery ${rec.batteryPercent}%` : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="glass-card max-h-[90vh] w-full max-w-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
              <div className="flex items-center gap-2 text-xs">
                <Smartphone className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                <span className="font-mono font-bold">{lightboxPhoto.appDeviceId}</span>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-sky-500/20 dark:text-sky-300">
                  {lightboxPhoto.triggerReason.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxPhoto.imageDataUrl}
                  download={`mulika-photo-${lightboxPhoto.clientPhotoId}.jpg`}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-slate-950 p-2">
              <img
                src={lightboxPhoto.imageDataUrl}
                alt={lightboxPhoto.triggerReason}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted">
              <span>
                Owner: <strong className="text-[var(--text-primary)]">{lightboxPhoto.owner?.fullName ?? '—'}</strong> ({lightboxPhoto.deviceLabel})
              </span>
              <span>
                {new Date(lightboxPhoto.recordedAt).toLocaleString()}
                {lightboxPhoto.batteryPercent !== null ? ` • Battery ${lightboxPhoto.batteryPercent}%` : ''}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
