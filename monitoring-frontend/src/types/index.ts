// Global Environment & Time Filter Types
export type Environment = 'all' | 'production' | 'staging' | 'development';
export type TimeRangePreset = '5m' | '15m' | '1h' | '6h' | '24h' | '7d' | 'custom';
export type HealthStatus = 'healthy' | 'warning' | 'degraded' | 'critical' | 'offline';
export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertStatus = 'firing' | 'acknowledged' | 'silenced' | 'resolved';
export type LogLevel = 'FATAL' | 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

export interface GlobalFilterState {
  environment: Environment;
  serverId: string; // 'all' or specific server ID
  serviceId: string; // 'all' or specific service ID
  timeRange: TimeRangePreset;
  from?: string; // ISO string
  to?: string; // ISO string
  refreshInterval: number; // 0 (off), 5, 10, 30, 60 seconds
}

// 1. Server Node Interface
export interface Server {
  id: string;
  name: string;
  ip: string;
  env?: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | string;
  status: 'healthy' | 'warning' | 'degraded' | 'critical' | 'offline';
  os: string | null;
  region: string;
  uptime: string | null;
  cpuUsagePercent: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number | null;
  diskUsedBytes: number | null;
  diskTotalBytes: number | null;
  networkInBytesPerSec: number | null;
  networkOutBytesPerSec: number | null;
  hostedServices: string[];
  
  // Placement & Allocation Rules properties
  maxCapacity?: number; // Maximum service slots this server can host (e.g. 3 or 4)
  tier?: 'critical' | 'standard' | 'internal'; // Security / workload isolation tier
  allowedStacks?: string[]; // e.g. ['nodejs'], ['go'], or ['nodejs', 'go']
  complianceStatus?: 'compliant' | 'warning' | 'violation';
  ruleViolations?: string[];

