import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2, Pause, Play, RotateCcw, ShieldAlert } from 'lucide-react';
import { LocationRecordItem } from '../api/enterpriseApi';
import { useTheme } from './ThemeProvider';

interface Props {
  locations: LocationRecordItem[];
  heightClass?: string;
  showPlayback?: boolean;
  allowFullscreen?: boolean;
  defaultCenter?: [number, number];
  darkTileUrl?: string;
  lightTileUrl?: string;
  attribution?: string;
  onSelectLocation?: (loc: LocationRecordItem) => void;
}

export const EnterpriseMap: React.FC<Props> = ({
  locations,
  heightClass = 'h-80',
  showPlayback = false,
  allowFullscreen = true,
  defaultCenter = [-1.286389, 36.817223],
  darkTileUrl = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  lightTileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution = '&copy; OpenStreetMap &amp; CARTO',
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

  const authorizedChronological = useMemo(() => {
    return locations
      .filter((l) => l.preciseAuthorized && l.latitude !== null && l.longitude !== null)
      .slice()
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime());
  }, [locations]);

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
    const tile = L.tileLayer(resolvedTheme === 'dark' ? darkTileUrl : lightTileUrl, {
      maxZoom: 19,
      attribution,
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
    tileRef.current = L.tileLayer(
      resolvedTheme === 'dark' ? darkTileUrl : lightTileUrl,
      { maxZoom: 19, attribution },
    ).addTo(mapRef.current);
  }, [resolvedTheme, darkTileUrl, lightTileUrl, attribution]);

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

    // Group polylines per device so routes never jump across different devices
    const byDevice = new Map<string, LocationRecordItem[]>();
    for (const loc of displayedLocations) {
      const arr = byDevice.get(loc.deviceId) ?? [];
      arr.push(loc);
      byDevice.set(loc.deviceId, arr);
    }

    const boundsPts: L.LatLngExpression[] = [];

    for (const [, pts] of byDevice.entries()) {
      if (pts.length > 1) {
        L.polyline(
          pts.map((p) => [p.latitude!, p.longitude!] as [number, number]),
          { color: '#38BDF8', weight: 3, opacity: 0.75, dashArray: '6, 5' },
        ).addTo(group);
      }

      pts.forEach((loc, idx) => {
        const isLatest = idx === pts.length - 1;
        const status = loc.incident?.status ?? loc.incidentStatus ?? 'NORMAL';
        const color =
          status === 'ACTIVE' || status === 'RECOVERY_PENDING'
            ? '#EF4444'
            : status === 'RECOVERED'
              ? '#22C55E'
              : '#2563EB';

        const latLng: [number, number] = [loc.latitude!, loc.longitude!];
        boundsPts.push(latLng);

        if (isLatest) {
          L.circle(latLng, {
            radius: Math.max(15, Math.min(loc.accuracyMeters || 25, 2500)),
            color,
            fillColor: color,
            fillOpacity: 0.14,
            weight: 1.5,
          }).addTo(group);
        }

        const marker = L.circleMarker(latLng, {
          radius: isLatest ? 8 : 5,
          color: '#F8FAFC',
          weight: isLatest ? 2 : 1,
          fillColor: color,
          fillOpacity: isLatest ? 0.95 : 0.65,
        }).addTo(group);

        const freshnessLabel =
          loc.freshness === 'RECENT'
            ? `Recent (${loc.ageMinutes}m ago)`
            : `Historical (${loc.ageMinutes}m ago — NOT live)`;

        marker.bindPopup(
          `<div style="font-size:12px;line-height:1.45;color:#0f172a">
            <strong>${loc.device?.appDeviceId ?? loc.deviceId}</strong><br/>
            <span>${loc.device?.manufacturer ?? ''} ${loc.device?.model ?? ''}</span><br/>
            <span>Status: <b>${status}</b></span><br/>
            <span>Freshness: <b>${freshnessLabel}</b></span><br/>
            <span>Coords: ${loc.latitude!.toFixed(5)}, ${loc.longitude!.toFixed(5)} (±${Math.round(loc.accuracyMeters)}m)</span><br/>
            <span>Recorded: ${new Date(loc.recordedAt).toLocaleString()}</span>
          </div>`,
        );

        if (onSelectLocation) {
          marker.on('click', () => onSelectLocation(loc));
        }
      });
    }

    if (boundsPts.length === 1) {
      map.setView(boundsPts[0], 15);
    } else if (boundsPts.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPts), { padding: [36, 36], maxZoom: 16 });
    }
  }, [displayedLocations, onSelectLocation]);

  const protectedCount = locations.filter((l) => !l.preciseAuthorized).length;

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#071426] p-4'
          : 'relative flex flex-col'
      }
    >
      <div className="relative overflow-hidden rounded-xl border border-slate-500/20">
        <div
          ref={containerRef}
          className={fullscreen ? 'h-[calc(100vh-110px)] w-full' : `${heightClass} w-full`}
        />

        {allowFullscreen && (
          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? 'Exit Full Screen' : 'Full Screen Map'}
            className="absolute right-3 top-3 z-[400] flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#071426]/85 px-2.5 py-1.5 text-xs font-medium text-slate-100 backdrop-blur hover:bg-[#10243D]"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
        )}

        {authorizedChronological.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-[300] flex items-center justify-center bg-[#071426]/55 p-4 text-center backdrop-blur-[2px]">
            <div className="max-w-sm rounded-xl border border-white/15 bg-[#10243D]/90 p-4 text-xs text-slate-200">
              <ShieldAlert className="mx-auto mb-2 h-5 w-5 text-cyan-400" />
              {protectedCount > 0 ? (
                <>
                  <p className="font-semibold text-white">
                    {protectedCount} location record(s) require case authorization
                  </p>
                  <p className="mt-1 text-slate-400">
                    Grant an explicit case-based location authorization under Access &amp; Staff to plot exact GPS coordinates.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-white">No Authorized Lost Mode GPS Records Yet</p>
                  <p className="mt-1 text-slate-400">
                    Mulika Mwizi only collects GPS coordinates during active Lost Mode. Enrolled devices appear here once coordinates sync over HTTPS.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {showPlayback && authorizedChronological.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-500/20 bg-slate-900/40 px-3 py-2 text-xs">
          <button
            type="button"
            onClick={() => {
              if (!playing && (playIndex < 0 || playIndex >= authorizedChronological.length - 1)) {
                setPlayIndex(0);
              }
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-semibold text-white hover:bg-blue-500"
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
            className="inline-flex items-center gap-1 rounded-lg border border-slate-500/30 px-2.5 py-1.5 text-slate-300 hover:bg-white/5"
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
            className="flex-1 accent-sky-400"
          />
          <span className="font-mono text-slate-300">
            Point {(playIndex < 0 ? authorizedChronological.length : playIndex + 1)} /{' '}
            {authorizedChronological.length}
          </span>
        </div>
      )}
    </div>
  );
};
