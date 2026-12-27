/**
 * FolioForge PDF Viewport Layout, Virtualisation, Scroll Anchor & Prioritised Render Queue.
 *
 * Pure, deterministic, 100% offline engine providing ONE single source of truth for:
 * - Exact per-page geometry & cumulative vertical offsets (zero layout jumps)
 * - O(log N) visible page window computation with configurable overscan buffer
 * - Scroll anchor capture & restoration across zoom, resize, and mode switches
 * - Programmatic scroll guard to eliminate scroll <-> currentPage feedback loops
 * - Prioritised, cancellable canvas render queue (visible pages first, bounded concurrency)
 */

export interface PageBaseSize {
  width: number;
  height: number;
}

export interface PageLayoutSlot {
  pageNumber: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface ContinuousLayoutResult {
  slots: PageLayoutSlot[];
  totalHeight: number;
  gapPx: number;
  paddingTopPx: number;
  paddingBottomPx: number;
}

export interface VisibleWindowRange {
  /** 1-based inclusive first page to mount (includes overscan buffer) */
  startPage: number;
  /** 1-based inclusive last page to mount (includes overscan buffer) */
  endPage: number;
  /** 1-based inclusive first page actually intersecting the viewport */
  firstVisiblePage: number;
  /** 1-based inclusive last page actually intersecting the viewport */
  lastVisiblePage: number;
  /** Exact vertical spacer height (px) for unmounted pages above startPage */
  topSpacerPx: number;
  /** Exact vertical spacer height (px) for unmounted pages below endPage */
  bottomSpacerPx: number;
}

export interface ScrollAnchor {
  pageNumber: number;
  /** Fraction [0..1] down `pageNumber` aligned with the reading anchor line */
  offsetRatio: number;
}

export const DEFAULT_A4_SIZE: PageBaseSize = {width: 595, height: 842};

export const MAX_CANVAS_PIXELS_NORMAL = 20_000_000; // razor-sharp HiDPI rendering on desktop
export const MAX_CANVAS_PIXELS_TABLET = 3_600_000; // strict 3.6M pixel cap on touch tablets to prevent freezes & OOM
export const MAX_CANVAS_PIXELS_PERF = 2_400_000; // lean buffer in Performance mode
export const MAX_TABLET_DPR = 1.75;

/**
 * Computes safe HiDPI canvas backing-store dimensions.
 * - Touch tablets: strictly capped at 3,600,000 pixels and DPR 1.75
 *   `dpr = min(devicePixelRatio, 1.75, sqrt(3600000 / (cssWidth * cssHeight)))`
 * - Desktop: crisp HiDPI rendering up to 3.0x DPR.
 */
export function computeSafeCanvasDimensions(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio = 1,
  performanceMode = false
): {pixelW: number; pixelH: number; effectiveDpr: number} {
  const safeW = Math.max(1, cssWidth);
  const safeH = Math.max(1, cssHeight);
  const isCoarseTouch =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  let effectiveDpr: number;
  if (performanceMode) {
    const rawDpr = Math.min(1.25, Math.max(1.0, devicePixelRatio || 1));
    const areaCapDpr = Math.sqrt(MAX_CANVAS_PIXELS_PERF / (safeW * safeH));
    effectiveDpr = Math.max(0.25, Math.min(rawDpr, areaCapDpr));
  } else if (isCoarseTouch) {
    const areaCapDpr = Math.sqrt(MAX_CANVAS_PIXELS_TABLET / (safeW * safeH));
    effectiveDpr = Math.max(
      0.25,
      Math.min(devicePixelRatio || 1, MAX_TABLET_DPR, areaCapDpr)
    );
  } else {
    const rawDpr = Math.min(Math.max(2.0, devicePixelRatio || 1), 3.0);
    const areaCapDpr = Math.sqrt(MAX_CANVAS_PIXELS_NORMAL / (safeW * safeH));
    effectiveDpr = Math.max(0.25, Math.min(rawDpr, areaCapDpr));
  }

  return {
    pixelW: Math.max(1, Math.floor(safeW * effectiveDpr)),
    pixelH: Math.max(1, Math.floor(safeH * effectiveDpr)),
    effectiveDpr,
  };
}

export interface CanvasSlice {
  x: number;
  y: number;
  w: number;
  h: number;
  pixelW: number;
  pixelH: number;
  effectiveDpr: number;
  isTiled: boolean;
}

/**
 * Returns a full-page canvas slice when it fits at sharp DPR inside the device
 * pixel cap; otherwise slices to the visible viewport rectangle (+ overscan)
 * so zoomed-in tablet pages (e.g. 400% on Android DPR 1.25) stay crisp without
 * exceeding MAX_CANVAS_PIXELS_TABLET.
 */
export function computeViewportCanvasSlice(
  pageW: number,
  pageH: number,
  visibleRect: {left: number; top: number; right: number; bottom: number} | null,
  devicePixelRatio = 1,
  performanceMode = false,
  overscanPx = 160
): CanvasSlice {
  const safePageW = Math.max(1, pageW);
  const safePageH = Math.max(1, pageH);
  const isCoarseTouch =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  const desiredDpr = performanceMode
    ? Math.min(1.25, Math.max(1.0, devicePixelRatio || 1))
    : isCoarseTouch
      ? Math.min(devicePixelRatio || 1, MAX_TABLET_DPR)
      : Math.min(Math.max(2.0, devicePixelRatio || 1), 3.0);

  const full = computeSafeCanvasDimensions(
    safePageW,
    safePageH,
    devicePixelRatio,
    performanceMode
  );

  // Use full-page canvas whenever it already hits full sharpness or no viewport rect is known
  if (!visibleRect || full.effectiveDpr >= desiredDpr - 0.01) {
    return {
      x: 0,
      y: 0,
      w: safePageW,
      h: safePageH,
      pixelW: full.pixelW,
      pixelH: full.pixelH,
      effectiveDpr: full.effectiveDpr,
      isTiled: false,
    };
  }

  const x0 = Math.max(0, Math.floor(visibleRect.left - overscanPx));
  const y0 = Math.max(0, Math.floor(visibleRect.top - overscanPx));
  const x1 = Math.min(safePageW, Math.ceil(visibleRect.right + overscanPx));
  const y1 = Math.min(safePageH, Math.ceil(visibleRect.bottom + overscanPx));

  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);

