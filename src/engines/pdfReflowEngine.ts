import type {PDFDocumentProxy, PDFPageProxy, PageViewport} from 'pdfjs-dist';
import {computeReflowStructureInWorker} from './computeWorkerClient';
import {
  computeNormalizedBounds,
  mergeSelectionRectsByLine,
  viewportRectToPdfQuad,
  type PdfQuad,
  type ViewportRect,
} from './textSelectionGeometry';
import type {
  NotebookFontFamily,
  NormalizedRect,
  PdfAnnotation,
} from '../types/document';
import {
  computeBaselineOffsetInLineBox,
  measureFontMetrics,
} from './templatesEngine';
import {isHandwritingFont} from './handwritingFontsEngine';

// PDF.js OPS numeric constants (stable across PDF.js v3–v5)
const PDF_OPS = {
  save: 10,
  restore: 11,
  transform: 12,
  beginText: 31,
  endText: 32,
  setFont: 37,
  moveText: 40,
  setLeadingMoveText: 41,
  setTextMatrix: 42,
  showText: 44,
  showSpacedText: 45,
  nextLineShowText: 46,
  nextLineSetSpacingShowText: 47,
  setFillColor: 54,
  setFillColorN: 55,
  setFillGray: 57,
  setFillRGBColor: 59,
  setFillCMYKColor: 61,
  paintImageMaskXObject: 83,
  paintImageXObject: 85,
  paintInlineImageXObject: 86,
  paintImageXObjectRepeat: 88,
} as const;

export type ReflowFallbackReasonCode =
  | 'scanned'
  | 'multicolumn'
  | 'equations'
  | 'table';

export interface ReflowRawTextSpan {
  str: string;
  /** Top-down PDF page coordinates at scale=1 */
  x: number;
  yTop: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  isBold: boolean;
  isItalic: boolean;
  /** Original PDF fill color hex (e.g. #d93026) when extracted from opList */
  colorHex?: string;
  /** Absolute text rotation angle in degrees (used to detect diagonal watermarks) */
  rotationDeg?: number;
  /** Starting character offset in the flattened page text string */
  pageCharStart: number;
  pageCharEnd: number;
}

export interface ReflowInlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  colorHex?: string;
}

export type ReflowChromeKind = 'header' | 'footer' | 'page-number' | 'watermark';

export interface ReflowChromeItem {
  id: string;
  kind: ReflowChromeKind;
  text: string;
  yTop: number;
  reason: string;
}

export interface ReflowHeadingBlock {
  id: string;
  kind: 'heading';
  level: 1 | 2 | 3;
  text: string;
  lang: 'en' | 'hi';
  yTop: number;
  /** Preserved bold weight from original PDF font descriptor */
  isBold: boolean;
  /** Preserved original PDF fill color hex (e.g. #d93026, #1e40af) */
  colorHex?: string;
}

export interface ReflowParagraphBlock {
  id: string;
  kind: 'paragraph';
  text: string;
  /** Inline bold / italic runs preserved from original PDF spans */
  runs?: ReflowInlineRun[];
  lang: 'en' | 'hi';
  yTop: number;
}

export interface ReflowListItem {
  id: string;
  marker: string;
  text: string;
  /** Inline bold / italic runs preserved from original PDF spans */
  runs?: ReflowInlineRun[];
  lang: 'en' | 'hi';
}

export interface ReflowListBlock {
  id: string;
  kind: 'list';
  ordered: boolean;
  items: ReflowListItem[];
  yTop: number;
}

export interface ReflowFigureBlock {
  id: string;
  kind: 'figure';
  /** Cropped high-res PNG data URL (or empty string in headless Node without canvas) */
  dataUrl: string;
  /** Natural pixel or PDF-point dimensions for aspect-ratio scaling */
  naturalWidth: number;
  naturalHeight: number;
  /** Original bounding box in scale=1 top-down page coordinates */
  sourceRect: {x: number; y: number; w: number; h: number};
  caption?: string;
  yTop: number;
}

export type ReflowBlock =
  | ReflowHeadingBlock
  | ReflowParagraphBlock
  | ReflowListBlock
  | ReflowFigureBlock;

export interface ReflowPageData {
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  reflowable: boolean;
  reasonCode?: ReflowFallbackReasonCode;
  reason?: string;
  blocks: ReflowBlock[];
  /** Detected repeated headers, footers, page numbers, and watermarks hidden by default (user can toggle Show) */
  hiddenChrome: ReflowChromeItem[];
  spans: ReflowRawTextSpan[];
  flattenedText: string;
  imageCount: number;
  charCount: number;
}

export interface NotebookPageMetrics {
  /** Shared integer CSS px unit for line-height, rule spacing, margins, headings & image snaps */
  unitPx: number;
  /** Outer notebook sheet width in CSS px */
  pageWidthPx: number;
  /** Writing column width in CSS px (between double crimson margin and right edge) */
  contentWidthPx: number;
  /** Left margin offset in CSS px (to the right of spine + double red margin) */
  marginLeftPx: number;
  /** Right padding in CSS px */
  marginRightPx: number;
  /** Top padding in CSS px (exact integer multiple of unitPx) */
  paddingTopPx: number;
  /** Bottom padding in CSS px (exact integer multiple of unitPx) */
  paddingBottomPx: number;
  /** Body font size in CSS px (0.62 * unitPx) */
  bodyFontSizePx: number;
}

export interface SnappedFigureBox {
  drawW: number;
  drawH: number;
  /** Container height snapped to an exact integer multiple of unitPx */
  slotHeightPx: number;
  /** Number of baseline grid lines occupied by this image slot */
  lineSpan: number;
}

export interface HighlightedTextSegment {
  text: string;
  annotation?: PdfAnnotation;
}

// ============================================================================
// Baseline Grid Math (Exact Whole-Line Snapping)
// ============================================================================

/**
 * Snaps any height (image, diagram, header, block) up to an exact integer
 * multiple of the shared line unit so every following text line lands dead-on
 * a blue ruled line with 0.00px drift.
 */
export function snapHeightToLineGrid(
  rawHeightPx: number,
  unitPx: number,
  minLines = 1
): number {
  const safeUnit = Math.max(12, Math.round(unitPx));
  const lines = Math.max(minLines, Math.ceil(Math.max(0, rawHeightPx) / safeUnit));
  return lines * safeUnit;
}

export interface NotebookMetricsOverrides {
  /** Custom desktop sheet width in px (600..1100, default 820) */
  pageWidthPx?: number;
  /** Side padding multiplier in line units (0.8..3.8, default 1.5 right / 2.75 left) */
  sideMarginUnits?: number;
  /** Margin line left offset in line units (1.2..5.5) when margin line is enabled */
  marginLineUnits?: number;
  /** Whether vertical margin line is shown */
  showMarginLine?: boolean;
  /** Body font size ratio relative to unitPx (0.52..0.72, default 0.62) */
  fontSizeRatio?: number;
}

/**
 * Computes responsive notebook metrics using ONE shared integer line unit
 * derived from the user's notebookLineHeight (20..32px) and active zoom scale.
 */
export function computeNotebookPageMetrics(
  baseLineHeightPx: number,
  zoomFactor: number,
  containerWidthPx: number,
  overrides?: NotebookMetricsOverrides
): NotebookPageMetrics {
  const clampedBase = Math.max(20, Math.min(32, Math.round(baseLineHeightPx)));
  const clampedZoom = Math.max(0.6, Math.min(2.2, zoomFactor));
  // Keep unitPx an exact integer so CSS repeating-linear-gradient never drifts sub-pixel over 50+ lines
  const unitPx = Math.max(14, Math.min(56, Math.round(clampedBase * clampedZoom)));

  const baseSheetW = overrides?.pageWidthPx
    ? Math.max(560, Math.min(1120, Math.round(overrides.pageWidthPx)))
    : 820;
  const isPhone = containerWidthPx < 640;
  const maxSheetW = isPhone
    ? Math.max(280, containerWidthPx - 16)
    : Math.min(
        Math.max(520, containerWidthPx - 48),
        Math.round(baseSheetW * Math.max(0.85, Math.min(1.25, clampedZoom)))
      );

  const sideUnits = overrides?.sideMarginUnits
    ? Math.max(0.75, Math.min(3.5, overrides.sideMarginUnits))
    : isPhone
      ? 0.75
      : 1.5;

  const showMarginLine = overrides?.showMarginLine ?? true;
  const defaultLeftUnits = isPhone ? 1.55 : 2.75;
  const requestedLeftUnits =
    showMarginLine && overrides?.marginLineUnits
      ? Math.max(1.2, Math.min(5.5, overrides.marginLineUnits)) + 0.55
      : showMarginLine
        ? Math.max(defaultLeftUnits, sideUnits + 0.85)
        : sideUnits;

  const marginLeftPx = Math.min(
    Math.round(maxSheetW * 0.34),
    Math.round(unitPx * (isPhone ? Math.min(requestedLeftUnits, 2.2) : requestedLeftUnits))
  );
  const marginRightPx = Math.min(
    Math.round(maxSheetW * 0.24),
    Math.round(unitPx * (isPhone ? Math.min(sideUnits, 1.1) : sideUnits))
  );
  const contentWidthPx = Math.max(180, maxSheetW - marginLeftPx - marginRightPx);
  const fontRatio = overrides?.fontSizeRatio
    ? Math.max(0.52, Math.min(0.72, overrides.fontSizeRatio))
    : 0.62;

  return {
    unitPx,
    pageWidthPx: maxSheetW,
    contentWidthPx,
    marginLeftPx,
    marginRightPx,
    paddingTopPx: unitPx * 2,
    paddingBottomPx: unitPx * 2,
    bodyFontSizePx: Number((unitPx * fontRatio).toFixed(2)),
  };
}

