import {useEffect} from 'react';

export interface VisibleViewportRect {
  width: number;
  height: number;
  offsetLeft: number;
  offsetTop: number;
  right: number;
  bottom: number;
}

export interface PopoverAnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ClampedPopoverPosition {
  top: number;
  left: number;
  right: number;
  maxHeight: number;
  maxWidth: number;
}

/**
 * Returns the currently visible viewport rectangle, honoring window.visualViewport
 * when available so popovers never slip off-screen or hide behind a tablet/phone
 * soft keyboard or browser chrome.
 */
export function getVisibleViewport(): VisibleViewportRect {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 800,
      offsetLeft: 0,
      offsetTop: 0,
      right: 1280,
      bottom: 800,
    };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv ? Math.min(vv.width, window.innerWidth) : window.innerWidth);
  const height = Math.round(vv ? Math.min(vv.height, window.innerHeight) : window.innerHeight);
  const offsetLeft = Math.round(vv ? Math.max(0, vv.offsetLeft) : 0);
  const offsetTop = Math.round(vv ? Math.max(0, vv.offsetTop) : 0);
  return {
    width: Math.max(240, width),
    height: Math.max(200, height),
    offsetLeft,
    offsetTop,
    right: offsetLeft + Math.max(240, width),
    bottom: offsetTop + Math.max(200, height),
  };
}

export interface ClampPopoverOptions {
  /** Optional trigger element rect. When omitted, the popover is centered horizontally. */
  anchorRect?: PopoverAnchorRect | null;
  /** Natural rendered width of the popover in px. */
  popoverWidth: number;
  /** Estimated natural height of the popover in px (used for vertical placement). */
  estimatedHeight: number;
  /** Preferred minimum margin from every edge of the visible viewport (default 8px). */
  margin?: number;
  /** Gap between anchor button and popover (default 6px). */
  gap?: number;
  /** Minimum reserve at bottom (e.g. for status/bottom bar). Default 8px. */
  bottomReserve?: number;
  /**
   * Align horizontal edge with anchor: 'start' (left edges), 'end' (right edges),
   * or 'center' (centered on anchor). Default 'start'.
   */
  align?: 'start' | 'end' | 'center';
  /**
   * If visible viewport width is <= this value, center the popover horizontally
   * instead of anchoring to a corner button (great for wide dialogs on portrait tablets).
   */
  centerBelowWidth?: number;
  /** Preferred fallback top offset when no anchorRect is supplied. */
  fallbackTop?: number;
  /** Cap maximum height if desired (default 680px). */
  maxHeightCap?: number;
}

/**
 * Computes a viewport-safe fixed position (`top`, `left`, `right`, `maxHeight`, `maxWidth`)
 * guaranteed to keep the popover completely inside the currently visible viewport
 * across desktop, tablet portrait, tablet landscape, phone, and soft-keyboard states.
 */
export function clampPopoverPosition({
  anchorRect,
  popoverWidth,
  estimatedHeight,
  margin = 8,
  gap = 6,
  bottomReserve = 8,
  align = 'start',
  centerBelowWidth,
  fallbackTop = 72,
  maxHeightCap = 680,
}: ClampPopoverOptions): ClampedPopoverPosition {
  const vv = getVisibleViewport();
  const maxWidth = Math.max(160, vv.width - margin * 2);
  const actualW = Math.min(popoverWidth, maxWidth);

  const minLeft = vv.offsetLeft + margin;
  const maxLeft = Math.max(minLeft, vv.right - actualW - margin);

  let rawLeft: number;
  const shouldCenter =
    !anchorRect || (centerBelowWidth !== undefined && vv.width <= centerBelowWidth);

  if (shouldCenter) {
    rawLeft = vv.offsetLeft + Math.round((vv.width - actualW) / 2);
  } else if (align === 'end') {
    rawLeft = Math.round(anchorRect.right - actualW);
  } else if (align === 'center') {
    rawLeft = Math.round((anchorRect.left + anchorRect.right - actualW) / 2);
  } else {
    rawLeft = Math.round(anchorRect.left);
  }

  const left = Math.max(minLeft, Math.min(rawLeft, maxLeft));
  const right = Math.max(margin, Math.round(window.innerWidth - (left + actualW)));

  const minTop = vv.offsetTop + margin;
  const availableBottom = vv.bottom - bottomReserve;
  const usableHeight = Math.max(160, availableBottom - minTop);
  const targetH = Math.min(estimatedHeight, usableHeight, maxHeightCap);

  let top: number;
  if (anchorRect) {
    const belowTop = Math.round(anchorRect.bottom + gap);
    const fitsBelow = belowTop + Math.min(targetH, estimatedHeight) <= availableBottom;
    if (fitsBelow) {
      top = Math.max(minTop, belowTop);
    } else {
      // Try positioning above the anchor if there is noticeably more room above
      const spaceBelow = availableBottom - belowTop;
      const spaceAbove = Math.round(anchorRect.top - gap) - minTop;
      if (spaceAbove > spaceBelow && spaceAbove >= 180) {
        top = Math.max(minTop, Math.round(anchorRect.top - gap - Math.min(targetH, spaceAbove)));
      } else {
        // Clamp vertically inside visible viewport so header & footer stay reachable
        top = Math.max(minTop, Math.min(belowTop, availableBottom - targetH));
      }
    }
  } else {
    const desiredTop = Math.max(minTop, vv.offsetTop + fallbackTop);
    top = Math.max(minTop, Math.min(desiredTop, availableBottom - targetH));
  }

  const maxHeight = Math.max(160, Math.min(maxHeightCap, Math.floor(availableBottom - top)));

  return {
    top: Math.round(top),
    left: Math.round(left),
    right,
    maxHeight,
    maxWidth,
  };
}

/**
 * Invokes `onChange` whenever the window resizes, rotates, or its visualViewport
 * changes (e.g. tablet soft keyboard opens or closes) while `active` is true.
 */
export function useViewportChange(active: boolean, onChange: () => void): void {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    let raf = 0;
    const schedule = () => {
      if (raf) window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        onChange();
      });
    };
    window.addEventListener('resize', schedule, {passive: true});
    window.addEventListener('orientationchange', schedule, {passive: true});
    const vv = window.visualViewport;
    vv?.addEventListener('resize', schedule, {passive: true});
    vv?.addEventListener('scroll', schedule, {passive: true});
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
    };
  }, [active, onChange]);
}
