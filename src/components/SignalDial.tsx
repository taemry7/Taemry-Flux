import React from 'react';
import { Play, ArrowUpRight, ArrowDownRight, Lock, CheckCircle2, XCircle, ShieldCheck } from 'lucide-react';
import {
  formatClock24h,
  type BrokerId,
  type MarketPair,
  type TimeframeOption,
  type TradingSignal,
} from '../lib/botEngine';

interface SignalDialProps {
  broker: BrokerId;
  onChangeBroker: (broker: BrokerId) => void;
  pairs: MarketPair[];
  selectedPairId: string;
  onChangePair: (pairId: string) => void;
  timeframes: TimeframeOption[];
  selectedTimeframe: string;
  onChangeTimeframe: (label: string) => void;
  liveClock24h: string;
  isScanning: boolean;
  activeSignal: TradingSignal | null;
  secondsLeft: number;
  liveQuote: string | null;
  apiExecutionLog: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  requiresVipUnlock: boolean;
  onOpenVerify: () => void;
  onGenerateSignal: () => void;
}

export const SignalDial: React.FC<SignalDialProps> = ({
  broker,
  onChangeBroker,
  pairs,
  selectedPairId,
  onChangePair,
  timeframes,
  selectedTimeframe,
  onChangeTimeframe,
  liveClock24h,
  isScanning,
  activeSignal,
  secondsLeft,
  liveQuote,
  apiExecutionLog,
  verifiedUid,
  verifiedDeposit,
  requiresVipUnlock,
  onOpenVerify,
  onGenerateSignal,
}) => {
  const selectedPair = selectedPairId ? pairs.find((p) => p.id === selectedPairId) : undefined;
  const strength = activeSignal ? activeSignal.strength : 82;
  const duration = activeSignal ? activeSignal.durationSeconds : 60;
  const countdownRatio = activeSignal && duration > 0 ? Math.max(0, Math.min(1, secondsLeft / duration)) : 0;
  const isTradePending = activeSignal?.outcome === 'PENDING';

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - countdownRatio);

  const strengthRadius = 32;
  const strengthCircumference = 2 * Math.PI * strengthRadius;
  const strengthDashOffset = strengthCircumference * (1 - strength / 100);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
      {/* Broker & Mixed OTC + Live Asset Pair Selectors */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="broker-select" className="block text-xs font-medium text-slate-400 mb-1.5">
            Broker Platform
          </label>
          <select
            id="broker-select"
            value={broker}
            onChange={(e) => onChangeBroker(e.target.value as BrokerId)}
            className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2.5 text-sm font-medium text-white focus:border-sky-500 focus:outline-none"
          >
            <option value="pocket_option">Pocket Option</option>
            <option value="quotex">Quotex</option>
          </select>
        </div>

        <div>
          <label htmlFor="pair-select" className="block text-xs font-medium text-slate-400 mb-1.5">
            Asset Pair (OTC &amp; LIVE)
          </label>
          <select
            id="pair-select"
            value=""
            onChange={(e) => onChangePair(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2.5 text-sm font-medium text-white focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-4">
        <span className="block text-xs font-medium text-slate-400 mb-1.5">Expiration Timeframe</span>
        <div role="group" aria-label="Timeframe" className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
          {timeframes.map((tf) => {
            const active = tf.label === selectedTimeframe;
            return (
              <button
                key={tf.label}
                type="button"
                onClick={() => onChangeTimeframe(tf.label)}
                className={`rounded-lg px-3.5 py-2 text-xs font-mono font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/50'
                    : 'bg-[#060d18] text-slate-400 border border-slate-800 hover:text-slate-200'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Central Signal Engine Focal Anchor */}
      <div className="mt-6 border-t border-slate-800/80 pt-6">
        <div className="flex flex-col items-center text-center">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <svg className="h-44 w-44 -rotate-90" viewBox="0 0 140 140" aria-hidden="true">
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
                  isScanning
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

            <div className="absolute inset-0 flex flex-col items-center justify-center px-5">
              {isScanning ? (
                <>
                  <span className="text-xs font-medium text-sky-300">Scanning</span>
                  <span className="mt-1 font-mono text-lg font-bold text-white">...</span>
                </>
              ) : activeSignal ? (
                <>
                  <span className="text-[11px] font-medium text-slate-400">
                    {activeSignal.symbol} ({activeSignal.market.toUpperCase()})
                  </span>
                  <div
                    className={`mt-0.5 flex items-center gap-1 font-display text-2xl font-bold ${
                      activeSignal.direction === 'CALL' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {activeSignal.direction === 'CALL' ? (
                      <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span>{activeSignal.direction}</span>
                  </div>
                  <span className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-300">
                    {activeSignal.entryPrice} · {formatClock24h(new Date(activeSignal.createdAt))}
                  </span>
                  {liveQuote && (
                    <span className="font-mono text-[11px] tabular-nums text-sky-300">
                      Now {liveQuote}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="text-xs font-medium text-slate-400">Standby</span>
                  <span className="mt-1 font-display text-base font-semibold text-white">
                    {selectedPair ? selectedPair.symbol : 'Auto Scan'}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-400">
                    {verifiedUid ? 'VIP Unlimited' : 'Live Signal Ready'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Metrics Row below Dial: 24h Live Time, Time Left, Pair/Expiry, Strength */}
          <div className="mt-5 grid w-full grid-cols-2 sm:grid-cols-4 items-center gap-3 border-y border-slate-800/80 py-4">
            <div className="flex flex-col items-center">
              <span className="text-xs text-slate-400">Live Time (24h)</span>
              <span
                data-testid="live-clock-24h"
                className="mt-1 font-mono text-lg font-bold tabular-nums text-sky-300"
              >
                {liveClock24h}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-xs text-slate-400">Time Left</span>
              <span className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
                {formatTimer(secondsLeft)}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-xs text-slate-400">Pair · Expiry</span>
              <span className="mt-1 text-sm font-semibold text-white tabular-nums">
                {activeSignal
                  ? `${activeSignal.symbol} · ${activeSignal.timeframe}`
                  : selectedPair
                  ? `${selectedPair.symbol} · ${selectedTimeframe}`
                  : `Auto · ${selectedTimeframe}`}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <div className="relative flex h-12 w-12 items-center justify-center">
                <svg className="h-12 w-12 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
                  <circle cx="40" cy="40" r={strengthRadius} fill="none" stroke="#162235" strokeWidth="6" />
                  <circle
                    cx="40"
                    cy="40"
                    r={strengthRadius}
                    fill="none"
                    stroke="#0ea5e9"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={strengthCircumference}
                    strokeDashoffset={strengthDashOffset}
                  />
                </svg>
                <span className="absolute font-mono text-xs font-bold tabular-nums text-sky-300">
                  {strength}%
                </span>
              </div>
              <span className="mt-1 text-xs text-slate-400">Strength</span>
            </div>
          </div>

          {/* VIP Status / Unlock VIP Gate */}
          {verifiedUid ? (
            <div className="mt-4 flex w-full flex-col gap-1 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>VIP Unlimited Signals Active</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {broker === 'pocket_option' ? 'Pocket Option' : 'Quotex'} · {verifiedUid} (${verifiedDeposit})
              </span>
            </div>
          ) : requiresVipUnlock ? (
            <div
              data-testid="vip-unlock-gate"
              className="mt-5 w-full rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-center"
            >
              <p className="font-display text-sm font-bold text-amber-300">
                VIP Verification Required
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Verify your broker referral UID ($50+ deposit) to unlock unlimited VIP signals.
              </p>
              <button
                type="button"
                onClick={onOpenVerify}
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Unlock VIP</span>
              </button>
            </div>
          ) : null}

          {/* Primary Start Bot CTA */}
          {!requiresVipUnlock && (
            <button
              type="button"
              disabled={isScanning || isTradePending}
              onClick={onGenerateSignal}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>
                {isScanning
                  ? 'Scanning Market Indicators...'
                  : isTradePending
                  ? `Trade Running (${formatTimer(secondsLeft)}) · Auto-Settle...`
                  : verifiedUid
                  ? activeSignal
                    ? 'Generate Next Signal (VIP Unlimited)'
                    : 'Start Bot · VIP Unlimited'
                  : activeSignal
                  ? 'Generate Next Live Signal'
                  : 'Start Bot'}
              </span>
            </button>
          )}

          {/* Automatic Settlement Status / Notification */}
          {activeSignal && activeSignal.outcome !== 'PENDING' && (
            <div
              data-testid="auto-settlement-notice"
              role="status"
              aria-live="polite"
              className={`mt-3 flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                activeSignal.outcome === 'WIN'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {activeSignal.outcome === 'WIN' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  Auto-Settled {activeSignal.outcome} ({activeSignal.stepMultiplier || 1}x)
                </span>
              </span>
              <span className="font-mono tabular-nums">
                {activeSignal.pnlDelta !== undefined
                  ? `${activeSignal.pnlDelta >= 0 ? '+' : '-'}$${Math.abs(activeSignal.pnlDelta).toFixed(2)}`
                  : ''}
              </span>
            </div>
          )}

          {apiExecutionLog && !requiresVipUnlock && (
            <p className="mt-3 w-full rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2 text-left font-mono text-[11px] text-slate-300">
              {apiExecutionLog}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
