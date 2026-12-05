import React, { useEffect, useRef, useState } from 'react';
import { Play, ArrowUpRight, ArrowDownRight, TrendingUp, TrendingDown, Bell, BellRing } from 'lucide-react';
import {
  formatClock24h,
  type AssetCategory,
  type AutoScanRotationState,
  type BrokerId,
  type MarketPair,
  type TimeframeOption,
  type TradingSignal,
} from '../lib/botEngine';

const CATEGORY_ORDER: AssetCategory[] = [
  'Currencies',
  'Cryptocurrency',
  'Commodities',
  'Stocks',
  'Indices',
];

interface SignalDialProps {
  broker: BrokerId;
  availableBrokers: BrokerId[];
  isBrokerLocked: boolean;
  onChangeBroker: (broker: BrokerId) => void;
  pairs: MarketPair[];
  selectedPairId: string;
  onChangePair: (pairId: string) => void;
  timeframes: TimeframeOption[];
  selectedTimeframe: string;
  onChangeTimeframe: (label: string) => void;
  liveClock24h: string;
  timeZone?: string;
  utcOffsetLabel?: string;
  timezoneLabel?: string;
  isScanning: boolean;
  activeSignal: TradingSignal | null;
  entryWaitSeconds?: number;
  entryTotalWaitSeconds?: number;
  secondsLeft: number;
  liveQuote: string | null;
  apiExecutionLog: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  requiresVipUnlock: boolean;
  autoScanState?: AutoScanRotationState;
  isNotifSignalsActive?: boolean;
  notifStatusNote?: string | null;
  onToggleNotifSignals?: () => void;
  onSendSignalNotification?: () => void;
  onOpenVerify: () => void;
  onGenerateSignal: () => void;
}

