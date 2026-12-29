import type {
  InkStyleId,
  NotebookCustomTheme,
  NotebookDocState,
  NotebookFontFamily,
  NotebookPaperStyle,
  NotebookPreset,
  NotebookSpineStyle,
  TemplateWritingStyle,
} from '../types/document';
import {
  getBundledFontCss,
  getDefaultTemplateWritingStyle,
  getInkStylePreset,
  isValidNotebookFontFamily,
} from '../engines/handwritingFontsEngine';
import {cloneStudioConfig} from '../engines/notebookStudioEngine';

const GLOBAL_THEME_KEY = 'folioforge_nb_theme_global_v1';
const FILE_THEMES_KEY = 'folioforge_nb_theme_files_v1';
const PRESETS_KEY = 'folioforge_nb_presets_v1';
const DOC_STATE_PREFIX = 'folioforge_nb_docstate_v1::';

export interface PaperColorSwatch {
  id: string;
  label: string;
  paperColor: string;
  deskColor: string;
  lineColor: string;
  marginColor: string;
  inkColor: string;
}

export const PAPER_COLOR_SWATCHES: PaperColorSwatch[] = [
  {
    id: 'cream',
    label: 'Cream',
    paperColor: '#fcf6e6',
    deskColor: '#e6dfd0',
    lineColor: '#3b82f6',
    marginColor: '#d93025',
    inkColor: '#1b2230',
  },
  {
    id: 'white',
    label: 'White',
    paperColor: '#ffffff',
    deskColor: '#e9edf3',
    lineColor: '#60a5fa',
    marginColor: '#dc2626',
    inkColor: '#141b29',
  },
  {
    id: 'mint',
    label: 'Mint',
    paperColor: '#edf7f0',
    deskColor: '#d5e4da',
    lineColor: '#10b981',
    marginColor: '#0f766e',
    inkColor: '#132a21',
  },
  {
    id: 'sky',
    label: 'Sky',
    paperColor: '#edf4fc',
    deskColor: '#d5e2f0',
    lineColor: '#3b82f6',
    marginColor: '#1d4ed8',
    inkColor: '#132238',
  },
  {
    id: 'pink',
    label: 'Pink',
    paperColor: '#fdf1f4',
    deskColor: '#ebd7dd',
    lineColor: '#ec4899',
    marginColor: '#be185d',
    inkColor: '#301622',
  },
  {
    id: 'kraft',
    label: 'Kraft',
    paperColor: '#e8d7bc',
    deskColor: '#cbb694',
    lineColor: '#8c6239',
    marginColor: '#9a3412',
    inkColor: '#2a1d11',
  },
  {
    id: 'black',
    label: 'Dark Black',
    paperColor: '#121317',
    deskColor: '#07080a',
    lineColor: '#475569',
    marginColor: '#f87171',
    inkColor: '#f8fafc',
  },
  {
    id: 'charcoal',
    label: 'Charcoal',
    paperColor: '#1e2128',
    deskColor: '#111318',
    lineColor: '#64748b',
    marginColor: '#fb7185',
    inkColor: '#f1f5f9',
  },
  {
    id: 'dark-sage',
    label: 'Dark Sage',
    paperColor: '#182420',
    deskColor: '#0e1613',
    lineColor: '#34d399',
    marginColor: '#6ee7b7',
    inkColor: '#ecfdf5',
  },
  {
    id: 'off-white',
    label: 'Soft White',
    paperColor: '#f8f7f3',
    deskColor: '#e5e3dc',
    lineColor: '#94a3b8',
    marginColor: '#e11d48',
    inkColor: '#1e293b',
  },
  {
    id: 'neutral',
    label: 'Warm Grey',
    paperColor: '#edece8',
    deskColor: '#d9d7d1',
    lineColor: '#94a3b8',
    marginColor: '#d97706',
    inkColor: '#1f2937',
  },
];

export const STICKY_NOTE_COLORS = [
  {id: 'butter', label: 'Yellow', bg: '#fef08a', border: '#eab308', text: '#422006'},
  {id: 'mint', label: 'Mint', bg: '#bbf7d0', border: '#22c55e', text: '#052e16'},
  {id: 'blush', label: 'Pink', bg: '#fbcfe8', border: '#ec4899', text: '#500724'},
  {id: 'sky', label: 'Sky', bg: '#bae6fd', border: '#0ea5e9', text: '#082f49'},
] as const;

