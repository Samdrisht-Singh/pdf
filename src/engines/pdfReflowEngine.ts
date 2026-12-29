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
  StructuredTableCell,
  StructuredTableData,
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
  moveTo: 13,
  lineTo: 14,
  curveTo: 15,
  curveTo2: 16,
  curveTo3: 17,
  closePath: 18,
  rectangle: 19,
  stroke: 20,
  closeStroke: 21,
  fill: 22,
  eoFill: 23,
  fillStroke: 24,
  eoFillStroke: 25,
  closeFillStroke: 26,
  closeEOFillStroke: 27,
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
  constructPath: 91,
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
  isDiagram?: boolean;
  yTop: number;
}

export interface ReflowTableBlock {
  id: string;
  kind: 'table';
  table: StructuredTableData;
  sourceRect: {x: number; y: number; w: number; h: number};
  /** 0..1 confidence score for structured grid detection */
  confidence: number;
  /** Sharp cropped fallback PNG of the table region */
  fallbackImageDataUrl?: string;
  fallbackNaturalWidth?: number;
  fallbackNaturalHeight?: number;
  caption?: string;
  yTop: number;
}

export type ReflowBlock =
  | ReflowHeadingBlock
  | ReflowParagraphBlock
  | ReflowListBlock
  | ReflowFigureBlock
  | ReflowTableBlock;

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
  const clampedZoom = Math.max(0.25, Math.min(10.0, zoomFactor));
  // Keep unitPx an exact integer so CSS repeating-linear-gradient never drifts sub-pixel over 50+ lines
  const unitPx = Math.max(10, Math.min(320, Math.round(clampedBase * clampedZoom)));

  const baseSheetW = overrides?.pageWidthPx
    ? Math.max(560, Math.min(1120, Math.round(overrides.pageWidthPx)))
    : 820;
  const isPhone = containerWidthPx < 640;
  const scaledSheetW = Math.round(baseSheetW * clampedZoom);
  const maxSheetW = isPhone
    ? Math.max(260, containerWidthPx - 16)
    : clampedZoom > 1.0
      ? Math.max(480, scaledSheetW)
      : Math.min(
          Math.max(280, containerWidthPx - 48),
          Math.round(baseSheetW * Math.max(0.25, clampedZoom))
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

interface VectorHSegment {
  x1: number;
  x2: number;
  y: number;
}

interface VectorVSegment {
  x: number;
  y1: number;
  y2: number;
}

interface VectorShapeBox {
  x: number;
  y: number;
  w: number;
  h: number;
  hasCurve: boolean;
  isDiagonal: boolean;
  hasStroke: boolean;
  hasFill: boolean;
}

interface ExtractedVectorGeometry {
  hSegments: VectorHSegment[];
  vSegments: VectorVSegment[];
  shapes: VectorShapeBox[];
}

function isRectInsideAny(
  rect: {x: number; y: number; w: number; h: number},
  boxes: Array<{x: number; y: number; w: number; h: number}>,
  pad = 4
): boolean {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return boxes.some(
    (b) =>
      cx >= b.x - pad &&
      cx <= b.x + b.w + pad &&
      cy >= b.y - pad &&
      cy <= b.y + b.h + pad
  );
}

function extractVectorGeometryFromOpList(
  fnArray: number[],
  argsArray: unknown[],
  viewportTransform: number[],
  pageWidth: number,
  pageHeight: number
): ExtractedVectorGeometry {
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
  const hSegments: VectorHSegment[] = [];
  const vSegments: VectorVSegment[] = [];
  const shapes: VectorShapeBox[] = [];

  const pushLinePts = (ax: number, ay: number, bx: number, by: number) => {
    const combined = multiplyMatrix(vpMatrix, ctm);
    const [tx1, ty1] = applyPoint(combined, ax, ay);
    const [tx2, ty2] = applyPoint(combined, bx, by);
    const dx = Math.abs(tx2 - tx1);
    const dy = Math.abs(ty2 - ty1);
    if (dy <= 1.8 && dx >= 8) {
      hSegments.push({
        x1: Math.max(0, Math.min(tx1, tx2)),
        x2: Math.min(pageWidth, Math.max(tx1, tx2)),
        y: (ty1 + ty2) / 2,
      });
    } else if (dx <= 1.8 && dy >= 8) {
      vSegments.push({
        x: (tx1 + tx2) / 2,
        y1: Math.max(0, Math.min(ty1, ty2)),
        y2: Math.min(pageHeight, Math.max(ty1, ty2)),
      });
    } else if (dx > 2.5 && dy > 2.5) {
      shapes.push({
        x: Math.max(0, Math.min(tx1, tx2)),
        y: Math.max(0, Math.min(ty1, ty2)),
        w: dx,
        h: dy,
        hasCurve: false,
        isDiagonal: true,
        hasStroke: true,
        hasFill: false,
      });
    }
  };

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i] as unknown[] | undefined;

    if (fn === PDF_OPS.save) {
      stack.push([...ctm]);
    } else if (fn === PDF_OPS.restore) {
      const prev = stack.pop();
      if (prev) ctm = prev;
    } else if (fn === PDF_OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = multiplyMatrix(ctm, [
        Number(args[0]),
        Number(args[1]),
        Number(args[2]),
        Number(args[3]),
        Number(args[4]),
        Number(args[5]),
      ]);
    } else if (fn === PDF_OPS.constructPath && Array.isArray(args)) {
      const paintOp = Number(args[0] ?? 0);
      if (paintOp === 29 || paintOp === 30) continue; // ignore clip paths
      const hasStroke =
        paintOp === PDF_OPS.stroke ||
        paintOp === PDF_OPS.closeStroke ||
        paintOp === PDF_OPS.fillStroke ||
        paintOp === PDF_OPS.eoFillStroke ||
        paintOp === PDF_OPS.closeFillStroke ||
        paintOp === PDF_OPS.closeEOFillStroke;
      const hasFill =
        paintOp === PDF_OPS.fill ||
        paintOp === PDF_OPS.eoFill ||
        paintOp === PDF_OPS.fillStroke ||
        paintOp === PDF_OPS.eoFillStroke ||
        paintOp === PDF_OPS.closeFillStroke ||
        paintOp === PDF_OPS.closeEOFillStroke;

      const opsBufWrap = args[1] as Array<ArrayLike<number>> | undefined;
      const opsArr = Array.isArray(opsBufWrap) ? opsBufWrap[0] : undefined;
      let subCurX = 0;
      let subCurY = 0;
      let subStartX = 0;
      let subStartY = 0;
      let hasCurve = false;

      if (opsArr && typeof opsArr.length === 'number') {
        let p = 0;
        let lineCount = 0;
        while (p < opsArr.length) {
          const code = opsArr[p++];
          if (code === 0) {
            // moveTo
            subCurX = Number(opsArr[p++] ?? 0);
            subCurY = Number(opsArr[p++] ?? 0);
            subStartX = subCurX;
            subStartY = subCurY;
          } else if (code === 1) {
            // lineTo
            const nx = Number(opsArr[p++] ?? 0);
            const ny = Number(opsArr[p++] ?? 0);
            pushLinePts(subCurX, subCurY, nx, ny);
            subCurX = nx;
            subCurY = ny;
            lineCount++;
          } else if (code === 2) {
            // curveTo
            p += 4;
            subCurX = Number(opsArr[p++] ?? 0);
            subCurY = Number(opsArr[p++] ?? 0);
            hasCurve = true;
          } else if (code === 3) {
            // curveTo2
            p += 2;
            subCurX = Number(opsArr[p++] ?? 0);
            subCurY = Number(opsArr[p++] ?? 0);
            hasCurve = true;
          } else if (code === 4) {
            // closePath
            if (lineCount > 0 && (Math.abs(subCurX - subStartX) > 1 || Math.abs(subCurY - subStartY) > 1)) {
              pushLinePts(subCurX, subCurY, subStartX, subStartY);
            }
            subCurX = subStartX;
            subCurY = subStartY;
          } else {
            break;
          }
        }
      }

      const bboxRaw = args[2] as ArrayLike<number> | undefined;
      if (bboxRaw && typeof bboxRaw.length === 'number' && bboxRaw.length >= 4) {
        const minX = Number(bboxRaw[0]);
        const minY = Number(bboxRaw[1]);
        const maxX = Number(bboxRaw[2]);
        const maxY = Number(bboxRaw[3]);
        const combined = multiplyMatrix(vpMatrix, ctm);
        const corners = [
          applyPoint(combined, minX, minY),
          applyPoint(combined, maxX, minY),
          applyPoint(combined, minX, maxY),
          applyPoint(combined, maxX, maxY),
        ];
        const rx = Math.max(0, Math.min(...corners.map((c) => c[0])));
        const ry = Math.max(0, Math.min(...corners.map((c) => c[1])));
        const rx2 = Math.min(pageWidth, Math.max(...corners.map((c) => c[0])));
        const ry2 = Math.min(pageHeight, Math.max(...corners.map((c) => c[1])));
        const rw = rx2 - rx;
        const rh = ry2 - ry;
        if (rw >= 8 && rh >= 8) {
          shapes.push({
            x: rx,
            y: ry,
            w: rw,
            h: rh,
            hasCurve,
            isDiagonal: false,
            hasStroke,
            hasFill,
          });
        }
      }
    }
  }

  return {hSegments, vSegments, shapes};
}

