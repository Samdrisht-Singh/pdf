import type {StylusPoint, StylusStroke} from '../types/document';

export interface NeatenOptions {
  surfaceWidth: number;
  surfaceHeight: number;
  /** Optional ruled line height in CSS px (notebook / template pages) */
  ruledLineHeightPx?: number;
  /** Optional top offset of the first ruled line in CSS px */
  baselineOffsetPx?: number;
  /** Whether to snap straightened line baselines onto the ruled grid */
  snapToGrid?: boolean;
}

export interface NeatenResult {
  /** Non-destructive map from stroke.id to neatened normalized points */
  pointsById: Map<string, StylusPoint[]>;
  /** Estimated median slant angle in degrees (positive = leaning right / italic) */
  slantDegrees: number;
  /** Number of grouped lines */
  lineCount: number;
  /** Maximum baseline tilt corrected across lines (in degrees) */
  baselineCorrectionDeg: number;
}

export interface InkSizeCheck {
  tooLarge: boolean;
  ratio: number;
  glyphHeightPx: number;
  targetLineHeightPx: number;
}

interface StrokeBox {
  stroke: StylusStroke;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  bw: number;
  bh: number;
  cx: number;
  cy: number;
  firstT: number | null;
  lastT: number | null;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}

function weightedMedian(items: Array<{value: number; weight: number}>): number {
  if (items.length === 0) return 0;
  const sorted = [...items].sort((a, b) => a.value - b.value);
  const total = sorted.reduce((acc, it) => acc + Math.max(0, it.weight), 0);
  if (total <= 0) return 0;
  let running = 0;
  for (const it of sorted) {
    running += Math.max(0, it.weight);
    if (running >= total * 0.5) return it.value;
  }
  return sorted[sorted.length - 1].value;
}

function computeStrokeBox(
  stroke: StylusStroke,
  w: number,
  h: number
): StrokeBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let firstT: number | null = null;
  let lastT: number | null = null;
  for (const pt of stroke.points) {
    const px = pt.x * w;
    const py = pt.y * h;
    if (px < minX) minX = px;
    if (py < minY) minY = py;
    if (px > maxX) maxX = px;
    if (py > maxY) maxY = py;
    if (typeof pt.t === 'number' && Number.isFinite(pt.t)) {
      if (firstT === null || pt.t < firstT) firstT = pt.t;
      if (lastT === null || pt.t > lastT) lastT = pt.t;
    }
  }
  if (!Number.isFinite(minX)) {
    return {
      stroke,
      minX: 0,
      minY: 0,
      maxX: 0,
      maxY: 0,
      bw: 0,
      bh: 0,
      cx: 0,
      cy: 0,
      firstT,
      lastT,
    };
  }
  return {
    stroke,
    minX,
    minY,
    maxX,
    maxY,
    bw: Math.max(1, maxX - minX),
    bh: Math.max(1, maxY - minY),
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    firstT,
    lastT,
  };
}

/**
 * Corner-preserving moving-average smoothing in pixel space to calm shaky ink
 * without blunting crisp corners of letters like L, E, T, M, 7.
 */
export function smoothStrokePointsPx(
  pts: Array<{x: number; y: number; p: number; t?: number}>,
  passes = 2
): Array<{x: number; y: number; p: number; t?: number}> {
  if (pts.length < 3 || passes <= 0) return pts.map((pt) => ({...pt}));
  let curr = pts.map((pt) => ({...pt}));
  for (let pass = 0; pass < passes; pass++) {
    const next = curr.map((pt) => ({...pt}));
    for (let i = 1; i < curr.length - 1; i++) {
      const a = curr[i - 1];
      const b = curr[i];
      const c = curr[i + 1];
      const v1x = b.x - a.x;
      const v1y = b.y - a.y;
      const v2x = c.x - b.x;
      const v2y = c.y - b.y;
      const len1 = Math.hypot(v1x, v1y);
      const len2 = Math.hypot(v2x, v2y);
      if (len1 < 0.01 || len2 < 0.01) continue;
      // Preserve sharp corners (dot product cos(theta) < 0.25 means turn > ~75 deg)
      const cosAngle = (v1x * v2x + v1y * v2y) / (len1 * len2);
      if (cosAngle < 0.25) continue;
      next[i] = {
        ...b,
        x: a.x * 0.22 + b.x * 0.56 + c.x * 0.22,
        y: a.y * 0.22 + b.y * 0.56 + c.y * 0.22,
        p: a.p * 0.2 + b.p * 0.6 + c.p * 0.2,
      };
    }
    curr = next;
  }
  return curr;
}