export const SignalDial: React.FC<SignalDialProps> = ({
  broker,
  availableBrokers,
  isBrokerLocked,
  onChangeBroker,
  pairs,
  selectedPairId,
  onChangePair,
  timeframes,
  selectedTimeframe,
  onChangeTimeframe,
  liveClock24h,
  timeZone,
  utcOffsetLabel,
  timezoneLabel,
  isScanning,
  activeSignal,
  entryWaitSeconds = 0,
  entryTotalWaitSeconds = 1,
  secondsLeft,
  liveQuote,
  apiExecutionLog,
  verifiedUid,
  requiresVipUnlock,
  autoScanState,
  isNotifSignalsActive = false,
  notifStatusNote,
  onToggleNotifSignals,
  onSendSignalNotification,
  onOpenVerify,
  onGenerateSignal,
}) => {
  const activePairs = pairs.filter((p) => p.available !== false && p.payout > 0);
  const selectedPair = selectedPairId ? pairs.find((p) => p.id === selectedPairId) : undefined;
  const hasActivePair = activePairs.length > 0;
  const isTradePending = activeSignal?.outcome === 'PENDING';
  const isSecondsTimeframe = Boolean(activeSignal && activeSignal.durationSeconds < 60);
  const isWaitingForEntry = Boolean(
    isTradePending && !isSecondsTimeframe && entryWaitSeconds > 0
  );
  const duration = activeSignal ? activeSignal.durationSeconds : 60;
  const countdownRatio = !activeSignal
    ? 0
    : isWaitingForEntry
    ? Math.max(0, Math.min(1, entryWaitSeconds / Math.max(1, entryTotalWaitSeconds)))
    : duration > 0
    ? Math.max(0, Math.min(1, secondsLeft / duration))
    : 0;
  const scheduledEntryClock = activeSignal
    ? formatClock24h(new Date(activeSignal.entryTime || activeSignal.createdAt), timeZone)
    : null;

  const [showTradeFlash, setShowTradeFlash] = useState(false);
  const flashTimerRef = useRef<number | null>(null);
  const prevSignalIdRef = useRef<string | null>(null);
  const prevWaitingRef = useRef<boolean>(false);

  useEffect(() => {
    const triggerFlash = () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      setShowTradeFlash(true);
      flashTimerRef.current = window.setTimeout(() => {
        setShowTradeFlash(false);
        flashTimerRef.current = null;
      }, 1400);
    };

    if (!activeSignal || activeSignal.outcome !== 'PENDING') {
      prevSignalIdRef.current = activeSignal?.id ?? null;
      prevWaitingRef.current = false;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setShowTradeFlash(false);
      return;
    }

    const isNewPendingSignal = prevSignalIdRef.current !== activeSignal.id;
    const justStartedAtEntry =
      prevSignalIdRef.current === activeSignal.id &&
      prevWaitingRef.current &&
      !isWaitingForEntry;

    prevSignalIdRef.current = activeSignal.id;
    prevWaitingRef.current = isWaitingForEntry;

    if (isNewPendingSignal || justStartedAtEntry) {
      triggerFlash();
    }
  }, [activeSignal, isWaitingForEntry]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const formatTimer = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const radius = 62;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - countdownRatio);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
      {activeSignal && showTradeFlash && (
        <div
          data-testid="fullscreen-trade-flash"
          role="status"
          aria-live="assertive"
          className={`trade-backdrop-flash perspective-3d-scene pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center backdrop-blur-[2px] ${
            activeSignal.direction === 'CALL'
              ? 'bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.28)_0%,rgba(6,13,24,0.48)_72%)]'
              : 'bg-[radial-gradient(circle_at_center,rgba(244,63,94,0.28)_0%,rgba(6,13,24,0.48)_72%)]'
          }`}
        >
          <div className="trade-screen-flash-3d flex flex-col items-center">
            <div
              className={`flex h-28 w-28 sm:h-36 sm:w-36 items-center justify-center rounded-full border-4 bg-gradient-to-b ${
                activeSignal.direction === 'CALL'
                  ? 'border-emerald-300 from-emerald-400/35 to-emerald-900/75 text-emerald-200 shadow-[0_12px_0_#047857,0_26px_50px_rgba(16,185,129,0.6)]'
                  : 'border-rose-300 from-rose-400/35 to-rose-900/75 text-rose-200 shadow-[0_12px_0_#be123c,0_26px_50px_rgba(244,63,94,0.6)]'
              }`}
            >
              {activeSignal.direction === 'CALL' ? (
                <TrendingUp className="h-16 w-16 sm:h-20 sm:w-20 drop-shadow-lg" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-16 w-16 sm:h-20 sm:w-20 drop-shadow-lg" aria-hidden="true" />
              )}
            </div>
            <div
              className={`mt-6 font-display text-6xl sm:text-8xl font-black tracking-widest ${
                activeSignal.direction === 'CALL'
                  ? 'text-emerald-300 text-3d-buy'
                  : 'text-rose-300 text-3d-sell'
              }`}
            >
              {activeSignal.direction === 'CALL' ? 'BUY' : 'SELL'}
            </div>
            <div className="place-3d-plaque mt-5 rounded-xl border border-sky-400/40 bg-gradient-to-b from-slate-800/95 to-[#060d18] px-5 py-2 font-mono text-sm sm:text-lg font-bold text-white">
              {activeSignal.symbol} ({activeSignal.market.toUpperCase()}) ·{' '}
              {isSecondsTimeframe ? activeSignal.timeframe : `Place at ${scheduledEntryClock}`}
            </div>
          </div>
        </div>
      )}
      {/* Combined Broker, Asset Pair & Expiration Timeframe Dropdown Controls */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="broker-select" className="block text-xs font-medium text-slate-400 mb-1.5">
            Platform
          </label>
          <select
            id="broker-select"
            value={broker}
            disabled={isBrokerLocked}
            onChange={(e) => onChangeBroker(e.target.value as BrokerId)}
            className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2.5 text-sm font-medium text-white focus:border-sky-500 focus:outline-none disabled:opacity-90 disabled:cursor-not-allowed"
          >
            {availableBrokers.includes('pocket_option') && (
              <option value="pocket_option">Pocket Option</option>
            )}
            {availableBrokers.includes('quotex') && (
              <option value="quotex">Quotex</option>
            )}
          </select>
        </div>

        <div>
          <label htmlFor="pair-select" className="block text-xs font-medium text-slate-400 mb-1.5">
            Asset Pair (OTC &amp; LIVE)
          </label>
          <select
            id="pair-select"
            value={selectedPairId}
            disabled={pairs.length === 0}
            onChange={(e) => onChangePair(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2.5 text-sm font-medium text-white focus:border-sky-500 focus:outline-none disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {pairs.length === 0 ? (
              <option value="">No pairs available for {broker === 'quotex' ? 'Quotex' : 'Pocket Option'} yet</option>
            ) : (
              <>
                <option value="">Auto Scan (Best Live / OTC %)</option>
                {CATEGORY_ORDER.map((category) => {
                  const groupPairs = pairs
                    .filter((p) => p.category === category)
                    .sort((a, b) => {
                      const aScore = a.available !== false && a.payout > 0 ? a.payout : -1;
                      const bScore = b.available !== false && b.payout > 0 ? b.payout : -1;
                      return bScore - aScore;
                    });
                  if (groupPairs.length === 0) return null;
                  return (
                    <optgroup key={category} label={category}>
                      {groupPairs.map((pair) => {
                        const isAvailable = pair.available !== false && pair.payout > 0;
                        const label = `${pair.symbol} (${pair.market.toUpperCase()}) · ${
                          isAvailable ? `+${pair.payout}%` : 'N/A'
                        }`;
                        return (
                          <option key={pair.id} value={pair.id} disabled={!isAvailable}>
                            {label}
                          </option>
                        );
                      })}
                    </optgroup>
                  );
                })}
              </>
            )}
          </select>
        </div>

        <div>
          <label htmlFor="timeframe-select" className="block text-xs font-medium text-slate-400 mb-1.5">
            Expiration Timeframe
          </label>
          <select
            id="timeframe-select"
            value={selectedTimeframe}
            onChange={(e) => onChangeTimeframe(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2.5 text-sm font-medium text-white focus:border-sky-500 focus:outline-none"
          >
            {timeframes.map((tf) => (
              <option key={tf.label} value={tf.label}>
                {tf.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Central Signal Engine Focal Anchor */}
      <div className="mt-6 border-t border-slate-800/80 pt-6">
        <div className="flex flex-col items-center text-center">
          {activeSignal && !isScanning && (
            <span
              data-testid="dial-active-pair"
              className="mb-3 text-base sm:text-lg font-bold tracking-wide text-white"
            >
              {activeSignal.symbol} ({activeSignal.market.toUpperCase()}) · +{activeSignal.payout}%
            </span>
          )}

          <div className="relative flex h-52 w-52 items-center justify-center">
            <svg className="h-52 w-52 -rotate-90" viewBox="0 0 140 140" aria-hidden="true">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#162235"
                strokeWidth="8"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={
                  isScanning || isWaitingForEntry
                    ? '#38bdf8'
                    : activeSignal?.direction === 'CALL'
                    ? '#10b981'
                    : activeSignal?.direction === 'PUT'
                    ? '#ef4444'
                    : '#0ea5e9'
                }
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={activeSignal ? dashOffset : circumference * 0.25}
                className="transition-all duration-300"
              />
            </svg>

            <div className="perspective-3d-dial absolute inset-0 flex flex-col items-center justify-center px-4">
              {isScanning ? (
                <>
                  <span className="text-xs font-medium text-sky-300">Scanning</span>
                  <span className="mt-1 font-mono text-sm font-bold tabular-nums text-white">
                    {liveClock24h}
                  </span>
                </>
              ) : activeSignal && showTradeFlash ? (
                <div
                  data-testid="trade-direction-flash"
                  className="trade-screen-flash-3d flex flex-col items-center justify-center"
                >
                  <div
                    className={`flex h-16 w-16 items-center justify-center rounded-full border-2 bg-gradient-to-b ${
                      activeSignal.direction === 'CALL'
                        ? 'border-emerald-300 from-emerald-400/30 to-emerald-900/70 text-emerald-300 shadow-[0_6px_0_#047857,0_14px_24px_rgba(16,185,129,0.5)]'
                        : 'border-rose-300 from-rose-400/30 to-rose-900/70 text-rose-300 shadow-[0_6px_0_#be123c,0_14px_24px_rgba(244,63,94,0.5)]'
                    }`}
                  >
                    {activeSignal.direction === 'CALL' ? (
                      <TrendingUp className="h-9 w-9" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="h-9 w-9" aria-hidden="true" />
                    )}
                  </div>
                  <span
                    className={`mt-2.5 font-display text-2xl font-black tracking-widest ${
                      activeSignal.direction === 'CALL'
                        ? 'text-emerald-300 text-3d-buy-sm'
                        : 'text-rose-300 text-3d-sell-sm'
                    }`}
                  >
                    {activeSignal.direction === 'CALL' ? 'BUY' : 'SELL'}
                  </span>
                </div>
              ) : activeSignal ? (
                <div key={`${activeSignal.id}-place`} className="place-zoom-settle-3d flex flex-col items-center">
                  <div
                    className={`flex items-center gap-1 font-display text-2xl font-black tracking-wide ${
                      activeSignal.direction === 'CALL'
                        ? 'text-emerald-300 text-3d-buy-sm'
                        : 'text-rose-300 text-3d-sell-sm'
                    }`}
                  >
                    {activeSignal.direction === 'CALL' ? (
                      <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span>{activeSignal.direction}</span>
                  </div>
                  {!isSecondsTimeframe && (
                    <span
                      data-testid="dial-place-time"
                      className="place-3d-plaque mt-2 rounded-lg border border-sky-400/45 bg-gradient-to-b from-sky-500/30 to-blue-950/85 px-3 py-1 font-mono text-sm font-bold tabular-nums text-sky-200"
                    >
                      Place at {scheduledEntryClock}
                    </span>
                  )}
                  {!isSecondsTimeframe && isWaitingForEntry && (
                    <span className="mt-2 font-mono text-[10px] font-semibold tabular-nums text-slate-300">
                      Starts in {formatTimer(entryWaitSeconds)}
                    </span>
                  )}
                </div>
              ) : (
                <>
                  <span className="text-xs font-medium text-slate-400">
                    {!selectedPair && autoScanState?.currentPair
                      ? `Auto Scan · Pair ${autoScanState.slotIndex + 1}/${autoScanState.totalSlots}`
                      : 'Standby'}
                  </span>
                  <span className="mt-1 font-display text-sm font-semibold text-white">
                    {selectedPair
                      ? `${selectedPair.symbol} (${selectedPair.market.toUpperCase()} +${selectedPair.payout}%)`
                      : autoScanState?.currentPair
                      ? `${autoScanState.currentPair.symbol} (${autoScanState.currentPair.market.toUpperCase()} +${autoScanState.currentPair.payout}%)`
                      : 'Auto Scan'}
                  </span>
                  <span
                    data-testid="dial-standby-time"
                    className="mt-1 font-mono text-xs font-semibold tabular-nums text-sky-300"
                  >
                    Time {liveClock24h}
                  </span>
                  <span className="mt-0.5 text-[10px] text-slate-400">
                    {!selectedPair && autoScanState?.currentPair
                      ? `Next pair in ${formatTimer(autoScanState.nextChangeInSeconds)} · 5 pairs / 8m`
                      : utcOffsetLabel
                      ? `${utcOffsetLabel}${timezoneLabel ? ` · ${timezoneLabel.split('(')[0].trim()}` : ''}`
                      : verifiedUid
                      ? 'VIP Unlimited'
                      : 'Live Signal Ready'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Metrics Row below Dial: Live Clock, Time Left, Pair/Expiry */}
          <div className="mt-5 grid w-full grid-cols-1 sm:grid-cols-3 items-center gap-3 border-y border-slate-800/80 py-4">
            <div className="flex flex-col items-center">
              <span className="hidden text-xs text-slate-400">Live Time (24h)</span>
              <span
                data-testid="live-clock-24h"
                className="font-mono text-lg font-bold tabular-nums text-sky-300"
              >
                {liveClock24h}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-xs text-slate-400">
                {isWaitingForEntry ? 'Starts In' : 'Time Left'}
              </span>
              <span className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
                {formatTimer(isWaitingForEntry ? entryWaitSeconds : secondsLeft)}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-xs text-slate-400">Pair · Expiry</span>
              <span className="mt-1 text-sm font-semibold text-white tabular-nums">
                {activeSignal
                  ? `${activeSignal.symbol} (${activeSignal.market.toUpperCase()} +${activeSignal.payout}%) · ${activeSignal.timeframe}`
                  : selectedPair
                  ? `${selectedPair.symbol} (${selectedPair.market.toUpperCase()} +${selectedPair.payout}%) · ${selectedTimeframe}`
                  : autoScanState?.currentPair
                  ? `Auto (${autoScanState.slotIndex + 1}/${autoScanState.totalSlots}) ${autoScanState.currentPair.symbol} · ${selectedTimeframe}`
                  : `Auto · ${selectedTimeframe}`}
              </span>
            </div>
          </div>

          {/* Primary Start Bot CTA */}
          <button
            type="button"
            disabled={isScanning || isTradePending || !hasActivePair}
            onClick={onGenerateSignal}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>
              {!hasActivePair
                ? 'No Asset Pairs Loaded Yet'
                : isScanning
                ? 'Scanning Market Indicators...'
                : isWaitingForEntry
                ? `Place at ${scheduledEntryClock} (Starts in ${formatTimer(entryWaitSeconds)})`
                : isTradePending
                ? `Trade Running (${formatTimer(secondsLeft)})`
                : 'Start Bot'}
            </span>
          </button>

          {activeSignal && (
            <div className="mt-3 w-full rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2 text-left text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-slate-300">
                <span>
                  Entry: <strong className="text-white">{liveQuote || activeSignal.entryPrice}</strong>
                </span>
                <span className="text-sky-300">
                  Confidence: <strong>{activeSignal.strength}%</strong>
                </span>
              </div>
              {activeSignal.patternSummary && (
                <div className="mt-1 truncate text-slate-400">
                  {activeSignal.patternSummary}
                </div>
              )}
              {apiExecutionLog && (
                <div className="mt-1 border-t border-slate-800/80 pt-1 font-mono text-slate-300">
                  {apiExecutionLog}
                </div>
              )}
            </div>
          )}

          {!activeSignal && apiExecutionLog && (
            <p className="mt-3 w-full rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2 text-left font-mono text-[11px] text-slate-300">
              {apiExecutionLog}
            </p>
          )}

          {onToggleNotifSignals && (
            <div
              data-testid="notification-signal-bar"
              className={`mt-3 flex w-full flex-col gap-2 rounded-lg border px-3.5 py-2.5 text-left sm:flex-row sm:items-center sm:justify-between ${
                isNotifSignalsActive
                  ? 'border-emerald-500/35 bg-emerald-500/10'
                  : 'border-slate-800 bg-[#060d18]/90'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {isNotifSignalsActive ? (
                  <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">
                    {isNotifSignalsActive
                      ? 'Notification Signals Active'
                      : 'Get Trade Signals in Notifications'}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {notifStatusNote ||
                      (isNotifSignalsActive
                        ? 'Signals & a "New Signal" button appear in your notification bar.'
                        : 'Enable alerts to view signals & tap "New Signal" right from notifications.')}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {isNotifSignalsActive && onSendSignalNotification && (
                  <button
                    type="button"
                    onClick={onSendSignalNotification}
                    className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                  >
                    Push to Notif Bar
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleNotifSignals}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                    isNotifSignalsActive
                      ? 'border border-slate-700 bg-[#060d18] text-slate-300 hover:text-white'
                      : 'bg-sky-600 text-white hover:bg-sky-500'
                  }`}
                >
                  {isNotifSignalsActive ? 'Turn Off' : 'Enable Notif Signals'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
