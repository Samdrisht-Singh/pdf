import {
  PDFDocument,
  PageSizes,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from '@cantoo/pdf-lib';
import {openDB, type DBSchema, type IDBPDatabase} from 'idb';
import type {
  NotebookCustomTheme,
  NotebookFontFamily,
  StylusStroke,
} from '../types/document';
import {
  DEFAULT_NOTEBOOK_THEME,
  getThemeLineAlignment,
  getWritingStyleForTemplate,
  hexToRgbTuple,
  isHexDark,
} from '../utils/notebookTheme';
import {
  drawMixedScriptTextLine,
  embedPdfFontSet,
  type EmbeddedPdfFontSet,
  FONT_CATALOG,
  measureMixedScriptWidth,
  resolveEffectiveInkColor,
  resolveFontSpec,
} from './handwritingFontsEngine';
import {addStylusStrokeToPdfPage} from './pdfAnnotateEngine';

export type BuiltinTemplateId =
  | 'cornell'
  | 'outline'
  | 'charting'
  | 'mindmap'
  | 'boxing'
  | 'flow'
  | 'sentence'
  | 'qa'
  | 'twocolumn'
  | 'kwl'
  | 'feynman'
  | 'sq3r'
  | 'labrecord'
  | 'cycle'
  | 'compare'
  | 'formulasheet'
  | 'revisionplanner'
  | 'annotated-diagram'
  | 'visual-lecture-split'
  | 'cheat-sheet'
  | 'worked-example'
  | 'concept-card-grid'
  | 'error-log-recall';

export type TemplateCategory = 'structured' | 'visual' | 'exam' | 'custom';
export type TemplateDeviceMode = 'typing' | 'stylus' | 'hybrid';

export interface TemplateZoneDef {
  id: string;
  label: string;
  placeholder: string;
  /** Normalized 0..1 page coordinates (top-left origin) */
  x: number;
  y: number;
  w: number;
  h: number;
  accent?: boolean;
  /** Optional shape hint for SVG preview & PDF frame */
  shape?: 'box' | 'rounded' | 'circle' | 'underline';
  /** Optional background pattern inside this specific zone */
  bgMode?: 'plain' | 'dot-grid' | 'grid' | 'ruled' | 'shaded';
  /** Optional soft highlighter tint for the zone label/header pill */
  pillColor?: string;
  /** Hints that users can paste images (Ctrl+V) directly into this visual zone */
  allowImagePaste?: boolean;
  /** Optional spaced-review checkbox labels (e.g. ['Day 1', 'Day 3', 'Day 7']) */
  checkboxStrip?: string[];
  /** Optional clickable pill tags in header zones (e.g. ['Pre-lecture', 'Lab', 'Exam']) */
  tagOptions?: string[];
}

export interface TemplateConnectorDef {
  /** Normalized 0..1 start and end points */
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  arrow?: boolean;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  category: TemplateCategory;
  tagline: string;
  deviceMode?: TemplateDeviceMode;
  zones: TemplateZoneDef[];
  connectors?: TemplateConnectorDef[];
  isCustom?: boolean;
  createdAt?: number;
}

export type TemplatePlacementMode = 'studio' | 'page' | 'overlay';

export interface TemplatePageInstance {
  id: string;
  docKey: string;
  pageNumber: number;
  /** Stable page ID binding this template strictly to a specific page (never bleeds onto ordinary PDFs) */
  pageId?: string;
  templateId: string;
  title: string;
  /**
   * Controls whether this template renders only inside Templates Studio ('studio'),
   * is the page itself for a created/inserted notebook or template page ('page'),
   * or was explicitly toggled ON as an overlay over an existing PDF page ('overlay').
   */
  placement?: TemplatePlacementMode;
  /** Optional selected paper theme ID applied when creating this notebook/page */
  paperTheme?: string;
  /** Optional line spacing density applied when creating this notebook/page */
  lineSpacing?: 'narrow' | 'medium' | 'wide';
  /** Optional checkbox states keyed by `${zoneId}::${label}` */
  zoneCheckboxes?: Record<string, boolean>;
  /** Optional selected pill tag keyed by zoneId */
  zoneTags?: Record<string, string>;
  /** Typed text content keyed by zone.id */
  zoneValues: Record<string, string>;
  /** Optional overridden/dynamic zones (used by interactive Mind Map drag/resize/add/remove branches) */
  customZones?: TemplateZoneDef[];
  /** Optional local images placed inside individual template zones/boxes (zone.id -> dataUrl) */
  zoneImages?: Record<string, string>;
  /** Stylus strokes drawn directly on this template sheet (normalized 0..1) */
  stylusStrokes: StylusStroke[];
  createdAt: number;
  updatedAt: number;
}

export interface MeasuredFontMetrics {
  ascentPx: number;
  descentPx: number;
  source: 'canvas' | 'opentype-table';
}

export interface TemplateGridMetrics {
  scaleRatio: number;
  lineUnitPx: number;
  fontSizePx: number;
  ascentPx: number;
  descentPx: number;
  naturalBaselineInLinePx: number;
  baselineInLinePx: number;
  textShiftPx: number;
  ruleOffsetInLinePx: number;
  labelBandLines: number;
  labelBandPx: number;
  fontMetricsSource: 'canvas' | 'opentype-table';
}

export interface TemplateGridMetricOptions {
  fontFamily?: NotebookFontFamily | string;
  fontSizeRatio?: number;
  bold?: boolean;
  sampleText?: string;
  lineAlignmentPx?: number;
}

const OPENTYPE_FONT_RATIOS: Record<string, {ascent: number; descent: number; canvasFont: string}> = {
  ...Object.fromEntries(
    FONT_CATALOG.map((f) => [
      f.id,
      {ascent: f.ascentRatio, descent: f.descentRatio, canvasFont: f.cssFamily},
    ])
  ),
  handwriting: {
    ascent: 1.063,
    descent: 0.531,
    canvasFont: resolveFontSpec('kalam').cssFamily,
  },
};

let cachedMeasureCanvasCtx: CanvasRenderingContext2D | null = null;
const measuredFontCache = new Map<string, MeasuredFontMetrics>();

function detectScriptMetricKind(sampleText?: string): 'devanagari' | 'gurmukhi' | null {
  if (!sampleText) return null;
  if (/[\u0900-\u097F]/.test(sampleText)) return 'devanagari';
  if (/[\u0A00-\u0A7F]/.test(sampleText)) return 'gurmukhi';
  return null;
}

const FONT_OPTICAL_HOVER_RATIO: Record<string, number> = {
  kalam: 0.038,
  handwriting: 0.038,
  'reenie-beanie': 0.038,
  'nanum-pen-script': 0.038,
  'indie-flower': 0.02,
};

/**
 * Measures real font ascent & descent using Canvas 2D TextMetrics (`fontBoundingBoxAscent` /
 * `fontBoundingBoxDescent`) in the browser, with exact bundled OpenType table ratios as fallback
 * in headless Node/SSR/PDF-export contexts.
 */
export function measureFontMetrics(
  fontFamily: NotebookFontFamily | string = 'sans',
  fontSizePx: number,
  opts?: {sampleText?: string; bold?: boolean}
): MeasuredFontMetrics {
  const safeSize = Math.max(6, Math.min(72, Number(fontSizePx) || 14.4));
  const famKey = String(fontFamily || 'sans').toLowerCase();
  const resolvedSpec = resolveFontSpec(famKey);
  const baseSpec = OPENTYPE_FONT_RATIOS[famKey] ?? {
    ascent: resolvedSpec.ascentRatio,
    descent: resolvedSpec.descentRatio,
    canvasFont: resolvedSpec.cssFamily,
  };
  const scriptKind = detectScriptMetricKind(opts?.sampleText);
  const weight = opts?.bold ? 700 : 400;
  const cacheKey = `${famKey}|${weight}|${safeSize.toFixed(2)}|${scriptKind ?? 'latin'}`;

  const cached = measuredFontCache.get(cacheKey);
  if (cached) return cached;

  if (typeof document !== 'undefined') {
    try {
      const primaryCssFamily = resolvedSpec.canvasFontName;
      const fontReady =
        typeof document.fonts?.check !== 'function' ||
        document.fonts.check(`${weight} 16px "${primaryCssFamily}"`);
      if (!cachedMeasureCanvasCtx) {
        const canvas = document.createElement('canvas');
        cachedMeasureCanvasCtx = canvas.getContext('2d');
      }
      const ctx = cachedMeasureCanvasCtx;
      if (ctx && fontReady) {
        const resolvedCss =
          famKey in OPENTYPE_FONT_RATIOS || resolvedSpec.isCustom
            ? baseSpec.canvasFont
            : String(fontFamily);
        ctx.font = `${weight} ${safeSize}px ${resolvedCss}`;
        const probeText =
          scriptKind === 'devanagari'
            ? 'कखगहिन्दी'
            : scriptKind === 'gurmukhi'
              ? 'ਕਖਗਪੰਜਾਬੀ'
              : 'HgpxqyÅ';
        const tm = ctx.measureText(probeText);
        if (
          typeof tm.fontBoundingBoxAscent === 'number' &&
          typeof tm.fontBoundingBoxDescent === 'number' &&
          tm.fontBoundingBoxAscent > 0
        ) {
          let asc = tm.fontBoundingBoxAscent;
          let desc = tm.fontBoundingBoxDescent;
          // When primary font is Latin & sample contains Hindi/Punjabi fallback characters,
          // Chromium uses the larger script metrics if the script font expands the line box.
          if (scriptKind) {
            const scriptSpec = OPENTYPE_FONT_RATIOS[scriptKind];
            ctx.font = `${weight} ${safeSize}px ${scriptSpec.canvasFont}`;
            const stm = ctx.measureText(probeText);
            if (
              typeof stm.fontBoundingBoxAscent === 'number' &&
              stm.fontBoundingBoxAscent > 0
            ) {
              asc = Math.max(asc, stm.fontBoundingBoxAscent);
              desc = Math.max(desc, stm.fontBoundingBoxDescent);
            }
          }
          const result: MeasuredFontMetrics = {
            ascentPx: Number(asc.toFixed(3)),
            descentPx: Number(desc.toFixed(3)),
            source: 'canvas',
          };
          measuredFontCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {
      // Fallback cleanly to measured OpenType metrics below
    }
  }

  let ascentRatio = baseSpec.ascent;
  let descentRatio = baseSpec.descent;
  if (scriptKind) {
    const sc = OPENTYPE_FONT_RATIOS[scriptKind];
    ascentRatio = Math.max(ascentRatio, sc.ascent);
    descentRatio = Math.max(descentRatio, sc.descent);
  }
  const fallback: MeasuredFontMetrics = {
    ascentPx: Number((safeSize * ascentRatio).toFixed(3)),
    descentPx: Number((safeSize * descentRatio).toFixed(3)),
    source: 'opentype-table',
  };
  return fallback;
}

/**
 * Computes exact CSS baseline position inside a line box from measured font ascent,
 * descent, and lineHeight:
 *   baselineOffset = (lineHeight - (ascent + descent)) / 2 + ascent
 */
export function computeBaselineOffsetInLineBox(
  lineHeightPx: number,
  ascentPx: number,
  descentPx: number
): number {
  return Number(((lineHeightPx - (ascentPx + descentPx)) / 2 + ascentPx).toFixed(3));
}

/**
 * ONE shared baseline-alignment & line-grid function for Original view, Notebook view,
 * template pages, and PDF export across every font, size, script (incl. Hindi & Punjabi),
 * bold weight, and zoom level (75%–250%).
 */
export function computeTemplateGridMetrics(
  pageWidthPx: number,
  baseLineHeight = 24,
  opts?: TemplateGridMetricOptions
): TemplateGridMetrics {
  const safeBase = Math.max(16, Math.min(36, baseLineHeight || 24));
  const scaleRatio = Number(
    Math.max(0.4, Math.min(4.0, (pageWidthPx || 680) / 680)).toFixed(4)
  );
  // Keep smooth floating precision so 40-line pages never drift relative to scaled PDF coordinates
  const lineUnitPx = Number(Math.max(12, safeBase * scaleRatio).toFixed(3));
  const safeRatio = Math.max(0.5, Math.min(0.78, opts?.fontSizeRatio ?? 0.6));
  const fontSizePx = Number(
    Math.max(9.5, Math.min(72, lineUnitPx * safeRatio)).toFixed(2)
  );

  // Reference baseline establishes fixed rule line spacing (baseline + ~2–3px scaled with zoom)
  const refFontSize = Number(Math.max(9.5, Math.min(72, lineUnitPx * 0.6)).toFixed(2));
  const refMeasured = measureFontMetrics('sans', refFontSize);
  const refBaseline = computeBaselineOffsetInLineBox(
    lineUnitPx,
    refMeasured.ascentPx,
    refMeasured.descentPx
  );
  const desiredGap = Number(
    Math.max(1.5, Math.min(4.75, 2.0 * scaleRatio)).toFixed(3)
  );
  const ruleOffsetInLinePx = Number(
    Math.min(
      lineUnitPx - 0.75,
      Math.max(refBaseline + 1.5, refBaseline + desiredGap)
    ).toFixed(2)
  );

  // Active font/size/bold/script measured baseline -> computes exact textShiftPx so letters land ON the line
  const famKey = String(opts?.fontFamily ?? 'sans').toLowerCase();
  const activeMeasured = measureFontMetrics(opts?.fontFamily ?? 'sans', fontSizePx, {
    bold: opts?.bold,
    sampleText: opts?.sampleText,
  });
  const naturalBaselineInLinePx = computeBaselineOffsetInLineBox(
    lineUnitPx,
    activeMeasured.ascentPx,
    activeMeasured.descentPx
  );
  const alignNudgeScaled = (opts?.lineAlignmentPx ?? 0) * scaleRatio;
  const scriptKind = detectScriptMetricKind(opts?.sampleText);
  const opticalHoverRatio = FONT_OPTICAL_HOVER_RATIO[famKey] ?? 0;
  const opticalHoverPx =
    scriptKind === null && opticalHoverRatio > 0 && fontSizePx > 14
      ? Number(
          Math.min(
            desiredGap - 1.05,
            opticalHoverRatio * 1.9 * (fontSizePx - 14)
          ).toFixed(2)
        )
      : 0;
  const targetBaselineInLinePx = Number(
    (
      ruleOffsetInLinePx -
      desiredGap +
      opticalHoverPx +
      alignNudgeScaled
    ).toFixed(2)
  );
  const textShiftPx = Number(
    (targetBaselineInLinePx - naturalBaselineInLinePx).toFixed(2)
  );

  const labelBandLines = 1;
  const labelBandPx = Number((labelBandLines * lineUnitPx).toFixed(3));

  return {
    scaleRatio,
    lineUnitPx,
    fontSizePx,
    ascentPx: activeMeasured.ascentPx,
    descentPx: activeMeasured.descentPx,
    naturalBaselineInLinePx,
    baselineInLinePx: targetBaselineInLinePx,
    textShiftPx,
    ruleOffsetInLinePx,
    labelBandLines,
    labelBandPx,
    fontMetricsSource: activeMeasured.source,
  };
}

/**
 * Returns true ONLY when a template instance should actually render directly onto a PDF page
 * in the reader/export. Enforces strict stable pageId matching so ordinary PDF pages never
 * inherit a template layer when pages are inserted, deleted, or opened.
 */
export function shouldRenderTemplateOnPdfPage(
  inst: TemplatePageInstance | null | undefined,
  isNotebookPdf = false,
  currentPageId?: string
): boolean {
  if (!inst) return false;
  if (inst.placement === 'studio') return false;
  const hasExplicitPlacement =
    inst.placement === 'page' || inst.placement === 'overlay';

  if (currentPageId) {
    if (inst.pageId) {
      if (inst.pageId !== currentPageId) return false;
      return hasExplicitPlacement || Boolean(isNotebookPdf);
    }
    // Stale legacy instance without a stable pageId: only allowed on created Notebook PDFs
    return Boolean(isNotebookPdf);
  }

  if (hasExplicitPlacement) return true;
  return Boolean(isNotebookPdf);
}

/**
 * 17 original study & note-making templates with unified normalized geometry
 * used across SVG previews, live typing + stylus editor, and offline PDF export.
 */
export const BUILTIN_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'cornell',
    name: 'Cornell',
    category: 'structured',
    tagline: 'Cues, main notes & bottom recall summary',
    zones: [
      {id: 'title', label: 'Topic & Date', placeholder: 'Chapter / Lecture title...', x: 0.05, y: 0.04, w: 0.90, h: 0.08, accent: true, shape: 'underline'},
      {id: 'cues', label: 'Cues & Questions', placeholder: 'Key questions, prompts, terms...', x: 0.05, y: 0.14, w: 0.28, h: 0.64, shape: 'box'},
      {id: 'notes', label: 'Notes', placeholder: 'Main ideas, explanations, diagrams...', x: 0.35, y: 0.14, w: 0.60, h: 0.64, shape: 'box'},
      {id: 'summary', label: 'Summary', placeholder: '2–3 sentence synthesis in your own words...', x: 0.05, y: 0.80, w: 0.90, h: 0.15, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'outline',
    name: 'Outline',
    category: 'structured',
    tagline: 'Hierarchical I / II / III topic breakdown',
    zones: [
      {id: 'title', label: 'Document Outline', placeholder: 'Main chapter or unit title...', x: 0.05, y: 0.04, w: 0.90, h: 0.08, accent: true, shape: 'underline'},
      {id: 'sec1', label: 'I. Major Concept', placeholder: 'A. Subpoint\n  1. Detail / Evidence...', x: 0.05, y: 0.14, w: 0.90, h: 0.22, shape: 'box'},
      {id: 'sec2', label: 'II. Major Concept', placeholder: 'A. Subpoint\n  1. Detail / Evidence...', x: 0.05, y: 0.38, w: 0.90, h: 0.22, shape: 'box'},
      {id: 'sec3', label: 'III. Major Concept', placeholder: 'A. Subpoint\n  1. Detail / Evidence...', x: 0.05, y: 0.62, w: 0.90, h: 0.20, shape: 'box'},
      {id: 'takeaways', label: 'Key Takeaways', placeholder: 'Core points to remember...', x: 0.05, y: 0.84, w: 0.90, h: 0.11, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'charting',
    name: 'Charting',
    category: 'structured',
    tagline: 'Structured multi-column comparison matrix',
    zones: [
      {id: 'title', label: 'Matrix Topic', placeholder: 'e.g. Cell Organelles / Historical Eras...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'col1', label: 'Item / Category', placeholder: 'Row 1:\nRow 2:\nRow 3:\nRow 4:', x: 0.05, y: 0.13, w: 0.21, h: 0.70, accent: true, shape: 'box'},
      {id: 'col2', label: 'Key Features', placeholder: 'Attributes, properties...', x: 0.27, y: 0.13, w: 0.23, h: 0.70, shape: 'box'},
      {id: 'col3', label: 'Mechanism / Role', placeholder: 'How it works / purpose...', x: 0.51, y: 0.13, w: 0.23, h: 0.70, shape: 'box'},
      {id: 'col4', label: 'Examples & Traps', placeholder: 'Exceptions, exam notes...', x: 0.75, y: 0.13, w: 0.20, h: 0.70, shape: 'box'},
      {id: 'patterns', label: 'Patterns Observed', placeholder: 'Cross-row trends...', x: 0.05, y: 0.85, w: 0.90, h: 0.10, shape: 'box'},
    ],
  },
  {
    id: 'mindmap',
    name: 'Mind Map',
    category: 'visual',
    tagline: 'Central concept linked to equal-sized radial branches (draggable & resizable)',
    zones: [
      {id: 'branch1', label: 'Branch 1', placeholder: 'Subtopic & sparks...', x: 0.04, y: 0.08, w: 0.27, h: 0.17, shape: 'rounded'},
      {id: 'branch2', label: 'Branch 2', placeholder: 'Subtopic & sparks...', x: 0.69, y: 0.08, w: 0.27, h: 0.17, shape: 'rounded'},
      {id: 'branch3', label: 'Branch 3', placeholder: 'Key connections...', x: 0.04, y: 0.415, w: 0.27, h: 0.17, shape: 'rounded'},
      {id: 'center', label: 'Central Idea', placeholder: 'Core topic...', x: 0.365, y: 0.415, w: 0.27, h: 0.17, accent: true, shape: 'rounded'},
      {id: 'branch4', label: 'Branch 4', placeholder: 'Key connections...', x: 0.69, y: 0.415, w: 0.27, h: 0.17, shape: 'rounded'},
      {id: 'branch5', label: 'Branch 5', placeholder: 'Examples & links...', x: 0.04, y: 0.75, w: 0.27, h: 0.17, shape: 'rounded'},
      {id: 'branch6', label: 'Branch 6', placeholder: 'Examples & links...', x: 0.69, y: 0.75, w: 0.27, h: 0.17, shape: 'rounded'},
    ],
    connectors: [
      {x1: 0.42, y1: 0.415, x2: 0.24, y2: 0.25},
      {x1: 0.58, y1: 0.415, x2: 0.76, y2: 0.25},
      {x1: 0.365, y1: 0.50, x2: 0.31, y2: 0.50},
      {x1: 0.635, y1: 0.50, x2: 0.69, y2: 0.50},
      {x1: 0.42, y1: 0.585, x2: 0.24, y2: 0.75},
      {x1: 0.58, y1: 0.585, x2: 0.76, y2: 0.75},
    ],
  },
  {
    id: 'boxing',
    name: 'Boxing',
    category: 'visual',
    tagline: '6 self-contained concept boxes for visual grouping',
    zones: [
      {id: 'title', label: 'Chapter Boxes', placeholder: 'Unit or module heading...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'box1', label: 'Box 1', placeholder: 'Concept cluster 1...', x: 0.05, y: 0.13, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box2', label: 'Box 2', placeholder: 'Concept cluster 2...', x: 0.52, y: 0.13, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box3', label: 'Box 3', placeholder: 'Concept cluster 3...', x: 0.05, y: 0.41, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box4', label: 'Box 4', placeholder: 'Concept cluster 4...', x: 0.52, y: 0.41, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box5', label: 'Box 5', placeholder: 'Concept cluster 5...', x: 0.05, y: 0.69, w: 0.43, h: 0.25, shape: 'rounded'},
      {id: 'box6', label: 'Box 6', placeholder: 'Concept cluster 6...', x: 0.52, y: 0.69, w: 0.43, h: 0.25, shape: 'rounded'},
    ],
  },
  {
    id: 'flow',
    name: 'Flow',
    category: 'visual',
    tagline: 'Step-by-step causal flow with directional links',
    zones: [
      {id: 'title', label: 'Process / Flow Title', placeholder: 'e.g. Signal Transduction / Proof Flow...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'step1', label: 'Step 1 · Trigger', placeholder: 'Starting state / input...', x: 0.08, y: 0.13, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step2', label: 'Step 2 · Action', placeholder: 'First transformation...', x: 0.56, y: 0.13, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step3', label: 'Step 3 · Branch / Pivot', placeholder: 'Intermediate state...', x: 0.56, y: 0.37, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step4', label: 'Step 4 · Synthesis', placeholder: 'Next reaction / rule...', x: 0.08, y: 0.37, w: 0.36, h: 0.16, shape: 'rounded'},
      {id: 'step5', label: 'Step 5 · Outcome', placeholder: 'Final result & side effects...', x: 0.22, y: 0.61, w: 0.56, h: 0.16, accent: true, shape: 'rounded'},
      {id: 'notes', label: 'Side Notes & Exceptions', placeholder: 'Edge cases, catalysts, conditions...', x: 0.05, y: 0.81, w: 0.90, h: 0.14, shape: 'box'},
    ],
    connectors: [
      {x1: 0.44, y1: 0.21, x2: 0.56, y2: 0.21, arrow: true},
      {x1: 0.74, y1: 0.29, x2: 0.74, y2: 0.37, arrow: true},
      {x1: 0.56, y1: 0.45, x2: 0.44, y2: 0.45, arrow: true},
      {x1: 0.26, y1: 0.53, x2: 0.40, y2: 0.61, arrow: true},
    ],
  },
  {
    id: 'sentence',
    name: 'Sentence',
    category: 'structured',
    tagline: 'Rapid numbered one-line atomic notes for fast lectures',
    zones: [
      {id: 'title', label: 'Lecture / Source', placeholder: 'Fast-capture topic & date...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 's1', label: '1.', placeholder: 'One complete fact or idea...', x: 0.05, y: 0.13, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's2', label: '2.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.27, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's3', label: '3.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.41, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's4', label: '4.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.55, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's5', label: '5.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.69, w: 0.90, h: 0.12, shape: 'underline'},
      {id: 's6', label: '6.', placeholder: 'Next numbered statement...', x: 0.05, y: 0.83, w: 0.90, h: 0.12, shape: 'underline'},
    ],
  },
  {
    id: 'qa',
    name: 'Q&A',
    category: 'exam',
    tagline: 'Active-recall Question & Answer test pairs',
    zones: [
      {id: 'title', label: 'Q&A Drill Set', placeholder: 'Chapter or exam topic...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'q1', label: 'Q1', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.13, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a1', label: 'Answer 1', placeholder: 'Concise model answer...', x: 0.45, y: 0.13, w: 0.50, h: 0.19, shape: 'box'},
      {id: 'q2', label: 'Q2', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.34, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a2', label: 'Answer 2', placeholder: 'Concise model answer...', x: 0.45, y: 0.34, w: 0.50, h: 0.19, shape: 'box'},
      {id: 'q3', label: 'Q3', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.55, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a3', label: 'Answer 3', placeholder: 'Concise model answer...', x: 0.45, y: 0.55, w: 0.50, h: 0.19, shape: 'box'},
      {id: 'q4', label: 'Q4', placeholder: 'Prompt / exam question...', x: 0.05, y: 0.76, w: 0.38, h: 0.19, accent: true, shape: 'box'},
      {id: 'a4', label: 'Answer 4', placeholder: 'Concise model answer...', x: 0.45, y: 0.76, w: 0.50, h: 0.19, shape: 'box'},
    ],
  },
  {
    id: 'twocolumn',
    name: 'Two-Column',
    category: 'structured',
    tagline: 'Balanced split for Concepts vs Examples or Source vs Notes',
    zones: [
      {id: 'title', label: 'Two-Column Sheet', placeholder: 'Topic heading...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'left', label: 'Main Concepts / Theory', placeholder: 'Definitions, theorems, core text...', x: 0.05, y: 0.13, w: 0.43, h: 0.82, shape: 'box'},
      {id: 'right', label: 'Examples / Annotations', placeholder: 'Worked examples, diagrams, intuition...', x: 0.52, y: 0.13, w: 0.43, h: 0.82, shape: 'box'},
    ],
  },
  {
    id: 'kwl',
    name: 'KWL',
    category: 'structured',
    tagline: 'What I Know · Want to Know · Learned',
    zones: [
      {id: 'title', label: 'Topic to Explore', placeholder: 'Chapter or concept...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'know', label: 'K · What I Know', placeholder: 'Prior knowledge & intuition...', x: 0.05, y: 0.13, w: 0.28, h: 0.82, shape: 'box'},
      {id: 'want', label: 'W · Want to Know', placeholder: 'Open questions & curiosities...', x: 0.36, y: 0.13, w: 0.28, h: 0.82, accent: true, shape: 'box'},
      {id: 'learned', label: 'L · What I Learned', placeholder: 'New insights & answers...', x: 0.67, y: 0.13, w: 0.28, h: 0.82, shape: 'box'},
    ],
  },
  {
    id: 'feynman',
    name: 'Feynman',
    category: 'exam',
    tagline: 'Teach it simply, find gaps & craft a clear analogy',
    zones: [
      {id: 'concept', label: '1. Concept Name', placeholder: 'Write the concept at the top...', x: 0.05, y: 0.04, w: 0.90, h: 0.09, accent: true, shape: 'box'},
      {id: 'explain', label: '2. Explain to a 12-Year-Old', placeholder: 'Explain in plain, jargon-free language...', x: 0.05, y: 0.15, w: 0.90, h: 0.34, shape: 'box'},
      {id: 'gaps', label: '3. Gaps & Shaky Spots', placeholder: 'Where did you hesitate? Re-check the source...', x: 0.05, y: 0.51, w: 0.90, h: 0.21, shape: 'box'},
      {id: 'analogy', label: '4. Refined Analogy & Final Check', placeholder: 'Simple everyday analogy or mental model...', x: 0.05, y: 0.74, w: 0.90, h: 0.21, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'sq3r',
    name: 'SQ3R',
    category: 'structured',
    tagline: 'Survey · Question · Read · Recite · Review',
    zones: [
      {id: 'survey', label: 'S · Survey', placeholder: 'Headings, figures, bold terms scanned...', x: 0.05, y: 0.04, w: 0.90, h: 0.15, shape: 'box'},
      {id: 'question', label: 'Q · Question', placeholder: 'Turn headings into questions...', x: 0.05, y: 0.21, w: 0.90, h: 0.15, accent: true, shape: 'box'},
      {id: 'read', label: 'R1 · Read', placeholder: 'Evidence & answers found while reading...', x: 0.05, y: 0.38, w: 0.90, h: 0.21, shape: 'box'},
      {id: 'recite', label: 'R2 · Recite', placeholder: 'Recall from memory without looking...', x: 0.05, y: 0.61, w: 0.90, h: 0.16, shape: 'box'},
      {id: 'review', label: 'R3 · Review', placeholder: 'Final verification & spaced follow-up...', x: 0.05, y: 0.79, w: 0.90, h: 0.16, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'labrecord',
    name: 'Lab Record',
    category: 'exam',
    tagline: 'Aim, Apparatus, Procedure, Observations & Result',
    zones: [
      {id: 'aim', label: 'Aim & Apparatus', placeholder: 'Objective, instruments, reagents...', x: 0.05, y: 0.04, w: 0.90, h: 0.13, accent: true, shape: 'box'},
      {id: 'procedure', label: 'Method & Setup Sketch', placeholder: 'Steps or draw apparatus with stylus...', x: 0.05, y: 0.19, w: 0.43, h: 0.34, shape: 'box'},
      {id: 'observations', label: 'Observations & Data Table', placeholder: 'Readings, units, trials...', x: 0.52, y: 0.19, w: 0.43, h: 0.34, shape: 'box'},
      {id: 'calculations', label: 'Calculations & Graph', placeholder: 'Formulas, substitutions, error %...', x: 0.05, y: 0.55, w: 0.90, h: 0.21, shape: 'box'},
      {id: 'result', label: 'Result & Precautions', placeholder: 'Final value + sources of error...', x: 0.05, y: 0.78, w: 0.90, h: 0.17, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'cycle',
    name: 'Cycle / Pathway',
    category: 'visual',
    tagline: '4-stage cyclic loop for biological, chemical & feedback pathways',
    zones: [
      {id: 'title', label: 'Cycle / Pathway Name', placeholder: 'e.g. Krebs Cycle / Carnot Cycle...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'stage1', label: 'Stage 1 (Top)', placeholder: 'Input & entry step...', x: 0.28, y: 0.13, w: 0.44, h: 0.16, accent: true, shape: 'rounded'},
      {id: 'stage2', label: 'Stage 2 (Right)', placeholder: 'Conversion / intermediate...', x: 0.56, y: 0.35, w: 0.39, h: 0.18, shape: 'rounded'},
      {id: 'stage4', label: 'Stage 4 (Left)', placeholder: 'Regeneration step...', x: 0.05, y: 0.35, w: 0.39, h: 0.18, shape: 'rounded'},
      {id: 'stage3', label: 'Stage 3 (Bottom)', placeholder: 'Energy / output release...', x: 0.28, y: 0.59, w: 0.44, h: 0.16, shape: 'rounded'},
      {id: 'regulation', label: 'Regulation, Enzymes & Yield', placeholder: 'Rate-limiting steps, net ATP / efficiency...', x: 0.05, y: 0.79, w: 0.90, h: 0.16, shape: 'box'},
    ],
    connectors: [
      {x1: 0.72, y1: 0.21, x2: 0.76, y2: 0.35, arrow: true},
      {x1: 0.76, y1: 0.53, x2: 0.72, y2: 0.67, arrow: true},
      {x1: 0.28, y1: 0.67, x2: 0.24, y2: 0.53, arrow: true},
      {x1: 0.24, y1: 0.35, x2: 0.28, y2: 0.21, arrow: true},
    ],
  },
  {
    id: 'compare',
    name: 'Compare Two',
    category: 'visual',
    tagline: 'Side-by-side Concept A vs B + Shared vs Distinct',
    zones: [
      {id: 'title', label: 'Comparison Topic', placeholder: 'e.g. Mitosis vs Meiosis / TCP vs UDP...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'itemA', label: 'Concept A (Unique)', placeholder: 'Only true for A...', x: 0.05, y: 0.13, w: 0.43, h: 0.34, shape: 'rounded'},
      {id: 'itemB', label: 'Concept B (Unique)', placeholder: 'Only true for B...', x: 0.52, y: 0.13, w: 0.43, h: 0.34, shape: 'rounded'},
      {id: 'both', label: 'Shared Similarities', placeholder: 'What both have in common...', x: 0.15, y: 0.50, w: 0.70, h: 0.20, accent: true, shape: 'rounded'},
      {id: 'verdict', label: 'Exam Distinction / When to Use', placeholder: 'Quick rule of thumb to never confuse them...', x: 0.05, y: 0.73, w: 0.90, h: 0.22, shape: 'box'},
    ],
    connectors: [
      {x1: 0.28, y1: 0.47, x2: 0.40, y2: 0.50},
      {x1: 0.72, y1: 0.47, x2: 0.60, y2: 0.50},
    ],
  },
  {
    id: 'formulasheet',
    name: 'Formula Sheet',
    category: 'exam',
    tagline: 'High-density equation blocks, variables & SI constants',
    zones: [
      {id: 'title', label: 'Subject & Chapter Formulas', placeholder: 'e.g. Electrostatics / Calculus...', x: 0.05, y: 0.04, w: 0.90, h: 0.07, accent: true, shape: 'underline'},
      {id: 'f1', label: 'Formula Group 1', placeholder: 'Equation + variable definitions + units...', x: 0.05, y: 0.13, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f2', label: 'Formula Group 2', placeholder: 'Equation + variable definitions + units...', x: 0.52, y: 0.13, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f3', label: 'Formula Group 3', placeholder: 'Equation + variable definitions + units...', x: 0.05, y: 0.36, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f4', label: 'Formula Group 4', placeholder: 'Equation + variable definitions + units...', x: 0.52, y: 0.36, w: 0.43, h: 0.21, shape: 'box'},
      {id: 'f5', label: 'Formula Group 5', placeholder: 'Equation + special conditions...', x: 0.05, y: 0.59, w: 0.43, h: 0.20, shape: 'box'},
      {id: 'f6', label: 'Formula Group 6', placeholder: 'Equation + sign conventions...', x: 0.52, y: 0.59, w: 0.43, h: 0.20, shape: 'box'},
      {id: 'constants', label: 'Constants, Units & Shortcuts', placeholder: 'c, h, R, g, quick approximations...', x: 0.05, y: 0.81, w: 0.90, h: 0.14, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'revisionplanner',
    name: 'Revision Planner',
    category: 'exam',
    tagline: 'Spaced revision schedule (Day 1 / 3 / 7 / Exam Eve) & weak spots',
    zones: [
      {id: 'exam', label: 'Exam & Target Date', placeholder: 'Subject, exam date & goal...', x: 0.05, y: 0.04, w: 0.90, h: 0.08, accent: true, shape: 'box'},
      {id: 'topics', label: 'Priority Syllabus Topics', placeholder: '[ ] Topic 1\n[ ] Topic 2\n[ ] Topic 3...', x: 0.05, y: 0.14, w: 0.43, h: 0.44, shape: 'box'},
      {id: 'schedule', label: 'Spaced Pass Tracker (D1 / D3 / D7)', placeholder: 'Pass 1:\nPass 2:\nPass 3:\nMock:', x: 0.52, y: 0.14, w: 0.43, h: 0.44, shape: 'box'},
      {id: 'weak', label: 'Weak Areas & Mistakes Log', placeholder: 'Topics that need extra drills...', x: 0.05, y: 0.60, w: 0.90, h: 0.18, shape: 'box'},
      {id: 'checklist', label: 'Night-Before Checklist', placeholder: 'Formulas, diagrams, high-yield cues...', x: 0.05, y: 0.80, w: 0.90, h: 0.15, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'annotated-diagram',
    name: 'Annotated Diagram Sheet',
    category: 'visual',
    tagline: 'Dot-grid hero diagram zone, color-tagged callout table & corner sketch strip',
    deviceMode: 'hybrid',
    zones: [
      {
        id: 'header',
        label: 'Lecture # / Title · Week / Date',
        placeholder: 'Lecture 04: Cell Signaling · Week 2',
        x: 0.04,
        y: 0.03,
        w: 0.92,
        h: 0.06,
        accent: true,
        shape: 'underline',
        tagOptions: ['Pre-lecture', 'Lab', 'Exam'],
      },
      {
        id: 'diagram',
        label: 'Diagram Hero Zone (Sketch or Ctrl+V Image)',
        placeholder: 'Paste a diagram (Ctrl+V) or sketch with stylus, then add callouts below…',
        x: 0.04,
        y: 0.105,
        w: 0.92,
        h: 0.40,
        shape: 'rounded',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'k1',
        label: 'Structure / Term',
        placeholder: 'Receptor / Part A',
        x: 0.04,
        y: 0.525,
        w: 0.24,
        h: 0.08,
        shape: 'rounded',
        pillColor: '#DCFCE7',
        bgMode: 'shaded',
      },
      {
        id: 'v1',
        label: 'Notes',
        placeholder: 'Location, defining feature & cue…',
        x: 0.295,
        y: 0.525,
        w: 0.665,
        h: 0.08,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'k2',
        label: 'Function / Role',
        placeholder: 'Primary role',
        x: 0.04,
        y: 0.618,
        w: 0.24,
        h: 0.08,
        shape: 'rounded',
        pillColor: '#FCE7F3',
        bgMode: 'shaded',
      },
      {
        id: 'v2',
        label: 'Notes',
        placeholder: 'Why it matters & what fails if disrupted…',
        x: 0.295,
        y: 0.618,
        w: 0.665,
        h: 0.08,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'k3',
        label: 'Key Mechanism',
        placeholder: 'Pathway / Step',
        x: 0.04,
        y: 0.711,
        w: 0.24,
        h: 0.08,
        shape: 'rounded',
        pillColor: '#FEF3C7',
        bgMode: 'shaded',
      },
      {
        id: 'v3',
        label: 'Notes',
        placeholder: 'Inputs, outputs, conditions & exam trap…',
        x: 0.295,
        y: 0.711,
        w: 0.665,
        h: 0.08,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'subconcepts',
        label: 'Sub-Concepts & Takeaway Bullets',
        placeholder: '• Sub-concept 1\n• Sub-concept 2\n• Quick memory hook…',
        x: 0.04,
        y: 0.81,
        w: 0.64,
        h: 0.15,
        shape: 'rounded',
        pillColor: '#DBEAFE',
        bgMode: 'shaded',
      },
      {
        id: 'miniSketch',
        label: 'Corner Sketch',
        placeholder: 'Mini sketch or paste icon…',
        x: 0.695,
        y: 0.81,
        w: 0.265,
        h: 0.15,
        shape: 'rounded',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
    ],
  },
  {
    id: 'visual-lecture-split',
    name: 'Visual Lecture Split',
    category: 'visual',
    tagline: '40/60 split with dot-grid visual lane on left & ruled notes on right',
    deviceMode: 'hybrid',
    zones: [
      {
        id: 'header',
        label: 'Lecture Topic & Date',
        placeholder: 'Topic, course code & date…',
        x: 0.04,
        y: 0.03,
        w: 0.92,
        h: 0.06,
        accent: true,
        shape: 'underline',
      },
      {
        id: 'visualLane',
        label: 'Visual Lane (Dot-Grid · Paste / Sketch)',
        placeholder: 'Draw quick diagrams, arrows, or paste slide snips (Ctrl+V)…',
        x: 0.04,
        y: 0.105,
        w: 0.36,
        h: 0.855,
        shape: 'rounded',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'notesLane',
        label: 'Lecture Notes',
        placeholder: 'Write structured explanations, definitions & examples alongside each visual…',
        x: 0.42,
        y: 0.105,
        w: 0.54,
        h: 0.855,
        shape: 'box',
        bgMode: 'ruled',
      },
    ],
  },
  {
    id: 'cheat-sheet',
    name: 'Cheat Sheet / One-Pager',
    category: 'exam',
    tagline: '3-column bento summary with color-coded headers, Common Traps & Exam Tips',
    deviceMode: 'typing',
    zones: [
      {
        id: 'header',
        label: 'Unit / Exam One-Pager Title',
        placeholder: 'Subject, chapter & exam date…',
        x: 0.04,
        y: 0.03,
        w: 0.92,
        h: 0.06,
        accent: true,
        shape: 'underline',
      },
      {
        id: 'col1',
        label: 'Core Concepts',
        placeholder: 'Definitions, rules, laws & mental models…',
        x: 0.04,
        y: 0.105,
        w: 0.293,
        h: 0.67,
        shape: 'rounded',
        pillColor: '#DBEAFE',
        bgMode: 'ruled',
      },
      {
        id: 'col2',
        label: 'Formulas & Syntax',
        placeholder: 'Equations, units, syntax & edge cases…',
        x: 0.353,
        y: 0.105,
        w: 0.294,
        h: 0.67,
        shape: 'rounded',
        pillColor: '#DCFCE7',
        bgMode: 'ruled',
      },
      {
        id: 'col3',
        label: 'Key Examples & Flow',
        placeholder: 'Short worked examples, comparisons or steps…',
        x: 0.667,
        y: 0.105,
        w: 0.293,
        h: 0.67,
        shape: 'rounded',
        pillColor: '#EDE9FE',
        bgMode: 'ruled',
      },
      {
        id: 'traps',
        label: 'Common Traps',
        placeholder: 'Mistakes people lose marks on…',
        x: 0.04,
        y: 0.795,
        w: 0.45,
        h: 0.165,
        shape: 'rounded',
        pillColor: '#FCE7F3',
        bgMode: 'shaded',
      },
      {
        id: 'tips',
        label: 'Exam Tips',
        placeholder: 'High-yield shortcuts & last-minute checks…',
        x: 0.51,
        y: 0.795,
        w: 0.45,
        h: 0.165,
        shape: 'rounded',
        pillColor: '#FEF3C7',
        bgMode: 'shaded',
      },
    ],
  },
  {
    id: 'worked-example',
    name: 'Worked Example (STEM & Code)',
    category: 'exam',
    tagline: 'Problem statement, Step/Logic vs Grid Working ledger & Final Answer footer',
    deviceMode: 'hybrid',
    zones: [
      {
        id: 'problem',
        label: 'Problem Statement',
        placeholder: 'Paste question, constraints, given values or function signature…',
        x: 0.04,
        y: 0.03,
        w: 0.92,
        h: 0.13,
        shape: 'rounded',
        pillColor: '#DBEAFE',
        bgMode: 'shaded',
        allowImagePaste: true,
      },
      {
        id: 'steps',
        label: 'Step / Logic',
        placeholder: '1. Identify given\n2. Choose rule/algo\n3. Solve step\n4. Check units/O(n)',
        x: 0.04,
        y: 0.18,
        w: 0.30,
        h: 0.60,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'working',
        label: 'Working / Code / Math',
        placeholder: 'Show algebra, derivation, pseudocode, or sketch free-body diagram…',
        x: 0.36,
        y: 0.18,
        w: 0.60,
        h: 0.60,
        shape: 'box',
        bgMode: 'grid',
        allowImagePaste: true,
      },
      {
        id: 'answer',
        label: 'Final Answer & Edge Cases',
        placeholder: 'Boxed result, units, complexity & boundary cases to verify…',
        x: 0.04,
        y: 0.80,
        w: 0.92,
        h: 0.16,
        shape: 'rounded',
        pillColor: '#DCFCE7',
        bgMode: 'shaded',
      },
    ],
  },
  {
    id: 'concept-card-grid',
    name: 'Concept Card Grid (2×3)',
    category: 'visual',
    tagline: 'Six study cards with tinted Term header, dot-grid visual & definition lines',
    deviceMode: 'hybrid',
    zones: [
      {
        id: 'header',
        label: 'Concept Deck Title',
        placeholder: 'Chapter / Vocabulary / Formula Set…',
        x: 0.04,
        y: 0.03,
        w: 0.92,
        h: 0.06,
        accent: true,
        shape: 'underline',
      },
      {
        id: 'c1_vis',
        label: '1 · Term / Formula',
        placeholder: 'Sketch or paste image…',
        x: 0.04,
        y: 0.105,
        w: 0.45,
        h: 0.115,
        shape: 'rounded',
        pillColor: '#DBEAFE',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'c1_def',
        label: 'Definition + Example',
        placeholder: 'Concise meaning & example…',
        x: 0.04,
        y: 0.225,
        w: 0.45,
        h: 0.145,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'c2_vis',
        label: '2 · Term / Formula',
        placeholder: 'Sketch or paste image…',
        x: 0.51,
        y: 0.105,
        w: 0.45,
        h: 0.115,
        shape: 'rounded',
        pillColor: '#DCFCE7',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'c2_def',
        label: 'Definition + Example',
        placeholder: 'Concise meaning & example…',
        x: 0.51,
        y: 0.225,
        w: 0.45,
        h: 0.145,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'c3_vis',
        label: '3 · Term / Formula',
        placeholder: 'Sketch or paste image…',
        x: 0.04,
        y: 0.39,
        w: 0.45,
        h: 0.115,
        shape: 'rounded',
        pillColor: '#FCE7F3',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'c3_def',
        label: 'Definition + Example',
        placeholder: 'Concise meaning & example…',
        x: 0.04,
        y: 0.51,
        w: 0.45,
        h: 0.145,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'c4_vis',
        label: '4 · Term / Formula',
        placeholder: 'Sketch or paste image…',
        x: 0.51,
        y: 0.39,
        w: 0.45,
        h: 0.115,
        shape: 'rounded',
        pillColor: '#FEF3C7',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'c4_def',
        label: 'Definition + Example',
        placeholder: 'Concise meaning & example…',
        x: 0.51,
        y: 0.51,
        w: 0.45,
        h: 0.145,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'c5_vis',
        label: '5 · Term / Formula',
        placeholder: 'Sketch or paste image…',
        x: 0.04,
        y: 0.675,
        w: 0.45,
        h: 0.115,
        shape: 'rounded',
        pillColor: '#EDE9FE',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'c5_def',
        label: 'Definition + Example',
        placeholder: 'Concise meaning & example…',
        x: 0.04,
        y: 0.795,
        w: 0.45,
        h: 0.145,
        shape: 'box',
        bgMode: 'ruled',
      },
      {
        id: 'c6_vis',
        label: '6 · Term / Formula',
        placeholder: 'Sketch or paste image…',
        x: 0.51,
        y: 0.675,
        w: 0.45,
        h: 0.115,
        shape: 'rounded',
        pillColor: '#CCFBF1',
        bgMode: 'dot-grid',
        allowImagePaste: true,
      },
      {
        id: 'c6_def',
        label: 'Definition + Example',
        placeholder: 'Concise meaning & example…',
        x: 0.51,
        y: 0.795,
        w: 0.45,
        h: 0.145,
        shape: 'box',
        bgMode: 'ruled',
      },
    ],
  },
  {
    id: 'error-log-recall',
    name: 'Error Log & Active Recall Sheet',
    category: 'exam',
    tagline: '4-column mistake tracker with Day 1 / Day 3 / Day 7 spaced recall strip',
    deviceMode: 'typing',
    zones: [
      {
        id: 'header',
        label: 'Test / Topic & Date',
        placeholder: 'Mock test, chapter or problem set…',
        x: 0.04,
        y: 0.03,
        w: 0.92,
        h: 0.06,
        accent: true,
        shape: 'underline',
      },
      {
        id: 'topic',
        label: 'Question / Topic',
        placeholder: 'Q# or concept name…',
        x: 0.04,
        y: 0.11,
        w: 0.205,
        h: 0.72,
        shape: 'rounded',
        pillColor: '#DBEAFE',
        bgMode: 'ruled',
      },
      {
        id: 'mistake',
        label: 'My Mistake',
        placeholder: 'What I wrote or assumed wrong…',
        x: 0.26,
        y: 0.11,
        w: 0.225,
        h: 0.72,
        shape: 'rounded',
        pillColor: '#FCE7F3',
        bgMode: 'ruled',
      },
      {
        id: 'why',
        label: 'Why It Happened',
        placeholder: 'Concept gap, careless slip, time pressure…',
        x: 0.50,
        y: 0.11,
        w: 0.225,
        h: 0.72,
        shape: 'rounded',
        pillColor: '#FEF3C7',
        bgMode: 'ruled',
      },
      {
        id: 'fix',
        label: 'Correct Concept / Fix',
        placeholder: 'Right answer, rule & prevention cue…',
        x: 0.74,
        y: 0.11,
        w: 0.22,
        h: 0.72,
        shape: 'rounded',
        pillColor: '#DCFCE7',
        bgMode: 'ruled',
      },
      {
        id: 'review',
        label: 'Spaced Recall Check-In',
        placeholder: 'Mark each pass complete and note remaining weak spots…',
        x: 0.04,
        y: 0.85,
        w: 0.92,
        h: 0.11,
        shape: 'rounded',
        bgMode: 'shaded',
        checkboxStrip: ['Day 1', 'Day 3', 'Day 7'],
      },
    ],
  },
];

/**
 * Writable definitions for ALL notebook paper styles & Indian school copies
 * so every single created/appended notebook page uses the shared TemplatePage
 * and is 100% writable (never art-only).
 */
export const PAPER_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'ruled',
    name: 'Single-Line Ruled',
    category: 'structured',
    tagline: 'Single-line notebook sheet with editable header and ruled writing area',
    zones: [
      {id: 'topic', label: 'Topic / Subject', placeholder: 'Chapter or topic...', x: 0.12, y: 0.015, w: 0.56, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YYYY', x: 0.70, y: 0.015, w: 0.14, h: 0.058, accent: true, shape: 'box'},
      {id: 'pageNo', label: 'Page', placeholder: '01', x: 0.85, y: 0.015, w: 0.11, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Notes', placeholder: 'Click anywhere to type directly on the ruled lines, or draw with stylus...', x: 0.12, y: 0.088, w: 0.84, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'school-copy',
    name: 'Indian School Copy',
    category: 'structured',
    tagline: 'Cream register with double red margin, Date/Page box & ruled body',
    zones: [
      {id: 'topic', label: 'Subject / Topic', placeholder: 'Class, Subject & Chapter...', x: 0.14, y: 0.015, w: 0.54, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.14, h: 0.058, accent: true, shape: 'box'},
      {id: 'pageNo', label: 'Page', placeholder: '01', x: 0.85, y: 0.015, w: 0.11, h: 0.058, accent: true, shape: 'box'},
      {id: 'marginNotes', label: 'Q / Mrk', placeholder: 'Q1.', x: 0.02, y: 0.088, w: 0.10, h: 0.872, shape: 'box'},
      {id: 'body', label: 'Register Lines', placeholder: 'Write your classwork or answers on the ruled lines...', x: 0.14, y: 0.088, w: 0.82, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'double-line',
    name: 'Double-Line (Hindi Copy)',
    category: 'structured',
    tagline: 'Paired parallel guide lines for Hindi & clean handwriting',
    zones: [
      {id: 'topic', label: 'विषय / Topic', placeholder: 'पाठ या विषय...', x: 0.12, y: 0.015, w: 0.56, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'दिनांक / Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.14, h: 0.058, accent: true, shape: 'box'},
      {id: 'pageNo', label: 'Page', placeholder: '01', x: 0.85, y: 0.015, w: 0.11, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Double-Line Writing', placeholder: 'यहाँ लिखें या टाइप करें...', x: 0.12, y: 0.088, w: 0.84, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'four-line',
    name: 'Four-Line (English Copy)',
    category: 'structured',
    tagline: 'Four-line handwriting grid with editable header',
    zones: [
      {id: 'topic', label: 'Topic / Name', placeholder: 'Lesson or Name...', x: 0.12, y: 0.015, w: 0.56, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.14, h: 0.058, accent: true, shape: 'box'},
      {id: 'pageNo', label: 'Page', placeholder: '01', x: 0.85, y: 0.015, w: 0.11, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Four-Line Practice', placeholder: 'Type or write with stylus on the four-line guides...', x: 0.12, y: 0.088, w: 0.84, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'grid',
    name: 'Square Grid (Maths)',
    category: 'structured',
    tagline: 'Maths square grid with editable title and calculation area',
    zones: [
      {id: 'topic', label: 'Exercise / Topic', placeholder: 'Maths Exercise...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.14, h: 0.058, accent: true, shape: 'box'},
      {id: 'pageNo', label: 'Page', placeholder: '01', x: 0.85, y: 0.015, w: 0.10, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Grid Workspace', placeholder: 'Work through steps, equations, or sketch diagrams...', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'graph',
    name: 'Graph Paper (5×5 mm)',
    category: 'visual',
    tagline: '5×5 millimetre graph sheet with scale box and plotting workspace',
    zones: [
      {id: 'topic', label: 'Graph Title', placeholder: 'Experiment / Plot Title...', x: 0.05, y: 0.015, w: 0.55, h: 0.058, accent: true, shape: 'underline'},
      {id: 'scale', label: 'Scale (X / Y)', placeholder: '1 cm = ...', x: 0.62, y: 0.015, w: 0.33, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Graph Plot & Observations', placeholder: 'Label axes, plot with stylus, or type observations...', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'dotted',
    name: 'Dot Grid',
    category: 'visual',
    tagline: 'Bullet-journal dot grid with editable header & flexible notes area',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Page title...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Dot Grid Notes', placeholder: 'Type structured notes, checklists, or draw freely...', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'blank',
    name: 'Blank Sheet',
    category: 'visual',
    tagline: 'Clean MS Word-style empty sheet — no lines, margins, or headers',
    zones: [
      {id: 'body', label: 'Blank Sheet', placeholder: 'Click anywhere to start typing…', x: 0.06, y: 0.05, w: 0.88, h: 0.90, shape: 'box'},
    ],
  },
  {
    id: 'visual-cornell',
    name: 'Visual Cornell Notebook',
    category: 'structured',
    tagline: 'Name/Date/Subject/Topic header, Cue & Notes columns + Summary',
    zones: [
      {id: 'topic', label: 'Topic & Subject', placeholder: 'Chapter / Lecture...', x: 0.05, y: 0.02, w: 0.58, h: 0.06, accent: true, shape: 'box'},
      {id: 'date', label: 'Name & Date', placeholder: 'Name · DD/MM/YY', x: 0.65, y: 0.02, w: 0.30, h: 0.06, accent: true, shape: 'box'},
      {id: 'cues', label: 'Cues & Questions', placeholder: 'Key prompts, recall questions...', x: 0.05, y: 0.095, w: 0.28, h: 0.67, shape: 'box'},
      {id: 'notes', label: 'Class Notes', placeholder: 'Detailed explanations, formulas, diagrams...', x: 0.35, y: 0.095, w: 0.60, h: 0.67, shape: 'box'},
      {id: 'summary', label: 'Summary', placeholder: 'Key takeaway in 2–3 sentences...', x: 0.05, y: 0.785, w: 0.90, h: 0.175, accent: true, shape: 'box'},
    ],
  },
  {
    id: 'visual-sketch',
    name: 'Visual Sketch / Freeform',
    category: 'visual',
    tagline: 'Framed drawing & diagramming canvas with editable header',
    zones: [
      {id: 'topic', label: 'Sketch / Diagram Title', placeholder: 'Diagram title...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date / Page', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Sketch & Notes Canvas', placeholder: 'Sketch with stylus or click to type annotations...', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'rounded'},
    ],
  },
  // Aesthetic Pastel, Neutral & Dark-Mode Paper Variants
  {
    id: 'grid-light-pastel',
    name: 'Soft Off-White Grid',
    category: 'visual',
    tagline: 'Warm off-white paper with crisp thin neutral grid for neat science notes',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Notes title...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Grid Notes', placeholder: 'Type notes, label diagrams, or sketch on the off-white grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'grid-pastel-pink',
    name: 'Pastel Pink Grid',
    category: 'visual',
    tagline: 'Aesthetic blush pink paper with fine rose grid for anatomy & study sheets',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Topic or chapter...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Pastel Pink Grid', placeholder: 'Type notes, label diagrams, or draw on the pastel pink grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'grid-neutral',
    name: 'Warm Neutral Grid',
    category: 'visual',
    tagline: 'Soft stone-grey neutral tone with balanced low-glare grid lines',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Notes title...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Neutral Grid', placeholder: 'Type notes, formulas, or sketch on the warm neutral grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'grid-dark-charcoal',
    name: 'Dark-Mode Charcoal Grid',
    category: 'visual',
    tagline: 'Deep charcoal page with subtle low-contrast grid — pairs with light ink',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Night study topic...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Charcoal Grid', placeholder: 'Type in crisp light ink or draw on the dark charcoal grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'grid-dark-black',
    name: 'Dark-Mode Obsidian Grid',
    category: 'visual',
    tagline: 'Deep black OLED-friendly grid for night study with bright ink contrast',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Night study topic...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Obsidian Grid', placeholder: 'Type in crisp light ink or draw on the black obsidian grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'lined-pastel-pink',
    name: 'Pastel Pink Lined',
    category: 'structured',
    tagline: 'Blush pastel ruled lines with matching accent margin',
    zones: [
      {id: 'topic', label: 'Topic / Subject', placeholder: 'Chapter or topic...', x: 0.12, y: 0.015, w: 0.56, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YYYY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Pastel Pink Lined', placeholder: 'Click anywhere to type on the pastel pink lines, or draw with stylus…', x: 0.12, y: 0.088, w: 0.84, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'lined-dark-charcoal',
    name: 'Dark-Mode Charcoal Lined',
    category: 'structured',
    tagline: 'Dark charcoal ruled paper with gentle low-glare lines for evening study',
    zones: [
      {id: 'topic', label: 'Topic / Subject', placeholder: 'Chapter or topic...', x: 0.12, y: 0.015, w: 0.56, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YYYY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Charcoal Lined', placeholder: 'Type in light ink on the dark charcoal lines, or draw with stylus…', x: 0.12, y: 0.088, w: 0.84, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'dotted-pastel-sage',
    name: 'Pastel Sage Dot Grid',
    category: 'visual',
    tagline: 'Calming sage-mint dotted paper for diagrams and bullet journaling',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Page title...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Sage Dot Grid', placeholder: 'Type notes, checklists, or sketch on the sage dot grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
  {
    id: 'dotted-dark-charcoal',
    name: 'Dark-Mode Charcoal Dot Grid',
    category: 'visual',
    tagline: 'Deep charcoal dot grid with crisp subtle guide dots for night notes',
    zones: [
      {id: 'topic', label: 'Title', placeholder: 'Night study title...', x: 0.05, y: 0.015, w: 0.63, h: 0.058, accent: true, shape: 'underline'},
      {id: 'date', label: 'Date', placeholder: 'DD/MM/YY', x: 0.70, y: 0.015, w: 0.25, h: 0.058, accent: true, shape: 'box'},
      {id: 'body', label: 'Charcoal Dot Grid', placeholder: 'Type in crisp light ink or sketch on the dark dot grid…', x: 0.05, y: 0.088, w: 0.90, h: 0.872, shape: 'box'},
    ],
  },
];

export const PAPER_TEMPLATE_IDS = new Set(PAPER_TEMPLATES.map((t) => t.id));

export const PDF_DRAWN_RULE_TEMPLATE_IDS = new Set([
  'ruled',
  'school-copy',
  'double-line',
  'four-line',
  'grid',
  'graph',
  'dotted',
  'grid-light-pastel',
  'grid-pastel-pink',
  'grid-neutral',
  'grid-dark-charcoal',
  'grid-dark-black',
  'lined-pastel-pink',
  'lined-dark-charcoal',
  'dotted-pastel-sage',
  'dotted-dark-charcoal',
  'visual-cornell',
  'visual-sketch',
]);

/**
 * Paper sheets (like Indian School Copy) start directly on the first ruled writing line
 * without consuming a row for a "REGISTER LINES" or "Q / Mrk" label strip.
 */
export function shouldHideZoneLabelBand(templateId: string, zoneId: string): boolean {
  if (!PAPER_TEMPLATE_IDS.has(templateId)) return false;
  return zoneId === 'body' || zoneId === 'marginNotes';
}

/**
 * Computes clean edge-to-edge connectors from the Mind Map `center` zone
 * to every branch zone — automatically updating when boxes are moved, resized, added, or removed.
 */
export function computeMindMapConnectors(
  zones: TemplateZoneDef[]
): TemplateConnectorDef[] {
  const center = zones.find((z) => z.id === 'center') ?? zones[0];
  if (!center) return [];
  const ccx = center.x + center.w / 2;
  const ccy = center.y + center.h / 2;
  const out: TemplateConnectorDef[] = [];

  for (const br of zones) {
    if (br.id === center.id) continue;
    const bcx = br.x + br.w / 2;
    const bcy = br.y + br.h / 2;
    const dx = bcx - ccx;
    const dy = bcy - ccy;

    // Anchor on the box boundary facing the opposite box
    const pickEdge = (box: TemplateZoneDef, vx: number, vy: number) => {
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      if (Math.abs(vx) < 0.0001 && Math.abs(vy) < 0.0001) return {x: cx, y: cy};
      const hw = box.w / 2;
      const hh = box.h / 2;
      const sx = Math.abs(vx) > 0.0001 ? hw / Math.abs(vx) : Infinity;
      const sy = Math.abs(vy) > 0.0001 ? hh / Math.abs(vy) : Infinity;
      const t = Math.min(sx, sy);
      return {x: cx + vx * t, y: cy + vy * t};
    };

    const p1 = pickEdge(center, dx, dy);
    const p2 = pickEdge(br, -dx, -dy);
    out.push({x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y});
  }
  return out;
}

export function getTemplateById(
  id: string,
  customTemplates: TemplateDefinition[] = []
): TemplateDefinition | undefined {
  return (
    BUILTIN_TEMPLATES.find((t) => t.id === id) ??
    PAPER_TEMPLATES.find((t) => t.id === id) ??
    customTemplates.find((t) => t.id === id)
  );
}

/**
 * Guarantees EVERY template ID (study template, Indian school paper template, or custom)
 * resolves to a non-empty writable TemplateDefinition — no template can ever be art-only.
 */
export function getWritableTemplateDefinition(
  id: string,
  customTemplates: TemplateDefinition[] = []
): TemplateDefinition {
  const found = getTemplateById(id, customTemplates);
  if (found && found.zones.length > 0) return found;
  return PAPER_TEMPLATES[0];
}

/* -------------------------------------------------------------------------- */
/* IndexedDB Storage (with seamless in-memory fallback for Node tests)        */
/* -------------------------------------------------------------------------- */

interface TemplatesDBSchema extends DBSchema {
  customTemplates: {
    key: string;
    value: TemplateDefinition;
  };
  instances: {
    key: string;
    value: TemplatePageInstance;
    indexes: {
      'by-doc': string;
    };
  };
}

const TEMPLATES_DB_NAME = 'folioforge_templates_v1';
const TEMPLATES_DB_VERSION = 1;

const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const memCustomTemplates = new Map<string, TemplateDefinition>();
const memInstances = new Map<string, TemplatePageInstance>();

let dbPromise: Promise<IDBPDatabase<TemplatesDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<TemplatesDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TemplatesDBSchema>(
      TEMPLATES_DB_NAME,
      TEMPLATES_DB_VERSION,
      {
        upgrade(db) {
          if (!db.objectStoreNames.contains('customTemplates')) {
            db.createObjectStore('customTemplates', {keyPath: 'id'});
          }
          if (!db.objectStoreNames.contains('instances')) {
            const store = db.createObjectStore('instances', {keyPath: 'id'});
            store.createIndex('by-doc', 'docKey');
          }
        },
      }
    );
  }
  return dbPromise;
}

export function __resetInMemoryTemplatesForTests(): void {
  memCustomTemplates.clear();
  memInstances.clear();
}

export async function listCustomTemplates(): Promise<TemplateDefinition[]> {
  if (!hasIndexedDb()) {
    return Array.from(memCustomTemplates.values()).sort(
      (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
    );
  }
  const db = await getDb();
  const rows = await db.getAll('customTemplates');
  return rows.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function saveCustomTemplate(
  template: TemplateDefinition
): Promise<TemplateDefinition> {
  const clean: TemplateDefinition = {
    ...template,
    id:
      template.id ||
      `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    category: 'custom',
    isCustom: true,
    createdAt: template.createdAt ?? Date.now(),
  };
  if (!hasIndexedDb()) {
    memCustomTemplates.set(clean.id, clean);
    return clean;
  }
  const db = await getDb();
  await db.put('customTemplates', clean);
  return clean;
}

export async function deleteCustomTemplate(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memCustomTemplates.delete(id);
    return;
  }
  const db = await getDb();
  await db.delete('customTemplates', id);
}

export async function listTemplateInstancesForDoc(
  docKey: string
): Promise<TemplatePageInstance[]> {
  if (!docKey) return [];
  if (!hasIndexedDb()) {
    return Array.from(memInstances.values())
      .filter((i) => i.docKey === docKey)
      .sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt);
  }
  const db = await getDb();
  const rows = await db.getAllFromIndex('instances', 'by-doc', docKey);
  return rows.sort(
    (a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt
  );
}

export async function listAllTemplateInstances(): Promise<
  TemplatePageInstance[]
> {
  if (!hasIndexedDb()) {
    return Array.from(memInstances.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
  }
  const db = await getDb();
  const rows = await db.getAll('instances');
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveTemplateInstance(
  instance: TemplatePageInstance
): Promise<TemplatePageInstance> {
  const clean: TemplatePageInstance = {
    ...instance,
    updatedAt: Date.now(),
  };
  if (!hasIndexedDb()) {
    memInstances.set(clean.id, clean);
    return clean;
  }
  const db = await getDb();
  await db.put('instances', clean);
  return clean;
}

export async function deleteTemplateInstance(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    memInstances.delete(id);
    return;
  }
  const db = await getDb();
  await db.delete('instances', id);
}

export function createTemplateInstanceFromDef(
  def: TemplateDefinition,
  docKey: string,
  pageNumber: number,
  placement: TemplatePlacementMode = 'studio'
): TemplatePageInstance {
  const now = Date.now();
  return {
    id: `tpl-${now}-${Math.random().toString(36).slice(2, 6)}`,
    docKey,
    pageNumber,
    templateId: def.id,
    title: `${def.name} · Page ${pageNumber}`,
    placement,
    zoneValues: {},
    stylusStrokes: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateTemplateInstance(
  source: TemplatePageInstance,
  targetPageNumber?: number
): TemplatePageInstance {
  const now = Date.now();
  return {
    ...source,
    id: `tpl-${now}-${Math.random().toString(36).slice(2, 6)}`,
    pageNumber: targetPageNumber ?? source.pageNumber,
    title: `${source.title} (Copy)`,
    placement: 'studio',
    zoneValues: {...source.zoneValues},
    stylusStrokes: source.stylusStrokes.map((s) => ({
      ...s,
      id: `${s.id}-cp-${Math.random().toString(36).slice(2, 5)}`,
      points: s.points.map((p) => ({...p})),
    })),
    createdAt: now,
    updatedAt: now,
  };
}

/* -------------------------------------------------------------------------- */
/* Offline PDF Export & In-Document Page Insertion (@cantoo/pdf-lib)          */
/* -------------------------------------------------------------------------- */

function toPdfRgb(hex: string) {
  const [r, g, b] = hexToRgbTuple(hex);
  return rgb(r / 255, g / 255, b / 255);
}

function safePdfText(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, ' ');
}

function wrapZoneLinesMixed(
  text: string,
  fontSet: EmbeddedPdfFontSet,
  fontSize: number,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    const clean = para.replace(/\r/g, '').trim();
    if (!clean) {
      out.push('');
      continue;
    }
    const words = clean.split(/\s+/);
    let current = '';
    for (const w of words) {
      const trial = current ? `${current} ${w}` : w;
      if (measureMixedScriptWidth(fontSet, trial, fontSize) <= maxWidth || !current) {
        current = trial;
      } else {
        out.push(current);
        current = w;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

function paintPaperPattern(
  page: PDFPage,
  theme: NotebookCustomTheme,
  width: number,
  height: number,
  defId: string,
  grid: TemplateGridMetrics
): void {
  const paperRgb = toPdfRgb(theme.paperColor);
  const lineRgb = toPdfRgb(theme.lineColor);
  const marginRgb = toPdfRgb(theme.marginColor);
  const darkPaper = isHexDark(theme.paperColor);
  page.drawRectangle({x: 0, y: 0, width, height, color: paperRgb});

  if (defId === 'blank' || defId === 'mindmap') return;

  const isPaperCopy = PAPER_TEMPLATE_IDS.has(defId);
  const opacity = darkPaper ? 0.25 : 0.38;

  if (isPaperCopy && defId !== 'grid' && defId !== 'graph' && defId !== 'dotted' && defId !== 'visual-cornell' && defId !== 'visual-sketch') {
    const marginX = Math.max(62, width * 0.125);
    const headerY = height * (1 - 0.081);
    page.drawLine({
      start: {x: 0, y: headerY},
      end: {x: width, y: headerY},
      thickness: 0.85,
      color: marginRgb,
      opacity: 0.72,
    });
    if (defId === 'school-copy') {
      page.drawLine({
        start: {x: 0, y: headerY - 3},
        end: {x: width, y: headerY - 3},
        thickness: 0.65,
        color: marginRgb,
        opacity: 0.55,
      });
    }
    page.drawLine({
      start: {x: marginX, y: 0},
      end: {x: marginX, y: height},
      thickness: 0.85,
      color: marginRgb,
      opacity: 0.72,
    });
    if (defId === 'school-copy') {
      page.drawLine({
        start: {x: marginX + 3, y: 0},
        end: {x: marginX + 3, y: height},
        thickness: 0.65,
        color: marginRgb,
        opacity: 0.55,
      });
    }
  } else if (defId === 'grid' || theme.paperStyle === 'grid') {
    const step = grid.lineUnitPx;
    for (let x = 24; x <= width - 24; x += step) {
      page.drawLine({
        start: {x, y: 24},
        end: {x, y: height - 24},
        thickness: 0.4,
        color: lineRgb,
        opacity: opacity * 0.75,
      });
    }
  }
}

/**
 * Stamps a TemplatePageInstance's editable fields, Mind Map connectors, zone images,
 * and stylus ink onto a PDFPage with a dedicated `labelBandH` so ruled lines NEVER cross labels.
 */
export async function stampTemplateInstanceOnPdfPage(
  pdfDoc: PDFDocument,
  page: PDFPage,
  instance: TemplatePageInstance,
  def: TemplateDefinition,
  theme: NotebookCustomTheme = DEFAULT_NOTEBOOK_THEME,
  opts?: {paintPaper?: boolean; skipEmptyText?: boolean}
): Promise<void> {
  const {width, height} = page.getSize();
  const writingStyle = getWritingStyleForTemplate(theme, def.id);
  const effectiveThemeForTemplate: NotebookCustomTheme = {
    ...theme,
    fontFamily: writingStyle.fontFamily,
    fontSizeRatio: writingStyle.fontSizeRatio,
    inkStyleId: writingStyle.inkStyleId,
    inkColor: resolveEffectiveInkColor({
      paperColor: theme.paperColor,
      inkColor: writingStyle.inkColor,
      inkStyleId: writingStyle.inkStyleId,
    }),
    inkTexture: writingStyle.inkTexture,
    pencilGrain: writingStyle.pencilGrain,
    baselineWobble: writingStyle.baselineWobble,
  };
  const allSampleText = Object.values(instance.zoneValues ?? {}).join(' ');
  const fontSet = await embedPdfFontSet(pdfDoc, writingStyle.fontFamily, {
    sampleText: allSampleText,
  });
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const alignOffsetPx = getThemeLineAlignment(
    effectiveThemeForTemplate,
    def.id,
    writingStyle.fontFamily
  );
  const grid = computeTemplateGridMetrics(
    width,
    effectiveThemeForTemplate.lineHeight || 24,
    {
      fontFamily: writingStyle.fontFamily,
      fontSizeRatio: writingStyle.fontSizeRatio,
      sampleText: allSampleText,
      lineAlignmentPx: alignOffsetPx,
    }
  );

  if (opts?.paintPaper !== false) {
    paintPaperPattern(page, effectiveThemeForTemplate, width, height, def.id, grid);
  }

  const inkHex = effectiveThemeForTemplate.inkColor;
  const inkRgb = toPdfRgb(inkHex);
  const [inkR, inkG, inkB] = hexToRgbTuple(inkHex);
  const inkTuple: [number, number, number] = [inkR / 255, inkG / 255, inkB / 255];
  const marginRgb = toPdfRgb(theme.marginColor);
  const lineRgb = toPdfRgb(theme.lineColor);
  const paperRgb = toPdfRgb(theme.paperColor);
  const darkPaper = isHexDark(theme.paperColor);

  const activeZones =
    instance.customZones && instance.customZones.length > 0
      ? instance.customZones
      : def.zones;
  const activeConnectors =
    def.id === 'mindmap'
      ? computeMindMapConnectors(activeZones)
      : def.connectors ?? [];

  const isPaperSheet = PAPER_TEMPLATE_IDS.has(def.id);
  const effPadTop = isPaperSheet ? 0 : 20;
  const padBottom = isPaperSheet ? 0 : 16;
  const effUsableH = height - effPadTop - padBottom;

  // Draw connectors (Mind map, Flow, Cycle, Compare)
  for (const c of activeConnectors) {
    const sx = c.x1 * width;
    const sy = height - effPadTop - c.y1 * effUsableH;
    const ex = c.x2 * width;
    const ey = height - effPadTop - c.y2 * effUsableH;
    page.drawLine({
      start: {x: sx, y: sy},
      end: {x: ex, y: ey},
      thickness: 1.25,
      color: marginRgb,
      opacity: 0.78,
    });
    if (c.arrow) {
      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = 6;
      page.drawLine({
        start: {x: ex, y: ey},
        end: {
          x: ex - headLen * Math.cos(angle - Math.PI / 6),
          y: ey - headLen * Math.sin(angle - Math.PI / 6),
        },
        thickness: 1.15,
        color: marginRgb,
      });
      page.drawLine({
        start: {x: ex, y: ey},
        end: {
          x: ex - headLen * Math.cos(angle + Math.PI / 6),
          y: ey - headLen * Math.sin(angle + Math.PI / 6),
        },
        thickness: 1.15,
        color: marginRgb,
      });
    }
  }

  for (const zone of activeZones) {
    const zx = zone.x * width;
    const zw = zone.w * width;
    const zh = zone.h * effUsableH;
    const zyTop = height - effPadTop - zone.y * effUsableH;
    const zyBottom = zyTop - zh;
    const hideHeaderBand = shouldHideZoneLabelBand(def.id, zone.id);
    const labelBandH = hideHeaderBand ? 0 : grid.labelBandPx;
    const content = (instance.zoneValues[zone.id] ?? '').trim();
    const imgUrl = instance.zoneImages?.[zone.id];

    // When stamping over an already-painted PDF page, only draw zones that have content/images or custom mindmap layout
    const isOverlayOnly = opts?.paintPaper === false;
    if (isOverlayOnly && opts?.skipEmptyText && !content && !imgUrl && def.id !== 'mindmap') {
      continue;
    }

    if (!isOverlayOnly || def.id === 'mindmap') {
      if (!hideHeaderBand) {
        if (zone.shape === 'underline') {
          page.drawRectangle({
            x: zx,
            y: zyTop - labelBandH,
            width: zw,
            height: labelBandH,
            color: paperRgb,
            opacity: 0.94,
          });
          page.drawLine({
            start: {x: zx, y: zyBottom},
            end: {x: zx + zw, y: zyBottom},
            thickness: zone.accent ? 1.2 : 0.75,
            color: zone.accent ? marginRgb : lineRgb,
          });
        } else if (def.id === 'mindmap') {
          // Subtle box frame for Mind Map nodes
          page.drawRectangle({
            x: zx,
            y: zyBottom,
            width: zw,
            height: zh,
            borderColor: zone.accent ? marginRgb : lineRgb,
            borderWidth: zone.accent ? 0.9 : 0.65,
            color: zone.accent
              ? darkPaper
                ? rgb(0.14, 0.16, 0.21)
                : rgb(0.995, 0.985, 0.96)
              : paperRgb,
            opacity: zone.accent ? 0.88 : 0.65,
          });
          page.drawRectangle({
            x: zx + 0.6,
            y: zyTop - labelBandH,
            width: Math.max(1, zw - 1.2),
            height: Math.min(labelBandH - 0.6, zh - 1.2),
            color: zone.accent
              ? darkPaper
                ? rgb(0.18, 0.21, 0.28)
                : rgb(0.97, 0.95, 0.92)
              : paperRgb,
            opacity: 0.96,
          });
        }

        // Zone heading strictly inside labelBandH
        page.drawText(safePdfText(zone.label), {
          x: zx + 6,
          y: zyTop - Math.max(11, labelBandH * 0.65),
          size: 8.2,
          font: fontBold,
          color: zone.accent ? marginRgb : inkRgb,
        });
      }

      // Ruled guide lines strictly BELOW labelBandH aligned to ruleOffsetInLinePx
      if (zh > labelBandH + grid.lineUnitPx && theme.paperStyle !== 'plain' && def.id !== 'mindmap') {
        const step = grid.lineUnitPx;
        for (
          let ly = zyTop - labelBandH - grid.ruleOffsetInLinePx;
          ly >= zyBottom + 4;
          ly -= step
        ) {
          page.drawLine({
            start: {x: zx + 4, y: ly},
            end: {x: zx + zw - 4, y: ly},
            thickness: 0.4,
            color: lineRgb,
            opacity: 0.42,
          });
        }
      }
    }

    // Optional zone image
    let bodyStartTopY = zyTop - labelBandH;
    if (imgUrl && imgUrl.startsWith('data:image/')) {
      try {
        const b64 = imgUrl.split(',')[1] ?? '';
        const raw = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
        const isPng = imgUrl.startsWith('data:image/png');
        const embedded = isPng ? await pdfDoc.embedPng(raw) : await pdfDoc.embedJpg(raw);
        const maxImgH = Math.max(24, Math.min(zh - labelBandH - 12, zh * 0.48));
        const maxImgW = Math.max(24, zw - 12);
        const ratio = Math.min(maxImgW / embedded.width, maxImgH / embedded.height);
        const drawW = embedded.width * ratio;
        const drawH = embedded.height * ratio;
        page.drawImage(embedded, {
          x: zx + (zw - drawW) / 2,
          y: zyTop - labelBandH - 4 - drawH,
          width: drawW,
          height: drawH,
        });
        const imgLineSteps = Math.ceil((drawH + 6) / grid.lineUnitPx);
        bodyStartTopY = zyTop - labelBandH - imgLineSteps * grid.lineUnitPx;
      } catch {
        // Ignore invalid image dataUrl cleanly
      }
    }

    // Typed content strictly below labelBandH, aligned so baseline sits above ruleOffsetInLinePx
    if (content) {
      const bodySize = Math.max(8.5, Math.min(grid.fontSizePx, zh < 42 ? 10.5 : 16));
      const lineStep = grid.lineUnitPx;
      const lines = wrapZoneLinesMixed(content, fontSet, bodySize, Math.max(40, zw - 12));
      let cursorY = bodyStartTopY - grid.baselineInLinePx;
      for (let li = 0; li < lines.length; li++) {
        const ln = lines[li];
        if (cursorY < zyBottom + 4) break;
        if (ln) {
          drawMixedScriptTextLine(page, fontSet, ln, {
            x: zx + 6,
            y: cursorY,
            size: bodySize,
            colorRgb: inkTuple,
            seedKey: `${instance.id}::${zone.id}`,
            lineIndex: li,
            baselineWobble: writingStyle.baselineWobble,
            inkTexture: writingStyle.inkTexture,
            pencilGrain: writingStyle.pencilGrain,
          });
        }
        cursorY -= lineStep;
      }
    }
  }

  // Bake Stylus Doodle ink strokes drawn on this template sheet
  for (const stroke of instance.stylusStrokes) {
    addStylusStrokeToPdfPage(pdfDoc, page, stroke);
  }
}

export async function exportTemplateInstanceToPdf(
  instance: TemplatePageInstance,
  def: TemplateDefinition,
  theme: NotebookCustomTheme = DEFAULT_NOTEBOOK_THEME
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage(PageSizes.A4);
  await stampTemplateInstanceOnPdfPage(pdfDoc, page, instance, def, theme, {
    paintPaper: true,
  });
  return pdfDoc.save();
}

/**
 * Inserts a rendered template page directly into an existing PDF document after `afterPageNumber`.
 */
export async function insertTemplatePageIntoPdf(
  sourcePdfBytes: Uint8Array,
  afterPageNumber: number,
  instance: TemplatePageInstance,
  def: TemplateDefinition,
  theme: NotebookCustomTheme = DEFAULT_NOTEBOOK_THEME
): Promise<Uint8Array> {
  const [targetDoc, tplBytes] = await Promise.all([
    PDFDocument.load(sourcePdfBytes, {ignoreEncryption: true}),
    exportTemplateInstanceToPdf(instance, def, theme),
  ]);
  const tplDoc = await PDFDocument.load(tplBytes);
  const [copiedPage] = await targetDoc.copyPages(tplDoc, [0]);
  const insertIndex = Math.max(
    0,
    Math.min(targetDoc.getPageCount(), afterPageNumber)
  );
  targetDoc.insertPage(insertIndex, copiedPage);
  return targetDoc.save();
}