/**
 * Estimate dominant handwriting slant angle in radians using weighted median
 * angle of near-vertical segments. Positive = leaning right (italic forward).
 */
export function estimateSlantAngleRad(
  strokes: StylusStroke[],
  surfaceWidth: number,
  surfaceHeight: number
): number {
  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);
  const samples: Array<{value: number; weight: number}> = [];

  for (const s of strokes) {
    const pts = s.points;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const dx = (pts[i].x - pts[i - 1].x) * w;
      const dy = (pts[i].y - pts[i - 1].y) * h;
      const absDy = Math.abs(dy);
      const len = Math.hypot(dx, dy);
      if (absDy < 3.5 || len < 4) continue;
      // Compute angle relative to vertical axis.
      // Going downward (dy > 0) leaning left (dx < 0) = italic right slant (+angle)
      const normDx = dy > 0 ? -dx : dx;
      const normDy = absDy;
      const angle = Math.atan2(normDx, normDy);
      // Ignore horizontal strokes & extreme diagonals (crossbars, slashes, V/X sides)
      if (Math.abs(angle) > 0.72) continue; // ~41°
      samples.push({value: angle, weight: len});
    }
  }

  if (samples.length < 3) return 0;
  const totalWeight = samples.reduce((acc, s) => acc + s.weight, 0);
  if (totalWeight < 28) return 0;

  const med = weightedMedian(samples);
  // Clamp to safe ±28° (±0.49 rad) and suppress tiny noise under 2.5°
  if (Math.abs(med) < 0.044) return 0;
  return Math.max(-0.49, Math.min(0.49, med));
}

/**
 * Return a copy of strokes with horizontal shear applied to remove italic slant.
 * Anchored at vertical center of the stroke group so coordinates stay in place.
 */
export function applyDeslantToStrokes(
  strokes: StylusStroke[],
  slantRad: number,
  surfaceWidth: number,
  surfaceHeight: number
): StylusStroke[] {
  if (!strokes.length || Math.abs(slantRad) < 0.044) return strokes;
  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);
  const shear = Math.tan(slantRad);

  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    for (const pt of s.points) {
      const py = pt.y * h;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
  }
  const anchorY = Number.isFinite(minY) ? (minY + maxY) / 2 : h * 0.5;

  return strokes.map((s) => ({
    ...s,
    points: s.points.map((pt) => {
      const px = pt.x * w;
      const py = pt.y * h;
      // Positive slant = top leaned right (smaller y has larger x) -> shift top left
      const deskewX = px + (py - anchorY) * shear;
      return {
        ...pt,
        x: Math.max(0.002, Math.min(0.998, deskewX / w)),
      };
    }),
  }));
}

/**
 * Fit a lightweight linear baseline slope y = m*x + b from the bottom edges
 * of strokes in a single line. Clamped to ±12° so real geometry stays intact.
 */
function estimateLineBaselineSlope(items: StrokeBox[]): {
  slope: number;
  anchorX: number;
  anchorY: number;
} {
  if (items.length < 2) {
    const base = items[0]?.maxY ?? 0;
    return {slope: 0, anchorX: items[0]?.cx ?? 0, anchorY: base};
  }
  const xs = items.map((it) => it.cx);
  const ys = items.map((it) => it.maxY);
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const spanX = Math.max(...xs) - Math.min(...xs);
  if (spanX < 28) {
    return {slope: 0, anchorX: meanX, anchorY: median(ys)};
  }

  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  if (den < 1) return {slope: 0, anchorX: meanX, anchorY: median(ys)};
  const rawSlope = num / den;
  const maxSlope = Math.tan((12 * Math.PI) / 180); // ±12 deg
  const slope = Math.max(-maxSlope, Math.min(maxSlope, rawSlope));
  // Ignore negligible slope under 1.2°
  if (Math.abs(slope) < 0.021) {
    return {slope: 0, anchorX: meanX, anchorY: median(ys)};
  }
  return {slope, anchorX: meanX, anchorY: median(ys)};
}

/**
 * Group strokes into lines and words using BOTH spatial proximity and
 * optional stroke timestamp pauses (`pt.t`).
 */