/**
 * Scales an image/diagram to fit inside the notebook writing column (centered,
 * never overflowing or overlapping text) and snaps its total slot height strictly
 * to whole baseline units.
 */
export function computeScaledFigureBox(
  naturalWidth: number,
  naturalHeight: number,
  maxWidthPx: number,
  maxHeightPx: number,
  unitPx: number
): SnappedFigureBox {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const safeUnit = Math.max(12, Math.round(unitPx));
  const safeMaxW = Math.max(48, Math.round(maxWidthPx));
  const availW = Math.max(48, safeMaxW - (safeMaxW > 96 ? 12 : 4));
  const availH = Math.max(safeUnit * 3, maxHeightPx);

  const scale = Math.min(1, availW / safeW, availH / safeH);
  const drawW = Math.min(safeMaxW, Math.max(48, Math.round(safeW * scale)));
  const drawH = Math.max(safeUnit, Math.round(safeH * scale));

  const verticalPad = Math.max(8, Math.round(safeUnit * 0.35));
  const slotHeightPx = snapHeightToLineGrid(drawH + verticalPad, safeUnit, 2);
  return {
    drawW,
    drawH,
    slotHeightPx,
    lineSpan: Math.round(slotHeightPx / safeUnit),
  };
}

// ============================================================================
// Exact OpenType Baseline-Aligned Typography (H1 / H2 / H3 / Body / Caption)
// ============================================================================

/**
 * Measured from bundled OpenType `hhea` tables:
 * - Public Sans (body):  ascent=1900, descent=450, upm=2000 => k = (asc - desc)/(2*upm) = 0.3625
 * - Plus Jakarta Sans (headings): ascent=1038, descent=222, upm=1000 => k = 0.4080
 * Blue rule sits at 0.75 * unitPx (exact integer px on 20, 24, and 32px grids: 15, 18, 24px).
 */
export const NOTEBOOK_RULE_RATIO = 0.75;

export interface BaselineAlignedTextSpec {
  fontSizePx: number;
  lineHeightPx: number;
  /** Natural CSS baseline position from top of the line box before shifting */
  rawBaselinePx: number;
  /** Exact relative top offset (`position: relative; top`) aligning baseline to body baseline */
  baselineShiftPx: number;
  /** Resulting baseline position from top of the line box (matches body baseline within 0.01px) */
  alignedBaselinePx: number;
}

export interface NotebookTypographySpec {
  unitPx: number;
  ruleOffsetPx: number;
  targetBaselinePx: number;
  body: BaselineAlignedTextSpec;
  h1: BaselineAlignedTextSpec;
  h2: BaselineAlignedTextSpec;
  h3: BaselineAlignedTextSpec;
  caption: BaselineAlignedTextSpec;
}

export type NotebookFontKind = NotebookFontFamily | 'handwriting';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function makeAlignedSpec(
  unitPx: number,
  sizeRatio: number,
  fontKind: NotebookFontKind | string,
  targetBaselinePx: number,
  opts?: {bold?: boolean; sampleText?: string}
): BaselineAlignedTextSpec {
  const fontSizePx = round2(unitPx * sizeRatio);
  const lineHeightPx = unitPx;
  const measured = measureFontMetrics(fontKind, fontSizePx, {
    bold: opts?.bold,
    sampleText: opts?.sampleText,
  });
  const rawBaselinePx = round2(
    computeBaselineOffsetInLineBox(
      lineHeightPx,
      measured.ascentPx,
      measured.descentPx
    )
  );
  const baselineShiftPx = round2(targetBaselinePx - rawBaselinePx);
  const alignedBaselinePx = round2(rawBaselinePx + baselineShiftPx);
  return {
    fontSizePx,
    lineHeightPx,
    rawBaselinePx,
    baselineShiftPx,
    alignedBaselinePx,
  };
}

/**
 * Computes exact baseline-locked font sizes and CSS relative baseline shifts
 * for Body, H1, H2, H3, and Captions using ONE shared measured-metrics model
 * across all fonts, scripts (incl. Hindi & Punjabi), sizes, zoom factors, and user alignment nudge.
 */
export function computeNotebookTypography(
  unitPx: number,
  fontSizeRatio = 0.62,
  fontKind: NotebookFontKind = 'sans',
  opts?: {lineAlignmentPx?: number; sampleText?: string}
): NotebookTypographySpec {
  const safeU = Math.max(12, Math.round(unitPx));
  const safeRatio = Math.max(0.52, Math.min(0.72, fontSizeRatio));
  const ruleOffsetPx = round2(safeU * NOTEBOOK_RULE_RATIO);
  const scaleFactor = safeRatio / 0.62;
  const alignNudgeScaled = (opts?.lineAlignmentPx ?? 0) * (safeU / 24);
  // Anchor target baseline right above the 0.75 * unit rule (0.055 * unit -> ~1.3–3.1px scaled)
  const targetBaselinePx = round2(
    ruleOffsetPx - round2(safeU * 0.055) + alignNudgeScaled
  );

  const body = makeAlignedSpec(safeU, safeRatio, fontKind, targetBaselinePx, {
    sampleText: opts?.sampleText,
  });
  const headingKind: NotebookFontKind =
    fontKind === 'handwriting' || isHandwritingFont(fontKind) ? fontKind : 'display';

  return {
    unitPx: safeU,
    ruleOffsetPx,
    targetBaselinePx,
    body,
    h1: makeAlignedSpec(
      safeU,
      Math.min(0.96, 0.9 * scaleFactor),
      headingKind,
      targetBaselinePx,
      {bold: true, sampleText: opts?.sampleText}
    ),
    h2: makeAlignedSpec(
      safeU,
      Math.min(0.86, 0.78 * scaleFactor),
      headingKind,
      targetBaselinePx,
      {bold: true, sampleText: opts?.sampleText}
    ),
    h3: makeAlignedSpec(
      safeU,
      Math.min(0.76, 0.68 * scaleFactor),
      headingKind,
      targetBaselinePx,
      {bold: true, sampleText: opts?.sampleText}
    ),
    caption: makeAlignedSpec(
      safeU,
      Math.max(0.46, 0.52 * scaleFactor),
      fontKind,
      targetBaselinePx,
      {sampleText: opts?.sampleText}
    ),
  };
}