  // If the expanded slice already spans virtually the whole page, avoid tiling
  if (w >= safePageW - 2 && h >= safePageH - 2) {
    return {
      x: 0,
      y: 0,
      w: safePageW,
      h: safePageH,
      pixelW: full.pixelW,
      pixelH: full.pixelH,
      effectiveDpr: full.effectiveDpr,
      isTiled: false,
    };
  }

  const sliceDims = computeSafeCanvasDimensions(
    w,
    h,
    devicePixelRatio,
    performanceMode
  );

  return {
    x: x0,
    y: y0,
    w,
    h,
    pixelW: sliceDims.pixelW,
    pixelH: sliceDims.pixelH,
    effectiveDpr: sliceDims.effectiveDpr,
    isTiled: true,
  };
}

/**
 * Computes exact scaled dimensions and cumulative Y offsets for every page 1..numPages.
 * Used for both Original PDF view (exact `baseSize * scale`) and Notebook Reflow view
 * (measured or estimated heights per page).
 */
export function computeContinuousLayout(options: {
  numPages: number;
  scale: number;
  pageSizes?: ReadonlyMap<number, PageBaseSize>;
  measuredHeights?: ReadonlyMap<number, number>;
  defaultSize?: PageBaseSize;
  gapPx?: number;
  paddingTopPx?: number;
  paddingBottomPx?: number;
}): ContinuousLayoutResult {
  const {
    numPages,
    scale,
    pageSizes,
    measuredHeights,
    defaultSize = DEFAULT_A4_SIZE,
    gapPx = 28,
    paddingTopPx = 0,
    paddingBottomPx = 0,
  } = options;

  const safeCount = Math.max(0, Math.floor(numPages));
  const safeScale = Math.max(0.1, scale);
  const slots: PageLayoutSlot[] = new Array(safeCount);
  let y = paddingTopPx;

  for (let i = 0; i < safeCount; i++) {
    const pageNumber = i + 1;
    const base = pageSizes?.get(pageNumber) ?? defaultSize;
    const width = Math.max(1, Math.floor(base.width * safeScale));
    const measuredH = measuredHeights?.get(pageNumber);
    const height =
      measuredH !== undefined && measuredH > 0
        ? Math.ceil(measuredH)
        : Math.max(1, Math.floor(base.height * safeScale));
    const bottom = y + height;
    slots[i] = {
      pageNumber,
      top: y,
      bottom,
      width,
      height,
    };
    y = bottom + (i < safeCount - 1 ? gapPx : 0);
  }

  const totalHeight = safeCount > 0 ? y + paddingBottomPx : 0;
  return {
    slots,
    totalHeight,
    gapPx,
    paddingTopPx,
    paddingBottomPx,
  };
}

