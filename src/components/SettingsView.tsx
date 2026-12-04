import React from 'react';
import { ShieldCheck, Lock, LogOut } from 'lucide-react';

interface SettingsViewProps {
  verifiedBroker: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  onOpenVerify: () => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  verifiedBroker,
  verifiedUid,
  verifiedDeposit,
  onOpenVerify,
  onLogout,
}) => {
  return (
    <div className="mx-auto max-w-2xl">
      {/* Account & Platform Verification Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
        <h1 className="font-display text-lg font-bold text-white">UID &amp; $50 Deposit Access</h1>
        <p className="mt-1 text-xs text-slate-400">
          Referral UID verification requires joining under our referral link and depositing at least $50 in your account.
        </p>

        <div className="mt-5 space-y-3 border-t border-slate-800 pt-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">VIP Status</span>
            <span className={verifiedUid ? 'font-semibold text-emerald-400' : 'text-amber-400 font-medium'}>
              {verifiedUid ? 'Verified (Unlimited)' : 'Standard (Unverified)'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Platform</span>
            <span className="font-semibold text-white">
              {verifiedBroker === 'pocket_option'
                ? 'POCKET OPTION'
                : verifiedBroker === 'quotex'
                ? 'QUOTEX'
                : '—'}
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
                <span>Update UID</span>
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
    </div>
  );
};

