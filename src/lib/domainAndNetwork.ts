export type AppSurface = 'main' | 'admin';

export const MAIN_DOMAINS = new Set(['taemryflux.online', 'www.taemryflux.online']);
export const ADMIN_DOMAINS = new Set(['taemryfluxadmin786.online', 'www.taemryfluxadmin786.online']);

export function resolveAppSurface(hostname: string, pathname: string, search: string): AppSurface {
  const cleanHost = (hostname || '').trim().toLowerCase().replace(/:\d+$/, '');

  if (ADMIN_DOMAINS.has(cleanHost)) {
    return 'admin';
  }

  if (MAIN_DOMAINS.has(cleanHost)) {
    return 'main';
  }

  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');
  if (cleanPath === '/admin' || params.get('admin') === '1') {
    return 'admin';
  }

  return 'main';
}

export type ConnectionHealthStatus = 'online' | 'slow' | 'offline';

export interface ConnectionHealthReport {
  status: ConnectionHealthStatus;
  title: string;
  message: string;
  latencyMs: number | null;
}

export function evaluateConnectionHealth(params: {
  navigatorOnline: boolean;
  healthOk: boolean;
  latencyMs: number | null;
  effectiveType?: string;
  rtt?: number;
}): ConnectionHealthReport {
  const { navigatorOnline, healthOk, latencyMs, effectiveType, rtt } = params;

  if (!navigatorOnline || !healthOk) {
    return {
      status: 'offline',
      title: 'Internet Error',
      message: 'No internet connection. Please connect to the internet and try again.',
      latencyMs,
    };
  }

  const normalizedType = (effectiveType || '').toLowerCase();
  const isSlowLatency = latencyMs !== null && latencyMs >= 1200;
  const isSlowLink =
    normalizedType === '2g' ||
    normalizedType === 'slow-2g' ||
    normalizedType === '3g' ||
    (typeof rtt === 'number' && rtt >= 400);

  if (isSlowLatency || isSlowLink) {
    return {
      status: 'slow',
      title: '',
      message: '',
      latencyMs,
    };
  }

  return {
    status: 'online',
    title: 'Connected',
    message: '',
    latencyMs,
  };
}

export function getPageTransitionDelayMs(report: ConnectionHealthReport): number {
  if (report.status !== 'slow') return 0;
  if (report.latencyMs !== null && report.latencyMs > 0) {
    return Math.min(1800, Math.max(450, Math.round(report.latencyMs * 0.5)));
  }
  return 700;
}
