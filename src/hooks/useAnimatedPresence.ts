import {useCallback, useEffect, useRef, useState} from 'react';

export type PresenceState = 'unmounted' | 'entering' | 'entered' | 'exiting';

export interface UseAnimatedPresenceOptions {
  /** Time (ms) to keep the element mounted while its exit animation plays. Defaults to 160ms. */
  exitDurationMs?: number;
  /** Time (ms) before 'entering' settles to 'entered'. Defaults to 200ms. */
  enterDurationMs?: number;
  /** Explicitly disable enter/exit delays regardless of global settings. */
  disableMotion?: boolean;
  /** Called exactly once when an exit finishes and the element unmounts. */
  onExited?: () => void;
}

export interface UseAnimatedPresenceResult {
  /** True while the element should remain in the DOM (open or actively exiting). */
  isMounted: boolean;
  /** Current lifecycle phase for pairing with enter/exit animation classes. */
  state: PresenceState;
  /** True strictly while the element is in its closing animation phase. */
  isExiting: boolean;
  /** True while opening or fully open ('entering' | 'entered'). */
  isOpen: boolean;
  /**
   * Optional handler to attach to the animated root element's `onAnimationEnd`.
   * Ignores bubbled events from descendants so child animations never trigger early unmount.
   */
  handleAnimationEnd: (event?: {
    target: EventTarget | null;
    currentTarget: EventTarget | null;
  }) => void;
  /** True when OS prefers-reduced-motion, .ff-reduced-motion, .ff-perf-mode, or disableMotion is active. */
  motionReduced: boolean;
}

const EXIT_SAFETY_BUFFER_MS = 32;

/** Checks whether motion is currently suppressed by option, app preference, or OS setting. */
export function isMotionReduced(disableMotion = false): boolean {
  if (disableMotion) return true;
  if (typeof document !== 'undefined') {
    const {classList} = document.documentElement;
    if (
      classList.contains('ff-reduced-motion') ||
      classList.contains('ff-perf-mode')
    ) {
      return true;
    }
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Pure, dependency-free presence hook that keeps a modal, drawer, popover, or
 * toast mounted until its CSS exit animation finishes. Handles rapid toggles,
 * interrupted animations, dynamic reduced-motion / perf-mode changes, and
 * strict timer/listener cleanup.
 */
export function useAnimatedPresence(
  open: boolean,
  options: UseAnimatedPresenceOptions = {}
): UseAnimatedPresenceResult {
  const {
    exitDurationMs = 160,
    enterDurationMs = 200,
    disableMotion = false,
    onExited,
  } = options;

  const [motionReduced, setMotionReduced] = useState<boolean>(() =>
    isMotionReduced(disableMotion)
  );
  const [state, setState] = useState<PresenceState>(() => {
    if (!open) return 'unmounted';
    return isMotionReduced(disableMotion) ? 'entered' : 'entering';
  });

  const stateRef = useRef<PresenceState>(state);
  stateRef.current = state;

  const runIdRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;

  const clearPendingTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const commitExit = useCallback(
    (expectedRunId: number) => {
      if (runIdRef.current !== expectedRunId) return;
      if (stateRef.current !== 'exiting') return;
      clearPendingTimer();
      runIdRef.current += 1;
      stateRef.current = 'unmounted';
      setState('unmounted');
      onExitedRef.current?.();
    },
    [clearPendingTimer]
  );

  // Track dynamic changes to OS prefers-reduced-motion and <html> preference classes.
  useEffect(() => {
    const sync = () => {
      const reduced = isMotionReduced(disableMotion);
      setMotionReduced((prev) => (prev === reduced ? prev : reduced));
    };
    sync();

    let media: MediaQueryList | null = null;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        media = window.matchMedia('(prefers-reduced-motion: reduce)');
        media.addEventListener?.('change', sync);
      } catch {
        media = null;
      }
    }

    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
      observer = new MutationObserver(sync);
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });
    }

    return () => {
      media?.removeEventListener?.('change', sync);
      observer?.disconnect();
    };
  }, [disableMotion]);

  // Drive open/close state transitions safely across rapid toggles & interruptions.
  useEffect(() => {
    clearPendingTimer();
    const runId = ++runIdRef.current;
    const reduced = motionReduced || isMotionReduced(disableMotion);

    if (open) {
      if (reduced || enterDurationMs <= 0) {
        stateRef.current = 'entered';
        setState('entered');
        return;
      }
      if (stateRef.current !== 'entered') {
        stateRef.current = 'entering';
        setState('entering');
        timerRef.current = window.setTimeout(() => {
          if (runIdRef.current !== runId) return;
          timerRef.current = null;
          stateRef.current = 'entered';
          setState('entered');
        }, enterDurationMs);
      }
      return;
    }

    // Closing path
    if (stateRef.current === 'unmounted') {
      return;
    }

    if (reduced || exitDurationMs <= 0) {
      runIdRef.current += 1;
      stateRef.current = 'unmounted';
      setState('unmounted');
      onExitedRef.current?.();
      return;
    }

    stateRef.current = 'exiting';
    setState('exiting');
    timerRef.current = window.setTimeout(() => {
      commitExit(runId);
    }, exitDurationMs + EXIT_SAFETY_BUFFER_MS);
  }, [
    open,
    motionReduced,
    disableMotion,
    enterDurationMs,
    exitDurationMs,
    clearPendingTimer,
    commitExit,
  ]);

  // Invalidate any pending timers/callbacks on unmount.
  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearPendingTimer();
    };
  }, [clearPendingTimer]);

  const handleAnimationEnd = useCallback(
    (event?: {target: EventTarget | null; currentTarget: EventTarget | null}) => {
      if (event && event.target !== event.currentTarget) return;
      if (stateRef.current === 'exiting') {
        commitExit(runIdRef.current);
      } else if (stateRef.current === 'entering') {
        clearPendingTimer();
        stateRef.current = 'entered';
        setState('entered');
      }
    },
    [clearPendingTimer, commitExit]
  );

  return {
    isMounted: state !== 'unmounted',
    state,
    isExiting: state === 'exiting',
    isOpen: state === 'entering' || state === 'entered',
    handleAnimationEnd,
    motionReduced,
  };
}
