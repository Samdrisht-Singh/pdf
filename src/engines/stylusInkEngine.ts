import type {
  InkTextAnchor,
  PdfAnnotation,
  StraightenedShapeKind,
  StylusBrushTool,
  StylusPoint,
  StylusSettings,
  StylusStroke,
} from '../types/document';

export interface CanvasPoint {
  x: number;
  y: number;
  p: number;
}

export interface BlockRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  textSnippet?: string;
}

export interface PointerLikeEvent {
  pointerId: number;
  pointerType: string;
  button: number;
  buttons: number;
  pressure: number;
  width?: number;
  height?: number;
  timeStamp?: number;
}

export interface PalmRejectionTracker {
  activePenId: number | null;
  lastPenUpTime: number;
}

export const REFERENCE_PAGE_WIDTH = 820;

export const STYLUS_PEN_COLORS = [
  {id: 'ink', label: 'Ink Black', hex: '#141b29'},
  {id: 'royal', label: 'Royal Blue', hex: '#1d4ed8'},
  {id: 'crimson', label: 'Crimson', hex: '#d93025'},
  {id: 'forest', label: 'Forest Green', hex: '#15803d'},
  {id: 'plum', label: 'Plum', hex: '#7e22ce'},
  {id: 'ochre', label: 'Warm Ochre', hex: '#b45309'},
] as const;

export const STYLUS_HIGHLIGHTER_COLORS = [
  {id: 'yellow', label: 'Yellow', hex: '#fde047'},
  {id: 'green', label: 'Mint', hex: '#86efac'},
  {id: 'pink', label: 'Pink', hex: '#f9a8d4'},
  {id: 'blue', label: 'Sky', hex: '#93c5fd'},
] as const;

/**
 * Detects hardware stylus barrel/tail eraser button (W3C Pointer Events spec:
 * button === 5 or bitmask buttons & 32 for eraser contact).
 */
export function isPenBarrelEraser(e: Pick<PointerLikeEvent, 'pointerType' | 'button' | 'buttons'>): boolean {
  return (
    e.pointerType === 'pen' &&
    (e.button === 5 || (e.buttons & 32) !== 0)
  );
}

/**
 * Evaluates palm rejection and finger-scroll discipline:
 * - Hardware pen ('pen') is ALWAYS accepted for drawing.
 * - Mouse ('mouse') is accepted for drawing when doodle mode is active.
 * - Touch ('touch') is rejected if:
 *   1) palmRejection is ON and fingerDraws is OFF (pen draws, finger scrolls/pinches), OR
 *   2) a pen pointer is currently active, OR
 *   3) a pen stroke ended within the last 450ms (resting palm lift), OR
 *   4) touch contact geometry is palm-sized (> 28px width or height).
 */
