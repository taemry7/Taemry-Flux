import React, { useEffect, useState } from 'react';
import { ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { type BrokerId } from '../lib/botEngine';

interface HomePageProps {
  broker: BrokerId;
  verifiedBroker: BrokerId | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  onStartBot: () => void;
  onOpenVerify: () => void;
  onUidVerified: (payload: { token: string; broker: BrokerId; uid: string; deposit: number }) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  broker,
  verifiedBroker,
  verifiedUid,
  verifiedDeposit,
  onStartBot,
  onOpenVerify,
  onUidVerified,
}) => {
  const [selectedBroker, setSelectedBroker] = useState<BrokerId>(verifiedBroker || broker);
  const [uidInput, setUidInput] = useState<string>(verifiedUid || '');
  const [referralAccepted, setReferralAccepted] = useState<boolean>(Boolean(verifiedUid));
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (verifiedUid && verifiedBroker) {
      setSelectedBroker(verifiedBroker);
      setUidInput(verifiedUid);
      setReferralAccepted(true);
    }
  }, [verifiedBroker, verifiedUid]);

  const handleHomeVerifyUid = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!uidInput.trim()) {
      setStatusMsg({ text: 'Please enter your UID first.', ok: false });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/verify-uid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ broker: selectedBroker, uid: uidInput.trim() }),
      });
      const data = await res.json();
      setReferralAccepted(Boolean(data.referralAccepted));

      if (!data.ok || !data.uidVerified) {
        setStatusMsg({
          text: data.message || 'UID verification failed.',
          ok: false,
        });
        return;
      }

      onUidVerified({
        token: data.token || '',
        broker: data.broker,
        uid: data.uid,
        deposit: data.deposit,
      });
      setStatusMsg({ text: data.message, ok: true });
    } catch {
      setStatusMsg({
        text: 'Internet Error — No internet connection. Please check your connection and try again.',
        ok: false,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Direct UID Verification Gateway (Top) + Hero Proposition (Below) */}
      <section className="flex flex-col gap-6 pt-2">
        {/* Direct UID Verification Card */}
        <div
          id="home-uid-verify"
          className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-6 sm:p-7"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white">Enter UID</h2>
              <span className="font-mono text-xs text-slate-400">Min. $50 Deposit</span>
            </div>

            <form onSubmit={handleHomeVerifyUid} className="mt-5 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
                <div className="md:col-span-4">
                  <label htmlFor="home-broker-select" className="block text-xs font-medium text-slate-300 mb-1">
                    Platform
                  </label>
                  <select
                    id="home-broker-select"
                    value={selectedBroker}
                    onChange={(e) => setSelectedBroker(e.target.value as BrokerId)}
                    className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                  >
                    <option value="pocket_option">Pocket Option</option>
                    <option value="quotex">Quotex</option>
                  </select>
                </div>

                <div className="md:col-span-5">
                  <label htmlFor="home-uid-input" className="block text-xs font-medium text-slate-300 mb-1">
                    UID
                  </label>
                  <input
                    id="home-uid-input"
                    type="text"
                    value={uidInput}
                    onChange={(e) => setUidInput(e.target.value)}
                    placeholder="Enter your UID"
                    className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting ? 'Checking UID...' : 'Verify UID & Unlock VIP'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {statusMsg && (
            <div
              data-testid="home-uid-status"
              role="status"
              aria-live="polite"
              className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                statusMsg.ok
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : referralAccepted
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {verifiedUid && (
            <button
              type="button"
              onClick={onStartBot}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                VIP Active ({verifiedBroker === 'quotex' ? 'Quotex' : 'Pocket Option'} · {verifiedUid} · ${verifiedDeposit}) — Open Bot
              </span>
            </button>
          )}
        </div>

        {/* Hero Overview Card (Below Enter UID) */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-sky-300">
              TAEMRY FLUX · Pocket Option &amp; Quotex · VIP Signal Engine
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-white max-w-2xl text-balance"
              style={{ fontSize: 'clamp(2rem, 3.6vw, 3.15rem)', lineHeight: 1.12 }}
            >
              Precision OTC &amp; Live Signal Bot for Smart Trading
            </h1>
            <p className="mt-4 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300">
              TAEMRY FLUX analyzes active OTC and Live forex pairs across Pocket Option and Quotex
              using multi-indicator confluence and settles every trade automatically with live
              performance tracking. Enter your referral UID above to unlock unlimited VIP signals.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-slate-800/80 pt-6">
            <button
              type="button"
              onClick={onOpenVerify}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                verifiedUid
                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-sky-600 text-white hover:bg-sky-500'
              }`}
            >
              {verifiedUid ? (
                <>
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {verifiedUid} · ${verifiedDeposit}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{verifiedBroker ? 'Complete UID' : 'Verify Access'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* 2. Full-Width Community Proof Strip */}
      <section
        aria-label="Community metrics and bot performance"
        data-testid="home-proof-strip"
        className="grid grid-cols-1 divide-y divide-slate-800 border-y border-slate-800 bg-[#060d18]/65 backdrop-blur-sm sm:grid-cols-3 sm:divide-y-0 sm:divide-x"
      >
        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">250+</div>
          <div className="mt-1 text-sm font-semibold text-sky-300">Active Traders Daily</div>
          <p className="mt-1 text-xs text-slate-400">
            250+ active traders execute daily OTC and Live signals using the TAEMRY FLUX bot.
          </p>
        </div>

        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-emerald-400">$50K+</div>
          <div className="mt-1 text-sm font-semibold text-white">Earned From This Bot</div>
          <p className="mt-1 text-xs text-slate-400">
            Verified community traders have earned over $50,000+ using this automated signal bot.
          </p>
        </div>

        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">92%</div>
          <div className="mt-1 text-sm font-semibold text-white">Active Market Payouts</div>
          <p className="mt-1 text-xs text-slate-400">
            Up to 92% payout returns across live Pocket Option and Quotex OTC and Live pairs.
          </p>
        </div>
      </section>

      {/* 3. Core Capabilities Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-5">
          <h3 className="font-display text-base font-bold text-white">
            01. 24-Hour Live Market Clock
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Every signal stamps your exact entry time against a synchronized 24-hour clock
            (HH:MM:SS) so you place entries on Pocket Option and Quotex without delay.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-5">
          <h3 className="font-display text-base font-bold text-white">
            02. Automatic WIN &amp; LOSS Settlement
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            No manual buttons required. Once the countdown hits 00:00, the engine logs WIN or LOSS
            automatically and updates your trade tracking steps.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-5">
          <h3 className="font-display text-base font-bold text-white">
            03. Active Pocket Option &amp; Quotex Pairs
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Trade live active pairs including USD/MXN, USD/PKR, EUR/USD, GBP/USD, EUR/JPY, GBP/JPY,
            CAD/CHF, NZD/JPY, USD/BDT, and more OTC &amp; Live markets.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-5">
          <h3 className="font-display text-base font-bold text-white">
            04. 5-Indicator Confluence Scan
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">
            Each signal checks RSI Divergence, EMA Crossover, Support &amp; Resistance, Trend
            Breakout, and Volume Analysis before triggering CALL or PUT.
          </p>
        </div>
      </section>

      {/* 4. 3-Step Getting Started Guide */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              How to Unlock Unlimited VIP Signals
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Follow three simple steps to verify your UID and run unlimited sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartBot}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Go to Bot Terminal</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-800/80 pt-6 md:grid-cols-3">
          <div>
            <div className="font-mono text-xs font-bold text-sky-400">Step 01</div>
            <h3 className="mt-1 font-display text-base font-semibold text-white">
              Start Live Signal Bot
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Open the Bot Dashboard to monitor live 24-hour entries across Pocket Option and Quotex
              OTC &amp; Live pairs.
            </p>
          </div>

          <div>
            <div className="font-mono text-xs font-bold text-sky-400">Step 02</div>
            <h3 className="mt-1 font-display text-base font-semibold text-white">
              Register via Referral &amp; Deposit $50+
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Create your Pocket Option or Quotex account under the official referral link and fund at
              least $50 into your personal account.
            </p>
          </div>

          <div>
            <div className="font-mono text-xs font-bold text-sky-400">Step 03</div>
            <h3 className="mt-1 font-display text-base font-semibold text-white">
              Enter UID &amp; Trade Unlimited
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Paste your UID above to verify referral + $50 deposit status and unlock unlimited
              signals with full analytics and outcome tracking.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Quiet Footer */}
      <footer className="border-t border-slate-800/80 pt-6 text-xs leading-relaxed text-slate-400">
        <p className="font-display font-semibold text-white">
          TAEMRY FLUX — Real-Time Binary &amp; Digital Options Signal Platform
        </p>
      </footer>
    </div>
  );
};
