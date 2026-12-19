/**
 * Tablet / Installed-PWA viewport & gesture guard.
 *
 * Android Chrome ignores `user-scalable=no` and `maximum-scale=1` in <meta name="viewport">.
 * This module prevents native visual-viewport pinch-zoom and double-tap zoom across the
 * entire app shell so toolbars and headers stay permanently fixed and visible, while
 * Pointer Events inside page canvases (`PdfReader`, `usePinchOnlyZoom`) still smoothly
 * zoom ONLY the document page.
 */
let installed = false;

export function installTabletViewportLock(): void {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  installed = true;

  const isInteractiveTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'button, a, input, select, textarea, label, [role="button"], [role="slider"], [contenteditable="true"]'
      )
    );
  };

  // Block native two-finger browser visual-viewport pinch-zoom everywhere.
  // Pointer Events (pointerdown/pointermove) still fire independently so page-only
  // pinch-zoom inside PdfReader / OCR / Scan / Images continues to work smoothly.
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length >= 2) {
      e.preventDefault();
    }
  };

  // Block Safari / iPadOS gesture pinch on the outer app chrome
  const onGestureStart = (e: Event) => {
    e.preventDefault();
  };
  const onGestureChange = (e: Event) => {
    e.preventDefault();
  };

  // Suppress rapid double-tap zoom on non-interactive surfaces (never blocks fast button taps)
  let lastTapMs = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  const onTouchEnd = (e: TouchEvent) => {
    if (e.touches.length > 0 || e.changedTouches.length !== 1) return;
    if (isInteractiveTarget(e.target)) return;
    const t = e.changedTouches[0];
    const now = Date.now();
    const dt = now - lastTapMs;
    const dist = Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY);
    if (dt > 0 && dt < 290 && dist < 30) {
      e.preventDefault();
    }
    lastTapMs = now;
    lastTapX = t.clientX;
    lastTapY = t.clientY;
  };

  // Snap outer document scroll back to (0, 0) if the OS nudges visualViewport (e.g. keyboard close)
  const snapShellToOrigin = () => {
    if (window.scrollX !== 0 || window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }
  };

  document.addEventListener('touchmove', onTouchMove, {passive: false});
  document.addEventListener('touchend', onTouchEnd, {passive: false});
  document.addEventListener('gesturestart', onGestureStart, {passive: false});
  document.addEventListener('gesturechange', onGestureChange, {passive: false});
  window.addEventListener('scroll', snapShellToOrigin, {passive: true});
  window.visualViewport?.addEventListener('resize', snapShellToOrigin, {passive: true});
  window.visualViewport?.addEventListener('scroll', snapShellToOrigin, {passive: true});
}
