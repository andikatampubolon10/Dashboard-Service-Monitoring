import React, { ReactNode } from 'react';
import { ArrowUpRight, ArrowDownRight, Minus, HelpCircle } from 'lucide-react';
import { formatDeltaPercent } from '../../utils/formatters';

interface MetricCardProps {
  title: string;
  value: string | number;
  unit?: string;
  deltaPercent?: number;
  deltaLabel?: string;
  subtext?: string | ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  statusColor?: 'emerald' | 'amber' | 'rose' | 'cyan' | 'default';
  tooltip?: string;
}

const VALUE_COLOR: Record<NonNullable<MetricCardProps['statusColor']>, string> = {
  emerald: 'text-emerald-700 dark:text-emerald-300',
  amber: 'text-amber-700 dark:text-amber-300',
  rose: 'text-rose-700 dark:text-rose-300',
  cyan: 'text-ink',
  default: 'text-ink',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  unit,
  deltaPercent,
  deltaLabel = 'dibanding periode sebelumnya',
  subtext,
  icon,
  onClick,
  statusColor = 'default',
  tooltip,
}) => {
  const delta = deltaPercent !== undefined ? formatDeltaPercent(deltaPercent) : null;
  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card block w-full p-6 text-left ${onClick ? 'transition-colors hover:border-slate-300 dark:hover:border-slate-600' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="eyebrow flex items-center gap-1.5">
          {icon && <span className="text-slate-400">{icon}</span>}
          <span>{title}</span>
          {tooltip && (
            <span title={tooltip} className="cursor-help text-slate-400 hover:text-muted">
              <HelpCircle className="h-3.5 w-3.5" />
            </span>
          )}
        </div>

        {delta && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold ${
              delta.isNeutral
                ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                : delta.isPositive
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
            }`}
            title={deltaLabel}
          >
            {delta.isNeutral ? (
              <Minus className="h-3 w-3" />
            ) : delta.isPositive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {delta.text}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <span className={`text-[32px] font-bold leading-none tracking-tight tabular-nums ${VALUE_COLOR[statusColor]}`}>
          {value}
        </span>
        {unit && <span className="text-base font-medium text-muted">{unit}</span>}
      </div>

      {subtext && <div className="mt-3 truncate text-sm text-muted">{subtext}</div>}
    </Wrapper>
  );
};
