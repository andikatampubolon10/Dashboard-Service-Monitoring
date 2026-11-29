import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HardDrive,
  Layers,
  Server,
  FolderKanban,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Bot,
} from 'lucide-react';
import { Server as ServerType, Service, Project } from '../../types';
import { AiIncidentTipsModal } from './AiIncidentTipsModal';

interface AttentionCenterProps {
  servers: ServerType[];
  services: Service[];
  projects: Project[];
}

interface AttentionItem {
  id: string;
  type: 'server_disk' | 'server_cpu' | 'service_down' | 'project_degraded';
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;
  targetName: string;
  targetId: string;
  linkTo: string;
  metricBadge: string;
  description: string;
  recommendation: string;
}

export const AttentionCenter: React.FC<AttentionCenterProps> = ({
  servers,
  services,
  projects,
}) => {
  const navigate = useNavigate();
  const [selectedIssueForAi, setSelectedIssueForAi] = useState<AttentionItem | null>(null);
  const [initialModalTab, setInitialModalTab] = useState<'guide' | 'prompt'>('guide');

  const handleOpenTips = (issue: AttentionItem, tab: 'guide' | 'prompt' = 'guide') => {
    setInitialModalTab(tab);
    setSelectedIssueForAi(issue);
  };

  const issues = useMemo<AttentionItem[]>(() => {
    const list: AttentionItem[] = [];

    // 1. Check Server Storage / Disk Saturation
    for (const srv of servers) {
      const sys = srv.system;
      const diskPct = sys?.disk?.usedPercent ?? (srv.diskTotalBytes ? Math.round(((srv.diskUsedBytes ?? 0) / srv.diskTotalBytes) * 100) : 0);
      const diskUsedGb = sys?.disk?.usedGb ?? ((srv.diskUsedBytes ?? 0) / (1024 * 1024 * 1024));
      const diskTotalGb = sys?.disk?.totalGb ?? ((srv.diskTotalBytes ?? 0) / (1024 * 1024 * 1024));
      const freeGb = Math.max(0, diskTotalGb - diskUsedGb);

      if (diskPct >= 85) {
        list.push({
          id: `disk-${srv.id}`,
          type: 'server_disk',
          severity: diskPct >= 90 ? 'CRITICAL' : 'WARNING',
          title: 'Kapasitas Storage Mendekati Penuh',
          targetName: srv.displayName || srv.name,
          targetId: srv.id,
          linkTo: `/servers/${srv.id}`,
          metricBadge: `Disk ${diskPct.toFixed(1)}% (${freeGb.toFixed(1)} GB Free)`,
          description: `Partisi root pada server ${srv.host} telah terpakai ${diskPct.toFixed(1)}% (${diskUsedGb.toFixed(1)} GB dari ${diskTotalGb.toFixed(1)} GB). Sisa kapasitas sangat menipis.`,
          recommendation: 'Jalankan pembersihan docker cache (docker system prune) atau log kontainer untuk mencegah server hang.',
        });
      }

      // Check Server CPU / Load Average
      const cpuPct = sys?.cpu?.usagePercent ?? srv.cpuUsagePercent ?? 0;
      const load1 = sys?.loadAverage?.load1 ?? 0;
      const cores = sys?.cpu?.cores ?? 2;
      if (cpuPct >= 85 || load1 >= cores * 2) {
        list.push({
          id: `cpu-${srv.id}`,
          type: 'server_cpu',
          severity: 'WARNING',
          title: 'Lonjakan Beban CPU / Load Average',
          targetName: srv.displayName || srv.name,
          targetId: srv.id,
          linkTo: `/servers/${srv.id}`,
          metricBadge: `CPU ${cpuPct.toFixed(1)}% | Load ${load1.toFixed(2)}`,
          description: `Utilisasi CPU pada server ${srv.host} berada di atas batas normal (${cpuPct.toFixed(1)}%).`,
          recommendation: 'Periksa container atau proses aktif yang mengonsumsi thread CPU berlebih.',
        });
      }
    }

    // 2. Check Offline / Unhealthy Microservices
    for (const svc of services) {
      if (svc.status !== 'healthy') {
        const hostName = svc.serverName || svc.host || 'Unknown Host';
        list.push({
          id: `svc-${svc.id}`,
          type: 'service_down',
          severity: 'CRITICAL',
          title: 'Microservice Tidak Merespon / Offline',
          targetName: svc.name,
          targetId: svc.id,
          linkTo: `/services/${svc.id}`,
          metricBadge: `Offline di ${hostName}`,
          description: `Endpoint ${svc.name} pada host ${hostName} gagal merespon probe ketersediaan port.`,
          recommendation: 'Periksa status container Docker, restart service, atau cek file log untuk melacak kegagalan.',
        });
      }
    }

    // 3. Check Degraded Projects
    for (const proj of projects) {
      const pServerIds = proj.serverIds || [];
      const projectServers = servers.filter((s) => pServerIds.includes(s.id));
      const hasCriticalServer = projectServers.some((s) => {
        const disk = s.system?.disk?.usedPercent ?? (s.diskTotalBytes ? Math.round(((s.diskUsedBytes ?? 0) / s.diskTotalBytes) * 100) : 0);
        return disk >= 90 || s.status === 'critical';
      });

      if (hasCriticalServer) {
        list.push({
          id: `proj-${proj.id}`,
          type: 'project_degraded',
          severity: 'WARNING',
          title: 'Infrastruktur Projek Memerlukan Perhatian',
          targetName: proj.name,
          targetId: proj.id,
          linkTo: `/projects/${proj.id}`,
          metricBadge: `${proj.env || 'PRODUCTION'} Environment`,
          description: `Projek "${proj.name}" menaungi node server yang mengalami kejenuhan resource atau insiden kritis.`,
          recommendation: 'Evaluasi alokasi server dan beban microservice dalam domain projek ini.',
        });
      }
    }

    // Critical first, then warning, then info; stable within a severity.
    const rank: Record<AttentionItem['severity'], number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };
    return list.sort((a, b) => rank[a.severity] - rank[b.severity]);
  }, [servers, services, projects]);

  const [showAll, setShowAll] = useState(false);

  if (issues.length === 0) {
    return (
      <section className="card flex items-center gap-4 p-6">
        <span className="icon-tile h-12 w-12 bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
          <CheckCircle2 className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-lg font-bold text-ink">Tidak ada yang perlu ditangani</h2>
          <p className="mt-0.5 text-sm text-muted">Semua server, service, dan projek yang terpantau dalam kondisi normal.</p>
        </div>
      </section>
    );
  }

  const criticalCount = issues.filter((i) => i.severity === 'CRITICAL').length;
  const visible = showAll ? issues : issues.slice(0, VISIBLE_LIMIT);

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pb-4 pt-6">
        <div className="flex items-center gap-3">
          <span className="icon-tile h-11 w-11 bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-ink">Perlu ditangani</h2>
            <p className="text-sm text-muted">
              {issues.length} masalah{criticalCount > 0 && ` · ${criticalCount} kritis`}
            </p>
          </div>
        </div>
      </header>

      <ul className="divide-y divide-line border-t border-line">
        {visible.map((issue) => {
          const Icon = ISSUE_ICON[issue.type];
          const isCrit = issue.severity === 'CRITICAL';
          return (
            <li key={issue.id} className="flex flex-col gap-3 px-6 py-4 lg:flex-row lg:items-center">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className={`icon-tile mt-0.5 h-9 w-9 ${
                    isCrit
                      ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                      : 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate font-semibold text-ink">{issue.targetName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isCrit
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                      }`}
                    >
                      {isCrit ? 'Kritis' : 'Peringatan'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted">
                    {ISSUE_LABEL[issue.type]} · {issue.metricBadge}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 pl-12 lg:pl-0">
                <button
                  type="button"
                  onClick={() => handleOpenTips(issue, 'guide')}
                  className="btn-secondary px-3 py-1.5 text-[13px]"
                  title="Langkah penanganan yang disarankan"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                  Tips AI
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTips(issue, 'prompt')}
                  className="btn-secondary px-3 py-1.5 text-[13px]"
                  title="Prompt siap salin untuk asisten AI"
                >
                  <Bot className="h-3.5 w-3.5 text-muted" />
                  Prompt
                </button>
                <button
                  type="button"
                  onClick={() => navigate(issue.linkTo)}
                  className="btn-primary px-3.5 py-1.5 text-[13px]"
                >
                  Buka
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {issues.length > VISIBLE_LIMIT && (
        <div className="border-t border-line px-6 py-3 text-center">
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-sm font-semibold text-orange-700 hover:text-orange-800 dark:text-orange-300"
          >
            {showAll ? 'Tampilkan lebih sedikit' : `Tampilkan semua (${issues.length})`}
          </button>
        </div>
      )}

      <AiIncidentTipsModal
        isOpen={Boolean(selectedIssueForAi)}
        onClose={() => setSelectedIssueForAi(null)}
        incident={selectedIssueForAi}
        initialTab={initialModalTab}
      />
    </section>
  );
};

const VISIBLE_LIMIT = 5;

const ISSUE_ICON: Record<AttentionItem['type'], typeof Server> = {
  server_disk: HardDrive,
  server_cpu: Server,
  service_down: Layers,
  project_degraded: FolderKanban,
};

const ISSUE_LABEL: Record<AttentionItem['type'], string> = {
  server_disk: 'Disk hampir penuh',
  server_cpu: 'Beban CPU tinggi',
  service_down: 'Service tidak merespons',
  project_degraded: 'Projek terdampak insiden',
};
