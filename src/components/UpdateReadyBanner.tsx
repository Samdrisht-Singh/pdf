import {Loader2, RefreshCw, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

interface UpdateReadyBannerProps {
  visible: boolean;
  /** True when everything is saved (not saving / no pending error) */
  allSaved: boolean;
  /** True while user is actively drawing ink or editing */
  isBusyWritingOrInking?: boolean;
  /** Flushes autosave and records a Safety Vault checkpoint, then reloads */
  onReloadWithSafety: () => Promise<void>;
  /** Dismiss banner for this session (update still applies on next idle/open) */
  onDismiss: () => void;
}

const IDLE_AUTO_RELOAD_MS = 30_000;

/**
 * Small, unobtrusive banner shown when a new app version has downloaded.
 * Never interrupts active typing, writing, or stylus ink.
 * Automatically flushes autosave, saves a Safety Vault checkpoint, and reloads
 * ONLY when the app is idle for >= 30s and everything is saved.
 */
export const UpdateReadyBanner: React.FC<UpdateReadyBannerProps> = ({
  visible,
  allSaved,
  isBusyWritingOrInking = false,
  onReloadWithSafety,
  onDismiss,
}) => {
  const [reloading, setReloading] = useState(false);
  const {isMounted, isExiting} = useAnimatedPresence(visible, {
    exitDurationMs: 145,
    enterDurationMs: 190,
  });
  const lastActivityRef = useRef<number>(Date.now());
  const autoTriggeredRef = useRef(false);

  // Track user interaction so we never interrupt active writing, typing, or ink
  useEffect(() => {
    if (!visible) {
      autoTriggeredRef.current = false;
      return;
    }
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActive, {passive: true});
    window.addEventListener('pointermove', markActive, {passive: true});
    window.addEventListener('keydown', markActive, {passive: true});
    window.addEventListener('input', markActive, {passive: true});

    const interval = window.setInterval(() => {
      if (autoTriggeredRef.current || reloading) return;
      if (!allSaved || isBusyWritingOrInking) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditingText =
        Boolean(activeEl) &&
        (activeEl!.tagName === 'INPUT' ||
          activeEl!.tagName === 'TEXTAREA' ||
          activeEl!.isContentEditable);
      if (isEditingText) {
        lastActivityRef.current = Date.now();
        return;
      }
      if (Date.now() - lastActivityRef.current >= IDLE_AUTO_RELOAD_MS) {
        autoTriggeredRef.current = true;
        setReloading(true);
        void onReloadWithSafety();
      }
    }, 5000);

    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('pointermove', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('input', markActive);
      window.clearInterval(interval);
    };
  }, [visible, allSaved, isBusyWritingOrInking, onReloadWithSafety, reloading]);

  if (!isMounted) return null;

  const handleClickReload = async () => {
    if (reloading) return;
    setReloading(true);
    autoTriggeredRef.current = true;
    await onReloadWithSafety();
  };

  return (
    <div
      data-testid="update-ready-banner"
      role="status"
      aria-live="polite"
      className={`fixed bottom-16 right-4 z-[98] max-w-[calc(100vw-2rem)] flex items-center gap-2 rounded-full bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] border border-white/15 dark:border-black/15 px-3.5 py-2 shadow-xl text-xs font-medium ${
        isExiting ? 'ff-toast-exit pointer-events-none' : 'ff-toast-enter'
      }`}
    >
      <span className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
      <span className="whitespace-nowrap">
        {reloading ? 'Saving & updating…' : 'Update ready:'}
      </span>
      <button
        type="button"
        disabled={reloading}
        onClick={() => void handleClickReload()}
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-60 text-white font-semibold cursor-pointer whitespace-nowrap"
      >
        {reloading ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <RefreshCw className="w-3 h-3" />
        )}
        <span>Reload</span>
      </button>
      {!reloading && (
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
          title="Dismiss for now (will update when idle)"
          aria-label="Dismiss update banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
