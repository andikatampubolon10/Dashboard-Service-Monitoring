'use strict';

/**
 * routes/services.route.js
 *
 * REST API routes for service information and per-service metrics.
 *
 * GET /api/services              — List all services with current status
 * GET /api/services/:id          — Single service detail + latest metrics
 * GET /api/services/:id/metrics  — Current metrics snapshot
 * GET /api/services/:id/metrics/history — Historical metrics (query: range, interval)
 * GET /api/services/:id/status   — Quick health check of a service
 */

const { Router } = require('express');
const monitoringConfig = require('../config/monitoring.config');
const { SERVICES, getAllActiveServices, getServiceById, setServiceDatabases, registerService } = require('../config/services.config');
const { getAllServers, getServerById, updateServer } = require('../config/servers.config');
const { probeDatabases } = require('../utils/databaseProber');
const {
  getLatest,
  getStatus,
  getHistory,
  getChartSeries,
  getRequests,
  getDailyMetrics,
  getHourlyMetrics,
} = require('../store/metricsStore');

const router = Router();

// Default database dependencies by service family
const SERVICE_DEFAULT_DBS = {
  'ai-consultation': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5436 },
    { id: 'redis', name: 'Redis', defaultPort: 6380 },
    { id: 'mongodb', name: 'MongoDB', defaultPort: 27018 },
  ],
  'identity': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5432 },
    { id: 'redis', name: 'Redis', defaultPort: 6379 },
  ],
  'health-profile': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5438 },
  ],
  'lifestyle': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5437 },
  ],
  'live-consult': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5439 },
    { id: 'redis', name: 'Redis', defaultPort: 6382 },
  ],
  'medical-record': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5439 },
  ],
  'audit': [
    { id: 'postgresql', name: 'PostgreSQL', defaultPort: 5437 },
  ],
};

/**
 * Resolve and probe databases for a given service.
 * @param {object} service
 * @returns {Promise<{ databases: Array, upDatabases: number, totalDatabases: number }>}
 */
