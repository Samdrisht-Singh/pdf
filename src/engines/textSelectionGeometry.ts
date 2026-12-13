export interface MarkerPreset {
  id:
    | 'yellow'
    | 'green'
    | 'pink'
    | 'blue'
    | 'amber'
    | 'orange'
    | 'lavender'
    | 'coral'
    | 'teal'
    | 'lime'
    | 'periwinkle'
    | 'grey';
  label: string;
  hex: string;
  ringHex: string;
  meaning: string;
}

/**
 * Curated 12-colour notebook highlighter marker palette.
 * Designed to look crisp and luminous with CSS mix-blend-mode: multiply
 * and PDF /BM /Multiply appearance streams while keeping text razor-sharp.
 * Indices 0..3 preserve the classic 4 quick-access swatches.
 */
export const MARKER_PRESETS: MarkerPreset[] = [
  {id: 'yellow', label: 'Yellow', hex: '#FDE047', ringHex: '#CA8A04', meaning: 'Key Idea'},
  {id: 'green', label: 'Mint Green', hex: '#86EFAC', ringHex: '#16A34A', meaning: 'Formula / Definition'},
  {id: 'pink', label: 'Soft Pink', hex: '#F9A8D4', ringHex: '#DB2777', meaning: 'Exam / Important'},
  {id: 'blue', label: 'Sky Blue', hex: '#93C5FD', ringHex: '#2563EB', meaning: 'Example / Date'},
  {id: 'amber', label: 'Warm Gold', hex: '#FCD34D', ringHex: '#D97706', meaning: 'Concept'},
  {id: 'orange', label: 'Peach Orange', hex: '#FDBA74', ringHex: '#EA580C', meaning: 'Doubt / Review'},
  {id: 'lavender', label: 'Lavender', hex: '#DDD6FE', ringHex: '#7C3AED', meaning: 'Quote / Vocab'},
  {id: 'coral', label: 'Coral Red', hex: '#FCA5A5', ringHex: '#DC2626', meaning: 'Warning / Trap'},
  {id: 'teal', label: 'Aqua Teal', hex: '#99F6E4', ringHex: '#0D9488', meaning: 'Diagram / Fact'},
  {id: 'lime', label: 'Fresh Lime', hex: '#BEF264', ringHex: '#65A30D', meaning: 'Summary'},
  {id: 'periwinkle', label: 'Periwinkle', hex: '#C7D2FE', ringHex: '#4F46E5', meaning: 'Reference'},
  {id: 'grey', label: 'Warm Grey', hex: '#CBD5E1', ringHex: '#475569', meaning: 'Context / Note'},
];

export const PRIMARY_MARKER_PRESETS: MarkerPreset[] = MARKER_PRESETS.slice(0, 4);

export const DEFAULT_MARKER_HEX = MARKER_PRESETS[0].hex;

export interface ViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Standard PDF /QuadPoints tuple for one line quad:
 * [tlX, tlY, trX, trY, blX, blY, brX, brY] in PDF page user space.
 */
export type PdfQuad = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface ViewportTransformLike {
  width: number;
  height: number;
  rotation?: number;
  convertToPdfPoint(x: number, y: number): [number, number] | number[];
  convertToViewportPoint(x: number, y: number): [number, number] | number[];
}

export interface ProjectedQuad {
  points: [number, number][]; // [TL, TR, BR, BL] in viewport CSS pixels
  box: ViewportRect;
  /** Visual reading-order top-left, top-right, bottom-left, bottom-right */
  tl: [number, number];
  tr: [number, number];
  bl: [number, number];
  br: [number, number];
}

/**
 * Filters raw DOM selection rectangles (from Range.getClientRects()) converted
 * into page-local CSS coordinates and merges words on the SAME visual line
 * without EVER merging separate lines into one big box.
 */