function rgbToHex(r255: number, g255: number, b255: number): string {
  const clamp = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(r255)}${clamp(g255)}${clamp(b255)}`;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r255: number, g255: number, b255: number): [number, number, number] {
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Preserves original PDF heading colors on cream notebook paper while ensuring
 * contrast safety (near-white banner text falls back to readable ink on cream;
 * dark colors adapt cleanly in dark mode while keeping hue & saturation).
 */
export function resolveHeadingDisplayColor(
  originalHex: string | undefined,
  isDarkPaper: boolean
): string | undefined {
  if (!originalHex) return undefined;
  const rgbVal = parseHexRgb(originalHex);
  if (!rgbVal) return undefined;
  const [r, g, b] = rgbVal;
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const [h, s, l] = rgbToHsl(r, g, b);

  if (!isDarkPaper) {
    // On cream paper: reject only near-white text that would be invisible
    if (luminance > 0.78) return undefined;
    return rgbToHex(r, g, b);
  }

  // On dark notebook paper: neutral dark ink (black, charcoal, dark slate) falls back to warm off-white
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  if ((s < 0.14 || chroma < 0.12) && luminance < 0.55) return undefined;
  // Vivid dark colors (e.g. navy, dark crimson, forest green) lift lightness while keeping hue
  if (l < 0.62) {
    const [nr, ng, nb] = hslToRgb(h, Math.min(0.92, Math.max(s, 0.45)), 0.68);
    return rgbToHex(nr, ng, nb);
  }
  return rgbToHex(r, g, b);
}

// ============================================================================
// PDF 2D Matrix & Image Bounding Box Extraction
// ============================================================================

type Matrix6 = [number, number, number, number, number, number];

function multiplyMatrix(m1: Matrix6, m2: Matrix6): Matrix6 {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyPoint(m: Matrix6, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export interface DetectedImageBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Walks PDF.js operator list while maintaining the graphics state CTM stack
 * to find exact bounding boxes (in scale=1 top-down viewport coordinates) of
 * every raster image / diagram painted on the page.
 */
export function extractImageBoxesFromOpList(
  fnArray: number[],
  argsArray: unknown[],
  viewportTransform: number[],
  pageWidth: number,
  pageHeight: number
): DetectedImageBox[] {
  const vpMatrix: Matrix6 = [
    viewportTransform[0] ?? 1,
    viewportTransform[1] ?? 0,
    viewportTransform[2] ?? 0,
    viewportTransform[3] ?? -1,
    viewportTransform[4] ?? 0,
    viewportTransform[5] ?? pageHeight,
  ];
  let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
  const stack: Matrix6[] = [];
  const rawBoxes: DetectedImageBox[] = [];

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i] as number[] | undefined;

    if (fn === PDF_OPS.save) {
      stack.push([...ctm]);
    } else if (fn === PDF_OPS.restore) {
      const prev = stack.pop();
      if (prev) ctm = prev;
    } else if (fn === PDF_OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = multiplyMatrix(ctm, [
        args[0],
        args[1],
        args[2],
        args[3],
        args[4],
        args[5],
      ]);
    } else if (
      fn === PDF_OPS.paintImageXObject ||
      fn === PDF_OPS.paintInlineImageXObject ||
      fn === PDF_OPS.paintImageXObjectRepeat ||
      fn === PDF_OPS.paintImageMaskXObject
    ) {
      const combined = multiplyMatrix(vpMatrix, ctm);
      const corners = [
        applyPoint(combined, 0, 0),
        applyPoint(combined, 1, 0),
        applyPoint(combined, 0, 1),
        applyPoint(combined, 1, 1),
      ];
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const minX = Math.max(0, Math.min(...xs));
      const minY = Math.max(0, Math.min(...ys));
      const maxX = Math.min(pageWidth, Math.max(...xs));
      const maxY = Math.min(pageHeight, Math.max(...ys));
      const w = maxX - minX;
      const h = maxY - minY;
      // Ignore tiny bullets, hairline rules, or degenerate masks
      if (w >= 28 && h >= 24) {
        rawBoxes.push({x: minX, y: minY, w, h});
      }
    }
  }

  return mergeOverlappingBoxes(rawBoxes);
}

function mergeOverlappingBoxes(boxes: DetectedImageBox[]): DetectedImageBox[] {
  if (boxes.length <= 1) return boxes;
  const sorted = boxes.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: DetectedImageBox[] = [];

  for (const box of sorted) {
    let absorbed = false;
    for (let i = 0; i < merged.length; i++) {
      const cur = merged[i];
      const pad = 6;
      const overlaps =
        box.x <= cur.x + cur.w + pad &&
        box.x + box.w + pad >= cur.x &&
        box.y <= cur.y + cur.h + pad &&
        box.y + box.h + pad >= cur.y;
      if (overlaps) {
        const minX = Math.min(cur.x, box.x);
        const minY = Math.min(cur.y, box.y);
        const maxX = Math.max(cur.x + cur.w, box.x + box.w);
        const maxY = Math.max(cur.y + cur.h, box.y + box.h);
        merged[i] = {x: minX, y: minY, w: maxX - minX, h: maxY - minY};
        absorbed = true;
        break;
      }
    }
    if (!absorbed) merged.push({...box});
  }

  return merged;
}

export interface DetectedTextColorRun {
  x: number;
  yBaseline: number;
  colorHex: string;
  text: string;
}

function parseOpColorHex(fn: number, args: unknown): string | null {
  if (!Array.isArray(args) || args.length === 0) return null;
  if (fn === PDF_OPS.setFillRGBColor) {
    if (typeof args[0] === 'string' && /^#[0-9a-f]{6}$/i.test(args[0])) {
      return args[0].toLowerCase();
    }
    if (args.length >= 3 && args.every((v) => typeof v === 'number')) {
      const [r, g, b] = args as number[];
      const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
      return rgbToHex(r * scale, g * scale, b * scale);
    }
  } else if (fn === PDF_OPS.setFillGray && typeof args[0] === 'number') {
    const g = args[0] <= 1 ? args[0] * 255 : args[0];
    return rgbToHex(g, g, g);
  } else if (
    fn === PDF_OPS.setFillCMYKColor &&
    args.length >= 4 &&
    args.every((v) => typeof v === 'number')
  ) {
    const [c, m, y, k] = args as number[];
    const r = 255 * (1 - c) * (1 - k);
    const g = 255 * (1 - m) * (1 - k);
    const b = 255 * (1 - y) * (1 - k);
    return rgbToHex(r, g, b);
  } else if (
    (fn === PDF_OPS.setFillColor || fn === PDF_OPS.setFillColorN) &&
    args.length >= 3 &&
    args.every((v) => typeof v === 'number')
  ) {
    const [r, g, b] = args as number[];
    const scale = r <= 1 && g <= 1 && b <= 1 ? 255 : 1;
    return rgbToHex(r * scale, g * scale, b * scale);
  }
  return null;
}

function extractShowTextUnicode(args: unknown): string {
  if (!Array.isArray(args) || !Array.isArray(args[0])) return '';
  let out = '';
  for (const glyph of args[0] as unknown[]) {
    if (glyph && typeof glyph === 'object' && 'unicode' in glyph) {
      const u = (glyph as {unicode?: string}).unicode;
      if (typeof u === 'string') out += u;
    }
  }
  return out;
}

/**
 * Walks PDF.js operator list to capture exact fill color hex (#rrggbb) at each
 * painted text run position so headings retain their original PDF colors.
 */
export function extractTextColorRunsFromOpList(
  fnArray: number[],
  argsArray: unknown[],
  viewportTransform: number[],
  pageHeight: number
): DetectedTextColorRun[] {
  const vpMatrix: Matrix6 = [
    viewportTransform[0] ?? 1,
    viewportTransform[1] ?? 0,
    viewportTransform[2] ?? 0,
    viewportTransform[3] ?? -1,
    viewportTransform[4] ?? 0,
    viewportTransform[5] ?? pageHeight,
  ];
  let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
  let fillHex = '#000000';
  let tm: Matrix6 = [1, 0, 0, 1, 0, 0];
  let tlm: Matrix6 = [1, 0, 0, 1, 0, 0];
  const stack: {ctm: Matrix6; fillHex: string}[] = [];
  const runs: DetectedTextColorRun[] = [];

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];

    if (fn === PDF_OPS.save) {
      stack.push({ctm: [...ctm], fillHex});
    } else if (fn === PDF_OPS.restore) {
      const prev = stack.pop();
      if (prev) {
        ctm = prev.ctm;
        fillHex = prev.fillHex;
      }
    } else if (
      fn === PDF_OPS.transform &&
      Array.isArray(args) &&
      args.length >= 6
    ) {
      ctm = multiplyMatrix(ctm, [
        Number(args[0]),
        Number(args[1]),
        Number(args[2]),
        Number(args[3]),
        Number(args[4]),
        Number(args[5]),
      ]);
    } else if (
      fn === PDF_OPS.setFillRGBColor ||
      fn === PDF_OPS.setFillGray ||
      fn === PDF_OPS.setFillCMYKColor ||
      fn === PDF_OPS.setFillColor ||
      fn === PDF_OPS.setFillColorN
    ) {
      const parsed = parseOpColorHex(fn, args);
      if (parsed) fillHex = parsed;
    } else if (fn === PDF_OPS.beginText) {
      tm = [1, 0, 0, 1, 0, 0];
      tlm = [1, 0, 0, 1, 0, 0];
    } else if (fn === PDF_OPS.setTextMatrix && Array.isArray(args)) {
      const raw =
        args.length === 1 && args[0] && typeof args[0] === 'object'
          ? (args[0] as Record<number, number>)
          : (args as number[]);
      const m: Matrix6 = [
        Number(raw[0] ?? 1),
        Number(raw[1] ?? 0),
        Number(raw[2] ?? 0),
        Number(raw[3] ?? 1),
        Number(raw[4] ?? 0),
        Number(raw[5] ?? 0),
      ];
      tm = m;
      tlm = [...m];
    } else if (
      (fn === PDF_OPS.moveText || fn === PDF_OPS.setLeadingMoveText) &&
      Array.isArray(args) &&
      args.length >= 2
    ) {
      const tx = Number(args[0] ?? 0);
      const ty = Number(args[1] ?? 0);
      tlm = multiplyMatrix(tlm, [1, 0, 0, 1, tx, ty]);
      tm = [...tlm];
    } else if (
      fn === PDF_OPS.showText ||
      fn === PDF_OPS.showSpacedText ||
      fn === PDF_OPS.nextLineShowText ||
      fn === PDF_OPS.nextLineSetSpacingShowText
    ) {
      const combined = multiplyMatrix(multiplyMatrix(vpMatrix, ctm), tm);
      const text = extractShowTextUnicode(args).trim();
      runs.push({
        x: combined[4],
        yBaseline: combined[5],
        colorHex: fillHex,
        text,
      });
    }
  }

  return runs;
}

// ============================================================================
// Text Line Grouping, Reflowability Check & Structure Reconstruction
// ============================================================================

interface RawLineCluster {
  x: number;
  xEnd: number;
  text: string;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
}

interface GroupedLine {
  yTop: number;
  yBottom: number;
  xLeft: number;
  xRight: number;
  fontSize: number;
  isBold: boolean;
  isItalic: boolean;
  colorHex?: string;
  text: string;
  clusters: RawLineCluster[];
  spans: ReflowRawTextSpan[];
}

function detectLanguage(text: string): 'en' | 'hi' {
  let devanagari = 0;
  let latin = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0x0900 && c <= 0x097f) devanagari++;
    else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) latin++;
  }
  return devanagari > latin ? 'hi' : 'en';
}

const MATH_SYMBOL_RE = /[∑∫√∂∞≈≠≤≥±×÷∀∃∈∉⊂⊃∪∩→⇒⇔αβγδεθλμπρστφψωΔΩ∇∏]/g;
const MATH_FONT_RE = /(cmmi|cmsy|cmex|cambria.*math|stix|symbol|mt.*extra|math)/i;
const CAPTION_RE =
  /^(fig\.?|figure|table|diagram|chart|image|plate|map|illustration|चित्र|तालिका)\s*[\dA-Za-z.-]*[:.\-–—]?\s*/i;
const UNORDERED_BULLET_RE = /^([•◦▪▫●○■□▸►➤➢✓✔\-–—*])\s+(.*)$/;
const ORDERED_LIST_RE =
  /^((?:\(?\d{1,3}[.)])|(?:\(?[a-zA-Z][.)])|(?:\(?[ivxlcdmIVXLCDM]{1,4}[.)]))\s+(.*)$/;

/** Standalone section titles that must NEVER merge into a body paragraph even if PDF font metadata omits bold */
const STANDALONE_HEADING_KEYWORDS_RE =
  /^(?:(?:chapter|unit|section|part|module|lesson|topic|appendix)\s+[\dA-Za-zIVXLCivxlc]+(?:\s*[:.\-–—]\s*.*)?|(?:\d+(?:\.\d+)*\.?\s+)?(?:introduction|overview|abstract|summary|conclusion|conclusions|objectives|learning\s+objectives|background|methodology|methods|discussion|results|findings|references|bibliography|glossary|preface|foreword|acknowledgements|key\s+takeaways|key\s+points|important\s+points|exercises|practice\s+questions|review\s+questions|definitions?|examples?|case\s+study|limitations|future\s+scope|परिचय|प्रस्तावना|सारांश|निष्कर्ष|अभ्यास|मुख्य\s+बिंदु)):?$/i;

/** Exporter banners, watermark phrases, and generator footers (e.g. "Powered by AI Exporter 12 / 84") */
const WATERMARK_OR_EXPORTER_RE =
  /\b(?:powered\s+by|exported\s+(?:by|with|from)|generated\s+(?:by|with|from)|created\s+(?:by|with)|ai\s+exporter|camscanner|adobe\s+scan|wps\s+office|ilovepdf|smallpdf|sejda|nitro\s+pdf|foxit|watermarked|confidential|do\s+not\s+distribute|for\s+personal\s+use\s+only|sample\s+copy|draft\s+copy|www\.[a-z0-9.-]+\.[a-z]{2,}|https?:\/\/\S+)\b/i;

const STANDALONE_PAGE_NUMBER_RE =
  /^(?:(?:page|pg\.?|p\.?|पृष्ठ)\s*)?\d{1,4}(?:\s*(?:\/|of|–|-)\s*\d{1,4})?$|^[-–—]\s*\d{1,4}\s*[-–—]$/i;

const TRAILING_PAGE_FRACTION_RE = /\b(?:page\s*)?\d{1,4}\s*(?:\/|of)\s*\d{1,4}\s*$/i;

/**
 * Normalizes a header/footer text string by replacing digits with `#` so
 * cross-page repeated banners like "Powered by AI Exporter 12 / 84" and
 * "Powered by AI Exporter 13 / 84" produce the exact same signature.
 */
