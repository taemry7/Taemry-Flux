import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import heroDeskImage from '../assets/images/hero_taemry_desk_1796374268281.jpg';
import { type BrokerId } from '../lib/botEngine';

interface HomePageProps {
  broker: BrokerId;
  verifiedBroker: BrokerId | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  liveClock24h: string;
  onStartBot: () => void;
  onSelectTab: (tab: 'home' | 'dashboard' | 'history' | 'analytics' | 'settings') => void;
  onUidVerified: (payload: { token: string; broker: BrokerId; uid: string; deposit: number }) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  broker,
  verifiedBroker,
  verifiedUid,
  verifiedDeposit,
  liveClock24h,
  onStartBot,
  onSelectTab,
  onUidVerified,
}) => {
  const [selectedBroker, setSelectedBroker] = useState<BrokerId>(verifiedBroker || broker);
  const [uidInput, setUidInput] = useState<string>(verifiedUid || '');
  const [referralAccepted, setReferralAccepted] = useState<boolean>(Boolean(verifiedUid));
  const [pendingDeposit, setPendingDeposit] = useState<number | null>(
    verifiedUid ? verifiedDeposit : null
  );
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleHomeVerifyUid = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!uidInput.trim()) {
      setStatusMsg({ text: 'Please enter your Trader UID first.', ok: false });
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
      setPendingDeposit(typeof data.deposit === 'number' ? data.deposit : null);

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
      setStatusMsg({ text: 'Network error while verifying UID.', ok: false });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Hero Proposition + Direct UID Verification Gateway */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch pt-2">
        <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0b1628] p-6 sm:p-8 lg:col-span-7">
          <div>
            <p className="text-xs font-medium text-sky-300">
              TAEMRY FLUX · Pocket Option &amp; Quotex · Live Time {liveClock24h}
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-white max-w-2xl text-balance"
              style={{ fontSize: 'clamp(2rem, 3.6vw, 3.15rem)', lineHeight: 1.12 }}
            >
              Automated OTC &amp; Live Signals Timed to the Second
            </h1>
            <p className="mt-4 max-w-2xl text-sm sm:text-base leading-relaxed text-slate-300">
              TAEMRY FLUX monitors active OTC and Live forex pairs across Pocket Option and Quotex,
              executes entries on live 24-hour market time, and settles every trade automatically with
              1x–8x Martingale recovery. Enter your referral UID to unlock unlimited VIP signals.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-slate-800/80 pt-6">
            <button
              type="button"
              onClick={onStartBot}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3 text-sm font-bold text-white shadow-sm hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                {verifiedUid ? 'Launch VIP Bot Dashboard' : 'Start Live Bot'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('analytics')}
              className="text-sm font-medium text-slate-300 underline-offset-4 hover:text-white hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Bot Analytics
            </button>
          </div>
        </div>

        {/* Direct UID Verification Card */}
        <div
          id="home-uid-verify"
          className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#0b1628] p-6 sm:p-7 lg:col-span-5"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white">Enter Broker UID</h2>
              <span className="font-mono text-xs text-slate-400">Min. $50 Deposit</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Sirf apna Trader UID darj karein. Referral link se join hone aur $50+ deposit confirm
              hote hi VIP bot unlimited unlock ho jata hai.
            </p>

            {/* 2-Stage Verification Progress */}
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div
                data-testid="home-step-referral"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  referralAccepted || verifiedUid
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-800 bg-[#060d18] text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>1. Referral Link</span>
                </div>
                <p className="mt-0.5 text-[11px] opacity-85">
                  {referralAccepted || verifiedUid ? 'UID Accepted' : 'Join via referral'}
                </p>
              </div>

              <div
                data-testid="home-step-deposit"
                className={`rounded-lg border px-3 py-2 text-xs ${
                  verifiedUid && verifiedDeposit >= 50
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : referralAccepted && pendingDeposit !== null && pendingDeposit < 50
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-slate-800 bg-[#060d18] text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>2. $50+ Deposit</span>
                </div>
                <p className="mt-0.5 text-[11px] opacity-85">
                  {verifiedUid && verifiedDeposit >= 50
                    ? `Verified ($${verifiedDeposit})`
                    : referralAccepted && pendingDeposit !== null
                    ? `Deposit $${pendingDeposit} / $50`
                    : 'Deposit $50 in broker'}
                </p>
              </div>
            </div>

            <form onSubmit={handleHomeVerifyUid} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="home-broker-select" className="block text-xs font-medium text-slate-300 mb-1">
                    Broker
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

                <div>
                  <label htmlFor="home-uid-input" className="block text-xs font-medium text-slate-300 mb-1">
                    Trader UID
                  </label>
                  <input
                    id="home-uid-input"
                    type="text"
                    value={uidInput}
                    onChange={(e) => setUidInput(e.target.value)}
                    placeholder="Enter your Trader UID"
                    className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? 'Checking UID...' : 'Verify UID & Unlock VIP'}
              </button>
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
              <span>VIP Active ({verifiedUid} · ${verifiedDeposit}) — Open Bot</span>
            </button>
          )}
        </div>
      </section>

      {/* 2. Full-Width Community Proof Strip (250+ Active Users, $50K+ Earned, Trial, Martingale) */}
      <section
        aria-label="Community metrics and bot performance"
        data-testid="home-proof-strip"
        className="grid grid-cols-1 divide-y divide-slate-800 border-y border-slate-800 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">250+</div>
          <div className="mt-1 text-sm font-semibold text-sky-300">Active Traders Daily</div>
          <p className="mt-1 text-xs text-slate-400">
            250+ log rozana TAEMRY FLUX bot ke sath OTC aur Live signals par trade kar rahe hain.
          </p>
        </div>

        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-emerald-400">$50K+</div>
          <div className="mt-1 text-sm font-semibold text-white">Earned From This Bot</div>
          <p className="mt-1 text-xs text-slate-400">
            Verified community traders ne ab tak is bot ke zariye $50,000+ profit earn kiya hai.
          </p>
        </div>

        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">92%</div>
          <div className="mt-1 text-sm font-semibold text-white">Active Market Payouts</div>
          <p className="mt-1 text-xs text-slate-400">
            Pocket Option aur Quotex ki live OTC aur Live pairs par up to 92% payout return.
          </p>
        </div>

        <div className="px-2 py-6 sm:px-5">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">1x – 8x</div>
          <div className="mt-1 text-sm font-semibold text-white">Auto Martingale Engine</div>
          <p className="mt-1 text-xs text-slate-400">
            Expiry par automatic WIN/LOSS settle hota hai aur loss par 2x, 4x, 8x step auto queue hota hai.
          </p>
        </div>
      </section>

      {/* 3. Visual Desk Showcase & Core Capabilities Bento */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0b1628] lg:col-span-6">
          {!heroImgFailed ? (
            <img
              src={heroDeskImage}
              alt="TAEMRY FLUX algorithmic signal desk displaying real-time candlestick telemetry"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full min-h-[260px] w-full object-cover"
            />
          ) : (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center bg-[#081221] p-8 text-center">
              <TrendingUp className="h-10 w-10 text-sky-400" aria-hidden="true" />
              <p className="mt-3 font-display text-lg font-bold text-white">
                TAEMRY FLUX Institutional Signal Engine
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Real-time 24-hour execution across 13 OTC and Live currency pairs.
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
          <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
            <h3 className="font-display text-base font-bold text-white">
              01. 24-Hour Live Market Clock
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Every signal stamps your exact entry time against a synchronized 24-hour clock
              (HH:MM:SS) so you place entries on Pocket Option and Quotex without delay.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
            <h3 className="font-display text-base font-bold text-white">
              02. Automatic WIN &amp; LOSS Settlement
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              No manual buttons required. Once the countdown hits 00:00, the engine logs WIN or LOSS
              automatically and advances Martingale stake steps when needed.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
            <h3 className="font-display text-base font-bold text-white">
              03. Active Pocket Option &amp; Quotex Pairs
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Trade live active pairs including USD/MXN, USD/PKR, EUR/USD, GBP/USD, EUR/JPY, GBP/JPY,
              CAD/CHF, NZD/JPY, USD/BDT, and more OTC &amp; Live markets.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b1628] p-5">
            <h3 className="font-display text-base font-bold text-white">
              04. 5-Indicator Confluence Scan
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Each signal checks RSI Divergence, EMA Crossover, Support &amp; Resistance, Trend
              Breakout, and Volume Analysis before triggering CALL or PUT.
            </p>
          </div>
        </div>
      </section>

      {/* 4. 3-Step Getting Started Guide */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-6 sm:p-8">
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
              least $50 into your personal broker wallet.
            </p>
          </div>

          <div>
            <div className="font-mono text-xs font-bold text-sky-400">Step 03</div>
            <h3 className="mt-1 font-display text-base font-semibold text-white">
              Enter UID &amp; Trade Unlimited
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Paste your Trader UID above to verify referral + $50 deposit status and unlock unlimited
              signals with full analytics and Martingale tracking.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Quiet Footer */}
      <footer className="space-y-2.5 border-t border-slate-800/80 pt-6 text-xs leading-relaxed text-slate-400">
        <p className="font-display font-semibold text-white">
          TAEMRY FLUX — Real-Time Binary &amp; Digital Options Signal Platform
        </p>
        <p>
          Designed for structured 24-hour market entries across OTC and Live pairs with disciplined
          1x–8x Martingale recovery and automatic outcome tracking.
        </p>
        <p className="text-slate-500">
          Market trading involves financial risk. Manage your base stake responsibly and confirm all
          broker balances directly inside Pocket Option or Quotex.
        </p>
      </footer>
    </div>
  );
};
