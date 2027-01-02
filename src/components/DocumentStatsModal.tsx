import {BarChart2, FileText, X} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  computeDocumentStats,
  type DocumentStatistics,
} from '../engines/insertExtrasEngine';
import type {
  NotebookDocState,
  PdfAnnotation,
  StylusStroke,
} from '../types/document';

interface DocumentStatsModalProps {
  open: boolean;
  docName: string;
  stats?: DocumentStatistics | null;
  loading?: boolean;
  numPages?: number;
  annotations?: PdfAnnotation[];
  stylusStrokes?: StylusStroke[];
  notebookDocState?: NotebookDocState;
  getPagePlainText?: (pageNumber: number) => Promise<string>;
  onClose: () => void;
}

export const DocumentStatsModal: React.FC<DocumentStatsModalProps> = ({
  open,
  docName,
  stats: externalStats,
  loading: externalLoading = false,
  numPages = 1,
  annotations = [],
  stylusStrokes = [],
  notebookDocState,
  getPagePlainText,
  onClose,
}) => {
  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 145,
    enterDurationMs: 190,
  });
  const [computedStats, setComputedStats] = useState<DocumentStatistics | null>(null);
  const [computing, setComputing] = useState(false);

  useEffect(() => {
    if (!open || externalStats) return;
    let cancelled = false;
    setComputing(true);
    (async () => {
      const pageTexts: string[] = [];
      const limit = Math.min(Math.max(1, numPages), 300);
      if (getPagePlainText) {
        for (let p = 1; p <= limit; p++) {
          if (cancelled) return;
          try {
            pageTexts.push(await getPagePlainText(p));
          } catch {
            pageTexts.push('');
          }
        }
      }
      if (cancelled) return;
      setComputedStats(
        computeDocumentStats({
          pageTexts,
          numPages,
          annotations,
          stylusStrokes,
          notebookDocState,
        })
      );
      setComputing(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, externalStats, numPages, annotations, stylusStrokes, notebookDocState, getPagePlainText]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const stats = externalStats ?? computedStats;
  const loading = externalLoading || computing;

  if (!modalPresence.isMounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Word Count and Document Statistics"
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden text-xs text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <BarChart2 className="w-4 h-4 text-[#D93025]" />
            <span>Word Count &amp; Statistics</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Word Count & Statistics"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-[#5A6578] dark:text-slate-400">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-medium text-[#141B29] dark:text-slate-200">
              {docName}
            </span>
          </div>

          {loading || !stats ? (
            <div className="py-8 text-center text-[#5A6578] dark:text-slate-400">
              Counting words locally…
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {[
                  {label: 'Pages', val: stats.pages.toLocaleString()},
                  {label: 'Words', val: stats.words.toLocaleString()},
                  {
                    label: 'Characters (with spaces)',
                    val: stats.charactersWithSpaces.toLocaleString(),
                  },
                  {
                    label: 'Characters (no spaces)',
                    val: stats.charactersNoSpaces.toLocaleString(),
                  },
                  {label: 'Sentences', val: stats.sentences.toLocaleString()},
                  {label: 'Paragraphs', val: stats.paragraphs.toLocaleString()},
                ].map((item) => (
                  <div
                    key={item.label}
                    className="p-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E]"
                  >
                    <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                      {item.label}
                    </div>
                    <div className="text-base font-semibold font-mono tabular-nums mt-0.5">
                      {item.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#5A6578] dark:text-slate-400">
                    Estimated reading time (~220 wpm)
                  </span>
                  <span className="font-semibold font-mono">
                    {stats.estimatedReadingMinutes} min
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A6578] dark:text-slate-400">
                    Highlights / Notes &amp; Comments
                  </span>
                  <span className="font-mono">
                    {stats.highlights} / {stats.notesAndComments}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A6578] dark:text-slate-400">
                    Tables / Charts / Images / Ink
                  </span>
                  <span className="font-mono">
                    {stats.tables} / {stats.charts} / {stats.images} / {stats.inkStrokes}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-[#243044] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-semibold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
