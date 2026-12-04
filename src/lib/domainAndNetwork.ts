export type AppSurface = 'main' | 'admin';

export const MAIN_DOMAINS = new Set(['taemryflux.online', 'www.taemryflux.online']);
export const ADMIN_ROUTE_PATH = '/@mistrtaimur7';

function normalizeRoutePath(rawPath: string): string {
  let decoded = rawPath || '/';
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // keep raw path if malformed encoding
  }
  return decoded.trim().replace(/\/+$/, '').toLowerCase() || '/';
}

export function resolveAppSurface(
  hostname: string,
  pathname: string,
  search: string,
  hash = ''
): AppSurface {
  const cleanHost = (hostname || '').trim().toLowerCase().replace(/:\d+$/, '');
  const cleanPath = normalizeRoutePath(pathname);
  const cleanHashPath = normalizeRoutePath((hash || '').replace(/^#/, ''));

  const isAdminPath = (p: string) =>
    p === ADMIN_ROUTE_PATH || p.startsWith(`${ADMIN_ROUTE_PATH}/`);

  if (isAdminPath(cleanPath) || isAdminPath(cleanHashPath)) {
    return 'admin';
  }

  if (MAIN_DOMAINS.has(cleanHost)) {
    return 'main';
  }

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
