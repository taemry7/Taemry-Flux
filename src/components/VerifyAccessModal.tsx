import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, ShieldCheck, CheckCircle2, Clock, Copy, Check, ExternalLink, RefreshCw } from 'lucide-react';
import { type BrokerId } from '../lib/botEngine';

const DEFAULT_REFERRAL_LINKS: Record<BrokerId, string> = {
  pocket_option: 'https://pocketoption.com/en/register',
  quotex: 'https://qxbroker.com/en/sign-up',
};

function formatWaitCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function toSafeHttpsUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

interface VerifyAccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  verifiedUid: string | null;
  verifiedDeposit: number;
  defaultBroker: BrokerId;
  onUidVerified: (payload: {
    token: string;
    broker: BrokerId;
    uid: string;
    deposit: number;
    multiBroker?: boolean;
  }) => void;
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
  const [referralLinks, setReferralLinks] = useState<Record<BrokerId, string>>(DEFAULT_REFERRAL_LINKS);
  const [copiedBroker, setCopiedBroker] = useState<BrokerId | null>(null);
  const [referralAccepted, setReferralAccepted] = useState(false);
  const [pendingDeposit, setPendingDeposit] = useState<number | null>(null);
  const [pendingApproval, setPendingApproval] = useState<{
    broker: BrokerId;
    uid: string;
    expiresAt: string;
  } | null>(null);
  const [pendingSecondsLeft, setPendingSecondsLeft] = useState(0);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/referral-links', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.ok && data.links) {
          setReferralLinks({
            pocket_option: toSafeHttpsUrl(
              data.links.pocket_option,
              DEFAULT_REFERRAL_LINKS.pocket_option
            ),
            quotex: toSafeHttpsUrl(data.links.quotex, DEFAULT_REFERRAL_LINKS.quotex),
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setBroker(defaultBroker);
      setCopiedBroker(null);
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

  const activeReferralUrl = referralLinks[broker];
  const activeBrokerLabel = broker === 'quotex' ? 'Quotex' : 'Pocket Option';

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(activeReferralUrl);
      } else {
        const tempInput = document.createElement('textarea');
        tempInput.value = activeReferralUrl;
        tempInput.setAttribute('readonly', '');
        tempInput.style.position = 'fixed';
        tempInput.style.opacity = '0';
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      setCopiedBroker(broker);
      window.setTimeout(() => {
        setCopiedBroker((prev) => (prev === broker ? null : prev));
      }, 2200);
    } catch {
      setCopiedBroker(null);
    }
  };

  const checkPendingStatus = useCallback(
    async (target: { broker: BrokerId; uid: string; expiresAt: string }) => {
      try {
        const res = await fetch('/api/verify-uid', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ broker: target.broker, uid: target.uid }),
        });
        const data = await res.json();
        if (data.ok && data.uidVerified) {
          setPendingApproval(null);
          setReferralAccepted(true);
          setPendingDeposit(typeof data.deposit === 'number' ? data.deposit : 50);
          onUidVerified({
            token: data.token || '',
            broker: data.broker,
            uid: data.uid,
            deposit: data.deposit,
            multiBroker: Boolean(data.multiBroker),
          });
          setStatusMsg({ text: data.message, ok: true });
        } else if (data.pendingApproval && data.expiresAt) {
          setPendingApproval({
            broker: data.broker || target.broker,
            uid: data.uid || target.uid,
            expiresAt: data.expiresAt,
          });
        }
      } catch {
        // Ignore transient poll errors
      }
    },
    [onUidVerified]
  );

  useEffect(() => {
    if (!isOpen || !pendingApproval || verifiedUid) return;
    const sync = () => {
      setPendingSecondsLeft(
        Math.max(0, Math.ceil((Date.parse(pendingApproval.expiresAt) - Date.now()) / 1000))
      );
    };
    sync();
    const tickId = window.setInterval(sync, 1000);
    const pollId = window.setInterval(() => {
      void checkPendingStatus(pendingApproval);
    }, 10000);
    return () => {
      window.clearInterval(tickId);
      window.clearInterval(pollId);
    };
  }, [isOpen, pendingApproval, verifiedUid, checkPendingStatus]);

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
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ broker, uid: uid.trim() }),
      });
      const data = await res.json();
      setReferralAccepted(Boolean(data.referralAccepted));
      setPendingDeposit(typeof data.deposit === 'number' ? data.deposit : null);

      if (data.pendingApproval && data.expiresAt) {
        setPendingApproval({
          broker: data.broker || broker,
          uid: data.uid || uid.trim().toUpperCase(),
          expiresAt: data.expiresAt,
        });
        setPendingSecondsLeft(
          Math.max(0, Math.ceil((Date.parse(data.expiresAt) - Date.now()) / 1000))
        );
        setStatusMsg({
          text:
            data.message ||
            'UID submitted to Admin for approval. Please wait up to 30 minutes.',
          ok: false,
        });
        return;
      }

      if (!data.ok || !data.uidVerified) {
        setPendingApproval(null);
        setStatusMsg({
          text: data.message || 'UID verification failed.',
          ok: false,
        });
        return;
      }

      setPendingApproval(null);
      onUidVerified({
        token: data.token || '',
        broker: data.broker,
        uid: data.uid,
        deposit: data.deposit,
        multiBroker: Boolean(data.multiBroker),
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
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0b1628] p-5 sm:p-6 shadow-2xl">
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
              onChange={(e) => {
                setBroker(e.target.value as BrokerId);
                setCopiedBroker(null);
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="pocket_option">Pocket Option</option>
              <option value="quotex">Quotex</option>
            </select>
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-sky-500/30 bg-[#060d18]/90 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-sky-300">
                {activeBrokerLabel} Referral Link
              </div>
              <a
                href={activeReferralUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-xs text-slate-300 underline decoration-slate-600 underline-offset-2 hover:text-white"
              >
                <span className="truncate">{activeReferralUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
              </a>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                copiedBroker === broker
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-sky-500/60 hover:text-white'
              }`}
            >
              {copiedBroker === broker ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>

          <div>
            <label htmlFor="modal-uid" className="block text-xs font-medium text-slate-300 mb-1">
              UID (8 or 9 Digits)
            </label>
            <input
              id="modal-uid"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={20}
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              placeholder="Enter 8 or 9 digit UID"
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

        {pendingApproval && !verifiedUid && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs">
            <div>
              <div className="font-semibold text-amber-200">
                Pending Admin Approval ({pendingApproval.uid})
              </div>
              <div className="font-mono text-[11px] text-amber-300">
                Wait up to 30 min · {pendingSecondsLeft > 0 ? formatWaitCountdown(pendingSecondsLeft) : 'Reviewing'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void checkPendingStatus(pendingApproval)}
              className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Check</span>
            </button>
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-4 rounded-lg px-3 py-2.5 text-xs font-medium ${
              statusMsg.ok
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : referralAccepted || pendingApproval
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