export function shouldRejectPalmPointer(
  e: PointerLikeEvent,
  tracker: PalmRejectionTracker,
  settings: Pick<StylusSettings, 'palmRejection' | 'fingerDraws'>
): boolean {
  if (e.pointerType === 'pen') return false;
  if (e.pointerType === 'mouse') return false;

  if (e.pointerType === 'touch') {
    if (settings.palmRejection && !settings.fingerDraws) {
      return true;
    }
    if (settings.palmRejection) {
      if (tracker.activePenId !== null) return true;
      const now =
        typeof e.timeStamp === 'number' && e.timeStamp > 0
          ? e.timeStamp
          : typeof performance !== 'undefined'
            ? performance.now()
            : Date.now();
      const dt = now - tracker.lastPenUpTime;
      if (tracker.lastPenUpTime > 0 && dt >= 0 && dt < 450) {
        return true;
      }
      if ((e.width ?? 0) > 28 || (e.height ?? 0) > 28) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Normalises pointer pressure into a smooth [0.12 .. 1.0] range.
 * Uses true hardware pressure for stylus ('pen') when variable, and smooth
 * velocity-based pressure simulation for mouse or constant-pressure touch devices.
 */
export function normalizePressure(
  rawPressure: number,
  pointerType: string,
  speedPxPerMs: number,
  prevPressure: number
): number {
  let target: number;

  if (
    pointerType === 'pen' &&
    Number.isFinite(rawPressure) &&
    rawPressure > 0 &&
    Math.abs(rawPressure - 0.5) > 0.001
  ) {
    // Hardware stylus reports real variable pressure
    const clamped = Math.max(0.02, Math.min(1, rawPressure));
    target = 0.18 + 0.82 * Math.pow(clamped, 0.82);
  } else if (
    pointerType === 'pen' &&
    Number.isFinite(rawPressure) &&
    rawPressure > 0
  ) {
    // Stylus contact right at 0.5 (initial down or mid pressure)
    target = 0.55;
  } else {
    // Velocity-based calligraphy feel for mouse/finger (slower = slightly thicker, faster = crisper)
    const speedFactor = Math.max(0, Math.min(1, speedPxPerMs / 1.8));
    target = 0.72 - speedFactor * 0.34;
  }

  // Gentle low-pass smoothing to remove jitter without adding perceptible lag
  const smoothed = prevPressure * 0.32 + target * 0.68;
  return Math.max(0.12, Math.min(1, Number(smoothed.toFixed(3))));
}

/**
 * Finds the best text/reflow block to anchor a drawn stroke so ink stays attached
 * to its text across zoom, line-height, paper-width, and layout changes.
 */
export function findBestBlockAnchor(
  canvasPoints: CanvasPoint[],
  blockRects: BlockRect[]
): BlockRect | null {
  if (canvasPoints.length === 0 || blockRects.length === 0) return null;

  let cx = 0;
  let cy = 0;
  for (const pt of canvasPoints) {
    cx += pt.x;
    cy += pt.y;
  }
  cx /= canvasPoints.length;
  cy /= canvasPoints.length;

  // 1. Prefer a block whose bounding box contains the stroke centroid (with 12px forgiveness)
  let bestInside: BlockRect | null = null;
  let bestInsideArea = Infinity;
  for (const b of blockRects) {
    if (b.w < 4 || b.h < 4) continue;
    if (
      cx >= b.x - 12 &&
      cx <= b.x + b.w + 12 &&
      cy >= b.y - 12 &&
      cy <= b.y + b.h + 12
    ) {
      const area = b.w * b.h;
      if (area < bestInsideArea) {
        bestInsideArea = area;
        bestInside = b;
      }
    }
  }
  if (bestInside) return bestInside;

  // 2. Fallback: nearest block within 54px (e.g., margin annotations beside a paragraph)
  let nearest: BlockRect | null = null;
  let nearestDist = 54;
  for (const b of blockRects) {
    if (b.w < 4 || b.h < 4) continue;
    const dx = Math.max(b.x - cx, 0, cx - (b.x + b.w));
    const dy = Math.max(b.y - cy, 0, cy - (b.y + b.h));
    const d = Math.hypot(dx, dy);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = b;
    }
  }
  return nearest;
}

/**
 * Encodes canvas CSS pixel points into normalized stroke points (anchored to a
 * text block when available, otherwise normalized 0..1 to the full surface).
 */
export function encodeCanvasPointsToStroke(
  canvasPoints: CanvasPoint[],
  surfaceW: number,
  surfaceH: number,
  blockRects?: BlockRect[]
): {points: StylusPoint[]; anchor?: InkTextAnchor} {
  const safeW = Math.max(1, surfaceW);
  const safeH = Math.max(1, surfaceH);

  const chosenBlock =
    blockRects && blockRects.length > 0
      ? findBestBlockAnchor(canvasPoints, blockRects)
      : null;

  if (chosenBlock && chosenBlock.w >= 4 && chosenBlock.h >= 4) {
    const pts: StylusPoint[] = canvasPoints.map((pt) => ({
      x: Number(((pt.x - chosenBlock.x) / chosenBlock.w).toFixed(5)),
      y: Number(((pt.y - chosenBlock.y) / chosenBlock.h).toFixed(5)),
      p: Number(pt.p.toFixed(3)),
    }));
    return {
      points: pts,
      anchor: {
        blockId: chosenBlock.id,
        textSnippet: chosenBlock.textSnippet,
        refBlockW: Math.round(chosenBlock.w),
        refBlockH: Math.round(chosenBlock.h),
      },
    };
  }

  return {
    points: canvasPoints.map((pt) => ({
      x: Number((pt.x / safeW).toFixed(5)),
      y: Number((pt.y / safeH).toFixed(5)),
      p: Number(pt.p.toFixed(3)),
    })),
  };
}

/**
 * Projects a stored stroke back into live canvas CSS pixel coordinates.
 * - If anchored to a reflow block, tracks the block's live position & dimensions
 *   (and returns null if that block is currently collapsed/hidden).
 * - Otherwise projects page-normalized 0..1 points directly onto (surfaceW, surfaceH).
 */
export function projectStrokeToCanvas(
  stroke: StylusStroke,
  surfaceW: number,
  surfaceH: number,
  blockRectMap?: Map<string, BlockRect>
): CanvasPoint[] | null {
  if (stroke.points.length === 0) return null;

  if (stroke.anchor && blockRectMap && blockRectMap.size > 0) {
    const liveRect = blockRectMap.get(stroke.anchor.blockId);
    if (!liveRect) {
      // Anchored heading section is collapsed or block absent -> hide cleanly until expanded
      return null;
    }
    return stroke.points.map((pt) => ({
      x: liveRect.x + pt.x * liveRect.w,
      y: liveRect.y + pt.y * liveRect.h,
      p: pt.p,
    }));
  }

  return stroke.points.map((pt) => ({
    x: pt.x * surfaceW,
    y: pt.y * surfaceH,
    p: pt.p,
  }));
}

export function scaleStrokeWidthForSurface(
  baseWidth: number,
  surfaceW: number
): number {
  const ratio = Math.max(0.45, Math.min(2.6, surfaceW / REFERENCE_PAGE_WIDTH));
  return Math.max(0.9, baseWidth * ratio);
}

/**
 * Smooths raw points with Chaikin midpoint subdivision for silky curves
 * without overshooting sharp corners.
 */
export function smoothCanvasPoints(points: CanvasPoint[]): CanvasPoint[] {
  if (points.length <= 2) return points.slice();
  const out: CanvasPoint[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    out.push({
      x: prev.x * 0.2 + curr.x * 0.6 + next.x * 0.2,
      y: prev.y * 0.2 + curr.y * 0.6 + next.y * 0.2,
      p: prev.p * 0.25 + curr.p * 0.5 + next.p * 0.25,
    });
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Builds a smooth closed variable-width polygon outline (ribbon) for
 * pressure-sensitive pen ink so every stroke tapers naturally.
 */
export function buildVariableWidthOutline(
  points: CanvasPoint[],
  baseWidthPx: number
): Array<{x: number; y: number}> {
  if (points.length === 0) return [];
  if (points.length === 1) {
    const r = Math.max(0.8, (baseWidthPx * (0.35 + points[0].p * 0.85)) / 2);
    const circle: Array<{x: number; y: number}> = [];
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      circle.push({x: points[0].x + Math.cos(a) * r, y: points[0].y + Math.sin(a) * r});
    }
    return circle;
  }

  const leftRail: Array<{x: number; y: number}> = [];
  const rightRail: Array<{x: number; y: number}> = [];

  for (let i = 0; i < points.length; i++) {
    const curr = points[i];
    const prev = i > 0 ? points[i - 1] : curr;
    const next = i < points.length - 1 ? points[i + 1] : curr;

    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty);
    if (len < 1e-4) {
      tx = 1;
      ty = 0;
    } else {
      tx /= len;
      ty /= len;
    }

    const nx = -ty;
    const ny = tx;

    // Gentle start/end taper for fountain-pen elegance
    const endTaper =
      points.length > 4 && (i === 0 || i === points.length - 1) ? 0.72 : 1.0;
    const radius = Math.max(
      0.55,
      (baseWidthPx * (0.35 + curr.p * 0.85) * endTaper) / 2
    );

    leftRail.push({x: curr.x + nx * radius, y: curr.y + ny * radius});
    rightRail.push({x: curr.x - nx * radius, y: curr.y - ny * radius});
  }

  // Round end cap at tail
  const last = points[points.length - 1];
  const prevLast = points[points.length - 2];
  const endAngle = Math.atan2(last.y - prevLast.y, last.x - prevLast.x);
  const endR = Math.max(0.55, (baseWidthPx * (0.35 + last.p * 0.85) * 0.72) / 2);
  const endCap: Array<{x: number; y: number}> = [];
  for (let s = 1; s <= 4; s++) {
    const a = endAngle + Math.PI / 2 - (s / 5) * Math.PI;
    endCap.push({x: last.x + Math.cos(a) * endR, y: last.y + Math.sin(a) * endR});
  }

  // Round start cap at head
  const first = points[0];
  const second = points[1];
  const startAngle = Math.atan2(first.y - second.y, first.x - second.x);
  const startR = Math.max(0.55, (baseWidthPx * (0.35 + first.p * 0.85) * 0.72) / 2);
  const startCap: Array<{x: number; y: number}> = [];
  for (let s = 1; s <= 4; s++) {
    const a = startAngle + Math.PI / 2 - (s / 5) * Math.PI;
    startCap.push({x: first.x + Math.cos(a) * startR, y: first.y + Math.sin(a) * startR});
  }

  return [...leftRail, ...endCap, ...rightRail.reverse(), ...startCap];
}

function polygonSignedArea(poly: Array<{x: number; y: number}>): number {
  let sum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function ensurePositiveWinding(
  poly: Array<{x: number; y: number}>
): Array<{x: number; y: number}> {
  return polygonSignedArea(poly) < 0 ? poly.slice().reverse() : poly;
}

function buildDiscSubpath(
  cx: number,
  cy: number,
  r: number
): Array<{x: number; y: number}> {
  const steps = r >= 2.5 ? 12 : 8;
  const pts: Array<{x: number; y: number}> = new Array(steps);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts[i] = {x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r};
  }
  // Positive signed area (CCW in math coords; all discs share the same sign)
  return pts;
}

/**
 * Builds a list of convex, identically wound (positive signed area) closed subpaths
 * (round discs at every point + exact external-tangent trapezoids between consecutive
 * points). When filled together in ONE nonzero fill pass (`ctx.fill('nonzero')` or
 * PDF `f`), winding numbers only add and can NEVER cancel to zero — eliminating white
 * lines/holes on sharp hairpins ("D"), retraced stems ("a"), and self-crossings ("8"),
 * with zero double-alpha seam darkening.
 */
export function buildSolidStrokeSubpaths(
  points: CanvasPoint[],
  baseWidthPx: number
): Array<Array<{x: number; y: number}>> {
  const n = points.length;
  if (n === 0) return [];

  const radii = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const endTaper = n > 4 && (i === 0 || i === n - 1) ? 0.72 : 1.0;
    radii[i] = Math.max(
      0.55,
      (baseWidthPx * (0.35 + points[i].p * 0.85) * endTaper) / 2
    );
  }

  const subpaths: Array<Array<{x: number; y: number}>> = [];

  for (let i = 0; i < n; i++) {
    subpaths.push(buildDiscSubpath(points[i].x, points[i].y, radii[i]));
  }

  for (let i = 0; i < n - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const rA = radii[i];
    const rB = radii[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    // If one disc completely contains the other, no bridge quad is needed
    if (d <= Math.abs(rA - rB) + 1e-3) continue;

    const ux = dx / d;
    const uy = dy / d;
    const sinAlpha = Math.max(-1, Math.min(1, (rA - rB) / d));
    const cosAlpha = Math.sqrt(Math.max(0, 1 - sinAlpha * sinAlpha));

    // Exact outer tangent unit normals for circles (A, rA) and (B, rB)
    const lx = -uy * cosAlpha + ux * sinAlpha;
    const ly = ux * cosAlpha + uy * sinAlpha;
    const rx = uy * cosAlpha + ux * sinAlpha;
    const ry = -ux * cosAlpha + uy * sinAlpha;

    const quad = [
      {x: a.x + lx * rA, y: a.y + ly * rA},
      {x: b.x + lx * rB, y: b.y + ly * rB},
      {x: b.x + rx * rB, y: b.y + ry * rB},
      {x: a.x + rx * rA, y: a.y + ry * rA},
    ];
    subpaths.push(ensurePositiveWinding(quad));
  }

  return subpaths;
}


// ============================================================================
// SHAPE STRAIGHTENING RECOGNIZER (Pure offline math — lines, circles, rects, triangles)
// ============================================================================

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function rdpSimplify(points: CanvasPoint[], epsilon: number): CanvasPoint[] {
  if (points.length <= 2) return points.slice();
  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = 0;
  let maxIdx = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToSegmentDist(
      points[i].x,
      points[i].y,
      first.x,
      first.y,
      last.x,
      last.y
    );
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = rdpSimplify(points.slice(0, maxIdx + 1), epsilon);
    const right = rdpSimplify(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function interpolateSegment(
  a: {x: number; y: number},
  b: {x: number; y: number},
  pressure: number,
  steps: number
): CanvasPoint[] {
  const out: CanvasPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      p: pressure,
    });
  }
  return out;
}

function distPointToClosedEdges(
  px: number,
  py: number,
  poly: Array<{x: number; y: number}>
): number {
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const d = pointToSegmentDist(px, py, a.x, a.y, b.x, b.y);
    if (d < minD) minD = d;
  }
  return minD;
}

