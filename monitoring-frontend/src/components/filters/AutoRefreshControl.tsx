import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useGlobalFilters } from '../../context/FilterContext';

const INTERVALS = [
  { value: 5, label: '5 dtk' },
  { value: 10, label: '10 dtk' },
  { value: 30, label: '30 dtk' },
  { value: 60, label: '60 dtk' },
  { value: 0, label: 'Mati' },
];

export const AutoRefreshControl: React.FC = () => {
  const { filter, setRefreshInterval, triggerManualRefresh } = useGlobalFilters();
  const [isSpinning, setIsSpinning] = useState(false);

  const handleManualClick = () => {
    setIsSpinning(true);
    triggerManualRefresh();
    setTimeout(() => setIsSpinning(false), 600);
  };

  return (
    <div className="flex h-9 items-center rounded-full border border-line bg-surface text-sm text-ink">
      <label className="flex items-center gap-1.5 pl-3 pr-1">
        <span className="text-muted">Segarkan</span>
        <select
          value={filter.refreshInterval}
          onChange={(e) => setRefreshInterval(Number(e.target.value))}
          className="cursor-pointer bg-transparent font-medium focus:outline-none dark:[color-scheme:dark]"
        >
          {INTERVALS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <span className="h-5 w-px bg-line" />
      <button
        type="button"
        onClick={handleManualClick}
        className="flex h-full items-center px-3 text-muted transition-colors hover:text-ink"
        title="Segarkan sekarang"
        aria-label="Segarkan sekarang"
      >
        <RefreshCw className={`h-4 w-4 ${isSpinning ? 'animate-spin' : ''}`} />
      </button>
    </div>
  );
};
