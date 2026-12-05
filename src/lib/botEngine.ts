import { formatTimeInTimezone } from './timezone';
import {
  analyzeBrokerCandles,
  buildDeterministicCandles,
  type CandleBar,
} from './marketAnalysis';

export type MarketMode = 'otc' | 'live';
export type BrokerId = 'pocket_option' | 'quotex';
export type SignalDirection = 'CALL' | 'PUT';
export type SignalOutcome = 'PENDING' | 'WIN' | 'LOSS';

export type AssetCategory =
  | 'Currencies'
  | 'Cryptocurrency'
  | 'Commodities'
  | 'Stocks'
  | 'Indices';

export interface MarketPair {
  id: string;
  symbol: string;
  market: MarketMode;
  category: AssetCategory;
  payout: number;
  available: boolean;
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
  detail?: string;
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
  entryTime: string;
  outcome: SignalOutcome;
  stakeUsed?: number;
  stepMultiplier?: number;
  pnlDelta?: number;
  isFreeTrial?: boolean;
  dataSource?: string;
  patternSummary?: string;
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

type BrokerAssetSeed = readonly [
  rawName: string,
  payout: number | null,
  category: AssetCategory,
  basePrice?: number,
  decimals?: number,
];

function inferPriceSpec(
  symbol: string,
  category: AssetCategory,
  explicitBase?: number,
  explicitDecimals?: number
): { basePrice: number; decimals: number } {
  if (typeof explicitBase === 'number' && typeof explicitDecimals === 'number') {
    return { basePrice: explicitBase, decimals: explicitDecimals };
  }
  if (category === 'Currencies') {
    if (symbol.endsWith('/JPY') || symbol.endsWith('/HUF') || symbol.endsWith('/IDR') || symbol.endsWith('/COP')) {
      return { basePrice: 150.25, decimals: 2 };
    }
    return { basePrice: 1.085, decimals: 4 };
  }
  if (category === 'Cryptocurrency') return { basePrice: 245.5, decimals: 2 };
  if (category === 'Commodities') return { basePrice: 82.4, decimals: 2 };
  if (category === 'Stocks') return { basePrice: 185.2, decimals: 2 };
  return { basePrice: 5420.5, decimals: 2 };
}

function makeBrokerPairs(prefix: 'po' | 'qx', seeds: BrokerAssetSeed[]): MarketPair[] {
  return seeds
    .map(([rawName, payout, category, explicitBase, explicitDecimals], idx): MarketPair => {
      const isOtc = /(\s*\(OTC\)|\s+OTC)$/i.test(rawName.trim());
      const market: MarketMode = isOtc ? 'otc' : 'live';
      const symbol = rawName.replace(/(\s*\(OTC\)|\s+OTC)$/i, '').trim();
      const slug = symbol.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const { basePrice, decimals } = inferPriceSpec(symbol, category, explicitBase, explicitDecimals);
      const available = payout !== null && payout > 0;
      return {
        id: `${prefix}-${slug}-${market}`,
        symbol,
        market,
        category,
        payout: available ? payout : 0,
        available,
        basePrice,
        decimals,
        bias: idx % 2 === 0 ? 'CALL' : 'PUT',
      };
    })
    .sort((a, b) => (b.available ? b.payout : -1) - (a.available ? a.payout : -1));
}

export const POCKET_OPTION_PAIRS: MarketPair[] = makeBrokerPairs('po', [
  // Currencies (75)
  ['GBP/CHF', 20, 'Currencies', 1.1214, 4],
  ['KES/USD OTC', 25, 'Currencies', 0.0077, 5],
  ['EUR/CHF', 29, 'Currencies', 0.9318, 4],
  ['EUR/TRY OTC', 33, 'Currencies', 36.48, 3],
  ['AUD/JPY', 38, 'Currencies', 97.45, 2],
  ['USD/CHF', 38, 'Currencies', 0.8845, 4],
  ['USD/CAD OTC', 39, 'Currencies', 1.4062, 4],
  ['BHD/CNY OTC', 44, 'Currencies', 19.24, 4],
  ['USD/CLP OTC', 45, 'Currencies', 975.4, 2],
  ['EUR/GBP OTC', 47, 'Currencies', 0.8291, 4],
  ['EUR/JPY', 48, 'Currencies', 158.32, 2],
  ['GBP/AUD', 48, 'Currencies', 1.9765, 4],
  ['MAD/USD OTC', 49, 'Currencies', 0.0998, 4],
  ['CHF/NOK OTC', 50, 'Currencies', 12.52, 4],
  ['EUR/USD', 50, 'Currencies', 1.0542, 4],
  ['LBP/USD OTC', 52, 'Currencies', 0.0001, 5],
  ['GBP/JPY', 54, 'Currencies', 190.95, 2],
  ['NZD/JPY OTC', 57, 'Currencies', 88.24, 2],
  ['CAD/JPY OTC', 58, 'Currencies', 106.84, 2],
  ['CAD/CHF', 60, 'Currencies', 0.6291, 4],
  ['SAR/CNY OTC', 62, 'Currencies', 1.935, 4],
  ['ZAR/USD OTC', 66, 'Currencies', 0.0552, 4],
  ['CHF/JPY OTC', 67, 'Currencies', 169.75, 2],
  ['USD/IDR OTC', 67, 'Currencies', 15890.0, 1],
  ['USD/RUB OTC', 67, 'Currencies', 104.2, 2],
  ['USD/CHF OTC', 68, 'Currencies', 0.8845, 4],
  ['NGN/USD OTC', 69, 'Currencies', 0.0006, 5],
  ['USD/MXN OTC', 69, 'Currencies', 20.32, 4],
  ['AUD/USD', 70, 'Currencies', 0.6435, 4],
  ['EUR/USD OTC', 70, 'Currencies', 1.0542, 4],
  ['EUR/CHF OTC', 71, 'Currencies', 0.9318, 4],
  ['GBP/AUD OTC', 73, 'Currencies', 1.9765, 4],
  ['GBP/JPY OTC', 73, 'Currencies', 190.95, 2],
  ['GBP/USD', 73, 'Currencies', 1.2715, 4],
  ['YER/USD OTC', 74, 'Currencies', 0.004, 5],
  ['AUD/NZD OTC', 76, 'Currencies', 1.0954, 4],
  ['USD/CAD', 76, 'Currencies', 1.4062, 4],
  ['EUR/GBP', 78, 'Currencies', 0.8291, 4],
  ['USD/SGD OTC', 78, 'Currencies', 1.3425, 4],
  ['NZD/USD OTC', 79, 'Currencies', 0.5875, 4],
  ['TND/USD OTC', 79, 'Currencies', 0.3168, 4],
  ['AUD/CHF', 80, 'Currencies', 0.5692, 4],
  ['USD/ARS OTC', 80, 'Currencies', 1012.5, 2],
  ['CAD/CHF OTC', 81, 'Currencies', 0.6291, 4],
  ['CAD/JPY', 81, 'Currencies', 106.84, 2],
  ['CHF/JPY', 81, 'Currencies', 169.75, 2],
  ['USD/MYR OTC', 81, 'Currencies', 4.442, 4],
  ['AED/CNY OTC', 82, 'Currencies', 1.976, 4],
  ['AUD/JPY OTC', 82, 'Currencies', 97.45, 2],
  ['EUR/HUF OTC', 82, 'Currencies', 413.2, 2],
  ['USD/JPY', 84, 'Currencies', 150.18, 2],
  ['GBP/CAD', 85, 'Currencies', 1.7878, 4],
  ['USD/DZD OTC', 85, 'Currencies', 133.8, 2],
  ['AUD/CAD', 86, 'Currencies', 0.9045, 4],
  ['AUD/CHF OTC', 86, 'Currencies', 0.5692, 4],
  ['AUD/USD OTC', 86, 'Currencies', 0.6435, 4],
  ['USD/BRL OTC', 88, 'Currencies', 6.04, 4],
  ['USD/EGP OTC', 89, 'Currencies', 49.68, 2],
  ['USD/PKR OTC', 89, 'Currencies', 278.45, 2],
  ['AUD/CAD OTC', 92, 'Currencies', 0.9045, 4],
  ['EUR/JPY OTC', 92, 'Currencies', 158.32, 2],
  ['EUR/NZD OTC', 92, 'Currencies', 1.794, 4],
  ['EUR/RUB OTC', 92, 'Currencies', 109.85, 2],
  ['GBP/USD OTC', 92, 'Currencies', 1.2715, 4],
  ['JOD/CNY OTC', 92, 'Currencies', 10.22, 4],
  ['OMR/CNY OTC', 92, 'Currencies', 18.84, 4],
  ['QAR/CNY OTC', 92, 'Currencies', 1.992, 4],
  ['UAH/USD OTC', 92, 'Currencies', 0.0241, 4],
  ['USD/BDT OTC', 92, 'Currencies', 119.55, 2],
  ['USD/CNH OTC', 92, 'Currencies', 7.265, 4],
  ['USD/COP OTC', 92, 'Currencies', 4415.0, 1],
  ['USD/INR OTC', 92, 'Currencies', 84.68, 2],
  ['USD/JPY OTC', 92, 'Currencies', 150.18, 2],
  ['USD/PHP OTC', 92, 'Currencies', 58.62, 2],
  ['USD/THB OTC', 92, 'Currencies', 34.18, 2],

  // Cryptocurrency (23)
  ['BCH/EUR', 15, 'Cryptocurrency', 486.2, 2],
  ['BCH/GBP', 15, 'Cryptocurrency', 403.5, 2],
  ['BCH/JPY', 15, 'Cryptocurrency', 76980.0, 1],
  ['BTC/GBP', 15, 'Cryptocurrency', 76450.0, 1],
  ['BTC/JPY', 15, 'Cryptocurrency', 14580000.0, 0],
  ['Bitcoin', 15, 'Cryptocurrency', 97250.0, 1],
  ['Chainlink', 15, 'Cryptocurrency', 24.15, 2],
  ['Dogecoin OTC', 23, 'Cryptocurrency', 0.418, 4],
  ['Dash', 25, 'Cryptocurrency', 52.8, 2],
  ['Toncoin OTC', 26, 'Cryptocurrency', 6.42, 3],
  ['Solana OTC', 27, 'Cryptocurrency', 236.4, 2],
  ['Bitcoin ETF OTC', 33, 'Cryptocurrency', 54.85, 2],
  ['Chainlink OTC', 39, 'Cryptocurrency', 24.15, 2],
  ['Ethereum', 40, 'Cryptocurrency', 3840.5, 2],
  ['Polygon OTC', 55, 'Cryptocurrency', 0.624, 4],
  ['Cardano OTC', 67, 'Cryptocurrency', 1.18, 3],
  ['BNB OTC', 68, 'Cryptocurrency', 712.4, 2],
  ['Polkadot OTC', 79, 'Cryptocurrency', 9.84, 3],
  ['Ethereum OTC', 81, 'Cryptocurrency', 3840.5, 2],
  ['Avalanche OTC', 92, 'Cryptocurrency', 51.35, 2],
  ['Bitcoin OTC', 92, 'Cryptocurrency', 97250.0, 1],
  ['Litecoin OTC', 92, 'Cryptocurrency', 132.4, 2],
  ['TRON OTC', 92, 'Cryptocurrency', 0.318, 4],

  // Commodities (10)
  ['Natural Gas', null, 'Commodities', 3.12, 3],
  ['Palladium spot', null, 'Commodities', 986.5, 2],
  ['Palladium spot OTC', null, 'Commodities', 986.5, 2],
  ['Platinum spot', null, 'Commodities', 944.2, 2],
  ['Brent Oil', null, 'Commodities', 72.45, 2],
  ['WTI Crude Oil', null, 'Commodities', 68.75, 2],
  ['XAG/EUR', null, 'Commodities', 29.65, 2],
  ['Silver', null, 'Commodities', 31.25, 2],
  ['XAU/EUR', null, 'Commodities', 2504.8, 2],
  ['Gold', null, 'Commodities', 2642.5, 2],

  // Stocks (40)
  ['Netflix OTC', 33, 'Stocks', 912.4, 2],
  ['Marathon Digital Holdings OTC', 35, 'Stocks', 25.6, 2],
  ['VIX OTC', 37, 'Stocks', 13.45, 2],
  ['American Express OTC', 43, 'Stocks', 301.2, 2],
  ['Johnson & Johnson OTC', 43, 'Stocks', 152.8, 2],
  ['Boeing Company OTC', 50, 'Stocks', 156.4, 2],
  ['Amazon OTC', 50, 'Stocks', 218.5, 2],
  ['FedEx OTC', 50, 'Stocks', 284.1, 2],
  ['Citigroup Inc OTC', 64, 'Stocks', 71.25, 2],
  ['VISA OTC', 65, 'Stocks', 312.6, 2],
  ['GameStop Corp OTC', 66, 'Stocks', 27.8, 2],
  ['ExxonMobil OTC', 67, 'Stocks', 114.9, 2],
  ['Pfizer Inc OTC', 69, 'Stocks', 25.4, 2],
  ['Advanced Micro Devices OTC', 69, 'Stocks', 141.7, 2],
  ['Alibaba OTC', 71, 'Stocks', 85.9, 2],
  ['Cisco OTC', 72, 'Stocks', 59.1, 2],
  ['FACEBOOK INC OTC', 75, 'Stocks', 612.8, 2],
  ['Coinbase Global OTC', 76, 'Stocks', 324.5, 2],
  ["McDonald's OTC", 80, 'Stocks', 294.3, 2],
  ['Palantir Technologies OTC', 80, 'Stocks', 71.8, 2],
  ['Apple OTC', 85, 'Stocks', 242.6, 2],
  ['Intel OTC', 92, 'Stocks', 22.45, 2],
  ['Microsoft OTC', 92, 'Stocks', 442.1, 2],
  ['Tesla OTC', 92, 'Stocks', 357.9, 2],
  ['Intel', null, 'Stocks', 22.45, 2],
  ['Cisco', null, 'Stocks', 59.1, 2],
  ['ExxonMobil', null, 'Stocks', 114.9, 2],
  ['Apple', null, 'Stocks', 242.6, 2],
  ['American Express', null, 'Stocks', 301.2, 2],
  ['Boeing Company', null, 'Stocks', 156.4, 2],
  ['FACEBOOK INC', null, 'Stocks', 612.8, 2],
  ['Johnson & Johnson', null, 'Stocks', 152.8, 2],
  ['JPMorgan Chase & Co', null, 'Stocks', 246.2, 2],
  ["McDonald's", null, 'Stocks', 294.3, 2],
  ['Microsoft', null, 'Stocks', 442.1, 2],
  ['Pfizer Inc', null, 'Stocks', 25.4, 2],
  ['Tesla', null, 'Stocks', 357.9, 2],
  ['Alibaba', null, 'Stocks', 85.9, 2],
  ['Citigroup Inc', null, 'Stocks', 71.25, 2],
  ['Netflix', null, 'Stocks', 912.4, 2],

  // Indices (24)
  ['AUS 200', 37, 'Indices', 8462.5, 1],
  ['100GBP', 45, 'Indices', 8342.1, 1],
  ['100GBP OTC', 45, 'Indices', 8342.1, 1],
  ['CAC 40', 45, 'Indices', 7385.4, 1],
  ['D30/EUR', 45, 'Indices', 20245.0, 1],
  ['D30EUR OTC', 45, 'Indices', 20245.0, 1],
  ['DJI30', 45, 'Indices', 44820.0, 1],
  ['DJI30 OTC', 45, 'Indices', 44820.0, 1],
  ['E35EUR OTC', 45, 'Indices', 11960.0, 1],
  ['E50/EUR', 45, 'Indices', 4952.8, 1],
  ['E50EUR OTC', 45, 'Indices', 4952.8, 1],
  ['F40EUR OTC', 45, 'Indices', 7385.4, 1],
  ['HONG KONG 33', 45, 'Indices', 19780.0, 1],
  ['JPN225', 45, 'Indices', 39240.0, 1],
  ['JPN225 OTC', 45, 'Indices', 39240.0, 1],
  ['US100', 45, 'Indices', 21465.0, 1],
  ['US100 OTC', 45, 'Indices', 21465.0, 1],
  ['SP500', 45, 'Indices', 6075.5, 1],
  ['SP500 OTC', 45, 'Indices', 6075.5, 1],
  ['AEX 25', null, 'Indices', 892.4, 1],
  ['E35EUR', null, 'Indices', 11960.0, 1],
  ['F40/EUR', null, 'Indices', 7385.4, 1],
  ['SMI 20', null, 'Indices', 11780.0, 1],
  ['AUS 200 OTC', null, 'Indices', 8462.5, 1],
]);

export const QUOTEX_PAIRS: MarketPair[] = makeBrokerPairs('qx', [
  // Currencies (40: 21 OTC + 19 LIVE)
  ['USD/ARS (OTC)', 91, 'Currencies', 1012.5, 2],
  ['USD/MXN (OTC)', 92, 'Currencies', 20.32, 4],
  ['USD/PKR (OTC)', 92, 'Currencies', 278.45, 2],
  ['USD/BDT (OTC)', 91, 'Currencies', 119.55, 2],
  ['USD/EGP (OTC)', 89, 'Currencies', 49.68, 2],
  ['USD/NGN (OTC)', 87, 'Currencies', 1658.4, 2],
  ['NZD/JPY (OTC)', 91, 'Currencies', 88.24, 2],
  ['USD/ZAR (OTC)', 89, 'Currencies', 18.12, 4],
  ['CAD/CHF (OTC)', 90, 'Currencies', 0.6291, 4],
  ['AUD/NZD (OTC)', 88, 'Currencies', 1.0954, 4],
  ['USD/BRL (OTC)', 90, 'Currencies', 6.04, 4],
  ['USD/IDR (OTC)', 86, 'Currencies', 15890.0, 1],
  ['GBP/NZD (OTC)', 89, 'Currencies', 2.164, 4],
  ['USD/PHP (OTC)', 86, 'Currencies', 58.62, 2],
  ['NZD/CAD (OTC)', 87, 'Currencies', 0.8261, 4],
  ['NZD/CHF (OTC)', 85, 'Currencies', 0.5196, 4],
  ['USD/COP (OTC)', 89, 'Currencies', 4415.0, 1],
  ['USD/DZD (OTC)', 88, 'Currencies', 133.8, 2],
  ['USD/INR (OTC)', 92, 'Currencies', 84.68, 2],
  ['NZD/USD (OTC)', 90, 'Currencies', 0.5875, 4],
  ['EUR/NZD (OTC)', 89, 'Currencies', 1.794, 4],
  ['AUD/JPY', 84, 'Currencies', 97.45, 2],
  ['EUR/CAD', 82, 'Currencies', 1.4825, 4],
  ['AUD/CAD', 83, 'Currencies', 0.9045, 4],
  ['AUD/CHF', 81, 'Currencies', 0.5692, 4],
  ['GBP/USD', 88, 'Currencies', 1.2715, 4],
  ['EUR/USD', 90, 'Currencies', 1.0542, 4],
  ['GBP/JPY', 86, 'Currencies', 190.95, 2],
  ['EUR/GBP', 87, 'Currencies', 0.8291, 4],
  ['EUR/JPY', 88, 'Currencies', 158.32, 2],
  ['EUR/AUD', 83, 'Currencies', 1.6385, 4],
  ['GBP/CAD', 82, 'Currencies', 1.7878, 4],
  ['GBP/AUD', 84, 'Currencies', 1.9765, 4],
  ['USD/JPY', 89, 'Currencies', 150.18, 2],
  ['AUD/USD', 85, 'Currencies', 0.6435, 4],
  ['GBP/CHF', 80, 'Currencies', 1.1214, 4],
  ['CHF/JPY', 82, 'Currencies', 169.75, 2],
  ['EUR/CHF', 81, 'Currencies', 0.9318, 4],
  ['USD/CAD', 85, 'Currencies', 1.4062, 4],
  ['CAD/JPY', 83, 'Currencies', 106.84, 2],

  // Crypto (16 OTC)
  ['Polkadot (OTC)', 88, 'Cryptocurrency', 9.84, 3],
  ['Toncoin (OTC)', 87, 'Cryptocurrency', 6.42, 3],
  ['Axie Infinity (OTC)', 85, 'Cryptocurrency', 8.15, 2],
  ['Ethereum Classic (OTC)', 86, 'Cryptocurrency', 34.2, 2],
  ['Trump (OTC)', 89, 'Cryptocurrency', 24.6, 2],
  ['Bitcoin (OTC)', 92, 'Cryptocurrency', 97250.0, 1],
  ['Ripple (OTC)', 90, 'Cryptocurrency', 2.42, 3],
  ['Solana (OTC)', 91, 'Cryptocurrency', 236.4, 2],
  ['Bitcoin Cash (OTC)', 88, 'Cryptocurrency', 524.5, 2],
  ['Ethereum (OTC)', 91, 'Cryptocurrency', 3840.5, 2],
  ['Cosmos (OTC)', 86, 'Cryptocurrency', 9.12, 3],
  ['Chainlink (OTC)', 87, 'Cryptocurrency', 24.15, 2],
  ['Binance Coin (OTC)', 90, 'Cryptocurrency', 712.4, 2],
  ['Avalanche (OTC)', 89, 'Cryptocurrency', 51.35, 2],
  ['Zcash (OTC)', 85, 'Cryptocurrency', 62.4, 2],
  ['Litecoin (OTC)', 90, 'Cryptocurrency', 132.4, 2],

  // Commodities (4 OTC)
  ['UKBrent (OTC)', 88, 'Commodities', 72.45, 2],
  ['USCrude (OTC)', 89, 'Commodities', 68.75, 2],
  ['Silver (OTC)', 90, 'Commodities', 31.25, 2],
  ['Gold (OTC)', 92, 'Commodities', 2642.5, 2],

  // Stocks (8 LIVE)
  ['S&P/ASX 200', 78, 'Stocks', 8462.5, 1],
  ['CAC 40', 80, 'Stocks', 7385.4, 1],
  ['FTSE 100', 82, 'Stocks', 8342.1, 1],
  ['IBEX 35', 79, 'Stocks', 11960.0, 1],
  ['Nikkei 225', 83, 'Stocks', 39240.0, 1],
  ['EURO STOXX 50', 81, 'Stocks', 4952.8, 1],
  ['FTSE China A50 Index', 77, 'Stocks', 13480.0, 1],
  ['Hong Kong 50', 80, 'Stocks', 19780.0, 1],
]);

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
  'Support & Resistance',
  'Order Block (OB)',
  'Fair Value Gap (FVG)',
  'Candlestick Pattern',
  'Market Structure',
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

export function formatClock24h(date: Date = new Date(), timeZone?: string): string {
  return formatTimeInTimezone(date, timeZone);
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

export function computeScheduledEntryTime(now: Date, durationSeconds: number): Date {
  if (durationSeconds < 60) {
    return new Date(now.getTime());
  }
  const leadMs = 5000;
  const candidateBaseMs = now.getTime() + leadMs;
  const stepMs = 60000;
  const nextBoundaryMs = Math.ceil(candidateBaseMs / stepMs) * stepMs;
  return new Date(nextBoundaryMs);
}

export function generateTradingSignal(params: {
  pair: MarketPair;
  broker: BrokerId;
  timeframe: TimeframeOption;
  candles?: CandleBar[];
  dataSource?: string;
  seed?: number;
  now?: Date;
}): TradingSignal {
  const {
    pair,
    broker,
    timeframe,
    candles,
    dataSource,
    seed,
    now = new Date(),
  } = params;

  const effectiveCandles =
    Array.isArray(candles) && candles.length >= 10
      ? candles
      : buildDeterministicCandles({
          basePrice: pair.basePrice,
          decimals: pair.decimals,
          timeframeSeconds: timeframe.seconds,
          broker,
          market: pair.market,
          symbol: pair.symbol,
          nowMs: now.getTime(),
          seed,
        });

  const analysis = analyzeBrokerCandles({
    candles: effectiveCandles,
    broker,
    market: pair.market,
    decimals: pair.decimals,
  });

  const scheduledEntry = computeScheduledEntryTime(now, timeframe.seconds);
  const idSuffix = Math.floor(
    Math.abs((typeof seed === 'number' ? seed : analysis.bullScore * 97 + analysis.bearScore * 31) % 1) * 10000
  );

  return {
    id: `sig_${now.getTime()}_${idSuffix}`,
    pairId: pair.id,
    symbol: pair.symbol,
    market: pair.market,
    broker,
    timeframe: timeframe.label,
    durationSeconds: timeframe.seconds,
    direction: analysis.direction,
    strength: analysis.strength,
    payout: pair.payout,
    entryPrice: analysis.entryPrice,
    createdAt: now.toISOString(),
    entryTime: scheduledEntry.toISOString(),
    outcome: 'PENDING',
    dataSource: dataSource || (pair.market === 'otc' ? 'broker-otc-smc' : 'live-smc'),
    patternSummary: analysis.patternSummary,
    strategies: analysis.strategies,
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

export const AUTO_SCAN_WINDOW_MS = 8 * 60 * 1000; // 8 minutes
export const AUTO_SCAN_SLOT_COUNT = 5; // 5 pairs rotated every 8 minutes (96s each)
export const AUTO_SCAN_SLOT_MS = AUTO_SCAN_WINDOW_MS / AUTO_SCAN_SLOT_COUNT;
export const AUTO_SCAN_MIN_CONFIDENCE = 88;
export const AUTO_SCAN_MAX_CONFIDENCE = 94;

export interface AutoScanRotationState {
  pairs: MarketPair[];
  currentPair: MarketPair | null;
  slotIndex: number;
  totalSlots: number;
  nextChangeInSeconds: number;
  windowIndex: number;
}

export function getAutoScanPool(pairs: MarketPair[]): MarketPair[] {
  const active = pairs.filter((p) => p.available !== false && p.payout > 0);
  if (active.length === 0) return [];

  // Prefer high-payout pairs (88%+) and diversify across unique symbols and live/otc markets
  const preferred = active.filter((p) => p.payout >= 88);
  const baseList = preferred.length >= AUTO_SCAN_SLOT_COUNT ? preferred : active;

  const liveList = baseList.filter((p) => p.market === 'live');
  const otcList = baseList.filter((p) => p.market === 'otc');

  const interleaved: MarketPair[] = [];
  const maxLen = Math.max(liveList.length, otcList.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < liveList.length) interleaved.push(liveList[i]);
    if (i < otcList.length) interleaved.push(otcList[i]);
  }

  const seenSymbols = new Set<string>();
  const uniqueSymbolPool: MarketPair[] = [];
  for (const pair of interleaved) {
    if (!seenSymbols.has(pair.symbol)) {
      seenSymbols.add(pair.symbol);
      uniqueSymbolPool.push(pair);
    }
  }

  if (uniqueSymbolPool.length >= AUTO_SCAN_SLOT_COUNT) {
    return uniqueSymbolPool;
  }

  const seenIds = new Set(uniqueSymbolPool.map((p) => p.id));
  for (const pair of interleaved) {
    if (!seenIds.has(pair.id)) {
      seenIds.add(pair.id);
      uniqueSymbolPool.push(pair);
    }
  }
  return uniqueSymbolPool;
}

export function getAutoScanRotationState(
  pairs: MarketPair[],
  nowMs: number = Date.now()
): AutoScanRotationState {
  const pool = getAutoScanPool(pairs);
  if (pool.length === 0) {
    return {
      pairs: [],
      currentPair: null,
      slotIndex: 0,
      totalSlots: AUTO_SCAN_SLOT_COUNT,
      nextChangeInSeconds: Math.round(AUTO_SCAN_SLOT_MS / 1000),
      windowIndex: 0,
    };
  }

  const safeNow = Math.max(0, nowMs);
  const windowIndex = Math.floor(safeNow / AUTO_SCAN_WINDOW_MS);
  const elapsedInWindow = safeNow % AUTO_SCAN_WINDOW_MS;
  const slotIndex = Math.min(
    AUTO_SCAN_SLOT_COUNT - 1,
    Math.floor(elapsedInWindow / AUTO_SCAN_SLOT_MS)
  );
  const elapsedInSlot = elapsedInWindow % AUTO_SCAN_SLOT_MS;
  const nextChangeInSeconds = Math.max(
    1,
    Math.ceil((AUTO_SCAN_SLOT_MS - elapsedInSlot) / 1000)
  );

  const count = Math.min(AUTO_SCAN_SLOT_COUNT, pool.length);
  const startOffset = (windowIndex * AUTO_SCAN_SLOT_COUNT) % pool.length;
  const windowPairs: MarketPair[] = [];
  for (let i = 0; i < count; i += 1) {
    windowPairs.push(pool[(startOffset + i) % pool.length]);
  }

  const currentPair = windowPairs[slotIndex % windowPairs.length] ?? pool[0];

  return {
    pairs: windowPairs,
    currentPair,
    slotIndex,
    totalSlots: windowPairs.length,
    nextChangeInSeconds,
    windowIndex,
  };
}

export function computeAutoScanStrength(params: {
  rawStrength: number;
  previousStrength?: number | null;
  randomValue?: number;
}): number {
  const { rawStrength, previousStrength, randomValue = Math.random() } = params;
  const min = AUTO_SCAN_MIN_CONFIDENCE;
  const max = AUTO_SCAN_MAX_CONFIDENCE;
  const span = max - min + 1; // 7 values: 88..94

  const clampedInput = Math.max(78, Math.min(96, Math.round(rawStrength)));
  const normalizedBase = Math.round(((clampedInput - 78) / 18) * (span - 1));
  const jitter = Math.floor(Math.max(0, Math.min(0.9999, randomValue)) * span);
  let nextStrength = min + ((normalizedBase + jitter) % span);

  if (
    typeof previousStrength === 'number' &&
    previousStrength >= min &&
    previousStrength <= max &&
    nextStrength === previousStrength
  ) {
    const offset = 1 + (jitter % (span - 1));
    nextStrength = min + ((nextStrength - min + offset) % span);
  }

  return Math.max(min, Math.min(max, nextStrength));
}

