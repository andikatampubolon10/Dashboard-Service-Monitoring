import React from 'react';
import { Clock } from 'lucide-react';
import { useGlobalFilters } from '../../context/FilterContext';
import { TimeRangePreset } from '../../types';

const OPTIONS: { value: TimeRangePreset; label: string }[] = [
  { value: '5m', label: '5 menit terakhir' },
  { value: '15m', label: '15 menit terakhir' },
  { value: '1h', label: '1 jam terakhir' },
  { value: '6h', label: '6 jam terakhir' },
  { value: '24h', label: '24 jam terakhir' },
  { value: '7d', label: '7 hari terakhir' },
];

export const TimeRangePicker: React.FC = () => {
  const { filter, setTimeRange } = useGlobalFilters();

  return (
    <label className="flex h-9 items-center gap-2 rounded-full border border-line bg-surface pl-3 pr-2 text-sm text-ink">
      <Clock className="h-4 w-4 text-muted" />
      <span className="sr-only">Rentang waktu</span>
      <select
        value={filter.timeRange}
        onChange={(e) => setTimeRange(e.target.value as TimeRangePreset)}
        className="cursor-pointer bg-transparent pr-1 font-medium focus:outline-none dark:[color-scheme:dark]"
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
};