export function normalizeChromeSignature(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Scans up to 10 pages across a PDFDocumentProxy to identify text lines that
 * repeat in the top 14% or bottom 14% running header/footer bands on >= 2 pages.
 */
export async function detectDocumentRepeatedChrome(
  pdfDoc: PDFDocumentProxy
): Promise<Set<string>> {
  const repeated = new Set<string>();
  const numPages = pdfDoc.numPages;
  if (numPages < 2) return repeated;

  const samplePages = new Set<number>();
  const firstBatch = Math.min(numPages, 5);
  for (let p = 1; p <= firstBatch; p++) samplePages.add(p);
  if (numPages > 5) {
    const step = Math.max(1, Math.floor((numPages - 5) / 5));
    for (let p = 6; p <= numPages && samplePages.size < 10; p += step) {
      samplePages.add(p);
    }
    samplePages.add(numPages);
  }

  const topCounts = new Map<string, number>();
  const bottomCounts = new Map<string, number>();

  for (const pNum of samplePages) {
    try {
      const page = await pdfDoc.getPage(pNum);
      const vp = page.getViewport({scale: 1});
      const tc = await page.getTextContent();
      const pageTopSigs = new Set<string>();
      const pageBottomSigs = new Set<string>();

      // Group simple y-rows in top 14% and bottom 14%
      const topItems: {y: number; x: number; str: string}[] = [];
      const bottomItems: {y: number; x: number; str: string}[] = [];
      for (const raw of tc.items) {
        const it = raw as {str?: string; transform?: number[]};
        if (!it.str || !it.str.trim() || !it.transform) continue;
        const tx = multiplyMatrix(
          [
            vp.transform[0],
            vp.transform[1],
            vp.transform[2],
            vp.transform[3],
            vp.transform[4],
            vp.transform[5],
          ],
          [
            it.transform[0],
            it.transform[1],
            it.transform[2],
            it.transform[3],
            it.transform[4],
            it.transform[5],
          ]
        );
        const y = tx[5];
        if (y <= vp.height * 0.14) {
          topItems.push({y, x: tx[4], str: it.str.trim()});
        } else if (y >= vp.height * 0.86) {
          bottomItems.push({y, x: tx[4], str: it.str.trim()});
        }
      }

      const collectBandSigs = (
        items: {y: number; x: number; str: string}[],
        target: Set<string>
      ) => {
        if (items.length === 0) return;
        items.sort((a, b) => (Math.abs(a.y - b.y) <= 5 ? a.x - b.x : a.y - b.y));
        const rows: {y: number; parts: string[]}[] = [];
        for (const it of items) {
          const last = rows[rows.length - 1];
          if (last && Math.abs(last.y - it.y) <= 5) {
            last.parts.push(it.str);
          } else {
            rows.push({y: it.y, parts: [it.str]});
          }
        }
        for (const r of rows) {
          const sig = normalizeChromeSignature(r.parts.join(' '));
          if (sig.length >= 2 && sig.length <= 120) target.add(sig);
        }
      };

      collectBandSigs(topItems, pageTopSigs);
      collectBandSigs(bottomItems, pageBottomSigs);

      for (const sig of pageTopSigs) {
        topCounts.set(sig, (topCounts.get(sig) ?? 0) + 1);
      }
      for (const sig of pageBottomSigs) {
        bottomCounts.set(sig, (bottomCounts.get(sig) ?? 0) + 1);
      }
    } catch {
      // Ignore individual page read failures during chrome sampling
    }
  }

  for (const [sig, count] of topCounts.entries()) {
    if (count >= 2) repeated.add(sig);
  }
  for (const [sig, count] of bottomCounts.entries()) {
    if (count >= 2) repeated.add(sig);
  }

  return repeated;
}

export function classifyChromeLine(
  line: GroupedLine,
  pageHeight: number,
  medianFontSize: number,
  repeatedSignatures?: Set<string>
): {kind: ReflowChromeKind; reason: string} | null {
  const text = line.text.trim();
  if (!text) return null;

  const isTopBand = line.yTop <= pageHeight * 0.135;
  const isBottomBand = line.yBottom >= pageHeight * 0.865;
  const isEdgeBand = isTopBand || isBottomBand;

  // 1. Diagonal rotated watermark text anywhere on the page
  const rotatedSpanCount = line.spans.filter(
    (s) => (s.rotationDeg ?? 0) > 12 && (s.rotationDeg ?? 0) < 168
  ).length;
  if (rotatedSpanCount > 0 && rotatedSpanCount >= line.spans.length * 0.5) {
    return {kind: 'watermark', reason: 'Rotated watermark text'};
  }

  // 2. Explicit watermark / exporter footer/header (e.g. "Powered by AI Exporter 12 / 84")
  if (WATERMARK_OR_EXPORTER_RE.test(text)) {
    if (isBottomBand && TRAILING_PAGE_FRACTION_RE.test(text)) {
      return {kind: 'footer', reason: 'Exporter footer with page number'};
    }
    if (isEdgeBand || text.length <= 90) {
      return {kind: 'watermark', reason: 'Watermark or exporter banner'};
    }
  }

  // 3. Standalone page number or trailing "12 / 84" in top/bottom edge bands
  if (isEdgeBand) {
    if (STANDALONE_PAGE_NUMBER_RE.test(text)) {
      return {kind: 'page-number', reason: 'Running page number'};
    }
    if (
      isBottomBand &&
      TRAILING_PAGE_FRACTION_RE.test(text) &&
      text.length <= 95 &&
      line.fontSize <= medianFontSize * 1.05
    ) {
      return {kind: 'footer', reason: 'Running footer with page counter'};
    }
  }

  // 4. Cross-page repeated header / footer signature
  if (isEdgeBand && repeatedSignatures && repeatedSignatures.size > 0) {
    const sig = normalizeChromeSignature(text);
    if (repeatedSignatures.has(sig)) {
      return {
        kind: isTopBand ? 'header' : 'footer',
        reason: isTopBand ? 'Repeated page header' : 'Repeated page footer',
      };
    }
  }

  return null;
}

function buildInlineRunsFromSpans(
  spans: ReflowRawTextSpan[],
  bodyInkHex?: string
): ReflowInlineRun[] {
  if (spans.length === 0) return [];
  const runs: ReflowInlineRun[] = [];

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    const prev = i > 0 ? spans[i - 1] : null;
    const gap = prev ? sp.x - (prev.x + prev.width) : 0;
    const needsSpace =
      prev &&
      gap > Math.max(1.2, sp.fontSize * 0.14) &&
      !(runs[runs.length - 1]?.text.endsWith(' ')) &&
      !sp.str.startsWith(' ');
    const chunk = (needsSpace ? ' ' : '') + sp.str;
    const distinctColor =
      sp.colorHex && bodyInkHex && sp.colorHex !== bodyInkHex
        ? sp.colorHex
        : undefined;

    const last = runs[runs.length - 1];
    if (
      last &&
      Boolean(last.bold) === Boolean(sp.isBold) &&
      Boolean(last.italic) === Boolean(sp.isItalic) &&
      last.colorHex === distinctColor
    ) {
      last.text += chunk;
    } else {
      runs.push({
        text: chunk,
        bold: sp.isBold || undefined,
        italic: sp.isItalic || undefined,
        colorHex: distinctColor,
      });
    }
  }

  return runs
    .map((r) => ({...r, text: r.text.replace(/\s+/g, ' ')}))
    .filter((r) => r.text.length > 0);
}

