import React, { useState } from 'react';
import { Search, Trash2, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { formatClock24h, type SignalOutcome, type TradingSignal } from '../lib/botEngine';

interface HistoryViewProps {
  signals: TradingSignal[];
  timeZone?: string;
  onClearHistory: () => void;
  onGoToDashboard: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  signals,
  timeZone,
  onClearHistory,
  onGoToDashboard,
}) => {
  const [filter, setFilter] = useState<'ALL' | SignalOutcome>('ALL');
  const [query, setQuery] = useState('');

  const filtered = signals.filter((sig) => {
    const matchesFilter = filter === 'ALL' || sig.outcome === filter;
    const matchesQuery =
      !query.trim() ||
      sig.symbol.toLowerCase().includes(query.trim().toLowerCase()) ||
      sig.broker.toLowerCase().includes(query.trim().toLowerCase());
    return matchesFilter && matchesQuery;
  });

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white">Signal &amp; Trade History</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Track generated bot signals, Martingale stake steps, and realized outcomes.
          </p>
        </div>

        {signals.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {/* Filters & Search */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filter signal outcomes" className="inline-flex gap-1 rounded-lg border border-slate-800 bg-[#060d18] p-1">
          {(['ALL', 'WIN', 'LOSS', 'PENDING'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === status
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {status === 'ALL' ? 'All' : status}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search pair or broker"
            placeholder="Search pair (e.g. EUR/USD)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Ledger Table / Empty State */}
      {filtered.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-slate-800 bg-[#060d18]/60 px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-300">
            {signals.length === 0
              ? 'No trading signals logged yet.'
              : 'No signals match your current filter.'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {signals.length === 0
              ? 'Start the bot on the Dashboard to generate signals and record Martingale results.'
              : 'Try clearing the search query or selecting All.'}
          </p>
          {signals.length === 0 && (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 cursor-pointer"
            >
              Go to Dashboard
            </button>
          )}
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Pair</th>
                <th className="py-2.5 px-3 font-medium">Direction</th>
                <th className="py-2.5 px-3 font-medium">Expiry</th>
                <th className="py-2.5 px-3 font-medium text-right">Strength</th>
                <th className="py-2.5 px-3 font-medium text-right">Stake / Step</th>
                <th className="py-2.5 px-3 font-medium text-right">PnL</th>
                <th className="py-2.5 pl-3 font-medium text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((sig) => (
                <tr key={sig.id} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-4">
                    <div className="font-mono font-semibold text-white">{sig.symbol}</div>
                    <div className="text-slate-400 tabular-nums">
                      {sig.market.toUpperCase()} · {formatClock24h(new Date(sig.entryTime || sig.createdAt), timeZone)}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        sig.direction === 'CALL' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {sig.direction === 'CALL' ? (
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {sig.direction}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-300">{sig.timeframe}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-sky-300">
                    {sig.strength}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                    {sig.stakeUsed ? `$${sig.stakeUsed} (${sig.stepMultiplier || 1}x)` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {sig.pnlDelta !== undefined ? (
                      <span className={sig.pnlDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {sig.pnlDelta >= 0 ? '+' : '-'}${Math.abs(sig.pnlDelta).toFixed(2)}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <span
                      className={`font-mono font-semibold ${
                        sig.outcome === 'WIN'
                          ? 'text-emerald-400'
                          : sig.outcome === 'LOSS'
                          ? 'text-rose-400'
                          : 'text-sky-300'
                      }`}
                    >
                      {sig.outcome}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