export const DEFAULT_NOTEBOOK_THEME: NotebookCustomTheme = {
  paperStyle: 'ruled',
  paperColor: '#fcf6e6',
  deskColor: '#e6dfd0',
  lineColor: '#3b82f6',
  marginColor: '#d93025',
  inkColor: '#1b2230',
  lineHeight: 24,
  fontFamily: 'sans',
  fontSizeRatio: 0.62,
  pageWidth: 820,
  sideMarginUnits: 1.5,
  textAlign: 'justify',
  showMarginLine: true,
  marginLineUnits: 2.2,
  spineStyle: 'stitched',
};

export const EMPTY_NOTEBOOK_DOC_STATE: NotebookDocState = {
  marginNotes: {},
  stickyNotes: [],
  inkStrokes: [],
  collapsedHeadings: [],
  imageLayouts: {},
  cornellCues: {},
  cornellSummaries: {},
  showHiddenChrome: false,
};

const VALID_PAPER_STYLES: NotebookPaperStyle[] = [
  'ruled',
  'grid',
  'dotted',
  'plain',
  'cornell',
  'twocolumn',
];
const VALID_INK_STYLES: InkStyleId[] = [
  'custom',
  'blue-ballpoint',
  'black-gel',
  'fountain-blue-black',
  'pencil-grey',
  'correction-red',
];
const VALID_SPINES: NotebookSpineStyle[] = ['stitched', 'spiral', 'none'];

export function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, a, b, c] = trimmed.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i)!;
    return `#${a}${a}${b}${b}${c}${c}`.toLowerCase();
  }
  return fallback;
}

function sanitizeTemplateWritingStyle(
  raw: Partial<TemplateWritingStyle> | null | undefined,
  fallbackTheme: Pick<NotebookCustomTheme, 'fontFamily' | 'fontSizeRatio' | 'inkColor' | 'inkStyleId'>
): TemplateWritingStyle {
  const src = raw ?? {};
  const inkStyleId: InkStyleId = VALID_INK_STYLES.includes(src.inkStyleId as InkStyleId)
    ? (src.inkStyleId as InkStyleId)
    : fallbackTheme.inkStyleId ?? 'custom';
  const preset = getInkStylePreset(inkStyleId);
  return {
    fontFamily: isValidNotebookFontFamily(src.fontFamily)
      ? src.fontFamily
      : fallbackTheme.fontFamily,
    fontSizeRatio:
      typeof src.fontSizeRatio === 'number' && Number.isFinite(src.fontSizeRatio)
        ? Number(Math.max(0.5, Math.min(0.78, src.fontSizeRatio)).toFixed(2))
        : fallbackTheme.fontSizeRatio,
    inkStyleId,
    inkColor: sanitizeHexColor(
      src.inkColor,
      preset?.inkColor ?? fallbackTheme.inkColor
    ),
    inkTexture:
      typeof src.inkTexture === 'boolean'
        ? src.inkTexture
        : preset?.defaultInkTexture ?? false,
    pencilGrain:
      typeof src.pencilGrain === 'boolean'
        ? src.pencilGrain
        : preset?.defaultPencilGrain ?? false,
    baselineWobble: Boolean(src.baselineWobble),
  };
}

