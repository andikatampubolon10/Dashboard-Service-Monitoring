import React from 'react';
import { HealthStatus } from '../../types';
import { getHealthStatusClasses } from '../../utils/statusColors';

const STATUS_LABELS: Partial<Record<HealthStatus, string>> = {
  healthy: 'Sehat',
  warning: 'Peringatan',
  degraded: 'Menurun',
  critical: 'Kritis',
  offline: 'Offline',
};

interface StatusBadgeProps {
  status: HealthStatus;
  label?: string;
  size?: 'sm' | 'md';
  showDot?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  size = 'sm',
  showDot = true,
}) => {
  const { bg, text, border, dot, pulse } = getHealthStatusClasses(status);
  const displayLabel = label || STATUS_LABELS[status] || status;

  const sizeClasses = size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm';

  return (
    <span
      className={`inline-flex items-center whitespace-nowrap font-semibold rounded-full border ${bg} ${text} ${border} ${sizeClasses}`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full mr-1.5 ${dot} ${
            pulse ? 'animate-pulse' : ''
          }`}
        />
      )}
      {displayLabel}
    </span>
  );
};