export function groupStrokeBoxesIntoLines(
  strokes: StylusStroke[],
  surfaceWidth: number,
  surfaceHeight: number
): StrokeBox[][] {
  const valid = strokes.filter((s) => s.points && s.points.length > 0);
  if (valid.length === 0) return [];
  const w = Math.max(1, surfaceWidth);
  const h = Math.max(1, surfaceHeight);
  const items = valid.map((s) => computeStrokeBox(s, w, h));
  const heights = items.map((it) => it.bh).filter((v) => v >= 6);
  const medH = Math.max(14, median(heights) || 28);

  const byY = [...items].sort((a, b) => a.cy - b.cy || a.minX - b.minX);
  const buckets: Array<{
    items: StrokeBox[];
    minY: number;
    maxY: number;
    cy: number;
  }> = [];

  for (const item of byY) {
    let best: (typeof buckets)[number] | null = null;
    let bestDist = Infinity;
    for (const bucket of buckets) {
      const overlap =
        Math.min(bucket.maxY, item.maxY) - Math.max(bucket.minY, item.minY);
      const dist = Math.abs(bucket.cy - item.cy);
      const sameLine =
        overlap > Math.min(item.bh, bucket.maxY - bucket.minY) * 0.25 ||
        dist < medH * 0.68;
      if (sameLine && dist < bestDist) {
        bestDist = dist;
        best = bucket;
      }
    }
    if (best) {
      best.items.push(item);
      best.minY = Math.min(best.minY, item.minY);
      best.maxY = Math.max(best.maxY, item.maxY);
      best.cy = best.items.reduce((acc, it) => acc + it.cy, 0) / best.items.length;
    } else {
      buckets.push({
        items: [item],
        minY: item.minY,
        maxY: item.maxY,
        cy: item.cy,
      });
    }
  }

  buckets.sort((a, b) => a.cy - b.cy);
  return buckets.map((b) =>
    [...b.items].sort((a, c) => a.minX - c.minX || a.cy - c.cy)
  );
}

/**
 * Non-destructive Ink Neatening:
 * - Smooths shaky strokes while preserving crisp corners
 * - Estimates & corrects italic slant per line
 * - Straightens tilted baselines
 * - Balances character height consistency & horizontal spacing
 * - Optionally snaps straightened baselines onto the page's ruled line grid
 * - Returns a new points map WITHOUT mutating original stroke.points
 */
