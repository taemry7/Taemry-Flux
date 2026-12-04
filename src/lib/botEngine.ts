export type MarketMode = 'otc' | 'live';
export type BrokerId = 'pocket_option' | 'quotex';
export type SignalDirection = 'CALL' | 'PUT';
export type SignalOutcome = 'PENDING' | 'WIN' | 'LOSS';

export interface MarketPair {
  id: string;
  symbol: string;
  market: MarketMode;
  payout: number;
  basePrice: number;
  decimals: number;
  bias: SignalDirection;
}

export interface TimeframeOption {
  label: string;
  seconds: number;
  markets: MarketMode[];
}

export interface StrategyCheck {
  name: string;
  status: 'Strong Match' | 'Confirmed' | 'Aligned';
}

export interface TradingSignal {
  id: string;
  pairId: string;
  symbol: string;
  market: MarketMode;
  broker: BrokerId;
  timeframe: string;
  durationSeconds: number;
  direction: SignalDirection;
  strength: number;
  payout: number;
  entryPrice: string;
  createdAt: string;
  outcome: SignalOutcome;
  stakeUsed?: number;
  stepMultiplier?: number;
  pnlDelta?: number;
  isFreeTrial?: boolean;
  strategies: StrategyCheck[];
}

export interface MartingaleState {
  baseStake: number;
  stepIndex: number;
  netPnl: number;
}

export const MULTIPLIERS = [1, 2, 4, 8] as const;
export const DEFAULT_PAYOUT_RATE = 0.85;
export const FREE_SIGNAL_LIMIT = 3;

export const POCKET_OPTION_PAIRS: MarketPair[] = [
  { id: 'po-eurusd-otc', symbol: 'EUR/USD', market: 'otc', payout: 92, basePrice: 1.0542, decimals: 4, bias: 'CALL' },
  { id: 'po-gbpusd-otc', symbol: 'GBP/USD', market: 'otc', payout: 92, basePrice: 1.2715, decimals: 4, bias: 'PUT' },
  { id: 'po-usdjpy-otc', symbol: 'USD/JPY', market: 'otc', payout: 92, basePrice: 150.18, decimals: 2, bias: 'CALL' },
  { id: 'po-audcad-otc', symbol: 'AUD/CAD', market: 'otc', payout: 92, basePrice: 0.9045, decimals: 4, bias: 'CALL' },
  { id: 'po-eurjpy-otc', symbol: 'EUR/JPY', market: 'otc', payout: 92, basePrice: 158.32, decimals: 2, bias: 'PUT' },
  { id: 'po-gbpjpy-otc', symbol: 'GBP/JPY', market: 'otc', payout: 92, basePrice: 190.95, decimals: 2, bias: 'CALL' },
  { id: 'po-cadjpy-otc', symbol: 'CAD/JPY', market: 'otc', payout: 92, basePrice: 106.84, decimals: 2, bias: 'CALL' },
  { id: 'po-usdchf-otc', symbol: 'USD/CHF', market: 'otc', payout: 92, basePrice: 0.8845, decimals: 4, bias: 'PUT' },
  { id: 'po-nzdusd-otc', symbol: 'NZD/USD', market: 'otc', payout: 92, basePrice: 0.5875, decimals: 4, bias: 'CALL' },
  { id: 'po-audusd-otc', symbol: 'AUD/USD', market: 'otc', payout: 92, basePrice: 0.6435, decimals: 4, bias: 'PUT' },
  { id: 'po-eurgbp-otc', symbol: 'EUR/GBP', market: 'otc', payout: 91, basePrice: 0.8291, decimals: 4, bias: 'CALL' },
  { id: 'po-usdcad-otc', symbol: 'USD/CAD', market: 'otc', payout: 91, basePrice: 1.4062, decimals: 4, bias: 'PUT' },
  { id: 'po-usdpkr-otc', symbol: 'USD/PKR', market: 'otc', payout: 90, basePrice: 278.45, decimals: 2, bias: 'PUT' },
  { id: 'po-eurusd-live', symbol: 'EUR/USD', market: 'live', payout: 88, basePrice: 1.0542, decimals: 4, bias: 'CALL' },
  { id: 'po-gbpusd-live', symbol: 'GBP/USD', market: 'live', payout: 86, basePrice: 1.2715, decimals: 4, bias: 'PUT' },
  { id: 'po-usdjpy-live', symbol: 'USD/JPY', market: 'live', payout: 87, basePrice: 150.18, decimals: 2, bias: 'CALL' },
  { id: 'po-eurjpy-live', symbol: 'EUR/JPY', market: 'live', payout: 85, basePrice: 158.32, decimals: 2, bias: 'CALL' },
  { id: 'po-gbpjpy-live', symbol: 'GBP/JPY', market: 'live', payout: 84, basePrice: 190.95, decimals: 2, bias: 'PUT' },
];

