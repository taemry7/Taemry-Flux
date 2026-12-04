import React from 'react';
import { RotateCcw } from 'lucide-react';
import { MULTIPLIERS, calculateStake } from '../lib/botEngine';

interface MartingalePanelProps {
  baseStake: number;
  onChangeBaseStake: (stake: number) => void;
  stepIndex: number;
  netPnl: number;
  lastLog: string;
  onResetCycle: () => void;
}

export const MartingalePanel: React.FC<MartingalePanelProps> = ({
  baseStake,
  onChangeBaseStake,
  stepIndex,
  netPnl,
  lastLog,
  onResetCycle,
}) => {
  const currentMultiplier = MULTIPLIERS[stepIndex] ?? 1;
  const nextStake = calculateStake(baseStake, stepIndex);
  const isPositive = netPnl >= 0;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-white">Martingale Risk Engine</h2>
          <p className="text-xs text-slate-400">Automatic 1x · 2x · 4x · 8x progression on trade expiry</p>
        </div>
        <button
          type="button"
          onClick={onResetCycle}
          aria-label="Reset Martingale cycle"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* 4-Step Multiplier Track */}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {MULTIPLIERS.map((mult, idx) => {
          const isCurrent = idx === stepIndex;
          const stakeAtStep = calculateStake(baseStake, idx);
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
              <div className="mt-0.5 font-mono text-xs tabular-nums">${stakeAtStep}</div>
            </div>
          );
        })}
      </div>

      {/* Base Stake + Live Telemetry */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
        <div>
          <label htmlFor="base-stake-input" className="block text-xs font-medium text-slate-400 mb-1.5">
            Base Stake ($)
          </label>
          <input
            id="base-stake-input"
            type="number"
            min={1}
            step={1}
            value={baseStake}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              onChangeBaseStake(Number.isFinite(parsed) && parsed >= 1 ? parsed : 1);
            }}
            className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2 font-mono text-sm font-semibold tabular-nums text-white focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="border-t border-slate-800/80 pt-3 sm:border-t-0 sm:pt-0">
          <span className="block text-xs text-slate-400">Next Stake ({currentMultiplier}x)</span>
          <span
            data-testid="next-stake-value"
            className="mt-1 block font-mono text-xl font-bold tabular-nums text-white"
          >
            ${nextStake.toFixed(2)}
          </span>
        </div>

        <div className="border-t border-slate-800/80 pt-3 sm:border-t-0 sm:pt-0">
          <span className="block text-xs text-slate-400">Session Net PnL</span>
          <span
            data-testid="net-pnl-value"
            className={`mt-1 block font-mono text-xl font-bold tabular-nums ${
              isPositive ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {isPositive ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Automatic Win/Loss Settlement Status */}
      <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2.5">
        <p role="status" aria-live="polite" className="font-mono text-xs text-slate-300 truncate">
          {lastLog}
        </p>
        <span
          data-testid="auto-outcome-status"
          className="shrink-0 font-mono text-[11px] font-semibold text-emerald-400"
        >
          Auto WIN / LOSS
        </span>
      </div>
    </section>
  );
};
