import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { LocationPoint } from '../types/recovery';

interface RecoveryMapProps {
  locations: LocationPoint[];
  selectedId: string | null;
  onSelect: (point: LocationPoint) => void;
}

export const RecoveryMap: React.FC<RecoveryMapProps> = ({
  locations,
  selectedId,
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-1.2921, 36.8219], // Default Nairobi viewport until records load
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    if (locations.length === 0) return;

    // Chronological route (oldest -> newest)
    const chronological = [...locations].sort(
      (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime(),
    );

    const latLngs: [number, number][] = chronological.map((p) => [
      p.latitude,
      p.longitude,
    ]);

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#2563EB',
        weight: 3,
        opacity: 0.85,
      }).addTo(group);
    }

    const newest = chronological[chronological.length - 1];

    chronological.forEach((point, idx) => {
      const isLatest = idx === chronological.length - 1;
      const isSelected = point.id === selectedId;
      const color =
        isLatest && point.freshness === 'RECENT'
          ? '#DC2626'
          : isLatest
            ? '#D97706'
            : '#2563EB';

      const marker = L.circleMarker([point.latitude, point.longitude], {
        radius: isLatest || isSelected ? 9 : 6,
        color: '#F8FAFC',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      });

      marker.bindPopup(
        `<div style="font-family: Inter, Roboto, sans-serif; font-size: 12px; line-height: 1.4;">
          <strong>${isLatest ? 'Latest Recorded Fix' : 'Historical Fix'} (${point.freshness})</strong><br/>
          Lat/Lng: ${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}<br/>
          Accuracy: &plusmn;${Math.round(point.accuracyMeters)} m<br/>
          Recorded: ${new Date(point.recordedAt).toLocaleString()}<br/>
          ${point.batteryPercent !== null ? `Battery: ${point.batteryPercent}%` : ''}
        </div>`,
      );
      marker.on('click', () => onSelect(point));
      marker.addTo(group);

      if (isLatest) {
        L.circle([point.latitude, point.longitude], {
          radius: Math.max(point.accuracyMeters, 5),
          color,
          fillColor: color,
          fillOpacity: 0.14,
          weight: 1,
        }).addTo(group);
      }
    });

    if (latLngs.length === 1) {
      map.setView([newest.latitude, newest.longitude], 16);
    } else {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 16 });
    }
  }, [locations, selectedId, onSelect]);

  return (
    <div
      ref={containerRef}
      className="dms-map-container"
      role="region"
      aria-label="Recovery location history map"
    />
  );
};
