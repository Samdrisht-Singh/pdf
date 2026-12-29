import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEV_BYPASS_PRO,
  PRO_FEATURES,
  isFeatureUnlocked as checkFeatureUnlocked,
  type ProFeatureKey,
} from '../config/license';
import {
  activateLicenseKey,
  clearCachedLicense,
  loadCachedLicense,
  loadCachedLicenseSync,
  saveCachedLicense,
  validateCachedLicense,
  type LicenseActionResult,
  type LicenseRecord,
} from '../services/licenseService';
import {PrivacyTrustModal} from '../components/PrivacyTrustModal';
import {UpgradeModal} from '../components/UpgradeModal';

interface LicenseContextValue {
  isPro: boolean;
  isDevBypass: boolean;
  licenseInfo: LicenseRecord | null;
  upgradeModalOpen: boolean;
  upgradeFeatureName: string | null;
  upgradeFeatureKey: ProFeatureKey | null;
  privacyModalOpen: boolean;
  openUpgradeModal: (featureOrKey?: ProFeatureKey | string) => void;
  closeUpgradeModal: () => void;
  openPrivacyModal: () => void;
  closePrivacyModal: () => void;
  activateKey: (key: string) => Promise<LicenseActionResult>;
  deactivateKey: () => Promise<void>;
  isFeatureLocked: (featureKey: ProFeatureKey) => boolean;
  isFeatureUnlocked: (featureKey: ProFeatureKey) => boolean;
  /** Returns true when unlocked; otherwise opens UpgradeModal and returns false. */
  requirePro: (featureKey: ProFeatureKey, customLabel?: string) => boolean;
  /** Dev-only quick tier switcher (undefined in production builds). */
  devSetTier?: (tier: 'free' | 'pro' | 'vip') => Promise<void>;
}

const LicenseContext = createContext<LicenseContextValue | null>(null);