function mergeParagraphRuns(
  paraLines: GroupedLine[],
  bodyInkHex?: string
): ReflowInlineRun[] {
  const merged: ReflowInlineRun[] = [];
  for (let lIdx = 0; lIdx < paraLines.length; lIdx++) {
    const lineRuns = buildInlineRunsFromSpans(paraLines[lIdx].spans, bodyInkHex);
    if (lineRuns.length === 0) continue;

    if (merged.length > 0) {
      const prevRun = merged[merged.length - 1];
      const firstNext = lineRuns[0];
      if (
        /[A-Za-z]-$/.test(prevRun.text.trimEnd()) &&
        /^[a-z]/.test(firstNext.text.trimStart())
      ) {
        prevRun.text = prevRun.text.trimEnd().slice(0, -1);
        firstNext.text = firstNext.text.trimStart();
      } else if (
        !prevRun.text.endsWith(' ') &&
        !firstNext.text.startsWith(' ')
      ) {
        prevRun.text += ' ';
      }
    }

    for (const run of lineRuns) {
      const last = merged[merged.length - 1];
      if (
        last &&
        Boolean(last.bold) === Boolean(run.bold) &&
        Boolean(last.italic) === Boolean(run.italic) &&
        last.colorHex === run.colorHex
      ) {
        last.text += run.text;
      } else {
        merged.push({...run});
      }
    }
  }

  if (merged.length > 0) {
    merged[0].text = merged[0].text.trimStart();
    merged[merged.length - 1].text = merged[merged.length - 1].text.trimEnd();
  }
  return merged.filter((r) => r.text.length > 0);
}