function dedupeConsecutivePoints(
  rawPoints: CanvasPoint[],
  minDist = 0.75
): CanvasPoint[] {
  if (rawPoints.length <= 2) return rawPoints.slice();
  const out: CanvasPoint[] = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length - 1; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(rawPoints[i].x - prev.x, rawPoints[i].y - prev.y) >= minDist) {
      out.push(rawPoints[i]);
    }
  }
  out.push(rawPoints[rawPoints.length - 1]);
  return out;
}

function resampleClosedLoop(
  points: CanvasPoint[],
  targetCount: number,
  avgP: number
): CanvasPoint[] {
  const n = points.length;
  const cum: number[] = [0];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(total);
  }
  if (total < 1e-3) return points.slice();

  const step = total / targetCount;
  const out: CanvasPoint[] = [];
  let edgeIdx = 0;
  for (let k = 0; k < targetCount; k++) {
    const targetDist = k * step;
    while (edgeIdx < n - 1 && cum[edgeIdx + 1] < targetDist) {
      edgeIdx++;
    }
    const a = points[edgeIdx];
    const b = points[(edgeIdx + 1) % n];
    const segStart = cum[edgeIdx];
    const segLen = Math.max(1e-6, cum[edgeIdx + 1] - segStart);
    const t = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      p: avgP,
    });
  }
  return out;
}

function computePolygonAreaAndCentroid(poly: CanvasPoint[]): {
  signedArea: number;
  area: number;
  cx: number;
  cy: number;
} {
  let doubleArea = 0;
  let cxSum = 0;
  let cySum = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const p0 = poly[i];
    const p1 = poly[(i + 1) % n];
    const cross = p0.x * p1.y - p1.x * p0.y;
    doubleArea += cross;
    cxSum += (p0.x + p1.x) * cross;
    cySum += (p0.y + p1.y) * cross;
  }
  const signedArea = doubleArea * 0.5;
  const area = Math.abs(signedArea);
  if (Math.abs(doubleArea) < 1e-4) {
    let sx = 0;
    let sy = 0;
    for (const p of poly) {
      sx += p.x;
      sy += p.y;
    }
    return {signedArea: 0, area: 0, cx: sx / Math.max(1, n), cy: sy / Math.max(1, n)};
  }
  return {
    signedArea,
    area,
    cx: cxSum / (3 * doubleArea),
    cy: cySum / (3 * doubleArea),
  };
}

function countSharpCorners(loop: CanvasPoint[], k = 5): number {
  const n = loop.length;
  if (n < k * 3) return 0;
  const turns = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const prev = loop[(i - k + n) % n];
    const curr = loop[i];
    const next = loop[(i + k) % n];
    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;
    const la = Math.hypot(ax, ay);
    const lb = Math.hypot(bx, by);
    if (la < 1e-3 || lb < 1e-3) continue;
    const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
    turns[i] = Math.acos(cos);
  }
  const minTurnRad = (36 * Math.PI) / 180;
  const peaks: number[] = [];
  for (let i = 0; i < n; i++) {
    if (turns[i] < minTurnRad) continue;
    let isMax = true;
    for (let off = -5; off <= 5; off++) {
      if (off === 0) continue;
      if (turns[(i + off + n) % n] > turns[i]) {
        isMax = false;
        break;
      }
    }
    if (isMax) {
      const tooClose = peaks.some((pIdx) => {
        const d = Math.abs(i - pIdx);
        return Math.min(d, n - d) < 6;
      });
      if (!tooClose) peaks.push(i);
    }
  }
  return peaks.length;
}

function snapNearAxisPointPair(
  a: {x: number; y: number},
  b: {x: number; y: number},
  degThresh = 6
): {x: number; y: number} {
  let endX = b.x;
  let endY = b.y;
  const angleDeg = Math.abs((Math.atan2(endY - a.y, endX - a.x) * 180) / Math.PI);
  if (angleDeg < degThresh || angleDeg > 180 - degThresh) {
    endY = a.y;
  } else if (Math.abs(angleDeg - 90) < degThresh) {
    endX = a.x;
  }
  return {x: endX, y: endY};
}

export interface StraightenedShapeResult {
  kind: StraightenedShapeKind;
  points: CanvasPoint[];
}

/**
 * Recognises rough hand-drawn geometric shapes (straight lines, arrows,
 * circles/ellipses, upright & rotated rectangles/squares, diamonds, and triangles)
 * using uniform arc-length resampling, Shoelace area/circularity invariants,
 * and scale-free orthogonal fit errors. Returns null for cursive handwriting.
 */
