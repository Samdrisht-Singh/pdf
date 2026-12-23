import {createWorker, OEM, type Block, type Worker as TesseractWorker} from 'tesseract.js';
import type {
  HandwritingCaseMode,
  HandwritingEngineId,
  HandwritingLanguage,
  HandwritingRecognitionResult,
  HandwritingWordAlternative,
  HandwritingWordResult,
  StylusStroke,
} from '../types/document';
import {
  isTrocrPackMarkedCached,
  probeSameOriginOnnxPack,
} from './handwritingPackEngine';
import {
  applyCaseMode,
  cleanupWordsWithLexicon,
  computeWordErrorRate,
  loadSavedDictionaryWords,
} from './handwritingLexiconEngine';
import {
  applyDeslantToStrokes,
  estimateSlantAngleRad,
  smoothStrokePointsPx,
} from './handwritingNeatenEngine';
import {resolveAppAssetUrl} from '../utils/assetUrl';
import {getLocalOcrAssetPaths} from './ocrEngine';

export {applyCaseMode, computeWordErrorRate};

// Minimal TypeScript typings for the optional browser Handwriting Recognition API
interface BrowserHandwritingPoint {
  x: number;
  y: number;
  t?: number;
}

interface BrowserHandwritingStroke {
  addPoint(point: BrowserHandwritingPoint): void;
}

interface BrowserHandwritingDrawing {
  addStroke(stroke: BrowserHandwritingStroke): void;
  getPrediction(): Promise<
    Array<{
      text: string;
      segmentationResult?: Array<{
        grapheme: string;
        beginIndex: number;
        endIndex: number;
        drawingSegments?: Array<{
          strokeIndex: number;
          beginPointIndex: number;
          endPointIndex: number;
        }>;
      }>;
    }>
  >;
}

interface BrowserHandwritingRecognizer {
  startDrawing(hints?: {
    recognitionType?: 'text' | 'per-character';
    inputType?: 'mouse' | 'stylus' | 'touch';
    alternatives?: number;
    textContext?: string;
  }): BrowserHandwritingDrawing;
  finish?: () => void;
}

interface NavigatorWithHandwriting {
  queryHandwritingRecognizerSupport?: (constraint: {
    languages?: string[];
    alternatives?: boolean;
    graphemeSet?: boolean;
  }) => Promise<{
    languages?: boolean;
    alternatives?: boolean;
    graphemeSet?: boolean;
    hints?: {
      alternatives?: boolean;
      inputType?: string[];
      recognitionType?: string[];
    };
  } | null>;
  createHandwritingRecognizer?: (constraint: {
    languages: string[];
  }) => Promise<BrowserHandwritingRecognizer>;
  HandwritingStroke?: new () => BrowserHandwritingStroke;
}

export interface EngineCapability {
  id: HandwritingEngineId;
  label: string;
  available: boolean;
  languages: string[];
  statusMessage: string;
  accuracySummary: string;
  isOffline: boolean;
}

export interface HandwritingEngineReport {
  activeEngineId: HandwritingEngineId;
  activeEngineLabel: string;
  browserApiSupported: boolean;
  browserApiSupportedLangs: string[];
  hasStrongEngine: boolean;
  engines: EngineCapability[];
}

export function hasStrongRecognizer(report: HandwritingEngineReport | null): boolean {
  if (!report) return false;
  return report.engines.some(
    (e) => (e.id === 'browser-api' || e.id === 'onnx-pack') && e.available
  );
}

export interface EngineBenchmarkRow {
  category: string;
  sampleCount: number;
  exactMatchPct: number;
  avgCerPct: number;
  note: string;
}

/**
 * Updated from real 20-sample headless Chromium benchmark (`scripts/test-handwriting-20-samples.ts`).
 * Reported honestly in Settings → Handwriting → Handwriting test page.
 */
export const TESSERACT_BENCHMARK_ROWS: EngineBenchmarkRow[] = [
  {category: 'Neat block print (EN)', sampleCount: 5, exactMatchPct: 80, avgCerPct: 15, note: '4/5 exact (HELLO, BOOK, NOTE, DATA)'},
  {category: 'Digits', sampleCount: 4, exactMatchPct: 75, avgCerPct: 13, note: '3/4 exact (2026, 731, 905; 48→43)'},
  {category: 'Slanted / quick writing', sampleCount: 6, exactMatchPct: 100, avgCerPct: 0, note: '6/6 exact (12°–21° slant corrected)'},
  {category: 'Lowercase / sentence', sampleCount: 3, exactMatchPct: 100, avgCerPct: 0, note: '3/3 exact (cat, note, NO NOTE)'},
  {category: 'Hindi print (Devanagari)', sampleCount: 2, exactMatchPct: 0, avgCerPct: 100, note: 'Low conf kept as ink (amber dot)'},
];

export interface GroupedWord {
  id: string;
  lineIndex: number;
  strokeIds: string[];
  strokes: StylusStroke[];
  /** Normalized bbox 0..1 */
  bbox: {x: number; y: number; w: number; h: number};
  /** Baseline Y in px */
  baselineY: number;
}

export interface GroupedLine {
  lineIndex: number;
  words: GroupedWord[];
  bbox: {x: number; y: number; w: number; h: number};
  baselineY: number;
  heightPx: number;
}

export interface RecognizeStrokesOptions {
  language: HandwritingLanguage;
  preferredEngine?: 'auto' | HandwritingEngineId;
  /** Keep as written (default), Sentence case, or UPPERCASE */
  caseMode?: HandwritingCaseMode;
  surfaceWidth: number;
  surfaceHeight: number;
  /** Optional notebook/template ruled line spacing in px for snapping suggested font size */
  ruledLineHeightPx?: number;
  /** Optional text context hint for browser API */
  textContext?: string;
  /** Extra words already on the page/document for smart lexicon clean-up */
  pageWords?: string[];
  /** Bypass personal vocab / dictionary cleanup (e.g. raw engine benchmark) */
  skipLexiconCleanup?: boolean;
}

export interface TextBoxRectPx {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WordBoxPx {
  id: string;
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const LOW_CONFIDENCE_THRESHOLD = 0.65;

const HW_LANG_TO_BCP47: Record<Exclude<HandwritingLanguage, 'auto'>, string> = {
  eng: 'en',
  hin: 'hi',
  pan: 'pa',
};

const DEVANAGARI_RE = /[\u0900-\u097F]/;

let hwWorkerInstance: Worker | null = null;
let hwWorkerFailed = false;
let hwWorkerQueue: Promise<unknown> = Promise.resolve();
let trocrWorkerInstance: Worker | null = null;
let trocrWorkerFailed = false;
let trocrWorkerQueue: Promise<unknown> = Promise.resolve();
let fallbackTessWorkerPromise: Map<string, Promise<TesseractWorker>> = new Map();
let reqCounter = 0;

function getBrowserHwNavigator(): NavigatorWithHandwriting | null {
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as NavigatorWithHandwriting;
}

function getStrokeBoundsPx(
  stroke: StylusStroke,
  w: number,
  h: number
): {minX: number; minY: number; maxX: number; maxY: number} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of stroke.points) {
    const px = pt.x * w;
    const py = pt.y * h;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
  }
  if (!Number.isFinite(minX)) {
    return {minX: 0, minY: 0, maxX: 0, maxY: 0};
  }
  return {minX, minY, maxX, maxY};
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/**
 * Pure stroke grouping into ordered lines and words using vertical overlap,
 * baseline alignment, and median character/stroke height spacing analysis.
 */
export function groupStrokesIntoLinesAndWords(
  strokes: StylusStroke[],
  surfaceWidth: number,
  surfaceHeight: number
): GroupedLine[] {
  const valid = strokes.filter((s) => s.points && s.points.length > 0);
  if (valid.length === 0) return [];

  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);

