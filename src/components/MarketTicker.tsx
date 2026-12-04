import React, { useEffect, useMemo, useState } from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { type MarketPair } from '../lib/botEngine';

interface MarketTickerProps {
  pairs: MarketPair[];
  selectedPairId: string;
  onSelectPair: (pair: MarketPair) => void;
  interactive?: boolean;
}

const MIN_TICKER_PAYOUT = 87;
const MAX_TICKER_PAYOUT = 93;

function clampTickerPayout(payout: number): number {
  return Math.max(MIN_TICKER_PAYOUT, Math.min(MAX_TICKER_PAYOUT, Math.round(payout)));
}

export const MarketTicker: React.FC<MarketTickerProps> = ({
  pairs,
  selectedPairId,
  onSelectPair,
  interactive = true,
}) => {
  const highPayoutPairs = useMemo(() => {
    const qualified = pairs
      .filter((p) => p.available !== false && p.payout >= MIN_TICKER_PAYOUT)
      .sort((a, b) => b.payout - a.payout);
    if (qualified.length > 0) return qualified;
    return pairs
      .filter((p) => p.available !== false && p.payout > 0)
      .sort((a, b) => b.payout - a.payout)
      .slice(0, 20);
  }, [pairs]);

  const [liveRates, setLiveRates] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const p of highPayoutPairs) {
      initial[p.id] = clampTickerPayout(p.payout);
    }
    return initial;
  });

  useEffect(() => {
    setLiveRates((prev) => {
      const next: Record<string, number> = {};
      for (const p of highPayoutPairs) {
        next[p.id] = prev[p.id] !== undefined ? clampTickerPayout(prev[p.id]) : clampTickerPayout(p.payout);
      }
      return next;
    });
  }, [highPayoutPairs]);

  useEffect(() => {
    if (highPayoutPairs.length === 0) return;
    const timer = window.setInterval(() => {
      setLiveRates((prev) => {
        const next: Record<string, number> = { ...prev };
        for (const p of highPayoutPairs) {
          const cur = next[p.id] ?? clampTickerPayout(p.payout);
          const step = Math.floor(Math.random() * 3) - 1; // -1, 0, or +1
          let updated = cur + step;
          if (updated < MIN_TICKER_PAYOUT) updated = MIN_TICKER_PAYOUT + 1;
          if (updated > MAX_TICKER_PAYOUT) updated = MAX_TICKER_PAYOUT - 1;
          next[p.id] = updated;
        }
        return next;
      });
    }, 15000);
    return () => window.clearInterval(timer);
  }, [highPayoutPairs]);

  if (highPayoutPairs.length === 0) {
    return null;
  }

  const tickerItems = [...highPayoutPairs, ...highPayoutPairs];
  const tickerSpeedClass = highPayoutPairs.length > 45 ? 'ticker-track-lg' : 'ticker-track-md';

  return (
    <div
      className={`overflow-hidden border-b border-slate-800/80 bg-[#081221] ${
        interactive ? '' : 'pointer-events-none select-none'
      }`}
    >
      <div className={`ticker-track ${tickerSpeedClass} py-2`}>
        {tickerItems.map((pair, idx) => {
          const isSelected = interactive && pair.id === selectedPairId;
          const isUp = pair.bias === 'CALL';
          const displayPayout = liveRates[pair.id] ?? clampTickerPayout(pair.payout);

          const content = (
            <>
              <span className="font-mono font-semibold">{pair.symbol}</span>
              <span className="text-slate-400">({pair.market.toUpperCase()})</span>
              {isUp ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              )}
              <span className="font-mono tabular-nums text-emerald-400">{displayPayout}%</span>
            </>
          );

          if (!interactive) {
            return (
              <div
                key={`${pair.id}-${idx}`}
                className="mx-3 inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 text-slate-300"
              >
                {content}
              </div>
            );
          }

          return (
            <button
              key={`${pair.id}-${idx}`}
              type="button"
              onClick={() => onSelectPair(pair)}
              className={`mx-3 inline-flex items-center gap-2 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-sky-500/15 text-sky-300'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
};
