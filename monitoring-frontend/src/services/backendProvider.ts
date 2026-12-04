import { IMonitoringProvider } from './IMonitoringProvider';
import {
  Server,
  ServerDetail,
  Service,
  ServiceDetail,
  ServiceRequest,
  ServiceError,
  LogEntry,
  Alert,
  DependencyGraphData,
  OverviewMetrics,
  GlobalFilterState,
  LatencyMetricSeries,
  RequestTimeSeriesPoint,
  HealthStatus,
  BackendHealthInfo,
  MetricsSummaryResponse,
  ServiceEndpoint,
  ServiceChartData,
  RegisterServerPayload,
  RegisterServicePayload,
  DiscoverServerPayload,
  DiscoverServerResponse,
  UpdateServerPayload,
  ServerUptimePoint,
} from '../types';
import { hasValue } from '../utils/formatters';

const API_BASE_URL =
  import.meta.env.VITE_MONITORING_API_URL !== undefined
    ? import.meta.env.VITE_MONITORING_API_URL.replace(/\/$/, '')
    : (import.meta.env.DEV ? 'http://localhost:5000' : '');

function mapStatus(status?: string): HealthStatus {
  if (!status) return 'offline';
  switch (status.toUpperCase()) {
    case 'UP':
      return 'healthy';
    case 'DOWN':
      return 'critical';
    case 'DEGRADED':
      return 'degraded';
    case 'WARNING':
      return 'warning';
    default:
      return 'offline';
  }
}