  const items = valid.map((stroke) => {
    const b = getStrokeBoundsPx(stroke, w, h);
    const bh = Math.max(2, b.maxY - b.minY);
    const bw = Math.max(2, b.maxX - b.minX);
    let firstT: number | null = null;
    let lastT: number | null = null;
    for (const pt of stroke.points) {
      if (typeof pt.t === 'number' && Number.isFinite(pt.t)) {
        if (firstT === null || pt.t < firstT) firstT = pt.t;
        if (lastT === null || pt.t > lastT) lastT = pt.t;
      }
    }
    return {
      stroke,
      ...b,
      bw,
      bh,
      centerY: (b.minY + b.maxY) / 2,
      firstT,
      lastT,
    };
  });

  const heights = items.map((it) => it.bh).filter((v) => v >= 6);
  const medH = Math.max(14, median(heights) || 28);

  // Sort top-to-bottom first to form lines
  const byY = [...items].sort((a, b) => a.centerY - b.centerY || a.minX - b.minX);

  type Bucket = {
    items: typeof items;
    minY: number;
    maxY: number;
    centerY: number;
  };
  const lineBuckets: Bucket[] = [];

  for (const item of byY) {
    let bestBucket: Bucket | null = null;
    let bestDist = Infinity;
    for (const bucket of lineBuckets) {
      const overlap =
        Math.min(bucket.maxY, item.maxY) - Math.max(bucket.minY, item.minY);
      const dist = Math.abs(bucket.centerY - item.centerY);
      const sameLine =
        overlap > Math.min(item.bh, bucket.maxY - bucket.minY) * 0.25 ||
        dist < medH * 0.68;
      if (sameLine && dist < bestDist) {
        bestDist = dist;
        bestBucket = bucket;
      }
    }
    if (bestBucket) {
      bestBucket.items.push(item);
      bestBucket.minY = Math.min(bestBucket.minY, item.minY);
      bestBucket.maxY = Math.max(bestBucket.maxY, item.maxY);
      bestBucket.centerY =
        bestBucket.items.reduce((acc, it) => acc + it.centerY, 0) /
        bestBucket.items.length;
    } else {
      lineBuckets.push({
        items: [item],
        minY: item.minY,
        maxY: item.maxY,
        centerY: item.centerY,
      });
    }
  }

  lineBuckets.sort((a, b) => a.centerY - b.centerY);

  return lineBuckets.map((bucket, lineIndex) => {
    const ordered = [...bucket.items].sort((a, b) => a.minX - b.minX);
    const lineH = Math.max(18, bucket.maxY - bucket.minY);
    const positiveGaps: number[] = [];
    for (let i = 1; i < ordered.length; i++) {
      const prevMax = Math.max(
        ...ordered.slice(0, i).map((it) => it.maxX)
      );
      const gap = ordered[i].minX - prevMax;
      if (gap > 1) positiveGaps.push(gap);
    }
    const sortedGaps = [...positiveGaps].sort((a, b) => a - b);
    const maxGap = sortedGaps[sortedGaps.length - 1] ?? 0;
    const typicalGap =
      sortedGaps.length >= 4
        ? sortedGaps[Math.floor(sortedGaps.length * 0.5)]
        : 0;
    const wordGapThreshold = Math.max(
      lineH * 0.5,
      typicalGap > 0 && maxGap > typicalGap * 1.9 ? typicalGap * 1.65 : lineH * 0.5
    );
    const wordGroups: Array<typeof ordered> = [];

    for (const item of ordered) {
      const current = wordGroups[wordGroups.length - 1];
      if (!current) {
        wordGroups.push([item]);
        continue;
      }
      const prevMaxX = Math.max(...current.map((it) => it.maxX));
      const prevLastT = current[current.length - 1]?.lastT ?? null;
      const gap = item.minX - prevMaxX;
      const timeGap =
        prevLastT !== null && item.firstT !== null ? item.firstT - prevLastT : 0;
      const splitByTimePause = timeGap > 850 && gap > lineH * 0.22;
      if (gap > wordGapThreshold || splitByTimePause) {
        wordGroups.push([item]);
      } else {
        current.push(item);
      }
    }

    const lineBaseline = median(ordered.map((it) => it.maxY));
    const lineMinX = Math.min(...ordered.map((it) => it.minX));
    const lineMaxX = Math.max(...ordered.map((it) => it.maxX));

    const words: GroupedWord[] = wordGroups.map((grp, wi) => {
      const gMinX = Math.min(...grp.map((it) => it.minX));
      const gMaxX = Math.max(...grp.map((it) => it.maxX));
      const gMinY = Math.min(...grp.map((it) => it.minY));
      const gMaxY = Math.max(...grp.map((it) => it.maxY));
      return {
        id: `hw-l${lineIndex}-w${wi}`,
        lineIndex,
        strokeIds: grp.map((it) => it.stroke.id),
        strokes: grp.map((it) => it.stroke),
        bbox: {
          x: Math.max(0, Math.min(1, gMinX / w)),
          y: Math.max(0, Math.min(1, gMinY / h)),
          w: Math.max(0.005, Math.min(1, (gMaxX - gMinX) / w)),
          h: Math.max(0.005, Math.min(1, (gMaxY - gMinY) / h)),
        },
        baselineY: median(grp.map((it) => it.maxY)),
      };
    });

    return {
      lineIndex,
      words,
      bbox: {
        x: Math.max(0, Math.min(1, lineMinX / w)),
        y: Math.max(0, Math.min(1, bucket.minY / h)),
        w: Math.max(0.005, Math.min(1, (lineMaxX - lineMinX) / w)),
        h: Math.max(0.005, Math.min(1, (bucket.maxY - bucket.minY) / h)),
      },
      baselineY: lineBaseline,
      heightPx: Math.max(12, bucket.maxY - bucket.minY),
    };
  });
}

/**
 * Detect a conservative back-and-forth zigzag scribble gesture drawn over an existing text box.
 * High threshold avoids erasing normal handwriting or underlines.
 */
export function detectScribbleGesture(
  stroke: StylusStroke,
  textBoxes: TextBoxRectPx[],
  surfaceWidth: number,
  surfaceHeight: number
): {matched: boolean; targetIds: string[]; reversals: number} {
  if (!stroke.points || stroke.points.length < 10 || textBoxes.length === 0) {
    return {matched: false, targetIds: [], reversals: 0};
  }
  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);
  const pts = stroke.points.map((pt) => ({x: pt.x * w, y: pt.y * h}));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let pathLen = 0;
  let reversals = 0;
  let lastDir = 0;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      const dx = p.x - pts[i - 1].x;
      const dy = p.y - pts[i - 1].y;
      pathLen += Math.hypot(dx, dy);
      if (Math.abs(dx) >= 4) {
        const dir = dx > 0 ? 1 : -1;
        if (lastDir !== 0 && dir !== lastDir) {
          reversals += 1;
        }
        lastDir = dir;
      }
    }
  }

  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const density = pathLen / Math.max(20, bw);
  const aspectOk = bw >= 22 && bh <= bw * 1.45;
  const isScribble = reversals >= 4 && density >= 2.8 && aspectOk;
  if (!isScribble) {
    return {matched: false, targetIds: [], reversals};
  }

  const targetIds = textBoxes
    .filter((tb) => {
      const overlapX = Math.max(0, Math.min(maxX, tb.x + tb.w) - Math.max(minX, tb.x));
      const overlapY = Math.max(0, Math.min(maxY, tb.y + tb.h) - Math.max(minY, tb.y));
      return overlapX >= 10 && overlapY >= 6;
    })
    .map((tb) => tb.id);

  return {matched: targetIds.length > 0, targetIds, reversals};
}

/**
 * Conservative split/join gesture detection between recognized words.
 * - Vertical slash inside a word -> split
 * - Horizontal connector bridging a gap between two adjacent words -> join
 */