function dedupeSortedTracks(vals: number[], tol = 4): number[] {
  if (vals.length === 0) return [];
  const sorted = vals.slice().sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const last = clusters[clusters.length - 1];
    if (sorted[i] - last[last.length - 1] <= tol) {
      last.push(sorted[i]);
    } else {
      clusters.push([sorted[i]]);
    }
  }
  return clusters.map((c) => c.reduce((s, v) => s + v, 0) / c.length);
}

export function detectRuledTablesAndDiagrams(opts: {
  pageNumber: number;
  geometry: ExtractedVectorGeometry;
  spans: ReflowRawTextSpan[];
  rasterBoxes: DetectedImageBox[];
  pageWidth: number;
  pageHeight: number;
}): {
  tables: ReflowTableBlock[];
  diagramBoxes: DetectedImageBox[];
} {
  const {pageNumber, geometry, spans, rasterBoxes, pageWidth, pageHeight} = opts;
  const {hSegments, vSegments, shapes} = geometry;

  // 1. Cluster intersecting horizontal & vertical ruling segments into ruled table grids
  const allSegs: Array<
    | {kind: 'h'; x1: number; x2: number; y: number}
    | {kind: 'v'; x: number; y1: number; y2: number}
  > = [
    ...hSegments.filter((h) => h.x2 - h.x1 >= 24).map((h) => ({kind: 'h' as const, ...h})),
    ...vSegments.filter((v) => v.y2 - v.y1 >= 14).map((v) => ({kind: 'v' as const, ...v})),
  ];

  const segsTouch = (a: (typeof allSegs)[number], b: (typeof allSegs)[number]): boolean => {
    const pad = 6;
    const ax1 = a.kind === 'h' ? a.x1 : a.x;
    const ax2 = a.kind === 'h' ? a.x2 : a.x;
    const ay1 = a.kind === 'h' ? a.y : a.y1;
    const ay2 = a.kind === 'h' ? a.y : a.y2;

    const bx1 = b.kind === 'h' ? b.x1 : b.x;
    const bx2 = b.kind === 'h' ? b.x2 : b.x;
    const by1 = b.kind === 'h' ? b.y : b.y1;
    const by2 = b.kind === 'h' ? b.y : b.y2;

    return ax1 <= bx2 + pad && ax2 + pad >= bx1 && ay1 <= by2 + pad && ay2 + pad >= by1;
  };

  const visited = new Uint8Array(allSegs.length);
  const tables: ReflowTableBlock[] = [];
  const usedTableBoxes: Array<{x: number; y: number; w: number; h: number}> = [];
  const rejectedDiagramBoxes: DetectedImageBox[] = [];

  const computeUnionCoverage = (
    intervals: Array<[number, number]>,
    spanStart: number,
    spanEnd: number
  ): number => {
    const total = Math.max(1, spanEnd - spanStart);
    const clipped = intervals
      .map(([a, b]): [number, number] => [Math.max(spanStart, a), Math.min(spanEnd, b)])
      .filter(([a, b]) => b > a)
      .sort((a, b) => a[0] - b[0]);
    if (clipped.length === 0) return 0;
    let coveredLen = 0;
    let curA = clipped[0][0];
    let curB = clipped[0][1];
    for (let k = 1; k < clipped.length; k++) {
      if (clipped[k][0] <= curB + 2) {
        curB = Math.max(curB, clipped[k][1]);
      } else {
        coveredLen += curB - curA;
        curA = clipped[k][0];
        curB = clipped[k][1];
      }
    }
    coveredLen += curB - curA;
    return coveredLen / total;
  };

  for (let i = 0; i < allSegs.length; i++) {
    if (visited[i]) continue;
    const queue = [i];
    visited[i] = 1;
    const compH: VectorHSegment[] = [];
    const compV: VectorVSegment[] = [];

    while (queue.length > 0) {
      const idx = queue.pop()!;
      const cur = allSegs[idx];
      if (cur.kind === 'h') compH.push(cur);
      else compV.push(cur);
      for (let j = 0; j < allSegs.length; j++) {
        if (!visited[j] && segsTouch(cur, allSegs[j])) {
          visited[j] = 1;
          queue.push(j);
        }
      }
    }

    if (compH.length < 3 || compV.length < 2) continue;

    const xTracks = dedupeSortedTracks(compV.map((v) => v.x), 4);
    const yTracks = dedupeSortedTracks(compH.map((h) => h.y), 4);
    if (xTracks.length < 3 || yTracks.length < 3) continue; // at least 2 cols x 2 rows

    const minX = xTracks[0];
    const maxX = xTracks[xTracks.length - 1];
    const minY = yTracks[0];
    const maxY = yTracks[yTracks.length - 1];
    const tw = maxX - minX;
    const th = maxY - minY;
    if (tw < 80 || th < 32) continue;
    // Ignore giant outer page frames / decorative borders enclosing the body text
    const isPageFrameSized = tw > pageWidth * 0.85 && th > pageHeight * 0.72;
    if (isPageFrameSized && compH.length <= 5 && xTracks.length <= 4) continue;

    // Distinguish true ruled grid tables from vector flowcharts / diagrams:
    // A real table has continuous outer top/bottom (or full-width internal) rules and
    // shared grid walls, NOT detached filled node boxes separated by whitespace gaps
    // and mid-edge connector lines / curves.
    const topCov = computeUnionCoverage(
      compH.filter((h) => Math.abs(h.y - minY) <= 4.5).map((h) => [h.x1, h.x2]),
      minX,
      maxX
    );
    const bottomCov = computeUnionCoverage(
      compH.filter((h) => Math.abs(h.y - maxY) <= 4.5).map((h) => [h.x1, h.x2]),
      minX,
      maxX
    );
    const leftCov = computeUnionCoverage(
      compV.filter((v) => Math.abs(v.x - minX) <= 4.5).map((v) => [v.y1, v.y2]),
      minY,
      maxY
    );
    const rightCov = computeUnionCoverage(
      compV.filter((v) => Math.abs(v.x - maxX) <= 4.5).map((v) => [v.y1, v.y2]),
      minY,
      maxY
    );
    const fullHRows = yTracks.filter(
      (yt) =>
        computeUnionCoverage(
          compH.filter((h) => Math.abs(h.y - yt) <= 4.5).map((h) => [h.x1, h.x2]),
          minX,
          maxX
        ) >= 0.85
    ).length;

    const compShapes = shapes.filter((sh) => {
      const cx = sh.x + sh.w / 2;
      const cy = sh.y + sh.h / 2;
      return cx >= minX - 6 && cx <= maxX + 6 && cy >= minY - 6 && cy <= maxY + 6;
    });
    const hasCurveInComp = compShapes.some((s) => s.hasCurve || s.isDiagonal);
    const filledNodeCount = compShapes.filter((s) => s.hasFill && s.hasStroke && s.w >= 30 && s.h >= 20).length;

    const outerLooksComplete =
      topCov >= 0.82 && bottomCov >= 0.82 && leftCov >= 0.78 && rightCov >= 0.78;
    const looksLikeFlowDiagram =
      !outerLooksComplete ||
      fullHRows < 2 ||
      (hasCurveInComp && filledNodeCount >= 2) ||
      (filledNodeCount >= 3 && !outerLooksComplete);

    if (looksLikeFlowDiagram) {
      if (tw >= 64 && th >= 42) {
        const pad = 6;
        const rx = Math.max(0, minX - pad);
        const ry = Math.max(0, minY - pad);
        rejectedDiagramBoxes.push({
          x: rx,
          y: ry,
          w: Math.min(pageWidth - rx, tw + pad * 2),
          h: Math.min(pageHeight - ry, th + pad * 2),
        });
      }
      continue;
    }

    const insideSpans = spans.filter((sp) => {
      const cx = sp.x + sp.width / 2;
      const cy = sp.yTop + sp.height / 2;
      return cx >= minX - 4 && cx <= maxX + 4 && cy >= minY - 4 && cy <= maxY + 4;
    });
    if (insideSpans.length < 2) continue;

    const rowCount = yTracks.length - 1;
    const colCount = xTracks.length - 1;

    // Wall existence helpers (to accurately preserve colSpan / rowSpan merged cells)
    const hasRightWall = (r: number, c: number): boolean => {
      if (c >= colCount - 1) return true;
      const vx = xTracks[c + 1];
      const ry1 = yTracks[r];
      const ry2 = yTracks[r + 1];
      const needLen = Math.max(4, (ry2 - ry1) * 0.55);
      return compV.some(
        (v) =>
          Math.abs(v.x - vx) <= 4.5 &&
          Math.max(0, Math.min(v.y2, ry2) - Math.max(v.y1, ry1)) >= needLen
      );
    };

    const hasBottomWall = (r: number, c: number): boolean => {
      if (r >= rowCount - 1) return true;
      const hy = yTracks[r + 1];
      const cx1 = xTracks[c];
      const cx2 = xTracks[c + 1];
      const needLen = Math.max(4, (cx2 - cx1) * 0.55);
      return compH.some(
        (h) =>
          Math.abs(h.y - hy) <= 4.5 &&
          Math.max(0, Math.min(h.x2, cx2) - Math.max(h.x1, cx1)) >= needLen
      );
    };

    const cells: StructuredTableCell[][] = Array.from({length: rowCount}, () =>
      Array.from({length: colCount}, () => ({text: ''}))
    );
    const covered = Array.from({length: rowCount}, () => new Uint8Array(colCount));

    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < colCount; c++) {
        if (covered[r][c]) continue;
        let colSpan = 1;
        while (c + colSpan < colCount && !covered[r][c + colSpan] && !hasRightWall(r, c + colSpan - 1)) {
          colSpan++;
        }
        let rowSpan = 1;
        while (r + rowSpan < rowCount) {
          let allOpen = true;
          for (let cc = c; cc < c + colSpan; cc++) {
            if (covered[r + rowSpan][cc] || hasBottomWall(r + rowSpan - 1, cc)) {
              allOpen = false;
              break;
            }
          }
          if (!allOpen) break;
          rowSpan++;
        }

        const anchorId = `${r},${c}`;
        for (let rr = r; rr < r + rowSpan; rr++) {
          for (let cc = c; cc < c + colSpan; cc++) {
            covered[rr][cc] = 1;
            if (rr !== r || cc !== c) {
              cells[rr][cc] = {text: '', mergedInto: anchorId};
            }
          }
        }

        const cellX1 = xTracks[c];
        const cellX2 = xTracks[c + colSpan];
        const cellY1 = yTracks[r];
        const cellY2 = yTracks[r + rowSpan];
        const cellSpans = insideSpans
          .filter((sp) => {
            const cx = sp.x + Math.min(sp.width, 16) * 0.4;
            const cy = sp.yTop + sp.height * 0.5;
            return cx >= cellX1 - 3 && cx <= cellX2 + 3 && cy >= cellY1 - 3 && cy <= cellY2 + 3;
          })
          .sort((a, b) => (Math.abs(a.yTop - b.yTop) <= 4 ? a.x - b.x : a.yTop - b.yTop));

        // Preserve vertical line breaks inside a table cell instead of flattening prose into one line
        const cellLineBuckets: ReflowRawTextSpan[][] = [];
        for (const sp of cellSpans) {
          const prevBucket = cellLineBuckets[cellLineBuckets.length - 1];
          if (prevBucket && Math.abs(sp.yTop - prevBucket[0].yTop) <= Math.max(3.5, sp.fontSize * 0.55)) {
            prevBucket.push(sp);
          } else {
            cellLineBuckets.push([sp]);
          }
        }
        const cellLines = cellLineBuckets
          .map((bucket) =>
            bucket
              .slice()
              .sort((a, b) => a.x - b.x)
              .map((sp) => sp.str)
              .join(' ')
              .replace(/\s+/g, ' ')
              .trim()
          )
          .filter((ln) => ln.length > 0 && !WATERMARK_OR_EXPORTER_RE.test(ln));
        const text = cellLines.join('\n').trim();
        const isCellBold =
          cellSpans.length > 0 &&
          cellSpans.filter((s) => s.isBold).length >= Math.ceil(cellSpans.length * 0.6);

        cells[r][c] = {
          text,
          ...(isCellBold ? {bold: true} : {}),
          ...(colSpan > 1 ? {colSpan} : {}),
          ...(rowSpan > 1 ? {rowSpan} : {}),
        };
      }
    }

    // Reject false tables created by page borders / header-footer dividers around normal prose
    const activeCells = cells.flat().filter((cell) => !cell.mergedInto);
    const populatedCells = activeCells.filter((cell) => cell.text.length > 0);
    const totalChars = populatedCells.reduce((sum, cell) => sum + cell.text.length, 0);
    const maxCellChars = populatedCells.reduce((mx, cell) => Math.max(mx, cell.text.length), 0);
    const maxCellLines = populatedCells.reduce(
      (mx, cell) => Math.max(mx, cell.text.split('\n').length),
      0
    );
    const numberedHeadingMatches = populatedCells.reduce((mx, cell) => {
      const m = cell.text.match(/\b\d+\.\d+\s+[A-Z]/g);
      return Math.max(mx, m ? m.length : 0);
    }, 0);
    const nonEmptyCols = Array.from({length: colCount}, (_, c) =>
      cells.some((row) => !row[c].mergedInto && row[c].text.length > 0)
    ).filter(Boolean).length;
    const fillRatio = populatedCells.length / (activeCells.length || 1);
    const singleCellDominates =
      totalChars >= 260 && maxCellChars / Math.max(1, totalChars) >= 0.72;
    const looksLikeProseBox =
      nonEmptyCols < 2 ||
      (isPageFrameSized && (maxCellChars > 260 || maxCellLines >= 6 || fillRatio < 0.45)) ||
      (singleCellDominates && (maxCellLines >= 5 || maxCellChars > 320)) ||
      (numberedHeadingMatches >= 2 && maxCellChars > 220) ||
      (fillRatio < 0.3 && maxCellChars > 180);

    if (looksLikeProseBox) {
      continue;
    }

    const totalColW = Math.max(1, maxX - minX);
    const colWidths = Array.from(
      {length: colCount},
      (_, c) => Number(((xTracks[c + 1] - xTracks[c]) / totalColW).toFixed(4))
    );
    const firstRowHasBold = cells[0].some((cell) => !cell.mergedInto && cell.bold);
    const hasHeaderRow = firstRowHasBold || rowCount >= 3;

    const confidence = Number(Math.min(0.98, Math.max(0.55, 0.72 + fillRatio * 0.25)).toFixed(2));

    const sourceRect = {
      x: Math.max(0, minX - 2),
      y: Math.max(0, minY - 2),
      w: Math.min(pageWidth - Math.max(0, minX - 2), tw + 4),
      h: Math.min(pageHeight - Math.max(0, minY - 2), th + 4),
    };
    usedTableBoxes.push(sourceRect);

    tables.push({
      id: `p${pageNumber}-tbl-${tables.length}`,
      kind: 'table',
      table: {
        id: `reflow-tbl-p${pageNumber}-${tables.length}`,
        rows: cells,
        hasHeaderRow,
        colWidths,
        borderStyle: 'all',
      },
      sourceRect,
      confidence,
      yTop: minY,
    });
  }

  // 2. Detect vector diagram / flow chart regions OUTSIDE detected tables
  const diagramShapes = shapes.filter((sh) => {
    if (isRectInsideAny(sh, usedTableBoxes, 6)) return false;
    // Ignore tiny lines/ticks or giant page borders
    if (sh.w < 10 && sh.h < 10) return false;
    if (sh.h <= 4 && !sh.isDiagonal && !sh.hasCurve) return false;
    if (sh.w > pageWidth * 0.88 && sh.h > pageHeight * 0.88) return false;
    return true;
  });

  // Also include non-table diagonal/vector connector segments as diagram primitives
  const shapeBuckets: Array<{x: number; y: number; w: number; h: number; count: number; rich: boolean}> =
    diagramShapes.map((s) => ({
      x: s.x,
      y: s.y,
      w: s.w,
      h: s.h,
      count: 1,
      rich: s.hasCurve || s.isDiagonal || (s.hasFill && s.hasStroke),
    }));

  const diagMerged: typeof shapeBuckets = [];
  const sortedBuckets = shapeBuckets.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  for (const item of sortedBuckets) {
    let absorbed = false;
    const pad = 26;
    for (let i = 0; i < diagMerged.length; i++) {
      const cur = diagMerged[i];
      const overlaps =
        item.x <= cur.x + cur.w + pad &&
        item.x + item.w + pad >= cur.x &&
        item.y <= cur.y + cur.h + pad &&
        item.y + item.h + pad >= cur.y;
      if (overlaps) {
        const minX = Math.min(cur.x, item.x);
        const minY = Math.min(cur.y, item.y);
        const maxX = Math.max(cur.x + cur.w, item.x + item.w);
        const maxY = Math.max(cur.y + cur.h, item.y + item.h);
        diagMerged[i] = {
          x: minX,
          y: minY,
          w: maxX - minX,
          h: maxY - minY,
          count: cur.count + item.count,
          rich: cur.rich || item.rich,
        };
        absorbed = true;
        break;
      }
    }
    if (!absorbed) diagMerged.push({...item});
  }

  // Merge pass twice for multi-branch flowcharts
  const vectorDiagramBoxes: DetectedImageBox[] = [];
  for (const cl of diagMerged) {
    const isComplexVectorDiagram =
      (cl.count >= 3 || (cl.count >= 2 && cl.rich)) && cl.w >= 64 && cl.h >= 42;
    if (!isComplexVectorDiagram) continue;
    const pad = 6;
    const rx = Math.max(0, cl.x - pad);
    const ry = Math.max(0, cl.y - pad);
    const rw = Math.min(pageWidth - rx, cl.w + pad * 2);
    const rh = Math.min(pageHeight - ry, cl.h + pad * 2);
    vectorDiagramBoxes.push({x: rx, y: ry, w: rw, h: rh});
  }

  const combinedBoxes = mergeOverlappingBoxes([
    ...rasterBoxes.filter((rb) => !isRectInsideAny(rb, usedTableBoxes, 4)),
    ...vectorDiagramBoxes,
    ...rejectedDiagramBoxes,
  ]);

  return {
    tables: tables.sort((a, b) => a.yTop - b.yTop),
    diagramBoxes: combinedBoxes,
  };
}

