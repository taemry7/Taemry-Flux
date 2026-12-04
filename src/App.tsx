import React, { useState, useEffect, useCallback, useRef } from 'react';
import { TopBar, type NavTab } from './components/TopBar';
import { HomePage } from './components/HomePage';
import { MarketTicker } from './components/MarketTicker';
import { SignalDial } from './components/SignalDial';
import { MartingalePanel } from './components/MartingalePanel';
import { StrategyScanner } from './components/StrategyScanner';
import { HistoryView } from './components/HistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';
import { VerifyAccessModal } from './components/VerifyAccessModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NetworkStatusBanner } from './components/NetworkStatusBanner';
import { AdminControlView } from './components/AdminControlView';
import { LiveCandlesBackground } from './components/LiveCandlesBackground';
import {
  evaluateConnectionHealth,
  getPageTransitionDelayMs,
  resolveAppSurface,
  type ConnectionHealthReport,
} from './lib/domainAndNetwork';
import {
  applyMartingaleOutcome,
  calculateStake,
  canGenerateSignal,
  DEFAULT_PAYOUT_RATE,
  filterSignalsByVerifiedBroker,
  formatClock24h,
  FREE_SIGNAL_LIMIT,
  generateTradingSignal,
  getAvailableBrokers,
  getEffectiveBroker,
  getPairsForBroker,
  getTimeframesForBroker,
  resolveSignalOutcome,
  type BrokerId,
  type MarketPair,
  type TradingSignal,
} from './lib/botEngine';
import {
  detectVisitorTimezone,
  getTimezoneDisplayName,
  getUtcOffsetLabel,
  isValidTimeZone,
} from './lib/timezone';

const STORAGE_KEY = 'taemry_flux_trading_state_v1';
const TIMEZONE_STORAGE_KEY = 'taemry_flux_timezone_v1';
const LEGACY_STORAGE_KEY = 'apexsignal_trading_state_v1';

