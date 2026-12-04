import React from 'react';
import { ShieldCheck, Lock, Volume2, VolumeX, LogOut } from 'lucide-react';

interface SettingsViewProps {
  verifiedBroker: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  baseStake: number;
  onChangeBaseStake: (val: number) => void;
  payoutPercent: number;
  onChangePayoutPercent: (val: number) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenVerify: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  verifiedBroker,
  verifiedUid,
  verifiedDeposit,
  baseStake,
  onChangeBaseStake,
  payoutPercent,
  onChangePayoutPercent,
  soundEnabled,
  onToggleSound,
  onOpenVerify,
  onLogout,
}) => {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {/* Account & Broker Verification Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
        <h1 className="font-display text-lg font-bold text-white">UID &amp; $50 Deposit Access</h1>
        <p className="mt-1 text-xs text-slate-400">
          Referral UID verification requires joining under our referral link and depositing at least $50 in your broker account.
        </p>

        <div className="mt-5 space-y-3 border-t border-slate-800 pt-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">VIP Status</span>
            <span className={verifiedUid ? 'font-semibold text-emerald-400' : 'text-amber-400 font-medium'}>
              {verifiedUid ? 'Verified (Unlimited)' : 'Standard (Unverified)'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Broker</span>
            <span className="font-semibold text-white">
              {verifiedBroker ? verifiedBroker.replace('_', ' ').toUpperCase() : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Verified UID</span>
            <span className="font-mono text-white">{verifiedUid || '—'}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Verified Deposit</span>
            <span
              className={`font-mono font-bold tabular-nums ${
                verifiedDeposit >= 50 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {verifiedDeposit > 0 ? `$${verifiedDeposit}` : '$0'}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenVerify}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 cursor-pointer"
          >
            {verifiedUid ? (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Update Broker UID</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Verify UID &amp; $50 Deposit</span>
              </>
            )}
          </button>

          {verifiedUid && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#060d18] px-4 py-2.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Disconnect UID</span>
            </button>
          )}
        </div>
      </section>

      {/* Engine & Audio Preferences */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-white">Bot &amp; Risk Preferences</h2>
        <p className="mt-1 text-xs text-slate-400">
          Customize default Martingale stake, broker payout calculation, and signal audio alerts.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="settings-stake" className="block text-xs font-medium text-slate-300 mb-1.5">
              Default Base Stake ($)
            </label>
            <input
              id="settings-stake"
              type="number"
              min={1}
              step={1}
              value={baseStake}
              onChange={(e) => {
                const n = parseFloat(e.target.value);
                onChangeBaseStake(Number.isFinite(n) && n >= 1 ? n : 1);
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="settings-payout" className="block text-xs font-medium text-slate-300 mb-1.5">
              Broker Payout Rate (%)
            </label>
            <input
              id="settings-payout"
              type="number"
              min={50}
              max={99}
              step={1}
              value={payoutPercent}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                onChangePayoutPercent(Number.isFinite(n) ? Math.max(50, Math.min(99, n)) : 85);
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-800 pt-4">
            <div>
              <span className="block text-sm font-medium text-white">Signal Sound Alert</span>
              <span className="text-xs text-slate-400">Play a short tone when a new signal triggers</span>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                soundEnabled
                  ? 'bg-sky-600 text-white'
                  : 'border border-slate-700 bg-[#060d18] text-slate-300'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>Enabled</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                  <span>Muted</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
