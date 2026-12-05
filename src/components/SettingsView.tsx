import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  LogOut,
  Globe,
  Download,
  Smartphone,
  CheckCircle2,
  Share,
  MoreVertical,
  X,
  BellRing,
} from 'lucide-react';
import { getAllWorldTimezoneOptions, getUtcOffsetLabel } from '../lib/timezone';
import { usePWAInstall, type InstallOutcome } from '../lib/usePWAInstall';

export interface PublicAppConfig {
  botShortcutEnabled: boolean;
  appDownloadEnabled: boolean;
  appPackageSizeMb: number;
  appVersion: string;
}

interface SettingsViewProps {
  verifiedBroker: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  isMultiBrokerUnlocked?: boolean;
  timezonePreference: string;
  activeTimeZone: string;
  timezoneLabel: string;
  utcOffsetLabel: string;
  liveClock24h: string;
  appConfig: PublicAppConfig;
  onChangeTimezone: (nextPref: string) => void;
  onOpenVerify: () => void;
  onLogout: () => void;
  isNotifSignalsActive?: boolean;
  notifPermissionState?: string;
  onToggleNotifSignals?: () => void;
  onSendSignalNotification?: () => void;
}

function getProgressWidthClass(pct: number): string {
  if (pct >= 100) return 'w-full';
  if (pct >= 88) return 'w-[90%]';
  if (pct >= 70) return 'w-3/4';
  if (pct >= 45) return 'w-1/2';
  if (pct >= 20) return 'w-1/4';
  return 'w-[8%]';
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  verifiedBroker,
  verifiedUid,
  verifiedDeposit,
  isMultiBrokerUnlocked = false,
  timezonePreference,
  activeTimeZone,
  timezoneLabel,
  utcOffsetLabel,
  liveClock24h,
  appConfig,
  onChangeTimezone,
  onOpenVerify,
  onLogout,
  isNotifSignalsActive = false,
  notifPermissionState = 'default',
  onToggleNotifSignals,
  onSendSignalNotification,
}) => {
  const worldOptions = useMemo(() => getAllWorldTimezoneOptions(), []);
  const {
    isInstalled,
    isIOS,
    isAndroid,
    isDownloading,
    downloadProgress,
    isBundleReady,
    downloadCompleteApp,
  } = usePWAInstall();
  const [installGuide, setInstallGuide] = useState<InstallOutcome | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const packageSizeMb = appConfig.appPackageSizeMb || 35;
  const downloadedMb = ((packageSizeMb * downloadProgress) / 100).toFixed(1);

  const handleDownloadApp = async () => {
    setDownloadError(null);
    const outcome = await downloadCompleteApp();
    if (outcome === 'offline-error') {
      setDownloadError('Internet connection required to download and run the app.');
      return;
    }
    if (outcome !== 'installed') {
      setInstallGuide(outcome);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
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
              {verifiedUid
                ? isMultiBrokerUnlocked
                  ? 'Special Master (Unlimited)'
                  : 'Normal VIP (Unlimited)'
                : 'Standard (Unverified)'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Platform</span>
            <span className="font-semibold text-white">
              {isMultiBrokerUnlocked
                ? 'POCKET OPTION & QUOTEX'
                : verifiedBroker === 'pocket_option'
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

      {/* Notification Trade Signals Card */}
      {onToggleNotifSignals && (
        <section
          data-testid="settings-notification-signals"
          className="rounded-xl border border-emerald-500/30 bg-[#0b1628] p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Notification Trade Signals
                </h2>
                <p className="text-xs text-slate-400">
                  Receive BUY/SELL signals in your notification bar &amp; tap &quot;New Signal&quot; right from notifications
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                isNotifSignalsActive
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#060d18] text-slate-400'
              }`}
            >
              {isNotifSignalsActive ? 'ACTIVE' : 'OFF'}
            </span>
          </div>

          {notifPermissionState === 'denied' && (
            <p className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              Browser notifications are blocked in site settings. Allow Notifications for this site in Chrome settings to receive alerts in the notification bar.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onToggleNotifSignals}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold cursor-pointer ${
                isNotifSignalsActive
                  ? 'border border-slate-700 bg-[#060d18] text-slate-200 hover:text-white'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              <BellRing className="h-4 w-4" aria-hidden="true" />
              <span>{isNotifSignalsActive ? 'Disable Notification Signals' : 'Enable Notification Signals'}</span>
            </button>

            {isNotifSignalsActive && onSendSignalNotification && (
              <button
                type="button"
                onClick={onSendSignalNotification}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              >
                <span>Push Signal Bar to Notification</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Complete Mobile App Download Card (iOS & Android · 35 MB) */}
      {appConfig.appDownloadEnabled && (
        <section
          data-testid="settings-app-download"
          className="rounded-xl border border-sky-500/35 bg-[#0b1628] p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-300">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Download TAEMRY FLUX App
                </h2>
                <p className="text-xs text-slate-400">
                  Full online mobile app for iOS (iPhone/iPad) &amp; Android
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 font-mono text-xs font-bold text-sky-300">
              {packageSizeMb} MB
            </span>
          </div>

          <div className="mt-4 space-y-2.5 border-t border-slate-800 pt-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">App Version</span>
              <span className="font-mono font-semibold text-white">v{appConfig.appVersion}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Package Size</span>
              <span className="font-mono font-semibold text-sky-300">{packageSizeMb} MB (Complete App)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Mode &amp; Devices</span>
              <span className="font-semibold text-emerald-400">
                Online · iOS &amp; Android
              </span>
            </div>
          </div>

          {isDownloading && (
            <div className="mt-4 rounded-lg border border-slate-800 bg-[#060d18] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-sky-300">Downloading complete app...</span>
                <span className="font-mono font-bold tabular-nums text-white">
                  {downloadedMb} / {packageSizeMb} MB ({downloadProgress}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-200 ${getProgressWidthClass(
                    downloadProgress
                  )}`}
                />
              </div>
            </div>
          )}

          {downloadError && (
            <div role="alert" className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
              {downloadError}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {isInstalled ? (
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>App Installed (Online)</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={isDownloading}
                onClick={handleDownloadApp}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isDownloading
                    ? `Downloading (${downloadProgress}%)...`
                    : isBundleReady
                    ? `Install Complete App (${packageSizeMb} MB)`
                    : `Download Complete App (${packageSizeMb} MB)`}
                </span>
              </button>
            )}

            {isBundleReady && !isInstalled && !isDownloading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{packageSizeMb} MB Ready · Runs Online</span>
              </span>
            )}
          </div>

          {installGuide && !isInstalled && (
            <div className="mt-4 rounded-xl border border-sky-500/40 bg-[#060d18] p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-white">
                  {installGuide === 'ios-guide' || isIOS
                    ? 'Install on iPhone / iPad (iOS)'
                    : installGuide === 'android-guide' || isAndroid
                    ? 'Install on Android Phone'
                    : 'Install TAEMRY FLUX App'}
                </h3>
                <button
                  type="button"
                  onClick={() => setInstallGuide(null)}
                  aria-label="Close install instructions"
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {installGuide === 'ios-guide' || isIOS ? (
                <ol className="mt-2.5 space-y-2 text-xs text-slate-300">
                  <li className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                      1
                    </span>
                    <span>
                      Open in <strong>Safari</strong> and tap the{' '}
                      <Share className="inline h-3.5 w-3.5 text-sky-400" aria-hidden="true" />{' '}
                      <strong>Share</strong> button.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                      2
                    </span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                      <strong>Add</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="mt-2.5 space-y-2 text-xs text-slate-300">
                  <li className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                      1
                    </span>
                    <span>
                      Tap the{' '}
                      <MoreVertical className="inline h-3.5 w-3.5 text-sky-400" aria-hidden="true" />{' '}
                      <strong>Chrome Menu</strong> at the top-right.
                    </span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[11px] font-bold text-sky-300">
                      2
                    </span>
                    <span>
                      Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) to
                      install the {packageSizeMb} MB standalone app.
                    </span>
                  </li>
                </ol>
              )}
            </div>
          )}
        </section>
      )}

      {/* Country & Live UTC Timezone Card */}
      <section className="rounded-xl border border-slate-800 bg-[#0b1628] p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-white">Country &amp; UTC Time</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Signal entry times automatically sync to each visitor&apos;s own country UTC timezone. You can also select a specific country below.
        </p>

        <div className="mt-5 space-y-3 border-t border-slate-800 pt-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Active Country / Zone</span>
            <span className="text-right font-semibold text-white">
              {timezoneLabel} ({utcOffsetLabel})
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-slate-400">Live Local Time</span>
            <span className="font-mono font-bold tabular-nums text-sky-300">
              {liveClock24h} · {utcOffsetLabel}
            </span>
          </div>
          <div className="pt-2">
            <label htmlFor="country-timezone-select" className="block text-xs font-medium text-slate-400 mb-1.5">
              Select Country Timezone ({activeTimeZone})
            </label>
            <select
              id="country-timezone-select"
              value={timezonePreference}
              onChange={(e) => onChangeTimezone(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#060d18] px-3 py-2.5 text-sm font-medium text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="auto">Auto-Detect Visitor Country UTC</option>
              {worldOptions.map((opt) => (
                <option key={opt.timeZone} value={opt.timeZone}>
                  {opt.label} ({getUtcOffsetLabel(opt.timeZone)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
    </div>
  );
};