export const QUOTEX_PAIRS: MarketPair[] = [
  { id: 'qx-usdmxn-otc', symbol: 'USD/MXN', market: 'otc', payout: 92, basePrice: 20.32, decimals: 4, bias: 'PUT' },
  { id: 'qx-usdpkr-otc', symbol: 'USD/PKR', market: 'otc', payout: 92, basePrice: 278.45, decimals: 2, bias: 'PUT' },
  { id: 'qx-cadchf-otc', symbol: 'CAD/CHF', market: 'otc', payout: 91, basePrice: 0.6291, decimals: 4, bias: 'CALL' },
  { id: 'qx-nzdjpy-otc', symbol: 'NZD/JPY', market: 'otc', payout: 91, basePrice: 88.24, decimals: 2, bias: 'CALL' },
  { id: 'qx-usdbdt-otc', symbol: 'USD/BDT', market: 'otc', payout: 91, basePrice: 119.55, decimals: 2, bias: 'CALL' },
  { id: 'qx-eurgbp-live', symbol: 'EUR/GBP', market: 'live', payout: 90, basePrice: 0.8291, decimals: 4, bias: 'CALL' },
  { id: 'qx-eurjpy-live', symbol: 'EUR/JPY', market: 'live', payout: 90, basePrice: 158.32, decimals: 2, bias: 'CALL' },
  { id: 'qx-usdbrl-otc', symbol: 'USD/BRL', market: 'otc', payout: 89, basePrice: 6.04, decimals: 4, bias: 'PUT' },
  { id: 'qx-usdars-otc', symbol: 'USD/ARS', market: 'otc', payout: 89, basePrice: 1012.5, decimals: 2, bias: 'CALL' },
  { id: 'qx-usdegp-otc', symbol: 'USD/EGP', market: 'otc', payout: 89, basePrice: 49.68, decimals: 2, bias: 'CALL' },
  { id: 'qx-usdzar-otc', symbol: 'USD/ZAR', market: 'otc', payout: 89, basePrice: 18.12, decimals: 4, bias: 'PUT' },
  { id: 'qx-usdngn-otc', symbol: 'USD/NGN', market: 'otc', payout: 86, basePrice: 1658.4, decimals: 2, bias: 'CALL' },
  { id: 'qx-gbpjpy-live', symbol: 'GBP/JPY', market: 'live', payout: 85, basePrice: 190.95, decimals: 2, bias: 'PUT' },
  { id: 'qx-eurusd-live', symbol: 'EUR/USD', market: 'live', payout: 82, basePrice: 1.0542, decimals: 4, bias: 'PUT' },
  { id: 'qx-usdidr-otc', symbol: 'USD/IDR', market: 'otc', payout: 82, basePrice: 15890.0, decimals: 1, bias: 'CALL' },
  { id: 'qx-nzdcad-otc', symbol: 'NZD/CAD', market: 'otc', payout: 81, basePrice: 0.8261, decimals: 4, bias: 'CALL' },
  { id: 'qx-audnzd-otc', symbol: 'AUD/NZD', market: 'otc', payout: 80, basePrice: 1.0954, decimals: 4, bias: 'CALL' },
  { id: 'qx-gbpusd-live', symbol: 'GBP/USD', market: 'live', payout: 80, basePrice: 1.2715, decimals: 4, bias: 'PUT' },
  { id: 'qx-usdphp-otc', symbol: 'USD/PHP', market: 'otc', payout: 79, basePrice: 58.62, decimals: 2, bias: 'CALL' },
  { id: 'qx-nzdchf-otc', symbol: 'NZD/CHF', market: 'otc', payout: 77, basePrice: 0.5196, decimals: 4, bias: 'PUT' },
];