function mapCategory(id: string): Service['category'] {
  switch (id) {
    case 'identity':
      return 'identity';
    case 'audit':
      return 'storage';
    case 'live-consult':
      return 'messaging';
    case 'ai-consultation':
    case 'health-profile':
    case 'medical-record':
    case 'lifestyle':
    default:
      return 'core';
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Map a server object from the backend to the UI model.
 * Resource figures come only from node_exporter (`system`); when it is unreachable they
 * stay null and the UI shows "—" instead of a made-up value.
 */
function mapBackendServer(s: any): Server {
  const status: Server['status'] = s.status === 'Healthy' ? 'healthy' : s.status === 'Critical' ? 'critical' : 'degraded';
  const sys = s.system || null;
  const MB = 1024 * 1024;
  const GB = MB * 1024;
  const scale = (v: unknown, unit: number) => (hasValue(v as number) ? (v as number) * unit : null);
  const services: Array<{ id: string }> = Array.isArray(s.services) ? s.services : [];
  return {
    id: s.id,
    name: s.displayName || s.name,
    displayName: s.displayName || s.name,
    ip: s.host || '',
    host: s.host || '',
    port: s.port,
    isCustom: s.isCustom,
    probeResult: s.probeResult,
    description: s.description || '',
    isLocal: s.isLocal ?? false,
    env: s.env || 'PRODUCTION',
    status,
    os: s.os || s.spec?.os || null,
    region: s.region || '',
    uptime: sys?.uptime?.formatted ?? null,
    cpuUsagePercent: hasValue(sys?.cpu?.usagePercent) ? Math.round(sys.cpu.usagePercent) : null,
    memoryUsedBytes: scale(sys?.memory?.usedMb, MB),
    memoryTotalBytes: scale(sys?.memory?.totalMb, MB),
    diskUsedBytes: scale(sys?.disk?.usedGb, GB),
    diskTotalBytes: scale(sys?.disk?.totalGb, GB),
    networkInBytesPerSec: hasValue(sys?.network?.rxBytesSec) ? sys.network.rxBytesSec : null,
    networkOutBytesPerSec: hasValue(sys?.network?.txBytesSec) ? sys.network.txBytesSec : null,
    hostedServices: services.length ? services.map((svc) => svc.id) : (Array.isArray(s.serviceIds) ? s.serviceIds : []),
    maxCapacity: Math.max(services.length || 3, 3),
    servicesData: services,
    databases: s.databases || [],
    upServices: s.upServices ?? 0,
    totalServices: s.totalServices ?? services.length,
    upDatabases: s.upDatabases ?? 0,
    totalDatabases: s.totalDatabases ?? 0,
    system: s.system,
    colocation: s.colocation,
    tier: 'standard',
    complianceStatus: 'compliant',
  } as Server;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export class BackendMonitoringProvider implements IMonitoringProvider {
  private baseUrl: string;

  constructor(baseUrl: string = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  private async fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options?.headers || {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    return res.json();
  }

  async getHealthStatus(): Promise<BackendHealthInfo> {
    try {
      return await this.fetchJson<BackendHealthInfo>('/health');
    } catch (err) {
      console.warn('[BackendProvider] getHealthStatus error:', err);
      return {
        status: 'degraded',
        timestamp: new Date().toISOString(),
        uptimeSeconds: 0,
        monitoring: {
          totalServices: 7,
          servicesUp: 0,
          servicesDown: 7,
          hasMetricsData: false,
        },
      };
    }
  }

  async getMetricsSummary(): Promise<MetricsSummaryResponse> {
    try {
      return await this.fetchJson<MetricsSummaryResponse>('/api/metrics/summary');
    } catch (err) {
      console.warn('[BackendProvider] getMetricsSummary error:', err);
      return {
        success: false,
        timestamp: new Date().toISOString(),
        overview: {
          total: 7,
          up: 0,
          down: 7,
          unknown: 0,
        },
        services: [],
      };
    }
  }

  async getOverviewMetrics(_filter: GlobalFilterState): Promise<OverviewMetrics> {
    try {
      const data = await this.fetchJson<MetricsSummaryResponse>('/api/metrics/summary');
      const ov = data.overview;
      const services = data.services || [];

      // Only services whose last scrape succeeded carry measured values.
      const live = services.filter((s) => s.status === 'UP');
      const totalRps = live.reduce((sum, s) => sum + (s.reqPerSecond || 0), 0);
      const total5xx = live.reduce((sum, s) => sum + (s.total5xx || 0), 0);
      const total4xx = live.reduce((sum, s) => sum + (s.total4xx || 0), 0);
      // Fleet error rate = each service's 5xx rate weighted by its traffic.
      const errorRatePercent =
        totalRps > 0
          ? Math.round((live.reduce((sum, s) => sum + (s.errorRatePercent || 0) * (s.reqPerSecond || 0), 0) / totalRps) * 100) / 100
          : 0;
      // Percentiles cannot be merged across services; report the worst service instead.
      const worst = (key: 'latencyP95Ms' | 'latencyP99Ms') =>
        live.length ? live.reduce((max, s) => Math.max(max, s[key] || 0), 0) : 0;

      return {
        totalRequests: live.reduce((sum, s) => sum + (s.reqTotal || 0), 0),
        requestsDeltaPercent: 0,
        averageRps: Math.round(totalRps * 100) / 100,
        totalErrors: total5xx + total4xx,
        errorRatePercent,
        errorRateDeltaPercent: 0,
        latencyP50Ms: null,
        latencyP90Ms: null,
        latencyP95Ms: worst('latencyP95Ms'),
        latencyP99Ms: worst('latencyP99Ms'),
        activeAlertsCount: ov?.down ?? 0,
        activeIncidentsCount: ov?.down && ov.down > 0 ? 1 : 0,
        systemUptimePercent: ov?.total ? Math.round((ov.up / ov.total) * 100) : 0,
        healthyServicesCount: ov?.up ?? 0,
        degradedServicesCount: 0,
        criticalServicesCount: ov?.down ?? 0,
        totalServicesCount: ov?.total ?? services.length,
        serversCount: 0,
        // No fleet-wide latency time series is served; an empty series renders as "no data".
        latencyHistory: [],
      };
    } catch (err) {
      console.warn('[BackendProvider] getOverviewMetrics error:', err);
      return {
        totalRequests: 0,
        requestsDeltaPercent: 0,
        averageRps: 0,
        totalErrors: 0,
        errorRatePercent: 0,
        errorRateDeltaPercent: 0,
        latencyP50Ms: null,
        latencyP90Ms: null,
        latencyP95Ms: 0,
        latencyP99Ms: 0,
        activeAlertsCount: 0,
        activeIncidentsCount: 0,
        systemUptimePercent: 0,
        healthyServicesCount: 0,
        degradedServicesCount: 0,
        criticalServicesCount: 0,
        totalServicesCount: 0,
        serversCount: 0,
        latencyHistory: [],
      };
    }
  }

  async getServices(_filter: GlobalFilterState): Promise<Service[]> {
    try {
      // Satu request saja ke /api/services — data summary sudah tersedia di field s.summary
      // (duplikasi getMetricsSummary() dihapus untuk mengurangi jumlah network roundtrip)
      const servicesData = await this.fetchJson<{
        success: boolean;
        services: Array<{
          id: string;
          name: string;
          description: string;
          url: string;
          host?: string;
          version?: string;
          metricsUrl?: string;
          stack: string;
          status: string;
          serverName?: string;
          serverHost?: string;
          isRemote?: boolean;
          serverId?: string;
          lastScrapedAt?: string | null;
          scrapeLatencyMs?: number | null;
          error?: string | null;
          summary: {
            reqPerSecond: number | null;
            reqTotal?: number | null;
            errorRatePercent: number | null;
            total5xx?: number | null;
            total4xx?: number | null;
            errorCount?: number | null;
            p50LatencyMs?: number | null;
            p90LatencyMs?: number | null;
            p95LatencyMs?: number | null;
            p99LatencyMs: number | null;
            avgLatencyMs?: number | null;
            cpuPercent: number | null;
            memoryRssMb: number | null;
          } | null;
        }>;
      }>('/api/services');

      return servicesData.services.map((s) => {
        // summary is null unless the last scrape succeeded: unmeasured values stay null.
        const sm = s.summary;
        const urlHost = s.url?.split('://')[1]?.split(/[:/]/)[0] || '';
        return {
          id: s.id,
          name: s.name,
          description: s.description,
          env: 'PRODUCTION',
          status: mapStatus(s.status),
          rawStatus: s.status,
          url: s.url,
          metricsUrl: s.metricsUrl || `${s.url}/metrics`,
          stack: s.stack,
          host: s.host || s.serverHost || urlHost,
          serverName: s.serverName || '',
          serverHost: s.serverHost || urlHost,
          isRemote: Boolean(s.isRemote),
          lastScrapedAt: s.lastScrapedAt,
          scrapeLatencyMs: s.scrapeLatencyMs,
          error: s.error,
          serverId: s.serverId || '',
          throughputRps: sm?.reqPerSecond ?? null,
          reqTotal: sm?.reqTotal ?? null,
          errorCount: sm?.errorCount ?? null,
          errorRatePercent: sm?.errorRatePercent ?? null,
          latencyP50Ms: sm?.p50LatencyMs ?? null,
          latencyP90Ms: sm?.p90LatencyMs ?? null,
          latencyP95Ms: sm?.p95LatencyMs ?? null,
          latencyP99Ms: sm?.p99LatencyMs ?? null,
          latencyAvgMs: sm?.avgLatencyMs ?? null,
          cpuPercent: sm?.cpuPercent ?? null,
          memoryRssMb: sm?.memoryRssMb ?? null,
          total5xx: sm?.total5xx ?? null,
          total4xx: sm?.total4xx ?? null,
          uptimePercent: null,
          instancesCount: 1,
          category: mapCategory(s.id),
          uptime: s.status === 'UP' ? 'Online' : 'Offline',
        };
      });
    } catch (err) {
      console.warn('[BackendProvider] getServices error:', err);
      return [];
    }
  }

  async getServiceById(id: string): Promise<ServiceDetail | null> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        service: {
          id: string;
          name: string;
          description: string;
          url: string;
          metricsUrl: string;
          stack: string;
          status: string;
          lastScrapedAt: string | null;
          scrapeLatencyMs: number | null;
          error: string | null;
          metrics: {
            throughput?: { reqPerSecond?: number; reqTotal?: number; deltaRequests?: number };
            errorRate?: { percent?: number; total5xx?: number; total4xx?: number };
            latency?: { avgMs?: number; p50Ms?: number; p90Ms?: number; p95Ms?: number; p99Ms?: number };
            connections?: { openFds?: number; activeSseSessions?: number; activeWsConnections?: number; activeSessions?: number; goGoroutines?: number };
            cpu?: { usagePercent?: number };
            memory?: { rssMb?: number; heapUsedMb?: number; heapTotalMb?: number; externalMb?: number; goAllocMb?: number; goSysMb?: number };
            routes?: unknown[];
          } | null;
          databases?: Array<{
            id: string;
            name: string;
            host: string;
            port: number;
            status: 'UP' | 'DOWN' | string;
            latencyMs?: number | null;
          }>;
          upDatabases?: number;
          totalDatabases?: number;
        };
      }>(`/api/services/${id}`);

      const s = data.service as typeof data.service & { serverId?: string; serverName?: string };
      // A DOWN snapshot carries the collector's zero defaults, not measurements.
      const m = s.status === 'UP' ? s.metrics : null;
      const conn = m?.connections;

      return {
        id: s.id,
        name: s.name,
        description: s.description,
        env: 'PRODUCTION',
        status: mapStatus(s.status),
        rawStatus: s.status,
        url: s.url,
        metricsUrl: s.metricsUrl,
        stack: s.stack,
        lastScrapedAt: s.lastScrapedAt,
        scrapeLatencyMs: s.scrapeLatencyMs,
        error: s.error,
        serverId: s.serverId || '',
        serverName: s.serverName || '',
        throughputRps: m?.throughput?.reqPerSecond ?? null,
        reqTotal: m?.throughput?.reqTotal ?? null,
        errorCount: m ? (m.errorRate?.total5xx ?? 0) + (m.errorRate?.total4xx ?? 0) : null,
        errorRatePercent: m?.errorRate?.percent ?? null,
        total5xx: m?.errorRate?.total5xx ?? null,
        total4xx: m?.errorRate?.total4xx ?? null,
        latencyP50Ms: m?.latency?.p50Ms ?? null,
        latencyP90Ms: m?.latency?.p90Ms ?? null,
        latencyP95Ms: m?.latency?.p95Ms ?? null,
        latencyP99Ms: m?.latency?.p99Ms ?? null,
        latencyAvgMs: m?.latency?.avgMs ?? null,
        cpuPercent: m?.cpu?.usagePercent ?? null,
        memoryRssMb: m?.memory?.rssMb ?? null,
        memoryHeapUsedMb: m?.memory?.heapUsedMb,
        openFds: conn?.openFds,
        activeConnections: conn ? (conn.activeWsConnections ?? 0) + (conn.activeSseSessions ?? 0) : undefined,
        uptimePercent: null,
        instancesCount: 1,
        category: mapCategory(s.id),
        endpointsCount: s.metrics?.routes?.length ?? 0,
        // Not exposed by /metrics; shown as unknown rather than invented.
        lastDeployment: null,
        gitCommit: null,
        version: null,
        uptime: s.status === 'UP' ? 'Online' : 'Offline',
        metrics: m,
        databases: s.databases || [],
        upDatabases: s.upDatabases || 0,
        totalDatabases: s.totalDatabases || 0,
      };
    } catch (err) {
      console.warn(`[BackendProvider] getServiceById(${id}) error:`, err);
      return null;
    }
  }

  async updateServiceDatabases(
    serviceId: string,
    databases: Array<{ id: string; name: string; host: string; port: number }>
  ): Promise<{ success: boolean; databases: Array<any>; upDatabases: number; totalDatabases: number }> {
    return this.fetchJson(`/api/services/${serviceId}/databases`, {
      method: 'PUT',
      body: JSON.stringify({ databases }),
    });
  }

  async getServiceRequests(
    serviceId: string,
    _filter?: GlobalFilterState,
    options?: { search?: string; method?: string; status?: string; page?: number; limit?: number }
  ): Promise<ServiceRequest[]> {
    try {
      const params = new URLSearchParams();
      if (options?.search) params.append('search', options.search);
      if (options?.method) params.append('method', options.method);
      if (options?.status) params.append('status', options.status);
      if (options?.page) params.append('page', String(options.page));
      params.append('limit', String(options?.limit || 50));

      const queryString = params.toString() ? `?${params.toString()}` : '';
      const data = await this.fetchJson<{
        success: boolean;
        requests?: ServiceRequest[];
        rows?: Array<{
          id: string;
          serviceId: string;
          method: string;
          path: string;
          status: number;
          latencyMs: number | null;
          count?: number;
          client: string | null;
          time: string;
          timestamp: string;
        }>;
      }>(`/api/services/${serviceId}/requests${queryString}`);

      if (data.rows && Array.isArray(data.rows) && data.rows.length > 0) {
        return data.rows.map((r) => ({
          id: r.id,
          serviceId: r.serviceId,
          serviceName: r.serviceId,
          method: r.method,
          path: r.path,
          statusCode: Number(r.status),
          status: Number(r.status),
          count: r.count ?? 1,
          durationMs: r.latencyMs ?? null,
          latencyMs: r.latencyMs ?? null,
          clientIp: r.client ?? null,
          client: r.client ?? null,
          time: r.time,
          timestamp: r.timestamp,
        }));
      }

      if (data.requests && Array.isArray(data.requests) && data.requests.length > 0) {
        return data.requests;
      }

      return [];
    } catch {
      return [];
    }
  }

  async getServiceDailyRequests(
    serviceId: string,
    _filter?: GlobalFilterState,
    granularity?: 'hourly' | 'daily' | '30d',
    days: number = 14
  ): Promise<RequestTimeSeriesPoint[]> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        daily?: RequestTimeSeriesPoint[];
        history?: Array<{
          date: string;
          displayDate?: string;
          totalRequests: number;
          success2xx: number;
          client4xx: number;
          server5xx: number;
          errorRatePercent?: number;
          avgLatencyMs?: number;
        }>;
      }>(granularity === 'hourly' ? `/api/services/${serviceId}/daily?granularity=hourly&hours=24` : `/api/services/${serviceId}/daily?granularity=daily&days=${days}`);

      if (data.history && Array.isArray(data.history) && data.history.length > 0) {
        return data.history.map((h) => ({
          timestamp: h.displayDate || (h as any).time || h.date,
          date: h.date,
          displayDate: h.displayDate || (h as any).time || h.date,
          totalRequests: h.totalRequests,
          successfulRequests: h.success2xx,
          success2xx: h.success2xx,
          clientErrors: h.client4xx,
          client4xx: h.client4xx,
          serverErrors: h.server5xx,
          server5xx: h.server5xx,
          avgDurationMs: h.avgLatencyMs || 0,
          avgLatencyMs: h.avgLatencyMs || 0,
          errorRatePercent: h.errorRatePercent || 0,
        }));
      }

      if (data.daily && Array.isArray(data.daily) && data.daily.length > 0) {
        return data.daily;
      }

      return [];
    } catch {
      return [];
    }
  }

  async getRequestById(requestId: string): Promise<ServiceRequest | null> {
    try {
      // Find from all requests
      const services = await this.getServices({ environment: 'all', serverId: 'all', serviceId: 'all', timeRange: '1h', refreshInterval: 0 });
      for (const s of services) {
        const reqs = await this.getServiceRequests(s.id, { environment: 'all', serverId: 'all', serviceId: s.id, timeRange: '1h', refreshInterval: 0 });
        const found = reqs.find((r) => r.id === requestId);
        if (found) return found;
      }
      return null;
    } catch {
      return null;
    }
  }

  async getServiceErrors(serviceId: string, _filter: GlobalFilterState): Promise<ServiceError[]> {
    // /metrics carries no exceptions or stack traces; what it does carry is a per-route
    // request counter by status code. Routes answering 4xx/5xx are the real error signal.
    try {
      const s = await this.getServiceById(serviceId);
      const routes = (s?.metrics?.routes || []) as Array<{ method: string; path: string; status: number; count: number }>;
      return routes
        .filter((r) => Number(r.status) >= 400 && r.count > 0)
        .sort((a, b) => Number(b.status) - Number(a.status) || b.count - a.count)
        .map((r) => ({
          id: `err-${serviceId}-${r.method}-${r.path}-${r.status}`,
          serviceId,
          serviceName: s?.name || serviceId,
          type: `HTTP ${r.status}`,
          message: `${r.method} ${r.path}`,
          statusCode: Number(r.status),
          occurrences: r.count,
          firstSeen: '',
          lastSeen: s?.lastScrapedAt || '',
          stackTrace: '',
          affectedEndpoint: r.path,
          status: 'active' as const,
        }));
    } catch {
      return [];
    }
  }

  async getErrorById(_errorId: string): Promise<ServiceError | null> {
    return null;
  }

  async getServiceLatency(serviceId: string, _filter: GlobalFilterState): Promise<LatencyMetricSeries[]> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        timeline?: LatencyMetricSeries[];
        series?: LatencyMetricSeries[];
      }>(`/api/services/${serviceId}/charts?range=3600&points=30`);

      if (data.timeline && Array.isArray(data.timeline) && data.timeline.length > 0) {
        return data.timeline;
      }
      if (data.series && Array.isArray(data.series) && data.series.length > 0) {
        return data.series;
      }
      return [];
    } catch {
      return [];
    }
  }

  async getServiceCharts(serviceId: string, rangeSec: number = 3600, points: number = 60): Promise<ServiceChartData> {
    try {
      const data = await this.fetchJson<ServiceChartData>(
        `/api/services/${serviceId}/charts?range=${rangeSec}&points=${points}`
      );

      if (data && data.timeline && data.timeline.length > 0) {
        return data;
      }
      return {
        serviceId,
        range: `${rangeSec}s`,
        dataPoints: 0,
        latencyPercentiles: { labels: [], p50: [], p90: [], p95: [], p99: [], avg: [] },
        throughput: { labels: [], reqPerSecond: [], deltaRequests: [] },
        errors: { labels: [], errorRatePercent: [], errors5xx: [], errors4xx: [] },
        timeline: [],
      };
    } catch {
      return {
        serviceId,
        range: `${rangeSec}s`,
        dataPoints: 0,
        latencyPercentiles: { labels: [], p50: [], p90: [], p95: [], p99: [], avg: [] },
        throughput: { labels: [], reqPerSecond: [], deltaRequests: [] },
        errors: { labels: [], errorRatePercent: [], errors5xx: [], errors4xx: [] },
        timeline: [],
      };
    }
  }

  async getServiceEndpoints(serviceId: string): Promise<ServiceEndpoint[]> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        endpoints?: ServiceEndpoint[];
      }>(`/api/services/${serviceId}/endpoints`);

      if (data.endpoints && Array.isArray(data.endpoints) && data.endpoints.length > 0) {
        return data.endpoints;
      }

      // Check if service details contain routes
      const s = await this.getServiceById(serviceId);
      if (s?.metrics?.routes && Array.isArray(s.metrics.routes) && s.metrics.routes.length > 0) {
        return s.metrics.routes as ServiceEndpoint[];
      }

      return [];
    } catch {
      return [];
    }
  }

  async getServiceLogs(serviceId: string, _filter: GlobalFilterState): Promise<LogEntry[]> {
    // Application logs are not collected yet. What is known for certain is the outcome of
    // the collector's last scrape, so that is the only entry reported.
    try {
      const s = await this.getServiceById(serviceId);
      if (!s || !s.lastScrapedAt) return [];
      const up = s.rawStatus === 'UP';
      return [
        {
          id: `scrape-${serviceId}-${s.lastScrapedAt}`,
          timestamp: s.lastScrapedAt,
          level: up ? 'INFO' : 'ERROR',
          message: up
            ? `Scrape ${s.metricsUrl} berhasil (${s.scrapeLatencyMs ?? '—'} ms).`
            : `Scrape ${s.metricsUrl} gagal: ${s.error || 'tidak ada respons'}.`,
          serviceId: s.id,
          serviceName: s.name,
        },
      ];
    } catch {
      return [];
    }
  }

  async getServiceDependencies(serviceId: string): Promise<DependencyGraphData> {
    // Service-to-service calls are not traced, so no HTTP edges are drawn. Database links
    // come from the service's registered databases and their real TCP probe results.
    const s = await this.getServiceById(serviceId);
    if (!s) return { nodes: [], edges: [] };
    const toStatus = (raw?: string): DependencyGraphData['nodes'][number]['status'] =>
      raw === 'UP' ? 'healthy' : 'critical';
    const nodes: DependencyGraphData['nodes'] = [
      {
        id: s.id,
        name: s.name,
        type: 'service',
        status: toStatus(s.rawStatus),
        rps: s.throughputRps,
        latencyMs: s.latencyP95Ms,
        errorRatePercent: s.errorRatePercent,
      },
    ];
    const edges: DependencyGraphData['edges'] = [];
    for (const db of s.databases || []) {
      const nodeId = `db-${db.id || `${db.host}:${db.port}`}`;
      const latency = typeof db.latencyMs === 'number' ? db.latencyMs : null;
      nodes.push({
        id: nodeId,
        name: `${db.name} (${db.port})`,
        type: 'database',
        status: toStatus(db.status),
        rps: null,
        latencyMs: latency,
        errorRatePercent: null,
      });
      edges.push({
        id: `e-${s.id}-${nodeId}`,
        source: s.id,
        target: nodeId,
        protocol: 'TCP',
        rps: null,
        latencyMs: latency,
        errorRatePercent: null,
      });
    }
    // Simple two-column layout for the 760x320 canvas: service on the left, databases stacked on the right.
    const NODE_H = 54;
    nodes[0].x = 70;
    nodes[0].y = 160 - NODE_H / 2;
    const dbs = nodes.slice(1);
    const gap = dbs.length > 0 ? Math.min(70, (320 - 20) / dbs.length) : 0;
    const top = 160 - (gap * (dbs.length - 1)) / 2 - NODE_H / 2;
    dbs.forEach((n, i) => {
      n.x = 540;
      n.y = top + i * gap;
    });
    return { nodes, edges };
  }

  async getServiceAlerts(serviceId: string): Promise<Alert[]> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        alerts: Array<{
          serviceId: string;
          serviceName: string;
          severity: 'critical' | 'warning' | 'info';
          message: string;
          metric: string;
          threshold: number;
          currentValue: number;
        }>;
      }>('/api/metrics/alerts');

      if (data.alerts && Array.isArray(data.alerts)) {
        const filtered =
          serviceId === 'all'
            ? data.alerts
            : data.alerts.filter((a) => a.serviceId === serviceId);

        return filtered.map((a, idx) => ({
          id: `alert-${a.serviceId}-${idx}`,
          serviceId: a.serviceId,
          serviceName: a.serviceName,
          title: `${a.serviceName}: ${a.metric || 'Status Alert'}`,
          description: a.message,
          severity: a.severity,
          status: 'firing',
          triggeredAt: new Date().toISOString(),
          threshold: String(a.threshold ?? '0'),
          currentValue: String(a.currentValue ?? '0'),
        }));
      }
      return [];
    } catch {
      return [];
    }
  }

  async getServers(_filter: GlobalFilterState): Promise<Server[]> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        total: number;
        servers: Array<{
          id: string;
          name: string;
          displayName: string;
          description: string;
          host: string;
          status: string;
          isLocal: boolean;
          services: Array<{
            id: string;
            name: string;
            stack: string;
            description: string;
            status: 'UP' | 'DOWN' | string;
            reqPerSecond: number | null;
            errorRatePercent: number | null;
            p99LatencyMs: number | null;
            lastScrapedAt: string | null;
          }>;
          upServices: number;
          totalServices: number;
          databases: Array<{
            id: string;
            name: string;
            host: string;
            port: number;
            status: 'UP' | 'DOWN' | string;
            latencyMs: number | null;
          }>;
          upDatabases: number;
          totalDatabases: number;
          system: {
            cpu: { usagePercent: number; cores: number };
            memory: { usedMb: number; totalMb: number; usedPercent: number };
            disk: { usedGb: number; totalGb: number; usedPercent: number };
            uptime: { seconds: number; formatted: string };
            timestamp: string;
          } | null;
          colocation?: {
            canShare: string[];
            cannotShare: string[];
          };
        }>;
      }>('/api/servers');

      if (data.success && data.servers && data.servers.length > 0) {
        return data.servers.map((s) => mapBackendServer(s));
      }
      return [];
    } catch {
      return [];
    }
  }

  async discoverServer(payload: DiscoverServerPayload): Promise<DiscoverServerResponse> {
    const res = await fetch(`${this.baseUrl}/api/servers/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to auto-discover server');
    }
    return data;
  }

  async createService(payload: RegisterServicePayload): Promise<any> {
    const res = await fetch(`${this.baseUrl}/api/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to create service');
    }
    return data.service;
  }

  async registerServer(payload: RegisterServerPayload): Promise<Server> {
    const res = await fetch(`${this.baseUrl}/api/servers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to register server');
    }
    const s = data.server;
    return mapBackendServer({
      ...s,
      isCustom: true,
      probeResult: data.probe || s.probeResult,
      serviceIds: s.serviceIds || payload.serviceIds,
    });
  }

  async updateServer(id: string, payload: UpdateServerPayload): Promise<Server> {
    const res = await fetch(`${this.baseUrl}/api/servers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Gagal memperbarui server');
    }
    return mapBackendServer(data.server);
  }

  async deleteServer(id: string): Promise<boolean> {
    const res = await fetch(`${this.baseUrl}/api/servers/${id}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Gagal menghapus server');
    }
    return true;
  }

  async getServerById(id: string): Promise<ServerDetail | null> {
    try {
      const data = await this.fetchJson<{
        success: boolean;
        server: {
          id: string;
          name: string;
          displayName: string;
          description: string;
          host: string;
          status: string;
          isLocal: boolean;
          services: Array<{
            id: string;
            name: string;
            stack: string;
            description: string;
            status: 'UP' | 'DOWN' | string;
            reqPerSecond: number | null;
            errorRatePercent: number | null;
            p99LatencyMs: number | null;
            lastScrapedAt: string | null;
          }>;
          upServices: number;
          totalServices: number;
          databases: Array<{
            id: string;
            name: string;
            host: string;
            port: number;
            status: 'UP' | 'DOWN' | string;
            latencyMs: number | null;
          }>;
          upDatabases: number;
          totalDatabases: number;
          system: {
            cpu: { usagePercent: number; cores: number };
            memory: { usedMb: number; totalMb: number; usedPercent: number };
            disk: { usedGb: number; totalGb: number; usedPercent: number };
            uptime: { seconds: number; formatted: string };
            timestamp: string;
          } | null;
          colocation?: {
            canShare: string[];
            cannotShare: string[];
          };
        };
      }>(`/api/servers/${id}`);

      if (data.success && data.server) {
        const s = data.server;
        // Detail-only history fields are not served per server here; the detail page reads
        // /api/servers/:id/metrics/history itself. Leave them empty rather than invent them.
        return {
          ...mapBackendServer(s),
          cpuHistory: [],
          memoryHistory: [],
          diskIopsHistory: [],
          networkHistory: [],
          uptimeHistory: (s as unknown as { uptimeHistory?: ServerUptimePoint[] }).uptimeHistory || [],
          processesCount: null,
          kernelVersion: null,
        };
      }
    } catch {
      // Server not found or network failure
    }

    return null;
  }

  async getServerUptimeHistory(
    serverId: string,
    rangeSec: number = 3600,
    points: number = 30
  ): Promise<ServerUptimePoint[]> {
    try {
      const res = await fetch(
        `${this.baseUrl}/api/servers/${serverId}/uptime-history?range=${rangeSec}&points=${points}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.history)) {
          return data.history;
        }
      }
    } catch {
      // Graceful fallback to server detail or mock data
    }
    const s = await this.getServerById(serverId);
    return s?.uptimeHistory || [];
  }

  async getServerMetricsHistory(
    serverId: string,
    range: string = '1h'
  ): Promise<import('../types').ServerMetricsHistoryPoint[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/servers/${serverId}/metrics/history?range=${range}`);
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.history)) {
          return data.history;
        }
      }
    } catch {
      // Graceful fallback
    }
    return [];
  }

  async acknowledgeAlert(_alertId: string): Promise<boolean> {
    return true;
  }

  async silenceAlert(_alertId: string, _durationMinutes: number): Promise<boolean> {
    return true;
  }
}