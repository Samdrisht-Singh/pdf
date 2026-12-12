import type {AnnotationTool, NormalizedRect, SelectionMode} from '../types/document';

export type SelectionInputKind = 'mouse' | 'pen' | 'touch';

export type DetectedPlatform = 'ios' | 'android' | 'desktop';

/** Hold duration (ms) on touch devices to auto-highlight when Highlighter/markup tool is selected first */
export const HOLD_TO_HIGHLIGHT_MS = 320;

/** Max finger movement (px) before the hold timer fires before treating the gesture as a normal scroll */
export const HOLD_CANCEL_MOVE_PX = 10;

/**
 * Returns true ONLY when the user explicitly selected a text-markup tool first
 * (Highlighter, Underline, Strikethrough) and is interacting via finger touch
 * (never when Select tool is active, never for mouse or stylus, and never while stylus ink is active).
 */
export function shouldUseTouchHoldHighlight(params: {
  activeTool: AnnotationTool;
  pointerType: string | null | undefined;
  stylusActive?: boolean;
}): boolean {
  const {activeTool, pointerType, stylusActive = false} = params;
  if (stylusActive) return false;
  if (pointerType !== 'touch') return false;
  return (
    activeTool === 'highlight' ||
    activeTool === 'underline' ||
    activeTool === 'strikethrough'
  );
}

export interface SelectionUiPolicy {
  /** Whether FolioForge's floating selection popup should be rendered */
  showAppPopup: boolean;
  /** Whether FolioForge renders its own custom drag handles and disables native selection */
  useCustomHandles: boolean;
  /** Whether to suppress native callout / contextmenu (-webkit-touch-callout: none + preventDefault) */
  suppressNativeCallout: boolean;
  /** Whether the browser's native floating menu (Copy / Web search / Share) is likely visible above the selection */
  nativeMenuLikely: boolean;
  /** Preferred side relative to the selected text band */
  preferredPlacement: 'above' | 'below';
  /** Clearance between selection edge and popup edge (clears teardrop handles on touch) */
  safeGapPx: number;
  /** Extra clearance reserved above selection for the native floating bar if fallback ever looks above */
  nativeTopReservePx: number;
  /** Touch-sized hit targets (44px) for finger touch ONLY; strictly false for stylus ('pen') and mouse */
  useTouchLayout: boolean;
  /** Hide actions duplicated by the native menu; keep Copy strictly as a single compact icon */
  dedupeNativeActions: boolean;
}

