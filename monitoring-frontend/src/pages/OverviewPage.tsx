import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Server,
  Boxes,
  Gauge,
  Search,
  FolderPlus,
  ArrowRight,
  RefreshCw,
  Plus,
  ChevronRight,
  LucideIcon,
} from 'lucide-react';
import { useServers } from '../hooks/useServers';
import { useServices } from '../hooks/useServices';
import { ProjectService } from '../services/projectService';
import { Project, Server as ServerType } from '../types';
import { CardSkeleton } from '../components/common/LoadingSkeleton';
import { StatusBadge } from '../components/common/StatusBadge';
import { Segmented } from '../components/common/Segmented';
import { QuickAddServerModal } from '../components/common/QuickAddServerModal';
import { QuickCreateProjectModal } from '../components/common/QuickCreateProjectModal';
import { AttentionCenter } from '../components/dashboard/AttentionCenter';
import { NO_DATA, usedPercent } from '../utils/formatters';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Telemetry Queries
  const {
    data: servers = [],
    isLoading: isLoadingServers,
    refetch: refetchServers,
    dataUpdatedAt,
  } = useServers();
  const { data: services = [], refetch: refetchServices } = useServices();

  // Projects State
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(() => {
    return searchParams.get('project') || localStorage.getItem('dashboard_selected_project_id') || 'all';
  });

  // Services Filter
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceStatusFilter, setServiceStatusFilter] = useState<'all' | 'UP' | 'DOWN'>('all');

  // Quick Action Modal States
  const [isAddServerOpen, setIsAddServerOpen] = useState(false);
  const [selectedProjectForServer, setSelectedProjectForServer] = useState<string | undefined>(undefined);

  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);

  // Load Projects from Database
  const fetchProjects = useCallback(() => {
    setIsLoadingProjects(true);
    ProjectService.getProjects()
      .then((projs) => {
        setProjects(projs || []);
      })
      .catch((err) => {
        console.warn('[OverviewPage] Failed to fetch projects:', err);
        setProjects([]);
      })
      .finally(() => setIsLoadingProjects(false));
  }, []);

  useEffect(() => {
    fetchProjects();
    const interval = setInterval(fetchProjects, 15000);
    return () => clearInterval(interval);
  }, [fetchProjects]);

  useEffect(() => {
    const urlProj = searchParams.get('project');
    if (urlProj && urlProj !== selectedProjectId) {
      setSelectedProjectId(urlProj);
    }
  }, [searchParams, selectedProjectId]);

  const handleSelectProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    localStorage.setItem('dashboard_selected_project_id', projectId);
    if (projectId === 'all') {
      searchParams.delete('project');
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ project: projectId }, { replace: true });
    }
  };

  const handleManualRefresh = () => {
    refetchServers();
    refetchServices();
    fetchProjects();
  };

  // Filter servers based on selected project
  const filteredServers = useMemo(() => {
    if (selectedProjectId === 'all') return servers;
    const currentProj = projects.find((p) => p.id === selectedProjectId);
    if (!currentProj) return servers;
    const assignedIds = currentProj.serverIds || [];
    return servers.filter((s) => assignedIds.includes(s.id));
  }, [servers, projects, selectedProjectId]);

  // Filter services based on selected project and search/status
  const filteredServices = useMemo(() => {
    let result = services;

    // Filter by project
    if (selectedProjectId !== 'all') {
      const currentProj = projects.find((p) => p.id === selectedProjectId);
      if (currentProj) {
        const assignedServerIds = currentProj.serverIds || [];
        const matchingServerHosts = servers
          .filter((s) => assignedServerIds.includes(s.id))
          .map((s) => s.host);

        result = result.filter((svc) => {
          if (svc.serverId && assignedServerIds.includes(svc.serverId)) return true;
          if (svc.host && matchingServerHosts.includes(svc.host)) return true;
          return false;
        });
      }
    }

    // Filter by search
    if (serviceSearch.trim()) {
      const q = serviceSearch.toLowerCase().trim();
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.host && s.host.toLowerCase().includes(q)) ||
          (s.stack || '').toLowerCase().includes(q)
      );
    }

    // Filter by status
    if (serviceStatusFilter !== 'all') {
      result = result.filter((s) => (serviceStatusFilter === 'UP' ? s.status === 'healthy' : s.status !== 'healthy'));
    }

    return result;
  }, [services, selectedProjectId, projects, servers, serviceSearch, serviceStatusFilter]);

  // Aggregate Fleet Metrics
  const fleetKpis = useMemo(() => {
    const totalProjects = projects.length;
    const totalNodes = filteredServers.length;
    const onlineNodes = filteredServers.filter((s) => s.status === 'healthy').length;

    const totalSvcs = filteredServices.length;
    const upSvcs = filteredServices.filter((s) => s.status === 'healthy').length;

    let totalDbs = 0;
    let upDbs = 0;
    let totalCpuSum = 0;
    let cpuSamples = 0;
    let criticalDiskCount = 0;

    for (const s of filteredServers) {
      const dbs = s.databases || [];
      totalDbs += dbs.length;
      upDbs += dbs.filter((d) => d.status === 'UP').length;

      const sys = s.system;
      // Average only servers whose node_exporter actually reported CPU.
      const cpu = sys?.cpu?.usagePercent ?? s.cpuUsagePercent;
      if (cpu != null) {
        totalCpuSum += cpu;
        cpuSamples++;
      }

      const diskPct = sys?.disk?.usedPercent ?? 0;
      if (diskPct >= 85) criticalDiskCount++;
    }

    const avgCpu: number | null = cpuSamples > 0 ? parseFloat((totalCpuSum / cpuSamples).toFixed(1)) : null;

    return {
      totalProjects,
      totalNodes,
      onlineNodes,
      totalSvcs,
      upSvcs,
      totalDbs,
      upDbs,
      avgCpu,
      criticalDiskCount,
    };
  }, [filteredServers, filteredServices, projects]);

  const today = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  const updatedAt = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    : null;
  const scopeLabel =
    selectedProjectId === 'all'
      ? 'Semua projek'
      : projects.find((p) => p.id === selectedProjectId)?.name ?? 'Projek';
  const healthyPct = fleetKpis.totalSvcs > 0 ? (fleetKpis.upSvcs / fleetKpis.totalSvcs) * 100 : 0;

  const openAddServer = (projectId?: string) => {
    setSelectedProjectForServer(projectId);
    setIsAddServerOpen(true);
  };

  return (
    <div className="space-y-8">
      {/* ─── Header ─────────────────────────────────────────────────────── */}
      <header className="flex flex-col gap-4 pt-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[15px] capitalize text-muted">{today}</p>
          <h1 className="mt-1 text-4xl font-bold tracking-tight text-ink">Ringkasan sistem</h1>
        </div>
        <div className="flex items-center gap-3">
          {updatedAt && <span className="text-sm text-muted">Diperbarui {updatedAt} WIB</span>}
          <label className="relative">
            <span className="sr-only">Pilih projek</span>
            <select
              value={selectedProjectId}
              onChange={(e) => handleSelectProject(e.target.value)}
              className="h-10 cursor-pointer appearance-none rounded-full border border-line bg-surface pl-4 pr-10 text-sm font-medium text-ink focus:outline-none dark:[color-scheme:dark]"
            >
              <option value="all">Semua projek</option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name}
                </option>
              ))}
            </select>
            <ChevronRight className="pointer-events-none absolute right-3.5 top-3 h-4 w-4 rotate-90 text-muted" />
          </label>
        </div>
      </header>

      {/* ─── Hero: service health at a glance ───────────────────────────── */}
      <section className="rounded-[28px] bg-gradient-to-br from-[#8E2A0E] via-[#B93B10] to-[#E2601F] p-8 text-white">
        <div className="flex items-start justify-between gap-4 text-[15px] font-semibold">
          <span>
            {scopeLabel} · {isLoadingProjects ? 'memuat…' : `${fleetKpis.totalProjects} projek`}
          </span>
          <span className="text-right">
            {fleetKpis.onlineNodes}/{fleetKpis.totalNodes} server sehat
          </span>
        </div>

        <div className="mt-8 flex items-baseline gap-2">
          <span className="text-7xl font-bold leading-none tracking-tight tabular-nums">{fleetKpis.upSvcs}</span>
          <span className="text-3xl font-semibold text-white/70 tabular-nums">/ {fleetKpis.totalSvcs}</span>
        </div>
        <p className="mt-2 text-[17px] text-white/90">service merespons normal</p>

        <div
          className="mt-6 h-2 w-full max-w-xl overflow-hidden rounded-full bg-white/25"
          role="progressbar"
          aria-valuenow={Math.round(healthyPct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Persentase service sehat"
        >
          <div className="h-full rounded-full bg-white" style={{ width: `${healthyPct}%` }} />
        </div>

        <div className="mt-6 flex flex-wrap gap-2.5 text-[15px] font-semibold">
          <span className="rounded-full bg-black/15 px-4 py-2">
            Database {fleetKpis.upDbs}/{fleetKpis.totalDbs} terhubung
          </span>
          <span className="rounded-full bg-black/15 px-4 py-2">{fleetKpis.avgCpu == null ? `Rata-rata CPU ${NO_DATA}` : `Rata-rata CPU ${fleetKpis.avgCpu}%`}</span>
          {fleetKpis.criticalDiskCount > 0 && (
            <span className="rounded-full bg-white px-4 py-2 text-orange-800">
              {fleetKpis.criticalDiskCount} server disk ≥ 85%
            </span>
          )}
        </div>
      </section>

      {/* ─── Quick actions ──────────────────────────────────────────────── */}
      <nav aria-label="Aksi cepat" className="grid grid-cols-3 gap-4 sm:grid-cols-6">
        <QuickAction icon={Plus} label="Tambah server" tile="bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300" onClick={() => openAddServer(selectedProjectId !== 'all' ? selectedProjectId : undefined)} />
        <QuickAction icon={FolderPlus} label="Projek baru" tile="bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300" onClick={() => setIsCreateProjectOpen(true)} />
        <QuickAction icon={Server} label="Server" tile="bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" to="/servers" />
        <QuickAction icon={Boxes} label="Service" tile="bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" to="/services" />
        <QuickAction icon={Gauge} label="Stress test" tile="bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" to="/stress-test" />
        <QuickAction icon={RefreshCw} label="Segarkan" tile="bg-violet-100 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" onClick={handleManualRefresh} />
      </nav>

      {/* ─── Issues that need action ────────────────────────────────────── */}
      <AttentionCenter servers={filteredServers} services={filteredServices} projects={projects} />

      {/* ─── Projects ───────────────────────────────────────────────────── */}
      <section className="space-y-4">
        <SectionHeader
          title="Projek"
          count={projects.length}
          action={
            <button type="button" onClick={() => setIsCreateProjectOpen(true)} className="btn-secondary">
              <Plus className="h-4 w-4" />
              Projek baru
            </button>
          }
        />
        {projects.length === 0 && !isLoadingProjects ? (
          <EmptyCard text="Belum ada projek. Buat projek untuk mengelompokkan server dan alert." />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((proj) => {
              const pServerIds = proj.serverIds || [];
              const pServers = servers.filter((s) => pServerIds.includes(s.id));
              const pServicesCount = pServers.reduce((acc, s) => acc + (s.services?.length || 0), 0);
              const isSelected = selectedProjectId === proj.id;

              return (
                <article
                  key={proj.id}
                  className={`card flex flex-col p-6 ${isSelected ? 'ring-2 ring-orange-500/50' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-bold text-ink">{proj.name}</h3>
                      <p className="mt-0.5 line-clamp-1 text-sm text-muted">
                        {proj.description || 'Tanpa deskripsi'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {formatEnv(proj.env)}
                    </span>
                  </div>

                  <dl className="mt-5 grid grid-cols-2 gap-3">
                    <div>
                      <dt className="eyebrow">Server</dt>
                      <dd className="mt-1 text-2xl font-bold tabular-nums text-ink">{pServers.length}</dd>
                    </div>
                    <div>
                      <dt className="eyebrow">Service</dt>
                      <dd className="mt-1 text-2xl font-bold tabular-nums text-ink">{pServicesCount}</dd>
                    </div>
                  </dl>

                  <div className="mt-6 flex items-center justify-between gap-2">
                    <button type="button" onClick={() => openAddServer(proj.id)} className="btn-secondary px-3.5 py-1.5">
                      <Plus className="h-4 w-4" />
                      Server
                    </button>
                    <Link
                      to={`/projects/${proj.id}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-orange-700 hover:text-orange-800 dark:text-orange-300"
                    >
                      Lihat detail
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ─── Servers ────────────────────────────────────────────────────── */}
      <section className="space-y-4">
        <SectionHeader
          title="Server"
          count={filteredServers.length}
          action={
            <Link to="/servers" className="btn-secondary">
              Semua server
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        {isLoadingServers ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : filteredServers.length === 0 ? (
          <EmptyCard text="Belum ada server di cakupan ini." />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredServers.map((srv: ServerType) => {
              const sys = srv.system;
              const cpuPct = sys?.cpu?.usagePercent ?? srv.cpuUsagePercent ?? null;
              const memPct = sys?.memory?.usedPercent ?? usedPercent(srv.memoryUsedBytes, srv.memoryTotalBytes);
              const diskPct = sys?.disk?.usedPercent ?? usedPercent(srv.diskUsedBytes, srv.diskTotalBytes);

              return (
                <Link
                  key={srv.id}
                  to={`/servers/${srv.id}`}
                  className="card group block p-6 transition-colors hover:border-slate-300 dark:hover:border-slate-600"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-bold text-ink">{srv.displayName || srv.name}</h3>
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {[srv.host, srv.region, formatEnv(srv.env)].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <StatusBadge status={srv.status} />
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-5">
                    <UsageMeter label="CPU" percent={cpuPct} />
                    <UsageMeter label="Memori" percent={memPct} />
                    <UsageMeter label="Disk" percent={diskPct} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* ─── Services ───────────────────────────────────────────────────── */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">
              Service <span className="font-medium text-muted">{filteredServices.length}</span>
            </h2>
            <p className="mt-0.5 text-sm text-muted">Ketersediaan, throughput, dan latensi tiap service.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">Cari service</span>
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-muted" />
              <input
                type="search"
                placeholder="Cari service"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                className="h-9 w-52 rounded-full border border-line bg-canvas pl-10 pr-4 text-sm text-ink placeholder:text-muted focus:outline-none"
              />
            </label>

            <Segmented
              label="Filter status"
              value={serviceStatusFilter}
              onChange={(v) => setServiceStatusFilter(v as typeof serviceStatusFilter)}
              options={[
                { value: 'all', label: 'Semua' },
                { value: 'UP', label: 'Normal' },
                { value: 'DOWN', label: 'Bermasalah' },
              ]}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-y border-line bg-slate-50/70 dark:bg-canvas/40">
                <th className="eyebrow px-6 py-3">Service</th>
                <th className="eyebrow px-4 py-3">Host</th>
                <th className="eyebrow px-4 py-3">Stack</th>
                <th className="eyebrow px-4 py-3">Status</th>
                <th className="eyebrow px-4 py-3 text-right">Throughput</th>
                <th className="eyebrow px-6 py-3 text-right">Latensi P99</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredServices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-muted">
                    Tidak ada service yang cocok.
                  </td>
                </tr>
              )}
              {filteredServices.map((svc) => (
                <tr
                  key={svc.id}
                  className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-canvas/40"
                  onClick={() => navigate(`/services/${svc.id}`)}
                >
                  <td className="px-6 py-3.5">
                    <Link
                      to={`/services/${svc.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-semibold text-ink hover:text-orange-700 dark:hover:text-orange-300"
                    >
                      {svc.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-muted">{svc.serverName || svc.host || '—'}</td>
                  <td className="px-4 py-3.5 text-muted">{svc.stack || '—'}</td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={svc.status} />
                  </td>
                  {/* A service that does not respond has no meaningful throughput/latency. */}
                  <td className="px-4 py-3.5 text-right tabular-nums text-ink">
                    {svc.status !== 'offline' && svc.status !== 'critical' && svc.throughputRps != null
                      ? `${svc.throughputRps.toFixed(1)} req/s`
                      : '—'}
                  </td>
                  <td className="px-6 py-3.5 text-right tabular-nums text-ink">
                    {svc.status !== 'offline' && svc.status !== 'critical' && svc.latencyP99Ms != null
                      ? `${svc.latencyP99Ms} ms`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <QuickAddServerModal
        isOpen={isAddServerOpen}
        onClose={() => setIsAddServerOpen(false)}
        onSuccess={handleManualRefresh}
        projects={projects}
        servers={servers}
        defaultProjectId={selectedProjectForServer}
      />
      <QuickCreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onSuccess={handleManualRefresh}
        servers={servers}
      />
    </div>
  );
};

// ─── Local presentational helpers ─────────────────────────────────────────

const ENV_LABELS: Record<string, string> = {
  PRODUCTION: 'Produksi',
  STAGING: 'Staging',
  DEVELOPMENT: 'Development',
};

function formatEnv(env?: string): string {
  if (!env) return 'Produksi';
  return ENV_LABELS[env.toUpperCase()] ?? env;
}

interface QuickActionProps {
  icon: LucideIcon;
  label: string;
  tile: string;
  to?: string;
  onClick?: () => void;
}

const QuickAction: React.FC<QuickActionProps> = ({ icon: Icon, label, tile, to, onClick }) => {
  const body = (
    <>
      <span className={`icon-tile h-16 w-16 rounded-[20px] ${tile}`}>
        <Icon className="h-6 w-6" />
      </span>
      <span className="text-[15px] font-medium text-ink">{label}</span>
    </>
  );
  const className = 'flex flex-col items-center gap-3 rounded-2xl py-2 transition-transform hover:-translate-y-0.5';
  return to ? (
    <Link to={to} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  );
};

const SectionHeader: React.FC<{ title: string; count?: number; action?: React.ReactNode }> = ({
  title,
  count,
  action,
}) => (
  <div className="flex items-center justify-between gap-3">
    <h2 className="text-xl font-bold tracking-tight text-ink">
      {title} {count !== undefined && <span className="font-medium text-muted">{count}</span>}
    </h2>
    {action}
  </div>
);

const EmptyCard: React.FC<{ text: string }> = ({ text }) => (
  <div className="card px-6 py-10 text-center text-sm text-muted">{text}</div>
);

/** Label, value and a thin bar; turns amber/red as usage climbs. */
const UsageMeter: React.FC<{ label: string; percent: number | null }> = ({ label, percent }) => {
  const known = percent != null && Number.isFinite(percent);
  const pct = known ? Math.max(0, Math.min(percent as number, 100)) : 0;
  const bar = !known ? '' : pct >= 90 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div title={known ? undefined : 'node_exporter tidak terjangkau'}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm text-muted">{label}</span>
        <span className="text-sm font-semibold tabular-nums text-ink">{known ? `${pct.toFixed(0)}%` : NO_DATA}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};
