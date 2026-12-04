import React from 'react';
import { MULTIPLIERS, type SignalOutcome } from '../lib/botEngine';

interface MartingalePanelProps {
  stepIndex: number;
  tradesPlaced: number;
  tradesWon: number;
  tradesLost: number;
  activeOutcome: SignalOutcome | null;
}

export const MartingalePanel: React.FC<MartingalePanelProps> = ({
  stepIndex,
  tradesPlaced,
  tradesWon,
  tradesLost,
  activeOutcome,
}) => {
  const currentMultiplier = MULTIPLIERS[stepIndex] ?? 1;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
      {/* 4-Step Multiplier Track */}
      <div className="grid grid-cols-4 gap-2">
        {MULTIPLIERS.map((mult, idx) => {
          const isCurrent = idx === stepIndex;
          return (
            <div
              key={mult}
              className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                isCurrent
                  ? 'border-sky-500 bg-sky-500/15 text-white'
                  : 'border-slate-800 bg-[#060d18] text-slate-400'
              }`}
            >
              <div className="font-mono text-xs font-bold">{mult}x</div>
              <div className="mt-0.5 text-[11px] font-medium">Trade</div>
            </div>
          );
        })}
      </div>

      {/* Trade / Trade Placed / Trade Win Telemetry */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-start">
        <div>
          <label
            htmlFor="trade-step-display"
            className="block text-xs font-medium text-slate-400 mb-1.5"
          >
            Trade
          </label>
          <div
            id="trade-step-display"
            className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2 font-mono text-sm font-semibold tabular-nums text-white"
          >
            {currentMultiplier}x Trade
          </div>
        </div>

        <div className="border-t border-slate-800/80 pt-3 sm:border-t-0 sm:pt-0">
          <span className="block text-xs text-slate-400">Trade Placed</span>
          <span
            data-testid="trades-placed-value"
            className="mt-1 block font-mono text-xl font-bold tabular-nums text-white"
          >
            {tradesPlaced}
          </span>
          {activeOutcome === 'PENDING' && (
            <span className="mt-0.5 block text-[11px] font-medium text-sky-400">
              Trade Placed
            </span>
          )}
        </div>

        <div className="border-t border-slate-800/80 pt-3 sm:border-t-0 sm:pt-0">
          <span className="block text-xs text-slate-400">Trade Win</span>
          <span
            data-testid="trades-won-value"
            className="mt-1 block font-mono text-xl font-bold tabular-nums text-emerald-400"
          >
            {tradesWon}
          </span>
          {activeOutcome === 'WIN' ? (
            <span className="mt-0.5 block text-[11px] font-medium text-emerald-400">
              Trade Won
            </span>
          ) : tradesLost > 0 ? (
            <span className="mt-0.5 block text-[11px] font-medium text-rose-400">
              Loss: {tradesLost}
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
};
