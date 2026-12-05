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
  Clock,
  X,
  FileText,
  Download,
  Upload,
  Copy,
  Check,
  ShieldAlert,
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
  pendingApproval?: boolean;
  checkedAt: string;
}

interface PendingApprovalItem {
  broker: BrokerId;
  uid: string;
  requestedAt: string;
  expiresAt: string;
  lastCheckedAt: string;
}

function formatRemainingWait(expiresAt: string, nowMs: number): string {
  const target = Date.parse(expiresAt);
  if (!Number.isFinite(target)) return '30:00 left';
  const diffSec = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (diffSec <= 0) return 'Window expired';
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;
}

export const AdminControlView: React.FC = () => {
  const [adminToken, setAdminToken] = useState('');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [uids, setUids] = useState<SavedUidItem[]>([]);
  const [attempts, setAttempts] = useState<AttemptItem[]>([]);
  const [pendingRequests, setPendingRequests] = useState<PendingApprovalItem[]>([]);
  const [pendingDeposits, setPendingDeposits] = useState<Record<string, string>>({});
  const [processingPendingKey, setProcessingPendingKey] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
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
  const [uidCategoryTab, setUidCategoryTab] = useState<'all' | 'verified' | 'unverified'>('all');
  const [searchUid, setSearchUid] = useState('');

  // vip_users.txt Sync, Export & Import
  const [vipTxtContent, setVipTxtContent] = useState('');
  const [vipTxtVerifiedCount, setVipTxtVerifiedCount] = useState(0);
  const [vipTxtUnverifiedCount, setVipTxtUnverifiedCount] = useState(0);
  const [vipTxtCopied, setVipTxtCopied] = useState(false);
  const [isDownloadingVipTxt, setIsDownloadingVipTxt] = useState(false);
  const [showVipTxtPreview, setShowVipTxtPreview] = useState(false);
  const [showVipTxtImport, setShowVipTxtImport] = useState(false);
  const [vipImportText, setVipImportText] = useState('');
  const [vipImportBroker, setVipImportBroker] = useState<BrokerId>('quotex');
  const [isImportingVipTxt, setIsImportingVipTxt] = useState(false);
  const [vipTxtMsg, setVipTxtMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const checkAdminStatus = useCallback(async () => {
    setStatusError(null);
    let lastStatus = 0;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetch('/api/admin/status', {
          credentials: 'include',
          cache: 'no-store',
        });
        lastStatus = res.status;
        const { data } = await readJsonSafe<{
          ok?: boolean;
          needsSetup?: boolean;
          authenticated?: boolean;
        }>(res);
        if (res.ok && data?.ok) {
          setNeedsSetup(Boolean(data.needsSetup));
          if (data.authenticated) {
            setIsAdminAuthenticated(true);
          }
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

  const buildAdminHeaders = useCallback(
    (tokenToUse: string, withJsonBody = false): Record<string, string> => ({
      'X-Requested-With': 'XMLHttpRequest',
      ...(withJsonBody ? { 'Content-Type': 'application/json' } : {}),
      ...(tokenToUse ? { Authorization: `Bearer ${tokenToUse}` } : {}),
    }),
    []
  );

  const refreshVipUsersTxt = useCallback(
    async (tokenToUse: string) => {
      try {
        const res = await fetch('/api/admin/vip-users.txt?format=json', {
          credentials: 'include',
          headers: buildAdminHeaders(tokenToUse),
          cache: 'no-store',
        });
        const { data } = await readJsonSafe<{
          ok?: boolean;
          content?: string;
          verifiedCount?: number;
          unverifiedCount?: number;
        }>(res);
        if (res.ok && data?.ok && typeof data.content === 'string') {
          setVipTxtContent(data.content);
          setVipTxtVerifiedCount(Number(data.verifiedCount) || 0);
          setVipTxtUnverifiedCount(Number(data.unverifiedCount) || 0);
        }
      } catch {
        // Silent refresh fallback
      }
    },
    [buildAdminHeaders]
  );

  const loadAdminUids = useCallback(
    async (tokenToUse: string, silent = false) => {
      if (!silent) setDataLoading(true);
      try {
        const res = await fetch('/api/admin/uids', {
          credentials: 'include',
          headers: buildAdminHeaders(tokenToUse),
          cache: 'no-store',
        });
        const { data } = await readJsonSafe<{
          ok?: boolean;
          uids?: SavedUidItem[];
          attempts?: AttemptItem[];
          pendingRequests?: PendingApprovalItem[];
          message?: string;
        }>(res);
        if (res.status === 401) {
          setAdminToken('');
          setIsAdminAuthenticated(false);
          setAuthError('Session expired. Please sign in again.');
          return;
        }
        if (!res.ok || !data?.ok) {
          if (!silent) {
            setActionMsg({
              text: data?.message || `Unable to load UIDs (Server HTTP ${res.status}).`,
              ok: false,
            });
          }
          return;
        }
        setUids(Array.isArray(data.uids) ? data.uids : []);
        setAttempts(Array.isArray(data.attempts) ? data.attempts : []);
        const nextPending = Array.isArray(data.pendingRequests) ? data.pendingRequests : [];
        setPendingRequests(nextPending);
        setPendingDeposits((prev) => {
          const updated = { ...prev };
          for (const reqItem of nextPending) {
            const key = `${reqItem.broker}:${reqItem.uid}`;
            if (updated[key] === undefined) {
              updated[key] = '50';
            }
          }
          return updated;
        });

        void refreshVipUsersTxt(tokenToUse);

        if (!silent) {
          const [linksRes, configRes] = await Promise.all([
            fetch('/api/admin/referral-links', {
              credentials: 'include',
              headers: buildAdminHeaders(tokenToUse),
              cache: 'no-store',
            }),
            fetch('/api/admin/app-config', {
              credentials: 'include',
              headers: buildAdminHeaders(tokenToUse),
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
        }
      } catch {
        if (!silent) {
          setActionMsg({ text: 'Unable to reach Admin Control server. Check connection and retry.', ok: false });
        }
      } finally {
        if (!silent) setDataLoading(false);
      }
    },
    [buildAdminHeaders, refreshVipUsersTxt]
  );

  useEffect(() => {
    if (!isAdminAuthenticated) return;
    void loadAdminUids(adminToken, false);
    const pollId = window.setInterval(() => {
      void loadAdminUids(adminToken, true);
    }, 12000);
    return () => window.clearInterval(pollId);
  }, [isAdminAuthenticated, adminToken, loadAdminUids]);

  useEffect(() => {
    if (!isAdminAuthenticated || pendingRequests.length === 0) return;
    const tickId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(tickId);
  }, [isAdminAuthenticated, pendingRequests.length]);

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
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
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
      setIsAdminAuthenticated(true);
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
        credentials: 'include',
        headers: buildAdminHeaders(adminToken, true),
        body: JSON.stringify({
          broker: formBroker,
          uid: cleanUid,
          deposit: depositNum,
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        pendingRequests?: PendingApprovalItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setActionMsg({ text: data?.message || `Failed to save UID (HTTP ${res.status}).`, ok: false });
        return;
      }
      setUids(Array.isArray(data.uids) ? data.uids : []);
      if (Array.isArray(data.pendingRequests)) {
        setPendingRequests(data.pendingRequests);
      }
      setFormUid('');
      setFormDeposit('50');
      void refreshVipUsersTxt(adminToken);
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
        credentials: 'include',
        headers: buildAdminHeaders(adminToken),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok && data?.ok) {
        setUids(Array.isArray(data.uids) ? data.uids : []);
        void refreshVipUsersTxt(adminToken);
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
        credentials: 'include',
        headers: buildAdminHeaders(adminToken, true),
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
        setIsAdminAuthenticated(false);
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
        credentials: 'include',
        headers: buildAdminHeaders(adminToken, true),
        body: JSON.stringify({ broker, uid, deposit }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        pendingRequests?: PendingApprovalItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok && data?.ok) {
        setUids(Array.isArray(data.uids) ? data.uids : []);
        if (Array.isArray(data.pendingRequests)) {
          setPendingRequests(data.pendingRequests);
        }
        void refreshVipUsersTxt(adminToken);
        setActionMsg({ text: `Approved ${uid} with $${deposit.toFixed(2)} VIP access.`, ok: true });
      } else {
        setActionMsg({ text: data?.message || 'Failed to approve UID.', ok: false });
      }
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server.', ok: false });
    }
  };

  const handleApprovePending = async (broker: BrokerId, uid: string) => {
    const key = `${broker}:${uid}`;
    const rawDep = pendingDeposits[key] ?? '50';
    const depositNum = Number(rawDep);
    if (!Number.isFinite(depositNum) || depositNum < 0) {
      setActionMsg({ text: 'Enter a valid deposit amount ($0 or higher).', ok: false });
      return;
    }

    setActionMsg(null);
    setProcessingPendingKey(key);
    try {
      const res = await fetch('/api/admin/pending/approve', {
        method: 'POST',
        credentials: 'include',
        headers: buildAdminHeaders(adminToken, true),
        body: JSON.stringify({ broker, uid, deposit: depositNum }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        uids?: SavedUidItem[];
        pendingRequests?: PendingApprovalItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok && data?.ok) {
        setUids(Array.isArray(data.uids) ? data.uids : []);
        setPendingRequests(Array.isArray(data.pendingRequests) ? data.pendingRequests : []);
        void refreshVipUsersTxt(adminToken);
        setActionMsg({
          text: `Approved ${uid} (${broker === 'quotex' ? 'Quotex' : 'Pocket Option'}) with $${depositNum.toFixed(2)}. User can now enter with this UID.`,
          ok: true,
        });
      } else {
        setActionMsg({ text: data?.message || 'Failed to approve pending UID.', ok: false });
      }
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server while approving UID.', ok: false });
    } finally {
      setProcessingPendingKey(null);
    }
  };

  const handleRejectPending = async (broker: BrokerId, uid: string) => {
    const key = `${broker}:${uid}`;
    setActionMsg(null);
    setProcessingPendingKey(key);
    try {
      const res = await fetch(`/api/admin/pending/${encodeURIComponent(broker)}/${encodeURIComponent(uid)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAdminHeaders(adminToken),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        pendingRequests?: PendingApprovalItem[];
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (res.ok && data?.ok) {
        setPendingRequests(Array.isArray(data.pendingRequests) ? data.pendingRequests : []);
        void refreshVipUsersTxt(adminToken);
        setActionMsg({ text: `Dismissed pending request for ${uid}.`, ok: true });
      } else {
        setActionMsg({ text: data?.message || 'Failed to dismiss pending request.', ok: false });
      }
    } catch {
      setActionMsg({ text: 'Unable to reach Admin Control server while dismissing request.', ok: false });
    } finally {
      setProcessingPendingKey(null);
    }
  };

  const handleDownloadVipTxt = async () => {
    setVipTxtMsg(null);
    setIsDownloadingVipTxt(true);
    try {
      const res = await fetch('/api/admin/vip-users.txt?format=json', {
        credentials: 'include',
        headers: buildAdminHeaders(adminToken),
        cache: 'no-store',
      });
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      const { data } = await readJsonSafe<{
        ok?: boolean;
        content?: string;
        verifiedCount?: number;
        unverifiedCount?: number;
        message?: string;
      }>(res);
      if (!res.ok || !data?.ok || typeof data.content !== 'string') {
        setVipTxtMsg({ text: data?.message || 'Unable to generate vip_users.txt.', ok: false });
        return;
      }
      setVipTxtContent(data.content);
      setVipTxtVerifiedCount(Number(data.verifiedCount) || 0);
      setVipTxtUnverifiedCount(Number(data.unverifiedCount) || 0);

      const blob = new Blob([data.content], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = 'vip_users.txt';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setVipTxtMsg({ text: 'Downloaded vip_users.txt with separated VIP & Unverified sections.', ok: true });
    } catch {
      setVipTxtMsg({ text: 'Unable to reach server while downloading vip_users.txt.', ok: false });
    } finally {
      setIsDownloadingVipTxt(false);
    }
  };

  const handleCopyVipTxt = async () => {
    setVipTxtMsg(null);
    try {
      if (!vipTxtContent) {
        await refreshVipUsersTxt(adminToken);
      }
      await navigator.clipboard.writeText(vipTxtContent);
      setVipTxtCopied(true);
      window.setTimeout(() => setVipTxtCopied(false), 2000);
    } catch {
      setVipTxtMsg({ text: 'Copy failed. Open preview and copy manually.', ok: false });
    }
  };

  const handleImportVipTxt = async (rawContent: string) => {
    setVipTxtMsg(null);
    const trimmed = rawContent.trim();
    if (!trimmed) {
      setVipTxtMsg({ text: 'Paste vip_users.txt content or select a .txt file first.', ok: false });
      return;
    }
    if (trimmed.length > 48000) {
      setVipTxtMsg({ text: 'File is too large (max 48 KB).', ok: false });
      return;
    }

    setIsImportingVipTxt(true);
    try {
      const res = await fetch('/api/admin/vip-users-import', {
        method: 'POST',
        credentials: 'include',
        headers: buildAdminHeaders(adminToken, true),
        body: JSON.stringify({
          content: trimmed,
          defaultBroker: vipImportBroker,
        }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        importedCount?: number;
        uids?: SavedUidItem[];
        pendingRequests?: PendingApprovalItem[];
        content?: string;
        verifiedCount?: number;
        unverifiedCount?: number;
        message?: string;
      }>(res);
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
        setAuthError('Session expired. Please sign in again.');
        return;
      }
      if (!res.ok || !data?.ok) {
        setVipTxtMsg({ text: data?.message || `Import failed (HTTP ${res.status}).`, ok: false });
        return;
      }
      if (Array.isArray(data.uids)) setUids(data.uids);
      if (Array.isArray(data.pendingRequests)) setPendingRequests(data.pendingRequests);
      if (typeof data.content === 'string') setVipTxtContent(data.content);
      setVipTxtVerifiedCount(Number(data.verifiedCount) || 0);
      setVipTxtUnverifiedCount(Number(data.unverifiedCount) || 0);
      setVipImportText('');
      setShowVipTxtImport(false);
      setVipTxtMsg({
        text: `Imported ${data.importedCount ?? 0} UIDs and synced vip_users.txt.`,
        ok: true,
      });
    } catch {
      setVipTxtMsg({ text: 'Unable to reach Admin Control server while importing vip_users.txt.', ok: false });
    } finally {
      setIsImportingVipTxt(false);
    }
  };

  const handleVipFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 48000) {
      setVipTxtMsg({ text: 'Selected .txt file exceeds 48 KB limit.', ok: false });
      return;
    }
    try {
      const text = await file.text();
      await handleImportVipTxt(text);
    } catch {
      setVipTxtMsg({ text: 'Could not read the selected .txt file.', ok: false });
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
        credentials: 'include',
        headers: buildAdminHeaders(adminToken, true),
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
        setIsAdminAuthenticated(false);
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
        credentials: 'include',
        headers: buildAdminHeaders(adminToken),
      });
      if (res.status === 401) {
        setAdminToken('');
        setIsAdminAuthenticated(false);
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
    fetch('/api/admin/logout', {
      method: 'POST',
      credentials: 'include',
      headers: buildAdminHeaders(adminToken),
    }).catch(() => {});
    setAdminToken('');
    setIsAdminAuthenticated(false);
    setUids([]);
    setAttempts([]);
    setPendingRequests([]);
    setVipTxtContent('');
  };

  const filteredUids = uids.filter((item) => {
    const matchesBroker = filterBroker === 'all' || item.broker === filterBroker;
    const q = searchUid.trim().toUpperCase();
    const matchesSearch = !q || item.uid.includes(q);
    return matchesBroker && matchesSearch;
  });

  const verifiedFilteredUids = filteredUids.filter((item) => item.deposit >= 50);
  const unverifiedSavedUids = filteredUids.filter((item) => item.deposit < 50);
  const filteredPendingRequests = pendingRequests.filter((item) => {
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

        {isAdminAuthenticated && (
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

      {!isAdminAuthenticated ? (
        <section className="mx-auto mt-10 max-w-md rounded-xl border border-slate-800 bg-[#0b1628]/95 p-6 shadow-xl">
          <div className="flex items-center gap-2 text-sky-400">
            <Lock className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">
              {needsSetup ? 'Configure Admin Access' : 'Admin Control Sign In'}
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            {needsSetup
              ? 'Set your private admin email and passcode (6+ characters). Once signed in, your browser stays authenticated automatically.'
              : 'Sign in once with your private admin email and passcode—your session stays saved automatically until you Sign Out.'}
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

          <form onSubmit={handleAuthSubmit} method="post" className="mt-5 space-y-4">
            <div>
              <label htmlFor="admin-email-input" className="mb-1.5 block text-xs font-medium text-slate-300">
                Admin Email
              </label>
              <input
                id="admin-email-input"
                name="email"
                type="email"
                autoComplete="username"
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
                  name="password"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-4">
              <span className="text-xs text-slate-400">Pending Approvals</span>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-400">
                {pendingRequests.length}
              </div>
              <span className="text-xs text-slate-400">Auto-submitted UIDs waiting</span>
            </div>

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

          {/* Auto-Submitted Pending UID Approval Queue */}
          <section className="rounded-xl border border-amber-500/35 bg-[#0b1628]/95 p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Pending Approval Requests (Auto-Submitted UIDs)
                  </h2>
                  <p className="text-xs text-slate-400">
                    New user UIDs appear here automatically with a 30-min wait timer. Approve with one click to save &amp; unlock VIP.
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-amber-300 tabular-nums">
                {pendingRequests.length} waiting
              </span>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="mt-4 rounded-lg border border-slate-800 bg-[#060d18] px-4 py-4 text-xs text-slate-400">
                No pending user UID requests right now. When a user submits a new UID after registering via your link, it appears here automatically.
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {pendingRequests.map((reqItem) => {
                  const key = `${reqItem.broker}:${reqItem.uid}`;
                  const depositVal = pendingDeposits[key] ?? '50';
                  const isBusy = processingPendingKey === key;
                  const submittedTime = new Date(reqItem.requestedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  });
                  return (
                    <div
                      key={key}
                      className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-[#060d18] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-300">
                          {reqItem.broker === 'quotex' ? 'Quotex' : 'Pocket Option'}
                        </span>
                        <span className="font-mono text-sm font-bold text-white">{reqItem.uid}</span>
                        <span className="font-mono text-slate-400">Submitted {submittedTime}</span>
                        <span className="rounded border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono font-semibold text-amber-300 tabular-nums">
                          {formatRemainingWait(reqItem.expiresAt, nowMs)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`pending-dep-${key}`} className="text-xs text-slate-400">
                          Deposit ($)
                        </label>
                        <input
                          id={`pending-dep-${key}`}
                          type="number"
                          min={0}
                          step="0.01"
                          value={depositVal}
                          onChange={(e) =>
                            setPendingDeposits((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-700 bg-[#0b1628] px-2.5 py-1.5 font-mono text-xs text-white focus:border-emerald-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprovePending(reqItem.broker, reqItem.uid)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isBusy ? 'Saving...' : 'Approve VIP'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Dismiss pending UID ${reqItem.uid}`}
                          onClick={() => handleRejectPending(reqItem.broker, reqItem.uid)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0b1628] px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:border-rose-500/50 hover:text-rose-200 disabled:opacity-60 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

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
              {/* vip_users.txt Sync, Export & Import */}
              <section className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-white">vip_users.txt Control</h2>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    VIP: {vipTxtVerifiedCount} · Unverified: {vipTxtUnverifiedCount}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Auto-synced file keeping <span className="text-emerald-300 font-semibold">[VIP_VERIFIED]</span> ($50+) and{' '}
                  <span className="text-amber-300 font-semibold">[UNVERIFIED]</span> users completely separate.
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isDownloadingVipTxt}
                    onClick={handleDownloadVipTxt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isDownloadingVipTxt ? 'Preparing...' : 'Download .txt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyVipTxt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-500 cursor-pointer"
                  >
                    {vipTxtCopied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    )}
                    <span>{vipTxtCopied ? 'Copied!' : 'Copy Text'}</span>
                  </button>

                  <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Upload .txt</span>
                    <input
                      type="file"
                      accept=".txt,text/plain"
                      onChange={handleVipFileUpload}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowVipTxtImport((prev) => !prev)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#060d18] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 cursor-pointer"
                  >
                    <span>{showVipTxtImport ? 'Close Paste' : 'Paste & Import'}</span>
                  </button>
                </div>

                {showVipTxtImport && (
                  <div className="mt-3 space-y-2.5 rounded-lg border border-slate-800 bg-[#060d18] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="vip-import-broker" className="text-[11px] font-medium text-slate-300">
                        Default Platform (if omitted)
                      </label>
                      <select
                        id="vip-import-broker"
                        value={vipImportBroker}
                        onChange={(e) => setVipImportBroker(e.target.value as BrokerId)}
                        className="rounded border border-slate-700 bg-[#0b1628] px-2 py-1 text-xs text-white focus:border-sky-500 focus:outline-none"
                      >
                        <option value="quotex">Quotex</option>
                        <option value="pocket_option">Pocket Option</option>
                      </select>
                    </div>

                    <textarea
                      rows={5}
                      value={vipImportText}
                      onChange={(e) => setVipImportText(e.target.value)}
                      placeholder={'[VIP_VERIFIED]\nquotex | 12345678 | $50.00 | VIP_VERIFIED\n\n[UNVERIFIED]\npocket_option | 87654321 | $15.00 | LOW_DEPOSIT'}
                      className="w-full rounded-lg border border-slate-700 bg-[#0b1628] p-2.5 font-mono text-[11px] text-white focus:border-sky-500 focus:outline-none"
                    />

                    <button
                      type="button"
                      disabled={isImportingVipTxt}
                      onClick={() => void handleImportVipTxt(vipImportText)}
                      className="w-full rounded-lg bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-60 cursor-pointer"
                    >
                      {isImportingVipTxt ? 'Importing...' : 'Import Into Registry'}
                    </button>
                  </div>
                )}

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setShowVipTxtPreview((prev) => !prev)}
                    className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    {showVipTxtPreview ? 'Hide vip_users.txt Preview' : 'Preview Live vip_users.txt'}
                  </button>
                  {showVipTxtPreview && (
                    <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-800 bg-[#060d18] p-3 font-mono text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap break-all">
                      {vipTxtContent || 'No entries yet.'}
                    </pre>
                  )}
                </div>

                {vipTxtMsg && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                      vipTxtMsg.ok
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {vipTxtMsg.text}
                  </div>
                )}
              </section>
            </div>

            {/* Separated VIP Verified ($50+) & Unverified (< $50 / Pending) Lists */}
            <section className="rounded-xl border border-slate-800 bg-[#0b1628]/95 p-5 lg:col-span-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    VIP Verified &amp; Unverified Users
                  </h2>
                  <p className="text-xs text-slate-400">
                    Synced with <span className="font-mono text-sky-300">vip_users.txt</span> — VIP Verified ($50+) and Unverified (&lt; $50 / Pending) are separated below.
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

              {/* Category View Filter */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {(
                  [
                    {
                      id: 'all' as const,
                      label: `All Users (${verifiedFilteredUids.length + unverifiedSavedUids.length + filteredPendingRequests.length})`,
                    },
                    {
                      id: 'verified' as const,
                      label: `VIP Verified (${verifiedFilteredUids.length})`,
                    },
                    {
                      id: 'unverified' as const,
                      label: `Unverified (${unverifiedSavedUids.length + filteredPendingRequests.length})`,
                    },
                  ]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUidCategoryTab(tab.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      uidCategoryTab === tab.id
                        ? tab.id === 'verified'
                          ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                          : tab.id === 'unverified'
                          ? 'border-amber-500/50 bg-amber-500/20 text-amber-300'
                          : 'border-sky-500/50 bg-sky-500/20 text-sky-300'
                        : 'border-slate-800 bg-[#060d18] text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Section 1: VIP Verified Users ($50+) */}
              {uidCategoryTab !== 'unverified' && (
                <div className="mt-4 rounded-xl border border-emerald-500/30 bg-[#060d18]/90 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      <h3 className="font-display text-sm font-bold text-emerald-300">
                        VIP Verified Users ($50+)
                      </h3>
                    </div>
                    <span className="rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                      {verifiedFilteredUids.length} VIP
                    </span>
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3 font-medium">Platform</th>
                          <th className="py-2 px-3 font-medium">UID</th>
                          <th className="py-2 px-3 font-medium text-right">Deposit ($)</th>
                          <th className="py-2 px-3 font-medium">Status</th>
                          <th className="py-2 pl-3 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {verifiedFilteredUids.map((item) => (
                          <tr key={`vip-${item.broker}-${item.uid}`} className="hover:bg-slate-800/30">
                            <td className="py-2.5 pr-3 font-semibold text-white">
                              {item.broker === 'quotex' ? 'Quotex' : 'Pocket Option'}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-emerald-300">{item.uid}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-white">
                              ${item.deposit.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-emerald-400">
                              VIP Verified
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  aria-label={`Edit ${item.uid}`}
                                  onClick={() => {
                                    setFormBroker(item.broker);
                                    setFormUid(item.uid);
                                    setFormDeposit(String(item.deposit));
                                  }}
                                  className="rounded border border-slate-700 bg-[#0b1628] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${item.uid}`}
                                  onClick={() => handleDeleteUid(item.broker, item.uid)}
                                  className="rounded border border-slate-700 bg-[#0b1628] p-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {verifiedFilteredUids.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-5 text-center text-slate-400">
                              No VIP verified ($50+) users matching this filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Section 2: Unverified Users (< $50 & Pending) */}
              {uidCategoryTab !== 'verified' && (
                <div className="mt-4 rounded-xl border border-amber-500/30 bg-[#060d18]/90 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      <h3 className="font-display text-sm font-bold text-amber-300">
                        Unverified Users (&lt; $50 &amp; Pending)
                      </h3>
                    </div>
                    <span className="rounded border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300 tabular-nums">
                      {unverifiedSavedUids.length + filteredPendingRequests.length} Unverified
                    </span>
                  </div>

                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2 pr-3 font-medium">Platform</th>
                          <th className="py-2 px-3 font-medium">UID</th>
                          <th className="py-2 px-3 font-medium text-right">Deposit ($)</th>
                          <th className="py-2 px-3 font-medium">Status</th>
                          <th className="py-2 pl-3 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {unverifiedSavedUids.map((item) => (
                          <tr key={`unv-${item.broker}-${item.uid}`} className="hover:bg-slate-800/30">
                            <td className="py-2.5 pr-3 font-semibold text-white">
                              {item.broker === 'quotex' ? 'Quotex' : 'Pocket Option'}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-amber-300">{item.uid}</td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-white">
                              ${item.deposit.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-amber-400">
                              Low Deposit (&lt; $50)
                            </td>
                            <td className="py-2.5 pl-3 text-right">
                              <div className="inline-flex items-center gap-2">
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
                                <button
                                  type="button"
                                  aria-label={`Edit ${item.uid}`}
                                  onClick={() => {
                                    setFormBroker(item.broker);
                                    setFormUid(item.uid);
                                    setFormDeposit(String(item.deposit));
                                  }}
                                  className="rounded border border-slate-700 bg-[#0b1628] p-1.5 text-slate-300 hover:text-white cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${item.uid}`}
                                  onClick={() => handleDeleteUid(item.broker, item.uid)}
                                  className="rounded border border-slate-700 bg-[#0b1628] p-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}

                        {filteredPendingRequests.map((reqItem) => {
                          const key = `${reqItem.broker}:${reqItem.uid}`;
                          const isBusy = processingPendingKey === key;
                          return (
                            <tr key={`pend-${key}`} className="hover:bg-slate-800/30">
                              <td className="py-2.5 pr-3 font-semibold text-white">
                                {reqItem.broker === 'quotex' ? 'Quotex' : 'Pocket Option'}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-amber-200">{reqItem.uid}</td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-400">
                                $0.00
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-amber-300">
                                Pending Approval ({formatRemainingWait(reqItem.expiresAt, nowMs)})
                              </td>
                              <td className="py-2.5 pl-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleApprovePending(reqItem.broker, reqItem.uid)}
                                    className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-60 cursor-pointer"
                                  >
                                    <CheckCircle2 className="inline h-3 w-3 mr-1" aria-hidden="true" />
                                    Approve VIP
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    aria-label={`Dismiss ${reqItem.uid}`}
                                    onClick={() => handleRejectPending(reqItem.broker, reqItem.uid)}
                                    className="rounded border border-slate-700 bg-[#0b1628] p-1.5 text-rose-400 hover:text-rose-300 disabled:opacity-60 cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}

                        {unverifiedSavedUids.length === 0 && filteredPendingRequests.length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-5 text-center text-slate-400">
                              No unverified or pending users matching this filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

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