export function detectSplitJoinGesture(
  stroke: StylusStroke,
  wordBoxes: WordBoxPx[],
  surfaceWidth: number,
  surfaceHeight: number
):
  | {kind: 'none'}
  | {kind: 'split'; wordId: string; splitRatio: number}
  | {kind: 'join'; leftWordId: string; rightWordId: string} {
  if (!stroke.points || stroke.points.length < 2 || wordBoxes.length === 0) {
    return {kind: 'none'};
  }
  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);
  const b = getStrokeBoundsPx(stroke, w, h);
  const bw = Math.max(1, b.maxX - b.minX);
  const bh = Math.max(1, b.maxY - b.minY);
  const midX = (b.minX + b.maxX) / 2;
  const midY = (b.minY + b.maxY) / 2;

  // Vertical slash through a single word to split it
  if (bh >= 22 && bw <= bh * 0.35) {
    for (const wb of wordBoxes) {
      if (
        midX > wb.x + wb.w * 0.15 &&
        midX < wb.x + wb.w * 0.85 &&
        b.minY < wb.y + wb.h * 0.25 &&
        b.maxY > wb.y + wb.h * 0.75
      ) {
        return {
          kind: 'split',
          wordId: wb.id,
          splitRatio: (midX - wb.x) / Math.max(1, wb.w),
        };
      }
    }
  }

  // Horizontal bridge connecting two adjacent words on the same line to join them
  if (bw >= 18 && bh <= bw * 0.35) {
    const sorted = [...wordBoxes].sort((a, bb) => a.x - bb.x);
    for (let i = 0; i < sorted.length - 1; i++) {
      const left = sorted[i];
      const right = sorted[i + 1];
      const sameLine =
        Math.abs(left.y + left.h / 2 - (right.y + right.h / 2)) <
        Math.max(left.h, right.h) * 0.75;
      if (!sameLine) continue;
      const touchesLeft = b.minX <= left.x + left.w + 8;
      const touchesRight = b.maxX >= right.x - 8;
      const insideVerticalBand =
        midY >= Math.min(left.y, right.y) - 6 &&
        midY <= Math.max(left.y + left.h, right.y + right.h) + 6;
      if (touchesLeft && touchesRight && insideVerticalBand) {
        return {kind: 'join', leftWordId: left.id, rightWordId: right.id};
      }
    }
  }

  return {kind: 'none'};
}

/**
 * Render stylus strokes onto a crisp high-contrast white offscreen canvas
 * scaled up for reliable Tesseract block-print fallback accuracy.
 */
