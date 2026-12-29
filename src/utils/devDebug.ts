/**
 * Dev-only license debugging helper (`window.__folioDebug`).
 *
 * Loaded dynamically from LicenseContext ONLY when `import.meta.env.DEV` is true,
 * so Vite/Rollup completely eliminates this module from production `dist/` builds.
 */
import {PRO_FEATURE_LIST, type ProFeatureKey} from '../config/license';
import type {LicenseRecord} from '../services/licenseService';

export type DebugTier = 'free' | 'pro' | 'vip';

export interface FolioDebugSnapshot {
  isPro: boolean;
  isDevBypass: boolean;
  licenseInfo: LicenseRecord | null;
  isFeatureUnlocked: (featureKey: ProFeatureKey) => boolean;
}

export interface FolioDebugHandlers {
  setTier: (tier: DebugTier) => Promise<void>;
  clearLicense: () => Promise<void>;
  simulateExpired: () => Promise<void>;
  getSnapshot: () => FolioDebugSnapshot;
}

export interface FolioDebugApi {
  setTier: (tier: DebugTier) => Promise<void>;
  clearLicense: () => Promise<void>;
  simulateExpired: () => Promise<void>;
  inspect: () => {
    isPro: boolean;
    isDevBypass: boolean;
    licenseInfo: LicenseRecord | null;
    features: Record<ProFeatureKey, boolean>;
  };
}

declare global {
  interface Window {
    __folioDebug?: FolioDebugApi;
  }
}

let activeHandlers: FolioDebugHandlers | null = null;

function requireHandlers(): FolioDebugHandlers {
  if (!activeHandlers) {
    throw new Error('[__folioDebug] LicenseProvider is not mounted yet.');
  }
  return activeHandlers;
}

export function attachFolioDebug(handlers: FolioDebugHandlers): () => void {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return () => {};
  }

  activeHandlers = handlers;

  const api: FolioDebugApi = {
    async setTier(tier: DebugTier) {
      if (tier !== 'free' && tier !== 'pro' && tier !== 'vip') {
        console.warn('[__folioDebug] Invalid tier. Use "free", "pro", or "vip".');
        return;
      }
      await requireHandlers().setTier(tier);
      console.info(`[__folioDebug] Switched license tier → "${tier}"`);
      api.inspect();
    },

    async clearLicense() {
      await requireHandlers().clearLicense();
      console.info('[__folioDebug] Cleared cached license (IndexedDB + localStorage).');
      api.inspect();
    },

    async simulateExpired() {
      await requireHandlers().simulateExpired();
      console.warn(
        '[__folioDebug] Simulated refunded/expired Gumroad response. Existing user data remains intact.'
      );
      api.inspect();
    },

    inspect() {
      const snap = requireHandlers().getSnapshot();
      const features = {} as Record<ProFeatureKey, boolean>;
      const rows = PRO_FEATURE_LIST.map((f) => {
        const unlocked = snap.isFeatureUnlocked(f.key);
        features[f.key] = unlocked;
        return {
          Feature: f.shortLabel,
          Key: f.key,
          State: unlocked ? 'UNLOCKED' : 'LOCKED',
        };
      });

      console.groupCollapsed(
        `[__folioDebug] isPro=${snap.isPro} | provider=${snap.licenseInfo?.provider ?? 'none'} | status=${snap.licenseInfo?.status ?? 'none'}`
      );
      console.log('isPro:', snap.isPro);
      console.log('isDevBypass (VITE_DEV_PRO):', snap.isDevBypass);
      console.log('licenseInfo:', snap.licenseInfo);
      console.table(rows);
      console.groupEnd();

      return {
        isPro: snap.isPro,
        isDevBypass: snap.isDevBypass,
        licenseInfo: snap.licenseInfo,
        features,
      };
    },
  };

  window.__folioDebug = api;

  return () => {
    if (window.__folioDebug === api) {
      delete window.__folioDebug;
    }
    if (activeHandlers === handlers) {
      activeHandlers = null;
    }
  };
}
