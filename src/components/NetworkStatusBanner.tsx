import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import type { ConnectionHealthReport } from '../lib/domainAndNetwork';

interface NetworkStatusBannerProps {
  report: ConnectionHealthReport;
  isChecking: boolean;
  onRetry: () => void;
}

export const NetworkStatusBanner: React.FC<NetworkStatusBannerProps> = ({
  report,
  isChecking,
  onRetry,
}) => {
  // Only show Internet Error when there is NO internet connection
  if (report.status !== 'offline') return null;

  return (
    <>
      <div
        role="alert"
        aria-live="assertive"
        data-testid="internet-error-banner"
        className="sticky top-0 z-50 border-b border-rose-500/60 bg-rose-950/95 px-4 py-2.5 text-xs sm:text-sm text-rose-100"
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <WifiOff className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <div>
              <strong className="font-semibold">{report.title}: </strong>
              <span className="opacity-90">{report.message}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onRetry}
            disabled={isChecking}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isChecking ? 'Checking...' : 'Retry'}</span>
          </button>
        </div>
      </div>

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="internet-error-heading"
        data-testid="internet-error-overlay"
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#060d18]/85 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-md rounded-xl border border-rose-500/50 bg-[#0b1628] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-300">
            <WifiOff className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 id="internet-error-heading" className="mt-4 font-display text-xl font-bold text-white">
            Internet Error
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            No internet connection. Connect to the internet to run TAEMRY FLUX live signals and UID verification.
          </p>
          <button
            type="button"
            onClick={onRetry}
            disabled={isChecking}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isChecking ? 'Reconnecting...' : 'Retry Connection'}</span>
          </button>
        </div>
      </div>
    </>
  );
};