export const MARKET_PAIRS: MarketPair[] = [...POCKET_OPTION_PAIRS, ...QUOTEX_PAIRS];

export const POCKET_OPTION_TIMEFRAMES: TimeframeOption[] = [
  { label: '3 sec', seconds: 3, markets: ['otc'] },
  { label: '15 sec', seconds: 15, markets: ['otc'] },
  { label: '30 sec', seconds: 30, markets: ['otc'] },
  { label: '1 min', seconds: 60, markets: ['otc', 'live'] },
  { label: '3 min', seconds: 180, markets: ['otc', 'live'] },
  { label: '5 min', seconds: 300, markets: ['otc', 'live'] },
  { label: '30 min', seconds: 1800, markets: ['otc', 'live'] },
  { label: '1 hour', seconds: 3600, markets: ['otc', 'live'] },
];

export const QUOTEX_TIMEFRAMES: TimeframeOption[] = [
  { label: '5 sec', seconds: 5, markets: ['otc'] },
  { label: '10 sec', seconds: 10, markets: ['otc'] },
  { label: '15 sec', seconds: 15, markets: ['otc'] },
  { label: '30 sec', seconds: 30, markets: ['otc'] },
  { label: '1 min', seconds: 60, markets: ['otc', 'live'] },
  { label: '2 min', seconds: 120, markets: ['otc', 'live'] },
  { label: '5 min', seconds: 300, markets: ['otc', 'live'] },
  { label: '10 min', seconds: 600, markets: ['otc', 'live'] },
  { label: '15 min', seconds: 900, markets: ['otc', 'live'] },
  { label: '30 min', seconds: 1800, markets: ['otc', 'live'] },
  { label: '1 hour', seconds: 3600, markets: ['otc', 'live'] },
];

export const TIMEFRAMES: TimeframeOption[] = QUOTEX_TIMEFRAMES;

export const STRATEGY_NAMES = [
  'RSI Divergence',
  'EMA Crossover',
  'Support & Resistance',
  'Trend Breakout',
  'Volume Analysis',
] as const;

export function getPairsForBroker(broker: BrokerId): MarketPair[] {
  return broker === 'quotex' ? QUOTEX_PAIRS : POCKET_OPTION_PAIRS;
}

export function getAllPairs(): MarketPair[] {
  return MARKET_PAIRS;
}

export function getTimeframesForBroker(broker: BrokerId): TimeframeOption[] {
  return broker === 'quotex' ? QUOTEX_TIMEFRAMES : POCKET_OPTION_TIMEFRAMES;
}

export function getEffectiveBroker(
  selectedBroker: BrokerId,
  verifiedBroker: BrokerId | null,
  verifiedUid: string | null
): BrokerId {
  if (verifiedUid && verifiedBroker) {
    return verifiedBroker;
  }
  return selectedBroker;
}

export function getAvailableBrokers(
  verifiedBroker: BrokerId | null,
  verifiedUid: string | null
): BrokerId[] {
  if (verifiedUid && verifiedBroker) {
    return [verifiedBroker];
  }
  return ['pocket_option', 'quotex'];
}

