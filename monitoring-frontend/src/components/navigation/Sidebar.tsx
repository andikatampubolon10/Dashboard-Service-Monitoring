import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Home, Server, Boxes, Gauge, FolderKanban, Activity, LucideIcon } from 'lucide-react';
import { monitoringApi } from '../../services/monitoringApi';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Pastel tile classes: background + icon colour, light and dark. */
  tile: string;
  end?: boolean;
}

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Ringkasan',
    items: [
      { to: '/', label: 'Beranda', icon: Home, end: true, tile: 'bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300' },
      { to: '/projects', label: 'Projek', icon: FolderKanban, tile: 'bg-pink-100 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300' },
    ],
  },
  {
    title: 'Infrastruktur',
    items: [
      { to: '/servers', label: 'Server', icon: Server, tile: 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300' },
      { to: '/services', label: 'Service', icon: Boxes, tile: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300' },
    ],
  },
  {
    title: 'Pengujian',
    items: [
      { to: '/stress-test', label: 'Stress Test', icon: Gauge, tile: 'bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
    ],
  },
];

/** Live connection state of the monitoring backend, shown under the brand. */
const BackendStatus: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['backend-health'],
    queryFn: () => monitoringApi.getHealthStatus(),
    refetchInterval: 30_000,
  });

  const connected = data?.status === 'healthy';
  const label = isLoading ? 'Menghubungkan…' : connected ? 'Terhubung' : 'Backend tidak terjangkau';
  const dot = isLoading ? 'bg-slate-400' : connected ? 'bg-emerald-500' : 'bg-rose-500';

  return (
    <span className="flex items-center gap-1.5 text-[13px] text-muted">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
};

export const Sidebar: React.FC = () => {
  return (
    <aside className="z-30 flex w-64 shrink-0 select-none flex-col border-r border-line bg-slate-50/80 dark:bg-canvas">
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <Link to="/" className="flex items-center gap-3 px-2 pb-6 pt-6">
          <span className="icon-tile h-11 w-11 rounded-2xl bg-orange-600 text-white">
            <Activity className="h-5 w-5" strokeWidth={2.4} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-bold leading-tight tracking-tight text-ink">
              INaAI Monitoring
            </span>
            <BackendStatus />
          </span>
        </Link>

        <nav className="space-y-6">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <div className="eyebrow mb-2 px-3">{section.title}</div>
              <ul className="space-y-1">
                {section.items.map(({ to, label, icon: Icon, tile, end }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={end}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-2xl border px-2.5 py-2 text-[15px] font-medium transition-colors ${
                          isActive
                            ? 'border-line bg-slate-100 text-ink dark:bg-surface'
                            : 'border-transparent text-slate-600 hover:bg-slate-100/70 hover:text-ink dark:text-slate-400 dark:hover:bg-surface/60'
                        }`
                      }
                    >
                      <span className={`icon-tile h-9 w-9 ${tile}`}>
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </aside>
  );
};
