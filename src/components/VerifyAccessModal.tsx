import React, { useState, useEffect, useRef } from 'react';
import { X, ShieldCheck, CheckCircle2, Clock } from 'lucide-react';
import { type BrokerId } from '../lib/botEngine';

interface VerifyAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  verifiedUid: string | null;
  verifiedDeposit: number;
  defaultBroker: BrokerId;
  onUidVerified: (payload: { token: string; broker: BrokerId; uid: string; deposit: number }) => void;
}

export const VerifyAccessModal: React.FC<VerifyAccessModalProps> = ({
  isOpen,
  onClose,
  verifiedUid,
  verifiedDeposit,
  defaultBroker,
  onUidVerified,
}) => {
  const [broker, setBroker] = useState<BrokerId>(defaultBroker);
  const [uid, setUid] = useState('');
  const [referralAccepted, setReferralAccepted] = useState(false);
  const [pendingDeposit, setPendingDeposit] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setBroker(defaultBroker);
      setStatusMsg(null);
      if (verifiedUid) {
        setUid(verifiedUid);
        setReferralAccepted(true);
        setPendingDeposit(verifiedDeposit);
      } else {
        setReferralAccepted(false);
        setPendingDeposit(null);
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, defaultBroker, verifiedUid, verifiedDeposit]);

  if (!isOpen) return null;

  const handleVerifyUid = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (!uid.trim()) {
      setStatusMsg({ text: 'Please enter your UID.', ok: false });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/verify-uid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ broker, uid: uid.trim() }),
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
      setStatusMsg({
        text: 'Internet Error — No internet connection. Please check your connection and try again.',
        ok: false,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0b1628] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-sky-400" aria-hidden="true" />
            <h2 id="verify-modal-title" className="font-display text-lg font-bold text-white">
              Verify UID &amp; $50 Deposit
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Stage Verification Rules */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div
            data-testid="step-referral-status"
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
              {referralAccepted || verifiedUid ? 'UID Accepted' : 'Join via referral link'}
            </p>
          </div>

          <div
            data-testid="step-deposit-status"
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
                : 'Deposit $50 in account'}
            </p>
          </div>
        </div>

        <form onSubmit={handleVerifyUid} className="mt-4 space-y-3">
          <p className="text-xs text-slate-400">
            Enter your <strong className="text-white">UID</strong> only. Your UID is accepted if registered under our referral link and becomes verified once your account holds a <strong className="text-white">$50+ deposit</strong>.
          </p>

          <div>
            <label htmlFor="modal-broker" className="block text-xs font-medium text-slate-300 mb-1">
              Select Platform
            </label>
            <select
              id="modal-broker"
              value={broker}
              onChange={(e) => setBroker(e.target.value as BrokerId)}
              className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="pocket_option">Pocket Option</option>
              <option value="quotex">Quotex</option>
            </select>
          </div>

          <div>
            <label htmlFor="modal-uid" className="block text-xs font-medium text-slate-300 mb-1">
              UID Only
            </label>
            <input
              id="modal-uid"
              type="text"
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              placeholder="Enter your UID"
              className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? 'Checking UID...' : 'Verify UID'}
          </button>

          {verifiedUid && verifiedDeposit >= 50 && (
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              VIP Unlocked ({verifiedUid}) — Return to Bot
            </button>
          )}
        </form>

        {statusMsg && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 rounded-lg px-3 py-2.5 text-xs font-medium ${
              statusMsg.ok
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : referralAccepted
                ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </div>
    </div>
  );
};

