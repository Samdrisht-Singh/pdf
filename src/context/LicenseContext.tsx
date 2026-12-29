import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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

  const isPro = Boolean(DEV_BYPASS_PRO || licenseInfo?.status === 'active');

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
    (featureKey: ProFeatureKey) => checkFeatureUnlocked(featureKey, isPro),
    [isPro]
  );

  const isFeatureLocked = useCallback(
    (featureKey: ProFeatureKey) => !checkFeatureUnlocked(featureKey, isPro),
    [isPro]
  );

  const requirePro = useCallback(
    (featureKey: ProFeatureKey, customLabel?: string): boolean => {
      if (checkFeatureUnlocked(featureKey, isPro)) return true;
      setUpgradeFeatureKey(featureKey);
      setUpgradeFeatureName(customLabel ?? PRO_FEATURES[featureKey].label);
      setUpgradeModalOpen(true);
      return false;
    },
    [isPro]
  );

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