export function recognizeAndStraightenShape(
  rawPoints: CanvasPoint[]
): StraightenedShapeResult | null {
  const ptsInput = dedupeConsecutivePoints(rawPoints, 0.75);
  if (ptsInput.length < 4) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let pathLen = 0;
  let sumP = 0;

  for (let i = 0; i < ptsInput.length; i++) {
    const pt = ptsInput[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    sumP += pt.p;
    if (i > 0) {
      pathLen += Math.hypot(
        pt.x - ptsInput[i - 1].x,
        pt.y - ptsInput[i - 1].y
      );
    }
  }

  const bboxW = maxX - minX;
  const bboxH = maxY - minY;
  const diag = Math.hypot(bboxW, bboxH);
  if (diag < 22 || pathLen < 22) return null;

  const avgP = Math.max(0.25, Math.min(0.95, sumP / ptsInput.length));
  const first = ptsInput[0];
  const last = ptsInput[ptsInput.length - 1];
  const chordLen = Math.hypot(last.x - first.x, last.y - first.y);

  // 1. STRAIGHT LINE detection
  if (chordLen >= 22 && chordLen / pathLen >= 0.87) {
    let maxDev = 0;
    for (const pt of ptsInput) {
      const d = pointToSegmentDist(pt.x, pt.y, first.x, first.y, last.x, last.y);
      if (d > maxDev) maxDev = d;
    }
    if (maxDev <= Math.max(8, chordLen * 0.085)) {
      const snappedEnd = snapNearAxisPointPair(first, last, 6.5);
      const steps = Math.max(6, Math.min(28, Math.round(chordLen / 18)));
      return {
        kind: 'line',
        points: interpolateSegment(first, snappedEnd, avgP, steps),
      };
    }
  }

  // 1b. SINGLE-STROKE ARROW detection (straight shaft + small angled return barb at tip)
  if (ptsInput.length >= 6 && chordLen >= 30) {
    let tipIdx = -1;
    let maxDistFromStart = 0;
    for (let i = 2; i < ptsInput.length - 1; i++) {
      const d = Math.hypot(ptsInput[i].x - first.x, ptsInput[i].y - first.y);
      if (d > maxDistFromStart) {
        maxDistFromStart = d;
        tipIdx = i;
      }
    }
    if (
      tipIdx >= 2 &&
      tipIdx < ptsInput.length - 1 &&
      maxDistFromStart >= 36
    ) {
      const tip = ptsInput[tipIdx];
      let shaftLen = 0;
      let maxShaftDev = 0;
      for (let i = 1; i <= tipIdx; i++) {
        shaftLen += Math.hypot(
          ptsInput[i].x - ptsInput[i - 1].x,
          ptsInput[i].y - ptsInput[i - 1].y
        );
        const dev = pointToSegmentDist(
          ptsInput[i].x,
          ptsInput[i].y,
          first.x,
          first.y,
          tip.x,
          tip.y
        );
        if (dev > maxShaftDev) maxShaftDev = dev;
      }
      let headLen = 0;
      let maxHeadDistFromTip = 0;
      for (let i = tipIdx + 1; i < ptsInput.length; i++) {
        headLen += Math.hypot(
          ptsInput[i].x - ptsInput[i - 1].x,
          ptsInput[i].y - ptsInput[i - 1].y
        );
        const dt = Math.hypot(ptsInput[i].x - tip.x, ptsInput[i].y - tip.y);
        if (dt > maxHeadDistFromTip) maxHeadDistFromTip = dt;
      }
      const ux = (tip.x - first.x) / maxDistFromStart;
      const uy = (tip.y - first.y) / maxDistFromStart;
      const backDx = last.x - tip.x;
      const backDy = last.y - tip.y;
      const backLen = Math.hypot(backDx, backDy);
      const backDot = ux * backDx + uy * backDy;
      const backCos = backLen > 1 ? -backDot / backLen : 0;
      const backAngleDeg = (Math.acos(Math.max(-1, Math.min(1, backCos))) * 180) / Math.PI;

      if (
        maxDistFromStart / Math.max(1, shaftLen) >= 0.88 &&
        maxShaftDev <= Math.max(8, maxDistFromStart * 0.08) &&
        maxHeadDistFromTip >= 8 &&
        maxHeadDistFromTip <= Math.min(maxDistFromStart * 0.36, 48) &&
        headLen <= maxDistFromStart * 0.72 &&
        backDot < 0 &&
        backAngleDeg >= 16 &&
        backAngleDeg <= 64
      ) {
        const snappedTip = snapNearAxisPointPair(first, tip, 6);
        const sLen = Math.hypot(snappedTip.x - first.x, snappedTip.y - first.y);
        const sx = (snappedTip.x - first.x) / Math.max(1, sLen);
        const sy = (snappedTip.y - first.y) / Math.max(1, sLen);
        const barbSize = Math.max(11, Math.min(24, sLen * 0.18));
        const headAng = (28 * Math.PI) / 180;
        const cosA = Math.cos(headAng);
        const sinA = Math.sin(headAng);
        const w1 = {
          x: snappedTip.x - barbSize * (sx * cosA - sy * sinA),
          y: snappedTip.y - barbSize * (sx * sinA + sy * cosA),
        };
        const w2 = {
          x: snappedTip.x - barbSize * (sx * cosA + sy * sinA),
          y: snappedTip.y - barbSize * (-sx * sinA + sy * cosA),
        };
        const steps = Math.max(6, Math.min(24, Math.round(sLen / 18)));
        const ptsArrow: CanvasPoint[] = [
          ...interpolateSegment(first, snappedTip, avgP, steps),
          ...interpolateSegment(snappedTip, w1, avgP, 4).slice(1),
          ...interpolateSegment(w1, snappedTip, avgP, 2).slice(1),
          ...interpolateSegment(snappedTip, w2, avgP, 4).slice(1),
        ];
        return {kind: 'arrow', points: ptsArrow};
      }
    }
  }

  // 2. CLOSED-SHAPE analysis (uniform arc-length resampling -> removes speed bias!)
  const isClosed = chordLen <= Math.max(30, diag * 0.34) && bboxW >= 16 && bboxH >= 16;
  if (!isClosed) return null;

  let loop = resampleClosedLoop(ptsInput, 72, avgP);
  const polyStats = computePolygonAreaAndCentroid(loop);
  if (polyStats.signedArea < 0) {
    loop = loop.slice().reverse();
  }

  const area = polyStats.area;
  const aabbArea = bboxW * bboxH;
  const aabbFill = area / Math.max(1, aabbArea);

  let closedPerim = 0;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    closedPerim += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (area < 120 || aabbFill < 0.24 || closedPerim / diag > 3.65) {
    return null;
  }

  const circularity = (4 * Math.PI * area) / Math.max(1, closedPerim * closedPerim);
  const normScale = Math.max(12, Math.sqrt(aabbArea));
  const sharpCorners = countSharpCorners(loop, 5);
  const cxBbox = (minX + maxX) / 2;
  const cyBbox = (minY + maxY) / 2;
  const aspect = bboxW / Math.max(1, bboxH);

  // Covariance PCA orientation
  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  for (const pt of loop) {
    const dx = pt.x - polyStats.cx;
    const dy = pt.y - polyStats.cy;
    cxx += dx * dx;
    cyy += dy * dy;
    cxy += dx * dy;
  }
  cxx /= loop.length;
  cyy /= loop.length;
  cxy /= loop.length;
  const pcaAngle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);

  interface ShapeCandidate {
    kind: StraightenedShapeKind;
    adjErr: number;
    points: CanvasPoint[];
  }
  const candidates: ShapeCandidate[] = [];

  // Candidate A: TRIANGLE (Max-area inscribed 3-vertex polygon with local refinement)
  {
    const n = loop.length;
    let i0 = 0;
    let bestD0 = -1;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(loop[i].x - polyStats.cx, loop[i].y - polyStats.cy);
      if (d > bestD0) {
        bestD0 = d;
        i0 = i;
      }
    }
    let i1 = 0;
    let bestD1 = -1;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(loop[i].x - loop[i0].x, loop[i].y - loop[i0].y);
      if (d > bestD1) {
        bestD1 = d;
        i1 = i;
      }
    }
    let i2 = 0;
    let bestTriArea = -1;
    const triAreaIdx = (a: number, b: number, c: number) =>
      Math.abs(
        (loop[b].x - loop[a].x) * (loop[c].y - loop[a].y) -
          (loop[b].y - loop[a].y) * (loop[c].x - loop[a].x)
      ) * 0.5;
    for (let i = 0; i < n; i++) {
      const ta = triAreaIdx(i0, i1, i);
      if (ta > bestTriArea) {
        bestTriArea = ta;
        i2 = i;
      }
    }
    // 2 coordinate-descent passes across all indices to guarantee exact optimal triangle
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const ta = triAreaIdx(i, i1, i2);
        if (ta > bestTriArea) {
          bestTriArea = ta;
          i0 = i;
        }
      }
      for (let i = 0; i < n; i++) {
        const ta = triAreaIdx(i0, i, i2);
        if (ta > bestTriArea) {
          bestTriArea = ta;
          i1 = i;
        }
      }
      for (let i = 0; i < n; i++) {
        const ta = triAreaIdx(i0, i1, i);
        if (ta > bestTriArea) {
          bestTriArea = ta;
          i2 = i;
        }
      }
    }

    const triIdx = [i0, i1, i2].sort((a, b) => a - b);
    const v0 = {x: loop[triIdx[0]].x, y: loop[triIdx[0]].y};
    const v1 = {x: loop[triIdx[1]].x, y: loop[triIdx[1]].y};
    const v2 = {x: loop[triIdx[2]].x, y: loop[triIdx[2]].y};
    const s0 = Math.hypot(v1.x - v0.x, v1.y - v0.y);
    const s1 = Math.hypot(v2.x - v1.x, v2.y - v1.y);
    const s2 = Math.hypot(v0.x - v2.x, v0.y - v2.y);
    const minSide = Math.min(s0, s1, s2);
    const triPoly = [v0, v1, v2];
    const triAreaRatio = area / Math.max(1, bestTriArea);

    let errSum = 0;
    let maxErr = 0;
    for (const pt of loop) {
      const d = distPointToClosedEdges(pt.x, pt.y, triPoly);
      errSum += d;
      if (d > maxErr) maxErr = d;
    }
    const meanTriErr = errSum / loop.length / normScale;
    const maxTriErr = maxErr / normScale;

    if (
      minSide >= diag * 0.25 &&
      triAreaRatio >= 0.76 &&
      triAreaRatio <= 1.28 &&
      circularity < 0.76 &&
      meanTriErr < 0.072 &&
      maxTriErr < 0.21
    ) {
      const triPts: CanvasPoint[] = [
        ...interpolateSegment(v0, v1, avgP, 8).slice(0, -1),
        ...interpolateSegment(v1, v2, avgP, 8).slice(0, -1),
        ...interpolateSegment(v2, v0, avgP, 8),
      ];
      candidates.push({kind: 'triangle', adjErr: meanTriErr, points: triPts});
    }
  }

  // Candidate B: DIAMOND (4 vertices near Top / Right / Bottom / Left midpoints)
  {
    const useSym = aspect >= 0.85 && aspect <= 1.18;
    const hw = useSym ? (bboxW + bboxH) / 4 : bboxW / 2;
    const hh = useSym ? (bboxW + bboxH) / 4 : bboxH / 2;
    const diamPoly = [
      {x: cxBbox, y: cyBbox - hh},
      {x: cxBbox + hw, y: cyBbox},
      {x: cxBbox, y: cyBbox + hh},
      {x: cxBbox - hw, y: cyBbox},
    ];
    let errSum = 0;
    let maxErr = 0;
    for (const pt of loop) {
      const d = distPointToClosedEdges(pt.x, pt.y, diamPoly);
      errSum += d;
      if (d > maxErr) maxErr = d;
    }
    const meanDiamErr = errSum / loop.length / normScale;
    const maxDiamErr = maxErr / normScale;

    if (
      aabbFill >= 0.36 &&
      aabbFill <= 0.66 &&
      circularity < 0.86 &&
      meanDiamErr < 0.07 &&
      maxDiamErr < 0.20
    ) {
      const diamPts: CanvasPoint[] = [
        ...interpolateSegment(diamPoly[0], diamPoly[1], avgP, 8).slice(0, -1),
        ...interpolateSegment(diamPoly[1], diamPoly[2], avgP, 8).slice(0, -1),
        ...interpolateSegment(diamPoly[2], diamPoly[3], avgP, 8).slice(0, -1),
        ...interpolateSegment(diamPoly[3], diamPoly[0], avgP, 8),
      ];
      candidates.push({kind: 'diamond', adjErr: meanDiamErr, points: diamPts});
    }
  }

  // Candidate C1: UPRIGHT RECTANGLE / SQUARE
  {
    let errSum = 0;
    let maxErr = 0;
    for (const pt of loop) {
      const d = Math.min(
        Math.abs(pt.x - minX),
        Math.abs(pt.x - maxX),
        Math.abs(pt.y - minY),
        Math.abs(pt.y - maxY)
      );
      errSum += d;
      if (d > maxErr) maxErr = d;
    }
    const meanRectErr = errSum / loop.length / normScale;
    const maxRectErr = maxErr / normScale;

    if (aabbFill >= 0.75 && meanRectErr < 0.072 && maxRectErr < 0.22) {
      let rectW = bboxW;
      let rectH = bboxH;
      // Only snap to 1:1 square when truly near 1:1 aspect ratio
      if (aspect >= 0.86 && aspect <= 1.16) {
        const side = (bboxW + bboxH) / 2;
        rectW = side;
        rectH = side;
      }
      const c0 = {x: cxBbox - rectW / 2, y: cyBbox - rectH / 2};
      const c1 = {x: cxBbox + rectW / 2, y: cyBbox - rectH / 2};
      const c2 = {x: cxBbox + rectW / 2, y: cyBbox + rectH / 2};
      const c3 = {x: cxBbox - rectW / 2, y: cyBbox + rectH / 2};
      const rectPts: CanvasPoint[] = [
        ...interpolateSegment(c0, c1, avgP, 8).slice(0, -1),
        ...interpolateSegment(c1, c2, avgP, 8).slice(0, -1),
        ...interpolateSegment(c2, c3, avgP, 8).slice(0, -1),
        ...interpolateSegment(c3, c0, avgP, 8),
      ];
      const rectBonus = aabbFill >= 0.84 && sharpCorners >= 3 ? 0.88 : 1.0;
      candidates.push({kind: 'rect', adjErr: meanRectErr * rectBonus, points: rectPts});
    }
  }

  // Candidate C2: ROTATED RECTANGLE (when drawn clearly angled 15°..75° and not a diamond)
  {
    const cosT = Math.cos(pcaAngle);
    const sinT = Math.sin(pcaAngle);
    const degMod90 = Math.abs(((pcaAngle * 180) / Math.PI) % 90);
    const tilted = degMod90 > 14 && degMod90 < 76;
    if (tilted) {
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const pt of loop) {
        const dx = pt.x - polyStats.cx;
        const dy = pt.y - polyStats.cy;
        const u = dx * cosT + dy * sinT;
        const v = -dx * sinT + dy * cosT;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const obbW = maxU - minU;
      const obbH = maxV - minV;
      const obbFill = area / Math.max(1, obbW * obbH);
      const obbAspect = obbW / Math.max(1, obbH);
      if (obbFill >= 0.78 && (obbAspect < 0.82 || obbAspect > 1.22)) {
        const cu = (minU + maxU) / 2;
        const cv = (minV + maxV) / 2;
        const toWorld = (u: number, v: number) => ({
          x: polyStats.cx + u * cosT - v * sinT,
          y: polyStats.cy + u * sinT + v * cosT,
        });
        const corners = [
          toWorld(minU, minV),
          toWorld(maxU, minV),
          toWorld(maxU, maxV),
          toWorld(minU, maxV),
        ];
        void cu;
        void cv;
        let errSum = 0;
        let maxErr = 0;
        for (const pt of loop) {
          const d = distPointToClosedEdges(pt.x, pt.y, corners);
          errSum += d;
          if (d > maxErr) maxErr = d;
        }
        const meanObbErr = errSum / loop.length / normScale;
        const maxObbErr = maxErr / normScale;
        if (meanObbErr < 0.068 && maxObbErr < 0.21) {
          const rectPts: CanvasPoint[] = [
            ...interpolateSegment(corners[0], corners[1], avgP, 8).slice(0, -1),
            ...interpolateSegment(corners[1], corners[2], avgP, 8).slice(0, -1),
            ...interpolateSegment(corners[2], corners[3], avgP, 8).slice(0, -1),
            ...interpolateSegment(corners[3], corners[0], avgP, 8),
          ];
          candidates.push({kind: 'rect', adjErr: meanObbErr * 1.02, points: rectPts});
        }
      }
    }
  }

  // Candidate D: CIRCLE / ELLIPSE (orthogonal distance error, never collapses to square)
  {
    const evaluateEllipse = (
      ecx: number,
      ecy: number,
      erx: number,
      ery: number,
      ang: number
    ) => {
      const cosT = Math.cos(ang);
      const sinT = Math.sin(ang);
      let errSum = 0;
      let maxErr = 0;
      for (const pt of loop) {
        const dx = pt.x - ecx;
        const dy = pt.y - ecy;
        const u = dx * cosT + dy * sinT;
        const v = -dx * sinT + dy * cosT;
        const f = (u * u) / (erx * erx) + (v * v) / (ery * ery) - 1;
        const grad = 2 * Math.hypot(u / (erx * erx), v / (ery * ery));
        const d = Math.abs(f) / Math.max(1e-6, grad);
        errSum += d;
        if (d > maxErr) maxErr = d;
      }
      const meanErr = errSum / loop.length / normScale;
      const maxE = maxErr / normScale;
      const fillRatio = area / Math.max(1, Math.PI * erx * ery);
      return {meanErr, maxErr: maxE, fillRatio};
    };

    const uprightRx = Math.max(4, bboxW / 2);
    const uprightRy = Math.max(4, bboxH / 2);
    const uprightEval = evaluateEllipse(cxBbox, cyBbox, uprightRx, uprightRy, 0);

    let bestEval = uprightEval;
    let bestCx = cxBbox;
    let bestCy = cyBbox;
    let bestRx = uprightRx;
    let bestRy = uprightRy;
    let bestAngle = 0;

    // Also test PCA-tilted ellipse when visibly non-circular and angled
    const degMod90 = Math.abs(((pcaAngle * 180) / Math.PI) % 90);
    if (degMod90 > 12 && degMod90 < 78) {
      const cosT = Math.cos(pcaAngle);
      const sinT = Math.sin(pcaAngle);
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      for (const pt of loop) {
        const dx = pt.x - polyStats.cx;
        const dy = pt.y - polyStats.cy;
        const u = dx * cosT + dy * sinT;
        const v = -dx * sinT + dy * cosT;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const prx = Math.max(4, (maxU - minU) / 2);
      const pry = Math.max(4, (maxV - minV) / 2);
      const pRatio = prx / pry;
      if (pRatio < 0.82 || pRatio > 1.22) {
        const cu = (minU + maxU) / 2;
        const cv = (minV + maxV) / 2;
        const pcx = polyStats.cx + cu * cosT - cv * sinT;
        const pcy = polyStats.cy + cu * sinT + cv * cosT;
        const pcaEval = evaluateEllipse(pcx, pcy, prx, pry, pcaAngle);
        if (pcaEval.meanErr < uprightEval.meanErr * 0.86) {
          bestEval = pcaEval;
          bestCx = pcx;
          bestCy = pcy;
          bestRx = prx;
          bestRy = pry;
          bestAngle = pcaAngle;
        }
      }
    }

    if (
      bestEval.fillRatio >= 0.74 &&
      bestEval.fillRatio <= 1.26 &&
      bestEval.meanErr < 0.08 &&
      bestEval.maxErr < 0.23
    ) {
      const ellAspect = bestRx / Math.max(1, bestRy);
      if (ellAspect >= 0.84 && ellAspect <= 1.19) {
        const r = (bestRx + bestRy) / 2;
        bestRx = r;
        bestRy = r;
        bestAngle = 0;
      }
      const segs = 48;
      const cosT = Math.cos(bestAngle);
      const sinT = Math.sin(bestAngle);
      const ellPts: CanvasPoint[] = [];
      for (let i = 0; i <= segs; i++) {
        const theta = (i / segs) * Math.PI * 2;
        const lx = Math.cos(theta) * bestRx;
        const ly = Math.sin(theta) * bestRy;
        ellPts.push({
          x: bestCx + lx * cosT - ly * sinT,
          y: bestCy + lx * sinT + ly * cosT,
          p: avgP,
        });
      }
      const ellBonus = circularity >= 0.84 && sharpCorners <= 2 ? 0.85 : 1.0;
      candidates.push({
        kind: 'ellipse',
        adjErr: bestEval.meanErr * ellBonus,
        points: ellPts,
      });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.adjErr - b.adjErr);
  const winner = candidates[0];
  return {kind: winner.kind, points: winner.points};
}

// ============================================================================
// ERASER (STROKE MODE + AREA/PARTIAL-SPLIT MODE)
// ============================================================================

/**
 * Returns IDs of all strokes on the current surface/page hit by the eraser circle.
 */
export function hitTestStrokeErase(
  strokes: StylusStroke[],
  eraserX: number,
  eraserY: number,
  eraserRadiusPx: number,
  surfaceW: number,
  surfaceH: number,
  blockRectMap?: Map<string, BlockRect>
): string[] {
  const hitIds: string[] = [];
  for (const stroke of strokes) {
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockRectMap);
    if (!pts || pts.length === 0) continue;
    const halfW = scaleStrokeWidthForSurface(stroke.width, surfaceW) * 0.55;
    const thresh = eraserRadiusPx + halfW;

    let hit = false;
    if (pts.length === 1) {
      hit = Math.hypot(pts[0].x - eraserX, pts[0].y - eraserY) <= thresh;
    } else {
      for (let i = 1; i < pts.length; i++) {
        const d = pointToSegmentDist(
          eraserX,
          eraserY,
          pts[i - 1].x,
          pts[i - 1].y,
          pts[i].x,
          pts[i].y
        );
        if (d <= thresh) {
          hit = true;
          break;
        }
      }
    }
    if (hit) hitIds.push(stroke.id);
  }
  return hitIds;
}