function computeMedian(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function groupSpansIntoLines(
  spans: ReflowRawTextSpan[],
  pageWidth: number
): GroupedLine[] {
  const nonEmpty = spans.filter((s) => s.str.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  // Sort primarily top-to-bottom, then left-to-right
  const sorted = nonEmpty.slice().sort((a, b) => {
    const tol = Math.max(3, Math.min(a.fontSize, b.fontSize) * 0.45);
    if (Math.abs(a.yTop - b.yTop) <= tol) return a.x - b.x;
    return a.yTop - b.yTop;
  });

  const rows: ReflowRawTextSpan[][] = [];
  for (const span of sorted) {
    let placed = false;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 4); i--) {
      const row = rows[i];
      const refY = row[0].yTop;
      const refH = Math.max(row[0].fontSize, span.fontSize);
      if (Math.abs(span.yTop - refY) <= Math.max(3.5, refH * 0.48)) {
        row.push(span);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push([span]);
  }

  const gutterThreshold = Math.max(34, pageWidth * 0.08);
  const grouped: GroupedLine[] = [];

  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    const clusters: RawLineCluster[] = [];
    let curText = '';
    let curX = row[0].x;
    let curXEnd = row[0].x + row[0].width;
    let curSizes: number[] = [];
    let boldChars = 0;
    let italicChars = 0;
    let totalChars = 0;

    const flushCluster = () => {
      const trimmed = curText.replace(/\s+/g, ' ').trim();
      if (trimmed) {
        clusters.push({
          x: curX,
          xEnd: curXEnd,
          text: trimmed,
          fontSize: computeMedian(curSizes, 11),
          isBold: totalChars > 0 && boldChars / totalChars >= 0.65,
          isItalic: totalChars > 0 && italicChars / totalChars >= 0.65,
        });
      }
    };

    for (let i = 0; i < row.length; i++) {
      const sp = row[i];
      const prev = i > 0 ? row[i - 1] : null;
      const gap = prev ? sp.x - (prev.x + prev.width) : 0;

      if (prev && gap >= gutterThreshold) {
        flushCluster();
        curText = sp.str;
        curX = sp.x;
        curXEnd = sp.x + sp.width;
        curSizes = [sp.fontSize];
        const len = sp.str.trim().length;
        totalChars = len;
        boldChars = sp.isBold ? len : 0;
        italicChars = sp.isItalic ? len : 0;
      } else {
        const spaceNeeded =
          prev &&
          gap > Math.max(1.2, sp.fontSize * 0.14) &&
          !curText.endsWith(' ') &&
          !sp.str.startsWith(' ');
        curText += (spaceNeeded ? ' ' : '') + sp.str;
        curXEnd = Math.max(curXEnd, sp.x + sp.width);
        curSizes.push(sp.fontSize);
        const len = sp.str.trim().length;
        totalChars += len;
        if (sp.isBold) boldChars += len;
        if (sp.isItalic) italicChars += len;
      }
    }
    flushCluster();

    if (clusters.length === 0) continue;

    const fullText = clusters.map((c) => c.text).join('  ').trim();
    const yTop = Math.min(...row.map((r) => r.yTop));
    const yBottom = Math.max(...row.map((r) => r.yTop + r.height));
    const allSizes = row.map((r) => r.fontSize);
    const rowChars = row.reduce((acc, r) => acc + r.str.trim().length, 0);
    const rowBold = row.reduce(
      (acc, r) => acc + (r.isBold ? r.str.trim().length : 0),
      0
    );
    const rowItalic = row.reduce(
      (acc, r) => acc + (r.isItalic ? r.str.trim().length : 0),
      0
    );

    // Dominant original PDF fill color weighted by non-whitespace character count
    const colorWeights = new Map<string, number>();
    for (const sp of row) {
      if (sp.colorHex) {
        const w = sp.str.trim().length || 1;
        colorWeights.set(sp.colorHex, (colorWeights.get(sp.colorHex) ?? 0) + w);
      }
    }
    let dominantColor: string | undefined;
    let bestColorWeight = 0;
    for (const [hex, weight] of colorWeights.entries()) {
      if (weight > bestColorWeight) {
        bestColorWeight = weight;
        dominantColor = hex;
      }
    }

    grouped.push({
      yTop,
      yBottom,
      xLeft: row[0].x,
      xRight: Math.max(...row.map((r) => r.x + r.width)),
      fontSize: computeMedian(allSizes, 11),
      isBold: rowChars > 0 && rowBold / rowChars >= 0.65,
      isItalic: rowChars > 0 && rowItalic / rowChars >= 0.7,
      colorHex: dominantColor,
      text: fullText,
      clusters,
      spans: row,
    });
  }

  return grouped.sort((a, b) => a.yTop - b.yTop);
}

/**
 * Honestly detects pages that cannot be reflowed reliably (scans, complex
 * multi-column layouts, dense tables, or mathematical equations) so FolioForge
 * shows the original PDF page with a clear reason and never drops content.
 */
export function analyzePageReflowability(opts: {
  lines: GroupedLine[];
  spans: ReflowRawTextSpan[];
  imageBoxes: DetectedImageBox[];
  pageWidth: number;
  pageHeight: number;
}): {
  reflowable: boolean;
  reasonCode?: ReflowFallbackReasonCode;
  reason?: string;
} {
  const {lines, spans, imageBoxes, pageWidth, pageHeight} = opts;
  const pageArea = Math.max(1, pageWidth * pageHeight);
  const fullText = lines.map((l) => l.text).join(' ').trim();
  const nonWsChars = fullText.replace(/\s+/g, '').length;

  // 1. Scanned / image-only page
  const hasFullPageScan = imageBoxes.some(
    (b) => (b.w * b.h) / pageArea >= 0.8
  );
  if (nonWsChars < 15 || (hasFullPageScan && nonWsChars < 60)) {
    return {
      reflowable: false,
      reasonCode: 'scanned',
      reason:
        'Scanned or image-only page with no selectable text — showing original page. Run Offline OCR to convert it to searchable text.',
    };
  }

  // 2. Complex mathematical equations / formula-heavy pages
  const mathSymbols = (fullText.match(MATH_SYMBOL_RE) ?? []).length;
  const words = fullText.split(/\s+/).filter(Boolean).length;
  const mathFontSpans = spans.filter((s) => MATH_FONT_RE.test(s.fontName)).length;
  const hasEquationDensity =
    (mathSymbols >= 6 && mathSymbols / Math.max(1, words) >= 0.06) ||
    (spans.length >= 12 && mathFontSpans / spans.length >= 0.16);
  if (hasEquationDensity) {
    return {
      reflowable: false,
      reasonCode: 'equations',
      reason:
        'Complex mathematical equations or scientific notation detected — showing original page so formulas stay exact.',
    };
  }

  // 3. Complex multi-column layouts & dense tables
  if (lines.length >= 5) {
    let multiColLines = 0;
    let table3ColLines = 0;

    for (const line of lines) {
      // Only count substantial clusters (ignore a single bullet or page number)
      const substantial = line.clusters.filter(
        (c) => c.text.replace(/\s+/g, '').length >= 3
      );
      if (substantial.length >= 2) {
        const first = substantial[0];
        const second = substantial[1];
        const gutter = second.x - first.xEnd;
        // Require a real column split (not just an indented list marker)
        if (gutter >= Math.max(36, pageWidth * 0.075)) {
          multiColLines++;
          if (substantial.length >= 3) {
            table3ColLines++;
          }
        }
      }
    }

    if (table3ColLines >= 4 && table3ColLines / lines.length >= 0.28) {
      return {
        reflowable: false,
        reasonCode: 'table',
        reason:
          'Complex multi-column table or structured form — showing original page so columns stay aligned.',
      };
    }

    if (multiColLines >= 5 && multiColLines / lines.length >= 0.32) {
      return {
        reflowable: false,
        reasonCode: 'multicolumn',
        reason:
          'Multi-column layout detected — showing original page to preserve exact reading order.',
      };
    }
  }

  return {reflowable: true};
}

export interface BuildReflowBlocksResult {
  blocks: ReflowBlock[];
  hiddenChrome: ReflowChromeItem[];
}

/**
 * Reconstructs semantic notebook blocks (headings, paragraphs with preserved
 * inline bold runs, lists, figure slots with captions) in true reading order,
 * while separating repeated headers, footers, page numbers, and watermarks
 * into `hiddenChrome` so they can be hidden by default with a Show toggle.
 */
export function buildReflowBlocksWithChrome(opts: {
  pageNumber: number;
  lines: GroupedLine[];
  figures: ReflowFigureBlock[];
  pageWidth: number;
  pageHeight?: number;
  repeatedChromeSignatures?: Set<string>;
}): BuildReflowBlocksResult {
  const {
    pageNumber,
    lines,
    figures,
    pageWidth,
    pageHeight = 842,
    repeatedChromeSignatures,
  } = opts;
  const blocks: ReflowBlock[] = [];
  const hiddenChrome: ReflowChromeItem[] = [];

  if (lines.length === 0 && figures.length === 0) {
    return {blocks, hiddenChrome};
  }

  const bodySizes = lines
    .filter((l) => l.text.length >= 20)
    .map((l) => l.fontSize);
  const medianFontSize = computeMedian(
    bodySizes.length > 0 ? bodySizes : lines.map((l) => l.fontSize),
    11
  );

  // Dominant body ink hex (used to detect distinct-color headings & colored inline runs)
  const bodyColorCounts = new Map<string, number>();
  for (const l of lines) {
    if (l.text.length >= 25 && l.colorHex) {
      bodyColorCounts.set(
        l.colorHex,
        (bodyColorCounts.get(l.colorHex) ?? 0) + l.text.length
      );
    }
  }
  let dominantBodyColor: string | undefined;
  let maxBodyColorW = 0;
  for (const [hex, w] of bodyColorCounts.entries()) {
    if (w > maxBodyColorW) {
      maxBodyColorW = w;
      dominantBodyColor = hex;
    }
  }

  // Filter repeated headers, footers, page numbers & watermarks BEFORE building blocks
  const consumedLineIdx = new Set<number>();
  let chromeSeq = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const chrome = classifyChromeLine(
      line,
      pageHeight,
      medianFontSize,
      repeatedChromeSignatures
    );
    if (chrome) {
      consumedLineIdx.add(i);
      hiddenChrome.push({
        id: `p${pageNumber}-chrome-${chromeSeq++}`,
        kind: chrome.kind,
        text: line.text.trim(),
        yTop: line.yTop,
        reason: chrome.reason,
      });
    }
  }

  const contentLines = lines.filter((_, idx) => !consumedLineIdx.has(idx));

  // Compute typical body line spacing from content lines
  const gaps: number[] = [];
  for (let i = 1; i < contentLines.length; i++) {
    const dy = contentLines[i].yTop - contentLines[i - 1].yTop;
    if (dy > 2 && dy < medianFontSize * 3.5) gaps.push(dy);
  }
  const medianLineStep = computeMedian(gaps, medianFontSize * 1.35);

  const bodyLeftX = computeMedian(
    contentLines.filter((l) => l.text.length >= 25).map((l) => l.xLeft),
    contentLines[0]?.xLeft ?? 48
  );
  const bodyRightX = computeMedian(
    contentLines.filter((l) => l.text.length >= 35).map((l) => l.xRight),
    pageWidth - 48
  );
  const bodyColWidth = Math.max(120, bodyRightX - bodyLeftX);

  // Pair figure captions with their nearby figures so captions attach cleanly
  const attachedFigures = figures.map((fig) => ({...fig}));

  for (const fig of attachedFigures) {
    const figBottom = fig.sourceRect.y + fig.sourceRect.h;
    const figTop = fig.sourceRect.y;

    let bestIdx = -1;
    let bestDist = Infinity;

    for (let i = 0; i < lines.length; i++) {
      if (consumedLineIdx.has(i)) continue;
      const line = lines[i];
      if (line.text.length > 160) continue;

      const belowDist = line.yTop - figBottom;
      const aboveDist = figTop - line.yBottom;
      const isCaptionText = CAPTION_RE.test(line.text);
      const isSmallOrItalic =
        line.isItalic || line.fontSize <= medianFontSize * 0.96;

      if (
        belowDist >= -6 &&
        belowDist <= 42 &&
        (isCaptionText || isSmallOrItalic)
      ) {
        if (Math.abs(belowDist) < bestDist) {
          bestDist = Math.abs(belowDist);
          bestIdx = i;
        }
      } else if (aboveDist >= -4 && aboveDist <= 28 && isCaptionText) {
        if (Math.abs(aboveDist) + 10 < bestDist) {
          bestDist = Math.abs(aboveDist) + 10;
          bestIdx = i;
        }
      }
    }

    if (bestIdx !== -1) {
      fig.caption = lines[bestIdx].text;
      consumedLineIdx.add(bestIdx);
    }
  }

  // Build text blocks (headings, lists, paragraphs)
  let blockSeq = 0;
  const nextId = (prefix: string) => `p${pageNumber}-${prefix}-${blockSeq++}`;

  let activeParaLines: GroupedLine[] = [];
  let activeList: ReflowListBlock | null = null;

  const flushParagraph = () => {
    if (activeParaLines.length === 0) return;
    let combined = '';
    for (let i = 0; i < activeParaLines.length; i++) {
      const part = activeParaLines[i].text.trim();
      if (!part) continue;
      if (!combined) {
        combined = part;
      } else if (/[A-Za-z]-$/.test(combined) && /^[a-z]/.test(part)) {
        combined = combined.slice(0, -1) + part;
      } else {
        combined += ' ' + part;
      }
    }
    const clean = combined.replace(/\s+/g, ' ').trim();
    if (clean) {
      const runs = mergeParagraphRuns(activeParaLines, dominantBodyColor);
      const hasRichFormatting = runs.some(
        (r) => r.bold || r.italic || r.colorHex
      );
      blocks.push({
        id: nextId('p'),
        kind: 'paragraph',
        text: clean,
        runs: hasRichFormatting ? runs : undefined,
        lang: detectLanguage(clean),
        yTop: activeParaLines[0].yTop,
      });
    }
    activeParaLines = [];
  };

  const flushList = () => {
    if (activeList && activeList.items.length > 0) {
      blocks.push(activeList);
    }
    activeList = null;
  };

  // Track last active (non-consumed) line and look ahead to next active line
  const activeIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!consumedLineIdx.has(i) && lines[i].text.trim()) {
      activeIndices.push(i);
    }
  }

  let prevWasHeading = false;

  for (let ai = 0; ai < activeIndices.length; ai++) {
    const line = lines[activeIndices[ai]];
    const prev = ai > 0 ? lines[activeIndices[ai - 1]] : null;
    const next =
      ai < activeIndices.length - 1 ? lines[activeIndices[ai + 1]] : null;
    const text = line.text.trim();
    if (!text) continue;

    const gapFromPrev = prev ? line.yTop - prev.yTop : 0;
    const lineWidthRatio = (line.xRight - line.xLeft) / bodyColWidth;

    // 1. Heading & Subheading classification (keeps "Introduction", bold subheadings,
    //    and numbered section headings strictly separate from following paragraphs)
    const isH1 = line.fontSize >= medianFontSize * 1.35 && text.length <= 140;
    const isH2 =
      !isH1 &&
      line.fontSize >= medianFontSize * 1.15 &&
      text.length <= 130;

    const looksLikeStandaloneSectionTitle =
      STANDALONE_HEADING_KEYWORDS_RE.test(text) &&
      lineWidthRatio < 0.72 &&
      (!next ||
        next.text.trim().length > text.length ||
        next.yTop - line.yTop >= medianLineStep * 0.85);

    const hasDistinctHeadingColor =
      Boolean(line.colorHex && dominantBodyColor && line.colorHex !== dominantBodyColor) &&
      text.length <= 80 &&
      lineWidthRatio < 0.65 &&
      !/[.!?,;]$/.test(text);

    const isBoldSubheading =
      line.isBold &&
      text.length <= 95 &&
      !/[,;]$/.test(text) &&
      !UNORDERED_BULLET_RE.test(text) &&
      !ORDERED_LIST_RE.test(text) &&
      (lineWidthRatio < 0.72 ||
        !/[.!?]$/.test(text) ||
        prevWasHeading ||
        !prev ||
        gapFromPrev >= medianLineStep * 1.05 ||
        Boolean(next && !next.isBold));

    const isH3 =
      !isH1 &&
      !isH2 &&
      !UNORDERED_BULLET_RE.test(text) &&
      !ORDERED_LIST_RE.test(text) &&
      (isBoldSubheading ||
        looksLikeStandaloneSectionTitle ||
        hasDistinctHeadingColor);

    if (isH1 || isH2 || isH3) {
      flushParagraph();
      flushList();
      blocks.push({
        id: nextId('h'),
        kind: 'heading',
        level: isH1 ? 1 : isH2 ? 2 : 3,
        text,
        lang: detectLanguage(text),
        yTop: line.yTop,
        isBold: line.isBold || looksLikeStandaloneSectionTitle,
        colorHex: line.colorHex,
      });
      prevWasHeading = true;
      continue;
    }

    prevWasHeading = false;

    // 2. List item classification
    const ulMatch = text.match(UNORDERED_BULLET_RE);
    const olMatch = !ulMatch ? text.match(ORDERED_LIST_RE) : null;

    if (ulMatch || olMatch) {
      flushParagraph();
      const ordered = Boolean(olMatch);
      const marker = ordered ? olMatch![1] : '•';
      const itemBody = (ordered ? olMatch![2] : ulMatch![2]).trim();

      if (!activeList || activeList.ordered !== ordered) {
        flushList();
        activeList = {
          id: nextId('list'),
          kind: 'list',
          ordered,
          items: [],
          yTop: line.yTop,
        };
      }
      // Preserve inline bold/italic inside list items (stripping the leading marker)
      const rawRuns = buildInlineRunsFromSpans(line.spans, dominantBodyColor);
      let stripChars = (ordered ? olMatch![1] : ulMatch![1]).length;
      const itemRuns: ReflowInlineRun[] = [];
      for (const r of rawRuns) {
        if (stripChars > 0) {
          const trimmedRun = r.text.trimStart();
          if (trimmedRun.length <= stripChars) {
            stripChars -= trimmedRun.length;
            continue;
          }
          const rest = trimmedRun.slice(stripChars).trimStart();
          stripChars = 0;
          if (rest) itemRuns.push({...r, text: rest});
        } else {
          itemRuns.push({...r});
        }
      }
      const hasRichList = itemRuns.some((r) => r.bold || r.italic || r.colorHex);

      activeList.items.push({
        id: nextId('li'),
        marker,
        text: itemBody,
        runs: hasRichList ? itemRuns : undefined,
        lang: detectLanguage(itemBody),
      });
      continue;
    }

    // Continuation line of an open list item (indented or tight gap)
    if (
      activeList &&
      activeList.items.length > 0 &&
      prev &&
      gapFromPrev <= medianLineStep * 1.32 &&
      line.xLeft >= bodyLeftX + 6
    ) {
      const lastItem = activeList.items[activeList.items.length - 1];
      lastItem.text = `${lastItem.text} ${text}`.replace(/\s+/g, ' ').trim();
      if (lastItem.runs) {
        const contRuns = buildInlineRunsFromSpans(line.spans, dominantBodyColor);
        if (contRuns.length > 0) {
          lastItem.runs = [
            ...lastItem.runs,
            {text: ' '},
            ...contRuns,
          ];
        }
      }
      continue;
    }

    // 3. Body paragraph flow
    flushList();
    if (activeParaLines.length > 0 && prev) {
      const prevWidthRatio = (prev.xRight - prev.xLeft) / bodyColWidth;
      const isLargeVerticalGap = gapFromPrev >= medianLineStep * 1.38;
      const isIndentedNewPara =
        line.xLeft - bodyLeftX >= 14 && prevWidthRatio < 0.94;
      const prevEndedShortSentence =
        prevWidthRatio < 0.72 && /[.!?।:]$/.test(prev.text.trim());

      if (isLargeVerticalGap || isIndentedNewPara || prevEndedShortSentence) {
        flushParagraph();
      }
    }
    activeParaLines.push(line);
  }

  flushParagraph();
  flushList();

  // Interleave extracted figures in exact reading order (near their related paragraph, never overlapping text)
  const allBlocks: ReflowBlock[] = [...blocks, ...attachedFigures];
  allBlocks.sort((a, b) => a.yTop - b.yTop);
  return {blocks: allBlocks, hiddenChrome};
}

