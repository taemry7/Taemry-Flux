import React from 'react';
import { computeAnalytics, MULTIPLIERS, type TradingSignal } from '../lib/botEngine';

interface AnalyticsViewProps {
  signals: TradingSignal[];
  netPnl: number;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ signals, netPnl }) => {
  const stats = computeAnalytics(signals);
  const points = stats.equityPoints;

  const peakVal = Math.max(...points, 0);
  const minVal = Math.min(...points, 0);
  const maxVal = Math.max(...points, 10);
  const range = Math.max(maxVal - minVal, 1);

  const width = 640;
  const height = 180;
  const pad = 16;

  const pointNodes = points.map((val, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : pad + (idx / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - minVal) / range) * (height - pad * 2);
    return { x, y, val };
  });
  const coords = pointNodes.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);

  const maxStepCount = Math.max(...Object.values(stats.stepDistribution), 1);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-4">
          <span className="text-xs text-slate-400">Win Rate</span>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
            {stats.winRate}%
          </div>
          <span className="mt-0.5 block text-xs text-slate-400 tabular-nums">
            {stats.wins}W / {stats.losses}L settled
          </span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-4">
          <span className="text-xs text-slate-400">Net PnL</span>
          <div
            className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
              netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}
          </div>
          <span className="mt-0.5 block text-xs text-slate-400">Session cumulative</span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-4">
          <span className="text-xs text-slate-400">Total Signals</span>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
            {stats.totalSignals}
          </div>
          <span className="mt-0.5 block text-xs text-slate-400 tabular-nums">
            {stats.pending} pending
          </span>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-4">
          <span className="text-xs text-slate-400">Top Pair</span>
          <div className="mt-1 font-mono text-lg font-bold text-sky-300 truncate">
            {stats.bestPair}
          </div>
          <span className="mt-0.5 block text-xs text-slate-400">Highest winning count</span>
        </div>
      </div>

      {/* Equity Curve + Martingale Distribution */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">Equity Curve</h2>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {stats.settledTrades} settled {stats.settledTrades === 1 ? 'trade' : 'trades'}
            </span>
          </div>

          {stats.settledTrades === 0 ? (
            <div className="mt-6 flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#060d18]/60 text-xs text-slate-400">
              Complete live bot signals to plot your cumulative equity curve.
            </div>
          ) : (
            <div className="mt-4 overflow-hidden rounded-lg border border-slate-800/80 bg-[#060d18] p-3">
              <div className="mb-1 flex items-center justify-between font-mono text-[11px] tabular-nums text-slate-400">
                <span>Peak: +${peakVal.toFixed(2)}</span>
                <span>Current: {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}</span>
              </div>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-44 w-full"
                role="img"
                aria-label="Cumulative equity curve chart"
              >
                <line
                  x1={pad}
                  y1={height - pad - ((0 - minVal) / range) * (height - pad * 2)}
                  x2={width - pad}
                  y2={height - pad - ((0 - minVal) / range) * (height - pad * 2)}
                  stroke="#334155"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <polyline
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={coords.join(' ')}
                />
                {pointNodes.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={pt.x}
                    cy={pt.y}
                    r="4"
                    fill={pt.val >= 0 ? '#10b981' : '#f43f5e'}
                    stroke="#060d18"
                    strokeWidth="1.5"
                  />
                ))}
              </svg>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
          <h2 className="font-display text-base font-bold text-white">Martingale Step Usage</h2>
          <p className="mt-0.5 text-xs text-slate-400">Trades settled per recovery multiplier</p>

          <div className="mt-5 space-y-4">
            {MULTIPLIERS.map((mult) => {
              const count = stats.stepDistribution[mult] || 0;
              const pct = Math.round((count / maxStepCount) * 100);
              return (
                <div key={mult}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-white">{mult}x Stake</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {count} {count === 1 ? 'trade' : 'trades'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#060d18]">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-300"
                      style={{ width: `${count > 0 ? Math.max(8, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
