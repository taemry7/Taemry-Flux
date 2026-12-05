import {
  analyzeBrokerCandles,
  buildDeterministicCandles,
  type CandleBar,
  type MarketAnalysisResult,
} from './marketAnalysis.ts';

const YAHOO_TICKER_MAP: Record<string, string> = {
  'EUR/USD': 'EURUSD=X',
  'GBP/USD': 'GBPUSD=X',
  'USD/JPY': 'USDJPY=X',
  'AUD/USD': 'AUDUSD=X',
  'USD/CHF': 'USDCHF=X',
  'USD/CAD': 'USDCAD=X',
  'NZD/USD': 'NZDUSD=X',
  'EUR/GBP': 'EURGBP=X',
  'EUR/JPY': 'EURJPY=X',
  'GBP/JPY': 'GBPJPY=X',
  'AUD/JPY': 'AUDJPY=X',
  'CAD/JPY': 'CADJPY=X',
  'CHF/JPY': 'CHFJPY=X',
  'EUR/CHF': 'EURCHF=X',
  'GBP/CHF': 'GBPCHF=X',
  'AUD/CHF': 'AUDCHF=X',
  'CAD/CHF': 'CADCHF=X',
  'AUD/CAD': 'AUDCAD=X',
  'GBP/CAD': 'GBPCAD=X',
  'EUR/CAD': 'EURCAD=X',
  'EUR/AUD': 'EURAUD=X',
  'GBP/AUD': 'GBPAUD=X',
  'Gold': 'GC=F',
  'Silver': 'SI=F',
  'WTI Crude Oil': 'CL=F',
  'USCrude': 'CL=F',
  'Brent Oil': 'BZ=F',
  'UKBrent': 'BZ=F',
  'Natural Gas': 'NG=F',
  'Platinum spot': 'PL=F',
  'Palladium spot': 'PA=F',
  'SP500': '^GSPC',
  'US100': '^NDX',
  'DJI30': '^DJI',
  'JPN225': '^N225',
  'Nikkei 225': '^N225',
  '100GBP': '^FTSE',
  'FTSE 100': '^FTSE',
  'CAC 40': '^FCHI',
  'D30/EUR': '^GDAXI',
  'E50/EUR': '^STOXX50E',
  'EURO STOXX 50': '^STOXX50E',
  'E35EUR': '^IBEX',
  'IBEX 35': '^IBEX',
  'AUS 200': '^AXJO',
  'S&P/ASX 200': '^AXJO',
  'HONG KONG 33': '^HSI',
  'Hong Kong 50': '^HSI',
  'Apple': 'AAPL',
  'Tesla': 'TSLA',
  'Microsoft': 'MSFT',
  'Amazon': 'AMZN',
  'Netflix': 'NFLX',
  'Intel': 'INTC',
  'Cisco': 'CSCO',
  'ExxonMobil': 'XOM',
  'Johnson & Johnson': 'JNJ',
  'JPMorgan Chase & Co': 'JPM',
  "McDonald's": 'MCD',
  'Pfizer Inc': 'PFE',
  'Alibaba': 'BABA',
  'American Express': 'AXP',
  'Boeing Company': 'BA',
  'Citigroup Inc': 'C',
  'FACEBOOK INC': 'META',
};

const BINANCE_SYMBOL_MAP: Record<string, string> = {
  Bitcoin: 'BTCUSDT',
  Ethereum: 'ETHUSDT',
  Solana: 'SOLUSDT',
  BNB: 'BNBUSDT',
  'Binance Coin': 'BNBUSDT',
  Litecoin: 'LTCUSDT',
  Ripple: 'XRPUSDT',
  Chainlink: 'LINKUSDT',
  Avalanche: 'AVAXUSDT',
  Polkadot: 'DOTUSDT',
  Cardano: 'ADAUSDT',
  Dogecoin: 'DOGEUSDT',
  TRON: 'TRXUSDT',
  Dash: 'DASHUSDT',
  'Bitcoin Cash': 'BCHUSDT',
  Toncoin: 'TONUSDT',
  Cosmos: 'ATOMUSDT',
  Zcash: 'ZECUSDT',
  'Ethereum Classic': 'ETCUSDT',
  Polygon: 'POLUSDT',
  'BCH/EUR': 'BCHEUR',
  'BTC/GBP': 'BTCGBP',
  'BTC/JPY': 'BTCJPY',
};

interface CachedFeed {
  expiresAt: number;
  candles: CandleBar[];
  source: 'binance' | 'yahoo' | 'spot-anchored';
}

const candleCache = new Map<string, CachedFeed>();
let spotCache: { expiresAt: number; rates: Record<string, number> } | null = null;

function mapBinanceInterval(seconds: number): string {
  if (seconds >= 3600) return '1h';
  if (seconds >= 900) return '15m';
  if (seconds >= 300) return '5m';
  if (seconds >= 180) return '3m';
  return '1m';
}