export interface CustomSelectableBox {
  index: number;
  text: string;
  /** Page-local CSS coordinates */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CustomSelectionHandlePoint {
  /** Page-local CSS x */
  x: number;
  /** Page-local CSS y (bottom of handle anchor line) */
  y: number;
  /** Line top in CSS px */
  lineTop: number;
  /** Line height in CSS px */
  lineHeight: number;
}

export interface CustomSelectionResult {
  startIdx: number;
  endIdx: number;
  text: string;
  lineRects: NormalizedRect[];
  /** Bounding box of the selection in page-local CSS px */
  anchor: {
    x: number;
    topY: number;
    bottomY: number;
  };
  startHandle: CustomSelectionHandlePoint;
  endHandle: CustomSelectionHandlePoint;
}

/**
 * Pure platform detector safe for both browser and Node/test environments.
 * Correctly identifies iPadOS Safari (reports platform "MacIntel" with maxTouchPoints > 1).
 */
export function detectPlatform(
  userAgent?: string,
  maxTouchPoints?: number,
  navigatorPlatform?: string
): DetectedPlatform {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const touchPts =
    maxTouchPoints ??
    (typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0);
  const plat =
    navigatorPlatform ??
    (typeof navigator !== 'undefined' ? navigator.platform ?? '' : '');

  if (/iPhone|iPad|iPod/i.test(ua)) {
    return 'ios';
  }
  if (plat === 'MacIntel' && touchPts > 1) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

/**
 * Checks CSS media query `(pointer: coarse)` to detect primary touch devices.
 */
export function isCoarsePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/**
 * Classifies the active selection input device.
 * CRITICAL: A hardware stylus (`pointerType === 'pen'`) is ALWAYS classified as `'pen'`,
 * never `'touch'`, even on tablets or phones with `(pointer: coarse)`.
 */
export function classifySelectionInput(
  lastPointerType: string | null | undefined,
  isCoarse: boolean
): SelectionInputKind {
  if (lastPointerType === 'pen') return 'pen';
  if (lastPointerType === 'mouse') return 'mouse';
  if (lastPointerType === 'touch') return 'touch';
  return isCoarse ? 'touch' : 'mouse';
}

/**
 * Resolves the complete selection UI & suppression policy for the current mode,
 * input pointer type, and platform.
 */
export function resolveSelectionUiPolicy(params: {
  selectionMode: SelectionMode;
  inputKind: SelectionInputKind;
  platform: DetectedPlatform;
  isCoarse: boolean;
}): SelectionUiPolicy {
  const {selectionMode, inputKind, platform, isCoarse} = params;

  if (selectionMode === 'browser') {
    return {
      showAppPopup: false,
      useCustomHandles: false,
      suppressNativeCallout: false,
      nativeMenuLikely: true,
      preferredPlacement: 'below',
      safeGapPx: 26,
      nativeTopReservePx: 58,
      useTouchLayout: inputKind === 'touch',
      dedupeNativeActions: true,
    };
  }

  if (selectionMode === 'app') {
    // Custom app selection handles with `user-select: none`:
    // Native browser selection menu never triggers.
    const isTouch = inputKind === 'touch';
    return {
      showAppPopup: true,
      useCustomHandles: true,
      suppressNativeCallout: true,
      nativeMenuLikely: false,
      preferredPlacement: 'above',
      safeGapPx: isTouch ? 18 : 12,
      nativeTopReservePx: 0,
      useTouchLayout: isTouch,
      dedupeNativeActions: false,
    };
  }

  // Default: 'auto'
  // On finger-touch devices (Android Chrome, iOS Safari, or any coarse touch),
  // native selection menus may still appear above the selected text even with
  // -webkit-touch-callout: none & contextmenu preventDefault.
  // Stylus ('pen') and mouse never trigger the finger-touch layout or opposite-side shift.
  const isTouch = inputKind === 'touch';
  const nativeMenuLikely =
    isTouch && (platform === 'android' || platform === 'ios' || isCoarse);

  return {
    showAppPopup: true,
    useCustomHandles: false,
    suppressNativeCallout: true,
    nativeMenuLikely,
    preferredPlacement: nativeMenuLikely ? 'below' : 'above',
    safeGapPx: nativeMenuLikely ? 26 : 10,
    nativeTopReservePx: nativeMenuLikely ? 58 : 0,
    useTouchLayout: isTouch,
    dedupeNativeActions: nativeMenuLikely,
  };
}

/**
 * Finds the selectable box nearest to a page-local `(x, y)` coordinate.
 * Boxes directly containing `(x, y)` win immediately; otherwise vertical line
 * proximity is weighted higher than horizontal distance so dragging across lines
 * snaps cleanly like native text selection.
 */
export function findNearestBoxIndex(
  boxes: readonly CustomSelectableBox[],
  x: number,
  y: number
): number {
  if (boxes.length === 0) return -1;

  // 1. Direct hit
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x >= b.left - 2 && x <= b.right + 2 && y >= b.top - 2 && y <= b.bottom + 2) {
      return i;
    }
  }

