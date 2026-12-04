// Utility functions for formatting numbers, bytes, latency, and percentages.
// Every formatter accepts null/undefined (value not measured) and renders it as NO_DATA,
// so a missing metric is never shown as a made-up 0.

export const NO_DATA = '—';

/** True when the value is a real, finite number. */
export function hasValue(v: number | null | undefined): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function formatNumber(num: number | null | undefined): string {
  if (!hasValue(num)) return NO_DATA;
  if (num >= 1_000_000_000) {
    return (num / 1_000_000_000).toFixed(1) + 'B';
  }
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1) + 'M';
  }
  if (num >= 10_000) {
    return (num / 1_000).toFixed(1) + 'k';
  }
  return num.toLocaleString('en-US');
}

export function formatBytes(bytes: number | null | undefined, decimals = 1): string {
  if (!hasValue(bytes)) return NO_DATA;
  if (bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export function formatLatency(ms: number | null | undefined): string {
  if (!hasValue(ms)) return NO_DATA;
  if (ms >= 1000) {
    return (ms / 1000).toFixed(2) + ' s';
  }
  if (ms >= 100) {
    return Math.round(ms) + ' ms';
  }
  return ms.toFixed(1) + ' ms';
}

export function formatPercent(val: number | null | undefined, decimals = 2): string {
  if (!hasValue(val)) return NO_DATA;
  return val.toFixed(decimals) + '%';
}

export function formatRps(rps: number | null | undefined): string {
  if (!hasValue(rps)) return NO_DATA;
  if (rps >= 1000) {
    return (rps / 1000).toFixed(1) + 'k RPS';
  }
  return rps.toFixed(1) + ' RPS';
}

export function formatDeltaPercent(val: number): { text: string; isPositive: boolean; isNeutral: boolean } {
  if (Math.abs(val) < 0.01) {
    return { text: '0.0%', isPositive: true, isNeutral: true };
  }
  const sign = val > 0 ? '+' : '';
  return {
    text: `${sign}${val.toFixed(1)}%`,
    isPositive: val > 0,
    isNeutral: false,
  };
}

/** used / total as a whole percentage, or null when either side was not measured. */
export function usedPercent(used: number | null | undefined, total: number | null | undefined): number | null {
  if (!hasValue(used) || !hasValue(total) || total <= 0) return null;
  return Math.round((used / total) * 100);
}