function mapYahooInterval(seconds: number): { interval: string; range: string } {
  if (seconds >= 3600) return { interval: '1h', range: '5d' };
  if (seconds >= 900) return { interval: '15m', range: '2d' };
  if (seconds >= 300) return { interval: '5m', range: '1d' };
  return { interval: '1m', range: '1d' };
}

export async function getCachedSpotQuotes(): Promise<Record<string, number>> {
  const now = Date.now();
  if (spotCache && spotCache.expiresAt > now) {
    return spotCache.rates;
  }

  const quotes: Record<string, number> = {};
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const fxRes = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (fxRes.ok) {
      const fxJson = (await fxRes.json()) as { rates?: Record<string, number> };
      const r = fxJson.rates || {};
      if (r.EUR) quotes['EUR/USD'] = +(1 / r.EUR).toFixed(4);
      if (r.GBP) quotes['GBP/USD'] = +(1 / r.GBP).toFixed(4);
      if (r.AUD) quotes['AUD/USD'] = +(1 / r.AUD).toFixed(4);
      if (r.NZD) quotes['NZD/USD'] = +(1 / r.NZD).toFixed(4);
      if (r.JPY) quotes['USD/JPY'] = +r.JPY.toFixed(2);
      if (r.CHF) quotes['USD/CHF'] = +r.CHF.toFixed(4);
      if (r.CAD) quotes['USD/CAD'] = +r.CAD.toFixed(4);
      if (r.MXN) quotes['USD/MXN'] = +r.MXN.toFixed(4);
      if (r.PKR) quotes['USD/PKR'] = +r.PKR.toFixed(2);
      if (r.BDT) quotes['USD/BDT'] = +r.BDT.toFixed(2);
      if (r.BRL) quotes['USD/BRL'] = +r.BRL.toFixed(4);
      if (r.ARS) quotes['USD/ARS'] = +r.ARS.toFixed(2);
      if (r.EGP) quotes['USD/EGP'] = +r.EGP.toFixed(2);
      if (r.ZAR) quotes['USD/ZAR'] = +r.ZAR.toFixed(4);
      if (r.NGN) quotes['USD/NGN'] = +r.NGN.toFixed(2);
      if (r.IDR) quotes['USD/IDR'] = +r.IDR.toFixed(1);
      if (r.PHP) quotes['USD/PHP'] = +r.PHP.toFixed(2);
      if (r.INR) quotes['USD/INR'] = +r.INR.toFixed(2);
      if (r.COP) quotes['USD/COP'] = +r.COP.toFixed(1);
      if (r.DZD) quotes['USD/DZD'] = +r.DZD.toFixed(2);

      if (r.CAD && r.CHF) quotes['CAD/CHF'] = +(r.CHF / r.CAD).toFixed(4);
      if (r.NZD && r.JPY) quotes['NZD/JPY'] = +(r.JPY / r.NZD).toFixed(2);
      if (r.EUR && r.GBP) quotes['EUR/GBP'] = +(r.GBP / r.EUR).toFixed(4);
      if (r.EUR && r.JPY) quotes['EUR/JPY'] = +(r.JPY / r.EUR).toFixed(2);
      if (r.GBP && r.JPY) quotes['GBP/JPY'] = +(r.JPY / r.GBP).toFixed(2);
      if (r.NZD && r.CAD) quotes['NZD/CAD'] = +(r.CAD / r.NZD).toFixed(4);
      if (r.AUD && r.NZD) quotes['AUD/NZD'] = +(r.NZD / r.AUD).toFixed(4);
      if (r.NZD && r.CHF) quotes['NZD/CHF'] = +(r.CHF / r.NZD).toFixed(4);
      if (r.AUD && r.CAD) quotes['AUD/CAD'] = +(r.CAD / r.AUD).toFixed(4);
      if (r.CAD && r.JPY) quotes['CAD/JPY'] = +(r.JPY / r.CAD).toFixed(2);
      if (r.AUD && r.JPY) quotes['AUD/JPY'] = +(r.JPY / r.AUD).toFixed(2);
      if (r.CHF && r.JPY) quotes['CHF/JPY'] = +(r.JPY / r.CHF).toFixed(2);
      if (r.EUR && r.CHF) quotes['EUR/CHF'] = +(r.CHF / r.EUR).toFixed(4);
      if (r.GBP && r.CHF) quotes['GBP/CHF'] = +(r.CHF / r.GBP).toFixed(4);
      if (r.AUD && r.CHF) quotes['AUD/CHF'] = +(r.CHF / r.AUD).toFixed(4);
      if (r.GBP && r.CAD) quotes['GBP/CAD'] = +(r.CAD / r.GBP).toFixed(4);
      if (r.EUR && r.CAD) quotes['EUR/CAD'] = +(r.CAD / r.EUR).toFixed(4);
      if (r.EUR && r.AUD) quotes['EUR/AUD'] = +(r.AUD / r.EUR).toFixed(4);
      if (r.GBP && r.AUD) quotes['GBP/AUD'] = +(r.AUD / r.GBP).toFixed(4);
      if (r.EUR && r.NZD) quotes['EUR/NZD'] = +(r.NZD / r.EUR).toFixed(4);
      if (r.GBP && r.NZD) quotes['GBP/NZD'] = +(r.NZD / r.GBP).toFixed(4);
    }
  } catch {
    // Keep empty fallback
  }

  spotCache = { expiresAt: now + 60_000, rates: quotes };
  return quotes;
}