export function renderStrokesToImageCanvas(
  strokes: StylusStroke[],
  surfaceWidth: number,
  surfaceHeight: number,
  options?: {
    paddingPx?: number;
    scale?: number;
    targetGlyphHeightPx?: number;
    maxWidthPx?: number;
    maxHeightPx?: number;
  }
): {
  canvas: HTMLCanvasElement;
  cropBoxPx: {x: number; y: number; w: number; h: number};
  scale: number;
} | null {
  if (typeof document === 'undefined' || strokes.length === 0) return null;
  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    const b = getStrokeBoundsPx(stroke, w, h);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  if (!Number.isFinite(minX)) return null;

  const rawW = Math.max(10, maxX - minX);
  const rawH = Math.max(10, maxY - minY);
  const maxWidthPx = options?.maxWidthPx ?? 1600;
  const maxHeightPx = options?.maxHeightPx ?? 480;
  const padCanvasPx = options?.paddingPx ?? 36;

  // Normalize glyph height right into Tesseract LSTM's sweet spot (~92px tall)
  // while preserving aspect ratio and NEVER clipping tall/wide strokes.
  let scale: number;
  if (typeof options?.scale === 'number') {
    const fitW = (maxWidthPx - padCanvasPx * 2) / rawW;
    const fitH = (maxHeightPx - padCanvasPx * 2) / rawH;
    scale = Math.max(0.2, Math.min(options.scale, fitW, fitH));
  } else {
    const targetH = options?.targetGlyphHeightPx ?? 92;
    const desiredScale = targetH / rawH;
    const fitW = (maxWidthPx - padCanvasPx * 2) / rawW;
    const fitH = (maxHeightPx - padCanvasPx * 2) / rawH;
    scale = Math.max(0.25, Math.min(4.5, desiredScale, fitW, fitH));
  }

  const padOrigPx = padCanvasPx / scale;
  const cropX = minX - padOrigPx;
  const cropY = minY - padOrigPx;
  const cropW = rawW + padOrigPx * 2;
  const cropH = rawH + padOrigPx * 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(96, Math.round(cropW * scale));
  canvas.height = Math.max(96, Math.round(cropH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Target stroke thickness ~8% of normalized glyph height (matches printed stems)
  const renderedGlyphH = rawH * scale;
  const targetCanvasStrokeW = Math.max(4.2, Math.min(11, renderedGlyphH * 0.085));
  const origStrokeW = targetCanvasStrokeW / scale;

  ctx.scale(scale, scale);
  ctx.translate(-cropX, -cropY);
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const stroke of strokes) {
    const rawPts = stroke.points;
    if (!rawPts || rawPts.length === 0) continue;
    const baseW = Math.max(origStrokeW, Math.min(origStrokeW * 1.35, stroke.width || origStrokeW));
    ctx.lineWidth = baseW;
    if (rawPts.length === 1) {
      ctx.beginPath();
      ctx.arc(rawPts[0].x * w, rawPts[0].y * h, baseW * 0.55, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const pts = smoothStrokePointsPx(
      rawPts.map((pt) => ({x: pt.x * w, y: pt.y * h, p: pt.p, t: pt.t})),
      1
    );
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  return {
    canvas,
    cropBoxPx: {x: cropX, y: cropY, w: cropW, h: cropH},
    scale,
  };
}

/**
 * Feature-detect all three recognition engines honestly with zero external network calls.
 */
export async function detectHandwritingEngines(): Promise<HandwritingEngineReport> {
  const nav = getBrowserHwNavigator();
  let browserApiSupported = false;
  const browserApiSupportedLangs: string[] = [];

  if (
    nav &&
    typeof nav.createHandwritingRecognizer === 'function' &&
    typeof nav.queryHandwritingRecognizerSupport === 'function'
  ) {
    for (const [code, bcp47] of Object.entries(HW_LANG_TO_BCP47)) {
      try {
        const res = await nav.queryHandwritingRecognizerSupport({
          languages: [bcp47],
          alternatives: true,
        });
        if (res?.languages) {
          browserApiSupported = true;
          browserApiSupportedLangs.push(code);
        }
      } catch {
        // Ignore individual language probe failures
      }
    }
  }

  const onnxProbe = await probeSameOriginOnnxPack();

  const engines: EngineCapability[] = [
    {
      id: 'browser-api',
      label: 'Browser Built-in Handwriting API',
      available: browserApiSupported,
      languages: browserApiSupportedLangs,
      statusMessage: browserApiSupported
        ? `Available on this device (${browserApiSupportedLangs.join(', ')}).`
        : 'Not available on this device/browser (missing navigator.createHandwritingRecognizer).',
      accuracySummary:
        'High accuracy for cursive & print stylus strokes with timing and pressure.',
      isOffline: true,
    },
    {
      id: 'onnx-pack',
      label: 'TrOCR Small Handwritten (INT8 ONNX)',
      available: onnxProbe.available,
      languages: ['eng'],
      statusMessage: onnxProbe.reason,
      accuracySummary:
        'MIT-licensed neural line recognizer for real cursive & print English (92 MB incl. WASM, cached offline).',
      isOffline: true,
    },
    {
      id: 'tesseract-fallback',
      label: 'Local Tesseract Block-Print Fallback',
      available: true,
      languages: ['eng', 'hin'],
      statusMessage:
        'Bundled offline in public/tesseract/ (English 2.9 MB; Hindi 1.4 MB limited print-only; Punjabi not bundled).',
      accuracySummary:
        'Best for neat block capitals & digits. Low accuracy for joined cursive.',
      isOffline: true,
    },
  ];

  const active =
    engines.find((e) => e.available) ?? engines[engines.length - 1];

  const hasStrongEngine = browserApiSupported || onnxProbe.available;

  return {
    activeEngineId: active.id,
    activeEngineLabel: active.label,
    browserApiSupported,
    browserApiSupportedLangs,
    hasStrongEngine,
    engines,
  };
}

function resolveSuggestedFontSize(
  medianLineHeightPx: number,
  ruledLineHeightPx?: number
): number {
  const raw = Math.max(11, Math.min(42, Math.round(medianLineHeightPx * 0.62)));
  if (!ruledLineHeightPx || ruledLineHeightPx < 16) return raw;
  // Keep text neatly inside the ruled line unit
  const maxForSingleLine = Math.round(ruledLineHeightPx * 0.85);
  return Math.max(11, Math.min(maxForSingleLine, raw));
}

async function recognizeWithBrowserApi(
  strokes: StylusStroke[],
  opts: RecognizeStrokesOptions,
  grouped: GroupedLine[]
): Promise<HandwritingRecognitionResult | null> {
  const nav = getBrowserHwNavigator();
  if (
    !nav ||
    typeof nav.createHandwritingRecognizer !== 'function' ||
    typeof nav.queryHandwritingRecognizerSupport !== 'function'
  ) {
    return null;
  }

  const targetLang =
    opts.language === 'auto' ? 'eng' : opts.language;
  const bcp47 = HW_LANG_TO_BCP47[targetLang];

  const support = await nav.queryHandwritingRecognizerSupport({
    languages: [bcp47],
    alternatives: true,
  });
  if (!support?.languages) return null;

  const start = performance.now();
  const recognizer = await nav.createHandwritingRecognizer({
    languages: [bcp47],
  });
  try {
    const dominantInput =
      strokes.find((s) => s.inputType === 'stylus')?.inputType ??
      strokes[0]?.inputType ??
      'stylus';
    const drawing = recognizer.startDrawing({
      recognitionType: 'text',
      inputType: dominantInput,
      alternatives: 5,
      textContext: opts.textContext,
    });

    const StrokeCtor =
      nav.HandwritingStroke ??
      (typeof window !== 'undefined'
        ? (window as unknown as {
            HandwritingStroke?: new () => BrowserHandwritingStroke;
          }).HandwritingStroke
        : undefined);
    if (!StrokeCtor) return null;

    let runningT = 0;
    for (const s of strokes) {
      const hs = new StrokeCtor();
      for (const pt of s.points) {
        runningT = typeof pt.t === 'number' ? pt.t : runningT + 12;
        hs.addPoint({
          x: pt.x * opts.surfaceWidth,
          y: pt.y * opts.surfaceHeight,
          t: runningT,
        });
      }
      drawing.addStroke(hs);
    }

    const predictions = await drawing.getPrediction();
    const top = predictions?.[0];
    if (!top?.text) return null;

    const allGroupedWords = grouped.flatMap((l) => l.words);
    const predictedTokens = top.text.trim().split(/\s+/).filter(Boolean);
    const altSentences = predictions.slice(0, 5).map((p) => p.text.trim());

    const words: HandwritingWordResult[] = predictedTokens.map((tok, idx) => {
      const gw = allGroupedWords[idx] ?? allGroupedWords[allGroupedWords.length - 1];
      const alts: HandwritingWordAlternative[] = [];
      altSentences.forEach((sent, sIdx) => {
        const cand = sent.split(/\s+/)[idx];
        if (cand && !alts.some((a) => a.text === cand)) {
          alts.push({
            text: cand,
            confidence: Math.max(0.35, 0.94 - sIdx * 0.14),
          });
        }
      });
      if (!alts.length) alts.push({text: tok, confidence: 0.88});
      const conf = alts[0]?.confidence ?? 0.88;
      return {
        id: `hw-b-${idx}-${tok}`,
        text: tok,
        confidence: conf,
        lowConfidence: conf < LOW_CONFIDENCE_THRESHOLD,
        bbox: gw?.bbox ?? {x: 0.05, y: 0.1, w: 0.25, h: 0.15},
        lineIndex: gw?.lineIndex ?? 0,
        alternatives: alts,
        strokeIds: gw?.strokeIds ?? strokes.map((s) => s.id),
      };
    });

    const lineHeightPx =
      median(grouped.map((l) => l.heightPx)) ||
      Math.round(opts.surfaceHeight * 0.12);
    const baselineY = grouped[0]?.baselineY ?? Math.round(opts.surfaceHeight * 0.72);

    return {
      text: top.text.trim(),
      words,
      engineUsed: 'browser-api',
      engineLabel: 'Browser Built-in Handwriting API',
      engineNote: `Recognized locally using device ${bcp47} recognizer with stroke timing.`,
      languageUsed: targetLang,
      latencyMs: Math.round(performance.now() - start),
      baselineY,
      lineHeightPx,
      suggestedFontSizePx: resolveSuggestedFontSize(
        lineHeightPx,
        opts.ruledLineHeightPx
      ),
      overallConfidence:
        words.reduce((acc, w) => acc + w.confidence, 0) /
        Math.max(1, words.length),
    };
  } finally {
    try {
      recognizer.finish?.();
    } catch {
      // ignore
    }
  }
}

interface WorkerRawResult {
  ok: boolean;
  text?: string;
  confidence?: number;
  words?: Array<{
    text: string;
    confidence: number;
    bbox: {x0: number; y0: number; x1: number; y1: number};
    choices: Array<{text: string; confidence: number}>;
  }>;
  error?: string;
  latencyMs: number;
}

function getOrCreateHandwritingWorker(): Worker | null {
  if (hwWorkerFailed || typeof Worker === 'undefined') return null;
  if (hwWorkerInstance) return hwWorkerInstance;
  try {
    hwWorkerInstance = new Worker(
      new URL('../workers/handwritingWorker.ts', import.meta.url),
      {type: 'module'}
    );
    return hwWorkerInstance;
  } catch {
    hwWorkerFailed = true;
    return null;
  }
}

function getOrCreateTrocrWorker(): Worker | null {
  if (trocrWorkerFailed || typeof Worker === 'undefined') return null;
  if (trocrWorkerInstance) return trocrWorkerInstance;
  try {
    trocrWorkerInstance = new Worker(
      new URL('../workers/trocrWorker.ts', import.meta.url),
      {type: 'module'}
    );
    return trocrWorkerInstance;
  } catch {
    trocrWorkerFailed = true;
    return null;
  }
}

function getAbsoluteAssetBase(relDir: string): string {
  const url = resolveAppAssetUrl(relDir);
  if (typeof window !== 'undefined') {
    return new URL(url, window.location.href).href;
  }
  return url;
}

function runTrocrInWorker(
  imageBytes: Uint8Array
): Promise<{ok: boolean; text?: string; error?: string; latencyMs: number}> {
  const exec = () =>
    new Promise<{ok: boolean; text?: string; error?: string; latencyMs: number}>((resolve) => {
      const worker = getOrCreateTrocrWorker();
      if (!worker) {
        resolve({ok: false, error: 'Web Worker unavailable.', latencyMs: 0});
        return;
      }
      const requestId = `trocr-req-${++reqCounter}`;
      const localModelBase = getAbsoluteAssetBase('handwriting/');
      const wasmBase = getAbsoluteAssetBase('handwriting/ort/');

      const onMessage = (ev: MessageEvent) => {
        const data = ev.data;
        if (!data || data.type !== 'result' || data.requestId !== requestId) return;
        window.clearTimeout(timeoutId);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        resolve({
          ok: Boolean(data.ok),
          text: data.text,
          error: data.error,
          latencyMs: data.latencyMs ?? 0,
        });
      };
      const onError = (err: ErrorEvent) => {
        window.clearTimeout(timeoutId);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        if (trocrWorkerInstance === worker) {
          trocrWorkerInstance = null;
        }
        resolve({
          ok: false,
          error: err?.message || 'TrOCR worker error.',
          latencyMs: 0,
        });
      };
      // Allow generous timeout for first cold load of quantized ONNX weights on tablets
      const timeoutId = window.setTimeout(() => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        if (trocrWorkerInstance === worker) {
          trocrWorkerInstance = null;
        }
        resolve({
          ok: false,
          error: 'TrOCR recognition timed out.',
          latencyMs: 45000,
        });
      }, 45000);

      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({
        type: 'recognize',
        requestId,
        localModelBase,
        wasmBase,
        modelDir: 'trocr-small-handwritten',
        imageBytes,
        imageMime: 'image/png',
      });
    });

  const queued = trocrWorkerQueue.then(exec, exec);
  trocrWorkerQueue = queued.then(
    () => undefined,
    () => undefined
  );
  return queued;
}

async function recognizeWithTrocrPack(
  strokes: StylusStroke[],
  opts: RecognizeStrokesOptions,
  grouped: GroupedLine[]
): Promise<HandwritingRecognitionResult | null> {
  if (opts.language === 'hin' || opts.language === 'pan') {
    // Honest language support: TrOCR small handwritten is English only
    return null;
  }
  const canTry =
    opts.preferredEngine === 'onnx-pack' || isTrocrPackMarkedCached();
  if (!canTry) return null;

  const start = performance.now();
  const w = Math.max(1, opts.surfaceWidth);
  const h = Math.max(1, opts.surfaceHeight);
  const lineGroups =
    grouped.length > 0
      ? grouped.map((gl) => ({
          lineIndex: gl.lineIndex,
          strokes: gl.words.flatMap((gw) => gw.strokes),
          wordGroups: gl.words,
        }))
      : [{lineIndex: 0, strokes, wordGroups: []}];

  const allWords: HandwritingWordResult[] = [];
  const lineTexts: string[] = [];

  for (const lg of lineGroups) {
    if (lg.strokes.length === 0) continue;
    const hasBulletStroke = lineStartsWithBulletOrDash(lg.strokes, w, h);
    let targetStrokes = lg.strokes;
    let targetWords = lg.wordGroups;
    if (hasBulletStroke && lg.strokes.length >= 3) {
      const sorted = [...lg.strokes].sort(
        (a, b) => getStrokeBoundsPx(a, w, h).minX - getStrokeBoundsPx(b, w, h).minX
      );
      const bulletId = sorted[0].id;
      targetStrokes = lg.strokes.filter((s) => s.id !== bulletId);
      targetWords = lg.wordGroups
        .map((wg) => ({
          ...wg,
          strokeIds: wg.strokeIds.filter((id) => id !== bulletId),
          strokes: wg.strokes.filter((s) => s.id !== bulletId),
        }))
        .filter((wg) => wg.strokes.length > 0);
    }

    const slantRad = estimateSlantAngleRad(targetStrokes, w, h);
    const normalized =
      Math.abs(slantRad) >= 0.08
        ? applyDeslantToStrokes(targetStrokes, slantRad, w, h)
        : targetStrokes;

    const rendered = renderStrokesToImageCanvas(normalized, w, h, {
      paddingPx: 32,
      targetGlyphHeightPx: 96,
      maxWidthPx: 1400,
      maxHeightPx: 384,
    });
    if (!rendered) continue;

    const pngBytes = await canvasToPngBytes(rendered.canvas);
    const rawRes = await runTrocrInWorker(pngBytes);
    if (!rawRes.ok) {
      if (opts.preferredEngine === 'onnx-pack') {
        throw new Error(rawRes.error || 'TrOCR ONNX pack failed.');
      }
      return null;
    }

    const lineText = (rawRes.text || '').replace(/\s+/g, ' ').trim();
    if (!lineText) continue;

    const formattedLine = hasBulletStroke
      ? formatRecognizedLinesWithBullets(`- ${lineText.replace(/^[-–—•*·]\s*/, '')}`)
      : formatRecognizedLinesWithBullets(lineText);
    lineTexts.push(formattedLine);

    const tokens = lineText.split(/\s+/).filter(Boolean);
    tokens.forEach((tok, idx) => {
      const gw = targetWords[idx] ?? targetWords[targetWords.length - 1];
      const baseConf = 0.82;
      allWords.push({
        id: `hw-tr-l${lg.lineIndex}-${idx}-${tok}`,
        text: tok,
        confidence: baseConf,
        lowConfidence: false,
        bbox: gw?.bbox ?? {x: 0.05, y: 0.1, w: 0.25, h: 0.15},
        lineIndex: lg.lineIndex,
        alternatives: [{text: tok, confidence: baseConf}],
        strokeIds: gw?.strokeIds ?? targetStrokes.map((s) => s.id),
      });
    });
  }

  const finalRaw = formatRecognizedLinesWithBullets(lineTexts.join('\n'));
  if (!finalRaw) return null;

  const lineHeightPx =
    median(grouped.map((l) => l.heightPx)) || Math.round(h * 0.12);
  const baselineY = grouped[0]?.baselineY ?? Math.round(h * 0.72);

  return {
    text: finalRaw,
    words: allWords,
    engineUsed: 'onnx-pack',
    engineLabel: 'TrOCR Small Handwritten (INT8 ONNX)',
    engineNote:
      'Recognized on-device in a Web Worker using self-hosted MIT TrOCR INT8 model (English).',
    languageUsed: 'eng',
    latencyMs: Math.round(performance.now() - start),
    baselineY,
    lineHeightPx,
    suggestedFontSizePx: resolveSuggestedFontSize(
      lineHeightPx,
      opts.ruledLineHeightPx
    ),
    overallConfidence:
      allWords.length > 0
        ? allWords.reduce((acc, wd) => acc + wd.confidence, 0) / allWords.length
        : 0.8,
  };
}

function runTesseractInWorker(
  imageBytes: Uint8Array,
  lang: 'eng' | 'hin' | 'eng+hin',
  psm: number
): Promise<WorkerRawResult> {
  const exec = () =>
    new Promise<WorkerRawResult>((resolve) => {
      const paths = getLocalOcrAssetPaths();
      const worker = getOrCreateHandwritingWorker();
      if (!worker) {
        void runTesseractDirectFallback(imageBytes, lang, psm).then(resolve);
        return;
      }

      const requestId = `hw-req-${++reqCounter}`;
      const onMessage = (ev: MessageEvent) => {
        const data = ev.data;
        if (!data || data.type !== 'result' || data.requestId !== requestId) return;
        window.clearTimeout(timeoutId);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        resolve({
          ok: Boolean(data.ok),
          text: data.text,
          confidence: data.confidence,
          words: data.words,
          error: data.error,
          latencyMs: data.latencyMs ?? 0,
        });
      };
      const onError = () => {
        window.clearTimeout(timeoutId);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        hwWorkerFailed = true;
        void runTesseractDirectFallback(imageBytes, lang, psm).then(resolve);
      };
      const timeoutId = window.setTimeout(() => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        resolve({
          ok: false,
          error: 'Recognition timed out.',
          latencyMs: 12000,
        });
      }, 12000);
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({
        type: 'recognize',
        requestId,
        imageBytes,
        imageMime: 'image/png',
        lang,
        workerPath: paths.workerPath,
        corePath: paths.corePath,
        langPath: paths.langPath,
        psm,
      });
    });

  // Serialize calls so setParameters(psm) never races with another recognize() call
  const queued = hwWorkerQueue.then(exec, exec);
  hwWorkerQueue = queued.then(
    () => undefined,
    () => undefined
  );
  return queued;
}

function extractFallbackWords(blocks: Block[] | null | undefined) {
  const out: NonNullable<WorkerRawResult['words']> = [];
  if (!blocks) return out;
  for (const b of blocks) {
    for (const p of b.paragraphs ?? []) {
      for (const l of p.lines ?? []) {
        for (const w of l.words ?? []) {
          const clean = (w.text ?? '').replace(/[\r\n\t]+/g, ' ').trim();
          if (!clean || !w.bbox) continue;
          out.push({
            text: clean,
            confidence: Math.max(0, Math.min(1, (w.confidence ?? 0) / 100)),
            bbox: {
              x0: w.bbox.x0,
              y0: w.bbox.y0,
              x1: w.bbox.x1,
              y1: w.bbox.y1,
            },
            choices: [],
          });
        }
      }
    }
  }
  return out;
}

async function runTesseractDirectFallback(
  imageBytes: Uint8Array,
  lang: 'eng' | 'hin' | 'eng+hin',
  psm: number
): Promise<WorkerRawResult> {
  const start = performance.now();
  try {
    const paths = getLocalOcrAssetPaths();
    let wp = fallbackTessWorkerPromise.get(lang);
    if (!wp) {
      wp = createWorker(lang, OEM.LSTM_ONLY, {
        workerPath: paths.workerPath,
        corePath: paths.corePath,
        langPath: paths.langPath,
        cacheMethod: 'none',
        logger: () => {
          // silent
        },
      });
      wp.catch(() => fallbackTessWorkerPromise.delete(lang));
      fallbackTessWorkerPromise.set(lang, wp);
    }
    const worker = await wp;
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: String(psm) as never,
      });
    } catch {
      // ignore
    }
    const blob = new Blob([new Uint8Array(imageBytes)], {type: 'image/png'});
    const res = await worker.recognize(blob, {}, {blocks: true, text: true});
    return {
      ok: true,
      text: (res.data.text || '').replace(/\r\n/g, '\n').trim(),
      confidence: Math.max(0, Math.min(1, (res.data.confidence ?? 0) / 100)),
      words: extractFallbackWords(res.data.blocks),
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Math.round(performance.now() - start),
    };
  }
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Could not encode ink canvas as PNG.');
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Main entry point: recognize stylus strokes using the best available offline engine
 * (`browser-api` -> `onnx-pack` (when installed) -> local `tesseract-fallback`).
 */
