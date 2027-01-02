import {Download, X} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showIOSGuide]);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-white bg-[#D93025] hover:bg-[#B9261C] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium text-white bg-[#D93025] hover:bg-[#B9261C] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
        title="Install FolioForge for offline desktop or Android home screen use"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-slate-200 border border-slate-600 hover:bg-slate-700/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
              : 'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-medium text-[#141B29] dark:text-slate-100 border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install FolioForge on iOS"
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
          >
            <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] p-5 shadow-xl text-[#141B29] dark:text-slate-100 ff-modal-enter">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-base" style={{fontFamily: 'var(--font-display)'}}>
                  Install FolioForge on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#5A6578] dark:text-slate-300 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> icon in Safari.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch FolioForge offline.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-md bg-[#162032] dark:bg-slate-700 py-2 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