function loadPersistedTradingState(): {
  signals?: TradingSignal[];
  baseStake?: number;
  payoutPercent?: number;
  stepIndex?: number;
  netPnl?: number;
  freeSignalsUsed?: number;
} {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function App() {
  const initialSaved = useRef(loadPersistedTradingState()).current;

  const [appSurface, setAppSurface] = useState<'main' | 'admin'>(() => {
    try {
      return resolveAppSurface(
        window.location.hostname,
        window.location.pathname,
        window.location.search,
        window.location.hash
      );
    } catch {
      return 'main';
    }
  });

  useEffect(() => {
    const syncSurface = () => {
      try {
        setAppSurface(
          resolveAppSurface(
            window.location.hostname,
            window.location.pathname,
            window.location.search,
            window.location.hash
          )
        );
      } catch {
        setAppSurface('main');
      }
    };
    window.addEventListener('popstate', syncSurface);
    window.addEventListener('hashchange', syncSurface);
    return () => {
      window.removeEventListener('popstate', syncSurface);
      window.removeEventListener('hashchange', syncSurface);
    };
  }, []);

  const [connectionReport, setConnectionReport] = useState<ConnectionHealthReport>(() =>
    evaluateConnectionHealth({
      navigatorOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      healthOk: true,
      latencyMs: null,
    })
  );
  const [isCheckingNetwork, setIsCheckingNetwork] = useState(false);

  const checkNetworkHealth = useCallback(async () => {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const conn = (nav as (Navigator & { connection?: { effectiveType?: string; rtt?: number } }) | null)?.connection;

    if (nav && !nav.onLine) {
      setConnectionReport(
        evaluateConnectionHealth({
          navigatorOnline: false,
          healthOk: false,
          latencyMs: null,
          effectiveType: conn?.effectiveType,
          rtt: conn?.rtt,
        })
      );
      return;
    }

    setIsCheckingNetwork(true);
    const start = performance.now();
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch('/api/health', {
          cache: 'no-store',
          signal: controller.signal,
        });
        window.clearTimeout(timeout);
        if (res.ok || attempt === 1) {
          const latencyMs = Math.round(performance.now() - start);
          setConnectionReport(
            evaluateConnectionHealth({
              navigatorOnline: nav ? nav.onLine : true,
              healthOk: res.ok,
              latencyMs,
              effectiveType: conn?.effectiveType,
              rtt: conn?.rtt,
            })
          );
          setIsCheckingNetwork(false);
          return;
        }
      } catch {
        window.clearTimeout(timeout);
        if (attempt === 1) {
          setConnectionReport(
            evaluateConnectionHealth({
              navigatorOnline: false,
              healthOk: false,
              latencyMs: null,
              effectiveType: conn?.effectiveType,
              rtt: conn?.rtt,
            })
          );
          setIsCheckingNetwork(false);
          return;
        }
      }
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }
    setIsCheckingNetwork(false);
  }, []);

  useEffect(() => {
    checkNetworkHealth();
    const timer = window.setInterval(checkNetworkHealth, 15000);
    const onOnline = () => {
      checkNetworkHealth();
    };
    const onOffline = () => {
      setConnectionReport(
        evaluateConnectionHealth({
          navigatorOnline: false,
          healthOk: false,
          latencyMs: null,
        })
      );
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [checkNetworkHealth]);

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    try {
      return new URLSearchParams(window.location.search).get('autostart') === '1'
        ? 'dashboard'
        : 'home';
    } catch {
      return 'home';
    }
  });
  const [isPageLoading, setIsPageLoading] = useState(false);
  const pageLoadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pageLoadTimerRef.current !== null) {
        window.clearTimeout(pageLoadTimerRef.current);
      }
    };
  }, []);

  const handleSelectTab = useCallback(
    (nextTab: NavTab) => {
      if (nextTab === activeTab) return;
      if (pageLoadTimerRef.current !== null) {
        window.clearTimeout(pageLoadTimerRef.current);
        pageLoadTimerRef.current = null;
      }
      const delayMs = getPageTransitionDelayMs(connectionReport);
      if (delayMs > 0) {
        setIsPageLoading(true);
        pageLoadTimerRef.current = window.setTimeout(() => {
          setActiveTab(nextTab);
          setIsPageLoading(false);
          pageLoadTimerRef.current = null;
        }, delayMs);
      } else {
        setIsPageLoading(false);
        setActiveTab(nextTab);
      }
    },
    [activeTab, connectionReport]
  );
  const [broker, setBroker] = useState<BrokerId>('pocket_option');

  // Auth & $50+ Deposit Referral UID State (Bearer token kept strictly in JS memory)
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [authToken, setAuthToken] = useState('');
  const [verifiedBroker, setVerifiedBroker] = useState<BrokerId | null>(null);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [verifiedDeposit, setVerifiedDeposit] = useState(0);
  const [isMultiBrokerUnlocked, setIsMultiBrokerUnlocked] = useState(false);

  const isBrokerLocked = Boolean(verifiedUid && verifiedBroker && !isMultiBrokerUnlocked);
  const effectiveBroker = isMultiBrokerUnlocked
    ? broker
    : getEffectiveBroker(broker, verifiedBroker, verifiedUid);
  const availableBrokers = isMultiBrokerUnlocked
    ? (['pocket_option', 'quotex'] as BrokerId[])
    : getAvailableBrokers(verifiedBroker, verifiedUid);
  const pairs = getPairsForBroker(effectiveBroker);
  const timeframes = getTimeframesForBroker(effectiveBroker);

  const [selectedPairId, setSelectedPairId] = useState<string>('');
  const [selectedTimeframe, setSelectedTimeframe] = useState<string>('1 min');
  const [detectedTimezone] = useState<string>(() => detectVisitorTimezone());
  const [timezonePreference, setTimezonePreference] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(TIMEZONE_STORAGE_KEY);
      if (saved && (saved === 'auto' || isValidTimeZone(saved))) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });
  const activeTimeZone =
    timezonePreference === 'auto' ? detectedTimezone : timezonePreference;
  const utcOffsetLabel = getUtcOffsetLabel(activeTimeZone);
  const timezoneLabel = getTimezoneDisplayName(activeTimeZone);
  const handleChangeTimezone = useCallback((nextPref: string) => {
    const valid = nextPref === 'auto' || isValidTimeZone(nextPref) ? nextPref : 'auto';
    setTimezonePreference(valid);
    try {
      window.localStorage.setItem(TIMEZONE_STORAGE_KEY, valid);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [liveClock24h, setLiveClock24h] = useState<string>(() =>
    formatClock24h(new Date(), activeTimeZone)
  );

  const [isScanning, setIsScanning] = useState(false);
  const [activeSignal, setActiveSignal] = useState<TradingSignal | null>(null);
  const [entryWaitSeconds, setEntryWaitSeconds] = useState(0);
  const [entryTotalWaitSeconds, setEntryTotalWaitSeconds] = useState(1);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [liveQuote, setLiveQuote] = useState<string | null>(null);
  const [apiExecutionLog, setApiExecutionLog] = useState<string | null>(null);
  const [signals, setSignals] = useState<TradingSignal[]>(
    Array.isArray(initialSaved.signals) ? initialSaved.signals : []
  );

  // Free trial counter for unverified users (3/3 guaranteed WIN before Unlock VIP)
  const [freeSignalsUsed, setFreeSignalsUsed] = useState(
    typeof initialSaved.freeSignalsUsed === 'number' && initialSaved.freeSignalsUsed >= 0
      ? Math.min(FREE_SIGNAL_LIMIT, Math.floor(initialSaved.freeSignalsUsed))
      : 0
  );

  // Martingale Risk State
  const baseStake =
    typeof initialSaved.baseStake === 'number' && initialSaved.baseStake >= 1 ? initialSaved.baseStake : 10;
  const payoutPercent =
    typeof initialSaved.payoutPercent === 'number'
      ? initialSaved.payoutPercent
      : Math.round(DEFAULT_PAYOUT_RATE * 100);
  const [stepIndex, setStepIndex] = useState(
    typeof initialSaved.stepIndex === 'number' ? initialSaved.stepIndex : 0
  );
  const [netPnl, setNetPnl] = useState(typeof initialSaved.netPnl === 'number' ? initialSaved.netPnl : 0);

  const visibleSignals = isMultiBrokerUnlocked
    ? signals
    : filterSignalsByVerifiedBroker(signals, verifiedBroker, verifiedUid);
  const visibleActiveSignal =
    activeSignal && isBrokerLocked && activeSignal.broker !== effectiveBroker ? null : activeSignal;
  const visibleNetPnl = isBrokerLocked
    ? +visibleSignals.reduce((sum, s) => sum + (s.pnlDelta || 0), 0).toFixed(2)
    : netPnl;

  const signalAccess = canGenerateSignal({
    verifiedUid,
    freeSignalsUsed,
    activeOutcome: visibleActiveSignal?.outcome ?? null,
  });

  // 24-hour live clock tick in active visitor country UTC timezone
  useEffect(() => {
    const syncClock = () => {
      const next = formatClock24h(new Date(), activeTimeZone);
      setLiveClock24h((prev) => (prev === next ? prev : next));
    };
    syncClock();
    const clockTimer = window.setInterval(syncClock, 250);
    return () => window.clearInterval(clockTimer);
  }, [activeTimeZone]);

  // Sync live market spot rate on active pair selection
  const [liveSpotMap, setLiveSpotMap] = useState<Record<string, number>>({});
  useEffect(() => {
    let active = true;
    const fetchLiveQuotes = () => {
      fetch('/api/market/quotes')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.ok && data.quotes && typeof data.quotes === 'object') {
            setLiveSpotMap(data.quotes);
          }
        })
        .catch(() => {});
    };
    fetchLiveQuotes();
    const timer = window.setInterval(fetchLiveQuotes, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Persist non-sensitive trading workspace state
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          signals: signals.slice(0, 100),
          baseStake,
          payoutPercent,
          stepIndex,
          netPnl,
          freeSignalsUsed,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [signals, baseStake, payoutPercent, stepIndex, netPnl, freeSignalsUsed]);

  const applyOutcomeAndUpdate = useCallback(
    (outcome: 'WIN' | 'LOSS', targetSignalId: string) => {
      const targetSignal =
        signals.find((s) => s.id === targetSignalId) ??
        (activeSignal && activeSignal.id === targetSignalId ? activeSignal : undefined);

      // Guarantee 100% WIN on free trial signals
      const finalOutcome: 'WIN' | 'LOSS' = targetSignal?.isFreeTrial ? 'WIN' : outcome;

      const effectivePayout =
        targetSignal?.payout && targetSignal.payout > 0
          ? targetSignal.payout / 100
          : payoutPercent / 100;

      const result = applyMartingaleOutcome(
        { baseStake, stepIndex, netPnl },
        finalOutcome,
        effectivePayout
      );

      setStepIndex(result.stepIndex);
      setNetPnl(result.netPnl);
      setApiExecutionLog(null);

      setSignals((prev) =>
        prev.map((s) =>
          s.id === targetSignalId
            ? {
                ...s,
                outcome: finalOutcome,
                stakeUsed: result.stake,
                stepMultiplier: result.multiplierUsed,
                pnlDelta: result.delta,
              }
            : s
        )
      );

      setActiveSignal((prev) =>
        prev && prev.id === targetSignalId
          ? {
              ...prev,
              outcome: finalOutcome,
              stakeUsed: result.stake,
              stepMultiplier: result.multiplierUsed,
              pnlDelta: result.delta,
            }
          : prev
      );
    },
    [activeSignal, baseStake, netPnl, payoutPercent, signals, stepIndex]
  );

  const applyOutcomeRef = useRef(applyOutcomeAndUpdate);
  applyOutcomeRef.current = applyOutcomeAndUpdate;
  const pairsRef = useRef(pairs);
  pairsRef.current = pairs;
  const lastQuoteSecRef = useRef<number>(-1);
  const settledSignalIdRef = useRef<string | null>(null);

  // Pre-entry countdown until scheduled Place at time, then trade countdown + automatic settlement
  useEffect(() => {
    if (!activeSignal || activeSignal.outcome !== 'PENDING') {
      setEntryWaitSeconds(0);
      return;
    }

    const entryAtMs = Date.parse(activeSignal.entryTime || activeSignal.createdAt);
    const expiryAtMs = entryAtMs + activeSignal.durationSeconds * 1000;
    lastQuoteSecRef.current = -1;

    const syncCountdown = () => {
      const nowMs = Date.now();
      if (nowMs < entryAtMs) {
        const waitSec = Math.max(1, Math.ceil((entryAtMs - nowMs) / 1000));
        setEntryWaitSeconds((prev) => (prev === waitSec ? prev : waitSec));
        setSecondsLeft((prev) =>
          prev === activeSignal.durationSeconds ? prev : activeSignal.durationSeconds
        );
        return;
      }

      setEntryWaitSeconds((prev) => (prev === 0 ? prev : 0));
      const remSec = Math.max(0, Math.ceil((expiryAtMs - nowMs) / 1000));
      setSecondsLeft((prev) => (prev === remSec ? prev : remSec));

      if (remSec <= 0) {
        if (settledSignalIdRef.current !== activeSignal.id) {
          settledSignalIdRef.current = activeSignal.id;
          const outcome = resolveSignalOutcome({
            strength: activeSignal.strength,
            isFreeTrial: activeSignal.isFreeTrial,
          });
          applyOutcomeRef.current(outcome, activeSignal.id);
        }
        return;
      }

      if (lastQuoteSecRef.current !== remSec) {
        lastQuoteSecRef.current = remSec;
        const matchedPair = pairsRef.current.find((p) => p.id === activeSignal.pairId);
        const decimals = matchedPair?.decimals ?? 4;
        const entryNum = Number(activeSignal.entryPrice);
        if (Number.isFinite(entryNum)) {
          const directionBias = activeSignal.direction === 'CALL' ? 1 : -1;
          const delta = (Math.random() - 0.35 * -directionBias) * (entryNum * 0.00045);
          setLiveQuote((entryNum + delta).toFixed(decimals));
        }
      }
    };

    syncCountdown();
    const timer = window.setInterval(syncCountdown, 250);
    return () => window.clearInterval(timer);
  }, [activeSignal]);

  const handleSelectTickerPair = (pair: MarketPair) => {
    setSelectedPairId(pair.id);
    handleSelectTab('dashboard');
  };

  const applyBrokerSelection = useCallback(
    (nextBroker: BrokerId) => {
      setBroker(nextBroker);
      const nextPairs = getPairsForBroker(nextBroker);
      if (selectedPairId && !nextPairs.some((p) => p.id === selectedPairId)) {
        setSelectedPairId('');
      }
      const nextTimeframes = getTimeframesForBroker(nextBroker);
      if (!nextTimeframes.some((t) => t.label === selectedTimeframe)) {
        const defaultTf = nextTimeframes.find((t) => t.label === '1 min') ?? nextTimeframes[0];
        if (defaultTf) {
          setSelectedTimeframe(defaultTf.label);
        }
      }
    },
    [selectedPairId, selectedTimeframe]
  );

  const handleChangeBroker = (nextBroker: BrokerId) => {
    if (isBrokerLocked && verifiedBroker && nextBroker !== verifiedBroker) {
      return;
    }
    applyBrokerSelection(nextBroker);
  };

  const handleGenerateSignal = useCallback(() => {
    const access = canGenerateSignal({
      verifiedUid,
      freeSignalsUsed,
      activeOutcome: visibleActiveSignal?.outcome ?? null,
    });
    if (!access.allowed) {
      if (access.requiresVipUnlock) {
        setIsVerifyModalOpen(true);
      }
      return;
    }

    const activePairs = pairs.filter((p) => p.available !== false && p.payout > 0);
    const pair = activePairs.find((p) => p.id === selectedPairId) ?? activePairs[0];
    const tf = timeframes.find((t) => t.label === selectedTimeframe) ?? timeframes[0];
    if (!pair || !tf) return;

    const currentStake = calculateStake(baseStake, stepIndex);
    const nextUsedCount = access.isFreeTrial ? freeSignalsUsed + 1 : freeSignalsUsed;
    setIsScanning(true);
    setApiExecutionLog(null);

    window.setTimeout(() => {
      const tradeTime = new Date();
      const liveSpot = liveSpotMap[pair.symbol];
      const livePair =
        typeof liveSpot === 'number' && Number.isFinite(liveSpot) && liveSpot > 0
          ? { ...pair, basePrice: liveSpot }
          : pair;
      const nextSignal: TradingSignal = {
        ...generateTradingSignal({
          pair: livePair,
          broker: effectiveBroker,
          timeframe: tf,
          now: tradeTime,
        }),
        isFreeTrial: access.isFreeTrial,
      };
      const isSecondsTf = nextSignal.durationSeconds < 60;
      const entryClock = formatClock24h(new Date(nextSignal.entryTime), activeTimeZone);
      const waitSec = isSecondsTf
        ? 0
        : Math.max(0, Math.ceil((Date.parse(nextSignal.entryTime) - Date.now()) / 1000));
      setIsScanning(false);
      setActiveSignal(nextSignal);
      setEntryWaitSeconds(waitSec);
      setEntryTotalWaitSeconds(Math.max(1, waitSec));
      setSecondsLeft(nextSignal.durationSeconds);
      setLiveQuote(nextSignal.entryPrice);
      setSignals((prev) => [nextSignal, ...prev]);
      if (access.isFreeTrial) {
        setFreeSignalsUsed(nextUsedCount);
      }

      if (authToken && verifiedUid) {
        fetch('/api/bot/signal', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            pair: nextSignal.symbol,
            direction: nextSignal.direction,
            stake: currentStake,
          }),
        })
          .then((r) => r.json())
          .then((resData) => {
            if (resData?.ok && resData.executed) {
              setApiExecutionLog(
                isSecondsTf
                  ? `VIP Active · ${String(resData.broker).replace('_', ' ').toUpperCase()} · ${resData.uid} · $${resData.executed.stake} ${resData.executed.direction}`
                  : `VIP Scheduled for ${entryClock} · ${String(resData.broker).replace('_', ' ').toUpperCase()} · ${resData.uid} · $${resData.executed.stake} ${resData.executed.direction}`
              );
            } else {
              setApiExecutionLog(
                resData?.message ||
                  (isSecondsTf
                    ? `${nextSignal.direction} Active · ${nextSignal.timeframe}`
                    : `Place ${nextSignal.direction} at ${entryClock} · Scheduled`)
              );
            }
          })
          .catch(() => {
            setApiExecutionLog(
              isSecondsTf
                ? `${nextSignal.direction} Active · ${nextSignal.timeframe} (API offline).`
                : `Place ${nextSignal.direction} at ${entryClock} (API offline).`
            );
          });
      } else {
        setApiExecutionLog(
          isSecondsTf
            ? `${nextSignal.direction} Active · ${nextSignal.timeframe} (${utcOffsetLabel})`
            : `Place ${nextSignal.direction} at ${entryClock} (${utcOffsetLabel})`
        );
      }
    }, 450);
  }, [
    activeTimeZone,
    utcOffsetLabel,
    visibleActiveSignal?.outcome,
    authToken,
    baseStake,
    effectiveBroker,
    freeSignalsUsed,
    liveSpotMap,
    pairs,
    selectedPairId,
    selectedTimeframe,
    stepIndex,
    timeframes,
    verifiedUid,
  ]);

  const handleUidVerified = useCallback(
    ({
      token,
      broker: nextBroker,
      uid,
      deposit,
      multiBroker,
    }: {
      token: string;
      broker: BrokerId;
      uid: string;
      deposit: number;
      multiBroker?: boolean;
    }) => {
      setAuthToken(token);
      setVerifiedBroker(nextBroker);
      setVerifiedUid(uid);
      setVerifiedDeposit(deposit);
      setIsMultiBrokerUnlocked(Boolean(multiBroker));
      applyBrokerSelection(nextBroker);
      if (activeSignal && activeSignal.broker !== nextBroker && !multiBroker) {
        setActiveSignal(null);
        setSecondsLeft(0);
        setLiveQuote(null);
        setApiExecutionLog(null);
      }
    },
    [activeSignal, applyBrokerSelection]
  );

  const handleLogout = () => {
    if (authToken) {
      fetch('/api/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken('');
    setVerifiedBroker(null);
    setVerifiedUid(null);
    setVerifiedDeposit(0);
    setIsMultiBrokerUnlocked(false);
    setApiExecutionLog(null);
  };

  return (
    <div
      className={`relative isolate min-h-screen text-slate-100 ${
        appSurface === 'admin' || activeTab === 'home' ? 'pb-6 md:pb-10' : 'pb-20 md:pb-10'
      }`}
    >
      <LiveCandlesBackground />

      <NetworkStatusBanner
        report={connectionReport}
        isChecking={isCheckingNetwork}
        onRetry={checkNetworkHealth}
      />

      {appSurface === 'admin' ? (
        <div className="relative z-10">
          <AdminControlView />
        </div>
      ) : (
      <div className="relative z-10">
        <TopBar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          verifiedBroker={verifiedBroker}
          verifiedUid={verifiedUid}
          verifiedDeposit={verifiedDeposit}
          onOpenVerify={() => setIsVerifyModalOpen(true)}
        />

        <MarketTicker
          pairs={pairs}
          selectedPairId={selectedPairId}
          onSelectPair={handleSelectTickerPair}
          interactive={activeTab !== 'home'}
        />

        <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
          {isPageLoading ? (
            <div
              data-testid="slow-page-loader"
              role="status"
              aria-live="polite"
              className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0b1628]/90 p-8 text-center"
            >
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
              <p className="mt-3 text-sm font-medium text-slate-300">Loading page...</p>
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomePage
                  broker={effectiveBroker}
                  verifiedBroker={verifiedBroker}
                  verifiedUid={verifiedUid}
                  verifiedDeposit={verifiedDeposit}
                  onStartBot={() => handleSelectTab('dashboard')}
                  onUidVerified={handleUidVerified}
                />
              )}

              {activeTab === 'dashboard' && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                  <div className="lg:col-span-7">
                    <SignalDial
                      broker={effectiveBroker}
                      availableBrokers={availableBrokers}
                      isBrokerLocked={isBrokerLocked}
                      onChangeBroker={handleChangeBroker}
                      pairs={pairs}
                      selectedPairId={selectedPairId}
                      onChangePair={setSelectedPairId}
                      timeframes={timeframes}
                      selectedTimeframe={selectedTimeframe}
                      onChangeTimeframe={setSelectedTimeframe}
                      liveClock24h={liveClock24h}
                      timeZone={activeTimeZone}
                      utcOffsetLabel={utcOffsetLabel}
                      timezoneLabel={timezoneLabel}
                      isScanning={isScanning}
                      activeSignal={visibleActiveSignal}
                      entryWaitSeconds={visibleActiveSignal ? entryWaitSeconds : 0}
                      entryTotalWaitSeconds={visibleActiveSignal ? entryTotalWaitSeconds : 1}
                      secondsLeft={visibleActiveSignal ? secondsLeft : 0}
                      liveQuote={visibleActiveSignal ? liveQuote : null}
                      apiExecutionLog={visibleActiveSignal || !isBrokerLocked ? apiExecutionLog : null}
                      verifiedUid={verifiedUid}
                      verifiedDeposit={verifiedDeposit}
                      requiresVipUnlock={signalAccess.requiresVipUnlock}
                      onOpenVerify={() => setIsVerifyModalOpen(true)}
                      onGenerateSignal={handleGenerateSignal}
                    />
                  </div>

                  <div className="space-y-6 lg:col-span-5">
                    <MartingalePanel
                      stepIndex={stepIndex}
                      tradesPlaced={visibleSignals.length}
                      tradesWon={visibleSignals.filter((s) => s.outcome === 'WIN').length}
                      tradesLost={visibleSignals.filter((s) => s.outcome === 'LOSS').length}
                      activeOutcome={visibleActiveSignal?.outcome ?? null}
                    />

                    <StrategyScanner
                      activeSignal={visibleActiveSignal}
                      recentSignals={visibleSignals}
                      timeZone={activeTimeZone}
                      onViewAllHistory={() => handleSelectTab('history')}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'history' && (
                <HistoryView
                  signals={visibleSignals}
                  timeZone={activeTimeZone}
                  onClearHistory={() => {
                    setSignals((prev) =>
                      isBrokerLocked ? prev.filter((s) => s.broker !== effectiveBroker) : []
                    );
                    setActiveSignal(null);
                    setNetPnl(0);
                    setStepIndex(0);
                    setLiveQuote(null);
                    setApiExecutionLog(null);
                  }}
                  onGoToDashboard={() => handleSelectTab('dashboard')}
                />
              )}

              {activeTab === 'analytics' && <AnalyticsView signals={visibleSignals} netPnl={visibleNetPnl} />}

              {activeTab === 'settings' && (
                <SettingsView
                  verifiedBroker={verifiedBroker}
                  verifiedUid={verifiedUid}
                  verifiedDeposit={verifiedDeposit}
                  timezonePreference={timezonePreference}
                  activeTimeZone={activeTimeZone}
                  timezoneLabel={timezoneLabel}
                  utcOffsetLabel={utcOffsetLabel}
                  liveClock24h={liveClock24h}
                  onChangeTimezone={handleChangeTimezone}
                  onOpenVerify={() => setIsVerifyModalOpen(true)}
                  onLogout={handleLogout}
                />
              )}
            </>
          )}
        </main>

      {activeTab !== 'home' && (
        <MobileBottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />
      )}

      <VerifyAccessModal
        isOpen={isVerifyModalOpen}
        onClose={() => setIsVerifyModalOpen(false)}
        verifiedUid={verifiedUid}
        verifiedDeposit={verifiedDeposit}
        defaultBroker={effectiveBroker}
        onUidVerified={handleUidVerified}
      />
      </div>
      )}
    </div>
  );
}

export default App;
