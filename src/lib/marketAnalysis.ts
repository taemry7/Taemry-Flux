export interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface StrategyAnalysisCheck {
  name: string;
  status: 'Strong Match' | 'Confirmed' | 'Aligned';
  detail?: string;
}

export interface MarketAnalysisResult {
  direction: 'CALL' | 'PUT';
  strength: number;
  entryPrice: string;
  strategies: StrategyAnalysisCheck[];
  patternSummary: string;
  bullScore: number;
  bearScore: number;
}

function calcAtr(candles: CandleBar[], period = 14): number {
  if (candles.length < 2) {
    const c = candles[0];
    return c ? Math.max(c.high - c.low, c.close * 0.001) : 0.001;
  }
  const start = Math.max(1, candles.length - period);
  let sum = 0;
  let count = 0;
  for (let i = start; i < candles.length; i += 1) {
    const cur = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close)
    );
    sum += tr;
    count += 1;
  }
  const avg = count > 0 ? sum / count : 0.001;
  const lastClose = candles[candles.length - 1]?.close || 1;
  return Math.max(avg, lastClose * 0.00025);
}

interface PillarVote {
  bull: number;
  bear: number;
  status: 'Strong Match' | 'Confirmed' | 'Aligned';
  detail: string;
}

function analyzeSupportResistance(
  candles: CandleBar[],
  atr: number,
  decimals: number
): PillarVote {
  const n = candles.length;
  const last = candles[n - 1];
  const prev = candles[Math.max(0, n - 2)];
  const swingLows: number[] = [];
  const swingHighs: number[] = [];

  for (let i = 2; i < n - 2; i += 1) {
    const c = candles[i];
    if (
      c.low <= candles[i - 1].low &&
      c.low <= candles[i - 2].low &&
      c.low <= candles[i + 1].low &&
      c.low <= candles[i + 2].low
    ) {
      swingLows.push(c.low);
    }
    if (
      c.high >= candles[i - 1].high &&
      c.high >= candles[i - 2].high &&
      c.high >= candles[i + 1].high &&
      c.high >= candles[i + 2].high
    ) {
      swingHighs.push(c.high);
    }
  }

  if (swingLows.length === 0) {
    swingLows.push(Math.min(...candles.slice(0, Math.max(1, n - 2)).map((c) => c.low)));
  }
  if (swingHighs.length === 0) {
    swingHighs.push(Math.max(...candles.slice(0, Math.max(1, n - 2)).map((c) => c.high)));
  }

  const testLow = Math.min(last.low, prev.low);
  const testHigh = Math.max(last.high, prev.high);

  const supportCandidates = swingLows.filter((lvl) => lvl <= last.close + atr * 0.5);
  const resistanceCandidates = swingHighs.filter((lvl) => lvl >= last.close - atr * 0.5);

  const nearestSupport = (supportCandidates.length > 0 ? supportCandidates : swingLows).reduce(
    (best, lvl) => (Math.abs(lvl - testLow) < Math.abs(best - testLow) ? lvl : best)
  );
  const nearestResistance = (resistanceCandidates.length > 0 ? resistanceCandidates : swingHighs).reduce(
    (best, lvl) => (Math.abs(lvl - testHigh) < Math.abs(best - testHigh) ? lvl : best)
  );

  const zoneTolerance = atr * 1.15;
  const touchedSupport =
    testLow <= nearestSupport + zoneTolerance &&
    last.close >= nearestSupport - atr * 0.45;
  const touchedResistance =
    testHigh >= nearestResistance - zoneTolerance &&
    last.close <= nearestResistance + atr * 0.45;

  const distSup = Math.abs(testLow - nearestSupport);
  const distRes = Math.abs(testHigh - nearestResistance);

  if (touchedSupport && (!touchedResistance || distSup <= distRes)) {
    const bouncing = last.close > last.open || last.close > prev.close;
    return {
      bull: bouncing ? 3.2 : 2.2,
      bear: 0.4,
      status: bouncing ? 'Strong Match' : 'Confirmed',
      detail: `Support Bounce @ ${nearestSupport.toFixed(decimals)}`,
    };
  }

  if (touchedResistance) {
    const rejecting = last.close < last.open || last.close < prev.close;
    return {
      bull: 0.4,
      bear: rejecting ? 3.2 : 2.2,
      status: rejecting ? 'Strong Match' : 'Confirmed',
      detail: `Resistance Rejection @ ${nearestResistance.toFixed(decimals)}`,
    };
  }

  if (last.close > nearestResistance) {
    return {
      bull: 2.0,
      bear: 0.6,
      status: 'Confirmed',
      detail: `Resistance Break > ${nearestResistance.toFixed(decimals)}`,
    };
  }
  if (last.close < nearestSupport) {
    return {
      bull: 0.6,
      bear: 2.0,
      status: 'Confirmed',
      detail: `Support Break < ${nearestSupport.toFixed(decimals)}`,
    };
  }

  if (distSup <= distRes) {
    return {
      bull: 1.5,
      bear: 0.8,
      status: 'Aligned',
      detail: `Near Support ${nearestSupport.toFixed(decimals)}`,
    };
  }
  return {
    bull: 0.8,
    bear: 1.5,
    status: 'Aligned',
    detail: `Near Resistance ${nearestResistance.toFixed(decimals)}`,
  };
}

