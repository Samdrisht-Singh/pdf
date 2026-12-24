import type {PDFFont, PDFDocument, PDFPage} from '@cantoo/pdf-lib';
import {degrees, rgb, StandardFonts} from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import {sanitizeCssFontName} from '../utils/safeUrl';
import type {
  CustomFontFamilyId,
  HandwritingFontId,
  InkStyleId,
  NotebookCustomTheme,
  NotebookFontFamily,
  SystemFontFamilyId,
  TemplateWritingStyle,
  TextEditFontFamily,
} from '../types/document';
import {resolveAppAssetUrl} from '../utils/assetUrl';

export type FontScriptKind = 'latin' | 'devanagari' | 'gurmukhi';

export interface BundledFontCatalogEntry {
  id: NotebookFontFamily | 'devanagari' | 'gurmukhi';
  label: string;
  shortLabel: string;
  category: 'handwriting' | 'core' | 'custom' | 'system';
  cssFamily: string;
  canvasFontName: string;
  previewSample: string;
  scriptCoverage: string;
  fallbackNote: string;
  ascentRatio: number;
  descentRatio: number;
  recommendedSizeRatio: number;
  packageName: string;
  version: string;
  license: 'OFL-1.1' | 'Apache-2.0' | 'User-Imported' | 'System (Local)';
  attribution: string;
  supportsRealBold: boolean;
  supportsDevanagari: boolean;
  supportsGurmukhi: boolean;
  latinWoff2: string;
  latinBoldWoff2?: string;
  devanagariWoff2?: string;
  devanagariBoldWoff2?: string;
  gurmukhiWoff2?: string;
  gurmukhiBoldWoff2?: string;
  isCustom?: boolean;
  isSystem?: boolean;
  customFontId?: string;
  format?: 'ttf' | 'otf' | 'woff' | 'woff2';
  fileName?: string;
  sizeBytes?: number;
  createdAt?: number;
}

const DEVANAGARI_FALLBACK_CSS = '"Kalam", "Noto Sans Devanagari"';
const GURMUKHI_FALLBACK_CSS = '"Baloo Paaji 2", "Noto Sans Gurmukhi"';
const SCRIPT_FALLBACK_STACK = `${DEVANAGARI_FALLBACK_CSS}, ${GURMUKHI_FALLBACK_CSS}, "Public Sans", system-ui, sans-serif`;

export const HANDWRITING_FONT_IDS: HandwritingFontId[] = [
  'kalam',
  'caveat',
  'patrick-hand',
  'indie-flower',
  'shadows-into-light',
  'reenie-beanie',
  'nanum-pen-script',
  'handlee',
  'gloria-hallelujah',
  'architects-daughter',
  'covered-by-your-grace',
  'homemade-apple',
  'baloo-paaji-2',
  'study-kathen',
  'study-mithiara',
  'study-made-gentle',
  'study-happydownloads-handwritten',
  'study-happydownloads-neat',
  'study-chicken-pie',
  'study-sunflower',
  'study-farmhouse',
];