export async function recognizeStrokes(
  strokes: StylusStroke[],
  opts: RecognizeStrokesOptions
): Promise<HandwritingRecognitionResult> {
  const start = performance.now();
  const valid = strokes.filter((s) => s.points && s.points.length > 0);
  const w = Math.max(1, opts.surfaceWidth);
  const h = Math.max(1, opts.surfaceHeight);
  const grouped = groupStrokesIntoLinesAndWords(valid, w, h);

  const lineHeightPx =
    median(grouped.map((l) => l.heightPx)) || Math.round(h * 0.12);
  const baselineY = grouped[0]?.baselineY ?? Math.round(h * 0.72);
  const suggestedFontSizePx = resolveSuggestedFontSize(
    lineHeightPx,
    opts.ruledLineHeightPx
  );

  if (valid.length === 0) {
    return {
      text: '',
      words: [],
      engineUsed: 'tesseract-fallback',
      engineLabel: 'Local Tesseract Block-Print Fallback',
      engineNote: 'No ink strokes to recognize.',
      languageUsed: opts.language === 'pan' ? 'eng' : opts.language === 'auto' ? 'eng+hin' : opts.language,
      latencyMs: 0,
      baselineY,
      lineHeightPx,
      suggestedFontSizePx,
      overallConfidence: 0,
    };
  }

  // Shared post-processor: smart lexicon clean-up (personal vocab + saved words + page words + dictionary)
  // followed by user's Keep-Case mode ('preserve' by default — never forces capitals!).
  const finalizeResult = async (
    baseRes: HandwritingRecognitionResult
  ): Promise<HandwritingRecognitionResult> => {
    let words = baseRes.words;
    let text = baseRes.text;

    if (!opts.skipLexiconCleanup && words.length > 0 && baseRes.languageUsed !== 'hin' && baseRes.languageUsed !== 'pan') {
      const savedWords = await loadSavedDictionaryWords();
      const cleaned = cleanupWordsWithLexicon(words, {
        pageWords: opts.pageWords,
        savedWords,
        lowConfidenceThreshold: LOW_CONFIDENCE_THRESHOLD,
        useBundledDictionary: true,
      });
      if (cleaned.correctionsCount > 0) {
        words = cleaned.words;
        // Rebuild lines while keeping bullet markers and line breaks
        const byLine = new Map<number, HandwritingWordResult[]>();
        for (const wd of words) {
          const arr = byLine.get(wd.lineIndex) ?? [];
          arr.push(wd);
          byLine.set(wd.lineIndex, arr);
        }
        const origLines = text.split('\n');
        const rebuiltLines = Array.from(byLine.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([, lineWords], idx) => {
            const origLine = origLines[idx] ?? '';
            const bulletPrefix = /^\s*[•\-]\s+/.test(origLine) ? '• ' : '';
            return bulletPrefix + lineWords.map((wd) => wd.text).join(' ');
          });
        if (rebuiltLines.length > 0) {
          text = formatRecognizedLinesWithBullets(rebuiltLines.join('\n'));
        }
      } else {
        words = cleaned.words;
      }
    }

    const mode: HandwritingCaseMode = opts.caseMode ?? 'preserve';
    if (mode !== 'preserve') {
      text = applyCaseMode(text, mode);
      words = words.map((wd) => ({
        ...wd,
        text: applyCaseMode(wd.text, mode),
        alternatives: wd.alternatives.map((a) => ({
          ...a,
          text: applyCaseMode(a.text, mode),
        })),
      }));
    }

    const overallConfidence =
      words.length > 0
        ? words.reduce((acc, wd) => acc + wd.confidence, 0) / words.length
        : baseRes.overallConfidence;

    return {
      ...baseRes,
      text,
      words,
      overallConfidence,
    };
  };

  // 1) Try Browser Built-in Handwriting Recognition API unless user forced ONNX/Tesseract
  if (
    opts.preferredEngine !== 'tesseract-fallback' &&
    opts.preferredEngine !== 'onnx-pack'
  ) {
    try {
      const apiResult = await recognizeWithBrowserApi(valid, opts, grouped);
      if (apiResult) return finalizeResult(apiResult);
    } catch {
      // Gracefully fall through to ONNX pack / Tesseract fallback
    }
  }

  // 2) Try Self-Hosted TrOCR Small Handwritten INT8 ONNX pack when cached or explicitly requested
  if (opts.preferredEngine !== 'tesseract-fallback') {
    try {
      const trocrResult = await recognizeWithTrocrPack(valid, opts, grouped);
      if (trocrResult) return finalizeResult(trocrResult);
    } catch (err) {
      if (opts.preferredEngine === 'onnx-pack') throw err;
      // Gracefully fall back to Tesseract
    }
  }

  // 2) Resolve offline Tesseract language.
  // For 'auto', try 'eng' first (avoids eng+hin turning English 'l'/'O' into Devanagari marks),
  // then check 'hin' only if the English score is weak.
  const isAutoLang = opts.language === 'auto';
  const tessLang: 'eng' | 'hin' =
    opts.language === 'hin' ? 'hin' : 'eng';

  const cleanEdgeNoise = (raw: string): string =>
    raw
      .replace(/\s+/g, ' ')
      .replace(/^[\s|¦_~`^]+|[\s|¦_~`^]+$/g, '')
      .trim();

  const hasMeaningfulGlyph = (txt: string): boolean =>
    /[A-Za-z0-9\u0900-\u097F]/.test(txt);

  const scoreCandidate = (res: WorkerRawResult): number => {
    const txt = cleanEdgeNoise(res.text || '');
    if (!txt) return -1;
    const meaningful = hasMeaningfulGlyph(txt);
    const alnumRatio =
      (txt.match(/[A-Za-z0-9\u0900-\u097F]/g)?.length ?? 0) / Math.max(1, txt.replace(/\s+/g, '').length);
    const conf = res.words?.length
      ? res.words.reduce((acc, wd) => acc + wd.confidence, 0) / res.words.length
      : (res.confidence ?? 0);
    return (meaningful ? 1 : 0) + conf + alnumRatio * 0.25;
  };

  const recognizeLineGroup = async (
    lineStrokes: StylusStroke[],
    lineIdx: number,
    wordGroups: GroupedWord[]
  ): Promise<{text: string; words: HandwritingWordResult[]; confidence: number}> => {
    const slantRad = estimateSlantAngleRad(lineStrokes, w, h);
    const deskewedLineStrokes =
      Math.abs(slantRad) >= 0.08
        ? applyDeslantToStrokes(lineStrokes, slantRad, w, h)
        : lineStrokes;

    const runOnStrokes = async (
      targetStrokes: StylusStroke[]
    ): Promise<{
      best: WorkerRawResult | null;
      bestScore: number;
      rendered: NonNullable<ReturnType<typeof renderStrokesToImageCanvas>> | null;
    }> => {
      const rendered = renderStrokesToImageCanvas(targetStrokes, w, h, {
        paddingPx: 40,
        targetGlyphHeightPx: 96,
        maxWidthPx: 2000,
        maxHeightPx: 480,
      });
      if (!rendered) return {best: null, bestScore: -1, rendered: null};

      const pngBytes = await canvasToPngBytes(rendered.canvas);

      // Compute aspect ratio to decide whether single-character PSM 10 helps
      let lMinX = Infinity;
      let lMaxX = -Infinity;
      let lMinY = Infinity;
      let lMaxY = -Infinity;
      for (const st of targetStrokes) {
        const b = getStrokeBoundsPx(st, w, h);
        if (b.minX < lMinX) lMinX = b.minX;
        if (b.maxX > lMaxX) lMaxX = b.maxX;
        if (b.minY < lMinY) lMinY = b.minY;
        if (b.maxY > lMaxY) lMaxY = b.maxY;
      }
      const aspect = Math.max(1, lMaxX - lMinX) / Math.max(1, lMaxY - lMinY);
      const isSingleWord = wordGroups.length <= 1;
      const isLikelySingleGlyph =
        isSingleWord && aspect <= 0.85 && targetStrokes.length <= 4;

      const psmSequence = isLikelySingleGlyph
        ? [10, 8, 13, 7]
        : isSingleWord
          ? [8, 13, 7, 11]
          : [7, 13, 6, 11];
      let best: WorkerRawResult | null = null;
      let bestScore = -1;

      for (const psm of psmSequence) {
        const candidate = await runTesseractInWorker(pngBytes, tessLang, psm);
        if (!candidate.ok) {
          if (!best) best = candidate;
          continue;
        }
        const sc = scoreCandidate(candidate);
        if (sc > bestScore) {
          best = candidate;
          bestScore = sc;
        }
        // Only stop early on a very high-confidence match (~92%+) so weak guesses never hide better PSMs
        if (sc >= 2.17) break;
      }

      // If 'auto' language mode got a weak English result, test Hindi (Devanagari) too
      if (isAutoLang && bestScore < 1.95) {
        for (const psm of isSingleWord ? [8, 7] : [7, 6]) {
          const hinCandidate = await runTesseractInWorker(pngBytes, 'hin', psm);
          if (!hinCandidate.ok) continue;
          const sc = scoreCandidate(hinCandidate);
          if (sc > bestScore + 0.08) {
            best = hinCandidate;
            bestScore = sc;
          }
          if (sc >= 2.17) break;
        }
      }

      return {best, bestScore, rendered};
    };

    // Try de-slanted normalized strokes first; if slant was notable and score is modest, compare with raw
    let chosen = await runOnStrokes(deskewedLineStrokes);
    if (
      deskewedLineStrokes !== lineStrokes &&
      chosen.bestScore < 1.95
    ) {
      const rawAttempt = await runOnStrokes(lineStrokes);
      if (rawAttempt.bestScore > chosen.bestScore) {
        chosen = rawAttempt;
      }
    }

    const {best, rendered} = chosen;
    if (!rendered) return {text: '', words: [], confidence: 0};

    if (!best || !best.ok) {
      throw new Error(best?.error || 'Offline ink recognition failed.');
    }

    const lineText = cleanEdgeNoise(best.text || '');
    const {cropBoxPx, scale} = rendered;
    const lineWords: HandwritingWordResult[] = (best.words ?? [])
      .map((rw) => ({...rw, text: cleanEdgeNoise(rw.text || '')}))
      .filter((rw) => rw.text.length > 0)
      .map((rw, idx) => {
      const xPx = cropBoxPx.x + rw.bbox.x0 / scale;
      const yPx = cropBoxPx.y + rw.bbox.y0 / scale;
      const bwPx = Math.max(4, (rw.bbox.x1 - rw.bbox.x0) / scale);
      const bhPx = Math.max(6, (rw.bbox.y1 - rw.bbox.y0) / scale);
      const cx = xPx + bwPx / 2;
      const cy = yPx + bhPx / 2;

      let strokeIds = lineStrokes.map((s) => s.id);
      if (wordGroups.length > 0) {
        let bestDist = Infinity;
        for (const gw of wordGroups) {
          const gcx = (gw.bbox.x + gw.bbox.w / 2) * w;
          const gcy = (gw.bbox.y + gw.bbox.h / 2) * h;
          const d = Math.hypot(cx - gcx, cy - gcy);
          if (d < bestDist) {
            bestDist = d;
            strokeIds = gw.strokeIds;
          }
        }
      }

      const alts: HandwritingWordAlternative[] = [
        {text: rw.text, confidence: rw.confidence},
      ];
      for (const c of rw.choices ?? []) {
        if (c.text !== rw.text && !alts.some((a) => a.text === c.text)) {
          alts.push({text: c.text, confidence: c.confidence});
        }
      }

      return {
        id: `hw-t-l${lineIdx}-${idx}-${rw.text}`,
        text: rw.text,
        confidence: rw.confidence,
        lowConfidence: rw.confidence < LOW_CONFIDENCE_THRESHOLD,
        bbox: {
          x: Math.max(0, Math.min(1, xPx / w)),
          y: Math.max(0, Math.min(1, yPx / h)),
          w: Math.max(0.01, Math.min(1, bwPx / w)),
          h: Math.max(0.01, Math.min(1, bhPx / h)),
        },
        lineIndex: lineIdx,
        alternatives: alts.slice(0, 5),
        strokeIds,
      };
    });

    const lineConf =
      lineWords.length > 0
        ? lineWords.reduce((acc, wd) => acc + wd.confidence, 0) / lineWords.length
        : (best.confidence ?? 0);

    return {text: lineText, words: lineWords, confidence: lineConf};
  };

  // Recognize each grouped line separately so widely spaced ink is always normalized cleanly
  const lineGroups =
    grouped.length > 0
      ? grouped.map((gl) => ({
          lineIndex: gl.lineIndex,
          strokes: gl.words.flatMap((gw) => gw.strokes),
          wordGroups: gl.words,
        }))
      : [{lineIndex: 0, strokes: valid, wordGroups: []}];

  const allWords: HandwritingWordResult[] = [];
  const lineTexts: string[] = [];
  for (const lg of lineGroups) {
    if (lg.strokes.length === 0) continue;
    const hasBulletStroke = lineStartsWithBulletOrDash(lg.strokes, w, h);
    let targetStrokes = lg.strokes;
    let targetWords = lg.wordGroups;
    if (hasBulletStroke && lg.strokes.length >= 3) {
      const sorted = [...lg.strokes].sort(
        (a, b) => getStrokeBoundsPx(a, w, h).minX - getStrokeBoundsPx(b, w, h).minX
      );
      const bulletId = sorted[0].id;
      targetStrokes = lg.strokes.filter((s) => s.id !== bulletId);
      targetWords = lg.wordGroups
        .map((wg) => ({
          ...wg,
          strokeIds: wg.strokeIds.filter((id) => id !== bulletId),
          strokes: wg.strokes.filter((s) => s.id !== bulletId),
        }))
        .filter((wg) => wg.strokes.length > 0);
    }
    const res = await recognizeLineGroup(targetStrokes, lg.lineIndex, targetWords);
    if (res.text) {
      const formattedLine = hasBulletStroke
        ? formatRecognizedLinesWithBullets(`- ${res.text.replace(/^[-–—•*·]\s*/, '')}`)
        : formatRecognizedLinesWithBullets(res.text);
      lineTexts.push(formattedLine);
      allWords.push(...res.words);
    }
  }

  const cleanText = formatRecognizedLinesWithBullets(lineTexts.join('\n'));
  const detectedHindi = DEVANAGARI_RE.test(cleanText);
  const effectiveLang: Exclude<HandwritingLanguage, 'auto'> | 'eng+hin' =
    opts.language === 'auto'
      ? detectedHindi
        ? 'hin'
        : 'eng'
      : tessLang;

  const overallConf =
    allWords.length > 0
      ? allWords.reduce((acc, wd) => acc + wd.confidence, 0) / allWords.length
      : 0;

  return finalizeResult({
    text: cleanText,
    words: allWords,
    engineUsed: 'tesseract-fallback',
    engineLabel: 'Local Tesseract Block-Print Fallback',
    engineNote:
      tessLang === 'hin'
        ? 'Offline Tesseract Hindi fallback (limited: print-only Devanagari).'
        : 'Offline Tesseract fallback (best for neat block capitals & digits; low accuracy for joined cursive).',
    languageUsed: effectiveLang,
    latencyMs: Math.round(performance.now() - start),
    baselineY,
    lineHeightPx,
    suggestedFontSizePx,
    overallConfidence: overallConf,
  });
}