export function mergeSelectionRectsByLine(
  rawRects: ViewportRect[],
  pageWidth: number,
  pageHeight: number
): ViewportRect[] {
  if (rawRects.length === 0 || pageWidth <= 0 || pageHeight <= 0) return [];

  // 1. Clamp to page bounds and reject degenerate or whole-container artifacts
  const cleaned: ViewportRect[] = [];
  for (const r of rawRects) {
    const x1 = Math.max(0, Math.min(pageWidth, r.x));
    const y1 = Math.max(0, Math.min(pageHeight, r.y));
    const x2 = Math.max(0, Math.min(pageWidth, r.x + r.w));
    const y2 = Math.max(0, Math.min(pageHeight, r.y + r.h));
    const w = x2 - x1;
    const h = y2 - y1;

    if (w < 1.2 || h < 2.0) continue;
    // Ignore accidental container-spanning rects sometimes emitted by browsers
    if (h > pageHeight * 0.4 && w > pageWidth * 0.85) continue;

    cleaned.push({x: x1, y: y1, w, h});
  }

  if (cleaned.length === 0) return [];

  // 2. Group into visual lines based on vertical overlap & baseline proximity
  interface LineGroup {
    top: number;
    bottom: number;
    rects: ViewportRect[];
  }

  const sortedByY = [...cleaned].sort((a, b) => {
    const cyA = a.y + a.h / 2;
    const cyB = b.y + b.h / 2;
    if (Math.abs(cyA - cyB) > 1.5) return cyA - cyB;
    return a.x - b.x;
  });

  const lines: LineGroup[] = [];
  for (const rect of sortedByY) {
    const rectTop = rect.y;
    const rectBottom = rect.y + rect.h;
    const rectCy = rect.y + rect.h / 2;

    let matchedLine: LineGroup | null = null;
    let bestOverlap = 0;

    for (const line of lines) {
      const lineH = line.bottom - line.top;
      const lineCy = (line.top + line.bottom) / 2;
      const overlap =
        Math.min(rectBottom, line.bottom) - Math.max(rectTop, line.top);
      const minH = Math.min(rect.h, lineH);
      const maxH = Math.max(rect.h, lineH);

      const sameLine =
        overlap >= minH * 0.42 && Math.abs(rectCy - lineCy) <= maxH * 0.55;

      if (sameLine && overlap > bestOverlap) {
        bestOverlap = overlap;
        matchedLine = line;
      }
    }

    if (matchedLine) {
      matchedLine.rects.push(rect);
      // Keep tight vertical bounds using weighted/median-safe envelope
      matchedLine.top = Math.min(matchedLine.top, rectTop);
      matchedLine.bottom = Math.max(matchedLine.bottom, rectBottom);
    } else {
      lines.push({
        top: rectTop,
        bottom: rectBottom,
        rects: [rect],
      });
    }
  }

  // 3. Within each line, merge adjacent/overlapping word rects into smooth strips
  //    while respecting large multi-column gaps so 2-column PDFs don't bridge columns.
  const merged: ViewportRect[] = [];
  for (const line of lines) {
    const byX = [...line.rects].sort((a, b) => a.x - b.x);
    let cur = {...byX[0]};

    for (let i = 1; i < byX.length; i++) {
      const next = byX[i];
      const avgH = (cur.h + next.h) / 2;
      // Allow bridging normal word spaces (~0.75 * line height), not wide column gutters
      const maxGap = Math.max(6, Math.min(28, avgH * 0.85));

      if (next.x <= cur.x + cur.w + maxGap) {
        const right = Math.max(cur.x + cur.w, next.x + next.w);
        const top = Math.min(cur.y, next.y);
        const bottom = Math.max(cur.y + cur.h, next.y + next.h);
        cur = {
          x: cur.x,
          y: top,
          w: right - cur.x,
          h: bottom - top,
        };
      } else {
        merged.push(padLineRect(cur, pageWidth, pageHeight));
        cur = {...next};
      }
    }
    merged.push(padLineRect(cur, pageWidth, pageHeight));
  }

  // Sort top-to-bottom, left-to-right for deterministic reading order
  merged.sort((a, b) => {
    if (Math.abs(a.y - b.y) > Math.min(a.h, b.h) * 0.5) return a.y - b.y;
    return a.x - b.x;
  });

  return merged;
}

