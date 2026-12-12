import type {
  InkTextAnchor,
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
      const now = typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : Date.now();
      if (tracker.lastPenUpTime > 0 && now - tracker.lastPenUpTime < 450) {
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

export interface StraightenedShapeResult {
  kind: StraightenedShapeKind;
  points: CanvasPoint[];
}

/**
 * Recognises rough hand-drawn geometric shapes (straight lines, circles/ellipses,
 * rectangles/squares, and triangles) and returns clean straightened CanvasPoints.
 * Returns null if the stroke is freehand handwriting/doodling.
 */
export function recognizeAndStraightenShape(
  rawPoints: CanvasPoint[]
): StraightenedShapeResult | null {
  if (rawPoints.length < 4) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let pathLen = 0;
  let sumP = 0;

  for (let i = 0; i < rawPoints.length; i++) {
    const pt = rawPoints[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    sumP += pt.p;
    if (i > 0) {
      pathLen += Math.hypot(
        pt.x - rawPoints[i - 1].x,
        pt.y - rawPoints[i - 1].y
      );
    }
  }

  const bboxW = maxX - minX;
  const bboxH = maxY - minY;
  const diag = Math.hypot(bboxW, bboxH);
  if (diag < 22 || pathLen < 22) return null;

  const avgP = Math.max(0.25, Math.min(0.95, sumP / rawPoints.length));
  const first = rawPoints[0];
  const last = rawPoints[rawPoints.length - 1];
  const chordLen = Math.hypot(last.x - first.x, last.y - first.y);

  // 1. STRAIGHT LINE detection
  if (chordLen >= 22 && chordLen / pathLen >= 0.88) {
    let maxDev = 0;
    for (const pt of rawPoints) {
      const d = pointToSegmentDist(pt.x, pt.y, first.x, first.y, last.x, last.y);
      if (d > maxDev) maxDev = d;
    }
    if (maxDev <= Math.max(8, chordLen * 0.085)) {
      let endX = last.x;
      let endY = last.y;
      // Snap gently to pure horizontal or vertical within 7 degrees
      const angleDeg = Math.abs((Math.atan2(endY - first.y, endX - first.x) * 180) / Math.PI);
      if (angleDeg < 7 || angleDeg > 173) {
        endY = first.y;
      } else if (Math.abs(angleDeg - 90) < 7) {
        endX = first.x;
      }
      const steps = Math.max(6, Math.min(28, Math.round(chordLen / 18)));
      return {
        kind: 'line',
        points: interpolateSegment(first, {x: endX, y: endY}, avgP, steps),
      };
    }
  }

  // Closed-shape checks (start & end close relative to diagonal)
  const isClosed = chordLen <= Math.max(28, diag * 0.32) && bboxW >= 16 && bboxH >= 16;
  if (!isClosed) return null;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = bboxW / 2;
  const ry = bboxH / 2;

  // 2. POLYGON corner analysis via Ramer-Douglas-Peucker
  const simplified = rdpSimplify(rawPoints, Math.max(6, diag * 0.065));
  // Remove closing duplicate vertex if close to first
  const verts = simplified.slice();
  if (
    verts.length > 2 &&
    Math.hypot(
      verts[verts.length - 1].x - verts[0].x,
      verts[verts.length - 1].y - verts[0].y
    ) < Math.max(24, diag * 0.25)
  ) {
    verts.pop();
  }

  // 3. TRIANGLE detection (3 distinct vertices)
  if (verts.length === 3) {
    const side1 = Math.hypot(verts[1].x - verts[0].x, verts[1].y - verts[0].y);
    const side2 = Math.hypot(verts[2].x - verts[1].x, verts[2].y - verts[1].y);
    const side3 = Math.hypot(verts[0].x - verts[2].x, verts[0].y - verts[2].y);
    const minSide = Math.min(side1, side2, side3);
    if (minSide >= diag * 0.25) {
      const triPts: CanvasPoint[] = [
        ...interpolateSegment(verts[0], verts[1], avgP, 8).slice(0, -1),
        ...interpolateSegment(verts[1], verts[2], avgP, 8).slice(0, -1),
        ...interpolateSegment(verts[2], verts[0], avgP, 8),
      ];
      return {kind: 'triangle', points: triPts};
    }
  }

  // 4. ELLIPSE / CIRCLE vs RECTANGLE discrimination
  // Measure normalised radial error against ellipse vs bounding rectangle edges
  let ellipseErrSum = 0;
  let rectErrSum = 0;
  for (const pt of rawPoints) {
    const nx = (pt.x - cx) / Math.max(1, rx);
    const ny = (pt.y - cy) / Math.max(1, ry);
    const radial = Math.hypot(nx, ny);
    ellipseErrSum += Math.abs(radial - 1);

    const distToBoxEdge = Math.min(
      Math.abs(pt.x - minX),
      Math.abs(pt.x - maxX),
      Math.abs(pt.y - minY),
      Math.abs(pt.y - maxY)
    );
    rectErrSum += distToBoxEdge / Math.max(1, Math.min(bboxW, bboxH) * 0.5);
  }
  const meanEllipseErr = ellipseErrSum / rawPoints.length;
  const meanRectErr = rectErrSum / rawPoints.length;

  // Prefer Rectangle when simplified into 4 corners OR clearly closer to box perimeter
  if (
    (verts.length === 4 && meanRectErr < 0.24) ||
    (meanRectErr < 0.16 && meanRectErr < meanEllipseErr * 0.92)
  ) {
    // Snap near-squares to exact square
    let rectW = bboxW;
    let rectH = bboxH;
    const aspect = bboxW / Math.max(1, bboxH);
    if (aspect >= 0.85 && aspect <= 1.18) {
      const side = (bboxW + bboxH) / 2;
      rectW = side;
      rectH = side;
    }
    const x0 = cx - rectW / 2;
    const y0 = cy - rectH / 2;
    const x1 = cx + rectW / 2;
    const y1 = cy + rectH / 2;
    const c0 = {x: x0, y: y0};
    const c1 = {x: x1, y: y0};
    const c2 = {x: x1, y: y1};
    const c3 = {x: x0, y: y1};
    const rectPts: CanvasPoint[] = [
      ...interpolateSegment(c0, c1, avgP, 8).slice(0, -1),
      ...interpolateSegment(c1, c2, avgP, 8).slice(0, -1),
      ...interpolateSegment(c2, c3, avgP, 8).slice(0, -1),
      ...interpolateSegment(c3, c0, avgP, 8),
    ];
    return {kind: 'rect', points: rectPts};
  }

  // Ellipse / Circle
  if (meanEllipseErr < 0.23) {
    let erx = rx;
    let ery = ry;
    const aspect = rx / Math.max(1, ry);
    if (aspect >= 0.84 && aspect <= 1.19) {
      const r = (rx + ry) / 2;
      erx = r;
      ery = r;
    }
    const segs = 44;
    const ellPts: CanvasPoint[] = [];
    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      ellPts.push({
        x: cx + Math.cos(theta) * erx,
        y: cy + Math.sin(theta) * ery,
        p: avgP,
      });
    }
    return {kind: 'ellipse', points: ellPts};
  }

  return null;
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
  }
): void {
  if (points.length === 0) return;
  const {tool, color, baseWidthPx, isDarkSurface = false} = options;
  const smoothed = smoothCanvasPoints(points);

  ctx.save();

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

  // PEN: smooth pressure-sensitive variable-width filled ink ribbon
  const outline = buildVariableWidthOutline(smoothed, baseWidthPx);
  if (outline.length >= 3) {
    ctx.globalAlpha = options.opacity ?? 0.96;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(outline[0].x, outline[0].y);
    for (let i = 1; i < outline.length; i++) {
      ctx.lineTo(outline[i].x, outline[i].y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