async function fetchBinanceCandles(symbol: string, seconds: number): Promise<CandleBar[] | null> {
  const pair = BINANCE_SYMBOL_MAP[symbol];
  if (!pair) return null;

  try {
    const interval = mapBinanceInterval(seconds);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(
      `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=${interval}&limit=60`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;

    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw) || raw.length < 15) return null;

    const candles: CandleBar[] = [];
    for (const row of raw) {
      if (!Array.isArray(row) || row.length < 6) continue;
      const open = Number(row[1]);
      const high = Number(row[2]);
      const low = Number(row[3]);
      const close = Number(row[4]);
      const volume = Number(row[5]);
      const time = Number(row[0]);
      if (
        Number.isFinite(open) &&
        Number.isFinite(high) &&
        Number.isFinite(low) &&
        Number.isFinite(close) &&
        close > 0
      ) {
        candles.push({ time, open, high, low, close, volume });
      }
    }
    return candles.length >= 15 ? candles : null;
  } catch {
    return null;
  }
}

async function fetchYahooCandles(symbol: string, seconds: number): Promise<CandleBar[] | null> {
  const ticker = YAHOO_TICKER_MAP[symbol];
  if (!ticker) return null;

  try {
    const { interval, range } = mapYahooInterval(seconds);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=${interval}&range=${range}`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      };
    };

    const result = json?.chart?.result?.[0];
    const timestamps = result?.timestamp;
    const quote = result?.indicators?.quote?.[0];
    if (!Array.isArray(timestamps) || !quote) return null;

    const candles: CandleBar[] = [];
    for (let i = 0; i < timestamps.length; i += 1) {
      const open = quote.open?.[i];
      const high = quote.high?.[i];
      const low = quote.low?.[i];
      const close = quote.close?.[i];
      const volume = quote.volume?.[i] ?? 0;
      if (
        typeof open === 'number' &&
        typeof high === 'number' &&
        typeof low === 'number' &&
        typeof close === 'number' &&
        Number.isFinite(close) &&
        close > 0
      ) {
        candles.push({
          time: timestamps[i] * 1000,
          open,
          high,
          low,
          close,
          volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
        });
      }
    }

    if (candles.length < 15) return null;
    return candles.slice(-60);
  } catch {
    return null;
  }
}

export async function analyzeLiveBrokerMarket(params: {
  broker: 'pocket_option' | 'quotex';
  symbol: string;
  market: 'otc' | 'live';
  timeframeSeconds: number;
  basePrice: number;
  decimals: number;
}): Promise<{
  candles: CandleBar[];
  source: 'binance' | 'yahoo' | 'spot-anchored';
  spotPrice: number;
  analysis: MarketAnalysisResult;
}> {
  const { broker, symbol, market, timeframeSeconds, basePrice, decimals } = params;
  const now = Date.now();
  const cacheKey = `${market}:${symbol}:${mapYahooInterval(timeframeSeconds).interval}`;

  let candles: CandleBar[] | null = null;
  let source: 'binance' | 'yahoo' | 'spot-anchored' = 'spot-anchored';

  const cached = candleCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    candles = cached.candles;
    source = cached.source;
  } else if (market === 'live') {
    const binance = await fetchBinanceCandles(symbol, timeframeSeconds);
    if (binance) {
      candles = binance;
      source = 'binance';
    } else {
      const yahoo = await fetchYahooCandles(symbol, timeframeSeconds);
      if (yahoo) {
        candles = yahoo;
        source = 'yahoo';
      }
    }

    if (candles) {
      candleCache.set(cacheKey, {
        expiresAt: now + 12_000,
        candles,
        source,
      });
    }
  }

  let effectiveSpot = basePrice;
  if (!candles) {
    const spots = await getCachedSpotQuotes();
    if (typeof spots[symbol] === 'number' && Number.isFinite(spots[symbol]) && spots[symbol] > 0) {
      effectiveSpot = spots[symbol];
    } else if (BINANCE_SYMBOL_MAP[symbol]) {
      const binanceSpot = await fetchBinanceCandles(symbol, 60);
      if (binanceSpot && binanceSpot.length > 0) {
        effectiveSpot = binanceSpot[binanceSpot.length - 1].close;
      }
    }

    candles = buildDeterministicCandles({
      basePrice: effectiveSpot,
      decimals,
      timeframeSeconds,
      broker,
      market,
      symbol,
      nowMs: now,
    });
    source = 'spot-anchored';
  } else {
    effectiveSpot = candles[candles.length - 1].close;
  }

  const analysis = analyzeBrokerCandles({
    candles,
    broker,
    market,
    decimals,
  });

  return {
    candles,
    source,
    spotPrice: +effectiveSpot.toFixed(decimals),
    analysis,
  };
}
