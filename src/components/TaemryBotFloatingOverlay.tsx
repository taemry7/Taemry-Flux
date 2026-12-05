import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  X,
  Play,
  TrendingUp,
  TrendingDown,
  Clock,
  PictureInPicture2,
} from 'lucide-react';
import {
  formatClock24h,
  type MarketPair,
  type SignalDirection,
  type TimeframeOption,
  type TradingSignal,
} from '../lib/botEngine';

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

interface TaemryBotFloatingOverlayProps {
  pairs: MarketPair[];
  selectedPairId: string;
  onChangePair: (pairId: string) => void;
  timeframes: TimeframeOption[];
  selectedTimeframe: string;
  onChangeTimeframe: (label: string) => void;
  timeZone?: string;
  isScanning: boolean;
  activeSignal: TradingSignal | null;
  onStartBot: () => void;
  onPlaceTrade: (direction: SignalDirection) => Promise<boolean>;
  placedSignalKey: string | null;
  autoScanPair?: MarketPair | null;
}

export const TaemryBotFloatingOverlay: React.FC<TaemryBotFloatingOverlayProps> = ({
  pairs,
  selectedPairId,
  onChangePair,
  timeframes,
  selectedTimeframe,
  onChangeTimeframe,
  timeZone,
  isScanning,
  activeSignal,
  onStartBot,
  onPlaceTrade,
  placedSignalKey,
  autoScanPair,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [manualDirection, setManualDirection] = useState<SignalDirection | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const [placedAtTime, setPlacedAtTime] = useState<string | null>(null);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipWindowRef = useRef<Window | null>(null);

  const activePairs = pairs.filter((p) => p.available !== false && p.payout > 0);
  const supportsDocumentPip =
    typeof window !== 'undefined' && 'documentPictureInPicture' in window;

  const isTradePending = activeSignal?.outcome === 'PENDING';
  const effectiveDirection: SignalDirection | null = isTradePending
    ? activeSignal.direction
    : manualDirection ?? activeSignal?.direction ?? null;

  const selectedPairObj = selectedPairId
    ? activePairs.find((p) => p.id === selectedPairId)
    : undefined;
  const fallbackAutoPair = autoScanPair ?? activePairs[0];
  const activeAssetLabel = activeSignal
    ? `${activeSignal.symbol}${activeSignal.market === 'otc' ? ' OTC' : ''}`
    : selectedPairObj
    ? `${selectedPairObj.symbol}${selectedPairObj.market === 'otc' ? ' OTC' : ''}`
    : fallbackAutoPair
    ? `${fallbackAutoPair.symbol}${fallbackAutoPair.market === 'otc' ? ' OTC' : ''}`
    : 'EUR/USD';

  const signalEntryClock = activeSignal
    ? formatClock24h(new Date(activeSignal.entryTime || activeSignal.createdAt), timeZone)
    : null;

  const isPlaced = Boolean(
    (activeSignal && placedSignalKey === activeSignal.id) || placedAtTime
  );
  const displayPlacedTime = placedAtTime || signalEntryClock;

  useEffect(() => {
    if (activeSignal) {
      setManualDirection(null);
      setPlacedAtTime(null);
      setPlaceError(null);
    }
  }, [activeSignal?.id]);

  const closePipWindow = useCallback(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
    }
    pipWindowRef.current = null;
    setPipContainer(null);
  }, []);

  useEffect(() => {
    return () => {
      closePipWindow();
    };
  }, [closePipWindow]);

  const handleOpenPipWindow = async () => {
    const pipApi = (
      window as Window & { documentPictureInPicture?: DocumentPictureInPictureApi }
    ).documentPictureInPicture;
    if (!pipApi) return;

    try {
      const pipWin = await pipApi.requestWindow({ width: 300, height: 340 });
      pipWindowRef.current = pipWin;

      Array.from(document.styleSheets).forEach((sheet) => {
        try {
          if (sheet.href) {
            const link = pipWin.document.createElement('link');
            link.rel = 'stylesheet';
            link.href = sheet.href;
            pipWin.document.head.appendChild(link);
          } else if (sheet.cssRules) {
            const styleEl = pipWin.document.createElement('style');
            styleEl.textContent = Array.from(sheet.cssRules)
              .map((rule) => rule.cssText)
              .join('\n');
            pipWin.document.head.appendChild(styleEl);
          }
        } catch {
          // Ignore cross-origin stylesheet restrictions
        }
      });

      pipWin.document.title = 'TAEMRY BOT';
      pipWin.document.body.className = 'bg-[#060d18] text-slate-100 p-2 m-0';
      const mount = pipWin.document.createElement('div');
      pipWin.document.body.appendChild(mount);
      setPipContainer(mount);

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        setPipContainer(null);
      });
    } catch {
      // Blocked inside restricted iframe or unsupported browser; keep side overlay open
    }
  };

  const handlePlaceClick = async () => {
    const dir = effectiveDirection;
    if (!dir || isPlacing) return;
    setPlaceError(null);
    setIsPlacing(true);
    const ok = await onPlaceTrade(dir);
    setIsPlacing(false);
    if (ok) {
      const clockStr =
        signalEntryClock || formatClock24h(new Date(), timeZone);
      setPlacedAtTime(clockStr);
    } else {
      setPlaceError('Live server connection required.');
    }
  };

  const renderMiniScreen = (inPip: boolean) => (
    <div
      data-testid="taemry-bot-mini-screen"
      className={`${
        inPip
          ? 'w-full rounded-xl border border-slate-700/90 bg-[#0b1628] p-3.5'
          : 'fixed right-3 top-1/2 z-40 w-[280px] -translate-y-1/2 rounded-2xl border border-slate-700/90 bg-[#0b1628]/95 p-3.5 shadow-[0_20px_50px_rgba(2,6,23,0.85)] backdrop-blur-xl'
      }`}
    >
      {/* 1. Compact Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
        <div className="flex items-center gap-1.5">
          <Bot className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span className="font-display text-xs font-bold tracking-wide text-white">
            TAEMRY <span className="text-[#38bdf8]">BOT</span>
          </span>
        </div>

        <div className="flex items-center gap-1">
          {!inPip && supportsDocumentPip && (
            <button
              type="button"
              onClick={handleOpenPipWindow}
              title="Pop out outside browser"
              aria-label="Pop out TAEMRY BOT window"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-300 cursor-pointer"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (inPip) {
                closePipWindow();
              } else {
                setIsExpanded(false);
              }
            }}
            aria-label="Minimize TAEMRY BOT"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 2. Asset Pair & Timeframe */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <label htmlFor="mini-bot-pair" className="block text-[11px] font-medium text-slate-400 mb-1">
            Asset Pair
          </label>
          <select
            id="mini-bot-pair"
            value={selectedPairId}
            disabled={activePairs.length === 0}
            onChange={(e) => onChangePair(e.target.value)}
            className="w-full rounded-lg border border-slate-700/90 bg-[#060d18] px-2 py-2 text-xs font-semibold text-white focus:border-sky-500 focus:outline-none"
          >
            <option value="">Auto Scan</option>
            {activePairs.map((pair) => (
              <option key={pair.id} value={pair.id}>
                {pair.symbol} ({pair.market.toUpperCase()}) · +{pair.payout}%
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="mini-bot-timeframe" className="block text-[11px] font-medium text-slate-400 mb-1">
            Timeframe
          </label>
          <select
            id="mini-bot-timeframe"
            value={selectedTimeframe}
            onChange={(e) => onChangeTimeframe(e.target.value)}
            className="w-full rounded-lg border border-slate-700/90 bg-[#060d18] px-2 py-2 text-xs font-semibold text-white focus:border-sky-500 focus:outline-none"
          >
            {timeframes.map((tf) => (
              <option key={tf.label} value={tf.label}>
                {tf.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. BUY / SELL (opposite slot auto-shows active Asset Pair when trade hits) */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            if (!isTradePending) {
              setManualDirection('CALL');
              setPlacedAtTime(null);
            }
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
            effectiveDirection === 'CALL'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
              : effectiveDirection === 'PUT'
              ? 'border-sky-500/40 bg-[#060d18] text-sky-200'
              : 'border-slate-700/80 bg-[#060d18] text-slate-400 hover:border-emerald-500/40 hover:text-emerald-300'
          }`}
        >
          {effectiveDirection === 'PUT' ? (
            <span className="truncate font-mono text-[11px] font-bold text-sky-200">
              {activeAssetLabel}
            </span>
          ) : (
            <>
              <TrendingUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-sm font-black tracking-wider">BUY</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isTradePending) {
              setManualDirection('PUT');
              setPlacedAtTime(null);
            }
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
            effectiveDirection === 'PUT'
              ? 'border-rose-400 bg-rose-500/20 text-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.28)]'
              : effectiveDirection === 'CALL'
              ? 'border-sky-500/40 bg-[#060d18] text-sky-200'
              : 'border-slate-700/80 bg-[#060d18] text-slate-400 hover:border-rose-500/40 hover:text-rose-300'
          }`}
        >
          {effectiveDirection === 'CALL' ? (
            <span className="truncate font-mono text-[11px] font-bold text-sky-200">
              {activeAssetLabel}
            </span>
          ) : (
            <>
              <TrendingDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-sm font-black tracking-wider">SELL</span>
            </>
          )}
        </button>
      </div>

      {/* 4. Start Bot + Place Trade / Placed at Time */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isScanning || activeSignal?.outcome === 'PENDING' || activePairs.length === 0}
          onClick={onStartBot}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-3 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-55 cursor-pointer disabled:cursor-not-allowed"
        >
          <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          <span>{isScanning ? 'Scanning...' : 'Start Bot'}</span>
        </button>

        <button
          type="button"
          disabled={!effectiveDirection || isPlacing || isScanning}
          onClick={handlePlaceClick}
          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2.5 text-xs font-bold transition-colors disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed ${
            isPlaced
              ? 'border-sky-400/60 bg-sky-500/20 font-mono tabular-nums text-sky-200'
              : effectiveDirection === 'CALL'
              ? 'border-emerald-500/60 bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              : effectiveDirection === 'PUT'
              ? 'border-rose-500/60 bg-rose-500 text-white hover:bg-rose-400'
              : 'border-slate-700 bg-slate-800 text-slate-300'
          }`}
        >
          {isPlaced && displayPlacedTime ? (
            <>
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{displayPlacedTime}</span>
            </>
          ) : (
            <span>{isPlacing ? 'Placing...' : 'Place Trade'}</span>
          )}
        </button>
      </div>

      {placeError && (
        <p role="alert" className="mt-2 text-center text-[11px] font-medium text-rose-300">
          {placeError}
        </p>
      )}
    </div>
  );

  return (
    <>
      {pipContainer && createPortal(renderMiniScreen(true), pipContainer)}

      {!pipContainer && !isExpanded && (
        <button
          type="button"
          data-testid="taemry-bot-side-shortcut"
          onClick={() => setIsExpanded(true)}
          aria-label="Open TAEMRY BOT mini screen"
          className="fixed right-0 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-sky-400/60 bg-[#0b1628]/95 px-2.5 py-3 shadow-[0_12px_32px_rgba(14,165,233,0.28)] backdrop-blur-md transition-transform hover:scale-105 cursor-pointer"
        >
          <span
            className={`h-2 w-2 rounded-full ${
              effectiveDirection === 'CALL'
                ? 'bg-emerald-400'
                : effectiveDirection === 'PUT'
                ? 'bg-rose-400'
                : 'bg-sky-400'
            }`}
          />
          <Bot className="h-5 w-5 text-sky-300" aria-hidden="true" />
          <span className="font-display text-[10px] font-bold tracking-wider text-white [writing-mode:vertical-rl]">
            TAEMRY BOT
          </span>
        </button>
      )}

      {!pipContainer && isExpanded && renderMiniScreen(false)}
    </>
  );
};