async function resolveAndProbeServiceDatabases(service) {
  if (!service) return { databases: [], upDatabases: 0, totalDatabases: 0 };

  const allServers = getAllServers();
  const matchedServer = allServers.find((srv) => {
    if (srv.id === service.serverId) return true;
    if (Array.isArray(srv.serviceIds) && srv.serviceIds.includes(service.id)) return true;
    if (service.url && srv.host && service.url.includes(srv.host)) return true;
    return false;
  });

  const host = matchedServer?.host || service.serverHost || (service.url?.split('://')[1]?.split(':')[0]) || 'localhost';

  let targetDbs = [];

  // 1. If service has explicitly defined databases, use ONLY those databases
  if (Array.isArray(service.databases) && service.databases.length > 0) {
    const seenKeys = new Set();
    for (const db of service.databases) {
      if (!db || !db.port) continue;
      const key = `${db.id || db.name}-${db.port}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        targetDbs.push({
          id: db.id || `${db.name}-${db.port}`,
          name: db.name || 'Database',
          containerName: db.containerName || undefined,
          host: db.host || host,
          port: db.port,
          server: matchedServer,
        });
      }
    }
  } else if (service.databases === undefined) {
    // 2. Fallback to default DB mapping ONLY for this service family if databases was never set
    const svcKey = Object.keys(SERVICE_DEFAULT_DBS).find((k) => service.id.includes(k));
    if (svcKey) {
      const dbTemplates = SERVICE_DEFAULT_DBS[svcKey];
      targetDbs = dbTemplates.map((tmpl) => ({
        id: tmpl.id,
        name: tmpl.name,
        host,
        port: tmpl.defaultPort,
        server: matchedServer,
      }));
    }
  }
  // Note: If service.databases is explicitly an empty array [], targetDbs remains empty (stateless microservice)

  if (targetDbs.length === 0) {
    return { databases: [], upDatabases: 0, totalDatabases: 0 };
  }

  try {
    const probed = await probeDatabases(targetDbs);
    const upDatabases = probed.filter((d) => d.status === 'UP').length;
    return {
      databases: probed,
      upDatabases,
      totalDatabases: probed.length,
    };
  } catch (err) {
    console.warn(`[services.route] probeDatabases error for ${service.id}:`, err.message);
    return {
      databases: targetDbs.map((d) => ({ ...d, status: 'DOWN', latencyMs: null })),
      upDatabases: 0,
      totalDatabases: targetDbs.length,
    };
  }
}

// ─── GET /api/services ─────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const allActive = getAllActiveServices();
  const services = allActive.map((service) => {
    const latest = getLatest(service.id);
    const status = getStatus(service.id);

    return {
      id: service.id,
      name: service.name,
      description: service.description,
      url: service.url,
      metricsUrl: `${service.url}${service.metricsPath}`,
      stack: service.stack,
      status,
      serverId: service.serverId || null,
      serverName: service.serverName || (service.isRemote ? 'Remote Server' : 'Server Host'),
      serverHost: service.serverHost || (service.isRemote ? (service.url?.split('://')[1]?.split(':')[0] || 'remote') : 'localhost'),
      isRemote: Boolean(service.isRemote),
      lastScrapedAt: latest?.timestamp || null,
      scrapeLatencyMs: latest?.scrapeLatencyMs || null,
      error: latest?.error || null,
      // Summary metrics for the services table. Only a successful scrape carries measured
      // values; a DOWN snapshot holds the collector's zero defaults, so it yields null.
      summary: latest && latest.status === 'UP' && latest.metrics
        ? {
          reqPerSecond: latest.metrics.throughput?.reqPerSecond ?? null,
          reqTotal: latest.metrics.throughput?.reqTotal ?? null,
          errorRatePercent: latest.metrics.errorRate?.percent ?? null,
          total5xx: latest.metrics.errorRate?.total5xx ?? null,
          total4xx: latest.metrics.errorRate?.total4xx ?? null,
          errorCount: (latest.metrics.errorRate?.total5xx ?? 0) + (latest.metrics.errorRate?.total4xx ?? 0),
          p50LatencyMs: latest.metrics.latency?.p50Ms ?? null,
          p90LatencyMs: latest.metrics.latency?.p90Ms ?? null,
          p95LatencyMs: latest.metrics.latency?.p95Ms ?? null,
          p99LatencyMs: latest.metrics.latency?.p99Ms ?? null,
          avgLatencyMs: latest.metrics.latency?.avgMs ?? null,
          cpuPercent: latest.metrics.cpu?.usagePercent ?? null,
          memoryRssMb: latest.metrics.memory?.rssMb ?? null,
        }
        : null,
    };
  });

  res.json({
    success: true,
    total: services.length,
    upCount: services.filter((s) => s.status === 'UP').length,
    downCount: services.filter((s) => s.status === 'DOWN').length,
    services,
  });
});

// ─── GET /api/services/collector/status ──────────────────────────────────
router.get('/collector/status', (req, res) => {
  res.json({
    success: true,
    enabled: monitoringConfig.isServiceMetricsEnabled(),
    persistToDb: monitoringConfig.isPersistServiceMetricsEnabled(),
    pollIntervalSeconds: monitoringConfig.pollIntervalSeconds,
    status: monitoringConfig.isServiceMetricsEnabled() ? 'ACTIVE' : 'PAUSED',
    message: monitoringConfig.isServiceMetricsEnabled()
      ? 'Service metrics collector is currently ACTIVE'
      : 'Service metrics collector is currently PAUSED / STANDBY',
  });
});

// ─── POST /api/services/collector/toggle ─────────────────────────────────
router.post('/collector/toggle', (req, res) => {
  const { enabled, persistToDb } = req.body || {};

  if (typeof enabled === 'boolean') {
    monitoringConfig.setServiceMetricsEnabled(enabled);
  }
  if (typeof persistToDb === 'boolean') {
    monitoringConfig.setPersistServiceMetricsEnabled(persistToDb);
  }

  const currentEnabled = monitoringConfig.isServiceMetricsEnabled();
  const currentPersist = monitoringConfig.isPersistServiceMetricsEnabled();

  console.log(`[Collector Toggle] Service metrics toggled to: ${currentEnabled ? 'ENABLED' : 'PAUSED'} (Persist DB: ${currentPersist ? 'ON' : 'OFF'})`);

  res.json({
    success: true,
    enabled: currentEnabled,
    persistToDb: currentPersist,
    status: currentEnabled ? 'ACTIVE' : 'PAUSED',
    message: `Service metrics collection successfully ${currentEnabled ? 'ACTIVATED' : 'PAUSED'}`,
  });
});

// ─── GET /api/services/:id ─────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const latest = getLatest(service.id);
  const status = getStatus(service.id);
  const dbInfo = await resolveAndProbeServiceDatabases(service);

  res.json({
    success: true,
    service: {
      id: service.id,
      name: service.name,
      description: service.description,
      url: service.url,
      metricsUrl: `${service.url}${service.metricsPath}`,
      stack: service.stack,
      status,
      lastScrapedAt: latest?.timestamp || null,
      scrapeLatencyMs: latest?.scrapeLatencyMs || null,
      error: latest?.error || null,
      metrics: latest?.metrics || null,
      databases: dbInfo.databases,
      upDatabases: dbInfo.upDatabases,
      totalDatabases: dbInfo.totalDatabases,
    },
  });
});

// ─── GET /api/services/:id/databases ──────────────────────────────────────
router.get('/:id/databases', async (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const dbInfo = await resolveAndProbeServiceDatabases(service);
  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    ...dbInfo,
  });
});

// ─── PUT /api/services/:id/databases ──────────────────────────────────────
router.put('/:id/databases', async (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const databases = Array.isArray(req.body.databases) ? req.body.databases : [];
  const updated = await setServiceDatabases(service.id, databases);

  const dbInfo = await resolveAndProbeServiceDatabases(updated || service);
  res.json({
    success: true,
    message: 'Referensi database service berhasil diperbarui',
    serviceId: service.id,
    ...dbInfo,
  });
});

// ─── GET /api/services/:id/metrics ─────────────────────────────────────────
router.get('/:id/metrics', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const latest = getLatest(service.id);
  if (!latest) {
    return res.json({
      success: true,
      serviceId: service.id,
      serviceName: service.name,
      status: 'UNKNOWN',
      message: 'No data collected yet — scraping in progress',
      metrics: null,
    });
  }

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    status: latest.status,
    timestamp: latest.timestamp,
    scrapeLatencyMs: latest.scrapeLatencyMs,
    error: latest.error,
    metrics: latest.metrics,
  });
});

// ─── GET /api/services/:id/metrics/history ─────────────────────────────────
router.get('/:id/metrics/history', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  // Query params: range (seconds, default 3600 = 1h), maxPoints (default 120)
  const rangeSec = parseInt(req.query.range || '3600', 10);
  const maxPoints = parseInt(req.query.maxPoints || '120', 10);

  // Validate
  if (isNaN(rangeSec) || rangeSec < 60 || rangeSec > 86400) {
    return res.status(400).json({
      success: false,
      error: 'range must be between 60 and 86400 seconds',
    });
  }
  if (isNaN(maxPoints) || maxPoints < 10 || maxPoints > 1000) {
    return res.status(400).json({
      success: false,
      error: 'maxPoints must be between 10 and 1000',
    });
  }

  const history = getHistory(service.id, rangeSec, maxPoints);

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    range: `${rangeSec}s`,
    dataPoints: history.length,
    history,
  });
});

// ─── GET /api/services/:id/requests ───────────────────────────────────────
// Table of recent requests matching Image 1
router.get('/:id/requests', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const { search, method, status, page, limit } = req.query;
  const result = getRequests(service.id, { search, method, status, page, limit });

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    ...result,
  });
});

// ─── GET /api/services/:id/endpoints ──────────────────────────────────────
// Breakdown of all endpoints/routes discovered in the service
router.get('/:id/endpoints', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const latest = getLatest(service.id);
  const routes = latest?.metrics?.routes || [];

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    totalEndpoints: routes.length,
    endpoints: routes,
  });
});

// ─── GET /api/services/:id/charts ─────────────────────────────────────────
// Pre-formatted chart series for Image 2:
// - Latency percentiles (p50, p90, p95, p99, avg)
// - Throughput (req/s)
// - Errors over time
router.get('/:id/charts', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const rangeSec = parseInt(req.query.range || '3600', 10);
  const points = parseInt(req.query.points || '60', 10);

  if (isNaN(rangeSec) || rangeSec < 60 || rangeSec > 86400) {
    return res.status(400).json({ success: false, error: 'range must be between 60 and 86400 seconds' });
  }
  if (isNaN(points) || points < 5 || points > 500) {
    return res.status(400).json({ success: false, error: 'points must be between 5 and 500' });
  }

  const series = getChartSeries(service.id, rangeSec, points);

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    ...series,
  });
});

// ─── GET /api/services/:id/daily ──────────────────────────────────────────
// Daily requests volume for "Grafik Request Daily"
router.get('/:id/daily', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const granularity = req.query.granularity || 'daily';
  if (granularity === 'hourly') {
    const hours = parseInt(req.query.hours || '24', 10);
    const hourly = getHourlyMetrics(service.id, isNaN(hours) ? 24 : hours);
    return res.json({
      success: true,
      serviceId: service.id,
      serviceName: service.name,
      ...hourly,
    });
  }

  const days = parseInt(req.query.days || '14', 10);
  const daily = getDailyMetrics(service.id, isNaN(days) ? 14 : days);

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    ...daily,
  });
});

// ─── GET /api/services/:id/status ──────────────────────────────────────────
router.get('/:id/status', (req, res) => {
  const service = getServiceById(req.params.id);
  if (!service) {
    return res.status(404).json({ success: false, error: 'Service not found' });
  }

  const latest = getLatest(service.id);
  const status = getStatus(service.id);

  res.json({
    success: true,
    serviceId: service.id,
    serviceName: service.name,
    status,
    lastCheckedAt: latest?.timestamp || null,
    error: latest?.error || null,
  });
});

// ─── POST /api/services (Register / Add New Service) ───────────────────────
router.post('/', async (req, res) => {
  try {
    const { name, serverId, port, url, metricsPath, stack, description, databases } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Nama service wajib diisi.' });
    }

    let targetServer = null;
    if (serverId) {
      targetServer = getServerById(serverId);
    }

    const host = targetServer?.host || 'localhost';
    const portNum = parseInt(port, 10) || 8080;
    const finalUrl = url && url.trim() ? url.trim() : `http://${host}:${portNum}`;

    const cleanSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const serviceId = `${cleanSlug}-${Date.now().toString(36)}`;

    const newService = await registerService({
      id: serviceId,
      name: name.trim(),
      url: finalUrl,
      metricsPath: metricsPath || '/metrics',
      stack: stack || 'nodejs',
      description: description || `Microservice on ${targetServer?.name || host} (${portNum})`,
      serverId: serverId || undefined,
      databases: Array.isArray(databases) ? databases : [],
    });

    // If serverId provided, attach serviceId to server.serviceIds
    if (targetServer) {
      const currentServiceIds = new Set(targetServer.serviceIds || []);
      currentServiceIds.add(serviceId);
      await updateServer(targetServer.id, { serviceIds: Array.from(currentServiceIds) });
    }

    return res.status(201).json({
      success: true,
      message: `Service "${newService.name}" berhasil ditambahkan ke server ${targetServer?.name || host}.`,
      service: newService,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
