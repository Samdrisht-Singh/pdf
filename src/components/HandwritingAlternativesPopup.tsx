import React, {useMemo} from 'react';
import {createPortal} from 'react-dom';
import {AlertTriangle, Eye, EyeOff, RotateCcw, Sparkles, X} from 'lucide-react';
import type {
  HandwritingRecognitionResult,
  HandwritingWordResult,
} from '../types/document';

export interface HandwritingAlternativesPopupProps {
  result: HandwritingRecognitionResult;
  anchorRect: {left: number; top: number};
  originalInkVisible: boolean;
  onReplaceWord: (wordId: string, nextText: string) => void;
  onApplyAllText: (nextText: string) => void;
  onToggleOriginalInk: () => void;
  onUndoConversion?: () => void;
  onClose: () => void;
}

export const HandwritingAlternativesPopup: React.FC<
  HandwritingAlternativesPopupProps
> = ({
  result,
  anchorRect,
  originalInkVisible,
  onReplaceWord,
  onApplyAllText,
  onToggleOriginalInk,
  onUndoConversion,
  onClose,
}) => {
  const safePos = useMemo(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const width = Math.min(340, vw - 24);
    const left = Math.max(12, Math.min(vw - width - 12, anchorRect.left));
    const top = Math.max(12, Math.min(vh - 280, anchorRect.top));
    return {left, top, width};
  }, [anchorRect]);

  const lowConfCount = result.words.filter((w) => w.lowConfidence).length;

  const content = (
    <div
      data-handwriting-alternatives="true"
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: safePos.left,
        top: safePos.top,
        width: safePos.width,
        zIndex: 9998,
      }}
      className="rounded-xl bg-white dark:bg-[#161E2E] border border-[#DCE1EA] dark:border-[#2A364B] shadow-xl p-3 text-[#141B29] dark:text-slate-100 select-none"
      role="dialog"
      aria-label="Handwriting alternatives"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ECEFF4] dark:border-[#243044]">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
          <span className="text-[12px] font-semibold truncate">
            Ink to text · {Math.round(result.overallConfidence * 100)}%
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] font-mono text-[#5A6578] dark:text-slate-400">
            {result.latencyMs}ms
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
            aria-label="Close alternatives"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Engine badge */}
      <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-[#5A6578] dark:text-slate-400">
        <span className="truncate" title={result.engineNote}>
          {result.engineLabel} ({result.languageUsed})
        </span>
        {lowConfCount > 0 && (
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium shrink-0">
            <AlertTriangle className="w-3 h-3" />
            {lowConfCount} uncertain
          </span>
        )}
      </div>

      {/* Word chips with low-confidence marking and clickable alternatives */}
      <div className="mt-2.5 space-y-2 max-h-44 overflow-y-auto pr-0.5">
        {result.words.length === 0 ? (
          <div className="text-[11.5px] text-[#5A6578] dark:text-slate-400 py-2">
            No individual word boundaries detected. Full text:{' '}
            <span className="font-medium text-[#141B29] dark:text-slate-100">
              {result.text || '(empty)'}
            </span>
          </div>
        ) : (
          result.words.map((word: HandwritingWordResult) => (
            <div
              key={word.id}
              className={`rounded-lg border px-2 py-1.5 ${
                word.lowConfidence
                  ? 'border-amber-400/70 bg-amber-50/70 dark:bg-amber-950/25'
                  : 'border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#101826]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[12px] font-semibold ${
                    word.lowConfidence
                      ? 'underline decoration-wavy decoration-amber-500'
                      : ''
                  }`}
                >
                  {word.text}
                </span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    word.lowConfidence
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-[#5A6578] dark:text-slate-400'
                  }`}
                >
                  {Math.round(word.confidence * 100)}%
                </span>
              </div>

              {word.alternatives.length > 1 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {word.alternatives.map((alt) => (
                    <button
                      key={alt.text}
                      type="button"
                      onClick={() => onReplaceWord(word.id, alt.text)}
                      className={`px-1.5 py-0.5 rounded text-[11px] border cursor-pointer transition-colors ${
                        alt.text === word.text
                          ? 'bg-[#D93025] text-white border-[#D93025]'
                          : 'bg-white dark:bg-[#1B2538] border-[#DCE1EA] dark:border-[#334155] hover:border-[#D93025]'
                      }`}
                    >
                      {alt.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Footer actions: toggle original ink, undo conversion, apply */}
      <div className="mt-2.5 pt-2 border-t border-[#ECEFF4] dark:border-[#243044] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleOriginalInk}
            className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#D93025] cursor-pointer whitespace-nowrap"
            title="Show or hide original ink strokes (ink is never deleted)"
          >
            {originalInkVisible ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
            <span>{originalInkVisible ? 'Ink shown' : 'Ink hidden'}</span>
          </button>
          {onUndoConversion && (
            <button
              type="button"
              onClick={onUndoConversion}
              className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#D93025] cursor-pointer whitespace-nowrap"
              title="Undo conversion and restore original ink"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => onApplyAllText(result.text)}
          className="h-7 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
        >
          Done
        </button>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