/**
 * Area Eraser: removes only the points inside the eraser circle and cleanly
 * splits partially erased strokes into remaining sub-strokes (preserving anchor & style).
 */
export function applyAreaEraseToStrokes(
  strokes: StylusStroke[],
  eraserX: number,
  eraserY: number,
  eraserRadiusPx: number,
  surfaceW: number,
  surfaceH: number,
  blockRectMap?: Map<string, BlockRect>
): {nextStrokes: StylusStroke[]; changed: boolean} {
  let changed = false;
  const nextStrokes: StylusStroke[] = [];

  for (const stroke of strokes) {
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockRectMap);
    if (!pts || pts.length === 0) {
      nextStrokes.push(stroke);
      continue;
    }

    const halfW = scaleStrokeWidthForSurface(stroke.width, surfaceW) * 0.35;
    const thresh = eraserRadiusPx + halfW;

    // Quick bbox reject
    let hitAny = false;
    const insideFlags = pts.map((pt) => {
      const inside = Math.hypot(pt.x - eraserX, pt.y - eraserY) <= thresh;
      if (inside) hitAny = true;
      return inside;
    });

    // Also test segments that cross through the eraser circle even if vertices fall outside
    if (!hitAny && pts.length >= 2) {
      for (let i = 1; i < pts.length; i++) {
        const d = pointToSegmentDist(
          eraserX,
          eraserY,
          pts[i - 1].x,
          pts[i - 1].y,
          pts[i].x,
          pts[i].y
        );
        if (d <= thresh) {
          hitAny = true;
          insideFlags[i - 1] = true;
          insideFlags[i] = true;
        }
      }
    }

    if (!hitAny) {
      nextStrokes.push(stroke);
      continue;
    }

    changed = true;
    // Collect contiguous surviving segments of raw stored points
    const chunks: StylusPoint[][] = [];
    let currentChunk: StylusPoint[] = [];

    for (let i = 0; i < stroke.points.length; i++) {
      if (!insideFlags[i]) {
        currentChunk.push(stroke.points[i]);
      } else if (currentChunk.length >= 2) {
        chunks.push(currentChunk);
        currentChunk = [];
      } else {
        currentChunk = [];
      }
    }
    if (currentChunk.length >= 2) {
      chunks.push(currentChunk);
    }

    chunks.forEach((chunk, idx) => {
      nextStrokes.push({
        ...stroke,
        id:
          idx === 0
            ? `${stroke.id}-p0-${Date.now().toString(36).slice(-3)}`
            : `${stroke.id}-p${idx}-${Math.random().toString(36).slice(2, 5)}`,
        shapeKind: undefined,
        points: chunk,
      });
    });
  }

  return {nextStrokes, changed};
}

