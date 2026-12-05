import { formatClock24h, type TradingSignal } from './botEngine';
import { parseFixedUtcOffsetMinutes } from './timezone';

export interface DailyTradeRecord {
  dateKey: string;
  displayDate: string;
  dayBadge?: 'Today' | 'Yesterday';
  totalTrades: number;
  wins: number;
  losses: number;
  pending: number;
  winRate: number;
  netPnl: number;
  signals: TradingSignal[];
}

export function formatDateKeyInTimezone(
  input: Date | string = new Date(),
  timeZone?: string
): string {
  const date = input instanceof Date ? input : new Date(input);
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;

  if (timeZone) {
    const fixedOffset = parseFixedUtcOffsetMinutes(timeZone);
    if (fixedOffset !== null) {
      const shifted = new Date(safeDate.getTime() + fixedOffset * 60000);
      const yyyy = shifted.getUTCFullYear();
      const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(shifted.getUTCDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    }

    try {
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const parts = formatter.formatToParts(safeDate);
      const yyyy = parts.find((p) => p.type === 'year')?.value;
      const mm = parts.find((p) => p.type === 'month')?.value;
      const dd = parts.find((p) => p.type === 'day')?.value;
      if (yyyy && mm && dd) {
        return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
      }
    } catch {
      // Fallback to local calendar date
    }
  }

  const yyyy = safeDate.getFullYear();
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0');
  const dd = String(safeDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDisplayDateFromKey(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  try {
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(utcDate);
  } catch {
    return dateKey;
  }
}

export function groupSignalsByDate(
  signals: TradingSignal[],
  timeZone?: string,
  now: Date = new Date()
): DailyTradeRecord[] {
  const todayKey = formatDateKeyInTimezone(now, timeZone);
  const yesterdayDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = formatDateKeyInTimezone(yesterdayDate, timeZone);

  const buckets = new Map<string, TradingSignal[]>();
  for (const sig of signals) {
    const key = formatDateKeyInTimezone(sig.entryTime || sig.createdAt, timeZone);
    const list = buckets.get(key);
    if (list) {
      list.push(sig);
    } else {
      buckets.set(key, [sig]);
    }
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => b.localeCompare(a));

  return sortedKeys.map((dateKey) => {
    const daySignals = [...(buckets.get(dateKey) || [])].sort((a, b) => {
      const tA = Date.parse(a.entryTime || a.createdAt) || 0;
      const tB = Date.parse(b.entryTime || b.createdAt) || 0;
      return tB - tA;
    });

    const wins = daySignals.filter((s) => s.outcome === 'WIN').length;
    const losses = daySignals.filter((s) => s.outcome === 'LOSS').length;
    const pending = daySignals.filter((s) => s.outcome === 'PENDING').length;
    const settled = wins + losses;
    const winRate = settled > 0 ? +((wins / settled) * 100).toFixed(1) : 0;
    const netPnl = +daySignals.reduce((sum, s) => sum + (s.pnlDelta || 0), 0).toFixed(2);

    const dayBadge =
      dateKey === todayKey ? 'Today' : dateKey === yesterdayKey ? 'Yesterday' : undefined;

    return {
      dateKey,
      displayDate: formatDisplayDateFromKey(dateKey),
      dayBadge,
      totalTrades: daySignals.length,
      wins,
      losses,
      pending,
      winRate,
      netPnl,
      signals: daySignals,
    };
  });
}

function escapeCsvField(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function filterSignalsForStatement(
  signals: TradingSignal[],
  dateKey?: string,
  timeZone?: string
): TradingSignal[] {
  const list = dateKey
    ? signals.filter(
        (sig) => formatDateKeyInTimezone(sig.entryTime || sig.createdAt, timeZone) === dateKey
      )
    : signals;
  return [...list].sort((a, b) => {
    const tA = Date.parse(a.entryTime || a.createdAt) || 0;
    const tB = Date.parse(b.entryTime || b.createdAt) || 0;
    return tB - tA;
  });
}

export function buildTradeStatementCsv(
  signals: TradingSignal[],
  options?: { dateKey?: string; timeZone?: string }
): string {
  const timeZone = options?.timeZone;
  const dateKey = options?.dateKey;
  const rows = filterSignalsForStatement(signals, dateKey, timeZone);

  const wins = rows.filter((s) => s.outcome === 'WIN').length;
  const losses = rows.filter((s) => s.outcome === 'LOSS').length;
  const pending = rows.filter((s) => s.outcome === 'PENDING').length;
  const settled = wins + losses;
  const winRate = settled > 0 ? `${((wins / settled) * 100).toFixed(1)}%` : '0.0%';
  const netPnl = rows.reduce((sum, s) => sum + (s.pnlDelta || 0), 0);
  const netPnlLabel = `${netPnl >= 0 ? '+' : '-'}$${Math.abs(netPnl).toFixed(2)}`;
  const periodLabel = dateKey ? formatDisplayDateFromKey(dateKey) : 'All Dates';

  const lines: string[] = [
    ['TAEMRY FLUX — Trade Statement', periodLabel].map(escapeCsvField).join(','),
    ['Total Trades', rows.length, 'Wins', wins, 'Losses', losses, 'Pending', pending, 'Win Rate', winRate, 'Net PnL', netPnlLabel]
      .map(escapeCsvField)
      .join(','),
    '',
    [
      'Date',
      'Time (24h)',
      'Broker',
      'Pair',
      'Market',
      'Direction',
      'Expiry',
      'Strength (%)',
      'Stake ($)',
      'Martingale Step',
      'Outcome',
      'PnL ($)',
      'Entry Price',
    ]
      .map(escapeCsvField)
      .join(','),
  ];

  for (const sig of rows) {
    const ts = sig.entryTime || sig.createdAt;
    const sigDate = formatDateKeyInTimezone(ts, timeZone);
    const sigTime = formatClock24h(new Date(ts), timeZone);
    const brokerName = sig.broker === 'quotex' ? 'Quotex' : 'Pocket Option';
    const pnlVal =
      sig.pnlDelta !== undefined
        ? `${sig.pnlDelta >= 0 ? '+' : '-'}${Math.abs(sig.pnlDelta).toFixed(2)}`
        : '';

    lines.push(
      [
        sigDate,
        sigTime,
        brokerName,
        sig.symbol,
        sig.market.toUpperCase(),
        sig.direction,
        sig.timeframe,
        sig.strength,
        sig.stakeUsed ?? '',
        sig.stepMultiplier ? `${sig.stepMultiplier}x` : '',
        sig.outcome,
        pnlVal,
        sig.entryPrice,
      ]
        .map(escapeCsvField)
        .join(',')
    );
  }

  return lines.join('\r\n');
}

function escapeHtml(value: string | number | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildTradeStatementHtml(
  signals: TradingSignal[],
  options?: { dateKey?: string; timeZone?: string }
): string {
  const timeZone = options?.timeZone;
  const dateKey = options?.dateKey;
  const rows = filterSignalsForStatement(signals, dateKey, timeZone);

  const wins = rows.filter((s) => s.outcome === 'WIN').length;
  const losses = rows.filter((s) => s.outcome === 'LOSS').length;
  const pending = rows.filter((s) => s.outcome === 'PENDING').length;
  const settled = wins + losses;
  const winRate = settled > 0 ? `${((wins / settled) * 100).toFixed(1)}%` : '0.0%';
  const netPnl = rows.reduce((sum, s) => sum + (s.pnlDelta || 0), 0);
  const netPnlLabel = `${netPnl >= 0 ? '+' : '-'}$${Math.abs(netPnl).toFixed(2)}`;
  const periodLabel = dateKey ? formatDisplayDateFromKey(dateKey) : 'All Recorded Dates';

  const rowMarkup = rows
    .map((sig) => {
      const ts = sig.entryTime || sig.createdAt;
      const sigDate = formatDateKeyInTimezone(ts, timeZone);
      const sigTime = formatClock24h(new Date(ts), timeZone);
      const brokerName = sig.broker === 'quotex' ? 'Quotex' : 'Pocket Option';
      const pnlVal =
        sig.pnlDelta !== undefined
          ? `${sig.pnlDelta >= 0 ? '+' : '-'}$${Math.abs(sig.pnlDelta).toFixed(2)}`
          : '—';
      const outcomeClass =
        sig.outcome === 'WIN' ? 'win' : sig.outcome === 'LOSS' ? 'loss' : 'pending';

      return `<tr>
        <td>${escapeHtml(sigDate)}</td>
        <td>${escapeHtml(sigTime)}</td>
        <td>${escapeHtml(brokerName)}</td>
        <td><strong>${escapeHtml(sig.symbol)}</strong> (${escapeHtml(sig.market.toUpperCase())})</td>
        <td>${escapeHtml(sig.direction)}</td>
        <td>${escapeHtml(sig.timeframe)}</td>
        <td>${escapeHtml(sig.strength)}%</td>
        <td>${sig.stakeUsed ? `$${escapeHtml(sig.stakeUsed)} (${escapeHtml(sig.stepMultiplier || 1)}x)` : '—'}</td>
        <td class="${outcomeClass}">${escapeHtml(sig.outcome)}</td>
        <td class="${sig.pnlDelta !== undefined && sig.pnlDelta >= 0 ? 'win' : sig.pnlDelta !== undefined ? 'loss' : ''}">${escapeHtml(pnlVal)}</td>
      </tr>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TAEMRY FLUX — Trade Statement (${escapeHtml(periodLabel)})</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #060d18; color: #e2e8f0; margin: 0; padding: 24px; }
    .sheet { max-width: 960px; margin: 0 auto; background: #0b1628; border: 1px solid #1e293b; border-radius: 12px; padding: 24px; }
    h1 { margin: 0 0 4px; font-size: 20px; color: #ffffff; }
    .sub { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { background: #060d18; border: 1px solid #1e293b; border-radius: 8px; padding: 12px; }
    .label { font-size: 11px; text-transform: uppercase; color: #94a3b8; }
    .val { font-size: 18px; font-weight: 700; margin-top: 4px; color: #ffffff; }
    .win { color: #34d399; font-weight: 600; }
    .loss { color: #fb7185; font-weight: 600; }
    .pending { color: #38bdf8; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #1e293b; }
    th { color: #94a3b8; font-weight: 600; }
  </style>
</head>
<body>
  <div class="sheet">
    <h1>TAEMRY FLUX — Trading Statement</h1>
    <div class="sub">Statement Period: ${escapeHtml(periodLabel)}</div>
    <div class="stats">
      <div class="card"><div class="label">Total Trades</div><div class="val">${rows.length}</div></div>
      <div class="card"><div class="label">Wins</div><div class="val win">${wins}</div></div>
      <div class="card"><div class="label">Losses</div><div class="val loss">${losses}</div></div>
      <div class="card"><div class="label">Pending</div><div class="val">${pending}</div></div>
      <div class="card"><div class="label">Win Rate</div><div class="val">${escapeHtml(winRate)}</div></div>
      <div class="card"><div class="label">Net PnL</div><div class="val ${netPnl >= 0 ? 'win' : 'loss'}">${escapeHtml(netPnlLabel)}</div></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Time</th>
          <th>Broker</th>
          <th>Pair</th>
          <th>Dir</th>
          <th>Expiry</th>
          <th>Strength</th>
          <th>Stake</th>
          <th>Outcome</th>
          <th>PnL</th>
        </tr>
      </thead>
      <tbody>
        ${rowMarkup}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

export function triggerStatementDownload(params: {
  content: string;
  filename: string;
  mimeType: string;
}): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  try {
    const blob = new Blob([params.content], { type: params.mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = params.filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
