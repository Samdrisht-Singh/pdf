/**
 * Zero-backend offline-first license verification & caching service.
 *
 * Supports:
 *  1. Gumroad License API (one online check, cached locally for offline use,
 *     silently re-validated only when online and > 7 days have elapsed).
 *  2. Offline VIP / Gift Keys verified strictly by SHA-256 hash against
 *     GIFT_KEY_HASHES in src/config/license.ts (no plaintext keys stored).
 */
import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import {
  GIFT_KEY_HASHES,
  GUMROAD_PRODUCT_ID,
  GUMROAD_VERIFY_URL,
  isGumroadConfigured,
} from '../config/license';

const LICENSE_DB_NAME = 'folioforge-license-v1';
const LICENSE_STORE_NAME = 'license';
const LICENSE_RECORD_ID = 'active';
const LICENSE_LS_FALLBACK_KEY = 'folioforge_pro_license_v1';

/** Re-validate Gumroad keys silently at most once every 7 days when online. */
export const REVALIDATION_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const VERIFY_TIMEOUT_MS = 9000;

export type LicenseProviderKind = 'gumroad' | 'gift';
export type LicenseStatus = 'active' | 'inactive' | 'refunded';

export interface LicenseRecord {
  /** Gumroad key (needed for silent 7-day re-checks) or SHA-256 hash for gift keys. */
  token: string;
  /** Masked display string safe to show in Settings UI. */
  keyDisplay: string;
  provider: LicenseProviderKind;
  status: LicenseStatus;
  activatedAt: number;
  lastValidatedAt: number;
  email?: string;
  productName?: string;
}

export interface LicenseActionResult {
  ok: boolean;
  license?: LicenseRecord;
  error?: string;
  code?: 'invalid' | 'offline' | 'refunded' | 'unconfigured' | 'network';
}

interface LicenseDbSchema extends DBSchema {
  license: {
    key: string;
    value: LicenseRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<LicenseDbSchema>> | null = null;

function getLicenseDb(): Promise<IDBPDatabase<LicenseDbSchema>> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<LicenseDbSchema>(LICENSE_DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(LICENSE_STORE_NAME)) {
          db.createObjectStore(LICENSE_STORE_NAME);
        }
      },
    });
  }
  return dbPromise;
}

export function maskLicenseKey(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (clean.length <= 8) return '••••-••••';
  const prefix = clean.slice(0, Math.min(6, clean.indexOf('-') > 0 ? clean.indexOf('-') + 3 : 4));
  const suffix = clean.slice(-4);
  return `${prefix}••••${suffix}`;
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('SHA-256 hashing is unavailable in this browser context.');
  }
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isGiftHashAllowed(hashHex: string): boolean {
  const target = hashHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(target)) return false;
  return GIFT_KEY_HASHES.some((h) => h.trim().toLowerCase() === target);
}

function isValidRecord(value: unknown): value is LicenseRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<LicenseRecord>;
  return (
    typeof r.token === 'string' &&
    r.token.length > 0 &&
    typeof r.keyDisplay === 'string' &&
    (r.provider === 'gumroad' || r.provider === 'gift') &&
    (r.status === 'active' || r.status === 'inactive' || r.status === 'refunded') &&
    typeof r.activatedAt === 'number' &&
    typeof r.lastValidatedAt === 'number'
  );
}

