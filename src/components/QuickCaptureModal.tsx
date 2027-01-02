import {BookPlus, CornerDownLeft, Sparkles, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import type {CalloutKind} from '../types/document';

export type QuickCaptureKind =
  | 'paragraph'
  | 'definition'
  | 'formula'
  | 'exam'
  | 'mistake'
  | 'doubt';

interface QuickCaptureModalProps {
  open: boolean;
  docName: string;
  currentPage: number;
  activeNoteTitle: string;
  initialText?: string;
  onCapture: (payload: {
    text: string;
    kind: QuickCaptureKind;
    includePageCitation: boolean;
    openSplitNotes: boolean;
  }) => void;
  onClose: () => void;
}

const CAPTURE_KINDS: Array<{
  id: QuickCaptureKind;
  label: string;
  callout?: CalloutKind;
}> = [
  {id: 'paragraph', label: 'Note'},
  {id: 'definition', label: 'Definition', callout: 'definition'},
  {id: 'formula', label: 'Formula', callout: 'formula'},
  {id: 'exam', label: 'Exam Imp', callout: 'exam'},
  {id: 'mistake', label: 'Trap / Mistake', callout: 'mistake'},
  {id: 'doubt', label: 'Park Doubt'},
];

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  open,
  docName,
  currentPage,
  activeNoteTitle,
  initialText = '',
  onCapture,
  onClose,
}) => {
  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 140,
    enterDurationMs: 190,
  });
  const [text, setText] = useState(initialText);
  const [kind, setKind] = useState<QuickCaptureKind>('paragraph');
  const [includePageCitation, setIncludePageCitation] = useState(true);
  const [openSplitNotes, setOpenSplitNotes] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setText(initialText);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }, [open, initialText]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!modalPresence.isMounted) return null;

  const submit = () => {
    const clean = text.trim();
    if (!clean) return;
    onCapture({
      text: clean,
      kind,
      includePageCitation,
      openSplitNotes,
    });
    setText('');
    onClose();
  };

  return (
    <div
      data-quick-capture-modal="true"
      className={`fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-slate-950/35 backdrop-blur-[2px] ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick capture to study note"
    >
      <div
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-lg rounded-2xl border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 shadow-2xl overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookPlus className="w-4 h-4 text-[#D93025] shrink-0" />
            <h2
              className="text-sm font-bold tracking-tight truncate"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Quick Capture
            </h2>
            <span className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
              · {activeNoteTitle || 'Study Notes'} · p.{currentPage}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[10.5px] font-mono text-[#64748B] dark:text-slate-400">
              Alt+N
            </span>
            <button
              type="button"
              onClick={onClose}
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#64748B] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close quick capture"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {/* Capture Type Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CAPTURE_KINDS.map((opt) => {
              const active = kind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKind(opt.id)}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                      : 'border-[#E2E8F0] dark:border-[#283347] text-[#475569] dark:text-slate-300 hover:border-[#94A3B8]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={
              kind === 'doubt'
                ? `Write your doubt from page ${currentPage}…`
                : `Capture a takeaway, {{recall answer}}, [[Note Title]], or [[p.${currentPage}]]…`
            }
            className="w-full rounded-xl border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] px-3 py-2.5 text-sm leading-relaxed text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#D93025] resize-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569] dark:text-slate-300">
              {kind !== 'doubt' && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includePageCitation}
                    onChange={(e) => setIncludePageCitation(e.target.checked)}
                    className="accent-[#D93025] cursor-pointer"
                  />
                  <span>
                    Cite <code className="font-mono text-[#1D4ED8] dark:text-[#93C5FD]">{`[[p.${currentPage}]]`}</code>
                  </span>
                </label>
              )}
              {kind !== 'doubt' && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={openSplitNotes}
                    onChange={(e) => setOpenSplitNotes(e.target.checked)}
                    className="accent-[#D93025] cursor-pointer"
                  />
                  <span>Open split notes</span>
                </label>
              )}
              {kind === 'doubt' && (
                <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-slate-400">
                  <Sparkles className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Adds to Doubt Parking &amp; Due Today ({docName})</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!text.trim()}
                onClick={submit}
                className="h-8 px-3.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{kind === 'doubt' ? 'Park Doubt' : 'Save to Note'}</span>
                <CornerDownLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
