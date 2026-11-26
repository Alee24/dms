import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Download,
  MapPin,
  Radio,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { DashboardData } from '../api/enterpriseApi';
import { DeviceHealthDonut } from './DeviceHealthDonut';
import { EnterpriseMap } from './EnterpriseMap';

interface Props {
  data: DashboardData;
  periodDays: number;
  onChangePeriod: (days: number) => void;
  onNavigate: (section: string) => void;
  onOpenDevice: (deviceId: string) => void;
  onQuickReport: (type: string, format: 'pdf' | 'csv' | 'xlsx') => void;
}

export const DashboardModule: React.FC<Props> = ({
  data,
  periodDays,
  onChangePeriod,
  onNavigate,
  onOpenDevice,
  onQuickReport,
}) => {
  const { kpis, deviceHealth, activeIncidents, recentLocations, incidentTrends, recentActivity, systemHealth, branding } = data;
  const maxTrend = Math.max(1, ...incidentTrends.map((t) => t.incidents));

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Security Operations Overview</h1>
          <p className="text-xs text-muted">
            Monitor enrolled Mulika Mwizi devices, authorized recovery incidents, and HTTPS location telemetry.
          </p>
        </div>
        <select
          value={periodDays}
          onChange={(e) => onChangePeriod(Number(e.target.value))}
          className="field-input text-xs font-medium"
          aria-label="Dashboard reporting window"
        >
          <option value={7}>Last 7 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={90}>Last 90 Days</option>
        </select>
      </div>

      {/* 4 KPI Cards (Matches Reference Mockup) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="glass-card flex items-center gap-4 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">Total Devices</p>
            <p className="text-2xl font-bold leading-tight">{kpis.totalDevices}</p>
            <p className="text-[11px] text-emerald-400">
              +{kpis.devicesAddedPeriod} in last {periodDays}d
            </p>
          </div>
        </div>

        <div className="glass-card flex items-center gap-4 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">Active Incidents</p>
            <p className="text-2xl font-bold leading-tight">{kpis.activeIncidents}</p>
            <p className="text-[11px] text-amber-400">
              +{kpis.incidentsAddedPeriod} triggered ({periodDays}d)
            </p>
          </div>
        </div>

        <div className="glass-card flex items-center gap-4 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">Recovered Devices</p>
            <p className="text-2xl font-bold leading-tight">{kpis.recoveredDevices}</p>
            <p className="text-[11px] text-emerald-400">
              +{kpis.recoveredAddedPeriod} resolved ({periodDays}d)
            </p>
          </div>
        </div>

        <div className="glass-card flex items-center gap-4 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">Location Updates</p>
            <p className="text-2xl font-bold leading-tight">{kpis.locationUpdates}</p>
            <p className="text-[11px] text-sky-400">
              +{kpis.locationsAddedPeriod} synced ({periodDays}d)
            </p>
          </div>
        </div>
      </section>

      {/* Main 12-Col Grid: Left (Map + Recent Locations) | Right (Active Incidents + Health Donut + Quick Reports) */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          {/* Recovery Map Panel */}
          <div className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <h2 className="text-sm font-semibold">Recovery Map — Authorized Incidents</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:underline"
              >
                View Full Map <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <EnterpriseMap
              locations={recentLocations}
              heightClass="h-72"
              defaultCenter={[branding.defaultCenterLat, branding.defaultCenterLng]}
              darkTileUrl={branding.mapTileUrl}
              lightTileUrl={branding.mapLightTileUrl}
              attribution={branding.mapAttribution}
            />
          </div>

          {/* Recent Location Updates Table */}
          <div className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Recent Location Updates</h2>
              <button
                type="button"
                onClick={() => onNavigate('locations')}
                className="text-xs font-medium text-sky-400 hover:underline"
              >
                All History
              </button>
            </div>

            {recentLocations.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">
                No GPS location uploads received yet. Coordinates are only transmitted during authorized Lost Mode.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-500/20 text-muted">
                      <th className="py-2 pr-3 font-medium">Recorded</th>
                      <th className="py-2 pr-3 font-medium">Device ID</th>
                      <th className="py-2 pr-3 font-medium">Coordinates</th>
                      <th className="py-2 pr-3 font-medium">Accuracy</th>
                      <th className="py-2 pr-3 font-medium">Battery</th>
                      <th className="py-2 font-medium">Freshness</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-500/15">
                    {recentLocations.slice(0, 6).map((loc) => (
                      <tr
                        key={loc.id}
                        onClick={() => onOpenDevice(loc.deviceId)}
                        className="cursor-pointer hover:bg-white/5"
                      >
                        <td className="whitespace-nowrap py-2.5 pr-3 text-muted">
                          {new Date(loc.recordedAt).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-medium">
                          {loc.device?.appDeviceId ?? loc.deviceId.slice(0, 8)}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">
                          {loc.approximateLabel}
                        </td>
                        <td className="py-2.5 pr-3">±{Math.round(loc.accuracyMeters)}m</td>
                        <td className="py-2.5 pr-3">
                          {loc.batteryPercent !== null ? `${loc.batteryPercent}%` : '—'}
                        </td>
                        <td className="py-2.5">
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-5 xl:col-span-4">
          {/* Active Incidents */}
          <div className="glass-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Active Incidents ({activeIncidents.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('incidents')}
                className="text-xs font-medium text-sky-400 hover:underline"
              >
                View All
              </button>
            </div>
            {activeIncidents.length === 0 ? (
              <div className="rounded-lg border border-slate-500/15 bg-slate-900/20 p-4 text-center text-xs text-muted">
                No active Lost Mode incidents right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeIncidents.slice(0, 4).map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => onOpenDevice(inc.device.id)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-500/20 bg-slate-900/30 p-3 text-left hover:border-sky-400/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold">
                        {inc.device.appDeviceId}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {inc.device.manufacturer ?? ''} {inc.device.model ?? 'Android Device'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-block rounded-md bg-red-500/20 px-2 py-0.5 text-[10px] font-semibold text-red-400">
                        Lost Mode
                      </span>
                      <p className="mt-0.5 text-[10px] text-muted">
                        {new Date(inc.activatedAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Device Health Overview */}
          <div className="glass-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Device Health Overview</h2>
            <DeviceHealthDonut
              total={deviceHealth.total}
              normal={deviceHealth.normal}
              lostMode={deviceHealth.lostMode}
              recovered={deviceHealth.recovered}
              inactive={deviceHealth.inactive}
            />
          </div>

          {/* Quick Reports */}
          <div className="glass-card p-4">
            <h2 className="mb-3 text-sm font-semibold">Quick Reports</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onQuickReport('incidents', 'pdf')}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-500/20 bg-slate-900/30 p-3 text-xs font-medium hover:border-sky-400/50"
              >
                <BarChart3 className="h-4 w-4 text-sky-400" />
                <span>Incident PDF</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickReport('location_history', 'csv')}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-500/20 bg-slate-900/30 p-3 text-xs font-medium hover:border-sky-400/50"
              >
                <MapPin className="h-4 w-4 text-sky-400" />
                <span>Location CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickReport('device_inventory', 'xlsx')}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-500/20 bg-slate-900/30 p-3 text-xs font-medium hover:border-sky-400/50"
              >
                <Smartphone className="h-4 w-4 text-sky-400" />
                <span>Inventory Excel</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-500/20 bg-slate-900/30 p-3 text-xs font-medium hover:border-sky-400/50"
              >
                <Download className="h-4 w-4 text-sky-400" />
                <span>All Exports</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Row: Incident Trends + Recent Activity + System Health */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="glass-card p-4">
          <h2 className="mb-3 text-sm font-semibold">Incident Trends ({incidentTrends.length}d)</h2>
          <div className="flex h-32 items-end gap-1.5 pt-2">
            {incidentTrends.map((pt) => {
              const h = Math.max(6, Math.round((pt.incidents / maxTrend) * 100));
              return (
                <div key={pt.date} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    title={`${pt.date}: ${pt.incidents} incident(s), ${pt.recovered} recovered`}
                    className="w-full rounded-t bg-blue-500/75 transition-all hover:bg-sky-400"
                    style={{ height: `${h}%` }}
                  />
                  <span className="text-[9px] text-muted">{pt.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('security-events')}
              className="text-xs text-sky-400 hover:underline"
            >
              Events
            </button>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-xs text-muted">No recorded activity yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {recentActivity.slice(0, 5).map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 border-b border-slate-500/10 pb-1.5 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{item.title}</p>
                    <p className="truncate text-[11px] text-muted">{item.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-muted">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">System Health</h2>
            <button
              type="button"
              onClick={() => onNavigate('health')}
              className="text-xs text-sky-400 hover:underline"
            >
              Details
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted">
                <Radio className="h-3.5 w-3.5 text-emerald-400" /> REST API
              </span>
              <span className="font-semibold text-emerald-400">{systemHealth.apiStatus}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> PostgreSQL
              </span>
              <span className="font-mono">{systemHealth.dbPingMs} ms</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted">
                <Activity className="h-3.5 w-3.5 text-sky-400" /> Sync Failures (24h)
              </span>
              <span className="font-mono">{systemHealth.syncFailures24h}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Case-Based Location Guard</span>
              <span className="font-semibold text-sky-400">
                {systemHealth.requireCaseAuthForStaff ? 'Enforced' : 'Standard'}
              </span>
            </div>
            <div className="rounded-lg border border-blue-500/25 bg-blue-500/10 p-2 text-[11px] text-slate-300">
              SMS remains the exclusive remote activation &amp; deactivation channel. Zero internet device control.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