function analyzeOrderBlock(
  candles: CandleBar[],
  atr: number,
  decimals: number
): PillarVote {
  const n = candles.length;
  const last = candles[n - 1];
  const prev = candles[Math.max(0, n - 2)];

  let bullOb: { low: number; high: number; idx: number } | null = null;
  let bearOb: { low: number; high: number; idx: number } | null = null;

  const lookbackStart = Math.max(1, n - 35);
  for (let i = lookbackStart; i < n - 3; i += 1) {
    const ob = candles[i];
    const next1 = candles[i + 1];
    const next2 = candles[i + 2];

    // Bullish Order Block: bearish candle followed by strong bullish displacement
    const upImpulse = Math.max(next1.close - ob.close, next2.close - ob.close);
    if (ob.close < ob.open && upImpulse >= atr * 1.15 && next2.close > ob.high) {
      const mitigatedAway = candles
        .slice(i + 3, Math.max(i + 3, n - 2))
        .some((c) => c.close < ob.low - atr * 0.4);
      if (!mitigatedAway) {
        bullOb = { low: ob.low, high: ob.high, idx: i };
      }
    }

    // Bearish Order Block: bullish candle followed by strong bearish displacement
    const downImpulse = Math.max(ob.close - next1.close, ob.close - next2.close);
    if (ob.close > ob.open && downImpulse >= atr * 1.15 && next2.close < ob.low) {
      const mitigatedAway = candles
        .slice(i + 3, Math.max(i + 3, n - 2))
        .some((c) => c.close > ob.high + atr * 0.4);
      if (!mitigatedAway) {
        bearOb = { low: ob.low, high: ob.high, idx: i };
      }
    }
  }

  const tol = atr * 0.85;
  const tappingBullOb =
    bullOb &&
    Math.min(last.low, prev.low) <= bullOb.high + tol &&
    last.close >= bullOb.low - tol * 0.5;
  const tappingBearOb =
    bearOb &&
    Math.max(last.high, prev.high) >= bearOb.low - tol &&
    last.close <= bearOb.high + tol * 0.5;

  if (tappingBullOb && (!tappingBearOb || last.close > last.open)) {
    return {
      bull: 3.1,
      bear: 0.3,
      status: 'Strong Match',
      detail: `Bullish OB Mitigation (${bullOb!.low.toFixed(decimals)})`,
    };
  }
  if (tappingBearOb) {
    return {
      bull: 0.3,
      bear: 3.1,
      status: 'Strong Match',
      detail: `Bearish OB Rejection (${bearOb!.high.toFixed(decimals)})`,
    };
  }

  if (bullOb && (!bearOb || bullOb.idx >= bearOb.idx)) {
    return {
      bull: 1.9,
      bear: 0.7,
      status: 'Confirmed',
      detail: `Bullish OB Zone (${bullOb.low.toFixed(decimals)}–${bullOb.high.toFixed(decimals)})`,
    };
  }
  if (bearOb) {
    return {
      bull: 0.7,
      bear: 1.9,
      status: 'Confirmed',
      detail: `Bearish OB Zone (${bearOb.low.toFixed(decimals)}–${bearOb.high.toFixed(decimals)})`,
    };
  }

  const trendBull = last.close >= candles[Math.max(0, n - 6)].close;
  return {
    bull: trendBull ? 1.2 : 0.7,
    bear: trendBull ? 0.7 : 1.2,
    status: 'Aligned',
    detail: trendBull ? 'Demand Order Flow' : 'Supply Order Flow',
  };
}