function padLineRect(
  rect: ViewportRect,
  pageWidth: number,
  pageHeight: number
): ViewportRect {
  const padX = Math.min(2.2, Math.max(1.0, rect.h * 0.1));
  const padY = Math.min(1.8, Math.max(0.5, rect.h * 0.06));
  const x1 = Math.max(0, rect.x - padX);
  const y1 = Math.max(0, rect.y - padY);
  const x2 = Math.min(pageWidth, rect.x + rect.w + padX);
  const y2 = Math.min(pageHeight, rect.y + rect.h + padY);
  return {
    x: x1,
    y: y1,
    w: Math.max(2, x2 - x1),
    h: Math.max(3, y2 - y1),
  };
}

/**
 * Converts a viewport CSS rectangle into a standard ISO 32000-1 PDF QuadPoints
 * tuple [tlX, tlY, trX, trY, blX, blY, brX, brY] in PDF page user space.
 * Automatically accounts for scale and page rotation (0 / 90 / 180 / 270).
 */
export function viewportRectToPdfQuad(
  rect: ViewportRect,
  viewport: ViewportTransformLike
): PdfQuad {
  const tl = viewport.convertToPdfPoint(rect.x, rect.y);
  const tr = viewport.convertToPdfPoint(rect.x + rect.w, rect.y);
  const bl = viewport.convertToPdfPoint(rect.x, rect.y + rect.h);
  const br = viewport.convertToPdfPoint(rect.x + rect.w, rect.y + rect.h);

  return [
    roundCoord(tl[0]),
    roundCoord(tl[1]),
    roundCoord(tr[0]),
    roundCoord(tr[1]),
    roundCoord(bl[0]),
    roundCoord(bl[1]),
    roundCoord(br[0]),
    roundCoord(br[1]),
  ];
}

/**
 * Projects a stored PDF user-space Quad back into current viewport CSS pixel
 * coordinates. Works identically at any zoom level, view mode, and page rotation.
 */
export function pdfQuadToViewport(
  quad: number[],
  viewport: ViewportTransformLike
): ProjectedQuad {
  const vTL = viewport.convertToViewportPoint(quad[0], quad[1]);
  const vTR = viewport.convertToViewportPoint(quad[2], quad[3]);
  const vBL = viewport.convertToViewportPoint(quad[4], quad[5]);
  const vBR = viewport.convertToViewportPoint(quad[6], quad[7]);

  const tl: [number, number] = [vTL[0], vTL[1]];
  const tr: [number, number] = [vTR[0], vTR[1]];
  const bl: [number, number] = [vBL[0], vBL[1]];
  const br: [number, number] = [vBR[0], vBR[1]];

  const xs = [tl[0], tr[0], bl[0], br[0]];
  const ys = [tl[1], tr[1], bl[1], br[1]];
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  return {
    points: [tl, tr, br, bl],
    box: {
      x: minX,
      y: minY,
      w: Math.max(1, maxX - minX),
      h: Math.max(1, maxY - minY),
    },
    tl,
    tr,
    bl,
    br,
  };
}

/**
 * Computes normalized 0..1 bounding box across an array of viewport rects.
 */
export function computeNormalizedBounds(
  rects: ViewportRect[],
  pageWidth: number,
  pageHeight: number
): {x: number; y: number; w: number; h: number} {
  if (rects.length === 0 || pageWidth <= 0 || pageHeight <= 0) {
    return {x: 0, y: 0, w: 0, h: 0};
  }
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));

  return {
    x: Math.max(0, Math.min(1, minX / pageWidth)),
    y: Math.max(0, Math.min(1, minY / pageHeight)),
    w: Math.max(0.002, Math.min(1, (maxX - minX) / pageWidth)),
    h: Math.max(0.002, Math.min(1, (maxY - minY) / pageHeight)),
  };
}

