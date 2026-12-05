import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { formatClock24h, STRATEGY_NAMES, type StrategyCheck, type TradingSignal } from '../lib/botEngine';

interface StrategyScannerProps {
  activeSignal: TradingSignal | null;
  recentSignals: TradingSignal[];
  timeZone?: string;
  onViewAllHistory: () => void;
}

export const StrategyScanner: React.FC<StrategyScannerProps> = ({
  activeSignal,
  recentSignals,
  timeZone,
  onViewAllHistory,
}) => {
  const strategies: StrategyCheck[] =
    activeSignal && Array.isArray(activeSignal.strategies) && activeSignal.strategies.length > 0
      ? activeSignal.strategies
      : STRATEGY_NAMES.map((name) => ({ name, status: 'Aligned' }));

  const formatTime = (iso: string) => {
    try {
      const parsed = new Date(iso);
      return Number.isNaN(parsed.getTime()) ? '--:--:--' : formatClock24h(parsed, timeZone);
    } catch {
      return '--:--:--';
    }
  };

  return (
    <div className="space-y-5">
      {/* Strategy Confluence List */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-white">Strategies in Use</h2>
          <span className="text-xs text-slate-400">5 Indicators</span>
        </div>

        <ul className="mt-3 divide-y divide-slate-800/80">
          {strategies.map((item) => (
            <li key={item.name} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <div className="text-slate-200">{item.name}</div>
                {item.detail && (
                  <div className="truncate font-mono text-[11px] text-slate-400">
                    {item.detail}
                  </div>
                )}
              </div>
              <span
                className={`shrink-0 text-xs font-semibold ${
                  item.status === 'Strong Match'
                    ? 'text-emerald-400'
                    : item.status === 'Confirmed'
                    ? 'text-sky-400'
                    : 'text-slate-400'
                }`}
              >
                {item.status}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Recent Signals Feed */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-white">Recent Signals</h2>
          <button
            type="button"
            onClick={onViewAllHistory}
            className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            View All
          </button>
        </div>

        {recentSignals.length === 0 ? (
          <p className="mt-4 text-xs text-slate-400">
            No signals generated yet. Click Start Bot to run your first market scan.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-800/80">
            {recentSignals.slice(0, 5).map((sig) => (
              <li key={sig.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div>
                  <div className="font-mono font-semibold text-white">
                    {sig.symbol}{' '}
                    <span className="font-sans font-normal text-slate-400">
                      ({sig.market.toUpperCase()})
                    </span>
                  </div>
                  <div className="mt-0.5 text-slate-400 tabular-nums">
                    {sig.timeframe} · {sig.strength}% · {formatTime(sig.entryTime || sig.createdAt)}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`inline-flex items-center gap-0.5 font-semibold ${
                      sig.direction === 'CALL' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {sig.direction === 'CALL' ? (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {sig.direction === 'CALL' ? 'UP' : 'DOWN'}
                  </span>

                  <span
                    className={`font-mono font-semibold ${
                      sig.outcome === 'WIN'
                        ? 'text-emerald-400'
                        : sig.outcome === 'LOSS'
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {sig.outcome}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