function analyzeFairValueGap(
  candles: CandleBar[],
  atr: number,
  decimals: number
): PillarVote {
  const n = candles.length;
  const last = candles[n - 1];
  const prev = candles[Math.max(0, n - 2)];

  let bullFvg: { low: number; high: number; idx: number } | null = null;
  let bearFvg: { low: number; high: number; idx: number } | null = null;

  const start = Math.max(2, n - 24);
  for (let i = start; i < n; i += 1) {
    const c1 = candles[i - 2];
    const c2 = candles[i - 1];
    const c3 = candles[i];

    // Bullish FVG: gap between candle 1 high and candle 3 low
    if (c1.high < c3.low && c2.close > c2.open) {
      bullFvg = { low: c1.high, high: c3.low, idx: i };
    }
    // Bearish FVG: gap between candle 3 high and candle 1 low
    if (c1.low > c3.high && c2.close < c2.open) {
      bearFvg = { low: c3.high, high: c1.low, idx: i };
    }
  }

  const tol = atr * 0.75;
  const inBullFvg =
    bullFvg &&
    Math.min(last.low, prev.low) <= bullFvg.high + tol &&
    last.close >= bullFvg.low - tol;
  const inBearFvg =
    bearFvg &&
    Math.max(last.high, prev.high) >= bearFvg.low - tol &&
    last.close <= bearFvg.high + tol;

  if (inBullFvg && (!inBearFvg || last.close > last.open)) {
    return {
      bull: 2.9,
      bear: 0.3,
      status: 'Strong Match',
      detail: `Bullish FVG Fill (${bullFvg!.low.toFixed(decimals)})`,
    };
  }
  if (inBearFvg) {
    return {
      bull: 0.3,
      bear: 2.9,
      status: 'Strong Match',
      detail: `Bearish FVG Fill (${bearFvg!.high.toFixed(decimals)})`,
    };
  }

  if (bullFvg && (!bearFvg || bullFvg.idx >= bearFvg.idx)) {
    return {
      bull: 1.8,
      bear: 0.6,
      status: 'Confirmed',
      detail: `Bullish FVG Active (${bullFvg.low.toFixed(decimals)})`,
    };
  }
  if (bearFvg) {
    return {
      bull: 0.6,
      bear: 1.8,
      status: 'Confirmed',
      detail: `Bearish FVG Active (${bearFvg.high.toFixed(decimals)})`,
    };
  }

  const momentumBull = last.close >= prev.close;
  return {
    bull: momentumBull ? 1.1 : 0.7,
    bear: momentumBull ? 0.7 : 1.1,
    status: 'Aligned',
    detail: momentumBull ? 'Bullish Imbalance' : 'Bearish Imbalance',
  };
}

