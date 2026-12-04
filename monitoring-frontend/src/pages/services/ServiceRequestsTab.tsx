import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useServiceRequests } from '../../hooks/useServiceRequests';
import { useServiceDailyRequests } from '../../hooks/useServiceDailyRequests';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { LineChart, LineSeriesConfig } from '../../components/charts/LineChart';
import { ChartSkeleton } from '../../components/common/LoadingSkeleton';
import { ServiceRequest } from '../../types';
import { formatTime } from '../../utils/dateUtils';
import { Activity, TrendingUp } from 'lucide-react';
import { formatLatency } from '../../utils/formatters';

export const ServiceRequestsTab: React.FC = () => {
  const { id = 'live-consult-service' } = useParams<{ id: string }>();
  const [granularity, setGranularity] = useState<'hourly' | 'daily'>('daily');
  const { data: requests = [], isLoading } = useServiceRequests(id);
  const { data: dailyRequests = [], isLoading: isLoadingDaily } = useServiceDailyRequests(id, granularity);

  const requestTimelineSeries: LineSeriesConfig[] = [
    { key: 'successfulRequests', name: '2xx/3xx Success', color: '#10b981', strokeWidth: 2 },
    { key: 'clientErrors', name: '4xx Warn', color: '#f59e0b', strokeWidth: 2 },
    { key: 'serverErrors', name: '5xx Error', color: '#f43f5e', strokeWidth: 2 },
  ];

  const columns: ColumnDef<ServiceRequest>[] = [
    {
      key: 'method',
      header: 'METHOD & PATH',
      sortable: true,
      render: (row) => (
        <div className="font-mono text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] ${
              row.method === 'GET'
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                : row.method === 'POST'
                ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
            }`}
          >
            {row.method}
          </span>
          <span>{row.path}</span>
        </div>
      ),
    },
    {
      key: 'statusCode',
      header: 'STATUS',
      sortable: true,
      render: (row) => (
        <span
          className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
            row.statusCode >= 500
              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
              : row.statusCode >= 400
              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
          }`}
        >
          {row.statusCode}
        </span>
      ),
    },
    {
      key: 'count',
      header: 'JUMLAH',
      sortable: true,
      align: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
          {(row.count ?? 1).toLocaleString('id-ID')}
        </span>
      ),
    },
    {
      key: 'durationMs',
      header: 'RATA-RATA LATENSI',
      sortable: true,
      render: (row) => {
        const ms = row.durationMs;
        const tone =
          ms == null
            ? 'text-slate-400'
            : ms > 1000
            ? 'text-rose-600 dark:text-rose-400 font-bold'
            : ms > 100
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-emerald-600 dark:text-emerald-400';
        return <span className={`font-mono font-semibold ${tone}`}>{formatLatency(ms)}</span>;
      },
    },
    {
      key: 'timestamp',
      header: 'WAKTU',
      sortable: true,
      render: (row) => (
        <span className="text-slate-500 dark:text-slate-400 text-[11px] font-mono">
          {formatTime(row.timestamp)}
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-6">
      {/* Top Header & Time-series Line Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Request Rate &amp; Volume Timeline ({id})
            </h2>
          </div>
          
          {/* Granularity Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setGranularity('hourly')}
              className={`px-2.5 py-1 rounded-md transition ${
                granularity === 'hourly'
                  ? 'bg-cyan-500 text-white shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Per Jam (24h)
            </button>
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`px-2.5 py-1 rounded-md transition ${
                granularity === 'daily'
                  ? 'bg-cyan-500 text-white shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Per Hari (14 hari)
            </button>
          </div>
        </div>

        {isLoadingDaily ? (
          <ChartSkeleton height="h-48" />
        ) : (
          <LineChart
            data={dailyRequests.map((d) => ({
              ...d,
              timestamp: d.displayDate || d.time || d.timestamp || d.date,
            })) as unknown as Record<string, unknown>[]}
            series={requestTimelineSeries}
            xAxisKey="timestamp"
            height={200}
            unit="reqs"
          />
        )}
      </div>

      {/* Raw Trace Stream Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-500" />
              <span>Aktivitas Endpoint ({requests.length} baris)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Satu baris per endpoint per siklus scrape: jumlah request baru dan rata-rata latensinya pada
              interval itu, dihitung dari counter Prometheus. Request individual, header, dan payload tidak
              tersedia dari /metrics.
            </p>
          </div>
        </div>

        <DataTable
          data={requests as unknown as Record<string, unknown>[]}
          columns={columns as unknown as ColumnDef<Record<string, unknown>>[]}
          isLoading={isLoading}
          searchPlaceholder="Cari path, method, atau status..."
          pageSize={10}
        />
      </div>
    </div>
  );
};