/**
 * Backward-compatible helper returning only content blocks.
 */
export function buildReflowBlocks(opts: {
  pageNumber: number;
  lines: GroupedLine[];
  figures: ReflowFigureBlock[];
  pageWidth: number;
  pageHeight?: number;
  repeatedChromeSignatures?: Set<string>;
}): ReflowBlock[] {
  return buildReflowBlocksWithChrome(opts).blocks;
}

// ============================================================================
// High-Level Page Reflow Extractor (Text + Images)
// ============================================================================

interface PdfTextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName?: string;
}

export interface ReflowStructureInput {
  pageNumber: number;
  spans: ReflowRawTextSpan[];
  imageBoxes: DetectedImageBox[];
  figures: ReflowFigureBlock[];
  pageWidth: number;
  pageHeight: number;
  repeatedChromeSignatures?: Set<string>;
}

export interface ReflowStructureResult {
  reflowable: boolean;
  reasonCode?: ReflowFallbackReasonCode;
  reason?: string;
  blocks: ReflowBlock[];
  hiddenChrome: ReflowChromeItem[];
}

/**
 * Pure CPU reflow grouping, reflowability analysis, and chrome filtering.
 * Runs inside the offline Compute Web Worker in browsers (and synchronously in Node).
 */
export function computeReflowStructureFromSpans(
  input: ReflowStructureInput
): ReflowStructureResult {
  const lines = groupSpansIntoLines(input.spans, input.pageWidth);
  const analysis = analyzePageReflowability({
    lines,
    spans: input.spans,
    imageBoxes: input.imageBoxes,
    pageWidth: input.pageWidth,
    pageHeight: input.pageHeight,
  });
  const {blocks, hiddenChrome} = buildReflowBlocksWithChrome({
    pageNumber: input.pageNumber,
    lines,
    figures: input.figures,
    pageWidth: input.pageWidth,
    pageHeight: input.pageHeight,
    repeatedChromeSignatures: input.repeatedChromeSignatures,
  });
  return {
    reflowable: analysis.reflowable,
    reasonCode: analysis.reasonCode,
    reason: analysis.reason,
    blocks,
    hiddenChrome,
  };
}

export async function extractPdfPageReflow(
  page: PDFPageProxy,
  pageNumber: number,
  options?: {
    renderImages?: boolean;
    repeatedChromeSignatures?: Set<string>;
  }
): Promise<ReflowPageData> {
  const viewport = page.getViewport({scale: 1});
  const pageWidth = viewport.width;
  const pageHeight = viewport.height;

  // Fetch operator list first so PDF.js populates commonObjs font cache once
  let imageBoxes: DetectedImageBox[] = [];
  let textColorRuns: DetectedTextColorRun[] = [];
  try {
    const opListResult = await page.getOperatorList();
    imageBoxes = extractImageBoxesFromOpList(
      opListResult.fnArray,
      opListResult.argsArray,
      viewport.transform,
      pageWidth,
      pageHeight
    );
    textColorRuns = extractTextColorRunsFromOpList(
      opListResult.fnArray,
      opListResult.argsArray,
      viewport.transform,
      pageHeight
    );
  } catch {
    imageBoxes = [];
    textColorRuns = [];
  }

  const textContent = await page.getTextContent();

  const styles = (textContent.styles ?? {}) as Record<
    string,
    {fontFamily?: string; ascent?: number; descent?: number}
  >;

  // Spatial y-bucket index for O(1) span -> fill-color matching instead of O(N*M) scan
  const colorRunsByBucket = new Map<number, DetectedTextColorRun[]>();
  for (const run of textColorRuns) {
    const bucket = Math.round(run.yBaseline / 14);
    let list = colorRunsByBucket.get(bucket);
    if (!list) {
      list = [];
      colorRunsByBucket.set(bucket, list);
    }
    list.push(run);
  }

  const matchSpanColorHex = (
    x: number,
    yBaseline: number,
    str: string
  ): string | undefined => {
    if (colorRunsByBucket.size === 0) return undefined;
    const trimmed = str.trim();
    const baseBucket = Math.round(yBaseline / 14);
    let bestHex: string | undefined;
    let bestScore = Infinity;
    for (let b = baseBucket - 1; b <= baseBucket + 1; b++) {
      const candidates = colorRunsByBucket.get(b);
      if (!candidates) continue;
      for (const run of candidates) {
        const dy = Math.abs(run.yBaseline - yBaseline);
        if (dy > 14) continue;
        const dx = Math.abs(run.x - x);
        const textBonus =
          trimmed &&
          run.text &&
          (run.text.includes(trimmed) || trimmed.includes(run.text))
            ? -35
            : 0;
        const score = dy * 4 + dx * 0.4 + textBonus;
        if (score < bestScore) {
          bestScore = score;
          bestHex = run.colorHex;
        }
      }
    }
    return bestHex;
  };

  const commonObjs = (
    page as unknown as {
      commonObjs?: {
        has?: (id: string) => boolean;
        get?: (
          id: string
        ) => {name?: string; bold?: boolean; black?: boolean; italic?: boolean};
      };
    }
  ).commonObjs;

  const spans: ReflowRawTextSpan[] = [];
  let flattenedText = '';
  const vpTx: [number, number, number, number, number, number] = [
    viewport.transform[0],
    viewport.transform[1],
    viewport.transform[2],
    viewport.transform[3],
    viewport.transform[4],
    viewport.transform[5],
  ];

  for (const rawItem of textContent.items) {
    const item = rawItem as PdfTextItemLike;
    if (!item.str) continue;
    const tx = multiplyMatrix(vpTx, [
      item.transform[0],
      item.transform[1],
      item.transform[2],
      item.transform[3],
      item.transform[4],
      item.transform[5],
    ]);
    const fontSize = Math.max(4, Math.hypot(tx[2], tx[3]));
    const rotationDeg = Math.abs((Math.atan2(tx[1], tx[0]) * 180) / Math.PI);
    const width = Math.max(0, item.width);
    const height = Math.max(fontSize, item.height || fontSize);
    const x = tx[4];
    const yBaseline = tx[5];
    const yTop = yBaseline - fontSize * 0.88;

    const fontName = item.fontName ?? '';
    const styleFamily = styles[fontName]?.fontFamily ?? '';
    let fontObj:
      | {
          name?: string;
          bold?: boolean;
          black?: boolean;
          italic?: boolean;
          weight?: number;
        }
      | undefined;
    try {
      if (fontName && commonObjs?.has?.(fontName)) {
        fontObj = commonObjs.get?.(fontName);
      }
    } catch {
      fontObj = undefined;
    }

    const combinedFont = `${fontName} ${fontObj?.name ?? ''} ${styleFamily}`;
    const isBold = Boolean(
      fontObj?.bold ||
        fontObj?.black ||
        (typeof fontObj?.weight === 'number' && fontObj.weight >= 600) ||
        /(bold|black|heavy|semibold|demi|medi|cmbx|\b[bB]d\b)/i.test(combinedFont)
    );
    const isItalic = Boolean(
      fontObj?.italic || /(italic|oblique|\bIt\b)/i.test(combinedFont)
    );
    const colorHex = matchSpanColorHex(x, yBaseline, item.str);

    const start = flattenedText.length;
    flattenedText += item.str;
    const end = flattenedText.length;
    if (!item.str.endsWith(' ')) flattenedText += ' ';

    spans.push({
      str: item.str,
      x,
      yTop,
      width,
      height,
      fontSize,
      fontName: combinedFont,
      isBold,
      isItalic,
      colorHex,
      rotationDeg,
      pageCharStart: start,
      pageCharEnd: end,
    });
  }

  // Render cropped PNGs for detected images in browser environments (skip full-page scans)
  const figures: ReflowFigureBlock[] = [];
  const pageArea = Math.max(1, pageWidth * pageHeight);
  const contentBoxes = imageBoxes.filter(
    (b) => (b.w * b.h) / pageArea < 0.85
  );

  let renderedCanvas: HTMLCanvasElement | null = null;
  const renderScale = 1.75;
  if (
    contentBoxes.length > 0 &&
    options?.renderImages !== false &&
    typeof document !== 'undefined'
  ) {
    try {
      const renderVp = page.getViewport({scale: renderScale});
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const task = page.render({
          canvas,
          canvasContext: ctx,
          viewport: renderVp,
        });
        await task.promise;
        renderedCanvas = canvas;
      }
    } catch {
      renderedCanvas = null;
    }
  }

  contentBoxes.forEach((box, idx) => {
    let dataUrl = '';
    let natW = Math.max(1, Math.round(box.w * renderScale));
    let natH = Math.max(1, Math.round(box.h * renderScale));

    if (renderedCanvas) {
      const sx = Math.max(0, Math.floor(box.x * renderScale));
      const sy = Math.max(0, Math.floor(box.y * renderScale));
      const sw = Math.min(
        renderedCanvas.width - sx,
        Math.max(1, Math.ceil(box.w * renderScale))
      );
      const sh = Math.min(
        renderedCanvas.height - sy,
        Math.max(1, Math.ceil(box.h * renderScale))
      );
      if (sw > 4 && sh > 4) {
        const crop = document.createElement('canvas');
        crop.width = sw;
        crop.height = sh;
        const cctx = crop.getContext('2d');
        if (cctx) {
          cctx.drawImage(renderedCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
          dataUrl = crop.toDataURL('image/png');
          natW = sw;
          natH = sh;
        }
        crop.width = 0;
        crop.height = 0;
      }
    }

    figures.push({
      id: `p${pageNumber}-fig-${idx}`,
      kind: 'figure',
      dataUrl,
      naturalWidth: natW,
      naturalHeight: natH,
      sourceRect: {...box},
      yTop: box.y,
    });
  });

  if (renderedCanvas) {
    renderedCanvas.width = 0;
    renderedCanvas.height = 0;
    renderedCanvas = null;
  }

  // Offload pure CPU reflow structure grouping to Web Worker for dense pages in browser
  const structureInput: ReflowStructureInput = {
    pageNumber,
    spans,
    imageBoxes,
    figures,
    pageWidth,
    pageHeight,
    repeatedChromeSignatures: options?.repeatedChromeSignatures,
  };
  const structure =
    spans.length >= 24
      ? (await computeReflowStructureInWorker(structureInput)) ??
        computeReflowStructureFromSpans(structureInput)
      : computeReflowStructureFromSpans(structureInput);

  const charCount = flattenedText.replace(/\s+/g, '').length;

  return {
    pageNumber,
    pageWidth,
    pageHeight,
    reflowable: structure.reflowable,
    reasonCode: structure.reasonCode,
    reason: structure.reason,
    blocks: structure.blocks,
    hiddenChrome: structure.hiddenChrome,
    spans,
    flattenedText,
    imageCount: figures.length,
    charCount,
  };
}