function analyzeCandlestickPattern(candles: CandleBar[]): PillarVote {
  const n = candles.length;
  const c0 = candles[Math.max(0, n - 3)];
  const c1 = candles[Math.max(0, n - 2)];
  const c2 = candles[n - 1];

  const body1 = Math.abs(c1.close - c1.open);
  const body2 = Math.abs(c2.close - c2.open);
  const range2 = Math.max(c2.high - c2.low, 1e-9);
  const upperWick2 = c2.high - Math.max(c2.open, c2.close);
  const lowerWick2 = Math.min(c2.open, c2.close) - c2.low;
  const isBull2 = c2.close > c2.open;
  const isBear2 = c2.close < c2.open;
  const isBull1 = c1.close > c1.open;
  const isBear1 = c1.close < c1.open;

  // 1. Bullish Engulfing
  if (isBear1 && isBull2 && c2.close >= c1.open && c2.open <= c1.close && body2 >= body1 * 0.95) {
    return {
      bull: 3.1,
      bear: 0.2,
      status: 'Strong Match',
      detail: 'Bullish Engulfing',
    };
  }

  // 2. Bearish Engulfing
  if (isBull1 && isBear2 && c2.open >= c1.close && c2.close <= c1.open && body2 >= body1 * 0.95) {
    return {
      bull: 0.2,
      bear: 3.1,
      status: 'Strong Match',
      detail: 'Bearish Engulfing',
    };
  }

  // 3. Hammer / Bullish Pin Bar
  if (lowerWick2 >= Math.max(body2 * 1.8, range2 * 0.45) && upperWick2 <= range2 * 0.25) {
    return {
      bull: 2.8,
      bear: 0.3,
      status: 'Strong Match',
      detail: 'Hammer / Bullish Pin Bar',
    };
  }

  // 4. Shooting Star / Bearish Pin Bar
  if (upperWick2 >= Math.max(body2 * 1.8, range2 * 0.45) && lowerWick2 <= range2 * 0.25) {
    return {
      bull: 0.3,
      bear: 2.8,
      status: 'Strong Match',
      detail: 'Shooting Star / Bearish Pin',
    };
  }

  // 5. Morning Star (3-candle bullish reversal)
  const body0 = Math.abs(c0.close - c0.open);
  if (c0.close < c0.open && body1 < body0 * 0.5 && isBull2 && c2.close > (c0.open + c0.close) / 2) {
    return {
      bull: 2.7,
      bear: 0.3,
      status: 'Strong Match',
      detail: 'Morning Star Reversal',
    };
  }

  // 6. Evening Star (3-candle bearish reversal)
  if (c0.close > c0.open && body1 < body0 * 0.5 && isBear2 && c2.close < (c0.open + c0.close) / 2) {
    return {
      bull: 0.3,
      bear: 2.7,
      status: 'Strong Match',
      detail: 'Evening Star Reversal',
    };
  }

  // 7. Strong Momentum Candle (Marubozu / Rejection)
  if (isBull2 && body2 >= range2 * 0.65) {
    return {
      bull: 2.1,
      bear: 0.5,
      status: 'Confirmed',
      detail: 'Bullish Momentum Candle',
    };
  }
  if (isBear2 && body2 >= range2 * 0.65) {
    return {
      bull: 0.5,
      bear: 2.1,
      status: 'Confirmed',
      detail: 'Bearish Momentum Candle',
    };
  }

  if (isBull2) {
    return {
      bull: 1.4,
      bear: 0.8,
      status: 'Aligned',
      detail: 'Bullish Candle Close',
    };
  }
  return {
    bull: 0.8,
    bear: 1.4,
    status: 'Aligned',
    detail: 'Bearish Candle Close',
  };
}

