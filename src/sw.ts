import { precacheAndRoute } from 'workbox-precaching';

interface SwClient {
  id: string;
  url: string;
  focus?: () => Promise<SwClient>;
  postMessage: (msg: unknown) => void;
}

interface SwNotificationAction {
  action: string;
  title: string;
}

interface SwNotificationOptions {
  body?: string;
  icon?: string;
  badge?: string;
  tag?: string;
  renotify?: boolean;
  requireInteraction?: boolean;
  data?: Record<string, unknown>;
  actions?: SwNotificationAction[];
}

interface SwRegistration {
  showNotification: (title: string, options?: SwNotificationOptions) => Promise<void>;
}

interface SwGlobal {
  __WB_MANIFEST?: Array<{ url: string; revision: string | null }>;
  registration: SwRegistration;
  skipWaiting: () => Promise<void>;
  clients: {
    claim: () => Promise<void>;
    matchAll: (opts?: { type?: string; includeUncontrolled?: boolean }) => Promise<SwClient[]>;
    openWindow: (url: string) => Promise<SwClient | null>;
  };
  addEventListener: (type: string, listener: (event: any) => void) => void;
}

declare global {
  interface Window {
    __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  }
}

const sw = self as unknown as SwGlobal;

precacheAndRoute(self.__WB_MANIFEST || []);

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event: { waitUntil: (p: Promise<unknown>) => void }) => {
  event.waitUntil(sw.clients.claim());
});

async function fetchSignalForNotification(data: Record<string, unknown> | undefined) {
  const broker = data?.broker === 'quotex' ? 'quotex' : 'pocket_option';
  const symbol = typeof data?.symbol === 'string' && data.symbol ? data.symbol : 'EUR/USD';
  const market = data?.market === 'otc' ? 'otc' : 'live';
  const seconds = typeof data?.seconds === 'number' && data.seconds > 0 ? data.seconds : 60;
  const timeframe = typeof data?.timeframe === 'string' && data.timeframe ? data.timeframe : '1 min';
  const basePrice = typeof data?.basePrice === 'number' && data.basePrice > 0 ? data.basePrice : 1.085;
  const decimals = typeof data?.decimals === 'number' ? data.decimals : 4;
  const stake = typeof data?.stake === 'number' && data.stake > 0 ? data.stake : 10;

  try {
    const params = new URLSearchParams({
      broker,
      symbol,
      market,
      seconds: String(seconds),
      basePrice: String(basePrice),
      decimals: String(decimals),
    });
    const res = await fetch(`/api/market/candles?${params.toString()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Market fetch failed');
    const payload = (await res.json()) as {
      ok?: boolean;
      analysis?: { direction?: 'CALL' | 'PUT'; strength?: number; entryPrice?: string };
    };
    const dir = payload?.analysis?.direction === 'PUT' ? 'SELL' : 'BUY';
    const rawStrength = payload?.analysis?.strength ?? 90;
    const strength = Math.max(88, Math.min(94, Math.round(rawStrength)));

    await sw.registration.showNotification(`${dir} ${symbol} (${market.toUpperCase()}) · ${strength}%`, {
      body: `${timeframe} · Stake $${stake} · Tap "New Signal" anytime for the next trade.`,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'taemry-flux-trade-signal',
      renotify: true,
      requireInteraction: true,
      data: { broker, symbol, market, seconds, timeframe, basePrice, decimals, stake },
      actions: [
        { action: 'next_signal', title: 'New Signal' },
        { action: 'open_app', title: 'Open Bot' },
      ],
    });
  } catch {
    await sw.registration.showNotification('TAEMRY FLUX · Open Terminal for Signal', {
      body: 'Tap to open the bot terminal and generate a live signal.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: 'taemry-flux-trade-signal',
      renotify: true,
      data: data || {},
      actions: [{ action: 'open_app', title: 'Open Bot' }],
    });
  }
}

sw.addEventListener(
  'notificationclick',
  (event: {
    action?: string;
    notification: { close: () => void; data?: Record<string, unknown> };
    waitUntil: (p: Promise<unknown>) => void;
  }) => {
    const action = event.action || '';
    const notifData = event.notification.data;
    event.notification.close();

    event.waitUntil(
      (async () => {
        const clientList = await sw.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });

        if (action === 'next_signal') {
          if (clientList.length > 0) {
            clientList[0].postMessage({ type: 'TAEMRY_REQUEST_NEXT_SIGNAL' });
            return;
          }
          await fetchSignalForNotification(notifData);
          return;
        }

        for (const client of clientList) {
          if (client.focus) {
            await client.focus();
            client.postMessage({ type: 'TAEMRY_OPEN_TERMINAL' });
            return;
          }
        }
        await sw.clients.openWindow('/?autostart=1');
      })()
    );
  }
);