// ============================================================================
// LASSO SELECTION & MOVE
// ============================================================================

export function isPointInPolygon(
  px: number,
  py: number,
  polygon: Array<{x: number; y: number}>
): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function selectStrokesInLasso(
  strokes: StylusStroke[],
  lassoPolygon: Array<{x: number; y: number}>,
  surfaceW: number,
  surfaceH: number,
  blockRectMap?: Map<string, BlockRect>
): string[] {
  if (lassoPolygon.length < 3) return [];
  const selected: string[] = [];

  for (const stroke of strokes) {
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockRectMap);
    if (!pts || pts.length === 0) continue;
    let insideCount = 0;
    let cx = 0;
    let cy = 0;
    for (const pt of pts) {
      cx += pt.x;
      cy += pt.y;
      if (isPointInPolygon(pt.x, pt.y, lassoPolygon)) insideCount++;
    }
    cx /= pts.length;
    cy /= pts.length;
    if (
      insideCount / pts.length >= 0.4 ||
      isPointInPolygon(cx, cy, lassoPolygon)
    ) {
      selected.push(stroke.id);
    }
  }
  return selected;
}

export function computeStrokesBounds(
  strokes: StylusStroke[],
  selectedIds: Set<string>,
  surfaceW: number,
  surfaceH: number,
  blockRectMap?: Map<string, BlockRect>
): {x: number; y: number; w: number; h: number} | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  for (const stroke of strokes) {
    if (!selectedIds.has(stroke.id)) continue;
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockRectMap);
    if (!pts || pts.length === 0) continue;
    const pad = scaleStrokeWidthForSurface(stroke.width, surfaceW) * 0.6 + 6;
    for (const pt of pts) {
      if (pt.x - pad < minX) minX = pt.x - pad;
      if (pt.y - pad < minY) minY = pt.y - pad;
      if (pt.x + pad > maxX) maxX = pt.x + pad;
      if (pt.y + pad > maxY) maxY = pt.y + pad;
      found = true;
    }
  }

  if (!found) return null;
  return {
    x: minX,
    y: minY,
    w: Math.max(16, maxX - minX),
    h: Math.max(16, maxY - minY),
  };
}