/**
 * Binary-searches the first slot whose bottom >= targetY.
 */
function findFirstSlotAtOrAfterY(
  slots: readonly PageLayoutSlot[],
  targetY: number
): number {
  let lo = 0;
  let hi = slots.length - 1;
  let ans = slots.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (slots[mid].bottom >= targetY) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return ans;
}

/**
 * Computes which pages intersect the viewport plus a bounded overscan buffer,
 * along with exact spacer heights so total scrollHeight stays constant.
 */
export function computeVisibleWindow(
  layout: ContinuousLayoutResult,
  scrollTop: number,
  viewportHeight: number,
  overscanPages = 2
): VisibleWindowRange {
  const {slots, gapPx, paddingTopPx, paddingBottomPx, totalHeight} = layout;
  const count = slots.length;
  if (count === 0) {
    return {
      startPage: 1,
      endPage: 0,
      firstVisiblePage: 1,
      lastVisiblePage: 0,
      topSpacerPx: 0,
      bottomSpacerPx: 0,
    };
  }

  const clampedTop = Math.max(0, scrollTop);
  const viewBottom = clampedTop + Math.max(200, viewportHeight);

  const firstIdx = findFirstSlotAtOrAfterY(slots, clampedTop);
  let lastIdx = firstIdx;
  while (lastIdx + 1 < count && slots[lastIdx + 1].top <= viewBottom) {
    lastIdx++;
  }

  const startIdx = Math.max(0, firstIdx - Math.max(0, overscanPages));
  const endIdx = Math.min(count - 1, lastIdx + Math.max(0, overscanPages));

  // Spacer heights account for gaps cleanly when rendered inside a flex-col with gapPx:
  // If startIdx === 0, topSpacerPx = 0. Otherwise topSpacer sits above slot[startIdx]
  // with ONE gapPx between topSpacer and slot[startIdx], so:
  // paddingTopPx + topSpacerPx + gapPx === slots[startIdx].top
  const topSpacerPx =
    startIdx > 0
      ? Math.max(0, slots[startIdx].top - paddingTopPx - gapPx)
      : 0;

  const bottomSpacerPx =
    endIdx < count - 1
      ? Math.max(
          0,
          totalHeight - paddingBottomPx - slots[endIdx].bottom - gapPx
        )
      : 0;

  return {
    startPage: startIdx + 1,
    endPage: endIdx + 1,
    firstVisiblePage: firstIdx + 1,
    lastVisiblePage: lastIdx + 1,
    topSpacerPx,
    bottomSpacerPx,
  };
}

/**
 * Deterministically finds the "current page" at the reading anchor line
 * (top of viewport + small reading offset, capped to 25% of viewport height).
 */
export function findCurrentPageAtScroll(
  layout: ContinuousLayoutResult,
  scrollTop: number,
  viewportHeight: number
): number {
  const {slots} = layout;
  if (slots.length === 0) return 1;
  const anchorOffset = Math.min(80, Math.max(24, viewportHeight * 0.2));
  const probeY = Math.max(0, scrollTop) + anchorOffset;

  const idx = findFirstSlotAtOrAfterY(slots, probeY);
  // If probeY sits inside the gap above slots[idx], prefer slots[idx] only once
  // probeY crosses the midpoint of the gap; otherwise stay on slots[idx - 1].
  if (idx > 0 && probeY < slots[idx].top) {
    const gapMid = (slots[idx - 1].bottom + slots[idx].top) / 2;
    return probeY >= gapMid ? idx + 1 : idx;
  }
  return Math.max(1, Math.min(slots.length, idx + 1));
}

/**
 * Captures the user's exact reading anchor (pageNumber + fraction down that page)
 * before a zoom, resize, or view-mode change.
 */