export const FONT_CATALOG: BundledFontCatalogEntry[] = [
  {
    id: 'kalam',
    label: 'Kalam (Handwritten Devanagari + Latin)',
    shortLabel: 'Kalam',
    category: 'handwriting',
    cssFamily: `"Kalam", "Noto Sans Devanagari", ${GURMUKHI_FALLBACK_CSS}, cursive, sans-serif`,
    canvasFontName: 'Kalam',
    previewSample: 'Neat ballpoint notebook • हिन्दी नोट्स',
    scriptCoverage: 'Latin + Devanagari (Hindi)',
    fallbackNote: 'Punjabi (Gurmukhi) falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 1.063,
    descentRatio: 0.531,
    recommendedSizeRatio: 0.62,
    packageName: '@fontsource/kalam',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Indian Type Foundry (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: true,
    supportsGurmukhi: false,
    latinWoff2: 'kalam-latin-400-normal.woff2',
    latinBoldWoff2: 'kalam-latin-700-normal.woff2',
    devanagariWoff2: 'kalam-devanagari-400-normal.woff2',
    devanagariBoldWoff2: 'kalam-devanagari-700-normal.woff2',
  },
  {
    id: 'caveat',
    label: 'Caveat',
    shortLabel: 'Caveat',
    category: 'handwriting',
    cssFamily: `"Caveat", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Caveat',
    previewSample: 'Quick flowing lecture notes',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.96,
    descentRatio: 0.3,
    recommendedSizeRatio: 0.68,
    packageName: '@fontsource/caveat',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'The Caveat Project Authors & Pablo Impallari (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'caveat-latin-400-normal.woff2',
    latinBoldWoff2: 'caveat-latin-700-normal.woff2',
  },
  {
    id: 'patrick-hand',
    label: 'Patrick Hand',
    shortLabel: 'Patrick Hand',
    category: 'handwriting',
    cssFamily: `"Patrick Hand", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Patrick Hand',
    previewSample: 'Clean classroom print script',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 1.042,
    descentRatio: 0.312,
    recommendedSizeRatio: 0.64,
    packageName: '@fontsource/patrick-hand',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Patrick Wagesreiter (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'patrick-hand-latin-400-normal.woff2',
  },
  {
    id: 'indie-flower',
    label: 'Indie Flower',
    shortLabel: 'Indie Flower',
    category: 'handwriting',
    cssFamily: `"Indie Flower", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Indie Flower',
    previewSample: 'Relaxed marker & study cards',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.9707,
    descentRatio: 0.4883,
    recommendedSizeRatio: 0.6,
    packageName: '@fontsource/indie-flower',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Kimberly Geswein (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'indie-flower-latin-400-normal.woff2',
  },
  {
    id: 'shadows-into-light',
    label: 'Shadows Into Light',
    shortLabel: 'Shadows',
    category: 'handwriting',
    cssFamily: `"Shadows Into Light", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Shadows Into Light',
    previewSample: 'Tall upright pen strokes',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 1.1748,
    descentRatio: 0.4316,
    recommendedSizeRatio: 0.6,
    packageName: '@fontsource/shadows-into-light',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Kimberly Geswein (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'shadows-into-light-latin-400-normal.woff2',
  },
  {
    id: 'reenie-beanie',
    label: 'Reenie Beanie',
    shortLabel: 'Reenie Beanie',
    category: 'handwriting',
    cssFamily: `"Reenie Beanie", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Reenie Beanie',
    previewSample: 'Fine-tip fast fountain scribble',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.75,
    descentRatio: 0.25,
    recommendedSizeRatio: 0.74,
    packageName: '@fontsource/reenie-beanie',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'James Grieshaber / Typeco (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'reenie-beanie-latin-400-normal.woff2',
  },
  {
    id: 'nanum-pen-script',
    label: 'Nanum Pen Script',
    shortLabel: 'Nanum Pen',
    category: 'handwriting',
    cssFamily: `"Nanum Pen Script", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Nanum Pen Script',
    previewSample: 'Warm fountain pen margin script',
    scriptCoverage: 'Latin only (Korean omitted to save bundle size)',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.8,
    descentRatio: 0.2,
    recommendedSizeRatio: 0.72,
    packageName: '@fontsource/nanum-pen-script',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'NHN Corp & Sandoll Communications (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'nanum-pen-script-latin-400-normal.woff2',
  },
  {
    id: 'handlee',
    label: 'Handlee',
    shortLabel: 'Handlee',
    category: 'handwriting',
    cssFamily: `"Handlee", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Handlee',
    previewSample: 'Steady homework notebook pen',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.934,
    descentRatio: 0.401,
    recommendedSizeRatio: 0.62,
    packageName: '@fontsource/handlee',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Joe Prince / Admix Designs (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'handlee-latin-400-normal.woff2',
  },
  {
    id: 'gloria-hallelujah',
    label: 'Gloria Hallelujah',
    shortLabel: 'Gloria',
    category: 'handwriting',
    cssFamily: `"Gloria Hallelujah", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Gloria Hallelujah',
    previewSample: 'Rounded felt-tip caps & notes',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 1.4053,
    descentRatio: 0.5771,
    recommendedSizeRatio: 0.54,
    packageName: '@fontsource/gloria-hallelujah',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Kimberly Geswein (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'gloria-hallelujah-latin-400-normal.woff2',
  },
  {
    id: 'architects-daughter',
    label: 'Architects Daughter',
    shortLabel: 'Architects',
    category: 'handwriting',
    cssFamily: `"Architects Daughter", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Architects Daughter',
    previewSample: 'Drafting blueprint lettering',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.9863,
    descentRatio: 0.4033,
    recommendedSizeRatio: 0.58,
    packageName: '@fontsource/architects-daughter',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Kimberly Geswein (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'architects-daughter-latin-400-normal.woff2',
  },
  {
    id: 'covered-by-your-grace',
    label: 'Covered By Your Grace',
    shortLabel: 'Covered Grace',
    category: 'handwriting',
    cssFamily: `"Covered By Your Grace", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Covered By Your Grace',
    previewSample: 'Tall condensed study notes',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.9717,
    descentRatio: 0.375,
    recommendedSizeRatio: 0.64,
    packageName: '@fontsource/covered-by-your-grace',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Kimberly Geswein (SIL Open Font License 1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'covered-by-your-grace-latin-400-normal.woff2',
  },
  {
    id: 'homemade-apple',
    label: 'Homemade Apple',
    shortLabel: 'Homemade Apple',
    category: 'handwriting',
    cssFamily: `"Homemade Apple", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Homemade Apple',
    previewSample: 'Loopy cursive signature script',
    scriptCoverage: 'Latin only',
    fallbackNote: 'Hindi falls back to Kalam / Noto Sans Devanagari; Punjabi falls back to Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 1.2959,
    descentRatio: 0.8457,
    recommendedSizeRatio: 0.5,
    packageName: '@fontsource/homemade-apple',
    version: '5.3.1',
    license: 'Apache-2.0',
    attribution: 'Font Diner (Apache License 2.0)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'homemade-apple-latin-400-normal.woff2',
  },
  {
    id: 'baloo-paaji-2',
    label: 'Baloo Paaji 2 (Gurmukhi + Latin)',
    shortLabel: 'Baloo Paaji',
    category: 'handwriting',
    cssFamily: `"Baloo Paaji 2", "Noto Sans Gurmukhi", ${DEVANAGARI_FALLBACK_CSS}, cursive, sans-serif`,
    canvasFontName: 'Baloo Paaji 2',
    previewSample: 'ਪੰਜਾਬੀ ਲਿਖਤ • Rounded note script',
    scriptCoverage: 'Latin + Gurmukhi (Punjabi)',
    fallbackNote: 'Hindi (Devanagari) falls back to Kalam / Noto Sans Devanagari.',
    ascentRatio: 1.157,
    descentRatio: 0.614,
    recommendedSizeRatio: 0.6,
    packageName: '@fontsource/baloo-paaji-2',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Ek Type (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: true,
    latinWoff2: 'baloo-paaji-2-latin-400-normal.woff2',
    latinBoldWoff2: 'baloo-paaji-2-latin-700-normal.woff2',
    gurmukhiWoff2: 'baloo-paaji-2-gurmukhi-400-normal.woff2',
    gurmukhiBoldWoff2: 'baloo-paaji-2-gurmukhi-700-normal.woff2',
  },
  // Curated Aesthetic Study Font Presets (local drop-in in /fonts/study/ + bundled offline fallbacks)
  {
    id: 'study-kathen',
    label: 'Kathen (Bold Script)',
    shortLabel: 'Kathen',
    category: 'handwriting',
    cssFamily: `"Kathen", "Caveat", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Caveat',
    previewSample: 'Bold flowing headings & titles',
    scriptCoverage: 'Latin (drop-in /fonts/study/kathen.woff2 or Caveat Bold fallback)',
    fallbackNote: 'Uses bundled Caveat Bold until you drop kathen.woff2 into public/fonts/study/ (no external CDNs).',
    ascentRatio: 0.96,
    descentRatio: 0.3,
    recommendedSizeRatio: 0.68,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Caveat, OFL-1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'caveat-latin-700-normal.woff2',
    latinBoldWoff2: 'caveat-latin-700-normal.woff2',
  },
  {
    id: 'study-mithiara',
    label: 'Mithiara (Script)',
    shortLabel: 'Mithiara',
    category: 'handwriting',
    cssFamily: `"Mithiara", "Homemade Apple", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Homemade Apple',
    previewSample: 'Elegant aesthetic chapter titles',
    scriptCoverage: 'Latin (drop-in /fonts/study/mithiara.woff2 or Homemade Apple fallback)',
    fallbackNote: 'Uses bundled Homemade Apple until you drop mithiara.woff2 into public/fonts/study/.',
    ascentRatio: 1.2,
    descentRatio: 0.65,
    recommendedSizeRatio: 0.54,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'Apache-2.0',
    attribution: 'FolioForge Study Preset (fallback: Homemade Apple, Apache-2.0)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'homemade-apple-latin-400-normal.woff2',
  },
  {
    id: 'study-made-gentle',
    label: 'made gentle (Soft Display)',
    shortLabel: 'made gentle',
    category: 'handwriting',
    cssFamily: `"made gentle", "Baloo Paaji 2", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Baloo Paaji 2',
    previewSample: 'Soft rounded anatomy headings',
    scriptCoverage: 'Latin (drop-in /fonts/study/made-gentle.woff2 or Baloo Paaji 2 Bold fallback)',
    fallbackNote: 'Uses bundled Baloo Paaji 2 Bold until you drop made-gentle.woff2 into public/fonts/study/.',
    ascentRatio: 1.12,
    descentRatio: 0.5,
    recommendedSizeRatio: 0.62,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Baloo Paaji 2, OFL-1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: true,
    latinWoff2: 'baloo-paaji-2-latin-700-normal.woff2',
    latinBoldWoff2: 'baloo-paaji-2-latin-700-normal.woff2',
    gurmukhiWoff2: 'baloo-paaji-2-gurmukhi-700-normal.woff2',
  },
  {
    id: 'study-happydownloads-handwritten',
    label: 'HappyDownloads Handwritten',
    shortLabel: 'HD Hand',
    category: 'handwriting',
    cssFamily: `"HappyDownloads Handwritten", "Handlee", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Handlee',
    previewSample: 'Smooth digital iPad note style',
    scriptCoverage: 'Latin (drop-in /fonts/study/happydownloads-handwritten.woff2 or Handlee fallback)',
    fallbackNote: 'Uses bundled Handlee until you drop happydownloads-handwritten.woff2 into public/fonts/study/.',
    ascentRatio: 1.0,
    descentRatio: 0.34,
    recommendedSizeRatio: 0.62,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Handlee, OFL-1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'handlee-latin-400-normal.woff2',
  },
  {
    id: 'study-happydownloads-neat',
    label: 'HappyDownloads Neat',
    shortLabel: 'HD Neat',
    category: 'handwriting',
    cssFamily: `"HappyDownloads Neat", "Patrick Hand", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Patrick Hand',
    previewSample: 'Crisp uniform study bullets',
    scriptCoverage: 'Latin (drop-in /fonts/study/happydownloads-neat.woff2 or Patrick Hand fallback)',
    fallbackNote: 'Uses bundled Patrick Hand until you drop happydownloads-neat.woff2 into public/fonts/study/.',
    ascentRatio: 1.04,
    descentRatio: 0.31,
    recommendedSizeRatio: 0.64,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Patrick Hand, OFL-1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'patrick-hand-latin-400-normal.woff2',
  },
  {
    id: 'study-chicken-pie',
    label: 'Chicken Pie (Cute Print)',
    shortLabel: 'Chicken Pie',
    category: 'handwriting',
    cssFamily: `"Chicken Pie", "Indie Flower", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Indie Flower',
    previewSample: 'Friendly flashcards & sticky notes',
    scriptCoverage: 'Latin (drop-in /fonts/study/chicken-pie.woff2 or Indie Flower fallback)',
    fallbackNote: 'Uses bundled Indie Flower until you drop chicken-pie.woff2 into public/fonts/study/.',
    ascentRatio: 0.97,
    descentRatio: 0.48,
    recommendedSizeRatio: 0.6,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Indie Flower, OFL-1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'indie-flower-latin-400-normal.woff2',
  },
  {
    id: 'study-sunflower',
    label: 'Sunflower (Tall Neat)',
    shortLabel: 'Sunflower',
    category: 'handwriting',
    cssFamily: `"Sunflower", "Covered By Your Grace", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Covered By Your Grace',
    previewSample: 'Clean tall diagram labels',
    scriptCoverage: 'Latin (drop-in /fonts/study/sunflower.woff2 or Covered By Your Grace fallback)',
    fallbackNote: 'Uses bundled Covered By Your Grace until you drop sunflower.woff2 into public/fonts/study/.',
    ascentRatio: 1.0,
    descentRatio: 0.35,
    recommendedSizeRatio: 0.66,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Covered By Your Grace, OFL-1.1)',
    supportsRealBold: false,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'covered-by-your-grace-latin-400-normal.woff2',
  },
  {
    id: 'study-farmhouse',
    label: 'FARMHOUSE (Block Headings)',
    shortLabel: 'FARMHOUSE',
    category: 'handwriting',
    cssFamily: `"FARMHOUSE", "Architects Daughter", "Plus Jakarta Sans", ${SCRIPT_FALLBACK_STACK}`,
    canvasFontName: 'Architects Daughter',
    previewSample: 'BLOCK CHAPTER HEADERS',
    scriptCoverage: 'Latin (drop-in /fonts/study/farmhouse.woff2 or Architects Daughter fallback)',
    fallbackNote: 'Uses bundled Architects Daughter until you drop farmhouse.woff2 into public/fonts/study/.',
    ascentRatio: 1.02,
    descentRatio: 0.36,
    recommendedSizeRatio: 0.62,
    packageName: 'study-preset',
    version: '1.0.0',
    license: 'OFL-1.1',
    attribution: 'FolioForge Study Preset (fallback: Architects Daughter, OFL-1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'architects-daughter-latin-400-normal.woff2',
    latinBoldWoff2: 'plus-jakarta-sans-latin-700-normal.woff2',
  },
  {
    id: 'sans',
    label: 'Public Sans (Clean Print)',
    shortLabel: 'Clean Sans',
    category: 'core',
    cssFamily: '"Public Sans", "Noto Sans Devanagari", "Baloo Paaji 2", "Noto Sans Gurmukhi", system-ui, sans-serif',
    canvasFontName: 'Public Sans',
    previewSample: 'Crisp textbook reading font',
    scriptCoverage: 'Latin (Devanagari & Gurmukhi via Noto Sans)',
    fallbackNote: 'Uses Noto Sans Devanagari (Hindi) and Baloo Paaji 2 / Noto Sans Gurmukhi (Punjabi).',
    ascentRatio: 0.95,
    descentRatio: 0.225,
    recommendedSizeRatio: 0.62,
    packageName: '@fontsource/public-sans',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'USWDS / Public Sans Authors (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'public-sans-latin-400-normal.woff2',
    latinBoldWoff2: 'public-sans-latin-700-normal.woff2',
  },
  {
    id: 'display',
    label: 'Plus Jakarta Sans (Modern Headings)',
    shortLabel: 'Jakarta Sans',
    category: 'core',
    cssFamily: '"Plus Jakarta Sans", "Noto Sans Devanagari", "Baloo Paaji 2", "Noto Sans Gurmukhi", system-ui, sans-serif',
    canvasFontName: 'Plus Jakarta Sans',
    previewSample: 'Clean modern title & notes',
    scriptCoverage: 'Latin (Devanagari & Gurmukhi via Noto Sans)',
    fallbackNote: 'Uses Noto Sans Devanagari (Hindi) and Baloo Paaji 2 / Noto Sans Gurmukhi (Punjabi).',
    ascentRatio: 1.038,
    descentRatio: 0.222,
    recommendedSizeRatio: 0.62,
    packageName: '@fontsource/plus-jakarta-sans',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Tokotype / Plus Jakarta Project (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'plus-jakarta-sans-latin-400-normal.woff2',
    latinBoldWoff2: 'plus-jakarta-sans-latin-700-normal.woff2',
  },
  {
    id: 'serif',
    label: 'Classic Serif (Academic)',
    shortLabel: 'Serif',
    category: 'core',
    cssFamily: 'Georgia, "Noto Serif", "Times New Roman", "Noto Sans Devanagari", "Noto Sans Gurmukhi", serif',
    canvasFontName: 'Georgia',
    previewSample: 'Academic book & exam paper print',
    scriptCoverage: 'Latin (Devanagari & Gurmukhi via Noto Sans)',
    fallbackNote: 'Hindi uses Noto Sans Devanagari; Punjabi uses Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 0.917,
    descentRatio: 0.219,
    recommendedSizeRatio: 0.62,
    packageName: '@cantoo/pdf-lib StandardFonts.TimesRoman',
    version: 'PDF Base-14',
    license: 'OFL-1.1',
    attribution: 'System Georgia / PDF Standard Times Roman',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'public-sans-latin-400-normal.woff2',
    latinBoldWoff2: 'public-sans-latin-700-normal.woff2',
  },
  {
    id: 'mono',
    label: 'JetBrains Mono (Code & Maths)',
    shortLabel: 'Mono',
    category: 'core',
    cssFamily: '"JetBrains Mono", "Noto Sans Devanagari", "Noto Sans Gurmukhi", monospace',
    canvasFontName: 'JetBrains Mono',
    previewSample: 'f(x) = a*x^2 + b*x + c',
    scriptCoverage: 'Latin (Devanagari & Gurmukhi via Noto Sans)',
    fallbackNote: 'Hindi uses Noto Sans Devanagari; Punjabi uses Baloo Paaji 2 / Noto Sans Gurmukhi.',
    ascentRatio: 1.02,
    descentRatio: 0.3,
    recommendedSizeRatio: 0.58,
    packageName: '@fontsource/jetbrains-mono',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'JetBrains s.r.o. (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: false,
    latinWoff2: 'jetbrains-mono-latin-400-normal.woff2',
    latinBoldWoff2: 'jetbrains-mono-latin-700-normal.woff2',
  },
  {
    id: 'devanagari',
    label: 'Noto Sans Devanagari (Hindi Print)',
    shortLabel: 'Hindi Noto',
    category: 'core',
    cssFamily: '"Noto Sans Devanagari", "Public Sans", system-ui, sans-serif',
    canvasFontName: 'Noto Sans Devanagari',
    previewSample: 'मानक हिन्दी देवनागरी फ़ॉन्ट',
    scriptCoverage: 'Devanagari (Hindi / Sanskrit / Marathi) + Latin',
    fallbackNote: 'Native Devanagari script coverage.',
    ascentRatio: 0.896,
    descentRatio: 0.408,
    recommendedSizeRatio: 0.6,
    packageName: '@fontsource/noto-sans-devanagari',
    version: '5.3.2',
    license: 'OFL-1.1',
    attribution: 'Google Noto Fonts (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: true,
    supportsGurmukhi: false,
    latinWoff2: 'public-sans-latin-400-normal.woff2',
    latinBoldWoff2: 'public-sans-latin-700-normal.woff2',
    devanagariWoff2: 'noto-sans-devanagari-devanagari-400-normal.woff2',
    devanagariBoldWoff2: 'noto-sans-devanagari-devanagari-700-normal.woff2',
  },
  {
    id: 'gurmukhi',
    label: 'Noto Sans Gurmukhi (Punjabi Print)',
    shortLabel: 'Punjabi Noto',
    category: 'core',
    cssFamily: '"Noto Sans Gurmukhi", "Baloo Paaji 2", "Public Sans", system-ui, sans-serif',
    canvasFontName: 'Noto Sans Gurmukhi',
    previewSample: 'ਮਿਆਰੀ ਪੰਜਾਬੀ ਗੁਰਮੁਖੀ ਫ਼ੋਂਟ',
    scriptCoverage: 'Gurmukhi (Punjabi) + Latin',
    fallbackNote: 'Native Gurmukhi in browser; PDF export embeds Baloo Paaji 2 Gurmukhi (full subsetting reliability).',
    ascentRatio: 0.896,
    descentRatio: 0.408,
    recommendedSizeRatio: 0.6,
    packageName: '@fontsource/noto-sans-gurmukhi',
    version: '5.3.1',
    license: 'OFL-1.1',
    attribution: 'Google Noto Fonts (SIL Open Font License 1.1)',
    supportsRealBold: true,
    supportsDevanagari: false,
    supportsGurmukhi: true,
    latinWoff2: 'public-sans-latin-400-normal.woff2',
    latinBoldWoff2: 'public-sans-latin-700-normal.woff2',
    gurmukhiWoff2: 'baloo-paaji-2-gurmukhi-400-normal.woff2',
    gurmukhiBoldWoff2: 'baloo-paaji-2-gurmukhi-700-normal.woff2',
  },
];

export const CUSTOM_FONTS_CHANGED_EVENT = 'ff-custom-fonts-changed';
export const SYSTEM_FONTS_PREFIX = 'sys:';

const CUSTOM_FONT_ID_RE = /^custom:[a-z0-9_-]{3,80}$/i;
const SYSTEM_FONT_ID_RE = /^sys:[a-z0-9_-]{1,100}$/i;

export function isCustomFontId(val: unknown): val is CustomFontFamilyId {
  return typeof val === 'string' && CUSTOM_FONT_ID_RE.test(val.trim());
}

export function isSystemFontId(val: unknown): val is SystemFontFamilyId {
  return typeof val === 'string' && SYSTEM_FONT_ID_RE.test(val.trim());
}

const FONT_CATALOG_MAP = new Map<string, BundledFontCatalogEntry>(
  FONT_CATALOG.map((entry) => [entry.id, entry])
);

let customFontEntries: BundledFontCatalogEntry[] = [];
const CUSTOM_FONT_CATALOG_MAP = new Map<string, BundledFontCatalogEntry>();
let systemFontEntries: BundledFontCatalogEntry[] = [];
const SYSTEM_FONT_CATALOG_MAP = new Map<string, BundledFontCatalogEntry>();
let customFontBytesLoader:
  | ((customFontId: string) => Promise<Uint8Array | null>)
  | null = null;

export function setCustomFontCatalogEntries(
  entries: BundledFontCatalogEntry[]
): void {
  customFontEntries = [...entries];
  CUSTOM_FONT_CATALOG_MAP.clear();
  for (const entry of customFontEntries) {
    CUSTOM_FONT_CATALOG_MAP.set(entry.id.toLowerCase(), entry);
  }
}

export function getCustomFontCatalogEntries(): BundledFontCatalogEntry[] {
  return customFontEntries;
}

export function setSystemFontCatalogEntries(
  entries: BundledFontCatalogEntry[]
): void {
  systemFontEntries = [...entries];
  SYSTEM_FONT_CATALOG_MAP.clear();
  for (const entry of systemFontEntries) {
    SYSTEM_FONT_CATALOG_MAP.set(entry.id.toLowerCase(), entry);
  }
}

export function getSystemFontCatalogEntries(): BundledFontCatalogEntry[] {
  return systemFontEntries;
}

export function getAllAvailableFonts(): BundledFontCatalogEntry[] {
  if (customFontEntries.length === 0 && systemFontEntries.length === 0) {
    return FONT_CATALOG;
  }
  return [...customFontEntries, ...FONT_CATALOG, ...systemFontEntries];
}

export function setCustomFontBytesLoader(
  loader: ((customFontId: string) => Promise<Uint8Array | null>) | null
): void {
  customFontBytesLoader = loader;
}

export function buildCustomFontCssFamily(cssFamilyName: string): string {
  const safe = sanitizeCssFontName(cssFamilyName) || 'sans-serif';
  return `"${safe}", ${SCRIPT_FALLBACK_STACK}`;
}

/** Legacy `'handwriting'` id maps cleanly to Kalam */
export function resolveFontSpec(
  fontFamily: string | undefined | null
): BundledFontCatalogEntry {
  const key = (fontFamily ?? 'sans').trim().toLowerCase();
  if (key === 'handwriting') {
    return FONT_CATALOG_MAP.get('kalam')!;
  }
  const customHit = CUSTOM_FONT_CATALOG_MAP.get(key);
  if (customHit) {
    return customHit;
  }
  const systemHit = SYSTEM_FONT_CATALOG_MAP.get(key);
  if (systemHit) {
    return systemHit;
  }
  return FONT_CATALOG_MAP.get(key) ?? FONT_CATALOG_MAP.get('sans')!;
}

export function isHandwritingFont(fontFamily: string | undefined | null): boolean {
  if (!fontFamily) return false;
  if (fontFamily === 'handwriting') return true;
  const spec = FONT_CATALOG_MAP.get(fontFamily);
  return spec?.category === 'handwriting';
}

export function getBundledFontCss(fontFamily: string | undefined | null): string {
  return resolveFontSpec(fontFamily).cssFamily;
}

const STUDY_DROPIN_FAMILY_MAP: Record<string, string> = {
  'kathen': 'Kathen',
  'mithiara': 'Mithiara',
  'made-gentle': 'made gentle',
  'happydownloads-handwritten': 'HappyDownloads Handwritten',
  'happydownloads-neat': 'HappyDownloads Neat',
  'chicken-pie': 'Chicken Pie',
  'sunflower': 'Sunflower',
  'farmhouse': 'FARMHOUSE',
};

let studyDropInLoaded = false;

/**
 * Checks the local static manifest (/fonts/study/manifest.json) and registers
 * any user-dropped licensed .woff2/.ttf/.otf study fonts via the FontFace API.
 * Produces zero 404s when no drop-in files are present.
 */
export async function loadStudyPresetDropInFonts(): Promise<string[]> {
  if (studyDropInLoaded || typeof window === 'undefined' || typeof FontFace === 'undefined') {
    return [];
  }
  studyDropInLoaded = true;
  const loaded: string[] = [];
  try {
    const manifestUrl = resolveAppAssetUrl('fonts/study/manifest.json');
    const res = await fetch(manifestUrl, {cache: 'no-cache'});
    if (!res.ok) return [];
    const data = (await res.json()) as {available?: unknown};
    const files = Array.isArray(data.available)
      ? data.available.filter((f): f is string => typeof f === 'string' && /^[a-z0-9._-]+\.(woff2|woff|ttf|otf)$/i.test(f))
      : [];
    for (const fileName of files) {
      const slug = fileName.replace(/\.(woff2|woff|ttf|otf)$/i, '').toLowerCase();
      const familyName = STUDY_DROPIN_FAMILY_MAP[slug];
      if (!familyName) continue;
      try {
        const fontUrl = resolveAppAssetUrl(`fonts/study/${fileName}`);
        const face = new FontFace(familyName, `url("${fontUrl}")`, {
          weight: '100 900',
          style: 'normal',
          display: 'swap',
        });
        await face.load();
        document.fonts.add(face);
        loaded.push(familyName);
      } catch {
        // Gracefully keep bundled fallback if a dropped file is invalid
      }
    }
    if (loaded.length > 0) {
      window.dispatchEvent(new CustomEvent(CUSTOM_FONTS_CHANGED_EVENT));
    }
  } catch {
    // Offline/missing manifest — silently keep bundled fallbacks
  }
  return loaded;
}

export function isValidNotebookFontFamily(val: unknown): val is NotebookFontFamily {
  if (typeof val !== 'string') return false;
  if (val === 'handwriting') return true;
  if (isCustomFontId(val)) return true;
  if (isSystemFontId(val)) return true;
  return (
    val === 'sans' ||
    val === 'display' ||
    val === 'serif' ||
    val === 'mono' ||
    val === 'devanagari' ||
    val === 'gurmukhi' ||
    (HANDWRITING_FONT_IDS as readonly string[]).includes(val)
  );
}

export function isValidTextEditFontFamily(val: unknown): val is TextEditFontFamily {
  if (typeof val !== 'string') return false;
  return (
    val === 'devanagari' ||
    val === 'gurmukhi' ||
    isValidNotebookFontFamily(val)
  );
}

export interface InkStylePreset {
  id: Exclude<InkStyleId, 'custom'>;
  label: string;
  shortLabel: string;
  inkColor: string;
  darkPaperInkColor: string;
  defaultInkTexture: boolean;
  defaultPencilGrain: boolean;
  baseOpacity: number;
}

export const INK_STYLE_PRESETS: InkStylePreset[] = [
  {
    id: 'blue-ballpoint',
    label: 'Blue ballpoint',
    shortLabel: 'Blue pen',
    inkColor: '#1d4ed8',
    darkPaperInkColor: '#93c5fd',
    defaultInkTexture: true,
    defaultPencilGrain: false,
    baseOpacity: 0.96,
  },
  {
    id: 'black-gel',
    label: 'Black gel',
    shortLabel: 'Black gel',
    inkColor: '#111827',
    darkPaperInkColor: '#f1f5f9',
    defaultInkTexture: false,
    defaultPencilGrain: false,
    baseOpacity: 0.99,
  },
  {
    id: 'fountain-blue-black',
    label: 'Blue-black fountain pen',
    shortLabel: 'Blue-black',
    inkColor: '#172554',
    darkPaperInkColor: '#bfdbfe',
    defaultInkTexture: true,
    defaultPencilGrain: false,
    baseOpacity: 0.94,
  },
  {
    id: 'pencil-grey',
    label: 'Pencil grey',
    shortLabel: 'Pencil',
    inkColor: '#4b5563',
    darkPaperInkColor: '#cbd5e1',
    defaultInkTexture: true,
    defaultPencilGrain: true,
    baseOpacity: 0.86,
  },
  {
    id: 'correction-red',
    label: 'Red for corrections',
    shortLabel: 'Red pen',
    inkColor: '#dc2626',
    darkPaperInkColor: '#fca5a5',
    defaultInkTexture: true,
    defaultPencilGrain: false,
    baseOpacity: 0.96,
  },
];

export function getInkStylePreset(
  id: InkStyleId | string | undefined | null
): InkStylePreset | null {
  return INK_STYLE_PRESETS.find((p) => p.id === id) ?? null;
}

export function isHexPaperDark(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
      : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return false;
  const n = parseInt(full, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum < 0.22;
}

export function resolveEffectiveInkColor(
  theme: Pick<NotebookCustomTheme, 'inkColor' | 'inkStyleId' | 'paperColor'>
): string {
  const preset = getInkStylePreset(theme.inkStyleId);
  const darkPaper = isHexPaperDark(theme.paperColor || '#fcf6e6');
  if (preset) {
    return darkPaper ? preset.darkPaperInkColor : preset.inkColor;
  }
  return theme.inkColor || (darkPaper ? '#f1ece0' : '#1b2230');
}

export function getDefaultTemplateWritingStyle(
  theme: NotebookCustomTheme,
  fallbackFont?: NotebookFontFamily
): TemplateWritingStyle {
  const fontFamily = theme.fontFamily || fallbackFont || 'kalam';
  const preset = getInkStylePreset(theme.inkStyleId);
  const inkColor = resolveEffectiveInkColor(theme);
  return {
    fontFamily,
    fontSizeRatio: theme.fontSizeRatio ?? 0.62,
    inkStyleId: preset ? preset.id : theme.inkStyleId ?? 'custom',
    inkColor,
    inkTexture:
      typeof theme.inkTexture === 'boolean'
        ? theme.inkTexture
        : preset?.defaultInkTexture ?? false,
    pencilGrain:
      typeof theme.pencilGrain === 'boolean'
        ? theme.pencilGrain
        : preset?.defaultPencilGrain ?? false,
    baselineWobble: Boolean(theme.baselineWobble),
  };
}

/** Deterministic FNV-1a 32-bit hash for stable per-word paper-feel variations across reloads */
export function hashSeed32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export interface DeterministicWordJitter {
  /** Vertical baseline offset clamped strictly to [-0.95, 0.95] px (max +-1 px) */
  dyPx: number;
  /** Slight rotation clamped strictly to [-0.95, 0.95] deg (max +-1 deg) */
  rotateDeg: number;
  /** Subtle ink density opacity factor */
  opacityFactor: number;
}

export function getDeterministicWordJitter(
  seedKey: string,
  wordIdx: number,
  opts?: {
    baselineWobble?: boolean;
    inkTexture?: boolean;
    pencilGrain?: boolean;
    scale?: number;
  }
): DeterministicWordJitter {
  const h1 = hashSeed32(`${seedKey}::w::${wordIdx}`);
  const h2 = hashSeed32(`${seedKey}::r::${wordIdx}`);
  const h3 = hashSeed32(`${seedKey}::o::${wordIdx}`);
  const u1 = ((h1 % 2001) / 1000) - 1; // -1.0 .. +1.0
  const u2 = ((h2 % 2001) / 1000) - 1; // -1.0 .. +1.0
  const u3 = (h3 % 1000) / 999; // 0 .. 1
  const scale = Math.max(0.5, Math.min(2.5, opts?.scale ?? 1));
  const dyPx = opts?.baselineWobble
    ? Math.max(-1, Math.min(1, Number((u1 * 0.85 * Math.min(1.15, scale)).toFixed(2))))
    : 0;
  const rotateDeg = opts?.baselineWobble
    ? Math.max(-1, Math.min(1, Number((u2 * 0.9).toFixed(2))))
    : 0;
  let opacityFactor = 1;
  if (opts?.pencilGrain) {
    opacityFactor = Number((0.78 + u3 * 0.16).toFixed(3));
  } else if (opts?.inkTexture) {
    opacityFactor = Number((0.88 + u3 * 0.12).toFixed(3));
  }
  return {dyPx, rotateDeg, opacityFactor};
}

/** Splits text into literal whitespace tokens and non-whitespace word tokens (preserving spaces for justify) */
export function splitWordsPreservingWhitespace(
  text: string
): Array<{value: string; isWhitespace: boolean}> {
  if (!text) return [];
  const parts = text.split(/(\s+)/);
  const out: Array<{value: string; isWhitespace: boolean}> = [];
  for (const part of parts) {
    if (!part) continue;
    out.push({value: part, isWhitespace: /^\s+$/.test(part)});
  }
  return out;
}

export function hasDevanagariChars(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function hasGurmukhiChars(text: string): boolean {
  return /[\u0A00-\u0A7F]/.test(text);
}

export function splitMixedScriptRuns(
  text: string
): Array<{text: string; script: FontScriptKind}> {
  if (!text) return [];
  const runs: Array<{text: string; script: FontScriptKind}> = [];
  let curText = '';
  let curScript: FontScriptKind = 'latin';

  const detectCharScript = (code: number, fallback: FontScriptKind): FontScriptKind => {
    if (code >= 0x0900 && code <= 0x097f) return 'devanagari';
    if (code >= 0x0a00 && code <= 0x0a7f) return 'gurmukhi';
    if (code === 0x200c || code === 0x200d) return fallback;
    return 'latin';
  };

  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 32;
    const sc = detectCharScript(code, curScript);
    if (!curText) {
      curScript = sc;
      curText = ch;
    } else if (sc === curScript) {
      curText += ch;
    } else {
      runs.push({text: curText, script: curScript});
      curScript = sc;
      curText = ch;
    }
  }
  if (curText) runs.push({text: curText, script: curScript});
  return runs;
}

// ============================================================================
// Offline Bundled Font Loader & PDF-lib / fontkit Embedder
// ============================================================================

const fontByteCache = new Map<string, Promise<Uint8Array>>();

export function loadBundledFontBytes(fileName: string): Promise<Uint8Array> {
  const cached = fontByteCache.get(fileName);
  if (cached) return cached;

  const promise = (async (): Promise<Uint8Array> => {
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const url = resolveAppAssetUrl(`fonts/bundled/${fileName}`);
        const resp = await fetch(url);
        if (resp.ok) {
          return new Uint8Array(await resp.arrayBuffer());
        }
      } catch {
        // fallback below for Node / SSR environments
      }
    }

    // Node / test runner fallback reading directly from local public/fonts/bundled/
    const fsSpec = 'node:fs/promises';
    const pathSpec = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsSpec)) as typeof import('node:fs/promises');
    const path = (await import(/* @vite-ignore */ pathSpec)) as typeof import('node:path');
    const filePath = path.join(process.cwd(), 'public', 'fonts', 'bundled', fileName);
    const buf = await fs.readFile(filePath);
    return new Uint8Array(buf);
  })();

  fontByteCache.set(fileName, promise);
  return promise;
}

export interface EmbeddedPdfFontSet {
  latin: PDFFont;
  devanagari: PDFFont;
  gurmukhi: PDFFont;
  spec: BundledFontCatalogEntry;
}

const pdfDocFontCache = new WeakMap<PDFDocument, Map<string, PDFFont>>();
const registeredFontkitDocs = new WeakSet<PDFDocument>();

function ensureFontkitRegistered(pdfDoc: PDFDocument): void {
  if (!registeredFontkitDocs.has(pdfDoc)) {
    pdfDoc.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
    registeredFontkitDocs.add(pdfDoc);
  }
}

async function embedSingleBundledWoff2(
  pdfDoc: PDFDocument,
  fileName: string
): Promise<PDFFont> {
  let cache = pdfDocFontCache.get(pdfDoc);
  if (!cache) {
    cache = new Map();
    pdfDocFontCache.set(pdfDoc, cache);
  }
  const existing = cache.get(fileName);
  if (existing) return existing;

  ensureFontkitRegistered(pdfDoc);
  const bytes = await loadBundledFontBytes(fileName);
  const embedded = await pdfDoc.embedFont(bytes, {subset: true});
  cache.set(fileName, embedded);
  return embedded;
}

export async function embedPdfFontSet(
  pdfDoc: PDFDocument,
  fontFamily: string | undefined | null,
  opts?: {bold?: boolean; italic?: boolean; sampleText?: string}
): Promise<EmbeddedPdfFontSet> {
  const spec = resolveFontSpec(fontFamily);
  const wantBold = Boolean(opts?.bold);
  const wantItalic = Boolean(opts?.italic);
  const sample = opts?.sampleText ?? '';

  let latin: PDFFont;
  if (spec.isCustom && spec.customFontId && customFontBytesLoader) {
    let cache = pdfDocFontCache.get(pdfDoc);
    if (!cache) {
      cache = new Map();
      pdfDocFontCache.set(pdfDoc, cache);
    }
    const cacheKey = `custom:${spec.customFontId}`;
    const existing = cache.get(cacheKey);
    if (existing) {
      latin = existing;
    } else {
      try {
        const bytes = await customFontBytesLoader(spec.customFontId);
        if (!bytes || bytes.byteLength === 0) {
          throw new Error('Custom font bytes unavailable');
        }
        ensureFontkitRegistered(pdfDoc);
        let embedded: PDFFont;
        try {
          embedded = await pdfDoc.embedFont(bytes, {subset: true});
        } catch {
          embedded = await pdfDoc.embedFont(bytes, {subset: false});
        }
        cache.set(cacheKey, embedded);
        latin = embedded;
      } catch {
        latin = await pdfDoc.embedFont(
          wantBold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica
        );
      }
    }
  } else if (spec.isSystem) {
    const lowerLabel = spec.label.toLowerCase();
    const isSerifLike =
      /serif|times|georgia|cambria|garamond|palatino|book|constantia|baskerville/.test(
        lowerLabel
      );
    const isMonoLike = /mono|consolas|courier|menlo|fira code|cascadia/.test(
      lowerLabel
    );
    if (isMonoLike) {
      latin = await pdfDoc.embedFont(
        wantBold && wantItalic
          ? StandardFonts.CourierBoldOblique
          : wantBold
            ? StandardFonts.CourierBold
            : wantItalic
              ? StandardFonts.CourierOblique
              : StandardFonts.Courier
      );
    } else if (isSerifLike) {
      latin = await pdfDoc.embedFont(
        wantBold && wantItalic
          ? StandardFonts.TimesRomanBoldItalic
          : wantBold
            ? StandardFonts.TimesRomanBold
            : wantItalic
              ? StandardFonts.TimesRomanItalic
              : StandardFonts.TimesRoman
      );
    } else {
      latin = await pdfDoc.embedFont(
        wantBold && wantItalic
          ? StandardFonts.HelveticaBoldOblique
          : wantBold
            ? StandardFonts.HelveticaBold
            : wantItalic
              ? StandardFonts.HelveticaOblique
              : StandardFonts.Helvetica
      );
    }
  } else if (spec.id === 'serif') {
    if (wantBold && wantItalic) {
      latin = await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic);
    } else if (wantBold) {
      latin = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    } else if (wantItalic) {
      latin = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
    } else {
      latin = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    }
  } else {
    const latinFile =
      wantBold && spec.latinBoldWoff2 ? spec.latinBoldWoff2 : spec.latinWoff2;
    try {
      latin = await embedSingleBundledWoff2(pdfDoc, latinFile);
    } catch {
      latin = await pdfDoc.embedFont(
        wantBold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica
      );
    }
  }

  let devanagari: PDFFont = latin;
  if (!sample || hasDevanagariChars(sample) || spec.supportsDevanagari) {
    const devFile = spec.supportsDevanagari
      ? wantBold && spec.devanagariBoldWoff2
        ? spec.devanagariBoldWoff2
        : spec.devanagariWoff2 ?? 'kalam-devanagari-400-normal.woff2'
      : isHandwritingFont(spec.id)
        ? wantBold
          ? 'kalam-devanagari-700-normal.woff2'
          : 'kalam-devanagari-400-normal.woff2'
        : wantBold
          ? 'noto-sans-devanagari-devanagari-700-normal.woff2'
          : 'noto-sans-devanagari-devanagari-400-normal.woff2';
    try {
      devanagari = await embedSingleBundledWoff2(pdfDoc, devFile);
    } catch {
      devanagari = latin;
    }
  }

  let gurmukhi: PDFFont = latin;
  if (!sample || hasGurmukhiChars(sample) || spec.supportsGurmukhi) {
    // Embed Baloo Paaji 2 Gurmukhi (subsets cleanly in fontkit; Noto Sans Gurmukhi has a fontkit xCoordinate bug)
    const gurFile = wantBold
      ? 'baloo-paaji-2-gurmukhi-700-normal.woff2'
      : 'baloo-paaji-2-gurmukhi-400-normal.woff2';
    try {
      gurmukhi = await embedSingleBundledWoff2(pdfDoc, gurFile);
    } catch {
      gurmukhi = latin;
    }
  }

  return {latin, devanagari, gurmukhi, spec};
}

function getFontForScript(fontSet: EmbeddedPdfFontSet, script: FontScriptKind): PDFFont {
  if (script === 'devanagari') return fontSet.devanagari;
  if (script === 'gurmukhi') return fontSet.gurmukhi;
  return fontSet.latin;
}

export function measureMixedScriptWidth(
  fontSet: EmbeddedPdfFontSet,
  text: string,
  fontSizePt: number
): number {
  if (!text) return 0;
  let total = 0;
  for (const run of splitMixedScriptRuns(text)) {
    const f = getFontForScript(fontSet, run.script);
    try {
      total += f.widthOfTextAtSize(run.text, fontSizePt);
    } catch {
      total += fontSizePt * 0.52 * run.text.length;
    }
  }
  return total;
}

export function drawMixedScriptTextLine(
  page: PDFPage,
  fontSet: EmbeddedPdfFontSet,
  text: string,
  opts: {
    x: number;
    y: number;
    size: number;
    colorRgb: [number, number, number];
    opacity?: number;
    seedKey?: string;
    lineIndex?: number;
    baselineWobble?: boolean;
    inkTexture?: boolean;
    pencilGrain?: boolean;
  }
): void {
  if (!text) return;
  const baseOpacity = opts.opacity ?? 1;
  const useWordEffects = Boolean(
    opts.baselineWobble || opts.inkTexture || opts.pencilGrain
  );

  if (!useWordEffects) {
    let cursorX = opts.x;
    for (const run of splitMixedScriptRuns(text)) {
      const f = getFontForScript(fontSet, run.script);
      page.drawText(run.text, {
        x: cursorX,
        y: opts.y,
        size: opts.size,
        font: f,
        color: rgb(opts.colorRgb[0], opts.colorRgb[1], opts.colorRgb[2]),
        opacity: baseOpacity,
      });
      try {
        cursorX += f.widthOfTextAtSize(run.text, opts.size);
      } catch {
        cursorX += opts.size * 0.52 * run.text.length;
      }
    }
    return;
  }

  let cursorX = opts.x;
  let wordIdx = 0;
  const seedBase = `${opts.seedKey ?? 'page'}::L${opts.lineIndex ?? 0}`;
  const tokens = splitWordsPreservingWhitespace(text);

  for (const tok of tokens) {
    if (tok.isWhitespace) {
      cursorX += measureMixedScriptWidth(fontSet, tok.value, opts.size);
      continue;
    }
    const jitter = getDeterministicWordJitter(seedBase, wordIdx, {
      baselineWobble: opts.baselineWobble,
      inkTexture: opts.inkTexture,
      pencilGrain: opts.pencilGrain,
      scale: 0.75,
    });
    wordIdx += 1;

    const wordOpacity = Math.max(0.4, Math.min(1, baseOpacity * jitter.opacityFactor));
    // Invert CSS Y direction for PDF Y-up coordinate space so wobble stays <= +-1pt
    const dyPt = -jitter.dyPx * 0.75;
    const rotDeg = -jitter.rotateDeg;

    for (const run of splitMixedScriptRuns(tok.value)) {
      const f = getFontForScript(fontSet, run.script);
      page.drawText(run.text, {
        x: cursorX,
        y: opts.y + dyPt,
        size: opts.size,
        font: f,
        color: rgb(opts.colorRgb[0], opts.colorRgb[1], opts.colorRgb[2]),
        opacity: wordOpacity,
        rotate: rotDeg !== 0 ? degrees(rotDeg) : undefined,
      });
      try {
        cursorX += f.widthOfTextAtSize(run.text, opts.size);
      } catch {
        cursorX += opts.size * 0.52 * run.text.length;
      }
    }
  }
}

export interface FontLicenceReportEntry {
  id: string;
  label: string;
  packageName: string;
  version: string;
  license: string;
  attribution: string;
  scriptCoverage: string;
  fallbackNote: string;
  category: 'handwriting' | 'core' | 'custom' | 'system';
}

export function getBundledFontLicencesReport(): FontLicenceReportEntry[] {
  return FONT_CATALOG.map((f) => ({
    id: f.id,
    label: f.label,
    packageName: f.packageName,
    version: f.version,
    license: f.license,
    attribution: f.attribution,
    scriptCoverage: f.scriptCoverage,
    fallbackNote: f.fallbackNote,
    category: f.category,
  }));
}