/**
 * Translates selected strokes by (dxPx, dyPx) in canvas space and re-anchors
 * them cleanly to whichever block they now sit over (in Notebook view).
 */
export function translateSelectedStrokes(
  strokes: StylusStroke[],
  selectedIds: Set<string>,
  dxPx: number,
  dyPx: number,
  surfaceW: number,
  surfaceH: number,
  blockRects?: BlockRect[]
): StylusStroke[] {
  const blockMap =
    blockRects && blockRects.length > 0
      ? new Map(blockRects.map((b) => [b.id, b]))
      : undefined;

  return strokes.map((stroke) => {
    if (!selectedIds.has(stroke.id)) return stroke;
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockMap);
    if (!pts) return stroke;

    const moved: CanvasPoint[] = pts.map((pt) => ({
      x: Math.max(2, Math.min(surfaceW - 2, pt.x + dxPx)),
      y: Math.max(2, Math.min(surfaceH - 2, pt.y + dyPx)),
      p: pt.p,
    }));

    const encoded = encodeCanvasPointsToStroke(
      moved,
      surfaceW,
      surfaceH,
      blockRects
    );

    return {
      ...stroke,
      points: encoded.points,
      anchor: encoded.anchor,
    };
  });
}

/**
 * Selects all strokes that lie inside or overlap significantly with a rectangle selection box.
 */
export function selectStrokesInRect(
  strokes: StylusStroke[],
  rect: {x: number; y: number; w: number; h: number},
  surfaceW: number,
  surfaceH: number,
  blockRectMap?: Map<string, BlockRect>
): string[] {
  const rx1 = Math.min(rect.x, rect.x + rect.w);
  const ry1 = Math.min(rect.y, rect.y + rect.h);
  const rx2 = Math.max(rect.x, rect.x + rect.w);
  const ry2 = Math.max(rect.y, rect.y + rect.h);
  if (rx2 - rx1 < 4 || ry2 - ry1 < 4) return [];

  const selected: string[] = [];
  for (const stroke of strokes) {
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockRectMap);
    if (!pts || pts.length === 0) continue;
    let insideCount = 0;
    let cx = 0;
    let cy = 0;
    for (const pt of pts) {
      cx += pt.x;
      cy += pt.y;
      if (pt.x >= rx1 && pt.x <= rx2 && pt.y >= ry1 && pt.y <= ry2) {
        insideCount++;
      }
    }
    cx /= pts.length;
    cy /= pts.length;
    if (
      insideCount / pts.length >= 0.35 ||
      (cx >= rx1 && cx <= rx2 && cy >= ry1 && cy <= ry2)
    ) {
      selected.push(stroke.id);
    }
  }
  return selected;
}

/**
 * Computes pixel bounding box on the page surface for any PdfAnnotation.
 * Returns null for soft-deleted items. Ensures a comfortable minimum box for
 * collapsed sticky notes, arrow flags, index tabs, and small markers.
 */
export function getAnnotationCanvasBounds(
  ann: PdfAnnotation,
  surfaceW: number,
  surfaceH: number
): {x: number; y: number; w: number; h: number} | null {
  if (ann.deleted || surfaceW < 2 || surfaceH < 2) return null;

  if ((ann.tool === 'line' || ann.tool === 'arrow') && typeof ann.x2 === 'number' && typeof ann.y2 === 'number') {
    const x1 = ann.x * surfaceW;
    const y1 = ann.y * surfaceH;
    const x2 = ann.x2 * surfaceW;
    const y2 = ann.y2 * surfaceH;
    const pad = Math.max(8, (ann.strokeWidth || 2) * 2);
    const minX = Math.min(x1, x2) - pad;
    const minY = Math.min(y1, y2) - pad;
    const maxX = Math.max(x1, x2) + pad;
    const maxY = Math.max(y1, y2) + pad;
    return {x: minX, y: minY, w: Math.max(16, maxX - minX), h: Math.max(16, maxY - minY)};
  }

  if (ann.tool === 'ink' && Array.isArray(ann.points) && ann.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of ann.points) {
      const px = pt.x * surfaceW;
      const py = pt.y * surfaceH;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    const pad = Math.max(8, (ann.strokeWidth || 2) * 1.5);
    return {
      x: minX - pad,
      y: minY - pad,
      w: Math.max(16, maxX - minX + pad * 2),
      h: Math.max(16, maxY - minY + pad * 2),
    };
  }

  if (Array.isArray(ann.rects) && ann.rects.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of ann.rects) {
      const rx1 = r.x * surfaceW;
      const ry1 = r.y * surfaceH;
      const rx2 = (r.x + r.w) * surfaceW;
      const ry2 = (r.y + r.h) * surfaceH;
      if (rx1 < minX) minX = rx1;
      if (ry1 < minY) minY = ry1;
      if (rx2 > maxX) maxX = rx2;
      if (ry2 > maxY) maxY = ry2;
    }
    return {
      x: minX,
      y: minY,
      w: Math.max(12, maxX - minX),
      h: Math.max(12, maxY - minY),
    };
  }

  const rawX = ann.x * surfaceW;
  const rawY = ann.y * surfaceH;
  const rawW = (ann.w || 0) * surfaceW;
  const rawH = (ann.h || 0) * surfaceH;
  const minSize = ann.tool === 'note' && ann.collapsed !== false ? 28 : 20;
  if (rawW < minSize || rawH < minSize) {
    const cx = rawX + rawW / 2;
    const cy = rawY + rawH / 2;
    const w = Math.max(minSize, rawW);
    const h = Math.max(minSize, rawH);
    return {x: cx - w / 2, y: cy - h / 2, w, h};
  }
  return {x: rawX, y: rawY, w: rawW, h: rawH};
}

/**
 * Selects unlocked, non-deleted PdfAnnotation items touched or enclosed by a freehand lasso polygon.
 */
export function selectAnnotationsInLasso(
  annotations: PdfAnnotation[],
  lassoPolygon: Array<{x: number; y: number}>,
  surfaceW: number,
  surfaceH: number
): string[] {
  if (lassoPolygon.length < 3 || annotations.length === 0) return [];
  const selected: string[] = [];

  for (const ann of annotations) {
    if (ann.locked || ann.deleted) continue;
    const box = getAnnotationCanvasBounds(ann, surfaceW, surfaceH);
    if (!box) continue;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    if (isPointInPolygon(cx, cy, lassoPolygon)) {
      selected.push(ann.id);
      continue;
    }
    const corners = [
      {x: box.x, y: box.y},
      {x: box.x + box.w, y: box.y},
      {x: box.x, y: box.y + box.h},
      {x: box.x + box.w, y: box.y + box.h},
    ];
    if (corners.some((c) => isPointInPolygon(c.x, c.y, lassoPolygon))) {
      selected.push(ann.id);
      continue;
    }
    // Also match when the lasso loop cuts across a larger sticky note / image / highlight
    if (
      lassoPolygon.some(
        (p) =>
          p.x >= box.x &&
          p.x <= box.x + box.w &&
          p.y >= box.y &&
          p.y <= box.y + box.h
      )
    ) {
      selected.push(ann.id);
    }
  }
  return selected;
}