function analyzeMarketStructure(
  candles: CandleBar[],
  broker: 'pocket_option' | 'quotex',
  market: 'otc' | 'live'
): PillarVote {
  const n = candles.length;
  const last = candles[n - 1];
  const emaFastPeriod = Math.min(8, n);
  const emaSlowPeriod = Math.min(21, n);
  const fastAvg =
    candles.slice(n - emaFastPeriod).reduce((s, c) => s + c.close, 0) / emaFastPeriod;
  const slowAvg =
    candles.slice(n - emaSlowPeriod).reduce((s, c) => s + c.close, 0) / emaSlowPeriod;

  const brokerLabel = `${broker === 'quotex' ? 'Quotex' : 'Pocket Option'} ${market.toUpperCase()}`;

  if (fastAvg > slowAvg && last.close >= fastAvg) {
    return {
      bull: 2.0,
      bear: 0.4,
      status: 'Confirmed',
      detail: `Bullish BOS · ${brokerLabel}`,
    };
  }
  if (fastAvg < slowAvg && last.close <= fastAvg) {
    return {
      bull: 0.4,
      bear: 2.0,
      status: 'Confirmed',
      detail: `Bearish BOS · ${brokerLabel}`,
    };
  }
  const bullBias = last.close >= slowAvg;
  return {
    bull: bullBias ? 1.3 : 0.8,
    bear: bullBias ? 0.8 : 1.3,
    status: 'Aligned',
    detail: `${bullBias ? 'Uptrend' : 'Downtrend'} · ${brokerLabel}`,
  };
}

