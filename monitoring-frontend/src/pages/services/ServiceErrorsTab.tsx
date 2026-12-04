import React from 'react';
import { useParams } from 'react-router-dom';
import { useServiceErrors } from '../../hooks/useServiceErrors';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { ServiceError } from '../../types';
import { AlertOctagon } from 'lucide-react';

export const ServiceErrorsTab: React.FC = () => {
  const { id = 'live-consult-service' } = useParams<{ id: string }>();
  const { data: errors = [], isLoading } = useServiceErrors(id);

  const totalErrors = errors.reduce((acc, curr) => acc + curr.occurrences, 0);

  const columns: ColumnDef<ServiceError>[] = [
    {
      key: 'type',
      header: 'STATUS & ENDPOINT',
      sortable: true,
      render: (row) => (
        <div>
          <div className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
            <span>{row.type}</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
            {row.message}
          </div>
        </div>
      ),
    },
    {
      key: 'affectedEndpoint',
      header: 'PATH',
      sortable: true,
      render: (row) => (
        <span className="font-mono text-slate-700 dark:text-slate-300 text-xs font-medium">
          {row.affectedEndpoint}
        </span>
      ),
    },
    {
      key: 'occurrences',
      header: 'JUMLAH (SEJAK SERVICE START)',
      sortable: true,
      render: (row) => (
        <span className="font-mono font-bold text-xs text-rose-600 dark:text-rose-400">
          {row.occurrences.toLocaleString('id-ID')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Endpoint dengan respons galat
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <strong className="text-rose-600 dark:text-rose-400 font-mono">{totalErrors.toLocaleString('id-ID')}</strong>{' '}
            respons 4xx/5xx sejak service terakhir dijalankan, dari counter Prometheus per endpoint. Exception dan
            stack trace tidak tersedia dari /metrics.
          </p>
        </div>
      </div>

      <DataTable
        data={errors as unknown as Record<string, unknown>[]}
        columns={columns as unknown as ColumnDef<Record<string, unknown>>[]}
        isLoading={isLoading}
        searchPlaceholder="Cari status atau endpoint..."
        pageSize={10}
      />
    </div>
  );
};