/**
 * Selects unlocked, non-deleted PdfAnnotation items intersecting a rectangle selection box.
 */
export function selectAnnotationsInRect(
  annotations: PdfAnnotation[],
  rect: {x: number; y: number; w: number; h: number},
  surfaceW: number,
  surfaceH: number
): string[] {
  const rx1 = Math.min(rect.x, rect.x + rect.w);
  const ry1 = Math.min(rect.y, rect.y + rect.h);
  const rx2 = Math.max(rect.x, rect.x + rect.w);
  const ry2 = Math.max(rect.y, rect.y + rect.h);
  if (rx2 - rx1 < 4 || ry2 - ry1 < 4 || annotations.length === 0) return [];

  const selected: string[] = [];
  for (const ann of annotations) {
    if (ann.locked || ann.deleted) continue;
    const box = getAnnotationCanvasBounds(ann, surfaceW, surfaceH);
    if (!box) continue;
    const intersects =
      box.x <= rx2 &&
      box.x + box.w >= rx1 &&
      box.y <= ry2 &&
      box.y + box.h >= ry1;
    if (intersects) {
      selected.push(ann.id);
    }
  }
  return selected;
}

/**
 * Scales selected strokes smoothly from anchorBounds into nextBounds (4-corner resize handles).
 */
export function scaleSelectedStrokes(
  strokes: StylusStroke[],
  selectedIds: Set<string>,
  anchorBounds: {x: number; y: number; w: number; h: number},
  nextBounds: {x: number; y: number; w: number; h: number},
  surfaceW: number,
  surfaceH: number,
  blockRects?: BlockRect[]
): StylusStroke[] {
  const blockMap =
    blockRects && blockRects.length > 0
      ? new Map(blockRects.map((b) => [b.id, b]))
      : undefined;

  const aw = Math.max(8, anchorBounds.w);
  const ah = Math.max(8, anchorBounds.h);
  const sx = Math.max(0.15, Math.min(6, nextBounds.w / aw));
  const sy = Math.max(0.15, Math.min(6, nextBounds.h / ah));
  const widthScale = Math.sqrt(sx * sy);

  return strokes.map((stroke) => {
    if (!selectedIds.has(stroke.id)) return stroke;
    const pts = projectStrokeToCanvas(stroke, surfaceW, surfaceH, blockMap);
    if (!pts) return stroke;

    const scaled: CanvasPoint[] = pts.map((pt) => ({
      x: Math.max(2, Math.min(surfaceW - 2, nextBounds.x + (pt.x - anchorBounds.x) * sx)),
      y: Math.max(2, Math.min(surfaceH - 2, nextBounds.y + (pt.y - anchorBounds.y) * sy)),
      p: pt.p,
    }));

    const encoded = encodeCanvasPointsToStroke(
      scaled,
      surfaceW,
      surfaceH,
      blockRects
    );

    return {
      ...stroke,
      width: Math.max(0.8, Math.min(28, Math.round(stroke.width * widthScale * 10) / 10)),
      points: encoded.points,
      anchor: encoded.anchor,
    };
  });
}

// ============================================================================
// LOW-LAG CANVAS 2D RENDERER (Pen, Graphite Pencil, Multiply Highlighter)
// ============================================================================

export function drawStylusStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  points: CanvasPoint[],
  options: {
    tool: StylusBrushTool;
    color: string;
    baseWidthPx: number;
    opacity?: number;
    isDarkSurface?: boolean;
    seed?: number;
    shapeKind?: StraightenedShapeKind;
  }
): void {
  if (points.length === 0) return;
  const {tool, color, baseWidthPx, isDarkSurface = false, shapeKind} = options;

  ctx.save();

  // Crisp vector path rendering for snapped geometric shapes (no corner rounding or end-cap seams)
  if (shapeKind) {
    const isClosedShape =
      shapeKind === 'rect' ||
      shapeKind === 'diamond' ||
      shapeKind === 'triangle' ||
      shapeKind === 'ellipse';
    if (tool === 'highlighter') {
      ctx.globalCompositeOperation = isDarkSurface ? 'screen' : 'multiply';
      ctx.globalAlpha = options.opacity ?? (isDarkSurface ? 0.42 : 0.46);
      ctx.lineWidth = Math.max(8, baseWidthPx);
    } else if (tool === 'pencil') {
      ctx.globalAlpha = options.opacity ?? 0.72;
      ctx.lineWidth = Math.max(1.2, baseWidthPx * 0.88);
    } else {
      ctx.globalAlpha = options.opacity ?? 0.96;
      ctx.lineWidth = Math.max(1.2, baseWidthPx * 0.92);
    }
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    const limit = isClosedShape ? points.length - 1 : points.length;
    for (let i = 1; i < limit; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    if (isClosedShape) {
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  const smoothed = smoothCanvasPoints(points);

  if (tool === 'highlighter') {
    ctx.globalCompositeOperation = isDarkSurface ? 'screen' : 'multiply';
    ctx.globalAlpha = options.opacity ?? (isDarkSurface ? 0.42 : 0.46);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(8, baseWidthPx);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(smoothed[0].x, smoothed[0].y);
    for (let i = 1; i < smoothed.length; i++) {
      const prev = smoothed[i - 1];
      const curr = smoothed[i];
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }
    const last = smoothed[smoothed.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (tool === 'pencil') {
    // Tactile graphite feel: soft translucent core + deterministic subtle dry-tooth grain
    const baseAlpha = options.opacity ?? 0.68;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;

    // Pass 1: Soft graphite core with pressure-modulated alpha & width
    for (let i = 1; i < smoothed.length; i++) {
      const a = smoothed[i - 1];
      const b = smoothed[i];
      const p = (a.p + b.p) / 2;
      ctx.globalAlpha = Math.max(0.22, Math.min(0.82, baseAlpha * (0.55 + p * 0.6)));
      ctx.lineWidth = Math.max(0.8, baseWidthPx * (0.65 + p * 0.55));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Pass 2: Deterministic micro-grain stipple along segments (never flickers across redraws)
    ctx.fillStyle = color;
    const seedBase = options.seed ?? 17;
    for (let i = 1; i < smoothed.length; i++) {
      const a = smoothed[i - 1];
      const b = smoothed[i];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const count = Math.min(8, Math.max(1, Math.floor(dist / 3)));
      const spread = Math.max(1.2, baseWidthPx * 0.55);
      for (let k = 0; k < count; k++) {
        const h1 = Math.sin(seedBase * 12.9898 + i * 78.233 + k * 37.719) * 43758.5453;
        const h2 = Math.sin(seedBase * 93.989 + i * 19.19 + k * 61.13) * 24634.6345;
        const rx = (h1 - Math.floor(h1) - 0.5) * spread;
        const ry = (h2 - Math.floor(h2) - 0.5) * spread;
        const t = (k + 0.5) / count;
        ctx.globalAlpha = 0.24 * ((a.p + b.p) / 2);
        ctx.fillRect(
          a.x + (b.x - a.x) * t + rx,
          a.y + (b.y - a.y) * t + ry,
          1.15,
          1.15
        );
      }
    }
    ctx.restore();
    return;
  }

  // PEN: smooth pressure-sensitive variable-width ink filled as same-winding subpaths
  // so sharp turns ("D") and self-crossings ("a", "8") never cancel to zero-winding holes.
  const subpaths = buildSolidStrokeSubpaths(smoothed, baseWidthPx);
  if (subpaths.length > 0) {
    ctx.globalAlpha = options.opacity ?? 0.96;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let s = 0; s < subpaths.length; s++) {
      const sp = subpaths[s];
      if (sp.length < 3) continue;
      ctx.moveTo(sp[0].x, sp[0].y);
      for (let i = 1; i < sp.length; i++) {
        ctx.lineTo(sp[i].x, sp[i].y);
      }
      ctx.closePath();
    }
    ctx.fill('nonzero');
  }
  ctx.restore();
}