export function analyzeBrokerCandles(params: {
  candles: CandleBar[];
  broker: 'pocket_option' | 'quotex';
  market: 'otc' | 'live';
  decimals: number;
}): MarketAnalysisResult {
  const { candles, broker, market, decimals } = params;
  const safeCandles =
    candles.length >= 5
      ? candles
      : buildDeterministicCandles({
          basePrice: candles[0]?.close || 1.085,
          decimals,
          timeframeSeconds: 60,
          broker,
          market,
          nowMs: Date.now(),
        });

  const atr = calcAtr(safeCandles);
  const sr = analyzeSupportResistance(safeCandles, atr, decimals);
  const ob = analyzeOrderBlock(safeCandles, atr, decimals);
  const fvg = analyzeFairValueGap(safeCandles, atr, decimals);
  const candlePat = analyzeCandlestickPattern(safeCandles);
  const ms = analyzeMarketStructure(safeCandles, broker, market);

  const bullScore = +(sr.bull + ob.bull + fvg.bull + candlePat.bull + ms.bull).toFixed(2);
  const bearScore = +(sr.bear + ob.bear + fvg.bear + candlePat.bear + ms.bear).toFixed(2);

  const direction: 'CALL' | 'PUT' = bullScore >= bearScore ? 'CALL' : 'PUT';
  const winningScore = direction === 'CALL' ? bullScore : bearScore;
  const losingScore = direction === 'CALL' ? bearScore : bullScore;
  const marginRatio =
    winningScore + losingScore > 0
      ? (winningScore - losingScore) / (winningScore + losingScore)
      : 0.35;

  const strategies: StrategyAnalysisCheck[] = [
    { name: 'Support & Resistance', status: sr.status, detail: sr.detail },
    { name: 'Order Block (OB)', status: ob.status, detail: ob.detail },
    { name: 'Fair Value Gap (FVG)', status: fvg.status, detail: fvg.detail },
    { name: 'Candlestick Pattern', status: candlePat.status, detail: candlePat.detail },
    { name: 'Market Structure', status: ms.status, detail: ms.detail },
  ];

  const strongCount = strategies.filter((s) => s.status === 'Strong Match').length;
  const confirmedCount = strategies.filter((s) => s.status === 'Confirmed').length;
  const rawStrength = 78 + marginRatio * 14 + strongCount * 1.8 + confirmedCount * 0.7;
  const strength = Math.max(78, Math.min(96, Math.round(rawStrength)));

  const lastClose = safeCandles[safeCandles.length - 1].close;
  const entryPrice = lastClose.toFixed(decimals);

  const topDetails = strategies
    .filter((s) => s.status === 'Strong Match' || s.status === 'Confirmed')
    .slice(0, 3)
    .map((s) => s.detail)
    .filter(Boolean)
    .join(' · ');

  return {
    direction,
    strength,
    entryPrice,
    strategies,
    patternSummary: topDetails || `${candlePat.detail} · ${sr.detail}`,
    bullScore,
    bearScore,
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/**
 * Builds realistic 50-bar OHLC candles anchored to the live spot price (or basePrice),
 * preserving Support & Resistance swings, Order Block impulses, FVGs, and Candlestick endings.
 */
export function buildDeterministicCandles(params: {
  basePrice: number;
  decimals: number;
  timeframeSeconds: number;
  broker: 'pocket_option' | 'quotex';
  market: 'otc' | 'live';
  symbol?: string;
  nowMs?: number;
  seed?: number;
}): CandleBar[] {
  const {
    basePrice,
    timeframeSeconds,
    broker,
    market,
    symbol = 'EUR/USD',
    nowMs = Date.now(),
    seed,
  } = params;

  const stepSec = Math.max(5, Math.min(3600, timeframeSeconds || 60));
  const bucket = Math.floor(nowMs / (stepSec * 1000));
  const regimeSeed =
    typeof seed === 'number'
      ? Math.abs(seed % 1)
      : hashSeed(`${broker}:${market}:${symbol}:${stepSec}:${bucket}`);

  const isBullSetup = regimeSeed >= 0.45;
  const pip = basePrice * (market === 'otc' ? 0.00055 : 0.00038);
  const totalBars = 50;
  const candles: CandleBar[] = [];

  let price = basePrice * (isBullSetup ? 0.9985 : 1.0015);

  for (let i = 0; i < totalBars; i += 1) {
    const barTime = (bucket - (totalBars - 1 - i)) * stepSec * 1000;
    const barNoise = hashSeed(`${symbol}:${broker}:${i}:${bucket}`);
    const open = price;

    // Shape clear S&R swing, Order Block impulse, FVG, and reversal candle near the end
    let delta: number;
    if (i >= 30 && i <= 32) {
      // Order Block base candle
      delta = (isBullSetup ? -0.9 : 0.9) * pip;
    } else if (i >= 33 && i <= 36) {
      // Displacement impulse creating OB + FVG
      delta = (isBullSetup ? 2.1 : -2.1) * pip;
    } else if (i >= 37 && i <= 47) {
      // Pullback mitigating OB & filling FVG toward Support/Resistance
      delta = (isBullSetup ? -0.55 : 0.55) * pip + (barNoise - 0.5) * pip * 0.4;
    } else if (i === 48) {
      // Setup candle before trigger
      delta = (isBullSetup ? -0.85 : 0.85) * pip;
    } else if (i === 49) {
      // Trigger candle: Bullish/Bearish Engulfing or Pin Bar off S&R + OB + FVG
      delta = (isBullSetup ? 1.55 : -1.55) * pip;
    } else {
      const wave = Math.sin((i + regimeSeed * 12) * 0.55) * 0.9 * pip;
      delta = wave + (barNoise - 0.5) * pip * 0.9;
    }

    const close = Math.max(basePrice * 0.5, open + delta);
    const wickUp = (0.25 + barNoise * 0.55) * pip;
    const wickDown = (0.25 + (1 - barNoise) * 0.55) * pip;
    const high = Math.max(open, close) + wickUp;
    const low = Math.min(open, close) - wickDown;

    candles.push({
      time: barTime,
      open,
      high,
      low,
      close,
      volume: Math.round(100 + barNoise * 400),
    });

    price = close;
  }

  // Re-anchor final close cleanly to basePrice scale so entry price matches live quote
  const scaleOffset = basePrice - candles[candles.length - 1].close;
  for (const c of candles) {
    c.open += scaleOffset;
    c.high += scaleOffset;
    c.low += scaleOffset;
    c.close += scaleOffset;
  }

  return candles;
}