export const LicenseProvider: React.FC<{children: React.ReactNode}> = ({
  children,
}) => {
  const [licenseInfo, setLicenseInfo] = useState<LicenseRecord | null>(() =>
    loadCachedLicenseSync()
  );
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeFeatureName, setUpgradeFeatureName] = useState<string | null>(
    null
  );
  const [upgradeFeatureKey, setUpgradeFeatureKey] =
    useState<ProFeatureKey | null>(null);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [devForceFree, setDevForceFree] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cached = await loadCachedLicense();
      if (!cancelled) setLicenseInfo(cached);
      const refreshed = await validateCachedLicense();
      if (!cancelled) setLicenseInfo(refreshed);
    })();

    const onOnline = () => {
      void validateCachedLicense().then((refreshed) => {
        if (!cancelled) setLicenseInfo(refreshed);
      });
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const isPro = import.meta.env.DEV
    ? !devForceFree && Boolean(DEV_BYPASS_PRO || licenseInfo?.status === 'active')
    : Boolean(DEV_BYPASS_PRO || licenseInfo?.status === 'active');

  const openUpgradeModal = useCallback(
    (featureOrKey?: ProFeatureKey | string) => {
      if (featureOrKey && featureOrKey in PRO_FEATURES) {
        const key = featureOrKey as ProFeatureKey;
        setUpgradeFeatureKey(key);
        setUpgradeFeatureName(PRO_FEATURES[key].label);
      } else if (typeof featureOrKey === 'string' && featureOrKey.trim()) {
        setUpgradeFeatureKey(null);
        setUpgradeFeatureName(featureOrKey.trim());
      } else {
        setUpgradeFeatureKey(null);
        setUpgradeFeatureName(null);
      }
      setUpgradeModalOpen(true);
    },
    []
  );

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
  }, []);

  const openPrivacyModal = useCallback(() => setPrivacyModalOpen(true), []);
  const closePrivacyModal = useCallback(() => setPrivacyModalOpen(false), []);

  const activateKey = useCallback(async (key: string): Promise<LicenseActionResult> => {
    const result = await activateLicenseKey(key);
    if (result.ok && result.license) {
      setLicenseInfo(result.license);
    }
    return result;
  }, []);

  const deactivateKey = useCallback(async () => {
    await clearCachedLicense();
    setLicenseInfo(null);
  }, []);

  const isFeatureUnlocked = useCallback(
    (featureKey: ProFeatureKey) =>
      import.meta.env.DEV && devForceFree
        ? false
        : checkFeatureUnlocked(featureKey, isPro),
    [devForceFree, isPro]
  );

  const isFeatureLocked = useCallback(
    (featureKey: ProFeatureKey) => !isFeatureUnlocked(featureKey),
    [isFeatureUnlocked]
  );

  const requirePro = useCallback(
    (featureKey: ProFeatureKey, customLabel?: string): boolean => {
      if (isFeatureUnlocked(featureKey)) return true;
      setUpgradeFeatureKey(featureKey);
      setUpgradeFeatureName(customLabel ?? PRO_FEATURES[featureKey].label);
      setUpgradeModalOpen(true);
      return false;
    },
    [isFeatureUnlocked]
  );

  const devSetTier = useCallback(async (tier: 'free' | 'pro' | 'vip') => {
    if (!import.meta.env.DEV) return;
    if (tier === 'free') {
      await clearCachedLicense();
      setLicenseInfo(null);
      setDevForceFree(true);
      return;
    }
    const now = Date.now();
    const mockRecord: LicenseRecord =
      tier === 'vip'
        ? {
            token: 'dev-vip-sha256-placeholder',
            keyDisplay: 'FF-VIP-••••TEST',
            provider: 'gift',
            status: 'active',
            activatedAt: now,
            lastValidatedAt: now,
            productName: 'FolioForge Pro VIP (Dev)',
          }
        : {
            token: 'DEV-GUMROAD-MOCK-KEY',
            keyDisplay: 'DEV-GU••••TEST',
            provider: 'gumroad',
            status: 'active',
            activatedAt: now,
            lastValidatedAt: now,
            email: 'dev@folioforge.local',
            productName: 'FolioForge Pro (Dev)',
          };
    setDevForceFree(false);
    await saveCachedLicense(mockRecord);
    setLicenseInfo(mockRecord);
  }, []);

  const debugSnapRef = useRef({
    isPro,
    isDevBypass: DEV_BYPASS_PRO,
    licenseInfo,
    isFeatureUnlocked,
  });
  debugSnapRef.current = {
    isPro,
    isDevBypass: DEV_BYPASS_PRO,
    licenseInfo,
    isFeatureUnlocked,
  };

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let detach: (() => void) | undefined;
    let cancelled = false;
    void import('../utils/devDebug').then(({attachFolioDebug}) => {
      if (cancelled) return;
      detach = attachFolioDebug({
        setTier: devSetTier,
        clearLicense: async () => {
          await clearCachedLicense();
          setLicenseInfo(null);
          setDevForceFree(false);
        },
        simulateExpired: async () => {
          const now = Date.now();
          const expiredMock: LicenseRecord = {
            token: 'DEV-MOCK-EXPIRED-KEY',
            keyDisplay: 'MOCK-••••EXPD',
            provider: 'gumroad',
            status: 'refunded',
            activatedAt: now - 10 * 24 * 60 * 60 * 1000,
            lastValidatedAt: now,
            email: 'dev-test@folioforge.local',
            productName: 'FolioForge Pro (Simulated Refund)',
          };
          setDevForceFree(true);
          await saveCachedLicense(expiredMock);
          setLicenseInfo(expiredMock);
        },
        getSnapshot: () => debugSnapRef.current,
      });
    });
    return () => {
      cancelled = true;
      detach?.();
    };
  }, [devSetTier]);

  const value = useMemo<LicenseContextValue>(
    () => ({
      isPro,
      isDevBypass: DEV_BYPASS_PRO,
      licenseInfo,
      upgradeModalOpen,
      upgradeFeatureName,
      upgradeFeatureKey,
      privacyModalOpen,
      openUpgradeModal,
      closeUpgradeModal,
      openPrivacyModal,
      closePrivacyModal,
      activateKey,
      deactivateKey,
      isFeatureLocked,
      isFeatureUnlocked,
      requirePro,
      ...(import.meta.env.DEV ? {devSetTier} : {}),
    }),
    [
      isPro,
      licenseInfo,
      upgradeModalOpen,
      upgradeFeatureName,
      upgradeFeatureKey,
      privacyModalOpen,
      openUpgradeModal,
      closeUpgradeModal,
      openPrivacyModal,
      closePrivacyModal,
      activateKey,
      deactivateKey,
      isFeatureLocked,
      isFeatureUnlocked,
      requirePro,
      devSetTier,
    ]
  );

  return (
    <LicenseContext.Provider value={value}>
      {children}
      <UpgradeModal />
      <PrivacyTrustModal />
    </LicenseContext.Provider>
  );
};

export function useLicense(): LicenseContextValue {
  const ctx = useContext(LicenseContext);
  if (!ctx) {
    throw new Error('useLicense must be used inside a LicenseProvider.');
  }
  return ctx;
}
