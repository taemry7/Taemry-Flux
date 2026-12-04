import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';
import { type MarketPair } from '../lib/botEngine';

interface MarketTickerProps {
  pairs: MarketPair[];
  selectedPairId: string;
  onSelectPair: (pair: MarketPair) => void;
  interactive?: boolean;
}

export const MarketTicker: React.FC<MarketTickerProps> = ({
  pairs,
  selectedPairId,
  onSelectPair,
  interactive = true,
}) => {
  const tickerItems = [...pairs, ...pairs];

  return (
    <div
      className={`overflow-hidden border-b border-slate-800/80 bg-[#081221] ${
        interactive ? '' : 'pointer-events-none select-none'
      }`}
    >
      <div className="ticker-track py-2">
        {tickerItems.map((pair, idx) => {
          const isSelected = interactive && pair.id === selectedPairId;
          const isUp = pair.bias === 'CALL';

          const content = (
            <>
              <span className="font-mono font-semibold">{pair.symbol}</span>
              <span className="text-slate-400">({pair.market.toUpperCase()})</span>
              {isUp ? (
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              )}
              <span className="font-mono tabular-nums text-emerald-400">{pair.payout}%</span>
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
