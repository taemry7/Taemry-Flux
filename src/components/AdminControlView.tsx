import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Search,
  RefreshCw,
  Edit3,
  Eye,
  EyeOff,
  Link2,
  Bot,
  Smartphone,
  CheckCircle2,
} from 'lucide-react';
import type { BrokerId } from '../lib/botEngine';

async function readJsonSafe<T = Record<string, unknown>>(
  res: Response
): Promise<{ data: T | null; parseError: boolean }> {
  try {
    const text = await res.text();
    if (!text) return { data: null, parseError: false };
    return { data: JSON.parse(text) as T, parseError: false };
  } catch {
    return { data: null, parseError: true };
  }
}

interface SavedUidItem {
  broker: BrokerId;
  uid: string;
  deposit: number;
  referralAccepted: boolean;
  updatedAt: string;
  lastCheckedAt?: string;
}

interface AttemptItem {
  broker: BrokerId;
  uid: string;
  deposit: number;
  referralAccepted: boolean;
  uidVerified: boolean;
  checkedAt: string;
}

export const AdminControlView: React.FC = () => {
  const [adminToken, setAdminToken] = useState('');
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [uids, setUids] = useState<SavedUidItem[]>([]);
  const [attempts, setAttempts] = useState<AttemptItem[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // Add / Update UID & Deposit Form
  const [formBroker, setFormBroker] = useState<BrokerId>('quotex');
  const [formUid, setFormUid] = useState('');
  const [formDeposit, setFormDeposit] = useState('50');
  const [isSaving, setIsSaving] = useState(false);

  // Referral Links Form
  const [poLinkInput, setPoLinkInput] = useState('https://pocketoption.com/en/register');
  const [qxLinkInput, setQxLinkInput] = useState('https://qxbroker.com/en/sign-up');
  const [isSavingLinks, setIsSavingLinks] = useState(false);
  const [linksMsg, setLinksMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // TAEMRY BOT Shortcut & App Download Control
  const [botShortcutEnabled, setBotShortcutEnabled] = useState(true);
  const [appDownloadEnabled, setAppDownloadEnabled] = useState(true);
  const [appPackageSizeMb, setAppPackageSizeMb] = useState('35');
  const [appVersionInput, setAppVersionInput] = useState('2.4.0');
  const [isSavingAppConfig, setIsSavingAppConfig] = useState(false);
  const [appConfigMsg, setAppConfigMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // Filter & Search
  const [filterBroker, setFilterBroker] = useState<'all' | BrokerId>('all');
  const [searchUid, setSearchUid] = useState('');

  const checkAdminStatus = useCallback(async () => {
    setStatusError(null);
    let lastStatus = 0;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch('/api/admin/status', { cache: 'no-store' });
        lastStatus = res.status;
        const { data } = await readJsonSafe<{ ok?: boolean; needsSetup?: boolean }>(res);
        if (res.ok && data?.ok) {
          setNeedsSetup(Boolean(data.needsSetup));
          setStatusError(null);
          return;
        }
      } catch {
        // retry once after short delay
      }
      if (attempt === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 600));
      }
    }
    setNeedsSetup((prev) => (prev === null ? false : prev));
    setStatusError(
      lastStatus === 404
        ? 'Admin API returned HTTP 404 on this host. Redeploy the latest /api config or open Admin Control on the live app server.'
        : 'Admin server is waking up or unreachable. Click Retry or try signing in.'
    );
  }, []);

  useEffect(() => {
    void checkAdminStatus();
  }, [checkAdminStatus]);

  const loadAdminUids = useCallback(async (tokenToUse: string) => {
    if (!tokenToUse) return;
    setDataLoading(true);
    try {
      const res = await fetch('/api/admin/uids', {
        headers: { Authorization: `Bearer ${tokenToUse}` },
        cache: 'no-store',
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        attempts?: AttemptItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setActionMsg({
          text: data?.message || `Unable to load UIDs (Server HTTP ${res.status}).`,
          ok: false,
        });
        return;
      }
      setUids(Array.isArray(data.uids) ? data.uids : []);
      setAttempts(Array.isArray(data.attempts) ? data.attempts : []);

      const [linksRes, configRes] = await Promise.all([
        fetch('/api/admin/referral-links', {
          headers: { Authorization: `Bearer ${tokenToUse}` },
          cache: 'no-store',
        }),
        fetch('/api/admin/app-config', {
          headers: { Authorization: `Bearer ${tokenToUse}` },
          cache: 'no-store',
        }),
      ]);
      const { data: linksData } = await readJsonSafe<{
        ok?: boolean;
        links?: { pocket_option?: string; quotex?: string };
      }>(linksRes);
      if (linksRes.ok && linksData?.ok && linksData.links) {
        if (linksData.links.pocket_option) setPoLinkInput(linksData.links.pocket_option);
        if (linksData.links.quotex) setQxLinkInput(linksData.links.quotex);
      }

      const { data: configData } = await readJsonSafe<{
        ok?: boolean;
        config?: {
          botShortcutEnabled?: boolean;
          appDownloadEnabled?: boolean;
          appPackageSizeMb?: number;
          appVersion?: string;
        };
      }>(configRes);
      if (configRes.ok && configData?.ok && configData.config) {
        setBotShortcutEnabled(configData.config.botShortcutEnabled !== false);
        setAppDownloadEnabled(configData.config.appDownloadEnabled !== false);
        if (typeof configData.config.appPackageSizeMb === 'number') {
          setAppPackageSizeMb(String(configData.config.appPackageSizeMb));
        }
        if (typeof configData.config.appVersion === 'string') {
          setAppVersionInput(configData.config.appVersion);
        }
      }
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server. Check connection and retry.', ok: false });
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminToken) {
      loadAdminUids(adminToken);
    }
  }, [adminToken, loadAdminUids]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!emailInput.trim() || !passcodeInput.trim()) {
      setAuthError('Enter both admin email and passcode.');
      return;
    }

    setAuthLoading(true);
    try {
      const endpoint = needsSetup ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailInput.trim(),
          passcode: passcodeInput.trim(),
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        token?: string;
        needsSetup?: boolean;
        message?: string;
      }>(res);

      if (data?.needsSetup) {
        setNeedsSetup(true);
      }

      if (!res.ok || !data?.ok || !data?.token) {
        setAuthError(
          data?.message ||
            (res.status === 404
              ? 'Admin API route not found (HTTP 404) on this domain. Redeploy latest backend API or sign in from the live app URL.'
              : res.status >= 500
              ? `Server error (${res.status}). Please try again in a moment.`
              : `Authentication failed (HTTP ${res.status}).`)
        );
        return;
      }
      setNeedsSetup(false);
      setStatusError(null);
      setEmailInput('');
      setPasscodeInput('');
      setShowPasscode(false);
      setAdminToken(data.token);
    } catch {
      setAuthError('Unable to reach Admin Control server. Please check your connection and try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveUid = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    const cleanUid = formUid.trim().toUpperCase();
    const depositNum = Number(formDeposit);

    if (!cleanUid) {
      setActionMsg({ text: 'Please enter a UID.', ok: false });
      return;
    }
    if (!Number.isFinite(depositNum) || depositNum < 0) {
      setActionMsg({ text: 'Enter a valid deposit amount ($0 or higher).', ok: false });
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/admin/uids', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          broker: formBroker,
          uid: cleanUid,
          deposit: depositNum,
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setActionMsg({ text: data?.message || `Failed to save UID (HTTP ${res.status}).`, ok: false });
        return;
      }
      setUids(Array.isArray(data.uids) ? data.uids : []);
      setFormUid('');
      setFormDeposit('50');
      setActionMsg({
        text: `Saved ${cleanUid} (${formBroker === 'quotex' ? 'Quotex' : 'Pocket Option'}) with $${depositNum.toFixed(2)} deposit.`,
        ok: true,
      });
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server while saving UID.', ok: false });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteUid = async (broker: BrokerId, uid: string) => {
    setActionMsg(null);
    try {
      const res = await fetch(`/api/admin/uids/${encodeURIComponent(broker)}/${encodeURIComponent(uid)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok && data?.ok) {
        setUids(Array.isArray(data.uids) ? data.uids : []);
        setActionMsg({ text: `Removed ${uid}.`, ok: true });
      } else {
        setActionMsg({ text: data?.message || `Failed to delete UID (HTTP ${res.status}).`, ok: false });
      }
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server while deleting UID.', ok: false });
    }
  };

  const handleSaveReferralLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinksMsg(null);
    setIsSavingLinks(true);
    try {
      const res = await fetch('/api/admin/referral-links', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          pocket_option: poLinkInput.trim(),
          quotex: qxLinkInput.trim(),
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        links?: { pocket_option?: string; quotex?: string };
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setLinksMsg({ text: data?.message || 'Failed to update referral links.', ok: false });
        return;
      }
      if (data.links?.pocket_option) setPoLinkInput(data.links.pocket_option);
      if (data.links?.quotex) setQxLinkInput(data.links.quotex);
      setLinksMsg({ text: 'Referral links updated for Pocket Option & Quotex.', ok: true });
    } catch {
      setLinksMsg({ text: 'Unable to reach Admin Control server while saving links.', ok: false });
    } finally {
      setIsSavingLinks(false);
    }
  };

  const handleQuickApproveVip = async (broker: BrokerId, uid: string, deposit = 50) => {
    setActionMsg(null);
    try {
      const res = await fetch('/api/admin/uids', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ broker, uid, deposit }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok && data?.ok) {
        setUids(Array.isArray(data.uids) ? data.uids : []);
        setActionMsg({ text: `Approved ${uid} with $${deposit.toFixed(2)} VIP access.`, ok: true });
      } else {
        setActionMsg({ text: data?.message || 'Failed to approve UID.', ok: false });
      }
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server.', ok: false });
    }
  };

  const handleSaveAppConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppConfigMsg(null);
    const sizeNum = Number(appPackageSizeMb);
    if (!Number.isFinite(sizeNum) || sizeNum < 1 || sizeNum > 500) {
      setAppConfigMsg({ text: 'App package size must be between 1 and 500 MB.', ok: false });
      return;
    }
    setIsSavingAppConfig(true);
    try {
      const res = await fetch('/api/admin/app-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          botShortcutEnabled,
          appDownloadEnabled,
          appPackageSizeMb: Math.round(sizeNum),
          appVersion: appVersionInput.trim() || '2.4.0',
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        config?: {
          botShortcutEnabled: boolean;
          appDownloadEnabled: boolean;
          appPackageSizeMb: number;
          appVersion: string;
        };
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setAppConfigMsg({ text: data?.message || 'Failed to update app configuration.', ok: false });
        return;
      }
      if (data.config) {
        setBotShortcutEnabled(data.config.botShortcutEnabled);
        setAppDownloadEnabled(data.config.appDownloadEnabled);
        setAppPackageSizeMb(String(data.config.appPackageSizeMb));
        setAppVersionInput(data.config.appVersion);
      }
      setAppConfigMsg({ text: 'Updated TAEMRY BOT shortcut & mobile app download settings.', ok: true });
    } catch {
      setAppConfigMsg({ text: 'Unable to reach Admin Control server while saving config.', ok: false });
    } finally {
      setIsSavingAppConfig(false);
    }
  };

  const handleClearAttempts = async () => {
    try {
      const res = await fetch('/api/admin/attempts', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        setAdminToken('');
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok) {
        setAttempts([]);
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleAdminLogout = () => {
    if (adminToken) {
      fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken('');
    setUids([]);
    setAttempts([]);
  };

  const filteredUids = uids.filter((item) => {
    const matchesBroker = filterBroker === 'all' || item.broker === filterBroker;
    const q = searchUid.trim().toUpperCase();
    const matchesSearch = !q || item.uid.includes(q);
    return matchesBroker && matchesSearch;
  });

  const poCount = uids.filter((u) => u.broker === 'pocket_option').length;
  const qxCount = uids.filter((u) => u.broker === 'quotex').length;
  const totalSavedDeposit = uids.reduce((acc, u) => acc + u.deposit, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <header className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-400">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-white">
              TAEMRY <span className="text-[#38bdf8]">FLUX</span> Admin Control
            </h1>
            <p className="font-mono text-xs text-slate-400">
              VIP Access, TAEMRY BOT Shortcut, Referral Links &amp; App Distribution
            </p>
          </div>
        </div>

        {adminToken && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadAdminUids(adminToken)}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </header>

      {!adminToken ? (
        <section className="mx-auto mt-10 max-w-md rounded-xl border border-slate-800 bg-[#0b1628]/95 p-6 shadow-xl">
          <div className="flex items-center gap-2 text-sky-400">
            <Lock className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">
              {needsSetup ? 'Configure Admin Access' : 'Admin Control Sign In'}
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            {needsSetup
              ? 'Set your private admin email and passcode (6+ characters) to protect UID and deposit management.'
              : 'Sign in with your private admin email and passcode to view UIDs and account deposits.'}
          </p>

          {statusError && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <span>{statusError}</span>
              <button
                type="button"
                onClick={() => void checkAdminStatus()}
                className="shrink-0 rounded border border-amber-400/40 px-2 py-1 font-semibold text-amber-100 hover:bg-amber-500/20 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-email-input" className="mb-1.5 block text-xs font-medium text-slate-300">
                Admin Email
              </label>
              <input
                id="admin-email-input"
                type="email"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="Enter admin email"
                className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-passcode-input" className="mb-1.5 block text-xs font-medium text-slate-300">
                Admin Passcode
              </label>
              <div className="relative">
                <input
                  id="admin-passcode-input"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder={needsSetup ? 'Create 6+ char passcode' : 'Enter admin passcode'}
                  className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 pr-10 text-sm text-white focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  onClick={() => setShowPasscode((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            {authError && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || needsSetup === null}
              className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
            >
              {needsSetup === null
                ? 'Checking server...'
                : authLoading
                ? 'Verifying...'
                : needsSetup
                ? 'Save Credentials & Open Admin'
                : 'Open Admin Control'}
            </button>
          </form>
        </section>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-4">
              <span className="text-xs text-slate-400">Total Saved UIDs</span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">{uids.length}</div>
              <span className="text-xs text-slate-400 tabular-nums">
                Quotex: {qxCount} · Pocket Option: {poCount}
              </span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-4">
              <span className="text-xs text-slate-400">VIP Qualified ($50+)</span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
                {uids.filter((u) => u.deposit >= 50).length}
              </div>
              <span className="text-xs text-slate-400">Unlocked for unlimited signals</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-4">
              <span className="text-xs text-slate-400">Total Tracked Account Deposits</span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-300">
                ${totalSavedDeposit.toFixed(2)}
              </div>
              <span className="text-xs text-slate-400">Pocket Option &amp; Quotex combined</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            <div className="space-y-6 lg:col-span-4">
              {/* Save / Update UID & Deposit Form */}
              <section className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5">
                <h2 className="font-display text-base font-bold text-white">Save User UID &amp; Deposit</h2>
                <p className="mt-1 text-xs text-slate-400">
                  Add or update a trader&apos;s Pocket Option or Quotex UID and account deposit amount ($).
                </p>

                <form onSubmit={handleSaveUid} className="mt-4 space-y-3.5">
                  <div>
                    <label htmlFor="admin-broker-select" className="mb-1 block text-xs font-medium text-slate-300">
                      Platform
                    </label>
                    <select
                      id="admin-broker-select"
                      value={formBroker}
                      onChange={(e) => setFormBroker(e.target.value as BrokerId)}
                      className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
                    >
                      <option value="quotex">Quotex</option>
                      <option value="pocket_option">Pocket Option</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="admin-uid-input" className="mb-1 block text-xs font-medium text-slate-300">
                      UID
                    </label>
                    <input
                      id="admin-uid-input"
                      type="text"
                      value={formUid}
                      onChange={(e) => setFormUid(e.target.value)}
                      placeholder="Enter trader UID"
                      className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-deposit-input" className="mb-1 block text-xs font-medium text-slate-300">
                      Account Deposit ($)
                    </label>
                    <input
                      id="admin-deposit-input"
                      type="number"
                      min={0}
                      step="0.01"
                      value={formDeposit}
                      onChange={(e) => setFormDeposit(e.target.value)}
                      placeholder="50"
                      className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2.5 font-mono text-sm text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{isSaving ? 'Saving...' : 'Save UID & Deposit'}</span>
                  </button>
                </form>

                {actionMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-4 rounded-lg border px-3 py-2 text-xs font-medium ${
                      actionMsg.ok
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {actionMsg.text}
                  </div>
                )}
              </section>

              {/* Broker Referral Links Editor */}
              <section className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-white">Broker Referral Links</h2>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  These links appear under Platform selection on Home with Copy Link.
                </p>

                <form onSubmit={handleSaveReferralLinks} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="admin-po-link" className="mb-1 block text-xs font-medium text-slate-300">
                      Pocket Option Referral URL
                    </label>
                    <input
                      id="admin-po-link"
                      type="url"
                      value={poLinkInput}
                      onChange={(e) => setPoLinkInput(e.target.value)}
                      placeholder="https://pocketoption.com/..."
                      className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-qx-link" className="mb-1 block text-xs font-medium text-slate-300">
                      Quotex Referral URL
                    </label>
                    <input
                      id="admin-qx-link"
                      type="url"
                      value={qxLinkInput}
                      onChange={(e) => setQxLinkInput(e.target.value)}
                      placeholder="https://qxbroker.com/..."
                      className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingLinks}
                    className="w-full rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingLinks ? 'Updating Links...' : 'Save Referral Links'}
                  </button>
                </form>

                {linksMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                      linksMsg.ok
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {linksMsg.text}
                  </div>
                )}
              </section>

              {/* TAEMRY BOT Shortcut & Mobile App Download Config */}
              <section className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <h2 className="font-display text-base font-bold text-white">
                    TAEMRY BOT &amp; App Control
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Manage VIP floating TAEMRY BOT side shortcut and Settings mobile app download (iOS &amp; Android).
                </p>

                <form onSubmit={handleSaveAppConfig} className="mt-4 space-y-3.5">
                  <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2.5 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-medium text-white">
                      <Bot className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      <span>VIP TAEMRY BOT Side Shortcut</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={botShortcutEnabled}
                      onChange={(e) => setBotShortcutEnabled(e.target.checked)}
                      className="h-4 w-4 accent-sky-500"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2.5 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-medium text-white">
                      <Smartphone className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                      <span>Settings App Download (iOS/Android)</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={appDownloadEnabled}
                      onChange={(e) => setAppDownloadEnabled(e.target.checked)}
                      className="h-4 w-4 accent-sky-500"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="admin-app-size" className="mb-1 block text-xs font-medium text-slate-300">
                        App Size (MB)
                      </label>
                      <input
                        id="admin-app-size"
                        type="number"
                        min={1}
                        max={500}
                        value={appPackageSizeMb}
                        onChange={(e) => setAppPackageSizeMb(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-app-version" className="mb-1 block text-xs font-medium text-slate-300">
                        App Version
                      </label>
                      <input
                        id="admin-app-version"
                        type="text"
                        value={appVersionInput}
                        onChange={(e) => setAppVersionInput(e.target.value)}
                        placeholder="2.4.0"
                        className="w-full rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingAppConfig}
                    className="w-full rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25 disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingAppConfig ? 'Saving Settings...' : 'Save App & Bot Config'}
                  </button>
                </form>

                {appConfigMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                      appConfigMsg.ok
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {appConfigMsg.text}
                  </div>
                )}
              </section>
            </div>

            {/* Saved UIDs & Deposits Table */}
            <section className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5 lg:col-span-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-white">Saved UIDs &amp; Account Deposits</h2>
                  <p className="text-xs text-slate-400">
                    Live Pocket Option and Quotex UIDs with deposit balance tracking.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-800 bg-[#060d18] p-1">
                    {(['all', 'quotex', 'pocket_option'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setFilterBroker(b)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          filterBroker === b ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {b === 'all' ? 'All' : b === 'quotex' ? 'Quotex' : 'Pocket Option'}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search UID"
                      value={searchUid}
                      onChange={(e) => setSearchUid(e.target.value)}
                      placeholder="Search UID..."
                      className="w-36 rounded-lg border border-slate-700 bg-[#060d18] py-1.5 pl-8 pr-2.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Platform</th>
                      <th className="py-2.5 px-3 font-medium">UID</th>
                      <th className="py-2.5 px-3 font-medium text-right">Deposit ($)</th>
                      <th className="py-2.5 px-3 font-medium">VIP Access</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredUids.map((item) => (
                      <tr key={`${item.broker}-${item.uid}`} className="hover:bg-slate-800/30">
                        <td className="py-3 pr-3 font-semibold text-white">
                          {item.broker === 'quotex' ? 'Quotex' : 'Pocket Option'}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-sky-300">{item.uid}</td>
                        <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-white">
                          ${item.deposit.toFixed(2)}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`font-semibold ${
                              item.deposit >= 50 ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {item.deposit >= 50 ? 'VIP Verified ($50+)' : 'Low Deposit (< $50)'}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {item.deposit < 50 && (
                              <button
                                type="button"
                                aria-label={`Approve VIP for ${item.uid}`}
                                title="Set $50 VIP"
                                onClick={() => handleQuickApproveVip(item.broker, item.uid, 50)}
                                className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                              >
                                <CheckCircle2 className="inline h-3 w-3 mr-1" aria-hidden="true" />
                                $50 VIP
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Edit ${item.uid}`}
                              onClick={() => {
                                setFormBroker(item.broker);
                                setFormUid(item.uid);
                                setFormDeposit(String(item.deposit));
                              }}
                              className="rounded border border-slate-700 bg-[#060d18] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${item.uid}`}
                              onClick={() => handleDeleteUid(item.broker, item.uid)}
                              className="rounded border border-slate-700 bg-[#060d18] p-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredUids.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          No UIDs saved yet for this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {attempts.length > 0 && (
                <div className="mt-6 border-t border-slate-800 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Recent User UID Checks ({attempts.length})
                    </h3>
                    <button
                      type="button"
                      onClick={handleClearAttempts}
                      className="rounded border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-rose-500/40 hover:text-rose-300 cursor-pointer"
                    >
                      Clear Logs
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-2 pr-1">
                    {attempts.map((att, idx) => (
                      <div
                        key={`${att.broker}-${att.uid}-${att.checkedAt}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#060d18] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-white">
                            {att.broker === 'quotex' ? 'Quotex' : 'Pocket Option'}
                          </span>
                          <span className="font-mono text-sky-300">{att.uid}</span>
                          <span className="font-mono text-slate-300">${att.deposit}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={att.uidVerified ? 'text-emerald-400' : 'text-amber-400'}>
                            {att.uidVerified ? 'Verified' : att.referralAccepted ? 'Deposit < $50' : 'Not Saved'}
                          </span>
                          {!att.uidVerified && (
                            <button
                              type="button"
                              onClick={() => handleQuickApproveVip(att.broker, att.uid, Math.max(50, att.deposit || 50))}
                              className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                            >
                              Approve $50
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setFormBroker(att.broker);
                              setFormUid(att.uid);
                              setFormDeposit(String(att.deposit || 50));
                            }}
                            className="rounded border border-slate-700 px-2 py-0.5 text-[11px] font-medium text-sky-300 hover:border-sky-500 cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
