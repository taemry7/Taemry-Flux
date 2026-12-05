import React, { useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import brandCrest from '../assets/images/taemry_flux_logo_1796368864666.jpg';

export type NavTab = 'home' | 'dashboard' | 'history' | 'analytics' | 'settings';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  verifiedBroker: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  onOpenVerify: () => void;
  isNotifSignalsActive?: boolean;
  onToggleNotifSignals?: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'dashboard', label: 'Bot' },
  { id: 'history', label: 'History' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'settings', label: 'Settings' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  isNotifSignalsActive = false,
  onToggleNotifSignals,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#060d18]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Zone 1: Brand Wordmark + Notification Trade Signals Toggle */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            {!imgFailed ? (
              <img
                src={brandCrest}
                alt="TAEMRY FLUX logo"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-8 w-8 rounded-lg object-cover border border-slate-700/80"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-xs font-bold text-sky-400">
                TF
              </span>
            )}
            <span className="font-display text-lg font-bold tracking-tight text-white">
              TAEMRY <span className="text-[#38bdf8]">FLUX</span>
            </span>
          </button>

          {onToggleNotifSignals && (
            <button
              type="button"
              data-testid="topbar-notif-signals-toggle"
              onClick={onToggleNotifSignals}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 ${
                isNotifSignalsActive
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700/80 bg-[#0b1628] text-slate-200 hover:border-sky-500/50 hover:text-sky-200'
              }`}
            >
              {isNotifSignalsActive ? (
                <BellRing className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Bell className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              )}
              <span>{isNotifSignalsActive ? 'Signal Alerts ON' : 'Notif Signals'}</span>
            </button>
          )}
        </div>

        {/* Zone 2: Primary Desktop/Tablet Navigation (hidden on Homepage across all screen sizes) */}
        {activeTab !== 'home' && (
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    isActive
                      ? 'border-sky-400 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
};
