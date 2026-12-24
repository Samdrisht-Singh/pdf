import {useEffect, useRef, useState} from 'react';

const GUARD_STATE_KEY = '__ffBackGuard';

interface UseDoubleBackExitOptions {
  /** Window in ms during which a second Back press exits the app (default: 2500ms) */
  windowMs?: number;
  /** Optional handler to close an open drawer/modal first. Return true if handled. */
  onInterceptBack?: () => boolean;
  /** Called right before allowing exit on the second Back press (e.g. flush autosave). */
  onBeforeExit?: () => void;
}

function hasGuardState(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as Record<string, unknown>)[GUARD_STATE_KEY] === true
  );
}

function pushGuardEntry(): void {
  try {
    const base =
      typeof window.history.state === 'object' && window.history.state !== null
        ? (window.history.state as Record<string, unknown>)
        : {};
    window.history.pushState(
      {...base, [GUARD_STATE_KEY]: true},
      '',
      window.location.href
    );
  } catch {
    // ignore history API restrictions
  }
}

/**
 * Protects against accidental single-tap Back exits on tablets, phones, and browsers.
 * First Back press shows a confirmation toast and keeps the app open; a second Back
 * press within `windowMs` flushes autosave and exits.
 */
export function useDoubleBackExit(
  options: UseDoubleBackExitOptions = {}
): {showExitPrompt: boolean; dismissExitPrompt: () => void} {
  const {windowMs = 2500, onInterceptBack, onBeforeExit} = options;
  const [showExitPrompt, setShowExitPrompt] = useState(false);

  const armedRef = useRef(false);
  const exitingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const interceptRef = useRef(onInterceptBack);
  const beforeExitRef = useRef(onBeforeExit);

  interceptRef.current = onInterceptBack;
  beforeExitRef.current = onBeforeExit;

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const dismissExitPrompt = () => {
    clearTimer();
    armedRef.current = false;
    setShowExitPrompt(false);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;

    // Ensure a guard entry sits above the initial page entry (idempotent for StrictMode)
    if (!hasGuardState(window.history.state)) {
      pushGuardEntry();
    }

    const onPopState = (event: PopStateEvent) => {
      if (exitingRef.current) return;
      // Ignore forward/internal moves that land on our guard entry
      if (hasGuardState(event.state)) return;

      // Close open overlays/drawers first before prompting to exit
      if (interceptRef.current?.()) {
        dismissExitPrompt();
        pushGuardEntry();
        return;
      }

      if (!armedRef.current) {
        armedRef.current = true;
        setShowExitPrompt(true);
        pushGuardEntry();
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          armedRef.current = false;
          setShowExitPrompt(false);
          timerRef.current = null;
        }, windowMs);
      } else {
        dismissExitPrompt();
        exitingRef.current = true;
        try {
          beforeExitRef.current?.();
        } catch {
          // never block exit on flush error
        }
        window.history.back();
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      clearTimer();
    };
  }, [windowMs]);

  return {showExitPrompt, dismissExitPrompt};
}
