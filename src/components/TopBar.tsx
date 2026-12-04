import React, { useState } from 'react';
import { ShieldCheck, Lock } from 'lucide-react';
import brandCrest from '../assets/images/taemry_flux_logo_1796368864666.jpg';

export type NavTab = 'home' | 'dashboard' | 'history' | 'analytics' | 'settings';

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  verifiedBroker: string | null;
  verifiedUid: string | null;
  verifiedDeposit: number;
  onOpenVerify: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Bot' },
  { id: 'history', label: 'History' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'settings', label: 'Settings' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#060d18]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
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