  // Real backend fields from monitoring-backend (/api/servers & /api/servers/:id)
  displayName?: string;
  host?: string;
  port?: number;
  isCustom?: boolean;
  probeResult?: { open: boolean; latencyMs?: number; message?: string };
  description?: string;
  isLocal?: boolean;
  servicesData?: Array<{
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
  services?: Array<{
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
  databases?: Array<{
    id: string;
    name: string;
    containerName?: string;
    host: string;
    port: number;
    status: 'UP' | 'DOWN' | string;
    latencyMs?: number | null;
  }>;
  upServices?: number;
  totalServices?: number;
  upDatabases?: number;
  totalDatabases?: number;
  system?: {
    cpu: { usagePercent: number; cores: number };
    memory: {
      usedMb: number;
      totalMb: number;
      usedPercent: number;
      freeMb?: number;
      cachedMb?: number;
      buffersMb?: number;
    };
    disk: {
      usedGb: number;
      totalGb: number;
      usedPercent: number;
      freeGb?: number;
      readBytesSec?: number;
      writeBytesSec?: number;
      readMbSec?: number;
      writeMbSec?: number;
    };
    loadAverage?: {
      load1: number;
      load5: number;
      load15: number;
    };
    network?: {
      rxBytesSec: number;
      txBytesSec: number;
      rxKbSec: number;
      txKbSec: number;
      rxMbSec: number;
      txMbSec: number;
    };
    uptime: { seconds: number; formatted: string };
    timestamp?: string;
  } | null;
  colocation?: {
    canShare: string[];
    cannotShare: string[];
  } | null;
  uptimeHistory?: ServerUptimePoint[];
}

export interface ServerMetricsHistoryPoint {
  timestamp: string;
  cpuPercent: number;
  memUsedMb: number;
  memTotalMb: number;
  memCachedMb: number;
  memBuffersMb: number;
  memUsedPercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  diskUsedPercent: number;
  load1m: number;
  load5m: number;
  load15m: number;
  netRxBytesSec: number;
  netTxBytesSec: number;
  netRxKbSec: number;
  netTxKbSec: number;
  diskReadBytesSec: number;
  diskWriteBytesSec: number;
  diskReadMbSec: number;
  diskWriteMbSec: number;
}

export interface ServerUptimePoint {
  timestamp: string;
  time: string;
  displayTime?: string;
  status: 'UP' | 'DOWN' | string;
  value: number; // 1 = Menyala (UP), 0 = Mati (DOWN)
  latencyMs?: number | null;
  details?: string;
}

// Project Hierarchy Types (Project -> Server -> Service)
export interface ProjectAlertTriggers {
  serverDown: boolean;
  serviceDown: boolean;
  highErrorRate?: boolean;
  highLatency?: boolean;
  highResourceUsage?: boolean;
  onRecovery: boolean;
}

export interface ProjectAlertItem {
  id: string;
  name: string;
  webhookUrl: string;
  channelLabel: string;
  mentions?: string;
  triggers: ProjectAlertTriggers;
  messageStyle?: 'STANDARD' | 'EMERGENCY' | 'COMPACT';
  teamNote?: string;
  useCustomTemplate?: boolean;
  customTemplate?: string;
  isEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  env: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | string;
  serverIds: string[];
  alerts?: ProjectAlertItem[];
  createdAt: string;
  updatedAt: string;
  serversCount: number;
  servicesCount: number;
  upServicesCount: number;
  downServicesCount: number;
  status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL';
  aggregateMetrics?: {
    avgCpuPercent: number | null;
    totalMemoryMb: number;
    usedMemoryMb: number;
    memoryUsedPercent: number | null;
    totalDiskGb: number;
    usedDiskGb: number;
    diskUsedPercent: number | null;
  };
  servers?: Server[];
}

export interface ProjectPayload {
  name: string;
  description?: string;
  env?: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | string;
  serverIds?: string[];
  alerts?: ProjectAlertItem[];
}

export interface SlaAssessment {
  availabilityScore: number;
  riskLevel: 'RENDAH' | 'SEDANG' | 'TINGGI';
  verdictText: string;
}

export interface SaturationAnalysis {
  highestPressureNode: string;
  limitingResource: 'MEMORY' | 'CPU' | 'DISK' | 'NETWORK' | string;
  capacityHeadroom: string;
  imbalanceNote: string;
}

export interface InfrastructureAnomaly {
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;
  component: string;
  description: string;
}

export interface SreRecommendation {
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  category: 'CAPACITY' | 'RESILIENCE' | 'SECURITY' | 'PERFORMANCE';
  title: string;
  action: string;
  impact: string;
}

export interface ProjectAiInsight {
  isAiGenerated: boolean;
  source: string;
  note?: string;
  verdict: 'OPTIMAL' | 'ATTENTION' | 'DEGRADED' | 'CRITICAL';
  healthScore: number;
  headline: string;
  summary: string;
  slaAssessment: SlaAssessment;
  saturationAnalysis: SaturationAnalysis;
  anomalies: InfrastructureAnomaly[];
  actionableRecommendations: SreRecommendation[];
  analyzedAt: string;
  fromCache?: boolean;
}

export interface ServerDetail extends Server {
  cpuHistory: { timestamp: string; value: number }[];
  memoryHistory: { timestamp: string; value: number }[];
  diskIopsHistory: { timestamp: string; read: number; write: number }[];
  networkHistory: { timestamp: string; in: number; out: number }[];
  uptimeHistory?: ServerUptimePoint[];
  processesCount: number | null;
  kernelVersion: string | null;
}

export interface DiscoveredService {
  id: string;
  name: string;
  port: number;
  url: string;
  metricsPath: string;
  stack: 'go' | 'nodejs';
  description?: string;
  status: 'UP' | 'DOWN';
  latencyMs?: number;
  hasMetrics?: boolean;
}

export interface DiscoverServerPayload {
  host: string;
  mode: 'ssh' | 'probe';
  sshPort?: number;
  username?: string;
  password?: string;
  privateKey?: string;
  candidatePorts?: number[];
  exporterPort?: number;
}

export interface DiscoverServerResponse {
  success: boolean;
  host: string;
  discoveryMode: 'ssh' | 'probe';
  os?: string;
  spec?: {
    cores: number;
    totalMemoryMb: number;
    usedMemoryMb: number;
    totalDiskGb: number;
    usedDiskGb: number;
    uptimeSeconds?: number;
    uptimeFormatted?: string;
    os?: string;
  };
  services: DiscoveredService[];
  databases?: Array<{ id: string; name: string; host: string; port: number }>;
  dockerContainers?: string[];
  error?: string;
}

export interface RegisterServerPayload {
  name: string;
  host: string;
  port: number;
  description?: string;
  env?: string;
  region?: string;
  serviceIds?: string[];
  services?: DiscoveredService[];
  databases?: Array<{ id: string; name: string; host: string; port: number }>;
  spec?: {
    cores: number;
    totalMemoryMb: number;
    usedMemoryMb?: number;
    totalDiskGb: number;
    usedDiskGb?: number;
    os?: string;
    uptimeFormatted?: string;
  };
  projectId?: string;
  ssh?: {
    port?: number;
    username?: string;
    password?: string;
    passphrase?: string;
    privateKey?: string;
  };
}

export interface UpdateServerPayload {
  name?: string;
  displayName?: string;
  host?: string;
  port?: number;
  description?: string;
  env?: string;
  region?: string;
}

export interface RegisterServicePayload {
  name: string;
  serverId?: string;
  port?: number;
  url?: string;
  metricsPath?: string;
  stack?: 'nodejs' | 'go' | 'python' | 'java' | string;
  description?: string;
}


export type RuleSeverity = 'error' | 'warning' | 'info';

export interface PlacementRuleResult {
  ruleId: string;
  title: string;
  description: string;
  passed: boolean;
  severity: RuleSeverity;
  message: string;
}

export interface ServerComplianceSummary {
  status: 'compliant' | 'warning' | 'violation';
  isCompliant: boolean;
  violations: string[];
  warnings: string[];
  rulesEvaluated: PlacementRuleResult[];
}

// 2. Microservice Interface
export interface Service {
  id: string;
  name: string;
  description: string;
  env?: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | string;
  status: 'healthy' | 'warning' | 'degraded' | 'critical' | 'offline';
  serverId: string;
  throughputRps: number | null;
  errorCount: number | null;
  errorRatePercent: number | null;
  latencyP50Ms: number | null;
  latencyP90Ms: number | null;
  latencyP95Ms: number | null;
  latencyP99Ms: number | null;
  uptimePercent: number | null;
  instancesCount: number;
  category: 'core' | 'gateway' | 'billing' | 'identity' | 'messaging' | 'storage';
  version?: string | null;
  uptime?: string;
  host?: string;

  // Real backend fields from monitoring-backend (/api/services & /api/metrics/summary)
  url?: string;
  metricsUrl?: string;
  stack?: 'nodejs' | 'go' | string;
  rawStatus?: 'UP' | 'DOWN' | string;
  lastScrapedAt?: string | null;
  scrapeLatencyMs?: number | null;
  error?: string | null;
  cpuPercent?: number | null;
  memoryRssMb?: number | null;
  memoryHeapUsedMb?: number;
  memoryHeapTotalMb?: number;
  latencyAvgMs?: number | null;
  reqTotal?: number | null;
  total5xx?: number | null;
  total4xx?: number | null;
  openFds?: number;
  activeConnections?: number;
  serverName?: string;
  serverHost?: string;
  isRemote?: boolean;
  databases?: Array<{
    id: string;
    name: string;
    containerName?: string;
    host: string;
    port: number;
    status: 'UP' | 'DOWN' | string;
    latencyMs?: number | null;
  }>;
  upDatabases?: number;
  totalDatabases?: number;
}

export interface ServiceDetail extends Service {
  serverName: string;
  endpointsCount: number;
  lastDeployment: string | null;
  gitCommit: string | null;
  version: string | null;

  // Real backend databases
  databases?: Array<{
    id: string;
    name: string;
    containerName?: string;
    host: string;
    port: number;
    status: 'UP' | 'DOWN' | string;
    latencyMs?: number | null;
  }>;
  upDatabases?: number;
  totalDatabases?: number;

  // Metrics breakdown directly from /api/services/:id
  metrics?: {
    throughput?: { reqPerSecond?: number; reqTotal?: number; deltaRequests?: number };
    latency?: { avgMs?: number; p50Ms?: number; p90Ms?: number; p95Ms?: number; p99Ms?: number; totalObservations?: number };
    errorRate?: { percent?: number; total5xx?: number; total4xx?: number; delta5xx?: number; delta4xx?: number };
    connections?: { openFds?: number; activeSseSessions?: number; activeWsConnections?: number; activeSessions?: number; goGoroutines?: number };
    cpu?: { usagePercent?: number };
    memory?: { rssMb?: number; heapUsedMb?: number; heapTotalMb?: number; externalMb?: number; goAllocMb?: number; goSysMb?: number };
    routes?: unknown[];
    custom?: Record<string, unknown>;
  } | null;
}

// 3. Request Telemetry & Trace
export interface ServiceRequest {
  id: string;
  traceId?: string;
  serviceId: string;
  serviceName: string;
  method: HttpMethod | string;
  path: string;
  statusCode: number;
  status?: number | string;
  durationMs: number | null;
  latencyMs?: number | null;
  timestamp: string;
  time?: string;
  clientIp: string | null;
  client?: string | null;
  /** Requests aggregated in this row (one row per route per scrape interval). */
  count?: number;
  userAgent?: string;
  requestHeaders?: Record<string, string>;
  responseHeaders?: Record<string, string>;
  requestBody?: string;
  responseBody?: string;
  breakdown?: {
    dnsMs: number;
    tcpTlsMs: number;
    processingMs: number;
    dbMs?: number;
    externalApiMs?: number;
  };
}

// 4. Error & Stack Trace
export interface ServiceError {
  id: string;
  serviceId: string;
  serviceName: string;
  type: string;
  message: string;
  statusCode: number;
  occurrences: number;
  firstSeen: string;
  lastSeen: string;
  stackTrace: string;
  affectedEndpoint: string;
  status: 'active' | 'resolved' | 'acknowledged';
  relatedTraceId?: string;
}

// 5. Latency & Performance Metric Time-Series
export interface LatencyMetricSeries {
  timestamp: string;
  time?: string;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  avg?: number;
  rps?: number;
  reqPerSecond?: number;
  deltaRequests?: number;
  errorRatePercent?: number;
  errors5xx?: number;
  errors4xx?: number;
}

// 5b. Request Volume & Daily Time-Series
export interface RequestTimeSeriesPoint {
  timestamp: string; // e.g. "Mon, 01 Sep", "14:00", etc.
  date: string; // "2026-09-01"
  displayDate?: string;
  time?: string;
  totalRequests: number;
  successfulRequests: number; // 2xx/3xx
  success2xx?: number;
  clientErrors: number; // 4xx
  client4xx?: number;
  serverErrors: number; // 5xx
  server5xx?: number;
  rps?: number;
  avgDurationMs?: number;
  avgLatencyMs?: number;
  errorRatePercent?: number;
}

// 5c. Discovered Service Endpoint & Accessed Path
export interface ServiceEndpoint {
  method: HttpMethod | string;
  path: string;
  status: number | string;
  count: number;
  avgLatencyMs: number;
}

// 5d. Service Pre-formatted Chart Data
export interface ServiceChartData {
  serviceId: string;
  range: string;
  dataPoints: number;
  latencyPercentiles: {
    labels: string[];
    p50: number[];
    p90: number[];
    p95: number[];
    p99: number[];
    avg: number[];
  };
  throughput: {
    labels: string[];
    reqPerSecond: number[];
    deltaRequests: number[];
  };
  errors: {
    labels: string[];
    errorRatePercent: number[];
    errors5xx: number[];
    errors4xx: number[];
  };
  timeline: LatencyMetricSeries[];
}

// 6. Log Entry
export interface LogEntry {
  id: string;
  serviceId: string;
  serviceName: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  traceId?: string;
  metadata?: Record<string, unknown>;
}

// 7. Alert Rule & Trigger
export interface Alert {
  id: string;
  serviceId: string;
  serviceName: string;
  title: string;
  description: string;
  severity: AlertSeverity;
  status: AlertStatus;
  triggeredAt: string;
  resolvedAt?: string;
  threshold: string;
  currentValue: string;
}

// 8. Service Dependency Graph
export interface DependencyNode {
  id: string;
  name: string;
  type: 'service' | 'database' | 'external_api' | 'queue';
  status: 'healthy' | 'degraded' | 'critical';
  rps: number | null;
  latencyMs: number | null;
  errorRatePercent: number | null;
  x?: number;
  y?: number;
}

export interface DependencyEdge {
  id: string;
  source: string;
  target: string;
  protocol: 'HTTP' | 'HTTPS' | 'gRPC' | 'TCP' | 'AMQP' | 'WebSocket' | 'Kafka';
  rps: number | null;
  latencyMs: number | null;
  errorRatePercent: number | null;
}

export interface DependencyGraphData {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
}

// 9. Incident & RCA
export interface Incident {
  id: string;
  title: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  status: 'investigating' | 'identified' | 'monitoring' | 'resolved';
  affectedServices: string[];
  startedAt: string;
  resolvedAt?: string;
  leadEngineer: string;
  summary: string;
  rootCause?: string;
}

// 10. Overview High-level Metrics
export interface OverviewMetrics {
  totalRequests: number;
  requestsDeltaPercent: number;
  averageRps: number;
  totalErrors: number;
  errorRatePercent: number;
  errorRateDeltaPercent: number;
  latencyP50Ms: number | null;
  latencyP90Ms: number | null;
  latencyP95Ms: number;
  latencyP99Ms: number;
  activeAlertsCount: number;
  activeIncidentsCount: number;
  systemUptimePercent: number;
  healthyServicesCount: number;
  degradedServicesCount: number;
  criticalServicesCount: number;
  totalServicesCount: number;
  serversCount: number;
  latencyHistory: LatencyMetricSeries[];
}

// Pagination & Query Parameter Types
export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// 11. Backend Monitoring Health Info (/health)
export interface BackendHealthInfo {
  status: string;
  timestamp: string;
  uptimeSeconds: number;
  memoryUsage?: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
    arrayBuffers: number;
  };
  monitoring: {
    totalServices: number;
    servicesUp: number;
    servicesDown: number;
    hasMetricsData: boolean;
  };
}

// 12. Backend Metrics Summary Response (/api/metrics/summary)
export interface MetricsSummaryService {
  id: string;
  name: string;
  stack: 'nodejs' | 'go' | string;
  status: 'UP' | 'DOWN' | string;
  timestamp: string | null;
  scrapeLatencyMs: number | null;
  error: string | null;
  reqPerSecond: number;
  reqTotal: number;
  errorRatePercent: number;
  total5xx: number;
  total4xx: number;
  latencyAvgMs: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  latencyP99Ms: number;
  cpuPercent: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  memoryHeapTotalMb?: number;
  openFds: number;
  activeConnections: number;
}

export interface MetricsSummaryResponse {
  success: boolean;
  timestamp: string;
  overview: {
    total: number;
    up: number;
    down: number;
    unknown?: number;
  };
  services: MetricsSummaryService[];
}

// 13. AI Incident Troubleshooting Tips (/api/ai/incident-tips)
export interface AiIncidentResolutionStep {
  step: number;
  title: string;
  description: string;
  command?: string;
}

export interface AiIncidentTipsData {
  isAiGenerated: boolean;
  source: string;
  issueTitle: string;
  targetName: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  metricBadge: string;
  rootCause: string;
  steps: AiIncidentResolutionStep[];
  preventive: string;
  estimatedFixTimeMinutes: number;
  analyzedAt: string;
}

export interface AiIncidentTipsPayload {
  issueType: string;
  severity: string;
  title: string;
  targetName: string;
  targetId: string;
  metricBadge: string;
  description: string;
  staticRecommendation?: string;
}