/**
 * Flattens an array of PdfQuads into a flat PDF /QuadPoints numeric array
 * (8 numbers per quad) and computes the enclosing PDF /Rect [minX, minY, maxX, maxY].
 */
export function buildPdfQuadPointsAndRect(
  quads: number[][],
  padPt = 0.5
): {quadPoints: number[]; rect: [number, number, number, number]} {
  const quadPoints: number[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const q of quads) {
    if (q.length < 8) continue;
    for (let i = 0; i < 8; i += 2) {
      const x = q[i];
      const y = q[i + 1];
      quadPoints.push(roundCoord(x), roundCoord(y));
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    return {quadPoints: [], rect: [0, 0, 0, 0]};
  }

  return {
    quadPoints,
    rect: [
      roundCoord(minX - padPt),
      roundCoord(minY - padPt),
      roundCoord(maxX + padPt),
      roundCoord(maxY + padPt),
    ],
  };
}

/**
 * Checks whether a point (px, py) lies inside any projected quad bounding box
 * (with small hit padding for easy clicking on underlines/highlights).
 */
export function hitTestProjectedQuads(
  px: number,
  py: number,
  projectedQuads: ProjectedQuad[],
  hitPad = 3
): boolean {
  for (const q of projectedQuads) {
    if (
      px >= q.box.x - hitPad &&
      px <= q.box.x + q.box.w + hitPad &&
      py >= q.box.y - hitPad &&
      py <= q.box.y + q.box.h + hitPad
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Builds a smooth rounded SVG path around a 4-corner quad [TL, TR, BR, BL]
 * so notebook marker strokes always have soft rounded ends even on rotated pages.
 */
export function buildSoftQuadSvgPath(
  points: [number, number][],
  radius = 3
): string {
  if (points.length !== 4) return '';
  const n = 4;
  const segments: string[] = [];

  for (let i = 0; i < n; i++) {
    const prev = points[(i + n - 1) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const len1 = Math.hypot(v1x, v1y) || 1;

    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(radius, len1 * 0.35, len2 * 0.35);
    const pStartX = curr[0] + (v1x / len1) * r;
    const pStartY = curr[1] + (v1y / len1) * r;
    const pEndX = curr[0] + (v2x / len2) * r;
    const pEndY = curr[1] + (v2y / len2) * r;

    if (i === 0) {
      segments.push(`M ${pStartX.toFixed(2)} ${pStartY.toFixed(2)}`);
    } else {
      segments.push(`L ${pStartX.toFixed(2)} ${pStartY.toFixed(2)}`);
    }
    segments.push(
      `Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${pEndX.toFixed(2)} ${pEndY.toFixed(2)}`
    );
  }
  segments.push('Z');
  return segments.join(' ');
}

export interface SelectionPopupPositionInput {
  /** Center X of the selection in page-local CSS px */
  anchorCenterX: number;
  /** Top Y of the first selected line in page-local CSS px */
  selectionTopY: number;
  /** Bottom Y of the last selected line in page-local CSS px */
  selectionBottomY: number;
  /** Estimated width & height of the popup in CSS px */
  popupWidth: number;
  popupHeight: number;
  /** Full page dimensions in CSS px */
  pageWidth: number;
  pageHeight: number;
  /** Visible portion of the page inside the scroll viewport (page-local CSS px) */
  visibleBounds?: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
  gap?: number;
  margin?: number;
  /** Preferred side relative to the selection band. Defaults to 'above'. Use 'below' on touch devices where the native bar sits above. */
  preferredPlacement?: 'above' | 'below';
  /** Extra top clearance reserved above selectionTopY for the browser's native selection menu if fallback ever places above. */
  nativeTopReservePx?: number;
}

export interface SelectionPopupPositionResult {
  left: number;
  top: number;
  placement: 'above' | 'below';
}

/**
 * Computes popup coordinates placed cleanly above or below the text selection
 * (defaulting to 'above' on desktop/stylus, or 'below' on touch devices where
 * the OS native bar sits above), strictly clamped inside the visible viewport
 * so the popup NEVER covers the selected text or native menu and NEVER clips off-screen.
 */
export function computeSelectionPopupPosition(
  input: SelectionPopupPositionInput
): SelectionPopupPositionResult {
  const gap = input.gap ?? 10;
  const margin = input.margin ?? 8;
  const preferred = input.preferredPlacement ?? 'above';
  const nativeTopReserve = Math.max(0, input.nativeTopReservePx ?? 0);

  const visLeft = Math.max(0, input.visibleBounds?.left ?? 0);
  const visTop = Math.max(0, input.visibleBounds?.top ?? 0);
  const visRight = Math.min(
    input.pageWidth,
    input.visibleBounds?.right ?? input.pageWidth
  );
  const visBottom = Math.min(
    input.pageHeight,
    input.visibleBounds?.bottom ?? input.pageHeight
  );

  const minLeft = visLeft + margin;
  const maxLeft = Math.max(minLeft, visRight - input.popupWidth - margin);
  const desiredLeft = input.anchorCenterX - input.popupWidth / 2;
  const left = Math.max(minLeft, Math.min(maxLeft, desiredLeft));

  const aboveTop = input.selectionTopY - nativeTopReserve - input.popupHeight - gap;
  const belowTop = input.selectionBottomY + gap;

  const fitsAbove = aboveTop >= visTop + margin;
  const fitsBelow = belowTop + input.popupHeight <= visBottom - margin;

  if (preferred === 'below') {
    if (fitsBelow) {
      return {left: roundCoord(left), top: roundCoord(belowTop), placement: 'below'};
    }
    if (fitsAbove) {
      return {left: roundCoord(left), top: roundCoord(aboveTop), placement: 'above'};
    }
    // Neither fits with full clearance: avoid colliding with the top native bar zone
    // by anchoring cleanly inside the bottom of the visible viewport unless space above
    // (past nativeTopReserve) is strictly larger.
    const usableSpaceAbove = Math.max(0, input.selectionTopY - nativeTopReserve - visTop);
    const spaceBelow = Math.max(0, visBottom - input.selectionBottomY);
    if (spaceBelow >= usableSpaceAbove || nativeTopReserve > 0) {
      const clampedBelow = Math.max(
        visTop + margin,
        Math.min(visBottom - input.popupHeight - margin, belowTop)
      );
      return {left: roundCoord(left), top: roundCoord(clampedBelow), placement: 'below'};
    }
    const clampedAbove = Math.max(
      visTop + margin,
      Math.min(visBottom - input.popupHeight - margin, aboveTop)
    );
    return {left: roundCoord(left), top: roundCoord(clampedAbove), placement: 'above'};
  }

  if (fitsAbove) {
    return {left: roundCoord(left), top: roundCoord(aboveTop), placement: 'above'};
  }
  if (fitsBelow) {
    return {left: roundCoord(left), top: roundCoord(belowTop), placement: 'below'};
  }

  // Fallback when selection nearly fills the visible viewport height:
  // choose whichever side has more room without overlapping the primary selection band if possible.
  const spaceAbove = input.selectionTopY - visTop;
  const spaceBelow = visBottom - input.selectionBottomY;
  if (spaceBelow >= spaceAbove) {
    const clampedBelow = Math.max(
      visTop + margin,
      Math.min(visBottom - input.popupHeight - margin, belowTop)
    );
    return {left: roundCoord(left), top: roundCoord(clampedBelow), placement: 'below'};
  }
  const clampedAbove = Math.max(
    visTop + margin,
    Math.min(visBottom - input.popupHeight - margin, aboveTop)
  );
  return {left: roundCoord(left), top: roundCoord(clampedAbove), placement: 'above'};
}

function roundCoord(v: number): number {
  return Math.round(v * 1000) / 1000;
}