export function sanitizeNotebookTheme(
  raw: Partial<NotebookCustomTheme> | null | undefined
): NotebookCustomTheme {
  const src = raw ?? {};
  const fontFamily = isValidNotebookFontFamily(src.fontFamily)
    ? src.fontFamily
    : DEFAULT_NOTEBOOK_THEME.fontFamily;
  const fontSizeRatio =
    typeof src.fontSizeRatio === 'number' && Number.isFinite(src.fontSizeRatio)
      ? Number(Math.max(0.5, Math.min(0.78, src.fontSizeRatio)).toFixed(2))
      : DEFAULT_NOTEBOOK_THEME.fontSizeRatio;
  const inkColor = sanitizeHexColor(src.inkColor, DEFAULT_NOTEBOOK_THEME.inkColor);
  const inkStyleId: InkStyleId | undefined = VALID_INK_STYLES.includes(
    src.inkStyleId as InkStyleId
  )
    ? (src.inkStyleId as InkStyleId)
    : undefined;

  let cleanWritingStylesByTemplate: Record<string, TemplateWritingStyle> | undefined;
  if (src.writingStylesByTemplate && typeof src.writingStylesByTemplate === 'object') {
    const entries = Object.entries(src.writingStylesByTemplate)
      .filter(([k, v]) => typeof k === 'string' && k.trim().length > 0 && k.length <= 64 && v && typeof v === 'object')
      .slice(0, 60)
      .map(([k, v]) => [
        k.trim().toLowerCase(),
        sanitizeTemplateWritingStyle(v, {fontFamily, fontSizeRatio, inkColor, inkStyleId}),
      ]);
    if (entries.length > 0) {
      cleanWritingStylesByTemplate = Object.fromEntries(entries);
    }
  }

  return {
    paperStyle: VALID_PAPER_STYLES.includes(src.paperStyle as NotebookPaperStyle)
      ? (src.paperStyle as NotebookPaperStyle)
      : DEFAULT_NOTEBOOK_THEME.paperStyle,
    paperColor: sanitizeHexColor(src.paperColor, DEFAULT_NOTEBOOK_THEME.paperColor),
    deskColor: sanitizeHexColor(src.deskColor, DEFAULT_NOTEBOOK_THEME.deskColor),
    lineColor: sanitizeHexColor(src.lineColor, DEFAULT_NOTEBOOK_THEME.lineColor),
    marginColor: sanitizeHexColor(src.marginColor, DEFAULT_NOTEBOOK_THEME.marginColor),
    inkColor,
    lineHeight:
      typeof src.lineHeight === 'number' && Number.isFinite(src.lineHeight)
        ? Math.max(20, Math.min(32, Math.round(src.lineHeight)))
        : DEFAULT_NOTEBOOK_THEME.lineHeight,
    fontFamily,
    fontSizeRatio,
    pageWidth:
      typeof src.pageWidth === 'number' && Number.isFinite(src.pageWidth)
        ? Math.max(600, Math.min(1100, Math.round(src.pageWidth)))
        : DEFAULT_NOTEBOOK_THEME.pageWidth,
    sideMarginUnits:
      typeof src.sideMarginUnits === 'number' && Number.isFinite(src.sideMarginUnits)
        ? Number(Math.max(0.8, Math.min(3.5, src.sideMarginUnits)).toFixed(2))
        : DEFAULT_NOTEBOOK_THEME.sideMarginUnits,
    textAlign: src.textAlign === 'left' ? 'left' : 'justify',
    showMarginLine:
      typeof src.showMarginLine === 'boolean'
        ? src.showMarginLine
        : DEFAULT_NOTEBOOK_THEME.showMarginLine,
    marginLineUnits:
      typeof src.marginLineUnits === 'number' && Number.isFinite(src.marginLineUnits)
        ? Number(Math.max(1.2, Math.min(5.0, src.marginLineUnits)).toFixed(2))
        : DEFAULT_NOTEBOOK_THEME.marginLineUnits,
    spineStyle: VALID_SPINES.includes(src.spineStyle as NotebookSpineStyle)
      ? (src.spineStyle as NotebookSpineStyle)
      : DEFAULT_NOTEBOOK_THEME.spineStyle,
    ...(inkStyleId ? {inkStyleId} : {}),
    ...(typeof src.inkTexture === 'boolean' ? {inkTexture: src.inkTexture} : {}),
    ...(typeof src.pencilGrain === 'boolean' ? {pencilGrain: src.pencilGrain} : {}),
    ...(typeof src.baselineWobble === 'boolean'
      ? {baselineWobble: src.baselineWobble}
      : {}),
    ...(cleanWritingStylesByTemplate
      ? {writingStylesByTemplate: cleanWritingStylesByTemplate}
      : {}),
    ...(typeof src.lineSpacingMm === 'number' && Number.isFinite(src.lineSpacingMm)
      ? {
          lineSpacingMm: Number(
            Math.max(6, Math.min(12, src.lineSpacingMm)).toFixed(1)
          ),
        }
      : {}),
    ...(typeof src.indianDoubleMargin === 'boolean'
      ? {indianDoubleMargin: src.indianDoubleMargin}
      : {}),
    ...(typeof src.autoHeaderFooter === 'boolean'
      ? {autoHeaderFooter: src.autoHeaderFooter}
      : {}),
    ...(typeof src.headerTemplate === 'string' && src.headerTemplate.trim()
      ? {headerTemplate: src.headerTemplate.trim().slice(0, 120)}
      : {}),
    ...(typeof src.footerTemplate === 'string' && src.footerTemplate.trim()
      ? {footerTemplate: src.footerTemplate.trim().slice(0, 120)}
      : {}),
    ...(typeof src.hidePageHeader === 'boolean'
      ? {hidePageHeader: src.hidePageHeader}
      : {}),
    ...(src.lineAlignmentOffsets && typeof src.lineAlignmentOffsets === 'object'
      ? {
          lineAlignmentOffsets: Object.fromEntries(
            Object.entries(src.lineAlignmentOffsets)
              .filter(
                ([k, v]) =>
                  typeof k === 'string' &&
                  k.length > 0 &&
                  k.length <= 80 &&
                  typeof v === 'number' &&
                  Number.isFinite(v)
              )
              .slice(0, 120)
              .map(([k, v]) => [k, Number(Math.max(-10, Math.min(10, v)).toFixed(1))])
          ),
        }
      : {}),
    ...(src.bindingStyle ? {bindingStyle: src.bindingStyle} : {}),
    ...(typeof src.paperGrain === 'boolean' ? {paperGrain: src.paperGrain} : {}),
    ...(typeof src.paperGrainOpacity === 'number' && Number.isFinite(src.paperGrainOpacity)
      ? {paperGrainOpacity: Math.max(0, Math.min(0.6, src.paperGrainOpacity))}
      : {}),
    ...(typeof src.inkBlendMode === 'boolean' ? {inkBlendMode: src.inkBlendMode} : {}),
    ...(typeof src.highlighterColor === 'string' && src.highlighterColor.trim()
      ? {highlighterColor: sanitizeHexColor(src.highlighterColor, '#fef08a')}
      : {}),
    ...(src.studio && typeof src.studio === 'object'
      ? {studio: cloneStudioConfig(src.studio)}
      : {}),
  };
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const safe = sanitizeHexColor(hex, '#000000');
  const n = parseInt(safe.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

/** WCAG 2.1 relative luminance (0..1) */
export function computeRelativeLuminance(hex: string): number {
  const [r8, g8, b8] = hexToRgbTuple(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}

export function isHexDark(hex: string): boolean {
  return computeRelativeLuminance(hex) < 0.22;
}

/** Exact WCAG 2.1 contrast ratio between two hex colors (1.0 .. 21.0) */
export function computeContrastRatio(hexA: string, hexB: string): number {
  const l1 = computeRelativeLuminance(hexA);
  const l2 = computeRelativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastAssessment {
  ratio: number;
  level: 'ok' | 'low' | 'poor';
  warning?: string;
  suggestedInkHex: string;
}

/**
 * Evaluates text-vs-paper contrast and returns a plain-language warning whenever
 * ink and paper colours are too similar to read comfortably (< 4.5:1 WCAG AA).
 */
export function assessReadabilityContrast(
  inkHex: string,
  paperHex: string
): ContrastAssessment {
  const ratio = computeContrastRatio(inkHex, paperHex);
  const paperIsDark = isHexDark(paperHex);
  const suggestedInkHex = paperIsDark ? '#f1ece0' : '#1b2230';

  if (ratio < 3.0) {
    return {
      ratio,
      level: 'poor',
      warning: `Text and paper colours are too similar (${ratio.toFixed(1)}:1). Reading will be difficult.`,
      suggestedInkHex,
    };
  }
  if (ratio < 4.5) {
    return {
      ratio,
      level: 'low',
      warning: `Low contrast between ink and paper (${ratio.toFixed(1)}:1; 4.5:1 recommended).`,
      suggestedInkHex,
    };
  }
  return {ratio, level: 'ok', suggestedInkHex};
}

export function notebookFontFamilyCss(font: NotebookFontFamily | string): string {
  return getBundledFontCss(font);
}

export function getWritingStyleForTemplate(
  theme: NotebookCustomTheme,
  templateId: string,
  defaultFont?: NotebookFontFamily
): TemplateWritingStyle {
  const key = (templateId || 'notebook').trim().toLowerCase() || 'notebook';
  const saved = theme.writingStylesByTemplate?.[key];
  if (saved) {
    return sanitizeTemplateWritingStyle(saved, theme);
  }
  return getDefaultTemplateWritingStyle(theme, defaultFont);
}

export function withTemplateWritingStyle(
  theme: NotebookCustomTheme,
  templateId: string,
  patch: Partial<TemplateWritingStyle>,
  syncRootFields = true
): NotebookCustomTheme {
  const key = (templateId || 'notebook').trim().toLowerCase() || 'notebook';
  const current = getWritingStyleForTemplate(theme, key);
  const nextStyle = sanitizeTemplateWritingStyle({...current, ...patch}, theme);
  const nextMap = {
    ...(theme.writingStylesByTemplate ?? {}),
    [key]: nextStyle,
  };
  return sanitizeNotebookTheme({
    ...theme,
    writingStylesByTemplate: nextMap,
    ...(syncRootFields
      ? {
          fontFamily: nextStyle.fontFamily,
          fontSizeRatio: nextStyle.fontSizeRatio,
          inkStyleId: nextStyle.inkStyleId,
          inkColor: nextStyle.inkColor,
          inkTexture: nextStyle.inkTexture,
          pencilGrain: nextStyle.pencilGrain,
          baselineWobble: nextStyle.baselineWobble,
        }
      : {}),
  });
}

export function lineAlignmentKey(
  templateId: string,
  fontFamily: NotebookFontFamily
): string {
  const cleanTpl = (templateId || 'notebook').trim().toLowerCase() || 'notebook';
  return `${cleanTpl}::${fontFamily || 'sans'}`;
}

export function getThemeLineAlignment(
  theme: Pick<NotebookCustomTheme, 'fontFamily' | 'lineAlignmentOffsets'>,
  templateId: string,
  fontOverride?: NotebookFontFamily
): number {
  const font = fontOverride ?? theme.fontFamily ?? 'sans';
  const key = lineAlignmentKey(templateId, font);
  const raw = theme.lineAlignmentOffsets?.[key];
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(-10, Math.min(10, Number(raw.toFixed(1))));
  }
  return 0;
}

export function withThemeLineAlignment(
  theme: NotebookCustomTheme,
  templateId: string,
  px: number,
  fontOverride?: NotebookFontFamily
): Record<string, number> {
  const font = fontOverride ?? theme.fontFamily ?? 'sans';
  const key = lineAlignmentKey(templateId, font);
  const next = {...(theme.lineAlignmentOffsets ?? {})};
  const clamped = Math.max(-10, Math.min(10, Number(px.toFixed(1))));
  if (clamped === 0) {
    delete next[key];
  } else {
    next[key] = clamped;
  }
  return next;
}

// ============================================================================
// Offline localStorage Persistence (Global, Per-File, Presets & Note State)
// ============================================================================

export function loadGlobalNotebookTheme(): NotebookCustomTheme {
  try {
    const raw = localStorage.getItem(GLOBAL_THEME_KEY);
    if (!raw) return {...DEFAULT_NOTEBOOK_THEME};
    return sanitizeNotebookTheme(JSON.parse(raw) as Partial<NotebookCustomTheme>);
  } catch {
    return {...DEFAULT_NOTEBOOK_THEME};
  }
}

export function saveGlobalNotebookTheme(theme: NotebookCustomTheme): void {
  try {
    localStorage.setItem(
      GLOBAL_THEME_KEY,
      JSON.stringify(sanitizeNotebookTheme(theme))
    );
  } catch {
    // ignore storage quota
  }
}

export function loadAllFileNotebookThemes(): Record<string, NotebookCustomTheme> {
  try {
    const raw = localStorage.getItem(FILE_THEMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<NotebookCustomTheme>>;
    const clean: Record<string, NotebookCustomTheme> = {};
    for (const [k, v] of Object.entries(parsed)) {
      clean[k] = sanitizeNotebookTheme(v);
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveFileNotebookTheme(
  docKey: string,
  theme: NotebookCustomTheme
): void {
  try {
    const all = loadAllFileNotebookThemes();
    all[docKey] = sanitizeNotebookTheme(theme);
    localStorage.setItem(FILE_THEMES_KEY, JSON.stringify(all));
  } catch {
    // ignore storage quota
  }
}

export function clearFileNotebookTheme(docKey: string): void {
  try {
    const all = loadAllFileNotebookThemes();
    delete all[docKey];
    localStorage.setItem(FILE_THEMES_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}

export function hasFileNotebookThemeOverride(docKey: string): boolean {
  const all = loadAllFileNotebookThemes();
  return Boolean(all[docKey]);
}

export function resolveNotebookThemeForDoc(
  docKey: string | null | undefined,
  globalTheme: NotebookCustomTheme
): NotebookCustomTheme {
  if (!docKey) return globalTheme;
  const all = loadAllFileNotebookThemes();
  return all[docKey] ? all[docKey] : globalTheme;
}

export function loadNotebookPresets(): NotebookPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotebookPreset[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      .map((p) => ({
        id: p.id,
        name: p.name.trim() || 'Untitled preset',
        theme: sanitizeNotebookTheme(p.theme),
        createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
      }));
  } catch {
    return [];
  }
}

export function saveNotebookPreset(
  name: string,
  theme: NotebookCustomTheme
): NotebookPreset[] {
  const cleanName = name.trim().slice(0, 40) || 'My Notebook';
  const existing = loadNotebookPresets();
  const next: NotebookPreset[] = [
    {
      id: `nbp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      theme: sanitizeNotebookTheme(theme),
      createdAt: Date.now(),
    },
    ...existing.filter((p) => p.name.toLowerCase() !== cleanName.toLowerCase()),
  ].slice(0, 24);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteNotebookPreset(id: string): NotebookPreset[] {
  const next = loadNotebookPresets().filter((p) => p.id !== id);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadNotebookDocState(docKey: string): NotebookDocState {
  if (!docKey) return {...EMPTY_NOTEBOOK_DOC_STATE};
  try {
    const raw = localStorage.getItem(`${DOC_STATE_PREFIX}${docKey}`);
    if (!raw) return {...EMPTY_NOTEBOOK_DOC_STATE};
    const parsed = JSON.parse(raw) as Partial<NotebookDocState>;
    return {
      marginNotes:
        parsed.marginNotes && typeof parsed.marginNotes === 'object'
          ? parsed.marginNotes
          : {},
      stickyNotes: Array.isArray(parsed.stickyNotes) ? parsed.stickyNotes : [],
      inkStrokes: Array.isArray(parsed.inkStrokes) ? parsed.inkStrokes : [],
      collapsedHeadings: Array.isArray(parsed.collapsedHeadings)
        ? parsed.collapsedHeadings
        : [],
      imageLayouts:
        parsed.imageLayouts && typeof parsed.imageLayouts === 'object'
          ? parsed.imageLayouts
          : {},
      cornellCues:
        parsed.cornellCues && typeof parsed.cornellCues === 'object'
          ? parsed.cornellCues
          : {},
      cornellSummaries:
        parsed.cornellSummaries && typeof parsed.cornellSummaries === 'object'
          ? parsed.cornellSummaries
          : {},
      showHiddenChrome: Boolean(parsed.showHiddenChrome),
      ...(parsed.notebookTextEdits && typeof parsed.notebookTextEdits === 'object'
        ? {notebookTextEdits: parsed.notebookTextEdits}
        : {}),
      ...(parsed.notebookTables && typeof parsed.notebookTables === 'object'
        ? {notebookTables: parsed.notebookTables}
        : {}),
      ...(parsed.notebookPageTables && typeof parsed.notebookPageTables === 'object'
        ? {notebookPageTables: parsed.notebookPageTables}
        : {}),
      ...(parsed.notebookPageCharts && typeof parsed.notebookPageCharts === 'object'
        ? {notebookPageCharts: parsed.notebookPageCharts}
        : {}),
      ...(parsed.notebookPageImages && typeof parsed.notebookPageImages === 'object'
        ? {notebookPageImages: parsed.notebookPageImages}
        : {}),
      ...(parsed.notebookPageBlocks && typeof parsed.notebookPageBlocks === 'object'
        ? {notebookPageBlocks: parsed.notebookPageBlocks}
        : {}),
      ...(parsed.notebookPageDiagrams && typeof parsed.notebookPageDiagrams === 'object'
        ? {notebookPageDiagrams: parsed.notebookPageDiagrams}
        : {}),
      ...(parsed.notebookTableOverrides && typeof parsed.notebookTableOverrides === 'object'
        ? {notebookTableOverrides: parsed.notebookTableOverrides}
        : {}),
      ...(parsed.notebookRebuiltTableEdits && typeof parsed.notebookRebuiltTableEdits === 'object'
        ? {notebookRebuiltTableEdits: parsed.notebookRebuiltTableEdits}
        : {}),
    };
  } catch {
    return {...EMPTY_NOTEBOOK_DOC_STATE};
  }
}

export function saveNotebookDocState(
  docKey: string,
  state: NotebookDocState
): void {
  if (!docKey) return;
  try {
    localStorage.setItem(`${DOC_STATE_PREFIX}${docKey}`, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}