  // 2. Nearest box (weighted strongly by vertical distance)
  let bestIdx = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const dx = x < b.left ? b.left - x : x > b.right ? x - b.right : 0;
    const dy = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
    // Penalize vertical offset 3x so pointer on the same line always wins
    const score = dx + dy * 3;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Returns the index of the selectable text box directly hit or within `maxMarginPx`
 * of `(x, y)`, or `-1` if the touch landed on empty margin/whitespace.
 * Prevents hold-to-highlight from highlighting distant lines when resting a finger
 * on blank margins.
 */
export function findHitBoxIndex(
  boxes: readonly CustomSelectableBox[],
  x: number,
  y: number,
  maxMarginPx = 18
): number {
  if (boxes.length === 0) return -1;

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x >= b.left - 2 && x <= b.right + 2 && y >= b.top - 2 && y <= b.bottom + 2) {
      return i;
    }
  }

  let bestIdx = -1;
  let bestDist = maxMarginPx;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const dx = x < b.left ? b.left - x : x > b.right ? x - b.right : 0;
    const dy = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
    const dist = Math.hypot(dx, dy);
    if (dist <= bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Builds a normalized selection result + handle coordinates from an ordered span range.
 * Used by `"App menu only"` selection mode on both PDF text layers and Notebook views.
 */
export function buildCustomSelectionFromIndices(
  boxes: readonly CustomSelectableBox[],
  rawStartIdx: number,
  rawEndIdx: number,
  pageWidth: number,
  pageHeight: number
): CustomSelectionResult | null {
  if (boxes.length === 0 || pageWidth <= 0 || pageHeight <= 0) return null;
  const clampedStart = Math.max(0, Math.min(boxes.length - 1, rawStartIdx));
  const clampedEnd = Math.max(0, Math.min(boxes.length - 1, rawEndIdx));
  const startIdx = Math.min(clampedStart, clampedEnd);
  const endIdx = Math.max(clampedStart, clampedEnd);

  const slice = boxes.slice(startIdx, endIdx + 1);
  if (slice.length === 0) return null;

  // Group boxes on the same visual line into clean merged highlight rectangles
  const lines: Array<{
    left: number;
    top: number;
    right: number;
    bottom: number;
    texts: string[];
  }> = [];

  for (const box of slice) {
    const h = Math.max(4, box.bottom - box.top);
    const cy = (box.top + box.bottom) / 2;
    const lastLine = lines[lines.length - 1];
    if (
      lastLine &&
      Math.abs(cy - (lastLine.top + lastLine.bottom) / 2) <= Math.max(h, lastLine.bottom - lastLine.top) * 0.65
    ) {
      lastLine.left = Math.min(lastLine.left, box.left);
      lastLine.top = Math.min(lastLine.top, box.top);
      lastLine.right = Math.max(lastLine.right, box.right);
      lastLine.bottom = Math.max(lastLine.bottom, box.bottom);
      lastLine.texts.push(box.text);
    } else {
      lines.push({
        left: box.left,
        top: box.top,
        right: box.right,
        bottom: box.bottom,
        texts: [box.text],
      });
    }
  }

  const lineRects: NormalizedRect[] = lines.map((ln) => ({
    x: Math.max(0, Math.min(1, ln.left / pageWidth)),
    y: Math.max(0, Math.min(1, ln.top / pageHeight)),
    w: Math.max(0.002, Math.min(1, (ln.right - ln.left) / pageWidth)),
    h: Math.max(0.004, Math.min(1, (ln.bottom - ln.top) / pageHeight)),
  }));

  const text = lines
    .map((ln) =>
      ln.texts
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!text) return null;

  const first = lines[0];
  const last = lines[lines.length - 1];

  const minTop = Math.min(...lines.map((l) => l.top));
  const maxBottom = Math.max(...lines.map((l) => l.bottom));

  return {
    startIdx,
    endIdx,
    text,
    lineRects,
    anchor: {
      x: (first.left + first.right) / 2,
      topY: minTop,
      bottomY: maxBottom,
    },
    startHandle: {
      x: first.left,
      y: first.bottom,
      lineTop: first.top,
      lineHeight: Math.max(10, first.bottom - first.top),
    },
    endHandle: {
      x: last.right,
      y: last.bottom,
      lineTop: last.top,
      lineHeight: Math.max(10, last.bottom - last.top),
    },
  };
}

/**
 * Computes an initial custom selection from drag start & end coordinates.
 */
export function computeCustomTextSelection(
  boxes: readonly CustomSelectableBox[],
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  pageWidth: number,
  pageHeight: number
): CustomSelectionResult | null {
  if (boxes.length === 0) return null;
  const startIdx = findNearestBoxIndex(boxes, startX, startY);
  const endIdx = findNearestBoxIndex(boxes, endX, endY);
  if (startIdx < 0 || endIdx < 0) return null;
  return buildCustomSelectionFromIndices(
    boxes,
    startIdx,
    endIdx,
    pageWidth,
    pageHeight
  );
}

/**
 * Updates a custom selection when dragging either the `'start'` or `'end'` handle.
 */
export function updateCustomSelectionHandle(
  boxes: readonly CustomSelectableBox[],
  currentStartIdx: number,
  currentEndIdx: number,
  handle: 'start' | 'end',
  dragX: number,
  dragY: number,
  pageWidth: number,
  pageHeight: number
): CustomSelectionResult | null {
  if (boxes.length === 0) return null;
  const targetIdx = findNearestBoxIndex(boxes, dragX, dragY);
  if (targetIdx < 0) return null;
  const nextStart = handle === 'start' ? targetIdx : currentStartIdx;
  const nextEnd = handle === 'end' ? targetIdx : currentEndIdx;
  return buildCustomSelectionFromIndices(
    boxes,
    nextStart,
    nextEnd,
    pageWidth,
    pageHeight
  );
}

/**
 * Splits a raw text string (such as a multi-word PDF.js text-layer `<span>`)
 * into individual non-whitespace word slices with exact character offsets.
 */
export function splitTextIntoWordSlices(
  raw: string
): Array<{text: string; start: number; end: number}> {
  const slices: Array<{text: string; start: number; end: number}> = [];
  if (!raw) return slices;
  const wordRe = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = wordRe.exec(raw)) !== null) {
    slices.push({
      text: match[0],
      start: match.index,
      end: match.index + match[0].length,
    });
  }
  return slices;
}

