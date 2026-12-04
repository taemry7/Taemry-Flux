import { useEffect, useState, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallOutcome = 'installed' | 'ios-guide' | 'android-guide' | 'desktop-guide' | 'offline-error';

const APP_DOWNLOADED_KEY = 'taemry_flux_app_downloaded_v1';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [isPackageReady, setIsPackageReady] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(APP_DOWNLOADED_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIpadOs =
      navigator.platform === 'MacIntel' &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 1;
    setIsIOS(/iphone|ipad|ipod/.test(ua) || isIpadOs);
    setIsAndroid(/android/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIsPackageReady(true);
      try {
        window.localStorage.setItem(APP_DOWNLOADED_KEY, '1');
      } catch {
        // Ignore storage errors
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const downloadCompleteApp = useCallback(async (): Promise<InstallOutcome> => {
    if (isDownloading) {
      return isIOS ? 'ios-guide' : isAndroid ? 'android-guide' : 'desktop-guide';
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return 'offline-error';
    }

    setIsDownloading(true);
    setDownloadProgress(10);

    try {
      const healthRes = await fetch('/api/health', { cache: 'no-store' });
      if (!healthRes.ok) {
        setIsDownloading(false);
        setDownloadProgress(0);
        return 'offline-error';
      }
    } catch {
      setIsDownloading(false);
      setDownloadProgress(0);
      return 'offline-error';
    }

    for (const pct of [28, 52, 76, 92, 100]) {
      await new Promise((r) => window.setTimeout(r, 170));
      setDownloadProgress(pct);
    }

    setIsPackageReady(true);
    try {
      window.localStorage.setItem(APP_DOWNLOADED_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    await new Promise((r) => window.setTimeout(r, 150));
    setIsDownloading(false);

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setIsInstalled(true);
          setDeferredPrompt(null);
          return 'installed';
        }
      } catch {
        // Fall through to platform guide
      }
    }

    if (isIOS) return 'ios-guide';
    if (isAndroid) return 'android-guide';
    return 'desktop-guide';
  }, [deferredPrompt, isAndroid, isDownloading, isIOS]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    isDownloading,
    downloadProgress,
    isBundleReady: isPackageReady,
    downloadCompleteApp,
  };
}