/**
 * Pure Levenshtein-based Character Error Rate (0 = exact match, 1 = 100% wrong).
 */
export function computeCharacterErrorRate(expected: string, actual: string): number {
  const a = expected.trim();
  const b = actual.trim();
  if (!a.length) return b.length ? 1 : 0;
  const dp: number[][] = Array.from({length: a.length + 1}, (_, i) =>
    Array.from({length: b.length + 1}, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length] / a.length;
}

/**
 * Formats multi-line recognized handwriting while preserving line breaks and converting
 * leading bullet/dash markers ("- Plants take...", "* ...", "• ...") into clean list items.
 */
export function formatRecognizedLinesWithBullets(rawText: string): string {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      // Convert leading dash / en-dash / em-dash / asterisk / middle-dot bullet into consistent bullet item
      if (/^[-–—•*·]\s+/.test(trimmed)) {
        return trimmed.replace(/^[-–—•*·]\s+/, '• ');
      }
      // Handle compact OCR output like "-Plants" when followed by uppercase letter
      if (/^[-–—•*]\s*[A-Z]/.test(trimmed) && !/^-[0-9]/.test(trimmed)) {
        return trimmed.replace(/^[-–—•*]\s*/, '• ');
      }
      return trimmed;
    })
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
    .join('\n')
    .trim();
}