export function captureScrollAnchor(
  layout: ContinuousLayoutResult,
  scrollTop: number,
  viewportHeight: number
): ScrollAnchor {
  const {slots} = layout;
  if (slots.length === 0) return {pageNumber: 1, offsetRatio: 0};
  const anchorOffset = Math.min(80, Math.max(24, viewportHeight * 0.2));
  const probeY = Math.max(0, scrollTop) + anchorOffset;
  const pageNumber = findCurrentPageAtScroll(layout, scrollTop, viewportHeight);
  const slot = slots[pageNumber - 1];
  if (!slot || slot.height <= 0) return {pageNumber, offsetRatio: 0};
  const rawRatio = (probeY - slot.top) / slot.height;
  return {
    pageNumber,
    offsetRatio: Math.max(0, Math.min(1, rawRatio)),
  };
}

/**
 * Computes the exact scrollTop that restores a previously captured ScrollAnchor
 * in a newly computed layout (e.g., after zoom, container resize, or mode toggle).
 */
export function restoreScrollTopFromAnchor(
  layout: ContinuousLayoutResult,
  anchor: ScrollAnchor,
  viewportHeight: number
): number {
  const {slots, totalHeight} = layout;
  if (slots.length === 0) return 0;
  const clampedPage = Math.max(1, Math.min(slots.length, anchor.pageNumber));
  const slot = slots[clampedPage - 1];
  const anchorOffset = Math.min(80, Math.max(24, viewportHeight * 0.2));
  const ratio = Math.max(0, Math.min(1, anchor.offsetRatio));
  const targetProbeY = slot.top + ratio * slot.height;
  const maxScroll = Math.max(0, totalHeight - Math.max(0, viewportHeight));
  return Math.max(0, Math.min(maxScroll, Math.round(targetProbeY - anchorOffset)));
}

/**
 * Computes the scrollTop compensation delta when page heights above the current
 * viewport change (e.g., lazy page-size discovery or Notebook reflow measurement),
 * so the visible page never jumps vertically.
 */
export function computeScrollCompensationDelta(
  prevLayout: ContinuousLayoutResult,
  nextLayout: ContinuousLayoutResult,
  anchorPageNumber: number
): number {
  const idx = anchorPageNumber - 1;
  if (idx < 0 || idx >= prevLayout.slots.length || idx >= nextLayout.slots.length) {
    return 0;
  }
  return nextLayout.slots[idx].top - prevLayout.slots[idx].top;
}

/**
 * One-source-of-truth programmatic scroll lock.
 * Prevents programmatic scrollTop assignments (goToPage, zoom restore, mode switch)
 * from feeding back into handleContinuousScroll and bouncing `currentPage`.
 */
export class ScrollSyncGuard {
  private lockedUntilMs = 0;
  private targetPage: number | null = null;

  lockForProgrammaticScroll(targetPage: number, durationMs = 260, now = Date.now()): void {
    this.targetPage = targetPage;
    this.lockedUntilMs = now + Math.max(0, durationMs);
  }

  isLocked(now = Date.now()): boolean {
    return now < this.lockedUntilMs;
  }

  getLockedTargetPage(now = Date.now()): number | null {
    return this.isLocked(now) ? this.targetPage : null;
  }

  unlock(): void {
    this.lockedUntilMs = 0;
    this.targetPage = null;
  }
}

/* -------------------------------------------------------------------------- */
/* Prioritised Cancellable Canvas Render Queue                                */
/* -------------------------------------------------------------------------- */

export interface RenderQueueTaskHandle {
  cancel: () => void;
}

interface QueuedRenderItem {
  key: string;
  priority: number;
  seq: number;
  run: (signal: {cancelled: boolean}) => Promise<void>;
  onCancel?: () => void;
  signal: {cancelled: boolean};
}

export interface RenderQueueStats {
  activeCount: number;
  pendingCount: number;
  completedCount: number;
  cancelledCount: number;
}

/**
 * Bounded-concurrency, priority-ordered render queue for PDF page canvases.
 * Lower numeric `priority` runs first (e.g., distance from current visible page: 0, 1, 2...).
 */
export class PdfRenderQueue {
  private readonly maxConcurrency: number;
  private pending: QueuedRenderItem[] = [];
  private active = new Map<string, QueuedRenderItem>();
  private seqCounter = 0;
  private completedCount = 0;
  private cancelledCount = 0;

  constructor(maxConcurrency = 2) {
    this.maxConcurrency = Math.max(1, maxConcurrency);
  }

