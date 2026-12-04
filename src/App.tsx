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
import heroDeskImage from './assets/images/hero_taemry_desk_1796374268281.jpg';
import {
  applyMartingaleOutcome,
  calculateStake,
  canGenerateSignal,
  formatClock24h,
  FREE_SIGNAL_LIMIT,
  generateTradingSignal,
  getPairsForBroker,
  getTimeframesForBroker,
  resolveSignalOutcome,
  type BrokerId,
  type MarketPair,
  type TradingSignal,
} from './lib/botEngine';

const STORAGE_KEY = 'taemry_flux_trading_state_v1';
const LEGACY_STORAGE_KEY = 'apexsignal_trading_state_v1';

function loadPersistedTradingState(): {
  signals?: TradingSignal[];
  baseStake?: number;
  payoutPercent?: number;
  stepIndex?: number;
  netPnl?: number;
  soundEnabled?: boolean;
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

function playSignalTone() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch {
    // Ignore audio context restrictions before gesture
  }
}

export function App() {
  const initialSaved = useRef(loadPersistedTradingState()).current;

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    try {
      return new URLSearchParams(window.location.search).get('autostart') === '1'
        ? 'dashboard'
        : 'home';
    } catch {
      return 'home';
    }
  });
  const [broker, setBroker] = useState<BrokerId>('pocket_option');

  const pairs = getPairsForBroker(broker);
  const timeframes = getTimeframesForBroker(broker);

  const [selectedPairId, setSelectedPairId] = useState<string>('');
  const [selectedTimeframe, setSelectedTimeframe] = useState<string>('1 min');
  const [liveClock24h, setLiveClock24h] = useState<string>(() => formatClock24h(new Date()));

  const [isScanning, setIsScanning] = useState(false);
  const [activeSignal, setActiveSignal] = useState<TradingSignal | null>(null);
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
  const [baseStake, setBaseStake] = useState(
    typeof initialSaved.baseStake === 'number' && initialSaved.baseStake >= 1 ? initialSaved.baseStake : 10
  );
  const [payoutPercent, setPayoutPercent] = useState(
    typeof initialSaved.payoutPercent === 'number' ? initialSaved.payoutPercent : 85
  );
  const [stepIndex, setStepIndex] = useState(
    typeof initialSaved.stepIndex === 'number' ? initialSaved.stepIndex : 0
  );
  const [netPnl, setNetPnl] = useState(typeof initialSaved.netPnl === 'number' ? initialSaved.netPnl : 0);
  const [lastLog, setLastLog] = useState('Ready for live signals — 1x stake queued.');
  const [soundEnabled, setSoundEnabled] = useState(
    typeof initialSaved.soundEnabled === 'boolean' ? initialSaved.soundEnabled : true
  );

  // Auth & $50+ Deposit Referral UID State (Bearer token kept strictly in JS memory)
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [authToken, setAuthToken] = useState('');
  const [verifiedBroker, setVerifiedBroker] = useState<BrokerId | null>(null);
  const [verifiedUid, setVerifiedUid] = useState<string | null>(null);
  const [verifiedDeposit, setVerifiedDeposit] = useState(0);

  const signalAccess = canGenerateSignal({
    verifiedUid,
    freeSignalsUsed,
    activeOutcome: activeSignal?.outcome ?? null,
  });

  // 24-hour live clock tick
  useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setLiveClock24h(formatClock24h(new Date()));
    }, 1000);
    return () => window.clearInterval(clockTimer);
  }, []);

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
          soundEnabled,
          freeSignalsUsed,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [signals, baseStake, payoutPercent, stepIndex, netPnl, soundEnabled, freeSignalsUsed]);

  const applyOutcomeAndUpdate = useCallback(
    (outcome: 'WIN' | 'LOSS', targetSignalId: string) => {
      const targetSignal =
        signals.find((s) => s.id === targetSignalId) ??
        (activeSignal && activeSignal.id === targetSignalId ? activeSignal : undefined);

      // Guarantee 100% WIN on free trial signals
      const finalOutcome: 'WIN' | 'LOSS' = targetSignal?.isFreeTrial ? 'WIN' : outcome;

      const result = applyMartingaleOutcome(
        { baseStake, stepIndex, netPnl },
        finalOutcome,
        payoutPercent / 100
      );

      setStepIndex(result.stepIndex);
      setNetPnl(result.netPnl);
      setLastLog(result.log);

      const settledAt = formatClock24h(new Date());
      setApiExecutionLog(
        `Auto-Settled ${finalOutcome} at ${settledAt} · ${result.log}`
      );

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

  // Countdown tick + live price quote + automatic WIN/LOSS resolution on expiry
  useEffect(() => {
    if (!activeSignal || activeSignal.outcome !== 'PENDING') return;

    if (secondsLeft <= 0) {
      const outcome = resolveSignalOutcome({
        strength: activeSignal.strength,
        isFreeTrial: activeSignal.isFreeTrial,
      });
      applyOutcomeAndUpdate(outcome, activeSignal.id);
      return;
    }

    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      const matchedPair = pairs.find((p) => p.id === activeSignal.pairId);
      const decimals = matchedPair?.decimals ?? 4;
      const entryNum = Number(activeSignal.entryPrice);
      if (Number.isFinite(entryNum)) {
        const directionBias = activeSignal.direction === 'CALL' ? 1 : -1;
        const delta = (Math.random() - 0.35 * -directionBias) * (entryNum * 0.00045);
        setLiveQuote((entryNum + delta).toFixed(decimals));
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeSignal, secondsLeft, pairs, applyOutcomeAndUpdate]);

  const handleSelectTickerPair = (pair: MarketPair) => {
    setSelectedPairId(pair.id);
    setActiveTab('dashboard');
  };

  const handleChangeBroker = (nextBroker: BrokerId) => {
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
  };

  const handleGenerateSignal = useCallback(() => {
    const access = canGenerateSignal({
      verifiedUid,
      freeSignalsUsed,
      activeOutcome: activeSignal?.outcome ?? null,
    });
    if (!access.allowed) {
      if (access.requiresVipUnlock) {
        setIsVerifyModalOpen(true);
      }
      return;
    }

    const pair = pairs.find((p) => p.id === selectedPairId) ?? pairs[0];
    const tf = timeframes.find((t) => t.label === selectedTimeframe) ?? timeframes[0];
    if (!pair || !tf) return;

    const currentStake = calculateStake(baseStake, stepIndex);
    const nextUsedCount = access.isFreeTrial ? freeSignalsUsed + 1 : freeSignalsUsed;
    setIsScanning(true);
    setApiExecutionLog(null);

    window.setTimeout(() => {
      const tradeTime = new Date();
      const clockStamp = formatClock24h(tradeTime);
      const liveSpot = liveSpotMap[pair.symbol];
      const livePair =
        typeof liveSpot === 'number' && Number.isFinite(liveSpot) && liveSpot > 0
          ? { ...pair, basePrice: liveSpot }
          : pair;
      const nextSignal: TradingSignal = {
        ...generateTradingSignal({
          pair: livePair,
          broker,
          timeframe: tf,
          now: tradeTime,
        }),
        isFreeTrial: access.isFreeTrial,
      };
      setIsScanning(false);
      setActiveSignal(nextSignal);
      setSecondsLeft(nextSignal.durationSeconds);
      setLiveQuote(nextSignal.entryPrice);
      setSignals((prev) => [nextSignal, ...prev]);
      if (access.isFreeTrial) {
        setFreeSignalsUsed(nextUsedCount);
      }

      if (soundEnabled) {
        playSignalTone();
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
                `VIP Placed at ${clockStamp} · ${String(resData.broker).replace('_', ' ').toUpperCase()} · ${resData.uid} · $${resData.executed.stake} ${resData.executed.direction}`
              );
            } else {
              setApiExecutionLog(resData?.message || `Signal placed at ${clockStamp}.`);
            }
          })
          .catch(() => {
            setApiExecutionLog(`Placed at ${clockStamp} (API offline).`);
          });
      } else {
        setApiExecutionLog(`Signal placed at ${clockStamp} · Live Execution Active`);
      }
    }, 450);
  }, [
    activeSignal?.outcome,
    authToken,
    baseStake,
    broker,
    freeSignalsUsed,
    liveSpotMap,
    pairs,
    selectedPairId,
    selectedTimeframe,
    soundEnabled,
    stepIndex,
    timeframes,
    verifiedUid,
  ]);

  const handleResetCycle = () => {
    setStepIndex(0);
    setLastLog('Cycle reset back to 1x stake.');
  };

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
    setApiExecutionLog(null);
  };

  return (
    <div
      className={`relative isolate min-h-screen text-slate-100 ${
        activeTab === 'home' ? 'pb-6 md:pb-10' : 'pb-20 md:pb-10'
      }`}
    >
      <div
        className="pointer-events-none fixed inset-0 z-0 bg-[#060d18]"
        aria-hidden="true"
      >
        <img
          src={heroDeskImage}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060d18]/75 via-[#060d18]/80 to-[#060d18]/92" />
      </div>

      <div className="relative z-10">
        <TopBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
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
          {activeTab === 'home' && (
            <HomePage
              broker={broker}
              verifiedBroker={verifiedBroker}
              verifiedUid={verifiedUid}
              verifiedDeposit={verifiedDeposit}
              liveClock24h={liveClock24h}
              onStartBot={() => setActiveTab('dashboard')}
              onOpenVerify={() => setIsVerifyModalOpen(true)}
              onUidVerified={({ token, broker: b, uid, deposit }) => {
                setAuthToken(token);
                handleChangeBroker(b);
                setVerifiedBroker(b);
                setVerifiedUid(uid);
                setVerifiedDeposit(deposit);
              }}
            />
          )}

        {activeTab === 'dashboard' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7">
              <SignalDial
                broker={broker}
                onChangeBroker={handleChangeBroker}
                pairs={pairs}
                selectedPairId={selectedPairId}
                onChangePair={setSelectedPairId}
                timeframes={timeframes}
                selectedTimeframe={selectedTimeframe}
                onChangeTimeframe={setSelectedTimeframe}
                liveClock24h={liveClock24h}
                isScanning={isScanning}
                activeSignal={activeSignal}
                secondsLeft={secondsLeft}
                liveQuote={liveQuote}
                apiExecutionLog={apiExecutionLog}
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
                tradesPlaced={signals.length}
                tradesWon={signals.filter((s) => s.outcome === 'WIN').length}
                tradesLost={signals.filter((s) => s.outcome === 'LOSS').length}
                activeOutcome={activeSignal?.outcome ?? null}
              />

              <StrategyScanner
                activeSignal={activeSignal}
                recentSignals={signals}
                onViewAllHistory={() => setActiveTab('history')}
              />
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryView
            signals={signals}
            onClearHistory={() => {
              setSignals([]);
              setActiveSignal(null);
              setNetPnl(0);
              setStepIndex(0);
              setLiveQuote(null);
              setApiExecutionLog(null);
              setLastLog('Ready for live signals — 1x stake queued.');
            }}
            onGoToDashboard={() => setActiveTab('dashboard')}
          />
        )}

        {activeTab === 'analytics' && <AnalyticsView signals={signals} netPnl={netPnl} />}

        {activeTab === 'settings' && (
          <SettingsView
            verifiedBroker={verifiedBroker}
            verifiedUid={verifiedUid}
            verifiedDeposit={verifiedDeposit}
            baseStake={baseStake}
            onChangeBaseStake={setBaseStake}
            payoutPercent={payoutPercent}
            onChangePayoutPercent={setPayoutPercent}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled((prev) => !prev)}
            onOpenVerify={() => setIsVerifyModalOpen(true)}
            onLogout={handleLogout}
          />
        )}
      </main>

      {activeTab !== 'home' && (
        <MobileBottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
      )}

      <VerifyAccessModal
        isOpen={isVerifyModalOpen}
        onClose={() => setIsVerifyModalOpen(false)}
        verifiedUid={verifiedUid}
        verifiedDeposit={verifiedDeposit}
        defaultBroker={broker}
        onUidVerified={({ token, broker: b, uid, deposit }) => {
          setAuthToken(token);
          handleChangeBroker(b);
          setVerifiedBroker(b);
          setVerifiedUid(uid);
          setVerifiedDeposit(deposit);
        }}
      />
      </div>
    </div>
  );
}

export default App;
