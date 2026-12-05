import { formatClock24h, type BrokerId, type TradingSignal } from './botEngine';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

const NOTIF_TAG = 'taemry-flux-trade-signal';

interface ExtendedNotificationOptions extends NotificationOptions {
  renotify?: boolean;
  actions?: Array<{ action: string; title: string }>;
}

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestSignalNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    if (Notification.permission === 'granted') return 'granted';
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission || 'denied';
  }
}

async function dispatchSystemNotification(
  title: string,
  options: ExtendedNotificationOptions
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fallback to Notification constructor on desktop if SW is unavailable
  }

  try {
    const { actions: _actions, renotify: _renotify, ...basicOpts } = options;
    const notif = new Notification(title, basicOpts);
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
    };
    return true;
  } catch {
    return false;
  }
}

export async function showTradeSignalNotification(params: {
  signal: TradingSignal;
  stake: number;
  timeZone?: string;
}): Promise<boolean> {
  const { signal, stake, timeZone } = params;
  const actionLabel = signal.direction === 'CALL' ? 'BUY' : 'SELL';
  const entryClock = formatClock24h(new Date(signal.entryTime || signal.createdAt), timeZone);
  const timingText =
    signal.durationSeconds < 60
      ? `Entry Time ${entryClock} (${signal.timeframe})`
      : `Place at ${entryClock} · ${signal.timeframe}`;

  const title = `${actionLabel} · ${signal.symbol} (${signal.market.toUpperCase()}) · ${signal.strength}%`;
  const body = `${timingText} · Stake $${stake} (+${signal.payout}%)\nEntry Price ${signal.entryPrice} · Tap "New Signal" for next trade.`;

  return dispatchSystemNotification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: NOTIF_TAG,
    renotify: true,
    requireInteraction: true,
    data: {
      broker: signal.broker,
      pairId: signal.pairId,
      symbol: signal.symbol,
      market: signal.market,
      seconds: signal.durationSeconds,
      timeframe: signal.timeframe,
      basePrice: Number(signal.entryPrice) || 1.085,
      decimals: 4,
      stake,
    },
    actions: [
      { action: 'next_signal', title: 'New Signal' },
      { action: 'open_app', title: 'Open Bot' },
    ],
  });
}

export async function showNotificationReadyBanner(params: {
  broker: BrokerId;
  symbol: string;
  market: 'otc' | 'live';
  timeframe: string;
  seconds: number;
  basePrice: number;
  decimals: number;
  stake: number;
}): Promise<boolean> {
  const brokerLabel = params.broker === 'quotex' ? 'Quotex' : 'Pocket Option';
  return dispatchSystemNotification('TAEMRY FLUX · Signal Alerts Active', {
    body: `${brokerLabel} · ${params.symbol} (${params.market.toUpperCase()}) · ${params.timeframe}\nTap "New Signal" below anytime to get a trade signal from notifications.`,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: NOTIF_TAG,
    renotify: true,
    requireInteraction: true,
    data: {
      broker: params.broker,
      symbol: params.symbol,
      market: params.market,
      seconds: params.seconds,
      timeframe: params.timeframe,
      basePrice: params.basePrice,
      decimals: params.decimals,
      stake: params.stake,
    },
    actions: [
      { action: 'next_signal', title: 'New Signal' },
      { action: 'open_app', title: 'Open Bot' },
    ],
  });
}
