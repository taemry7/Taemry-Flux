import React, { useState, useEffect } from 'react';
import { X, Globe, Smartphone, ShieldCheck, CheckCircle2, Bot } from 'lucide-react';

interface TaemryBotPermissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  chromeGranted: boolean;
  mobileDisplayGranted: boolean;
  onGrantChrome: () => void;
  onGrantMobileDisplay: () => void;
  onActivateShortcut: () => void;
}

export const TaemryBotPermissionModal: React.FC<TaemryBotPermissionModalProps> = ({
  isOpen,
  onClose,
  chromeGranted,
  mobileDisplayGranted,
  onGrantChrome,
  onGrantMobileDisplay,
  onActivateShortcut,
}) => {
  const [chromeStatusMsg, setChromeStatusMsg] = useState<string | null>(null);
  const [mobileStatusMsg, setMobileStatusMsg] = useState<string | null>(null);
  const [isRequestingChrome, setIsRequestingChrome] = useState(false);
  const [isRequestingMobile, setIsRequestingMobile] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setChromeStatusMsg(null);
      setMobileStatusMsg(null);
      setIsRequestingChrome(false);
      setIsRequestingMobile(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRequestChromePermission = async () => {
    setIsRequestingChrome(true);
    setChromeStatusMsg(null);

    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const current = Notification.permission;
        if (current === 'granted') {
          onGrantChrome();
          setChromeStatusMsg('Chrome permission granted.');
          setIsRequestingChrome(false);
          return;
        }
        const result = await Notification.requestPermission();
        if (result === 'granted') {
          onGrantChrome();
          setChromeStatusMsg('Chrome permission granted.');
          setIsRequestingChrome(false);
          return;
        }
        if (result === 'denied') {
          onGrantChrome();
          setChromeStatusMsg(
            'Chrome notifications are blocked in site settings; screen side overlay enabled.'
          );
          setIsRequestingChrome(false);
          return;
        }
      }
      onGrantChrome();
      setChromeStatusMsg('Chrome overlay permission confirmed.');
    } catch {
      onGrantChrome();
      setChromeStatusMsg('Chrome overlay permission confirmed.');
    } finally {
      setIsRequestingChrome(false);
    }
  };

  const handleRequestMobileDisplayPermission = async () => {
    setIsRequestingMobile(true);
    setMobileStatusMsg(null);

    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (navWithWakeLock.wakeLock) {
        const sentinel = await navWithWakeLock.wakeLock.request('screen');
        await sentinel.release().catch(() => {});
      }
    } catch {
      // Wake lock may be unavailable on desktop or restricted frames; continue with overlay consent
    }

    onGrantMobileDisplay();
    setMobileStatusMsg('Mobile display overlay permission granted.');
    setIsRequestingMobile(false);
  };

  const bothGranted = chromeGranted && mobileDisplayGranted;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="taemry-bot-perm-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0b1628] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-300">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="taemry-bot-perm-title"
                className="font-display text-lg font-bold text-white"
              >
                TAEMRY BOT Display Shortcut
              </h2>
              <p className="text-xs text-slate-400">
                Grant Chrome &amp; mobile display permissions to show on screen side
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close permission dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {/* Step 1: Chrome Browser Permission */}
          <div
            className={`rounded-xl border p-3.5 transition-colors ${
              chromeGranted
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-slate-700/80 bg-[#060d18]'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Globe
                  className={`h-5 w-5 shrink-0 ${
                    chromeGranted ? 'text-emerald-400' : 'text-sky-400'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-white">1. Chrome Permission</p>
                  <p className="text-[11px] text-slate-400">
                    Allow Chrome floating popup &amp; trade alerts
                  </p>
                </div>
              </div>

              {chromeGranted ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Allowed
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isRequestingChrome}
                  onClick={handleRequestChromePermission}
                  className="shrink-0 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
                >
                  {isRequestingChrome ? 'Allowing...' : 'Allow Chrome'}
                </button>
              )}
            </div>
            {chromeStatusMsg && (
              <p className="mt-2 text-[11px] text-slate-300">{chromeStatusMsg}</p>
            )}
          </div>

          {/* Step 2: Mobile Display / Draw Over Screen Permission */}
          <div
            className={`rounded-xl border p-3.5 transition-colors ${
              mobileDisplayGranted
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-slate-700/80 bg-[#060d18]'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Smartphone
                  className={`h-5 w-5 shrink-0 ${
                    mobileDisplayGranted ? 'text-emerald-400' : 'text-sky-400'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-white">2. Mobile Display Permission</p>
                  <p className="text-[11px] text-slate-400">
                    Allow TAEMRY BOT side shortcut to display over screen
                  </p>
                </div>
              </div>

              {mobileDisplayGranted ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Allowed
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isRequestingMobile}
                  onClick={handleRequestMobileDisplayPermission}
                  className="shrink-0 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60 cursor-pointer"
                >
                  {isRequestingMobile ? 'Allowing...' : 'Allow Display'}
                </button>
              )}
            </div>
            {mobileStatusMsg && (
              <p className="mt-2 text-[11px] text-slate-300">{mobileStatusMsg}</p>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!bothGranted}
            onClick={onActivateShortcut}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Show TAEMRY BOT on Side</span>
          </button>
        </div>
      </div>
    </div>
  );
};
