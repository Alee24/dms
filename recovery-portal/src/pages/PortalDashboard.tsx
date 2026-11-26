import React, { useCallback, useEffect, useState } from 'react';
import { portalApi } from '../api/portalApi';
import { RecoveryMap } from '../components/RecoveryMap';
import {
  DeviceOverview,
  IncidentSummary,
  LocationPoint,
  PortalSession,
} from '../types/recovery';

type RangePreset = '1h' | '6h' | '24h' | '7d' | 'custom';

interface PortalDashboardProps {
  session: PortalSession;
  onSignOut: () => void;
}

export const PortalDashboard: React.FC<PortalDashboardProps> = ({
  session,
  onSignOut,
}) => {
  const [overview, setOverview] = useState<DeviceOverview | null>(null);
  const [locations, setLocations] = useState<LocationPoint[]>([]);
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [selectedPoint, setSelectedPoint] = useState<LocationPoint | null>(null);
  const [range, setRange] = useState<RangePreset>('24h');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  const computeTimeWindow = useCallback((): { from?: string; to?: string } => {
    const now = Date.now();
    if (range === 'custom') {
      return {
        from: customFrom ? new Date(customFrom).toISOString() : undefined,
        to: customTo ? new Date(customTo).toISOString() : undefined,
      };
    }
    const hoursMap: Record<Exclude<RangePreset, 'custom'>, number> = {
      '1h': 1,
      '6h': 6,
      '24h': 24,
      '7d': 168,
    };
    return {
      from: new Date(now - hoursMap[range] * 3600_000).toISOString(),
      to: new Date(now).toISOString(),
    };
  }, [range, customFrom, customTo]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const windowParams = computeTimeWindow();
      const [ov, locRes, incRes] = await Promise.all([
        portalApi.getDeviceOverview(session.sessionToken),
        portalApi.getLocations(session.sessionToken, {
          ...windowParams,
          incidentId: selectedIncidentId || undefined,
          limit: 500,
        }),
        portalApi.getIncidents(session.sessionToken),
      ]);
      setOverview(ov);
      setLocations(locRes.records);
      setIncidents(incRes.incidents);
      if (locRes.records.length > 0) {
        setSelectedPoint(locRes.records[0]);
      } else {
        setSelectedPoint(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load recovery data.');
    } finally {
      setLoading(false);
    }
  }, [session.sessionToken, computeTimeWindow, selectedIncidentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopyCoords = async (lat: number, lng: number) => {
    const text = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(`Copied ${text}`);
      setTimeout(() => setCopyFeedback(null), 2500);
    } catch {
      setCopyFeedback(text);
    }
  };

  const handleLogout = async () => {
    try {
      await portalApi.logout(session.sessionToken);
    } catch {
      // continue local cleanup
    }
    onSignOut();
  };

  const latest = selectedPoint ?? overview?.lastKnownLocation ?? null;

  return (
    <div className="portal-shell">
      <header className="portal-topbar">
        <div className="topbar-brand">
          <img src="/logo.png" alt="Mulika Mwizi Logo" className="topbar-logo" />
          <div>
            <div className="topbar-title">Mulika Mwizi</div>
            <div className="topbar-sub">
              Read-Only Recovery Portal &bull;{' '}
              {overview?.device.nickname || session.device.appDeviceId}
            </div>
          </div>
        </div>
        <div className="topbar-actions">
          <span className="pill-readonly">READ-ONLY MODE</span>
          <button type="button" className="btn-secondary" onClick={loadData}>
            Refresh
          </button>
          <button type="button" className="btn-outline" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      </header>

      <main className="portal-main">
        {error && <div className="error-box">{error}</div>}

        <section className="notice-strip">
          Remote device commands are disabled by design. Use authenticated SMS from any mobile
          phone to activate or deactivate Lost Mode. Historical coordinates never imply current
          online reachability.
        </section>

        <section className="summary-grid">
          <article className="metric-card">
            <span className="metric-label">Device Identity</span>
            <strong className="metric-value mono">
              {overview?.device.nickname ?? overview?.device.appDeviceId ?? 'Loading...'}
            </strong>
            <span className="metric-meta">
              {overview?.device.manufacturer} {overview?.device.model} &bull; Android{' '}
              {overview?.device.androidVersion ?? 'Unknown'}
            </span>
          </article>

          <article className="metric-card">
            <span className="metric-label">Recovery Incident Status</span>
            <strong
              className={`metric-value ${
                overview?.activeIncident ? 'status-red' : 'status-green'
              }`}
            >
              {overview?.activeIncident
                ? `ACTIVE (${overview.activeIncident.status})`
                : 'No Active Lost Mode Incident'}
            </strong>
            <span className="metric-meta">
              Total recorded incidents: {overview?.incidentCount ?? 0}
            </span>
          </article>

          <article className="metric-card">
            <span className="metric-label">Last Reported Battery</span>
            <strong className="metric-value">
              {overview?.latestStatus?.batteryPercent != null
                ? `${overview.latestStatus.batteryPercent}%`
                : latest?.batteryPercent != null
                  ? `${latest.batteryPercent}%`
                  : 'Unavailable'}
            </strong>
            <span className="metric-meta">
              {overview?.latestStatus
                ? `${overview.latestStatus.freshness} • ${new Date(
                    overview.latestStatus.recordedAt,
                  ).toLocaleString()}`
                : 'No status telemetry synchronized yet'}
            </span>
          </article>

          <article className="metric-card">
            <span className="metric-label">Last Successful Sync</span>
            <strong className="metric-value">
              {overview?.device.lastSyncAt
                ? new Date(overview.device.lastSyncAt).toLocaleString()
                : 'Never synchronized'}
            </strong>
            <span className="metric-meta">
              Session expires {new Date(session.expiresAt).toLocaleTimeString()}
            </span>
          </article>
        </section>

        <section className="filter-bar">
          <div className="filter-group">
            <span>Time Window:</span>
            {(['1h', '6h', '24h', '7d', 'custom'] as RangePreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                className={range === preset ? 'chip active' : 'chip'}
                onClick={() => setRange(preset)}
              >
                {preset === '1h'
                  ? 'Last Hour'
                  : preset === '6h'
                    ? 'Last 6 Hours'
                    : preset === '24h'
                      ? 'Last 24 Hours'
                      : preset === '7d'
                        ? 'Last 7 Days'
                        : 'Custom'}
              </button>
            ))}
          </div>

          {range === 'custom' && (
            <div className="filter-group">
              <input
                type="datetime-local"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="From date"
              />
              <span>to</span>
              <input
                type="datetime-local"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="To date"
              />
            </div>
          )}

          <div className="filter-group">
            <label htmlFor="incident-select">Incident:</label>
            <select
              id="incident-select"
              value={selectedIncidentId}
              onChange={(e) => setSelectedIncidentId(e.target.value)}
            >
              <option value="">All Recovery Records</option>
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.clientIncidentId} ({inc.status} — {inc.locationCount} fixes)
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="workspace-grid">
          <div className="map-panel">
            <div className="panel-header">
              <h2>Recovery Location Map</h2>
              <span className="muted">
                {loading ? 'Loading records...' : `${locations.length} location fix(es) shown`}
              </span>
            </div>
            <RecoveryMap
              locations={locations}
              selectedId={selectedPoint?.id ?? null}
              onSelect={setSelectedPoint}
            />
          </div>

          <aside className="detail-panel">
            <div className="panel-header">
              <h2>Selected Location Details</h2>
              {latest && (
                <span
                  className={`badge ${
                    latest.freshness === 'RECENT' ? 'badge-recent' : 'badge-historical'
                  }`}
                >
                  {latest.freshness}
                </span>
              )}
            </div>

            {latest ? (
              <div className="detail-body">
                <dl className="kv-list">
                  <div>
                    <dt>Coordinates</dt>
                    <dd className="mono">
                      {latest.latitude.toFixed(6)}, {latest.longitude.toFixed(6)}
                    </dd>
                  </div>
                  <div>
                    <dt>Horizontal Accuracy</dt>
                    <dd>&plusmn;{Math.round(latest.accuracyMeters)} meters</dd>
                  </div>
                  <div>
                    <dt>Recorded Timestamp</dt>
                    <dd>{new Date(latest.recordedAt).toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt>Uploaded Timestamp</dt>
                    <dd>{new Date(latest.uploadedAt).toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt>Location Provider</dt>
                    <dd>{latest.provider.toUpperCase()}</dd>
                  </div>
                  <div>
                    <dt>Battery / Network</dt>
                    <dd>
                      {latest.batteryPercent != null ? `${latest.batteryPercent}%` : 'N/A'} &bull;{' '}
                      {latest.connectivityStatus ?? 'Unknown'}
                    </dd>
                  </div>
                </dl>

                <div className="action-row">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => handleCopyCoords(latest.latitude, latest.longitude)}
                  >
                    Copy Coordinates
                  </button>
                  <a
                    className="btn-secondary"
                    href={`https://www.openstreetmap.org/?mlat=${latest.latitude}&mlon=${latest.longitude}#map=17/${latest.latitude}/${latest.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open in Maps
                  </a>
                </div>
                {copyFeedback && <div className="copy-toast">{copyFeedback}</div>}
              </div>
            ) : (
              <p className="empty-state">
                No synchronized location fixes found for the selected filter window.
              </p>
            )}
          </aside>
        </section>

        <section className="table-panel">
          <div className="panel-header">
            <h2>Recovery Incidents &amp; Downloadable Reports</h2>
          </div>
          {incidents.length === 0 ? (
            <p className="empty-state">No recovery incidents have been synchronized yet.</p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Incident ID</th>
                    <th>Status</th>
                    <th>Activated</th>
                    <th>Recovered</th>
                    <th>Fixes</th>
                    <th>Reports</th>
                  </tr>
                </thead>
                <tbody>
                  {incidents.map((inc) => (
                    <tr key={inc.id}>
                      <td className="mono">{inc.clientIncidentId}</td>
                      <td>
                        <span
                          className={`badge ${
                            inc.status === 'ACTIVE' ? 'badge-recent' : 'badge-historical'
                          }`}
                        >
                          {inc.status}
                        </span>
                      </td>
                      <td>{new Date(inc.activatedAt).toLocaleString()}</td>
                      <td>
                        {inc.recoveredAt ? new Date(inc.recoveredAt).toLocaleString() : '—'}
                      </td>
                      <td>{inc.locationCount}</td>
                      <td className="report-actions">
                        <button
                          type="button"
                          className="btn-small"
                          onClick={() =>
                            portalApi.downloadIncidentReport(
                              session.sessionToken,
                              inc.id,
                              'json',
                            )
                          }
                        >
                          JSON
                        </button>
                        <button
                          type="button"
                          className="btn-small"
                          onClick={() =>
                            portalApi.downloadIncidentReport(
                              session.sessionToken,
                              inc.id,
                              'csv',
                            )
                          }
                        >
                          CSV
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="table-panel">
          <div className="panel-header">
            <h2>Location History Log</h2>
          </div>
          {locations.length === 0 ? (
            <p className="empty-state">No location records in this time range.</p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Recorded At</th>
                    <th>Freshness</th>
                    <th>Latitude</th>
                    <th>Longitude</th>
                    <th>Accuracy</th>
                    <th>Battery</th>
                    <th>Provider</th>
                  </tr>
                </thead>
                <tbody>
                  {locations.map((loc) => (
                    <tr
                      key={loc.id}
                      className={selectedPoint?.id === loc.id ? 'selected-row' : ''}
                      onClick={() => setSelectedPoint(loc)}
                    >
                      <td>{new Date(loc.recordedAt).toLocaleString()}</td>
                      <td>
                        <span
                          className={`badge ${
                            loc.freshness === 'RECENT' ? 'badge-recent' : 'badge-historical'
                          }`}
                        >
                          {loc.freshness}
                        </span>
                      </td>
                      <td className="mono">{loc.latitude.toFixed(6)}</td>
                      <td className="mono">{loc.longitude.toFixed(6)}</td>
                      <td>&plusmn;{Math.round(loc.accuracyMeters)} m</td>
                      <td>{loc.batteryPercent != null ? `${loc.batteryPercent}%` : '—'}</td>
                      <td>{loc.provider}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
