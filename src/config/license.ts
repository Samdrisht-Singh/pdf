/**
 * FolioForge Pro — License & Feature Gating Configuration
 *
 * Replace GUMROAD_PRODUCT_ID and CHECKOUT_URL with your real Gumroad values
 * before publishing. For offline VIP/Gift keys, run:
 *   node scripts/generate-vip-key.mjs
 * and paste ONLY the generated SHA-256 hash string(s) into GIFT_KEY_HASHES.
 */

export const GUMROAD_PRODUCT_ID = 'YOUR_GUMROAD_PRODUCT_ID';
export const CHECKOUT_URL = 'https://gumroad.com/l/YOUR_PRODUCT_SLUG';
export const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

/** Set VITE_DEV_PRO=true in .env.local to preview all Pro features during development. */
export const DEV_BYPASS_PRO: boolean =
  import.meta.env.VITE_DEV_PRO === 'true';

/**
 * SHA-256 hex hashes of offline VIP / Gift keys (format: FF-VIP-XXXX-XXXX).
 * Generate keys locally with `node scripts/generate-vip-key.mjs`.
 * Never paste plaintext gift keys into this file.
 */
export const GIFT_KEY_HASHES: string[] = [
  // Example hash format (64 lowercase hex chars):
  // ' c6a7426175f75479f0400880588baca80eb6018e55716b163be80914592d4410',
];

/** Starter templates that remain 100% Free forever (remaining 35+ templates require Pro). */
export const FREE_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'cornell',
  'outline',
  'qa',
  'twocolumn',
  'formulasheet',
  'kwl',
]);

/** First N built-in Study Asset Vault items remain Free forever as a starter pack. */
export const FREE_VAULT_STARTER_COUNT = 10;

export type ProFeatureKey =
  | 'office-convert'
  | 'offline-ocr'
  | 'pdf-toolkit'
  | 'notebook-studio'
  | 'exam-os'
  | 'asset-vault';

export interface ProFeatureMeta {
  key: ProFeatureKey;
  label: string;
  shortLabel: string;
  summary: string;
  highlights: string[];
}

export const PRO_FEATURES: Record<ProFeatureKey, ProFeatureMeta> = {
  'office-convert': {
    key: 'office-convert',
    label: 'Office & Note Conversion Suite',
    shortLabel: 'Convert Suite',
    summary: 'Unlimited private PDF ↔ Office and publication-ready note exports.',
    highlights: [
      'PDF ↔ Word (.docx), Excel (.xlsx), PowerPoint (.pptx)',
      'HTML, Markdown, and plain text conversions offline',
      'Print-ready PDF note export with Cover Page & TOC',
      'Obsidian-ready Markdown (.md) note export',
    ],
  },
  'offline-ocr': {
    key: 'offline-ocr',
    label: 'Offline OCR & Lasso → OCR',
    shortLabel: 'Offline OCR',
    summary: 'Make scanned textbooks and Hindi/English handouts searchable on-device.',
    highlights: [
      'Full-page English & Hindi (Devanagari) OCR',
      'Circle any region with Stylus Lasso → Text Box or Note',
      'Zero uploads, zero page limits, works fully offline',
    ],
  },
  'pdf-toolkit': {
    key: 'pdf-toolkit',
    label: 'PDF Security, Repair & Comparison Toolkit',
    shortLabel: 'PDF Toolkit',
    summary: 'Protect, clean, compare, and salvage important PDFs privately.',
    highlights: [
      'Password encrypt, unlock & permanent visual redaction',
      'Lossless & raster compression + text-safe grayscale',
      'Side-by-side text & pixel visual PDF comparison',
      'Damaged PDF repair & embedded JPEG extractor',
    ],
  },
  'notebook-studio': {
    key: 'notebook-studio',
    label: 'Notebook Customization Studio & 41 Templates',
    shortLabel: 'Studio & Templates',
    summary: 'Craft custom virtual notebooks, import fonts, and unlock every study layout.',
    highlights: [
      'All 41 study templates (35 specialized layouts unlocked)',
      '12 Studio presets, spiral/ring/leather bindings & borders',
      'Custom .ttf/.otf/.woff/.woff2 font imports',
      'Indian Register & Stamps Designer (mm ruling)',
    ],
  },
  'exam-os': {
    key: 'exam-os',
    label: 'Exam Power Tools, Revision OS & Infinite Canvas',
    shortLabel: 'Exam OS',
    summary: 'Turn every PDF into an active-recall, spaced-repetition exam system.',
    highlights: [
      '1-click Cheat Sheet generator & Global Offline Search',
      '1/3/7/21-day Spaced Repetition, Flashcards & Due Today',
      'One-click Revision Slides with laser pointer',
      'Infinite Canvas whiteboard + Diagram & Chart Studios',
    ],
  },
  'asset-vault': {
    key: 'asset-vault',
    label: 'Study Asset Vault (564 Diagrams)',
    shortLabel: 'Asset Vault',
    summary: 'Unlock all 564 subject diagrams, schematics, stickers, and custom packs.',
    highlights: [
      'Full 564-item biology, physics, chemistry & math vault',
      '10 starter items stay free forever',
      'Import & export custom reusable asset packs',
    ],
  },
};

export const PRO_FEATURE_LIST: ProFeatureMeta[] = Object.values(PRO_FEATURES);

export function isFeatureUnlocked(
  featureKey: ProFeatureKey,
  isPro: boolean
): boolean {
  if (DEV_BYPASS_PRO) return true;
  if (!(featureKey in PRO_FEATURES)) return true;
  return Boolean(isPro);
}

export function isTemplateUnlocked(templateId: string, isPro: boolean): boolean {
  if (DEV_BYPASS_PRO || isPro) return true;
  return FREE_TEMPLATE_IDS.has(templateId);
}

export function isSafeCheckoutUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isGumroadConfigured(): boolean {
  const id = GUMROAD_PRODUCT_ID.trim();
  return Boolean(id && id !== 'YOUR_GUMROAD_PRODUCT_ID');
}