function readLocalStorageMirror(): LicenseRecord | null {
  try {
    const raw = localStorage.getItem(LICENSE_LS_FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLocalStorageMirror(record: LicenseRecord | null): void {
  try {
    if (!record) {
      localStorage.removeItem(LICENSE_LS_FALLBACK_KEY);
    } else {
      localStorage.setItem(LICENSE_LS_FALLBACK_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadCachedLicense(): Promise<LicenseRecord | null> {
  const db = getLicenseDb();
  if (db) {
    try {
      const rec = await (await db).get(LICENSE_STORE_NAME, LICENSE_RECORD_ID);
      if (isValidRecord(rec)) {
        writeLocalStorageMirror(rec);
        return rec;
      }
    } catch {
      // Fall back to localStorage mirror
    }
  }
  return readLocalStorageMirror();
}

export function loadCachedLicenseSync(): LicenseRecord | null {
  return readLocalStorageMirror();
}

export async function saveCachedLicense(record: LicenseRecord): Promise<void> {
  writeLocalStorageMirror(record);
  const db = getLicenseDb();
  if (db) {
    try {
      await (await db).put(LICENSE_STORE_NAME, record, LICENSE_RECORD_ID);
    } catch {
      // Mirror remains saved in localStorage
    }
  }
}

export async function clearCachedLicense(): Promise<void> {
  writeLocalStorageMirror(null);
  const db = getLicenseDb();
  if (db) {
    try {
      await (await db).delete(LICENSE_STORE_NAME, LICENSE_RECORD_ID);
    } catch {
      // Ignore IndexedDB cleanup errors
    }
  }
}

interface GumroadVerifyResponse {
  success?: boolean;
  message?: string;
  purchase?: {
    email?: string;
    product_name?: string;
    refunded?: boolean;
    chargebacked?: boolean;
    disputed?: boolean;
    subscription_cancelled_at?: string | null;
    subscription_failed_at?: string | null;
  };
}

async function callGumroadVerify(
  licenseKey: string,
  incrementUses: boolean
): Promise<{kind: 'ok'; data: GumroadVerifyResponse} | {kind: 'invalid'; message: string} | {kind: 'network'; message: string}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS);
  try {
    const body = new URLSearchParams({
      product_id: GUMROAD_PRODUCT_ID.trim(),
      license_key: licenseKey.trim(),
      increment_uses_count: incrementUses ? 'true' : 'false',
    });
    const res = await fetch(GUMROAD_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as GumroadVerifyResponse;
    if (!res.ok) {
      if (res.status === 404 || data.success === false) {
        return {
          kind: 'invalid',
          message:
            typeof data.message === 'string' && data.message.trim()
              ? data.message.trim()
              : 'That license key was not found for FolioForge Pro.',
        };
      }
      return {
        kind: 'network',
        message: 'Could not reach the license server right now. Please try again shortly.',
      };
    }
    return {kind: 'ok', data};
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      kind: 'network',
      message: aborted
        ? 'License verification timed out. Please check your connection and retry.'
        : 'Unable to reach Gumroad right now. Check your connection and try again.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Activates either an offline VIP/Gift key (SHA-256 hash match) or a Gumroad
 * license key (one online verification, then cached locally for offline use).
 */
export async function activateLicenseKey(rawKey: string): Promise<LicenseActionResult> {
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed.length < 6) {
    return {
      ok: false,
      code: 'invalid',
      error: 'Please enter a valid license or VIP gift key.',
    };
  }

  // 1. Check offline VIP / Gift key hashes first (works with zero internet).
  const normalizedGift = trimmed.toUpperCase();
  if (normalizedGift.startsWith('FF-VIP-') || GIFT_KEY_HASHES.length > 0) {
    try {
      const hash = await sha256Hex(normalizedGift);
      if (isGiftHashAllowed(hash)) {
        const now = Date.now();
        const record: LicenseRecord = {
          token: hash,
          keyDisplay: maskLicenseKey(normalizedGift),
          provider: 'gift',
          status: 'active',
          activatedAt: now,
          lastValidatedAt: now,
          productName: 'FolioForge Pro (VIP Gift)',
        };
        await saveCachedLicense(record);
        return {ok: true, license: record};
      }
      if (normalizedGift.startsWith('FF-VIP-')) {
        return {
          ok: false,
          code: 'invalid',
          error: 'This VIP gift key is not recognized. Double-check every character.',
        };
      }
    } catch {
      if (normalizedGift.startsWith('FF-VIP-')) {
        return {
          ok: false,
          code: 'invalid',
          error: 'Could not verify the VIP key in this browser environment.',
        };
      }
    }
  }

  // 2. Gumroad license verification requires one online check.
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      code: 'offline',
      error:
        'You appear to be offline. Connect once to activate a Gumroad license key (VIP keys work offline).',
    };
  }

  if (!isGumroadConfigured()) {
    return {
      ok: false,
      code: 'unconfigured',
      error:
        'Gumroad Product ID is not configured yet. Set GUMROAD_PRODUCT_ID in src/config/license.ts or activate with a VIP gift key.',
    };
  }

  const verified = await callGumroadVerify(trimmed, true);
  if (verified.kind === 'invalid') {
    return {ok: false, code: 'invalid', error: verified.message};
  }
  if (verified.kind === 'network') {
    return {ok: false, code: 'network', error: verified.message};
  }

  const {data} = verified;
  if (!data.success) {
    return {
      ok: false,
      code: 'invalid',
      error:
        typeof data.message === 'string' && data.message.trim()
          ? data.message.trim()
          : 'This license key is invalid for FolioForge Pro.',
    };
  }

  const purchase = data.purchase;
  if (purchase?.refunded || purchase?.chargebacked || purchase?.disputed) {
    return {
      ok: false,
      code: 'refunded',
      error: 'This license key was refunded or disputed and can no longer unlock Pro.',
    };
  }

  const now = Date.now();
  const record: LicenseRecord = {
    token: trimmed,
    keyDisplay: maskLicenseKey(trimmed),
    provider: 'gumroad',
    status: 'active',
    activatedAt: now,
    lastValidatedAt: now,
    email: typeof purchase?.email === 'string' ? purchase.email : undefined,
    productName:
      typeof purchase?.product_name === 'string'
        ? purchase.product_name
        : 'FolioForge Pro',
  };
  await saveCachedLicense(record);
  return {ok: true, license: record};
}

/**
 * Silently re-checks a cached license.
 * - Offline gift keys are re-verified locally against GIFT_KEY_HASHES.
 * - Gumroad keys are ONLY re-checked when navigator.onLine is true AND
 *   more than 7 days have passed since lastValidatedAt.
 * - Transient network errors never deactivate a paying user's license.
 */
export async function validateCachedLicense(): Promise<LicenseRecord | null> {
  const cached = await loadCachedLicense();
  if (!cached) return null;

  if (cached.provider === 'gift') {
    if (isGiftHashAllowed(cached.token)) {
      return cached;
    }
    const revoked: LicenseRecord = {
      ...cached,
      status: 'inactive',
      lastValidatedAt: Date.now(),
    };
    await saveCachedLicense(revoked);
    return revoked;
  }

  // Gumroad key: skip silently if offline, unconfigured, or checked within 7 days.
  if (cached.status !== 'active') return cached;
  if (!isGumroadConfigured()) return cached;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return cached;
  if (Date.now() - cached.lastValidatedAt < REVALIDATION_INTERVAL_MS) {
    return cached;
  }

  const verified = await callGumroadVerify(cached.token, false);
  if (verified.kind === 'network') {
    // Keep active offline on transient errors.
    return cached;
  }

  const now = Date.now();
  if (verified.kind === 'invalid' || !verified.data.success) {
    const updated: LicenseRecord = {
      ...cached,
      status: 'inactive',
      lastValidatedAt: now,
    };
    await saveCachedLicense(updated);
    return updated;
  }

  const purchase = verified.data.purchase;
  if (purchase?.refunded || purchase?.chargebacked || purchase?.disputed) {
    const refunded: LicenseRecord = {
      ...cached,
      status: 'refunded',
      lastValidatedAt: now,
    };
    await saveCachedLicense(refunded);
    return refunded;
  }

  const refreshed: LicenseRecord = {
    ...cached,
    status: 'active',
    lastValidatedAt: now,
    email: typeof purchase?.email === 'string' ? purchase.email : cached.email,
  };
  await saveCachedLicense(refreshed);
  return refreshed;
}