export interface PageTypographyCandidate {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  lineHeight?: number;
  y?: number; // normalized 0..1 vertical position
}

export interface MatchedPageTypography {
  fontFamily: string;
  fontSize: number;
  color: string;
  lineHeight: number;
  snappedY: number;
}

/**
 * Matches converted ink text to the nearest typed text on the page (same typeface,
 * size, colour, and line spacing), falling back to the user's chosen handwriting font.
 * Also snaps vertical placement cleanly to ruled/grid/dot baselines when provided.
 */
export function matchPageTypography(params: {
  normY: number;
  suggestedFontSizePx: number;
  fallbackFontFamily: string;
  fallbackColor?: string;
  ruledLineHeightPx?: number;
  surfaceHeight?: number;
  candidates: PageTypographyCandidate[];
}): MatchedPageTypography {
  const {
    normY,
    suggestedFontSizePx,
    fallbackFontFamily,
    fallbackColor = '#141B29',
    ruledLineHeightPx,
    surfaceHeight = 1000,
    candidates,
  } = params;

  let nearest: PageTypographyCandidate | null = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    if (!c.fontFamily && !c.fontSize && !c.color) continue;
    const dist = typeof c.y === 'number' ? Math.abs(c.y - normY) : 0.5;
    if (dist < bestDist) {
      bestDist = dist;
      nearest = c;
    }
  }

  const fontFamily = nearest?.fontFamily || fallbackFontFamily;
  const color = nearest?.color || fallbackColor;
  let fontSize =
    nearest?.fontSize && Number.isFinite(nearest.fontSize) && nearest.fontSize >= 9 && nearest.fontSize <= 42
      ? Math.round(nearest.fontSize)
      : Math.max(11, Math.min(36, Math.round(suggestedFontSizePx)));

  let lineHeight =
    nearest?.lineHeight && nearest.lineHeight >= 1.0 && nearest.lineHeight <= 2.4
      ? Math.round(nearest.lineHeight * 100) / 100
      : 1.38;

  let snappedY = normY;
  if (ruledLineHeightPx && ruledLineHeightPx >= 16 && surfaceHeight > 100) {
    fontSize = Math.max(11, Math.min(Math.round(ruledLineHeightPx * 0.82), fontSize));
    lineHeight = Math.max(1.15, Math.min(2.2, Math.round((ruledLineHeightPx / Math.max(10, fontSize)) * 100) / 100));
    const yPx = normY * surfaceHeight;
    const snappedPx = Math.round(yPx / ruledLineHeightPx) * ruledLineHeightPx;
    snappedY = Math.max(0.01, Math.min(0.95, snappedPx / surfaceHeight));
  }

  return {fontFamily, fontSize, color, lineHeight, snappedY};
}