export function neatenStrokes(
  strokes: StylusStroke[],
  opts: NeatenOptions
): NeatenResult {
  const pointsById = new Map<string, StylusPoint[]>();
  const valid = strokes.filter(
    (s) =>
      s.points &&
      s.points.length > 0 &&
      s.shapeKind !== 'rect' &&
      s.shapeKind !== 'triangle' &&
      s.shapeKind !== 'arrow'
  );
  if (valid.length === 0) {
    return {
      pointsById,
      slantDegrees: 0,
      lineCount: 0,
      baselineCorrectionDeg: 0,
    };
  }

  const w = Math.max(1, opts.surfaceWidth);
  const h = Math.max(1, opts.surfaceHeight);
  const lines = groupStrokeBoxesIntoLines(valid, w, h);
  const globalSlantRad = estimateSlantAngleRad(valid, w, h);
  let maxBaselineDeg = 0;

  for (const line of lines) {
    if (line.length === 0) continue;
    const lineStrokes = line.map((it) => it.stroke);
    const localSlant = estimateSlantAngleRad(lineStrokes, w, h) || globalSlantRad;
    const shear = Math.tan(localSlant);

    const {slope, anchorX, anchorY} = estimateLineBaselineSlope(line);
    const slopeDeg = Math.abs((Math.atan(slope) * 180) / Math.PI);
    if (slopeDeg > maxBaselineDeg) maxBaselineDeg = slopeDeg;

    const lineMinX = Math.min(...line.map((it) => it.minX));
    const medH = Math.max(
      12,
      median(line.map((it) => it.bh).filter((v) => v >= 6)) || 28
    );

    // Choose target baseline Y: snap cleanly to ruled line grid when provided
    let targetBaselineY = anchorY;
    const ruledH = opts.ruledLineHeightPx;
    if (opts.snapToGrid !== false && ruledH && ruledH >= 16) {
      const offset = opts.baselineOffsetPx ?? 0;
      const lineIdx = Math.round((anchorY - offset) / ruledH);
      targetBaselineY = Math.max(ruledH, Math.min(h - 8, offset + lineIdx * ruledH));
    }

    // Choose gentle uniform vertical scale toward ruled line height (keeps writing legible)
    const targetGlyphH =
      ruledH && ruledH >= 16
        ? Math.max(16, Math.min(ruledH * 0.78, medH))
        : medH;
    const scaleY = Math.max(0.55, Math.min(1.35, targetGlyphH / medH));

    // Group strokes in the line into words for even horizontal rhythm
    const wordGapPx = Math.max(10, medH * 0.48);
    const letterGapMin = Math.max(2, medH * 0.1);
    const shiftsX: number[] = new Array(line.length).fill(0);
    let cursorDelta = 0;

    for (let i = 1; i < line.length; i++) {
      const prev = line[i - 1];
      const curr = line[i];
      const rawGap = curr.minX - prev.maxX;
      const timeGap =
        prev.lastT !== null && curr.firstT !== null
          ? curr.firstT - prev.lastT
          : 0;
      // Treat as new word when spatial gap is wide OR long pause with moderate gap
      const isNewWord =
        rawGap > wordGapPx || (timeGap > 900 && rawGap > medH * 0.25);

      if (rawGap > letterGapMin && !isNewWord && rawGap > medH * 0.24) {
        // Gently tighten oversized intra-word gaps without collapsing letters
        cursorDelta -= (rawGap - medH * 0.16) * 0.35;
      } else if (isNewWord && rawGap > wordGapPx * 2.1) {
        // Calm overly wide accidental gaps between words slightly
        cursorDelta -= (rawGap - wordGapPx * 1.45) * 0.35;
      }
      shiftsX[i] = cursorDelta;
    }

    // Keep line centered around its original left anchor
    for (let i = 0; i < line.length; i++) {
      const box = line[i];
      const rawPts = box.stroke.points.map((pt) => ({
        x: pt.x * w,
        y: pt.y * h,
        p: pt.p,
        t: pt.t,
      }));
      const smoothed = smoothStrokePointsPx(rawPts, 2);

      // Compute expected raw baseline at this stroke's x
      const rawBaseAtStroke = anchorY + slope * (box.cx - anchorX);
      const shiftX = shiftsX[i];

      const neatPx = smoothed.map((pt) => {
        // 1) Remove baseline tilt relative to stroke anchor
        const leveledY = pt.y - slope * (pt.x - anchorX);
        // 2) Deslant horizontally anchored at baseline
        const dyFromBase = leveledY - anchorY;
        const deskewedX = pt.x + dyFromBase * shear;
        // 3) Scale vertically gently toward target height & align baseline to grid
        const scaledY = targetBaselineY + (pt.y - rawBaseAtStroke) * scaleY;
        // 4) Keep horizontal rhythm anchored near lineMinX
        const spacedX = lineMinX + (deskewedX - lineMinX) * Math.max(0.85, Math.min(1.12, scaleY)) + shiftX;
        return {
          x: Math.max(0.002, Math.min(0.998, spacedX / w)),
          y: Math.max(0.002, Math.min(0.998, scaledY / h)),
          p: pt.p,
          t: pt.t,
        };
      });

      pointsById.set(box.stroke.id, neatPx);
    }
  }

  return {
    pointsById,
    slantDegrees: Math.round((globalSlantRad * 180) / Math.PI),
    lineCount: lines.length,
    baselineCorrectionDeg: Math.round(maxBaselineDeg * 10) / 10,
  };
}

/**
 * Check whether recent ink strokes are far larger than a normal ruled line height
 * so the Stylus panel can show a quiet "Write smaller" hint (never a pop-up!).
 */
export function checkInkTooLargeForLine(
  strokes: StylusStroke[],
  surfaceHeight: number,
  ruledLineHeightPx?: number
): InkSizeCheck {
  const target = ruledLineHeightPx && ruledLineHeightPx >= 16 ? ruledLineHeightPx : 32;
  const valid = strokes.filter(
    (s) =>
      s.points &&
      s.points.length >= 2 &&
      s.shapeKind !== 'rect' &&
      s.shapeKind !== 'triangle' &&
      s.shapeKind !== 'arrow'
  );
  if (valid.length === 0) {
    return {tooLarge: false, ratio: 0, glyphHeightPx: 0, targetLineHeightPx: target};
  }
  const h = Math.max(1, surfaceHeight);
  const heights = valid.map((s) => {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of s.points) {
      const py = pt.y * h;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return Math.max(1, maxY - minY);
  });
  const glyphHeightPx = Math.round(median(heights));
  const ratio = glyphHeightPx / target;
  return {
    tooLarge: ratio >= 2.25 && glyphHeightPx >= 64,
    ratio: Math.round(ratio * 10) / 10,
    glyphHeightPx,
    targetLineHeightPx: target,
  };
}
