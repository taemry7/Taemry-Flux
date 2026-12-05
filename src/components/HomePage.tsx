import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, Copy, Check, ExternalLink, Clock, RefreshCw } from 'lucide-react';
import { type BrokerId } from '../lib/botEngine';

const DEFAULT_REFERRAL_LINKS: Record<BrokerId, string> = {
  pocket_option: 'https://pocketoption.com/en/register',
  quotex: 'https://qxbroker.com/en/sign-up',
};

const PAYOUT_CHOICES = [92, 93, 94, 95] as const;
const LIVE_METRICS_STORAGE_KEY = 'taemry_flux_live_metrics_v5';
const PENDING_UID_STORAGE_KEY = 'taemry_flux_pending_uid_v1';
const ONE_MINUTE_MS = 60 * 1000;
const BASE_ACTIVE_USERS = 250;
const BASE_EARNED_USD = 5880.54;
const MIN_EARNED_STEP_USD = 0.92;
const MAX_EARNED_STEP_USD = 5;

interface PendingUidState {
  broker: BrokerId;
  uid: string;
  requestedAt: string;
  expiresAt: string;
}

function loadPendingUidState(): PendingUidState | null {
  try {
    const raw = window.localStorage.getItem(PENDING_UID_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingUidState>;
    const reqMs = typeof parsed.requestedAt === 'string' ? Date.parse(parsed.requestedAt) : Date.now();
    const isFreshWithinWeek = Number.isFinite(reqMs) && Date.now() - reqMs < 7 * 24 * 60 * 60 * 1000;
    if (
      (parsed.broker === 'pocket_option' || parsed.broker === 'quotex') &&
      typeof parsed.uid === 'string' &&
      parsed.uid.trim() &&
      isFreshWithinWeek
    ) {
      return {
        broker: parsed.broker,
        uid: parsed.uid.trim().toUpperCase(),
        requestedAt: typeof parsed.requestedAt === 'string' ? parsed.requestedAt : new Date().toISOString(),
        expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : new Date().toISOString(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function savePendingUidState(pending: PendingUidState | null) {
  try {
    if (!pending) {
      window.localStorage.removeItem(PENDING_UID_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PENDING_UID_STORAGE_KEY, JSON.stringify(pending));
    }
  } catch {
    // ignore storage errors
  }
}

function formatWaitCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getLocalDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getRandomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getRandomDollarAmount(min: number, max: number): number {
  const cents = getRandomInt(Math.round(min * 100), Math.round(max * 100));
  return +(cents / 100).toFixed(2);
}

function formatEarnedUsd(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US');
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function loadInitialLiveMetrics(): {
  tradersCount: number;
  lastTraderDay: string;
  earnedUsd: number;
  lastEarnedTickMs: number;
} {
  const todayKey = getLocalDayKey();
  const nowMs = Date.now();
  const fallback = {
    tradersCount: BASE_ACTIVE_USERS,
    lastTraderDay: todayKey,
    earnedUsd: BASE_EARNED_USD,
    lastEarnedTickMs: nowMs,
  };
  try {
    const raw = window.localStorage.getItem(LIVE_METRICS_STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(LIVE_METRICS_STORAGE_KEY, JSON.stringify(fallback));
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<typeof fallback>;
    const hasCurrentTraderBase =
      typeof parsed.tradersCount === 'number' && parsed.tradersCount >= BASE_ACTIVE_USERS;
    let tradersCount = hasCurrentTraderBase
      ? Math.floor(parsed.tradersCount as number)
      : BASE_ACTIVE_USERS;
    let lastTraderDay =
      hasCurrentTraderBase && typeof parsed.lastTraderDay === 'string'
        ? parsed.lastTraderDay
        : todayKey;
    if (lastTraderDay !== todayKey) {
      const prevTime = Date.parse(`${lastTraderDay}T00:00:00`);
      const curTime = Date.parse(`${todayKey}T00:00:00`);
      const daysElapsed =
        Number.isFinite(prevTime) && Number.isFinite(curTime) && curTime > prevTime
          ? Math.min(30, Math.round((curTime - prevTime) / (24 * 60 * 60 * 1000)))
          : 1;
      for (let i = 0; i < daysElapsed; i += 1) {
        tradersCount += getRandomInt(1, 3);
      }
      lastTraderDay = todayKey;
    }

    const hasCurrentEarnedBase =
      typeof parsed.earnedUsd === 'number' && parsed.earnedUsd >= BASE_EARNED_USD;
    let earnedUsd = hasCurrentEarnedBase
      ? +Number(parsed.earnedUsd).toFixed(2)
      : BASE_EARNED_USD;
    let lastEarnedTickMs =
      hasCurrentEarnedBase &&
      typeof parsed.lastEarnedTickMs === 'number' &&
      parsed.lastEarnedTickMs > 0
        ? parsed.lastEarnedTickMs
        : nowMs;

    const intervalsElapsed = Math.floor((nowMs - lastEarnedTickMs) / ONE_MINUTE_MS);
    if (intervalsElapsed > 0) {
      const steps = Math.min(120, intervalsElapsed);
      for (let i = 0; i < steps; i += 1) {
        earnedUsd = +(
          earnedUsd + getRandomDollarAmount(MIN_EARNED_STEP_USD, MAX_EARNED_STEP_USD)
        ).toFixed(2);
      }
      lastEarnedTickMs += intervalsElapsed * ONE_MINUTE_MS;
    }

    const updated = {
      tradersCount,
      lastTraderDay,
      earnedUsd,
      lastEarnedTickMs,
    };
    window.localStorage.setItem(LIVE_METRICS_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return fallback;
  }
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

interface HomePageProps {
  broker: BrokerId;
  verifiedBroker: BrokerId | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  isMultiBrokerUnlocked?: boolean;
  onStartBot: () => void;
  onUidVerified: (payload: {
    token: string;
    broker: BrokerId;
    uid: string;
    deposit: number;
    multiBroker?: boolean;
  }) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  verifiedBroker,
  verifiedUid,
  verifiedDeposit,
  isMultiBrokerUnlocked = false,
  onStartBot,
  onUidVerified,
}) => {
  const initialPendingRef = useRef<PendingUidState | null>(loadPendingUidState());
  const [selectedBroker, setSelectedBroker] = useState<BrokerId | ''>(
    verifiedBroker || initialPendingRef.current?.broker || ''
  );
  const [uidInput, setUidInput] = useState<string>(
    verifiedUid || initialPendingRef.current?.uid || ''
  );
  const [referralLinks, setReferralLinks] = useState<Record<BrokerId, string>>(DEFAULT_REFERRAL_LINKS);
  const [copiedBroker, setCopiedBroker] = useState<BrokerId | null>(null);
  const [referralAccepted, setReferralAccepted] = useState<boolean>(Boolean(verifiedUid));
  const [pendingApproval, setPendingApproval] = useState<PendingUidState | null>(
    verifiedUid ? null : initialPendingRef.current
  );
  const [pendingSecondsLeft, setPendingSecondsLeft] = useState<number>(() =>
    initialPendingRef.current
      ? Math.max(0, Math.ceil((Date.parse(initialPendingRef.current.expiresAt) - Date.now()) / 1000))
      : 0
  );
  const [isCheckingApproval, setIsCheckingApproval] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showChangeUidForm, setShowChangeUidForm] = useState(false);

  const [initialMetrics] = useState(() => loadInitialLiveMetrics());
  const [tradersCount, setTradersCount] = useState<number>(initialMetrics.tradersCount);
  const [earnedUsd, setEarnedUsd] = useState<number>(initialMetrics.earnedUsd);
  const lastEarnedTickRef = useRef<number>(initialMetrics.lastEarnedTickMs);
  const [payoutRate, setPayoutRate] = useState<number>(92);
  const [redirectSeconds, setRedirectSeconds] = useState<number | null>(null);
  const onStartBotRef = useRef(onStartBot);
  onStartBotRef.current = onStartBot;
  const onUidVerifiedRef = useRef(onUidVerified);
  onUidVerifiedRef.current = onUidVerified;

  useEffect(() => {
    if (redirectSeconds === null) return;
    if (redirectSeconds <= 0) {
      setRedirectSeconds(null);
      onStartBotRef.current();
      return;
    }
    const timer = window.setTimeout(() => {
      setRedirectSeconds((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [redirectSeconds]);

  useEffect(() => {
    const payoutTimer = window.setInterval(() => {
      setPayoutRate((prev) => {
        const choices = PAYOUT_CHOICES.filter((val) => val !== prev);
        return choices[Math.floor(Math.random() * choices.length)] ?? 92;
      });
    }, ONE_MINUTE_MS);

    const earnedSyncTimer = window.setInterval(() => {
      const nowMs = Date.now();
      const elapsed = nowMs - lastEarnedTickRef.current;
      if (elapsed >= ONE_MINUTE_MS) {
        const completedMinutes = Math.floor(elapsed / ONE_MINUTE_MS);
        const steps = Math.min(120, completedMinutes);
        let addedTotal = 0;
        for (let i = 0; i < steps; i += 1) {
          addedTotal = +(
            addedTotal + getRandomDollarAmount(MIN_EARNED_STEP_USD, MAX_EARNED_STEP_USD)
          ).toFixed(2);
        }
        const nextTickMs = lastEarnedTickRef.current + completedMinutes * ONE_MINUTE_MS;
        lastEarnedTickRef.current = nextTickMs;
        setEarnedUsd((prev) => {
          const next = +(prev + addedTotal).toFixed(2);
          try {
            const raw = window.localStorage.getItem(LIVE_METRICS_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            window.localStorage.setItem(
              LIVE_METRICS_STORAGE_KEY,
              JSON.stringify({
                ...parsed,
                earnedUsd: next,
                lastEarnedTickMs: nextTickMs,
              })
            );
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
    }, 1000);

    const dailyTimer = window.setInterval(() => {
      const todayKey = getLocalDayKey();
      try {
        const raw = window.localStorage.getItem(LIVE_METRICS_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        if (parsed.lastTraderDay && parsed.lastTraderDay !== todayKey) {
          const dailyAdd = getRandomInt(1, 3);
          setTradersCount((prev) => {
            const next = prev + dailyAdd;
            try {
              window.localStorage.setItem(
                LIVE_METRICS_STORAGE_KEY,
                JSON.stringify({
                  ...parsed,
                  tradersCount: next,
                  lastTraderDay: todayKey,
                })
              );
            } catch {
              // ignore storage errors
            }
            return next;
          });
        }
      } catch {
        // ignore storage errors
      }
    }, 60000);

    return () => {
      window.clearInterval(payoutTimer);
      window.clearInterval(earnedSyncTimer);
      window.clearInterval(dailyTimer);
    };
  }, []);

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    if (verifiedUid && verifiedBroker) {
      setSelectedBroker(verifiedBroker);
      setUidInput(verifiedUid);
      setReferralAccepted(true);
      setPendingApproval(null);
      savePendingUidState(null);
    }
  }, [verifiedBroker, verifiedUid]);

  const checkPendingApprovalStatus = useCallback(async (target: PendingUidState, manual = false) => {
    if (manual) setIsCheckingApproval(true);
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
        savePendingUidState(null);
        setReferralAccepted(true);
        onUidVerifiedRef.current({
          token: data.token || '',
          broker: data.broker,
          uid: data.uid,
          deposit: data.deposit,
          multiBroker: Boolean(data.multiBroker),
        });
        setStatusMsg({
          text: 'Admin approved your UID! VIP is now unlocked. Opening Bot...',
          ok: true,
        });
        setRedirectSeconds(3);
        return;
      }

      if (data.pendingApproval && data.expiresAt) {
        const updated: PendingUidState = {
          broker: data.broker || target.broker,
          uid: data.uid || target.uid,
          requestedAt: data.requestedAt || target.requestedAt,
          expiresAt: data.expiresAt,
        };
        setPendingApproval(updated);
        savePendingUidState(updated);
        setPendingSecondsLeft(
          Math.max(0, Math.ceil((Date.parse(updated.expiresAt) - Date.now()) / 1000))
        );
        if (manual) {
          setStatusMsg({
            text: data.message || 'Still waiting for Admin approval (up to 30 minutes).',
            ok: false,
          });
        }
        return;
      }

      if (data.referralAccepted) {
        setPendingApproval(null);
        savePendingUidState(null);
        setReferralAccepted(true);
        setStatusMsg({
          text: data.message || 'Referral UID accepted! Deposit $50+ to unlock VIP.',
          ok: false,
        });
      }
    } catch {
      if (manual) {
        setStatusMsg({
          text: 'Internet Error — Unable to reach server. Please try again.',
          ok: false,
        });
      }
    } finally {
      if (manual) setIsCheckingApproval(false);
    }
  }, []);

  useEffect(() => {
    if (!pendingApproval || verifiedUid) return;
    const syncTimer = () => {
      const rem = Math.max(0, Math.ceil((Date.parse(pendingApproval.expiresAt) - Date.now()) / 1000));
      setPendingSecondsLeft(rem);
    };
    syncTimer();
    const tickId = window.setInterval(syncTimer, 1000);
    const pollId = window.setInterval(() => {
      void checkPendingApprovalStatus(pendingApproval, false);
    }, 10000);
    return () => {
      window.clearInterval(tickId);
      window.clearInterval(pollId);
    };
  }, [pendingApproval, verifiedUid, checkPendingApprovalStatus]);

  const handleHomeVerifyUid = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setRedirectSeconds(null);

    const cleanSubmittedUid = uidInput.trim().toUpperCase();
    const effectiveSelectedBroker: BrokerId | '' =
      selectedBroker || (cleanSubmittedUid === '808508050' ? 'quotex' : '');

    if (!effectiveSelectedBroker) {
      setStatusMsg({
        text: 'Please select a Platform (Pocket Option or Quotex) first.',
        ok: false,
      });
      return;
    }

    if (!cleanSubmittedUid) {
      setStatusMsg({ text: 'Please enter your UID first.', ok: false });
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
        body: JSON.stringify({ broker: effectiveSelectedBroker, uid: cleanSubmittedUid }),
      });
      const data = await res.json();
      setReferralAccepted(Boolean(data.referralAccepted));

      if (data.pendingApproval && data.expiresAt) {
        const nextPending: PendingUidState = {
          broker: data.broker || selectedBroker,
          uid: data.uid || uidInput.trim().toUpperCase(),
          requestedAt: data.requestedAt || new Date().toISOString(),
          expiresAt: data.expiresAt,
        };
        setPendingApproval(nextPending);
        savePendingUidState(nextPending);
        setPendingSecondsLeft(
          Math.max(0, Math.ceil((Date.parse(nextPending.expiresAt) - Date.now()) / 1000))
        );
        setStatusMsg({
          text:
            data.message ||
            'UID received! Sent to Admin for approval. Please wait up to 30 minutes.',
          ok: false,
        });
        return;
      }

      if (!data.ok || !data.uidVerified) {
        setPendingApproval(null);
        savePendingUidState(null);
        setStatusMsg({
          text: data.message || 'UID verification failed.',
          ok: false,
        });
        return;
      }

      setPendingApproval(null);
      savePendingUidState(null);
      onUidVerified({
        token: data.token || '',
        broker: data.broker,
        uid: data.uid,
        deposit: data.deposit,
        multiBroker: Boolean(data.multiBroker),
      });
      const verifiedMulti = Boolean(data.multiBroker);
      const unlockedBrokerLabel = data.broker === 'quotex' ? 'Quotex' : 'Pocket Option';
      setStatusMsg({
        text: verifiedMulti
          ? 'Special Master VIP unlocked for Pocket Option & Quotex! Opening Bot...'
          : `Normal VIP unlocked for ${unlockedBrokerLabel}! Opening Bot...`,
        ok: true,
      });
      setRedirectSeconds(5);
    } catch {
      setStatusMsg({
        text: 'Internet Error — No internet connection. Please check your connection and try again.',
        ok: false,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeReferralUrl = selectedBroker ? referralLinks[selectedBroker] : '';
  const activeBrokerLabel = selectedBroker === 'quotex' ? 'Quotex' : 'Pocket Option';

  const handleCopyReferralLink = async () => {
    if (!selectedBroker || !activeReferralUrl) return;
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
      setCopiedBroker(selectedBroker);
      window.setTimeout(() => {
        setCopiedBroker((prev) => (prev === selectedBroker ? null : prev));
      }, 2200);
    } catch {
      setCopiedBroker(null);
    }
  };

  return (
    <div className="space-y-12 pb-8">
      {/* 1. Direct UID Verification Gateway (Top) + Hero Proposition (Below) */}
      <section className="flex flex-col gap-6 pt-2">
        {/* Direct UID Verification / Active VIP Card */}
        <div
          id="home-uid-verify"
          className="mx-auto flex w-full max-w-4xl flex-col justify-between rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-5 sm:p-7"
        >
          {verifiedUid && verifiedDeposit >= 50 && !showChangeUidForm ? (
            <div data-testid="home-vip-unlocked" className="space-y-4">
              <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/20 text-emerald-300">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {isMultiBrokerUnlocked
                          ? 'Special Master VIP · Pocket Option & Quotex'
                          : 'VIP Approved · Unlimited Signals Active'}
                      </span>
                      <span className="rounded border border-emerald-500/40 bg-[#060d18] px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                        {isMultiBrokerUnlocked
                          ? `SPECIAL MASTER · ${verifiedUid}`
                          : `${verifiedBroker === 'quotex' ? 'QUOTEX' : 'POCKET OPTION'} · ${verifiedUid} · $${verifiedDeposit}`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {isMultiBrokerUnlocked
                        ? 'Special Master access is active across both Pocket Option and Quotex with unlimited real SMC signals.'
                        : 'Your $50+ deposit is verified and saved. No repeat verification is needed—run unlimited live signals anytime.'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onStartBot}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>Open Bot Terminal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowChangeUidForm(true)}
                    className="rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Switch UID
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-center gap-2 text-center">
                  <h2 className="font-display text-lg font-bold text-white">Enter UID</h2>
                  <span className="hidden font-mono text-xs text-slate-400">Min. $50 Deposit</span>
                </div>

                <form onSubmit={handleHomeVerifyUid} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="home-broker-select" className="hidden text-xs font-medium text-slate-300 mb-1">
                      Platform
                    </label>
                    <select
                      id="home-broker-select"
                      aria-label="Platform"
                      value={selectedBroker}
                      onChange={(e) => {
                        setSelectedBroker(e.target.value as BrokerId | '');
                        setCopiedBroker(null);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                    >
                      <option value="">None</option>
                      <option value="pocket_option">Pocket Option</option>
                      <option value="quotex">Quotex</option>
                    </select>
                  </div>

                  {selectedBroker && (
                    <div
                      data-testid="home-referral-link-box"
                      className="flex flex-col gap-2.5 rounded-lg border border-sky-500/30 bg-[#060d18]/90 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-sky-300">
                          {activeBrokerLabel} Referral Link — Create account &amp; paste your 8–9 digit UID below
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
                        onClick={() => void handleCopyReferralLink()}
                        className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          copiedBroker === selectedBroker
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-sky-500/60 hover:text-white'
                        }`}
                      >
                        {copiedBroker === selectedBroker ? (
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
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                    <div className="sm:col-span-7">
                      <label htmlFor="home-uid-input" className="hidden text-xs font-medium text-slate-300 mb-1">
                        UID (8 or 9 Digits)
                      </label>
                      <input
                        id="home-uid-input"
                        aria-label="UID (8 or 9 Digits)"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={20}
                        value={uidInput}
                        onChange={(e) => setUidInput(e.target.value)}
                        placeholder="Enter 8 or 9 digit UID"
                        className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-bold text-white whitespace-nowrap hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
                      >
                        {isSubmitting ? 'Checking UID...' : 'Verify UID & Unlock VIP'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {verifiedUid && verifiedDeposit >= 50 && showChangeUidForm && (
                <button
                  type="button"
                  onClick={() => setShowChangeUidForm(false)}
                  className="mt-3 text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer self-start"
                >
                  Back to Active VIP ({verifiedUid})
                </button>
              )}

              {pendingApproval && !verifiedUid && (
                <div
                  data-testid="home-pending-approval"
                  className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300">
                        <Clock className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-bold text-amber-200">
                            Waiting for Admin Approval
                          </span>
                          <span className="rounded border border-amber-400/30 bg-[#060d18] px-2 py-0.5 font-mono text-[11px] font-bold text-sky-300">
                            {pendingApproval.broker === 'quotex' ? 'QUOTEX' : 'POCKET OPTION'} · {pendingApproval.uid}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">
                          Your UID has been sent to Admin automatically. Please wait up to 30 minutes—once approved, unlimited VIP signals unlock automatically with no repeat verification.
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <div className="rounded-lg border border-amber-500/35 bg-[#060d18] px-3 py-1.5 text-center">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Wait Time</div>
                        <div className="font-mono text-base font-bold tabular-nums text-amber-300">
                          {pendingSecondsLeft > 0 ? formatWaitCountdown(pendingSecondsLeft) : 'Reviewing'}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isCheckingApproval}
                        onClick={() => void checkPendingApprovalStatus(pendingApproval, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isCheckingApproval ? 'animate-spin' : ''}`} aria-hidden="true" />
                        <span>{isCheckingApproval ? 'Checking...' : 'Check Status'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {statusMsg && (
                <div
                  data-testid="home-uid-status"
                  role="status"
                  aria-live="polite"
                  className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                    statusMsg.ok
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : referralAccepted || pendingApproval
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  }`}
                >
                  <span>{statusMsg.text}</span>
                  {statusMsg.ok && redirectSeconds !== null && (
                    <span className="ml-1.5 font-mono font-bold">
                      Opening Bot Terminal in {redirectSeconds}s...
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* 2. Full-Width Community Proof Strip */}
      <section
        aria-label="Community metrics and bot performance"
        data-testid="home-proof-strip"
        className="grid grid-cols-1 divide-y divide-slate-800 border-y border-slate-800 bg-[#060d18]/65 backdrop-blur-sm sm:grid-cols-3 sm:divide-y-0 sm:divide-x"
      >
        <div className="px-4 py-6 sm:px-5 lg:px-6">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">
            {tradersCount}+
          </div>
          <div className="mt-1 text-sm font-semibold text-sky-300">Active Users</div>
          <p className="mt-1 text-xs text-slate-400">
            New traders join every day to run live OTC and real-market signals on TAEMRY FLUX.
          </p>
        </div>

        <div className="px-4 py-6 sm:px-5 lg:px-6">
          <div className="flex flex-wrap items-baseline gap-2 font-mono text-3xl font-bold tabular-nums text-emerald-400">
            <span>${formatEarnedUsd(earnedUsd)}+</span>
            <span className="hidden items-center gap-1.5 text-xs font-semibold text-emerald-300">
              Live
            </span>
          </div>
          <div className="mt-1 text-sm font-semibold text-white">User Earned</div>
          <p className="mt-1 text-xs text-slate-400">
            Our members earn steady dollar profits daily through precision signal entries and risk control.
          </p>
        </div>

        <div className="px-4 py-6 sm:px-5 lg:px-6">
          <div className="font-mono text-3xl font-bold tabular-nums text-white">
            {payoutRate}%
          </div>
          <div className="mt-1 text-sm font-semibold text-white">Active Market Payouts</div>
          <p className="mt-1 text-xs text-slate-400">
            Live broker payout returns update automatically every minute across active Pocket Option and Quotex pairs.
          </p>
        </div>
      </section>

      {/* 4. 3-Step Getting Started Guide */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628]/90 backdrop-blur-sm p-5 sm:p-8">
        <div className="flex flex-col gap-2 text-center sm:text-left">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              How to Unlock Unlimited VIP Signals
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Follow three simple steps to verify your UID and run unlimited sessions.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5 border-t border-slate-800/80 pt-6">
          <div className="rounded-lg border border-slate-800/70 bg-[#060d18]/60 p-4">
            <div className="font-mono text-xs font-bold uppercase tracking-wider text-sky-400">Step 01</div>
            <h3 className="mt-1.5 font-display text-base font-semibold text-white">
              Launch Live Signal Bot
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Open the Bot Terminal to access real-time 24-hour AI trading signals across Pocket Option
              and Quotex OTC &amp; Live market pairs.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800/70 bg-[#060d18]/60 p-4">
            <div className="font-mono text-xs font-bold uppercase tracking-wider text-sky-400">Step 02</div>
            <h3 className="mt-1.5 font-display text-base font-semibold text-white">
              Register &amp; Fund $50+ Account
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Create your Pocket Option or Quotex account using our official referral link and deposit
              at least $50 into your personal trading wallet.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800/70 bg-[#060d18]/60 p-4">
            <div className="font-mono text-xs font-bold uppercase tracking-wider text-sky-400">Step 03</div>
            <h3 className="mt-1.5 font-display text-base font-semibold text-white">
              Verify UID &amp; Unlock VIP
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Enter your broker UID above to confirm your referral status and unlock unlimited VIP
              signals with built-in Martingale risk tracking.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Quiet Footer */}
      <footer className="border-t border-slate-800/80 pt-6 text-center text-xs leading-relaxed text-slate-400">
        <p className="mx-auto max-w-xl text-xs leading-relaxed text-slate-400">
          Precision 24-hour market signal engine designed for Pocket Option and Quotex traders.
          Always trade responsibly with disciplined Martingale risk management.
        </p>
        <p className="mt-2 font-display font-semibold text-white">
          TAEMRY FLUX
        </p>
      </footer>
    </div>
  );
};