/**
 * Computes a proportional horizontal sub-rect for a word inside a parent line span.
 * Used as a clean fallback if a browser returns a degenerate Range rect on a CSS-transformed span.
 */
export function computeProportionalWordRect(
  spanRect: {left: number; top: number; right: number; bottom: number},
  totalLength: number,
  start: number,
  end: number
): {left: number; top: number; right: number; bottom: number} {
  const safeTotal = Math.max(1, totalLength);
  const w = Math.max(0, spanRect.right - spanRect.left);
  const f0 = Math.max(0, Math.min(1, start / safeTotal));
  const f1 = Math.max(f0, Math.min(1, end / safeTotal));
  return {
    left: spanRect.left + w * f0,
    top: spanRect.top,
    right: spanRect.left + w * f1,
    bottom: spanRect.bottom,
  };
}

/**
 * Extracts individual word-level selectable bounding boxes from any DOM text container
 * (PDF.js `.ff-text-layer` or Notebook `.ff-nb-text-surface`).
 * Ensures touching/holding a single word highlights ONLY that word—never the whole line span.
 */
export function extractWordBoxesFromContainer(
  rootEl: HTMLElement,
  originRect: {left: number; top: number}
): CustomSelectableBox[] {
  if (typeof document === 'undefined') return [];
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const boxes: CustomSelectableBox[] = [];

  let node = walker.nextNode();
  while (node) {
    const raw = node.nodeValue ?? '';
    const slices = splitTextIntoWordSlices(raw);
    if (slices.length > 0) {
      const parentEl = node.parentElement;
      const parentRect = parentEl ? parentEl.getBoundingClientRect() : null;
      const parentValid =
        parentRect !== null && parentRect.width >= 1 && parentRect.height >= 1;

      for (const slice of slices) {
        let left = 0;
        let top = 0;
        let right = 0;
        let bottom = 0;
        let ok = false;

        try {
          range.setStart(node, slice.start);
          range.setEnd(node, slice.end);
          const r = range.getBoundingClientRect();
          if (r.width >= 1 && r.height >= 1) {
            left = r.left;
            top = r.top;
            right = r.right;
            bottom = r.bottom;
            // Guard against any browser quirk returning a full-line rect for a multi-word span
            if (
              slices.length > 1 &&
              parentValid &&
              parentRect &&
              r.width > parentRect.width * 0.92 &&
              slice.text.length < raw.trim().length * 0.65
            ) {
              const prop = computeProportionalWordRect(
                parentRect,
                raw.length,
                slice.start,
                slice.end
              );
              left = prop.left;
              top = prop.top;
              right = prop.right;
              bottom = prop.bottom;
            }
            ok = true;
          }
        } catch {
          // Fallback below
        }

        if (!ok && parentValid && parentRect) {
          const prop = computeProportionalWordRect(
            parentRect,
            raw.length,
            slice.start,
            slice.end
          );
          if (prop.right - prop.left >= 1 && prop.bottom - prop.top >= 1) {
            left = prop.left;
            top = prop.top;
            right = prop.right;
            bottom = prop.bottom;
            ok = true;
          }
        }

        if (ok) {
          boxes.push({
            index: boxes.length,
            text: slice.text,
            left: left - originRect.left,
            top: top - originRect.top,
            right: right - originRect.left,
            bottom: bottom - originRect.top,
          });
        }
      }
    }
    node = walker.nextNode();
  }

  return boxes;
}