export function filterSignalsByVerifiedBroker(
  signals: TradingSignal[],
  verifiedBroker: BrokerId | null,
  verifiedUid: string | null
): TradingSignal[] {
  if (verifiedUid && verifiedBroker) {
    return signals.filter((sig) => sig.broker === verifiedBroker);
  }
  return signals;
}

export function getAllTimeframes(): TimeframeOption[] {
  return TIMEFRAMES;
}

export function getPairsForMarket(market: MarketMode): MarketPair[] {
  return MARKET_PAIRS.filter((p) => p.market === market);
}

export function getTimeframesForMarket(market: MarketMode): TimeframeOption[] {
  return TIMEFRAMES.filter((t) => t.markets.includes(market));
}

export function formatClock24h(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function canGenerateSignal(params: {
  verifiedUid: string | null;
  freeSignalsUsed: number;
  activeOutcome?: SignalOutcome | null;
}): {
  allowed: boolean;
  isFreeTrial: boolean;
  freeRemaining: number;
  requiresVipUnlock: boolean;
} {
  const { verifiedUid, freeSignalsUsed, activeOutcome } = params;
  if (verifiedUid) {
    return {
      allowed: true,
      isFreeTrial: false,
      freeRemaining: Number.POSITIVE_INFINITY,
      requiresVipUnlock: false,
    };
  }

  const safeUsed = Math.max(0, Math.floor(freeSignalsUsed || 0));
  const freeRemaining = Math.max(0, FREE_SIGNAL_LIMIT - safeUsed);
  const isPending = activeOutcome === 'PENDING';

  if (freeRemaining > 0) {
    return {
      allowed: !isPending,
      isFreeTrial: true,
      freeRemaining,
      requiresVipUnlock: false,
    };
  }

  return {
    allowed: false,
    isFreeTrial: false,
    freeRemaining: 0,
    requiresVipUnlock: !isPending,
  };
}

export function resolveSignalOutcome(params: {
  strength: number;
  isFreeTrial?: boolean;
  randomValue?: number;
}): 'WIN' | 'LOSS' {
  const { strength, isFreeTrial, randomValue = Math.random() } = params;
  if (isFreeTrial) {
    return 'WIN';
  }
  const winChance = strength / 100;
  return randomValue <= winChance ? 'WIN' : 'LOSS';
}

export function calculateStake(baseStake: number, stepIndex: number): number {
  const safeBase = Number.isFinite(baseStake) && baseStake >= 1 ? baseStake : 10;
  const safeIndex =
    Number.isInteger(stepIndex) && stepIndex >= 0 && stepIndex < MULTIPLIERS.length ? stepIndex : 0;
  return +(safeBase * MULTIPLIERS[safeIndex]).toFixed(2);
}

export function applyMartingaleOutcome(
  state: MartingaleState,
  outcome: 'WIN' | 'LOSS',
  payoutRate: number = DEFAULT_PAYOUT_RATE
): {
  stepIndex: number;
  netPnl: number;
  stake: number;
  delta: number;
  multiplierUsed: number;
  log: string;
} {
  const stepIndex = Number.isInteger(state.stepIndex) ? state.stepIndex : 0;
  const stake = calculateStake(state.baseStake, stepIndex);
  const multiplierUsed = MULTIPLIERS[stepIndex] ?? 1;

  if (outcome === 'WIN') {
    const profit = +(stake * payoutRate).toFixed(2);
    return {
      stepIndex: 0,
      netPnl: +(state.netPnl + profit).toFixed(2),
      stake,
      delta: profit,
      multiplierUsed,
      log: `WIN (+$${profit.toFixed(2)}) at ${multiplierUsed}x -> Reset to 1x.`,
    };
  }

  const nextPnl = +(state.netPnl - stake).toFixed(2);
  if (stepIndex + 1 < MULTIPLIERS.length) {
    const nextIndex = stepIndex + 1;
    return {
      stepIndex: nextIndex,
      netPnl: nextPnl,
      stake,
      delta: -stake,
      multiplierUsed,
      log: `LOSS (-$${stake.toFixed(2)}) at ${multiplierUsed}x -> Next is ${MULTIPLIERS[nextIndex]}x.`,
    };
  }

  return {
    stepIndex: 0,
    netPnl: nextPnl,
    stake,
    delta: -stake,
    multiplierUsed,
    log: `8x LOSS (-$${stake.toFixed(2)}) -> Cycle reset to 1x.`,
  };
}

export function generateTradingSignal(params: {
  pair: MarketPair;
  broker: BrokerId;
  timeframe: TimeframeOption;
  seed?: number;
  now?: Date;
}): TradingSignal {
  const { pair, broker, timeframe, seed = Math.random(), now = new Date() } = params;
  const normalizedSeed = Math.abs(seed % 1);
  const direction: SignalDirection = normalizedSeed >= 0.45 ? 'CALL' : 'PUT';
  const strength = Math.round(78 + normalizedSeed * 18); // 78% - 96%
  const priceOffset = (normalizedSeed - 0.5) * (pair.basePrice * 0.0025);
  const entryPrice = (pair.basePrice + priceOffset).toFixed(pair.decimals);

  const strategies: StrategyCheck[] = STRATEGY_NAMES.map((name, idx) => {
    const score = (normalizedSeed * 10 + idx * 1.7) % 3;
    const status: StrategyCheck['status'] =
      score > 1.8 ? 'Strong Match' : score > 0.8 ? 'Confirmed' : 'Aligned';
    return { name, status };
  });

  return {
    id: `sig_${now.getTime()}_${Math.floor(normalizedSeed * 10000)}`,
    pairId: pair.id,
    symbol: pair.symbol,
    market: pair.market,
    broker,
    timeframe: timeframe.label,
    durationSeconds: timeframe.seconds,
    direction,
    strength,
    payout: pair.payout,
    entryPrice,
    createdAt: now.toISOString(),
    outcome: 'PENDING',
    strategies,
  };
}

export interface SignalAnalytics {
  totalSignals: number;
  settledTrades: number;
  wins: number;
  losses: number;
  pending: number;
  winRate: number;
  bestPair: string;
  equityPoints: number[];
  stepDistribution: Record<number, number>;
}

export function computeAnalytics(signals: TradingSignal[]): SignalAnalytics {
  const settled = signals.filter((s) => s.outcome === 'WIN' || s.outcome === 'LOSS');
  const wins = settled.filter((s) => s.outcome === 'WIN').length;
  const losses = settled.filter((s) => s.outcome === 'LOSS').length;
  const pending = signals.filter((s) => s.outcome === 'PENDING').length;
  const winRate = settled.length > 0 ? +((wins / settled.length) * 100).toFixed(1) : 0;

  const pairCounts = new Map<string, number>();
  for (const s of settled) {
    if (s.outcome === 'WIN') {
      const label = `${s.symbol} (${s.market.toUpperCase()})`;
      pairCounts.set(label, (pairCounts.get(label) || 0) + 1);
    }
  }
  let bestPair = '—';
  let topWins = 0;
  for (const [label, count] of pairCounts.entries()) {
    if (count > topWins) {
      topWins = count;
      bestPair = label;
    }
  }

  const orderedSettled = [...settled].reverse();
  const equityPoints: number[] = [0];
  let running = 0;
  const stepDistribution: Record<number, number> = { 1: 0, 2: 0, 4: 0, 8: 0 };

  for (const item of orderedSettled) {
    running = +(running + (item.pnlDelta || 0)).toFixed(2);
    equityPoints.push(running);
    const mult = item.stepMultiplier || 1;
    if (stepDistribution[mult] !== undefined) {
      stepDistribution[mult] += 1;
    }
  }

  return {
    totalSignals: signals.length,
    settledTrades: settled.length,
    wins,
    losses,
    pending,
    winRate,
    bestPair,
    equityPoints,
    stepDistribution,
  };
}