/**
 * Checks whether the leftmost stroke in a line looks like a leading bullet dot or dash
 * ("- Plants take..." or "• Item") so multi-line recognition never loses list markers.
 */
export function lineStartsWithBulletOrDash(
  lineStrokes: StylusStroke[],
  surfaceWidth: number,
  surfaceHeight: number
): boolean {
  if (lineStrokes.length < 2) return false;
  const items = lineStrokes
    .map((s) => {
      const b = getStrokeBoundsPx(s, surfaceWidth, surfaceHeight);
      return {
        minX: b.minX,
        maxX: b.maxX,
        bw: Math.max(1, b.maxX - b.minX),
        bh: Math.max(1, b.maxY - b.minY),
        centerY: (b.minY + b.maxY) / 2,
      };
    })
    .sort((a, b) => a.minX - b.minX);
  const first = items[0];
  const rest = items.slice(1);
  const medianH = median(rest.map((r) => r.bh)) || 24;
  const gapAfterFirst = rest[0].minX - first.maxX;
  const isShortDash = first.bw >= 5 && first.bw <= medianH * 0.9 && first.bh <= medianH * 0.35;
  const isBulletDot = first.bw <= medianH * 0.38 && first.bh <= medianH * 0.38;
  return (isShortDash || isBulletDot) && gapAfterFirst >= Math.max(3, medianH * 0.12);
}

