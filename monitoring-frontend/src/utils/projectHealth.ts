import { HealthStatus, Project } from '../types';

export interface ProjectHealth {
  status: HealthStatus;
  label: string;
  /** Share of services up, or null when no service data exists (never a made-up 100%). */
  upPct: number | null;
}

/**
 * Display health for a project card.
 * The project list endpoint does not compute services per project, so a
 * project with no service data is shown as "no data", not as healthy.
 */
export function getProjectHealth(project: Pick<Project, 'status' | 'servicesCount' | 'upServicesCount'>): ProjectHealth {
  const total = project.servicesCount || 0;
  if (total === 0) {
    return { status: 'offline', label: 'Belum ada data', upPct: null };
  }
  const upPct = Math.round(((project.upServicesCount || 0) / total) * 100);
  switch (project.status) {
    case 'HEALTHY':
      return { status: 'healthy', label: 'Sehat', upPct };
    case 'DEGRADED':
      return { status: 'degraded', label: 'Menurun', upPct };
    default:
      return { status: 'critical', label: 'Kritis', upPct };
  }
}
