import React, { useState, useEffect, useCallback, useRef } from 'react';
import { TopBar, type NavTab } from './components/TopBar';
import { HomePage } from './components/HomePage';
import { MarketTicker } from './components/MarketTicker';
import { SignalDial } from './components/SignalDial';
import { MartingalePanel } from './components/MartingalePanel';
import { StrategyScanner } from './components/StrategyScanner';
import { HistoryView } from './components/HistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView, type PublicAppConfig } from './components/SettingsView';
import { VerifyAccessModal } from './components/VerifyAccessModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NetworkStatusBanner } from './components/NetworkStatusBanner';
import { AdminControlView } from './components/AdminControlView';
import { LiveCandlesBackground } from './components/LiveCandlesBackground';
import {
  getNotificationPermissionState,
  requestSignalNotificationPermission,
  showNotificationReadyBanner,
  showTradeSignalNotification,
  type NotificationPermissionState,
} from './lib/signalNotifications';
import {
  evaluateConnectionHealth,
  getPageTransitionDelayMs,
  resolveAppSurface,
  type ConnectionHealthReport,
} from './lib/domainAndNetwork';
import {
  applyMartingaleOutcome,
  calculateStake,
  computeAutoScanStrength,
  DEFAULT_PAYOUT_RATE,
  filterSignalsByVerifiedBroker,
  formatClock24h,
  generateTradingSignal,
  getAutoScanRotationState,
  getAvailableBrokers,
  getEffectiveBroker,
  getPairsForBroker,
  getTimeframesForBroker,
  resolveSignalOutcome,
  type AutoScanRotationState,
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
const NOTIF_SIGNALS_STORAGE_KEY = 'taemry_flux_notif_signals_v1';
const ACTIVE_TAB_STORAGE_KEY = 'taemry_flux_active_tab_v1';
const VIP_SESSION_STORAGE_KEY = 'taemry_flux_vip_session_v1';
const WORKSPACE_PREFS_STORAGE_KEY = 'taemry_flux_workspace_prefs_v1';
const DEFAULT_AUTO_UID = '808508050';

interface PersistedVipSession {
  token: string;
  broker: BrokerId;
  uid: string;
  deposit: number;
  multiBroker: boolean;
}

function loadPersistedVipSession(): PersistedVipSession {
  try {
    const raw = window.localStorage.getItem(VIP_SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedVipSession>;
      if (
        (parsed.broker === 'pocket_option' || parsed.broker === 'quotex') &&
        typeof parsed.uid === 'string' &&
        parsed.uid.trim() &&
        Number(parsed.deposit) >= 50
      ) {
        return {
          token: typeof parsed.token === 'string' ? parsed.token : '',
          broker: parsed.broker,
          uid: parsed.uid.trim().toUpperCase(),
          deposit: Number(parsed.deposit),
          multiBroker: Boolean(parsed.multiBroker),
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    token: '',
    broker: 'pocket_option',
    uid: DEFAULT_AUTO_UID,
    deposit: 500,
    multiBroker: true,
  };
}

function savePersistedVipSession(session: PersistedVipSession | null) {
  try {
    if (!session) {
      window.localStorage.removeItem(VIP_SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(VIP_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function loadPersistedWorkspacePrefs(): {
  broker: BrokerId;
  selectedPairId: string;
  selectedTimeframe: string;
} {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        broker?: string;
        selectedPairId?: string;
        selectedTimeframe?: string;
      };
      return {
        broker: parsed.broker === 'quotex' ? 'quotex' : 'pocket_option',
        selectedPairId: typeof parsed.selectedPairId === 'string' ? parsed.selectedPairId : '',
        selectedTimeframe:
          typeof parsed.selectedTimeframe === 'string' && parsed.selectedTimeframe
            ? parsed.selectedTimeframe
            : '1 min',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    broker: 'pocket_option',
    selectedPairId: '',
    selectedTimeframe: '1 min',
  };
}

function loadPersistedTradingState(): {
  signals?: TradingSignal[];
  baseStake?: number;
  payoutPercent?: number;
  stepIndex?: number;
  netPnl?: number;
} {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    if (Array.isArray(parsed.signals)) {
      parsed.signals = parsed.signals.filter(
        (s: unknown): s is TradingSignal =>
          Boolean(
            s &&
              typeof s === 'object' &&
              typeof (s as TradingSignal).id === 'string' &&
              typeof (s as TradingSignal).symbol === 'string' &&
              typeof (s as TradingSignal).direction === 'string'
          )
      );
    }
    return parsed;
  } catch {
    return {};
  }
}

export function App() {
  const initialSaved = useRef(loadPersistedTradingState()).current;
  const initialVipSession = useRef(loadPersistedVipSession()).current;
  const initialWorkspacePrefs = useRef(loadPersistedWorkspacePrefs()).current;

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
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'dashboard';
      }
      const savedTab = window.localStorage.getItem(ACTIVE_TAB_STORAGE_KEY);
      if (
        savedTab === 'home' ||
        savedTab === 'dashboard' ||
        savedTab === 'history' ||
        savedTab === 'analytics' ||
        savedTab === 'settings'
      ) {
        return savedTab;
      }
      return 'dashboard';
    } catch {
      return 'dashboard';
    }
  });
  const [isPageLoading, setIsPageLoading] = useState(false);
  const pageLoadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);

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
  const [broker, setBroker] = useState<BrokerId>(initialWorkspacePrefs.broker);

  // Auto-filled VIP UID State (persisted in localStorage + HttpOnly cookie)
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [authToken, setAuthToken] = useState(initialVipSession.token);
  const [verifiedBroker, setVerifiedBroker] = useState<BrokerId | null>(initialVipSession.broker);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(initialVipSession.uid);
  const [verifiedDeposit, setVerifiedDeposit] = useState(initialVipSession.deposit);
  const [isMultiBrokerUnlocked, setIsMultiBrokerUnlocked] = useState(initialVipSession.multiBroker);

  const [appConfig, setAppConfig] = useState<PublicAppConfig>({
    botShortcutEnabled: true,
    appDownloadEnabled: true,
    appPackageSizeMb: 35,
    appVersion: '2.4.0',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/app-config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.ok && data.config) {
          setAppConfig({
            botShortcutEnabled: data.config.botShortcutEnabled !== false,
            appDownloadEnabled: data.config.appDownloadEnabled !== false,
            appPackageSizeMb:
              typeof data.config.appPackageSizeMb === 'number'
                ? data.config.appPackageSizeMb
                : 35,
            appVersion:
              typeof data.config.appVersion === 'string' && data.config.appVersion.trim()
                ? data.config.appVersion.trim()
                : '2.4.0',
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [notifPermissionState, setNotifPermissionState] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [notifSignalsEnabled, setNotifSignalsEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(NOTIF_SIGNALS_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [notifStatusNote, setNotifStatusNote] = useState<string | null>(null);

  const isNotifSignalsActive = notifSignalsEnabled && notifPermissionState === 'granted';
  const notifSignalsEnabledRef = useRef(notifSignalsEnabled);
  notifSignalsEnabledRef.current = notifSignalsEnabled;

  useEffect(() => {
    try {
      window.localStorage.setItem(NOTIF_SIGNALS_STORAGE_KEY, notifSignalsEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }, [notifSignalsEnabled]);

  useEffect(() => {
    const syncPermission = () => {
      setNotifPermissionState(getNotificationPermissionState());
    };
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  const isBrokerLocked = Boolean(verifiedUid && verifiedBroker && !isMultiBrokerUnlocked);
  const effectiveBroker = isMultiBrokerUnlocked
    ? broker
    : getEffectiveBroker(broker, verifiedBroker, verifiedUid);
  const availableBrokers = isMultiBrokerUnlocked
    ? (['pocket_option', 'quotex'] as BrokerId[])
    : getAvailableBrokers(verifiedBroker, verifiedUid);
  const pairs = getPairsForBroker(effectiveBroker);
  const timeframes = getTimeframesForBroker(effectiveBroker);

  const [selectedPairId, setSelectedPairId] = useState<string>(initialWorkspacePrefs.selectedPairId);
  const [selectedTimeframe, setSelectedTimeframe] = useState<string>(
    initialWorkspacePrefs.selectedTimeframe
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        WORKSPACE_PREFS_STORAGE_KEY,
        JSON.stringify({
          broker,
          selectedPairId,
          selectedTimeframe,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [broker, selectedPairId, selectedTimeframe]);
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

  const requiresVipUnlock = false;
  const [autoScanNowMs, setAutoScanNowMs] = useState<number>(() => Date.now());
  const autoScanState: AutoScanRotationState = getAutoScanRotationState(pairs, autoScanNowMs);
  const lastAutoScanStrengthRef = useRef<number | null>(null);

  // 24-hour live clock tick in active visitor country UTC timezone + 1s Auto Scan pair rotation sync
  useEffect(() => {
    const syncClock = () => {
      const now = new Date();
      const next = formatClock24h(now, activeTimeZone);
      setLiveClock24h((prev) => (prev === next ? prev : next));
      setAutoScanNowMs(now.getTime());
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
    const timer = window.setInterval(fetchLiveQuotes, 8000);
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
          signals: signals.slice(0, 1000),
          baseStake,
          payoutPercent,
          stepIndex,
          netPnl,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [signals, baseStake, payoutPercent, stepIndex, netPnl]);

  const applyOutcomeAndUpdate = useCallback(
    (outcome: 'WIN' | 'LOSS', targetSignalId: string) => {
      const targetSignal =
        signals.find((s) => s.id === targetSignalId) ??
        (activeSignal && activeSignal.id === targetSignalId ? activeSignal : undefined);

      const finalOutcome: 'WIN' | 'LOSS' = outcome;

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
            isFreeTrial: false,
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

  const ensureAutoSessionToken = useCallback(async (): Promise<string> => {
    if (authToken) return authToken;
    const targetUid = verifiedUid || DEFAULT_AUTO_UID;
    const targetBroker = verifiedBroker || effectiveBroker || 'pocket_option';
    try {
      const res = await fetch('/api/verify-uid', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ broker: targetBroker, uid: targetUid }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && data.uidVerified) {
        const nextSession: PersistedVipSession = {
          token: data.token || '',
          broker: data.broker || targetBroker,
          uid: data.uid || targetUid,
          deposit: Number(data.deposit) || 500,
          multiBroker: Boolean(data.multiBroker),
        };
        setAuthToken(nextSession.token);
        setVerifiedBroker(nextSession.broker);
        setVerifiedUid(nextSession.uid);
        setVerifiedDeposit(nextSession.deposit);
        setIsMultiBrokerUnlocked(nextSession.multiBroker);
        savePersistedVipSession(nextSession);
        return nextSession.token;
      }
    } catch {
      // ignore transient network errors
    }
    return '';
  }, [authToken, verifiedUid, verifiedBroker, effectiveBroker]);

  const handleGenerateSignal = useCallback(() => {
    if (visibleActiveSignal?.outcome === 'PENDING') {
      return;
    }
    if (
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      connectionReport.status === 'offline'
    ) {
      setApiExecutionLog('Internet Error — Live server connection required.');
      return;
    }

    const activePairs = pairs.filter((p) => p.available !== false && p.payout > 0);
    const explicitPair = selectedPairId
      ? activePairs.find((p) => p.id === selectedPairId)
      : undefined;
    const tf = timeframes.find((t) => t.label === selectedTimeframe) ?? timeframes[0];
    if (activePairs.length === 0 || !tf) return;

    const currentStake = calculateStake(baseStake, stepIndex);
    setIsScanning(true);
    setApiExecutionLog(null);

    const pendingPermPromise =
      notifSignalsEnabledRef.current && getNotificationPermissionState() === 'default'
        ? requestSignalNotificationPermission().then((perm) => {
            setNotifPermissionState(perm);
            return perm;
          })
        : null;

    const fetchCandleAnalysis = async (candidate: MarketPair) => {
      const liveSpot = liveSpotMap[candidate.symbol];
      const basePrice =
        typeof liveSpot === 'number' && Number.isFinite(liveSpot) && liveSpot > 0
          ? liveSpot
          : candidate.basePrice;
      const params = new URLSearchParams({
        broker: effectiveBroker,
        symbol: candidate.symbol,
        market: candidate.market,
        seconds: String(tf.seconds),
        basePrice: String(basePrice),
        decimals: String(candidate.decimals),
      });
      const r = await fetch(`/api/market/candles?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!r.ok) return null;
      const payload = (await r.json().catch(() => null)) as {
        ok?: boolean;
        source?: string;
        spotPrice?: number;
        candles?: Array<{
          time: number;
          open: number;
          high: number;
          low: number;
          close: number;
          volume?: number;
        }>;
        analysis?: { strength?: number };
      } | null;
      if (!payload?.ok || !Array.isArray(payload.candles)) return null;
      return {
        pair:
          typeof payload.spotPrice === 'number' && payload.spotPrice > 0
            ? { ...candidate, basePrice: payload.spotPrice }
            : { ...candidate, basePrice },
        candles: payload.candles,
        source: payload.source || 'spot-anchored',
        strength: payload.analysis?.strength ?? 82,
      };
    };

    window.setTimeout(async () => {
      const tradeTime = new Date();
      const isAutoScan = !explicitPair;
      const autoRotation = getAutoScanRotationState(activePairs, tradeTime.getTime());
      let chosenPair: MarketPair = explicitPair ?? autoRotation.currentPair ?? activePairs[0];
      let chosenCandles:
        | Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>
        | undefined;
      let chosenSource: string | undefined;

      try {
        const targetPair = explicitPair ?? autoRotation.currentPair ?? activePairs[0];
        const analyzed = await fetchCandleAnalysis(targetPair);
        if (analyzed) {
          chosenPair = analyzed.pair;
          chosenCandles = analyzed.candles;
          chosenSource = analyzed.source;
        }
      } catch {
        // Fallback smoothly to local spot-anchored SMC analysis
      }

      const liveSpot = liveSpotMap[chosenPair.symbol];
      const livePair =
        typeof liveSpot === 'number' && Number.isFinite(liveSpot) && liveSpot > 0 && !chosenCandles
          ? { ...chosenPair, basePrice: liveSpot }
          : chosenPair;

      const generatedSignal = generateTradingSignal({
        pair: livePair,
        broker: effectiveBroker,
        timeframe: tf,
        candles: chosenCandles,
        dataSource: chosenSource,
        now: tradeTime,
      });

      let finalStrength = generatedSignal.strength;
      if (isAutoScan) {
        finalStrength = computeAutoScanStrength({
          rawStrength: generatedSignal.strength,
          previousStrength: lastAutoScanStrengthRef.current,
        });
        lastAutoScanStrengthRef.current = finalStrength;
      }

      const nextSignal: TradingSignal = {
        ...generatedSignal,
        strength: finalStrength,
        isFreeTrial: false,
      };
      const isSecondsTf = nextSignal.durationSeconds < 60;
      const entryClock = formatClock24h(new Date(nextSignal.entryTime), activeTimeZone);

      try {
        let activeToken = await ensureAutoSessionToken();
        let res = await fetch('/api/bot/signal', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          },
          body: JSON.stringify({
            pair: nextSignal.symbol,
            direction: nextSignal.direction,
            stake: currentStake,
          }),
        });
        if (res.status === 401 || res.status === 403) {
          const fallbackRes = await fetch('/api/verify-uid', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: JSON.stringify({
              broker: effectiveBroker,
              uid: DEFAULT_AUTO_UID,
            }),
          }).catch(() => null);
          const fallbackData = fallbackRes ? await fallbackRes.json().catch(() => null) : null;
          if (fallbackData?.ok && fallbackData.token) {
            activeToken = fallbackData.token;
            const nextSession: PersistedVipSession = {
              token: fallbackData.token,
              broker: fallbackData.broker || effectiveBroker,
              uid: fallbackData.uid || DEFAULT_AUTO_UID,
              deposit: Number(fallbackData.deposit) || 500,
              multiBroker: Boolean(fallbackData.multiBroker),
            };
            setAuthToken(nextSession.token);
            setVerifiedBroker(nextSession.broker);
            setVerifiedUid(nextSession.uid);
            setVerifiedDeposit(nextSession.deposit);
            setIsMultiBrokerUnlocked(nextSession.multiBroker);
            savePersistedVipSession(nextSession);

            res = await fetch('/api/bot/signal', {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                Authorization: `Bearer ${activeToken}`,
              },
              body: JSON.stringify({
                pair: nextSignal.symbol,
                direction: nextSignal.direction,
                stake: currentStake,
              }),
            });
          }
        }
        const resData = await res.json().catch(() => null);
        if (!res.ok || !resData?.ok || !resData.executed) {
          setIsScanning(false);
          setApiExecutionLog(
            resData?.message || 'Unable to execute live signal right now.'
          );
          return;
        }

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
        setApiExecutionLog(
          isSecondsTf
            ? `VIP Live · ${String(resData.broker).replace('_', ' ').toUpperCase()} · ${resData.uid} · $${resData.executed.stake} ${resData.executed.direction}`
            : `VIP Live · Place at ${entryClock} · ${String(resData.broker).replace('_', ' ').toUpperCase()} · ${resData.uid} · $${resData.executed.stake} ${resData.executed.direction}`
        );
        if (notifSignalsEnabledRef.current) {
          const perm = pendingPermPromise
            ? await pendingPermPromise
            : getNotificationPermissionState();
          if (perm === 'granted') {
            const actionLabel = nextSignal.direction === 'CALL' ? 'BUY' : 'SELL';
            void showTradeSignalNotification({
              signal: nextSignal,
              stake: currentStake,
              timeZone: activeTimeZone,
            }).then((sent) => {
              if (sent) {
                setNotifStatusNote(
                  `Notification sent: ${actionLabel} ${nextSignal.symbol} · Entry ${entryClock}`
                );
              }
            });
          }
        }
      } catch {
        setIsScanning(false);
        setApiExecutionLog('Internet Error — Unable to reach live server.');
      }
    }, 250);
  }, [
    ensureAutoSessionToken,
    visibleActiveSignal?.outcome,
    connectionReport.status,
    pairs,
    selectedPairId,
    timeframes,
    selectedTimeframe,
    baseStake,
    stepIndex,
    liveSpotMap,
    effectiveBroker,
    activeTimeZone,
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
      savePersistedVipSession({
        token,
        broker: nextBroker,
        uid,
        deposit,
        multiBroker: Boolean(multiBroker),
      });
      try {
        window.localStorage.removeItem('taemry_flux_pending_uid_v1');
      } catch {
        // Ignore storage errors
      }
      if (!multiBroker) {
        applyBrokerSelection(nextBroker);
      }
      if (activeSignal && activeSignal.broker !== nextBroker && !multiBroker) {
        setActiveSignal(null);
        setSecondsLeft(0);
        setLiveQuote(null);
        setApiExecutionLog(null);
      }
    },
    [activeSignal, applyBrokerSelection]
  );

  // Auto-fill and verify saved or default VIP UID session seamlessly on startup / refresh
  useEffect(() => {
    if (appSurface !== 'main') return;
    let active = true;

    const restoreSession = async () => {
      try {
        const saved = loadPersistedVipSession();
        const verifyRes = await fetch('/api/verify-uid', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            broker: saved.broker || 'pocket_option',
            uid: saved.uid || DEFAULT_AUTO_UID,
          }),
        });
        const verifyData = await verifyRes.json().catch(() => null);
        if (active && verifyData?.ok && verifyData.uidVerified) {
          const nextSession: PersistedVipSession = {
            token: verifyData.token || saved.token || '',
            broker: verifyData.broker || saved.broker || 'pocket_option',
            uid: verifyData.uid || saved.uid || DEFAULT_AUTO_UID,
            deposit: Number(verifyData.deposit) || saved.deposit || 500,
            multiBroker: Boolean(verifyData.multiBroker),
          };
          setAuthToken(nextSession.token);
          setVerifiedBroker(nextSession.broker);
          setVerifiedUid(nextSession.uid);
          setVerifiedDeposit(nextSession.deposit);
          setIsMultiBrokerUnlocked(nextSession.multiBroker);
          savePersistedVipSession(nextSession);
          return;
        }
      } catch {
        // Ignore transient startup network errors
      }

      try {
        const meRes = await fetch('/api/me', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (meRes.ok) {
          const meData = await meRes.json().catch(() => null);
          const u = meData?.user;
          if (
            active &&
            meData?.ok &&
            u?.uidVerified &&
            Number(u.deposit) >= 50 &&
            (u.broker === 'pocket_option' || u.broker === 'quotex') &&
            typeof u.uid === 'string' &&
            u.uid
          ) {
            handleUidVerified({
              token: '',
              broker: u.broker,
              uid: u.uid,
              deposit: Number(u.deposit),
              multiBroker: Boolean(u.multiBroker),
            });
          }
        }
      } catch {
        // Ignore transient startup network errors
      }
    };

    void restoreSession();
    return () => {
      active = false;
    };
  }, [appSurface, handleUidVerified]);

  const handleLogout = () => {
    fetch('/api/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    }).catch(() => {});
    try {
      window.localStorage.removeItem('taemry_flux_pending_uid_v1');
    } catch {
      // Ignore storage errors
    }
    savePersistedVipSession(null);
    setAuthToken('');
    setVerifiedBroker('pocket_option');
    setVerifiedUid(DEFAULT_AUTO_UID);
    setVerifiedDeposit(500);
    setIsMultiBrokerUnlocked(true);
    setApiExecutionLog(null);
  };

  const dispatchNotificationBanner = useCallback(async () => {
    const currentStake = calculateStake(baseStake, stepIndex);
    if (visibleActiveSignal) {
      const sent = await showTradeSignalNotification({
        signal: visibleActiveSignal,
        stake: currentStake,
        timeZone: activeTimeZone,
      });
      setNotifStatusNote(
        sent
          ? `Signal pushed to your notification bar (${visibleActiveSignal.symbol}).`
          : 'Unable to show notification — check browser notification settings.'
      );
      return;
    }

    const activePairs = pairs.filter((p) => p.available !== false && p.payout > 0);
    const targetPair =
      (selectedPairId ? activePairs.find((p) => p.id === selectedPairId) : undefined) ??
      autoScanState.currentPair ??
      activePairs[0];
    const tf = timeframes.find((t) => t.label === selectedTimeframe) ?? timeframes[0];
    if (!targetPair || !tf) return;

    const sent = await showNotificationReadyBanner({
      broker: effectiveBroker,
      symbol: targetPair.symbol,
      market: targetPair.market,
      timeframe: tf.label,
      seconds: tf.seconds,
      basePrice: liveSpotMap[targetPair.symbol] || targetPair.basePrice,
      decimals: targetPair.decimals,
      stake: currentStake,
    });
    setNotifStatusNote(
      sent
        ? 'Notification Trade Signals active — tap "New Signal" in the notification bar anytime.'
        : 'Unable to show notification — check browser notification settings.'
    );
  }, [
    activeTimeZone,
    autoScanState.currentPair,
    baseStake,
    effectiveBroker,
    liveSpotMap,
    pairs,
    selectedPairId,
    selectedTimeframe,
    stepIndex,
    timeframes,
    visibleActiveSignal,
  ]);

  const handleToggleNotifSignals = useCallback(async () => {
    if (isNotifSignalsActive) {
      setNotifSignalsEnabled(false);
      setNotifStatusNote('Notification trade signals paused.');
      return;
    }

    const perm = await requestSignalNotificationPermission();
    setNotifPermissionState(perm);
    if (perm === 'granted') {
      setNotifSignalsEnabled(true);
      await dispatchNotificationBanner();
      return;
    }

    setNotifSignalsEnabled(false);
    if (perm === 'unsupported') {
      setNotifStatusNote('Browser notifications are not supported on this device/browser.');
    } else {
      setNotifStatusNote(
        'Notification permission blocked — allow Notifications in Chrome site settings to receive signals.'
      );
    }
  }, [dispatchNotificationBanner, isNotifSignalsActive]);

  const handleSendSignalNotification = useCallback(async () => {
    const perm = await requestSignalNotificationPermission();
    setNotifPermissionState(perm);
    if (perm !== 'granted') {
      setNotifSignalsEnabled(false);
      setNotifStatusNote(
        perm === 'unsupported'
          ? 'Browser notifications are not supported on this device/browser.'
          : 'Allow Notifications in Chrome site settings first.'
      );
      return;
    }
    if (!notifSignalsEnabled) {
      setNotifSignalsEnabled(true);
    }
    await dispatchNotificationBanner();
  }, [dispatchNotificationBanner, notifSignalsEnabled]);

  const handleGenerateSignalRef = useRef(handleGenerateSignal);
  handleGenerateSignalRef.current = handleGenerateSignal;
  const visibleActiveSignalRef = useRef(visibleActiveSignal);
  visibleActiveSignalRef.current = visibleActiveSignal;
  const stakeRef = useRef(calculateStake(baseStake, stepIndex));
  stakeRef.current = calculateStake(baseStake, stepIndex);
  const activeTimeZoneRef = useRef(activeTimeZone);
  activeTimeZoneRef.current = activeTimeZone;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const msgType = event.data?.type;
      if (msgType === 'TAEMRY_REQUEST_NEXT_SIGNAL') {
        const current = visibleActiveSignalRef.current;
        if (current && current.outcome === 'PENDING') {
          void showTradeSignalNotification({
            signal: current,
            stake: stakeRef.current,
            timeZone: activeTimeZoneRef.current,
          });
          return;
        }
        handleGenerateSignalRef.current();
      } else if (msgType === 'TAEMRY_OPEN_TERMINAL') {
        setActiveTab('dashboard');
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, []);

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
          isNotifSignalsActive={isNotifSignalsActive}
          onToggleNotifSignals={() => void handleToggleNotifSignals()}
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
                  isMultiBrokerUnlocked={isMultiBrokerUnlocked}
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
                      requiresVipUnlock={requiresVipUnlock}
                      autoScanState={autoScanState}
                      isNotifSignalsActive={isNotifSignalsActive}
                      notifStatusNote={notifStatusNote}
                      onToggleNotifSignals={() => void handleToggleNotifSignals()}
                      onSendSignalNotification={() => void handleSendSignalNotification()}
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
                  isMultiBrokerUnlocked={isMultiBrokerUnlocked}
                  timezonePreference={timezonePreference}
                  activeTimeZone={activeTimeZone}
                  timezoneLabel={timezoneLabel}
                  utcOffsetLabel={utcOffsetLabel}
                  liveClock24h={liveClock24h}
                  appConfig={appConfig}
                  onChangeTimezone={handleChangeTimezone}
                  onOpenVerify={() => setIsVerifyModalOpen(true)}
                  onLogout={handleLogout}
                  isNotifSignalsActive={isNotifSignalsActive}
                  notifPermissionState={notifPermissionState}
                  onToggleNotifSignals={() => void handleToggleNotifSignals()}
                  onSendSignalNotification={() => void handleSendSignalNotification()}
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