  enqueue(
    key: string,
    priority: number,
    run: (signal: {cancelled: boolean}) => Promise<void>,
    onCancel?: () => void
  ): RenderQueueTaskHandle {
    // Cancel any previous pending or active task with the same key
    this.cancel(key);

    const item: QueuedRenderItem = {
      key,
      priority,
      seq: ++this.seqCounter,
      run,
      onCancel,
      signal: {cancelled: false},
    };

    this.pending.push(item);
    this.sortPending();
    this.pump();

    return {
      cancel: () => this.cancelItem(item),
    };
  }

  updatePriorities(getPriority: (key: string) => number | null): void {
    let changed = false;
    for (const item of this.pending) {
      const next = getPriority(item.key);
      if (next !== null && next !== item.priority) {
        item.priority = next;
        changed = true;
      }
    }
    if (changed) this.sortPending();
  }

  cancel(key: string): void {
    const idx = this.pending.findIndex((p) => p.key === key);
    if (idx !== -1) {
      const [removed] = this.pending.splice(idx, 1);
      removed.signal.cancelled = true;
      this.cancelledCount++;
      try {
        removed.onCancel?.();
      } catch {
        // ignore
      }
    }
    const running = this.active.get(key);
    if (running) {
      // Immediately vacate the active slot so a hanging cancelled PDF.js promise can NEVER deadlock pump()
      this.active.delete(key);
      if (!running.signal.cancelled) {
        running.signal.cancelled = true;
        this.cancelledCount++;
        try {
          running.onCancel?.();
        } catch {
          // ignore
        }
      }
      this.pump();
    }
  }

  cancelAllExcept(keepKeys: ReadonlySet<string>): void {
    const nextPending: QueuedRenderItem[] = [];
    for (const item of this.pending) {
      if (keepKeys.has(item.key)) {
        nextPending.push(item);
      } else {
        item.signal.cancelled = true;
        this.cancelledCount++;
        try {
          item.onCancel?.();
        } catch {
          // ignore
        }
      }
    }
    this.pending = nextPending;

    let freedAny = false;
    for (const [key, item] of Array.from(this.active.entries())) {
      if (!keepKeys.has(key)) {
        // Immediately vacate active slot so newly visible pages can render even if the old promise hangs
        this.active.delete(key);
        freedAny = true;
        if (!item.signal.cancelled) {
          item.signal.cancelled = true;
          this.cancelledCount++;
          try {
            item.onCancel?.();
          } catch {
            // ignore
          }
        }
      }
    }
    if (freedAny) {
      this.pump();
    }
  }

  clear(): void {
    this.cancelAllExcept(new Set());
  }

  getStats(): RenderQueueStats {
    return {
      activeCount: this.active.size,
      pendingCount: this.pending.length,
      completedCount: this.completedCount,
      cancelledCount: this.cancelledCount,
    };
  }

  private cancelItem(target: QueuedRenderItem): void {
    const idx = this.pending.indexOf(target);
    if (idx !== -1) {
      this.pending.splice(idx, 1);
      if (!target.signal.cancelled) {
        target.signal.cancelled = true;
        this.cancelledCount++;
        try {
          target.onCancel?.();
        } catch {
          // ignore
        }
      }
      return;
    }
    const running = this.active.get(target.key);
    if (running === target) {
      this.active.delete(target.key);
      if (!target.signal.cancelled) {
        target.signal.cancelled = true;
        this.cancelledCount++;
        try {
          target.onCancel?.();
        } catch {
          // ignore
        }
      }
      this.pump();
    }
  }

  private sortPending(): void {
    this.pending.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.seq - b.seq;
    });
  }

  private pump(): void {
    while (this.active.size < this.maxConcurrency && this.pending.length > 0) {
      const next = this.pending.shift()!;
      if (next.signal.cancelled) continue;
      this.active.set(next.key, next);
      let taskPromise: Promise<void>;
      try {
        taskPromise = Promise.resolve(next.run(next.signal));
      } catch (err) {
        taskPromise = Promise.reject(err);
      }
      taskPromise
        .then(() => {
          if (!next.signal.cancelled) {
            this.completedCount++;
          }
        })
        .catch(() => {
          // Individual render errors are isolated so one failing page never halts the queue
        })
        .finally(() => {
          if (this.active.get(next.key) === next) {
            this.active.delete(next.key);
          }
          this.pump();
        });
    }
  }
}
