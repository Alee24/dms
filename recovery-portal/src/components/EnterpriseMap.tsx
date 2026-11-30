import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { LocationRecordItem } from '../api/enterpriseApi';
import { useTheme } from './ThemeProvider';

type OsmLayerKey = 'osm-standard' | 'osm-topo' | 'osm-dark';

const OSM_LAYERS: Record<
  OsmLayerKey,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  'osm-standard': {
    label: 'OpenStreetMap',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  'osm-topo': {
    label: 'OpenTopoMap',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors, SRTM | OpenTopoMap',
    maxZoom: 17,
  },
  'osm-dark': {
    label: 'OSM Dark',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &amp; CARTO',
    maxZoom: 19,
  },
};

interface Props {
  locations: LocationRecordItem[];
  heightClass?: string;
  showPlayback?: boolean;
  allowFullscreen?: boolean;
  defaultCenter?: [number, number];
  onSelectLocation?: (loc: LocationRecordItem) => void;
}

export const EnterpriseMap: React.FC<Props> = ({
  locations,
  heightClass = 'h-80',
  showPlayback = false,
  allowFullscreen = true,
  defaultCenter = [-1.286389, 36.817223],
  onSelectLocation,
}) => {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [fullscreen, setFullscreen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playIndex, setPlayIndex] = useState<number>(-1);
  const [mapStyle, setMapStyle] = useState<OsmLayerKey>(() =>
    resolvedTheme === 'dark' ? 'osm-dark' : 'osm-standard',
  );

  useEffect(() => {
    setMapStyle((prev) => {
      if (prev === 'osm-topo') return prev;
      return resolvedTheme === 'dark' ? 'osm-dark' : 'osm-standard';
    });
  }, [resolvedTheme]);

  const authorizedChronological = useMemo(() => {
    return locations
      .filter((l) => l.preciseAuthorized && l.latitude !== null && l.longitude !== null)
      .slice()
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
  }, [locations]);

  const activeAlarmCount = useMemo(() => {
    const activeDevices = new Set<string>();
    for (const loc of authorizedChronological) {
      const st = loc.incident?.status ?? loc.incidentStatus ?? '';
      if (st === 'ACTIVE' || st === 'RECOVERY_PENDING') {
        activeDevices.add(loc.deviceId);
      }
    }
    return activeDevices.size;
  }, [authorizedChronological]);

  const displayedLocations = useMemo(() => {
    if (!showPlayback || playIndex < 0 || playIndex >= authorizedChronological.length) {
      return authorizedChronological;
    }
    return authorizedChronological.slice(0, playIndex + 1);
  }, [authorizedChronological, showPlayback, playIndex]);

  useEffect(() => {
    if (!playing) return;
    if (authorizedChronological.length <= 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setPlayIndex((prev) => {
        const next = prev < 0 ? 0 : prev + 1;
        if (next >= authorizedChronological.length) {
          setPlaying(false);
          return authorizedChronological.length - 1;
        }
        return next;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [playing, authorizedChronological.length]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: 12,
      zoomControl: true,
    });
    const cfg = OSM_LAYERS[mapStyle];
    const tile = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileRef.current = tile;
    layerRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    if (tileRef.current) {
      tileRef.current.remove();
    }
    const cfg = OSM_LAYERS[mapStyle];
    tileRef.current = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
    }).addTo(mapRef.current);
  }, [mapStyle]);

  useEffect(() => {
    if (!mapRef.current) return;
    const timer = window.setTimeout(() => mapRef.current?.invalidateSize(), 120);
    return () => window.clearTimeout(timer);
  }, [fullscreen]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (displayedLocations.length === 0) return;

    const byDevice = new Map<string, LocationRecordItem[]>();
    for (const loc of displayedLocations) {
      const arr = byDevice.get(loc.deviceId) ?? [];
      arr.push(loc);
      byDevice.set(loc.deviceId, arr);
    }

    const boundsPts: L.LatLngExpression[] = [];

    for (const [, pts] of byDevice.entries()) {
      const latestPt = pts[pts.length - 1];
      const latestStatus = latestPt.incident?.status ?? latestPt.incidentStatus ?? 'NORMAL';
      const isAlarmActive = latestStatus === 'ACTIVE' || latestStatus === 'RECOVERY_PENDING';

      if (pts.length > 1) {
        L.polyline(
          pts.map((p) => [p.latitude!, p.longitude!] as [number, number]),
          {
            color: isAlarmActive ? '#EF4444' : '#2563EB',
            weight: 3.5,
            opacity: 0.85,
            dashArray: isAlarmActive ? undefined : '6, 5',
          },
        ).addTo(group);
      }

      pts.forEach((loc, idx) => {
        const isLatest = idx === pts.length - 1;
        const status = loc.incident?.status ?? loc.incidentStatus ?? 'NORMAL';
        const isActive = status === 'ACTIVE' || status === 'RECOVERY_PENDING';
        const color = isActive ? '#EF4444' : status === 'RECOVERED' ? '#16A34A' : '#2563EB';

        const latLng: [number, number] = [loc.latitude!, loc.longitude!];
        boundsPts.push(latLng);

        if (isLatest) {
          L.circle(latLng, {
            radius: Math.max(20, Math.min(loc.accuracyMeters || 25, 2500)),
            color,
            fillColor: color,
            fillOpacity: isActive ? 0.18 : 0.12,
            weight: 1.5,
          }).addTo(group);
        }

        const osmUrl = `https://www.openstreetmap.org/?mlat=${loc.latitude!.toFixed(6)}&mlon=${loc.longitude!.toFixed(6)}#map=17/${loc.latitude!.toFixed(6)}/${loc.longitude!.toFixed(6)}`;
        const badgeColor = isActive ? '#dc2626' : status === 'RECOVERED' ? '#15803d' : '#1d4ed8';
        const popupHtml = `
          <div style="font-size:12px;line-height:1.5;color:#0f172a;min-width:200px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
              <strong style="font-family:monospace">${loc.device?.appDeviceId ?? loc.deviceId}</strong>
              <span style="background:${badgeColor};color:#fff;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700">
                ${isActive ? 'ALARM ACTIVE' : status}
              </span>
            </div>
            <div style="color:#475569;font-size:11px;margin-bottom:4px">
              ${loc.device?.manufacturer ?? 'Android'} ${loc.device?.model ?? ''}
            </div>
            <div><b>Coords:</b> ${loc.latitude!.toFixed(5)}, ${loc.longitude!.toFixed(5)} (±${Math.round(loc.accuracyMeters)}m)</div>
            ${loc.batteryPercent !== null && loc.batteryPercent !== undefined ? `<div><b>Battery:</b> ${loc.batteryPercent}%</div>` : ''}
            <div><b>Recorded:</b> ${new Date(loc.recordedAt).toLocaleString()}</div>
            <div style="margin-top:6px">
              <a href="${osmUrl}" target="_blank" rel="noreferrer" style="color:#2563eb;font-weight:600;text-decoration:underline">
                Open in OpenStreetMap &rarr;
              </a>
            </div>
          </div>`;

        let marker: L.Layer;
        if (isLatest && isActive) {
          // Animated pulsing red beacon for active triggered alarms
          const icon = L.divIcon({
            className: '',
            html: '<div class="alarm-beacon-wrap"><div class="alarm-beacon-ring"></div><div class="alarm-beacon-core"></div></div>',
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          });
          const m = L.marker(latLng, { icon }).addTo(group);
          m.bindPopup(popupHtml);
          if (onSelectLocation) m.on('click', () => onSelectLocation(loc));
          marker = m;
        } else {
          const cm = L.circleMarker(latLng, {
            radius: isLatest ? 8 : 5,
            color: '#FFFFFF',
            weight: isLatest ? 2.5 : 1.5,
            fillColor: color,
            fillOpacity: isLatest ? 0.96 : 0.7,
          }).addTo(group);
          cm.bindPopup(popupHtml);
          if (onSelectLocation) cm.on('click', () => onSelectLocation(loc));
          marker = cm;
        }
        void marker;
      });
    }

    if (boundsPts.length === 1) {
      map.setView(boundsPts[0], 15);
    } else if (boundsPts.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPts), { padding: [40, 40], maxZoom: 16 });
    }
  }, [displayedLocations, onSelectLocation]);

  const protectedCount = locations.filter((l) => !l.preciseAuthorized).length;

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-slate-100 p-4 dark:bg-[#071426]'
          : 'relative flex flex-col'
      }
    >
      <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700/60">
        <div
          ref={containerRef}
          className={fullscreen ? 'h-[calc(100vh-110px)] w-full' : `${heightClass} w-full`}
        />

        {/* Top-Right Controls: Active Alarm Pill + Open-Source Map Style + Fullscreen */}
        <div className="absolute right-3 top-3 z-[400] flex flex-wrap items-center gap-2">
          {activeAlarmCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-md">
              <AlertTriangle className="h-3.5 w-3.5 animate-pulse" />
              {activeAlarmCount} Active Alarm{activeAlarmCount > 1 ? 's' : ''} on Map
            </span>
          )}

          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 text-[11px] font-semibold text-slate-700 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-[#071426]/90 dark:text-slate-200">
            <Layers className="ml-1 h-3.5 w-3.5 text-blue-600 dark:text-sky-400" />
            {(['osm-standard', 'osm-topo', 'osm-dark'] as OsmLayerKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setMapStyle(key)}
                className={`rounded-md px-2 py-0.5 transition ${
                  mapStyle === key
                    ? 'bg-primary text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                {OSM_LAYERS[key].label}
              </button>
            ))}
          </div>

          {allowFullscreen && (
            <button
              type="button"
              onClick={() => setFullscreen((f) => !f)}
              title={fullscreen ? 'Exit Full Screen' : 'Full Screen Map'}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow-sm backdrop-blur hover:bg-slate-50 dark:border-slate-700 dark:bg-[#071426]/90 dark:text-slate-100 dark:hover:bg-[#10243D]"
            >
              {fullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              {fullscreen ? 'Exit' : 'Fullscreen'}
            </button>
          )}
        </div>

        {/* Bottom-Left Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] hidden items-center gap-3 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-[#071426]/90 dark:text-slate-200 sm:flex">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-red-500/30" />
            Active Alarm
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Recovered
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Historical Trail
          </span>
        </div>

        {authorizedChronological.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[300] flex items-center justify-center bg-slate-900/35 p-4 text-center backdrop-blur-[1px]">
            <div className="max-w-sm rounded-xl border border-slate-200 bg-white/95 p-4 text-xs text-slate-800 shadow-xl dark:border-white/15 dark:bg-[#10243D]/95 dark:text-slate-200">
              <ShieldAlert className="mx-auto mb-2 h-5 w-5 text-blue-600 dark:text-cyan-400" />
              {protectedCount > 0 ? (
                <>
                  <p className="font-bold">
                    {protectedCount} location record(s) require case authorization
                  </p>
                  <p className="mt-1 text-muted">
                    Authorize access under Staff &amp; Access to plot restricted records.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold">No Triggered Alarm Locations Yet</p>
                  <p className="mt-1 text-muted">
                    DMS Mulika Mwizi only saves GPS coordinates from phones that have been triggered.
                    Once an alarm activates, its live beacon and route appear on OpenStreetMap here.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {showPlayback && authorizedChronological.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-xs dark:border-slate-700/60 dark:bg-slate-900/50">
          <button
            type="button"
            onClick={() => {
              if (!playing && (playIndex < 0 || playIndex >= authorizedChronological.length - 1)) {
                setPlayIndex(0);
              }
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:bg-blue-700"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? 'Pause' : 'Play Route'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setPlayIndex(-1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-white/5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            All ({authorizedChronological.length})
          </button>
          <input
            type="range"
            min={0}
            max={authorizedChronological.length - 1}
            value={playIndex < 0 ? authorizedChronological.length - 1 : playIndex}
            onChange={(e) => {
              setPlaying(false);
              setPlayIndex(Number(e.target.value));
            }}
            className="flex-1 accent-blue-600 dark:accent-sky-400"
          />
          <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
            Point {playIndex < 0 ? authorizedChronological.length : playIndex + 1} /{' '}
            {authorizedChronological.length}
          </span>
        </div>
      )}
    </div>
  );
};
