import React, { useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  CalendarDays,
  Download,
  FileText,
} from 'lucide-react';
import { formatClock24h, type SignalOutcome, type TradingSignal } from '../lib/botEngine';
import {
  buildTradeStatementCsv,
  buildTradeStatementHtml,
  formatDateKeyInTimezone,
  groupSignalsByDate,
  triggerStatementDownload,
} from '../lib/tradeStatement';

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
  const [selectedDateKey, setSelectedDateKey] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  const dailyRecords = useMemo(
    () => groupSignalsByDate(signals, timeZone),
    [signals, timeZone]
  );

  const activeDateKey =
    selectedDateKey !== 'ALL' && !dailyRecords.some((d) => d.dateKey === selectedDateKey)
      ? 'ALL'
      : selectedDateKey;

  const filtered = signals.filter((sig) => {
    const matchesFilter = filter === 'ALL' || sig.outcome === filter;
    const matchesDate =
      activeDateKey === 'ALL' ||
      formatDateKeyInTimezone(sig.entryTime || sig.createdAt, timeZone) === activeDateKey;
    const matchesQuery =
      !query.trim() ||
      sig.symbol.toLowerCase().includes(query.trim().toLowerCase()) ||
      sig.broker.toLowerCase().includes(query.trim().toLowerCase());
    return matchesFilter && matchesDate && matchesQuery;
  });

  const handleDownloadStatement = (
    format: 'csv' | 'html',
    targetDateKey?: string
  ) => {
    const scopedDateKey = targetDateKey && targetDateKey !== 'ALL' ? targetDateKey : undefined;
    const suffix = scopedDateKey || 'all-dates';
    if (format === 'csv') {
      const csv = buildTradeStatementCsv(signals, {
        dateKey: scopedDateKey,
        timeZone,
      });
      const filename = `taemry-flux-statement-${suffix}.csv`;
      const ok = triggerStatementDownload({
        content: `\uFEFF${csv}`,
        filename,
        mimeType: 'text/csv;charset=utf-8;',
      });
      setDownloadNote(
        ok
          ? `Downloaded CSV statement (${filename}).`
          : 'Unable to download statement in this browser.'
      );
      return;
    }

    const html = buildTradeStatementHtml(signals, {
      dateKey: scopedDateKey,
      timeZone,
    });
    const filename = `taemry-flux-statement-${suffix}.html`;
    const ok = triggerStatementDownload({
      content: html,
      filename,
      mimeType: 'text/html;charset=utf-8;',
    });
    setDownloadNote(
      ok
        ? `Downloaded HTML statement (${filename}).`
        : 'Unable to download statement in this browser.'
    );
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold text-white">Signal &amp; Trade History</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Daily saved trading records with Win/Loss breakdown and downloadable trade statements.
          </p>
        </div>

        {signals.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="download-statement-csv"
              onClick={() =>
                handleDownloadStatement(
                  'csv',
                  activeDateKey !== 'ALL' ? activeDateKey : undefined
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {activeDateKey !== 'ALL'
                  ? `Download ${activeDateKey} Statement`
                  : 'Download Statement (CSV)'}
              </span>
            </button>

            <button
              type="button"
              data-testid="download-statement-html"
              onClick={() =>
                handleDownloadStatement(
                  'html',
                  activeDateKey !== 'ALL' ? activeDateKey : undefined
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/50 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>HTML Report</span>
            </button>

            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear History</span>
            </button>
          </div>
        )}
      </div>

      {downloadNote && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300"
        >
          {downloadNote}
        </div>
      )}

      {/* Daily Saved Trading Records (By Date) */}
      {dailyRecords.length > 0 && (
        <div className="mt-5" data-testid="daily-records-section">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <CalendarDays className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Daily Trade Records ({dailyRecords.length} {dailyRecords.length === 1 ? 'Day' : 'Days'})</span>
            </div>

            {activeDateKey !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedDateKey('ALL')}
                className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                Show All Dates
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dailyRecords.map((day) => {
              const isSelected = activeDateKey === day.dateKey;
              return (
                <div
                  key={day.dateKey}
                  data-testid={`daily-record-${day.dateKey}`}
                  className={`rounded-lg border p-3.5 transition-colors ${
                    isSelected
                      ? 'border-sky-500/70 bg-sky-500/10'
                      : 'border-slate-800 bg-[#060d18]/90 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDateKey((prev) => (prev === day.dateKey ? 'ALL' : day.dateKey))
                      }
                      className="text-left focus-visible:outline-2 focus-visible:outline-sky-400 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm font-bold text-white">
                          {day.displayDate}
                        </span>
                        {day.dayBadge && (
                          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            {day.dayBadge}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {day.dateKey}
                      </div>
                    </button>

                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        day.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {day.netPnl >= 0 ? '+' : '-'}${Math.abs(day.netPnl).toFixed(2)}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-slate-800/80 pt-2.5 text-center font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-slate-400">Trades</div>
                      <div className="font-bold text-white">{day.totalTrades}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Win</div>
                      <div className="font-bold text-emerald-400">{day.wins}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Loss</div>
                      <div className="font-bold text-rose-400">{day.losses}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Rate</div>
                      <div className="font-bold text-sky-300">{day.winRate}%</div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedDateKey((prev) => (prev === day.dateKey ? 'ALL' : day.dateKey))
                      }
                      className="text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                    >
                      {isSelected ? 'Showing Trades' : 'View Trades'}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`download-day-csv-${day.dateKey}`}
                        onClick={() => handleDownloadStatement('csv', day.dateKey)}
                        className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>Statement</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`download-day-html-${day.dateKey}`}
                        onClick={() => handleDownloadStatement('html', day.dateKey)}
                        aria-label={`Download HTML report for ${day.displayDate}`}
                        className="inline-flex items-center rounded border border-slate-700 bg-[#0b1628] px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
                      >
                        HTML
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
                <th className="py-2.5 pr-4 font-medium">Pair &amp; Date</th>
                <th className="py-2.5 px-3 font-medium">Direction</th>
                <th className="py-2.5 px-3 font-medium">Expiry</th>
                <th className="py-2.5 px-3 font-medium text-right">Strength</th>
                <th className="py-2.5 px-3 font-medium text-right">Stake / Step</th>
                <th className="py-2.5 px-3 font-medium text-right">PnL</th>
                <th className="py-2.5 pl-3 font-medium text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((sig) => {
                const ts = sig.entryTime || sig.createdAt;
                const dateStr = formatDateKeyInTimezone(ts, timeZone);
                const clockStr = formatClock24h(new Date(ts), timeZone);
                return (
                  <tr key={sig.id} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-4">
                      <div className="font-mono font-semibold text-white">{sig.symbol}</div>
                      <div className="text-slate-400 tabular-nums">
                        {dateStr} · {clockStr} · {sig.market.toUpperCase()}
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
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