function mergeOverlappingBoxes(boxes: DetectedImageBox[]): DetectedImageBox[] {
  if (boxes.length <= 1) return boxes;
  const sorted = boxes.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: DetectedImageBox[] = [];

  for (const box of sorted) {
    let absorbed = false;
    for (let i = 0; i < merged.length; i++) {
      const cur = merged[i];
      const pad = 10;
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
  const isWideBottomBand = line.yBottom >= pageHeight * 0.78;
  const isEdgeBand = isTopBand || isBottomBand;

  // 1. Diagonal rotated watermark text anywhere on the page
  const rotatedSpanCount = line.spans.filter(
    (s) => (s.rotationDeg ?? 0) > 12 && (s.rotationDeg ?? 0) < 168
  ).length;
  if (rotatedSpanCount > 0 && rotatedSpanCount >= line.spans.length * 0.5) {
    return {kind: 'watermark', reason: 'Rotated watermark text'};
  }

  // 2. Explicit watermark / exporter footer/header (e.g. "Powered by AI Exporter 49 / 114")
  if (WATERMARK_OR_EXPORTER_RE.test(text)) {
    if (isWideBottomBand && TRAILING_PAGE_FRACTION_RE.test(text)) {
      return {kind: 'footer', reason: 'Exporter footer with page number'};
    }
    if (isEdgeBand || isWideBottomBand || text.length <= 90) {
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
  tables?: ReflowTableBlock[];
  pageWidth: number;
  pageHeight: number;
}): {
  reflowable: boolean;
  reasonCode?: ReflowFallbackReasonCode;
  reason?: string;
} {
  const {lines, spans, imageBoxes, tables = [], pageWidth, pageHeight} = opts;
  const pageArea = Math.max(1, pageWidth * pageHeight);
  const fullText = lines.map((l) => l.text).join(' ').trim();
  const nonWsChars = fullText.replace(/\s+/g, '').length;
  const rawSpanChars = spans.map((s) => s.str).join('').replace(/\s+/g, '').length;

  // Scanned / image-only page fallback ONLY (with OCR banner).
  // Pages containing tables, diagrams, or mathematical equations stay reflowable!
  const hasFullPageScan = imageBoxes.some(
    (b) => (b.w * b.h) / pageArea >= 0.78
  );
  if (
    tables.length === 0 &&
    ((rawSpanChars < 15 && nonWsChars < 15) ||
      (hasFullPageScan && rawSpanChars < 60 && nonWsChars < 60))
  ) {
    return {
      reflowable: false,
      reasonCode: 'scanned',
      reason:
        'Scanned or image-only page with no selectable text — showing original page. Run Offline OCR to convert it to searchable text.',
    };
  }

  return {reflowable: true};
}

export interface BuildReflowBlocksResult {
  blocks: ReflowBlock[];
  hiddenChrome: ReflowChromeItem[];
}

/**
 * Reconstructs semantic notebook blocks (headings, paragraphs with preserved
 * inline bold runs, lists, editable tables, cropped diagram figures with captions)
 * in true reading order, separating repeated chrome into `hiddenChrome`.
 */
export function buildReflowBlocksWithChrome(opts: {
  pageNumber: number;
  lines: GroupedLine[];
  figures: ReflowFigureBlock[];
  tables?: ReflowTableBlock[];
  pageWidth: number;
  pageHeight?: number;
  repeatedChromeSignatures?: Set<string>;
}): BuildReflowBlocksResult {
  const {
    pageNumber,
    lines,
    figures,
    tables = [],
    pageWidth,
    pageHeight = 842,
    repeatedChromeSignatures,
  } = opts;
  const blocks: ReflowBlock[] = [];
  const hiddenChrome: ReflowChromeItem[] = [];

  if (lines.length === 0 && figures.length === 0 && tables.length === 0) {
    return {blocks, hiddenChrome};
  }

  // Character-weighted mode for body font size so heading-heavy pages never skew
  // body baseline upward (e.g. [11(long), 14, 15, 22] -> 11pt, not 14pt).
  const sizeCharWeights = new Map<number, number>();
  for (const l of lines) {
    if (l.text.length >= 16) {
      const bucket = Math.round(l.fontSize * 2) / 2;
      sizeCharWeights.set(bucket, (sizeCharWeights.get(bucket) ?? 0) + l.text.length);
    }
  }
  let weightedBodySize: number | null = null;
  let bestWeight = 0;
  for (const [sz, wt] of sizeCharWeights.entries()) {
    if (wt > bestWeight) {
      bestWeight = wt;
      weightedBodySize = sz;
    }
  }
  const bodySizes = lines
    .filter((l) => l.text.length >= 20)
    .map((l) => l.fontSize);
  const medianFontSize =
    weightedBodySize ??
    computeMedian(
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
  let expectingFactorItems = false;

  const NUMBERED_SECTION_RE = /^\d+(?:\.\d+)*\.?\s+[A-Z][\s\S]{1,100}$/;
  const EXAMPLE_LEAD_RE = /^(?:examples?|note|notes|tip|warning|important)\s*:/i;

  for (let ai = 0; ai < activeIndices.length; ai++) {
    const line = lines[activeIndices[ai]];
    const prev = ai > 0 ? lines[activeIndices[ai - 1]] : null;
    const next =
      ai < activeIndices.length - 1 ? lines[activeIndices[ai + 1]] : null;
    const text = line.text.trim();
    if (!text) continue;

    const gapFromPrev = prev ? line.yTop - prev.yTop : 0;
    const lineWidthRatio = (line.xRight - line.xLeft) / bodyColWidth;

    // 1. Heading & Subheading classification (keeps "1. ...", "1.1 ...", bold subheadings,
    //    and standalone short term titles like "Sterilisation" / "Disinfection" separate from body prose)
    const isH1 = line.fontSize >= medianFontSize * 1.42 && text.length <= 140;
    const isH2 =
      !isH1 &&
      ((line.fontSize >= medianFontSize * 1.15 && text.length <= 130) ||
        (/^\d+\.\s+[A-Z]/.test(text) &&
          text.length <= 96 &&
          lineWidthRatio < 0.85 &&
          !/[.!?,;]$/.test(text)));

    const isNumberedSubsection =
      !isH1 &&
      !isH2 &&
      NUMBERED_SECTION_RE.test(text) &&
      text.length <= 110 &&
      lineWidthRatio < 0.85 &&
      !/[.!?,;]$/.test(text) &&
      !text.includes(': ');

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

    // Short standalone term subheading right before a definition paragraph (e.g. "Sterilisation" before "Sterilisation is the process...")
    const nextTrim = next?.text.trim() ?? '';
    const firstWordLower = text.split(/\s+/)[0]?.toLowerCase() ?? '';
    const nextStartsWithSameTerm =
      firstWordLower.length >= 4 &&
      nextTrim.toLowerCase().startsWith(firstWordLower);
    const isStandaloneTermSubheading =
      text.length >= 3 &&
      text.length <= 42 &&
      text.split(/\s+/).length <= 4 &&
      /^[A-Z]/.test(text) &&
      !/[.!?,;:]$/.test(text) &&
      !EXAMPLE_LEAD_RE.test(text) &&
      !UNORDERED_BULLET_RE.test(text) &&
      !ORDERED_LIST_RE.test(text) &&
      lineWidthRatio < 0.5 &&
      Boolean(
        nextTrim.length > text.length + 14 &&
          (nextStartsWithSameTerm ||
            line.isBold ||
            gapFromPrev >= medianLineStep * 1.08)
      );

    const isBoldSubheading =
      line.isBold &&
      text.length <= 95 &&
      !/[,;]$/.test(text) &&
      !EXAMPLE_LEAD_RE.test(text) &&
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
      (isNumberedSubsection ||
        isBoldSubheading ||
        looksLikeStandaloneSectionTitle ||
        hasDistinctHeadingColor ||
        isStandaloneTermSubheading);

    if (isH1 || isH2 || isH3) {
      flushParagraph();
      flushList();
      expectingFactorItems = false;
      blocks.push({
        id: nextId('h'),
        kind: 'heading',
        level: isH1 ? 1 : isH2 ? 2 : 3,
        text,
        lang: detectLanguage(text),
        yTop: line.yTop,
        isBold: line.isBold || looksLikeStandaloneSectionTitle || isNumberedSubsection || isStandaloneTermSubheading,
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
      expectingFactorItems = false;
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
      line.xLeft >= bodyLeftX + 6 &&
      !expectingFactorItems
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

    // Unbulleted factor/item lines immediately following a lead-in line ending with ':'
    const looksLikeStandaloneFactor =
      expectingFactorItems &&
      text.length <= 120 &&
      !EXAMPLE_LEAD_RE.test(text) &&
      (lineWidthRatio < 0.88 || /[.!?;:]$/.test(text));
    if (looksLikeStandaloneFactor) {
      flushParagraph();
      if (!activeList || activeList.ordered) {
        flushList();
        activeList = {
          id: nextId('list'),
          kind: 'list',
          ordered: false,
          items: [],
          yTop: line.yTop,
        };
      }
      const itemRuns = buildInlineRunsFromSpans(line.spans, dominantBodyColor);
      const hasRichList = itemRuns.some((r) => r.bold || r.italic || r.colorHex);
      activeList.items.push({
        id: nextId('li'),
        marker: '•',
        text,
        runs: hasRichList ? itemRuns : undefined,
        lang: detectLanguage(text),
      });
      // Stay in factor mode while subsequent lines look like short standalone items
      continue;
    }

    // 3. Body paragraph flow
    expectingFactorItems = false;
    flushList();
    if (activeParaLines.length > 0 && prev) {
      const prevTrim = prev.text.trim();
      const prevWidthRatio = (prev.xRight - prev.xLeft) / bodyColWidth;
      const isLargeVerticalGap = gapFromPrev >= medianLineStep * 1.38;
      const isIndentedNewPara =
        line.xLeft - bodyLeftX >= 14 && prevWidthRatio < 0.94;
      const prevEndedShortSentence =
        prevWidthRatio < 0.72 && /[.!?।:]$/.test(prevTrim);
      const startsExampleLine = EXAMPLE_LEAD_RE.test(text);
      const prevEndedColon = /:$/.test(prevTrim);

      if (
        isLargeVerticalGap ||
        isIndentedNewPara ||
        prevEndedShortSentence ||
        startsExampleLine ||
        prevEndedColon
      ) {
        flushParagraph();
      }
    }
    activeParaLines.push(line);
    if (/:$/.test(text) && text.length <= 130 && !EXAMPLE_LEAD_RE.test(text)) {
      flushParagraph();
      expectingFactorItems = true;
    }
  }

  flushParagraph();
  flushList();

  // Interleave extracted figures and tables in exact vertical reading order
  const allBlocks: ReflowBlock[] = [...blocks, ...attachedFigures, ...tables];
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
  tables?: ReflowTableBlock[];
  pageWidth: number;
  pageHeight?: number;
  repeatedChromeSignatures?: Set<string>;
}): ReflowBlock[] {
  return buildReflowBlocksWithChrome(opts).blocks;
}

// ============================================================================
// High-Level Page Reflow Extractor (Text + Images + Tables + Diagrams)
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
  tables?: ReflowTableBlock[];
  excludedBoxes?: DetectedImageBox[];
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

function detectBorderlessTablesFromLines(
  pageNumber: number,
  lines: GroupedLine[],
  pageWidth: number,
  pageHeight: number,
  startIdx: number
): {tables: ReflowTableBlock[]; consumedLineIndices: Set<number>} {
  const tables: ReflowTableBlock[] = [];
  const consumedLineIndices = new Set<number>();
  if (lines.length < 3) return {tables, consumedLineIndices};

  // Look for consecutive runs of >= 3 lines that each have >= 3 horizontally separated clusters
  let runStart = -1;
  const flushRun = (endIdx: number) => {
    if (runStart < 0 || endIdx - runStart < 3) {
      runStart = -1;
      return;
    }
    const runLines = lines.slice(runStart, endIdx);
    const colCenters = runLines[0].clusters.map((c) => c.x);
    if (colCenters.length < 3) {
      runStart = -1;
      return;
    }
    // Check alignment consistency
    const colCount = colCenters.length;
    const minX = Math.min(...runLines.map((l) => l.xLeft));
    const maxX = Math.max(...runLines.map((l) => l.xRight));
    const minY = runLines[0].yTop;
    const maxY = runLines[runLines.length - 1].yBottom;
    const rows: StructuredTableCell[][] = runLines.map((ln, rIdx) =>
      Array.from({length: colCount}, (_, cIdx) => {
        const cl = ln.clusters[cIdx];
        return {
          text: cl?.text ?? '',
          bold: Boolean(cl?.isBold || rIdx === 0),
        };
      })
    );
    const avgGapConsistency =
      runLines.filter((l) => l.clusters.length === colCount).length / runLines.length;
    const confidence = Number((0.55 + avgGapConsistency * 0.25).toFixed(2));
    for (let k = runStart; k < endIdx; k++) consumedLineIndices.add(k);
    tables.push({
      id: `p${pageNumber}-tbl-${startIdx + tables.length}`,
      kind: 'table',
      table: {
        id: `reflow-tbl-p${pageNumber}-${startIdx + tables.length}`,
        rows,
        hasHeaderRow: true,
        borderStyle: 'horizontal',
      },
      sourceRect: {
        x: Math.max(0, minX - 4),
        y: Math.max(0, minY - 4),
        w: Math.min(pageWidth, maxX - minX + 8),
        h: Math.min(pageHeight, maxY - minY + 8),
      },
      confidence,
      yTop: minY,
    });
    runStart = -1;
  };

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const substantial = ln.clusters.filter((c) => c.text.trim().length >= 1);
    const isRowLike = substantial.length >= 3 && substantial.every((c) => c.text.length <= 42);
    if (isRowLike) {
      if (runStart < 0) runStart = i;
    } else {
      flushRun(i);
    }
  }
  flushRun(lines.length);
  return {tables, consumedLineIndices};
}

/**
 * Pure CPU reflow grouping, reflowability analysis, and chrome filtering.
 * Runs inside the offline Compute Web Worker in browsers (and synchronously in Node).
 */
export function computeReflowStructureFromSpans(
  input: ReflowStructureInput
): ReflowStructureResult {
  const excludedBoxes = [
    ...(input.excludedBoxes ?? []),
    ...(input.tables ?? []).map((t) => t.sourceRect),
    ...(input.figures ?? []).map((f) => f.sourceRect),
  ];

  // Exclude spans that belong inside extracted tables or vector diagrams so embedded
  // node labels and cell contents never duplicate into prose paragraphs or headings.
  const proseSpans =
    excludedBoxes.length > 0
      ? input.spans.filter((sp) => {
          const cx = sp.x + Math.min(sp.width, 16) * 0.4;
          const cy = sp.yTop + sp.height * 0.5;
          return !excludedBoxes.some(
            (box) =>
              cx >= box.x - 2 &&
              cx <= box.x + box.w + 2 &&
              cy >= box.y - 2 &&
              cy <= box.y + box.h + 2
          );
        })
      : input.spans;

  let lines = groupSpansIntoLines(proseSpans, input.pageWidth);
  const borderless = detectBorderlessTablesFromLines(
    input.pageNumber,
    lines,
    input.pageWidth,
    input.pageHeight,
    (input.tables ?? []).length
  );
  if (borderless.consumedLineIndices.size > 0) {
    lines = lines.filter((_, idx) => !borderless.consumedLineIndices.has(idx));
  }
  const allTables = [...(input.tables ?? []), ...borderless.tables];

  const analysis = analyzePageReflowability({
    lines,
    spans: input.spans,
    imageBoxes: input.imageBoxes,
    tables: allTables,
    pageWidth: input.pageWidth,
    pageHeight: input.pageHeight,
  });

  const {blocks, hiddenChrome} = buildReflowBlocksWithChrome({
    pageNumber: input.pageNumber,
    lines,
    figures: input.figures,
    tables: allTables,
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
  let rasterBoxes: DetectedImageBox[] = [];
  let textColorRuns: DetectedTextColorRun[] = [];
  let vectorGeo: ExtractedVectorGeometry = {hSegments: [], vSegments: [], shapes: []};
  try {
    const opListResult = await page.getOperatorList();
    rasterBoxes = extractImageBoxesFromOpList(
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
    vectorGeo = extractVectorGeometryFromOpList(
      opListResult.fnArray,
      opListResult.argsArray,
      viewport.transform,
      pageWidth,
      pageHeight
    );
  } catch {
    rasterBoxes = [];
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

  // Detect ruled tables and vector diagram / flow-chart boxes from vector primitives
  const {tables: detectedTables, diagramBoxes: imageBoxes} = detectRuledTablesAndDiagrams({
    pageNumber,
    geometry: vectorGeo,
    spans,
    rasterBoxes,
    pageWidth,
    pageHeight,
  });

  // Render cropped high-res PNGs for detected figures/diagrams AND fallback crops for tables
  const figures: ReflowFigureBlock[] = [];
  const pageArea = Math.max(1, pageWidth * pageHeight);
  const contentBoxes = imageBoxes.filter(
    (b) => (b.w * b.h) / pageArea < 0.85
  );

  let renderedCanvas: HTMLCanvasElement | null = null;
  const renderScale = 2.0;
  if (
    (contentBoxes.length > 0 || detectedTables.length > 0) &&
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

  const cropRegionPng = (box: {x: number; y: number; w: number; h: number}) => {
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
    return {dataUrl, natW, natH};
  };

  contentBoxes.forEach((box, idx) => {
    const cropped = cropRegionPng(box);
    figures.push({
      id: `p${pageNumber}-fig-${idx}`,
      kind: 'figure',
      dataUrl: cropped.dataUrl,
      naturalWidth: cropped.natW,
      naturalHeight: cropped.natH,
      sourceRect: {...box},
      isDiagram: true,
      yTop: box.y,
    });
  });

  detectedTables.forEach((tbl) => {
    const cropped = cropRegionPng(tbl.sourceRect);
    tbl.fallbackImageDataUrl = cropped.dataUrl;
    tbl.fallbackNaturalWidth = cropped.natW;
    tbl.fallbackNaturalHeight = cropped.natH;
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
    tables: detectedTables,
    pageWidth,
    pageHeight,
    repeatedChromeSignatures: options?.repeatedChromeSignatures,
  };
  const structure =
    spans.length >= 24 && detectedTables.length === 0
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