// ============================================================================
// Bidirectional Highlight Sync (Notebook Reflow <-> Original PDF QuadPoints)
// ============================================================================

/**
 * Projects existing PDF highlights / underlines / strikethroughs onto a reflow
 * text string so annotations created in Original PDF view appear immediately
 * in Notebook Reflow view (and vice versa).
 */
export function segmentTextWithAnnotations(
  text: string,
  pageMarkups: PdfAnnotation[]
): HighlightedTextSegment[] {
  if (!text || pageMarkups.length === 0) return [{text}];

  const lowerText = text.toLowerCase();
  type MatchRange = {start: number; end: number; ann: PdfAnnotation};
  const ranges: MatchRange[] = [];

  for (const ann of pageMarkups) {
    if (
      ann.tool !== 'highlight' &&
      ann.tool !== 'underline' &&
      ann.tool !== 'strikethrough'
    ) {
      continue;
    }
    const needle = (ann.selectedText ?? '').replace(/\s+/g, ' ').trim();
    if (needle.length < 2) continue;

    const lowerNeedle = needle.toLowerCase();
    let idx = lowerText.indexOf(lowerNeedle);
    if (idx !== -1) {
      ranges.push({start: idx, end: idx + lowerNeedle.length, ann});
      continue;
    }

    // Fallback: match when selection spans across block boundary (match longest prefix/suffix >= 8 chars)
    if (lowerNeedle.length >= 10) {
      const prefix = lowerNeedle.slice(0, Math.min(24, lowerNeedle.length));
      idx = lowerText.indexOf(prefix);
      if (idx !== -1) {
        let len = prefix.length;
        while (
          idx + len < lowerText.length &&
          len < lowerNeedle.length &&
          lowerText[idx + len] === lowerNeedle[len]
        ) {
          len++;
        }
        ranges.push({start: idx, end: idx + len, ann});
      }
    }
  }

  if (ranges.length === 0) return [{text}];

  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  // Deduplicate overlapping ranges cleanly (earlier/longer wins)
  const cleanRanges: MatchRange[] = [];
  for (const r of ranges) {
    const prev = cleanRanges[cleanRanges.length - 1];
    if (!prev || r.start >= prev.end) {
      cleanRanges.push(r);
    }
  }

  const segments: HighlightedTextSegment[] = [];
  let cursor = 0;
  for (const r of cleanRanges) {
    if (r.start > cursor) {
      segments.push({text: text.slice(cursor, r.start)});
    }
    segments.push({text: text.slice(r.start, r.end), annotation: r.ann});
    cursor = r.end;
  }
  if (cursor < text.length) {
    segments.push({text: text.slice(cursor)});
  }
  return segments;
}

/**
 * Maps a text selection made inside Notebook Reflow View back to exact PDF
 * page coordinates (`pdfQuads`, normalized `rects`, and `bounds`) so the
 * resulting annotation renders at the exact words in Original PDF view AND
 * saves as standard ISO 32000-1 /QuadPoints!
 */
export function mapSelectionTextToPdfQuads(
  pageData: ReflowPageData,
  selectedText: string,
  viewportScale1: PageViewport
): {
  pdfQuads: PdfQuad[];
  rects: NormalizedRect[];
  bounds: {x: number; y: number; w: number; h: number};
} {
  const cleanNeedle = selectedText.replace(/\s+/g, ' ').trim();
  const pageW = Math.max(1, pageData.pageWidth);
  const pageH = Math.max(1, pageData.pageHeight);

  if (!cleanNeedle || pageData.spans.length === 0) {
    return {
      pdfQuads: [],
      rects: [],
      bounds: {x: 0.1, y: 0.1, w: 0.3, h: 0.03},
    };
  }

  // Build normalized haystack + map each normalized char index back to a span index
  let haystack = '';
  const charToSpan: number[] = [];
  for (let sIdx = 0; sIdx < pageData.spans.length; sIdx++) {
    const part = pageData.spans[sIdx].str.replace(/\s+/g, ' ').trim();
    if (!part) continue;
    if (haystack.length > 0) {
      haystack += ' ';
      charToSpan.push(sIdx);
    }
    for (let c = 0; c < part.length; c++) {
      haystack += part[c];
      charToSpan.push(sIdx);
    }
  }

  const lowerHay = haystack.toLowerCase();
  const lowerNeedle = cleanNeedle.toLowerCase();
  let matchStart = lowerHay.indexOf(lowerNeedle);
  let matchLen = lowerNeedle.length;

  // Fallback for selections that slightly differ in punctuation/hyphenation
  if (matchStart === -1 && lowerNeedle.length > 10) {
    const tokens = lowerNeedle.split(' ').filter((w) => w.length >= 3);
    if (tokens.length > 0) {
      const probe = tokens.slice(0, Math.min(3, tokens.length)).join(' ');
      const idx = lowerHay.indexOf(probe);
      if (idx !== -1) {
        matchStart = idx;
        matchLen = Math.min(lowerNeedle.length, lowerHay.length - idx);
      }
    }
  }

  if (matchStart === -1) {
    return {
      pdfQuads: [],
      rects: [],
      bounds: {x: 0.1, y: 0.1, w: 0.3, h: 0.03},
    };
  }

  const matchedSpanIndices = new Set<number>();
  for (let i = matchStart; i < Math.min(charToSpan.length, matchStart + matchLen); i++) {
    matchedSpanIndices.add(charToSpan[i]);
  }

  const rawRects: ViewportRect[] = [];
  for (const sIdx of matchedSpanIndices) {
    const sp = pageData.spans[sIdx];
    const w = Math.max(sp.width, sp.str.length * sp.fontSize * 0.45);
    const h = Math.max(sp.height, sp.fontSize * 1.05);
    rawRects.push({x: sp.x, y: sp.yTop, w, h});
  }

  const mergedLines = mergeSelectionRectsByLine(rawRects, pageW, pageH);
  const pdfQuads = mergedLines.map((r) =>
    viewportRectToPdfQuad(r, viewportScale1)
  );
  const rects: NormalizedRect[] = mergedLines.map((r) => ({
    x: r.x / pageW,
    y: r.y / pageH,
    w: r.w / pageW,
    h: r.h / pageH,
  }));
  const bounds = computeNormalizedBounds(mergedLines, pageW, pageH);

  return {pdfQuads, rects, bounds};
}
