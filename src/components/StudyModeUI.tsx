import {FloatingPanel} from './FloatingPanel';
import {
  Award,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileEdit,
  HelpCircle,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Square,
  SquareDashedMousePointer,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  buildHighlightBattleDeck,
  computeSprintInkRatio,
  evaluateFillTheCopyRecall,
  formatStudyTimer,
  OCCLUSION_MASK_COLORS,
  type BreakCornellCue,
  type DocumentStudyModeState,
  type GatekeeperPageRule,
} from '../engines/studyModeEngine';
import type {PdfAnnotation} from '../types/document';
import type {OcclusionLayerMode} from './ImageOcclusionLayer';

export interface SprintSessionState {
  active: boolean;
  phase: 'focus' | 'break';
  paused: boolean;
  totalSeconds: number;
  remainingSeconds: number;
  sessionCardsReviewed: number;
  sessionCardsKnew: number;
  sessionDoubtsCaptured: number;
}

export type StudyPanelTab = 'sprint' | 'battle' | 'gates' | 'fill' | 'past';

/* -------------------------------------------------------------------------- */
/* 1. Sprint Ink Bar & Calm Break Card                                         */
/* -------------------------------------------------------------------------- */

interface SprintInkBarProps {
  sprint: SprintSessionState;
  breakCue: BreakCornellCue | null;
  totalCues: number;
  doubts: DocumentStudyModeState['doubts'];
  onTogglePause: () => void;
  onStopSprint: () => void;
  onSkipToBreak: () => void;
  onStartNextSprint: () => void;
  onNextCue: () => void;
  onOpenDoubtPopover: () => void;
  onJumpToPage: (pageNumber: number) => void;
  onToggleResolveDoubt: (id: string) => void;
  onDeleteDoubt: (id: string) => void;
}

export const SprintInkBar: React.FC<SprintInkBarProps> = ({
  sprint,
  breakCue,
  totalCues,
  doubts,
  onTogglePause,
  onStopSprint,
  onSkipToBreak,
  onStartNextSprint,
  onNextCue,
  onOpenDoubtPopover,
  onJumpToPage,
  onToggleResolveDoubt,
  onDeleteDoubt,
}) => {
  const [cueAnswerOpen, setCueAnswerOpen] = useState(false);

  useEffect(() => {
    setCueAnswerOpen(false);
  }, [breakCue?.id, sprint.phase]);

  if (!sprint.active) return null;

  const inkRatio = computeSprintInkRatio(
    sprint.remainingSeconds,
    sprint.totalSeconds
  );
  const openDoubts = doubts.filter((d) => !d.resolved);

  return (
    <>
      {/* Movable sprint focus timer */}
      <FloatingPanel
        panelId="sprint-timer"
        title={sprint.phase === 'focus' ? 'Focus Sprint' : 'Calm Break'}
        defaultWidth={480}
        defaultHeight={98}
        defaultPosition={{x: 320, y: 96}}
      >
      <div
        className="overflow-hidden"
        role="status"
        aria-live="off"
      >
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                sprint.phase === 'focus'
                  ? sprint.paused
                    ? 'bg-amber-500'
                    : 'bg-[#141B29] dark:bg-slate-200'
                  : 'bg-emerald-600'
              }`}
            />
            <span className="font-semibold text-[#141B29] dark:text-slate-100 whitespace-nowrap">
              {sprint.phase === 'focus' ? 'Focus Sprint' : 'Calm Break'}
            </span>
            <span className="font-mono tabular-nums text-sm font-bold text-[#141B29] dark:text-white">
              {formatStudyTimer(sprint.remainingSeconds)}
            </span>
            {sprint.paused && (
              <span className="text-[10.5px] text-amber-700 dark:text-amber-300 font-medium">
                Paused
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {sprint.phase === 'focus' && (
              <button
                type="button"
                onClick={onOpenDoubtPopover}
                className="h-7 px-2 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#D93025] text-[11px] font-medium text-[#141B29] dark:text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                title="Park a doubt without leaving this page (Press D)"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#D93025]" />
                <span className="hidden sm:inline">Doubt</span>
                <kbd className="text-[9.5px] font-mono opacity-60">D</kbd>
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePause}
              className="h-7 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-200 inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
              title={sprint.paused ? 'Resume timer' : 'Pause timer'}
            >
              {sprint.paused ? (
                <Play className="w-3.5 h-3.5" />
              ) : (
                <Pause className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {sprint.paused ? 'Resume' : 'Pause'}
              </span>
            </button>

            {sprint.phase === 'focus' && (
              <button
                type="button"
                onClick={onSkipToBreak}
                className="h-7 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[#5A6578] dark:text-slate-300 text-[11px] font-medium cursor-pointer"
                title="Move to break review now"
              >
                Break
              </button>
            )}

            <button
              type="button"
              onClick={onStopSprint}
              className="h-7 px-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-[#5A6578] hover:text-[#D93025] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              title="Stop sprint"
            >
              <Square className="w-3 h-3" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          </div>
        </div>

        {/* Thin ink line that drains steadily */}
        <div
          className="h-[3px] w-full bg-slate-200/80 dark:bg-slate-800"
          aria-label="Sprint ink remaining"
        >
          <div
            style={{width: `${(inkRatio * 100).toFixed(2)}%`}}
            className={`h-full transition-[width] duration-700 ease-linear ${
              sprint.phase === 'focus'
                ? 'bg-[#141B29] dark:bg-slate-200'
                : 'bg-emerald-600'
            }`}
          />
        </div>
      </div>
      </FloatingPanel>

      {/* Break Overlay: 1 Cornell Cue + Parked Doubts */}
      {sprint.phase === 'break' && (
        <div className="fixed inset-0 z-40 bg-[#0F141E]/45 backdrop-blur-[2px] flex items-center justify-center p-4 ff-modal-backdrop-enter">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden ff-modal-enter">
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#141B29] dark:text-slate-100">
                  Sprint Break · {formatStudyTimer(sprint.remainingSeconds)}
                </h2>
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                  Rest your eyes, answer one cue, and review any doubts you parked.
                </p>
              </div>
              <button
                type="button"
                onClick={onStopSprint}
                className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="End Sprint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Cornell Cue Question */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#FBF9F4] dark:bg-[#101622] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-[#5A6578] dark:text-slate-400">
                  <span className="font-semibold uppercase tracking-wider">
                    Cornell Cue Recall
                  </span>
                  {breakCue && (
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToPage(breakCue.pageNumber);
                        onStopSprint();
                      }}
                      className="font-mono text-[#D93025] hover:underline cursor-pointer"
                    >
                      Page {breakCue.pageNumber}
                    </button>
                  )}
                </div>

                {breakCue ? (
                  <>
                    <p className="text-sm font-medium text-[#141B29] dark:text-slate-100 leading-relaxed">
                      {breakCue.question}
                    </p>
                    {cueAnswerOpen && (
                      <div className="rounded-lg bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#283347] p-2.5 text-xs text-[#334155] dark:text-slate-200 leading-relaxed">
                        {breakCue.answer ||
                          'No note body recorded for this cue yet.'}
                      </div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setCueAnswerOpen((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-medium cursor-pointer"
                      >
                        {cueAnswerOpen ? 'Hide Answer' : 'Reveal Answer'}
                      </button>
                      {totalCues > 1 && (
                        <button
                          type="button"
                          onClick={onNextCue}
                          className="px-2.5 py-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Another Cue
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[#5A6578] dark:text-slate-400">
                    Add cues in Study Notes or Cornell paper mode and one question
                    will appear here automatically at each break.
                  </p>
                )}
              </div>

              {/* Parked Doubts List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                    Parked Doubts ({openDoubts.length})
                  </span>
                  <button
                    type="button"
                    onClick={onOpenDoubtPopover}
                    className="text-[11px] font-medium text-[#D93025] hover:underline cursor-pointer"
                  >
                    + Add Doubt
                  </button>
                </div>
                {openDoubts.length === 0 ? (
                  <p className="text-xs text-[#5A6578] dark:text-slate-400 py-2">
                    No open doubts parked during this session. Press{' '}
                    <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
                      D
                    </kbd>{' '}
                    anytime while reading to jot one without losing focus.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {openDoubts.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#101622] px-3 py-2 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[#141B29] dark:text-slate-100 break-words">
                            {item.text}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToPage(item.pageNumber);
                              onStopSprint();
                            }}
                            className="mt-1 font-mono text-[10.5px] text-[#D93025] hover:underline cursor-pointer"
                          >
                            Go to Page {item.pageNumber}
                          </button>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleResolveDoubt(item.id)}
                            className="p-1 rounded text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                            title="Mark doubt resolved"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteDoubt(item.id)}
                            className="p-1 rounded text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                            title="Delete doubt"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onStopSprint}
                className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-[#18202F] cursor-pointer"
              >
                End Sprint
              </button>
              <button
                type="button"
                onClick={onStartNextSprint}
                className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold cursor-pointer"
              >
                Start Next Sprint
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Quick Doubt Parking Popover (Shortcut: D)                               */
/* -------------------------------------------------------------------------- */

interface DoubtParkingPopoverProps {
  open: boolean;
  currentPage: number;
  openDoubtCount: number;
  onSaveDoubt: (text: string) => void;
  onClose: () => void;
}

export const DoubtParkingPopover: React.FC<DoubtParkingPopoverProps> = ({
  open,
  currentPage,
  openDoubtCount,
  onSaveDoubt,
  onClose,
}) => {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setText('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSaveDoubt(trimmed);
    setText('');
    onClose();
  };

  return (
    <FloatingPanel
      panelId="doubt-parking"
      title={`Park a Doubt · Page ${currentPage}`}
      open={open}
      onClose={onClose}
      defaultWidth={360}
      defaultHeight={150}
    >
    <div className="p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141B29] dark:text-slate-100">
          <HelpCircle className="w-3.5 h-3.5 text-[#D93025]" />
          <span>Park a Doubt</span>
          <span className="font-mono text-[10.5px] font-normal text-[#5A6578] dark:text-slate-400">
            · Page {currentPage}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
          aria-label="Close doubt parking"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <form onSubmit={submit} className="flex items-center gap-1.5">
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
          placeholder="Jot question without leaving page..."
          className="flex-1 h-8 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="h-8 px-3 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold disabled:opacity-40 cursor-pointer"
        >
          Park
        </button>
      </form>
      <p className="mt-1.5 text-[10.5px] text-[#5A6578] dark:text-slate-400">
        {openDoubtCount} open doubt{openDoubtCount === 1 ? '' : 's'} queued for
        your break · Press Enter to save.
      </p>
    </div>
    </FloatingPanel>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Gatekeeper Checkpoint Modal                                             */
/* -------------------------------------------------------------------------- */

interface GatekeeperModalProps {
  rule: GatekeeperPageRule;
  targetPage: number;
  pageHighlights: PdfAnnotation[];
  onUnlock: () => void;
  onSkip: () => void;
  onStay: () => void;
}

export const GatekeeperModal: React.FC<GatekeeperModalProps> = ({
  rule,
  targetPage,
  pageHighlights,
  onUnlock,
  onSkip,
  onStay,
}) => {
  const [recallNote, setRecallNote] = useState('');
  const [showCompare, setShowCompare] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-[#0F141E]/50 backdrop-blur-[2px] flex items-center justify-center p-4 ff-modal-backdrop-enter">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden ff-modal-enter">
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#D93025]" />
            <h2 className="text-sm font-semibold text-[#141B29] dark:text-slate-100">
              Gatekeeper Checkpoint · Page {rule.pageNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onStay}
            className="p-1 rounded text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
            aria-label="Stay on current page"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-xs font-medium text-[#141B29] dark:text-slate-100 leading-relaxed">
            {rule.prompt}
          </p>

          <textarea
            rows={3}
            value={recallNote}
            onChange={(e) => setRecallNote(e.target.value)}
            placeholder="Recall 2–3 key points from memory before moving to Page..."
            className="w-full rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] p-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025] resize-none"
          />

          <button
            type="button"
            onClick={() => setShowCompare((v) => !v)}
            className="text-xs font-medium text-[#D93025] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {showCompare ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>
              {showCompare ? 'Hide Highlights & Hint' : 'Compare with Highlights'}
            </span>
          </button>

          {showCompare && (
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-[#FBF9F4] dark:bg-[#101622] p-3 space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {rule.answerHint && (
                <p className="text-[#141B29] dark:text-slate-100 font-medium">
                  Hint: {rule.answerHint}
                </p>
              )}
              {pageHighlights.length > 0 ? (
                <ul className="space-y-1 list-disc pl-4 text-[#334155] dark:text-slate-300">
                  {pageHighlights.map((h) => (
                    <li key={h.id}>{h.selectedText}</li>
                  ))}
                </ul>
              ) : (
                !rule.answerHint && (
                  <p className="text-[#5A6578] dark:text-slate-400">
                    No highlights recorded on Page {rule.pageNumber} yet.
                  </p>
                )
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="px-2.5 py-1.5 rounded-lg text-xs text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white cursor-pointer"
          >
            Skip for now
          </button>
          <button
            type="button"
            onClick={onUnlock}
            className="px-3.5 py-1.5 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Unlock &amp; Go to Page {targetPage}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Study Mode Drawer (Sprint, Battle & Occlusion, Gates, Fill Copy, Past)  */
/* -------------------------------------------------------------------------- */

interface StudyModePanelProps {
  open: boolean;
  onClose: () => void;
  currentPage: number;
  numPages: number;
  notebookLineHeight: number;
  studyState: DocumentStudyModeState;
  sprint: SprintSessionState;
  annotations: PdfAnnotation[];
  occlusionMode: OcclusionLayerMode;
  occlusionColor: string;
  unlockedGatekeepers: Set<number>;
  readOnlyOriginal?: boolean;
  onPatchStudyState: (
    updater: (prev: DocumentStudyModeState) => DocumentStudyModeState
  ) => void;
  onStartSprint: () => void;
  onTogglePauseSprint: () => void;
  onStopSprint: () => void;
  onGradeCard: (
    id: string,
    kind: 'highlight' | 'occlusion',
    result: 'knew' | 'missed'
  ) => void;
  onChangeOcclusionMode: (mode: OcclusionLayerMode) => void;
  onChangeOcclusionColor: (color: string) => void;
  onDeleteOcclusionMask: (id: string) => void;
  onJumpToPage: (pageNumber: number) => void;
  onLoadCurrentPageText: (pageNumber: number) => Promise<string>;
}

export const StudyModePanel: React.FC<StudyModePanelProps> = ({
  open,
  onClose,
  currentPage,
  numPages,
  notebookLineHeight,
  studyState,
  sprint,
  annotations,
  occlusionMode,
  occlusionColor,
  unlockedGatekeepers,
  readOnlyOriginal = false,
  onPatchStudyState,
  onStartSprint,
  onTogglePauseSprint,
  onStopSprint,
  onGradeCard,
  onChangeOcclusionMode,
  onChangeOcclusionColor,
  onDeleteOcclusionMask,
  onJumpToPage,
  onLoadCurrentPageText,
}) => {
  const [tab, setTab] = useState<StudyPanelTab>('sprint');
  const [doubtDraft, setDoubtDraft] = useState('');

  // Highlight Battle local UI state
  const [battleFilter, setBattleFilter] = useState<'due' | 'all'>('due');
  const [cardIdx, setCardIdx] = useState(0);
  const [cardRevealed, setCardRevealed] = useState(false);

  // Gatekeeper form state
  const currentGate = studyState.gatekeepers.find(
    (g) => g.pageNumber === currentPage
  );
  const [gatePrompt, setGatePrompt] = useState(
    currentGate?.prompt ??
      `Before leaving Page ${currentPage}, recall 2–3 key concepts without peeking.`
  );
  const [gateHint, setGateHint] = useState(currentGate?.answerHint ?? '');

  useEffect(() => {
    const existing = studyState.gatekeepers.find(
      (g) => g.pageNumber === currentPage
    );
    setGatePrompt(
      existing?.prompt ??
        `Before leaving Page ${currentPage}, recall 2–3 key concepts without peeking.`
    );
    setGateHint(existing?.answerHint ?? '');
  }, [currentPage, studyState.gatekeepers]);

  // Fill the Copy active recall sheet state
  const [fillAttempt, setFillAttempt] = useState('');
  const [fillComparing, setFillComparing] = useState(false);
  const [fillReferenceText, setFillReferenceText] = useState<string>('');
  const [fillLoadingText, setFillLoadingText] = useState(false);

  useEffect(() => {
    setFillComparing(false);
    setFillReferenceText('');
  }, [currentPage]);

  const allBattleCards = useMemo(
    () => buildHighlightBattleDeck(annotations, studyState.reviews),
    [annotations, studyState.reviews]
  );

  const visibleBattleCards = useMemo(
    () =>
      battleFilter === 'due'
        ? allBattleCards.filter((c) => c.isDue)
        : allBattleCards,
    [allBattleCards, battleFilter]
  );

  const activeBattleCard =
    visibleBattleCards[
      Math.min(cardIdx, Math.max(0, visibleBattleCards.length - 1))
    ] ?? null;

  useEffect(() => {
    setCardRevealed(false);
  }, [activeBattleCard?.id, battleFilter]);

  const fillEvaluation = useMemo(() => {
    if (!fillComparing || !fillReferenceText) return null;
    return evaluateFillTheCopyRecall(fillAttempt, fillReferenceText);
  }, [fillAttempt, fillComparing, fillReferenceText]);

  // Yesterday vs Today progress comparison for "Beat My Past Self"
  const yesterdayComparison = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayStartMs = startOfToday.getTime();
    const yesterdayStartMs = todayStartMs - 24 * 60 * 60 * 1000;
    const yesterdaySameTimeMs = now - 24 * 60 * 60 * 1000;

    let todayMins = 0;
    let yesterdayMinsByNow = 0;
    for (const s of studyState.sessions) {
      if (s.completedAt >= todayStartMs) {
        todayMins += s.focusMinutes;
      } else if (
        s.completedAt >= yesterdayStartMs &&
        s.completedAt <= yesterdaySameTimeMs
      ) {
        yesterdayMinsByNow += s.focusMinutes;
      }
    }
    return {todayMins, yesterdayMinsByNow};
  }, [studyState.sessions]);

  if (!open) return null;

  const dueOcclusionCount = studyState.occlusionMasks.filter((m) => {
    const rev = studyState.reviews[m.id];
    return !rev || rev.nextReviewAt <= Date.now();
  }).length;

  const handleAddDoubtInline = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = doubtDraft.trim();
    if (!trimmed || readOnlyOriginal) return;
    onPatchStudyState((prev) => ({
      ...prev,
      doubts: [
        {
          id: `dbt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: currentPage,
          text: trimmed,
          createdAt: Date.now(),
          resolved: false,
        },
        ...prev.doubts,
      ],
    }));
    setDoubtDraft('');
  };

  const handleSaveGatekeeper = () => {
    if (readOnlyOriginal) return;
    const prompt =
      gatePrompt.trim() ||
      `Recall 2–3 core ideas from Page ${currentPage} before advancing.`;
    onPatchStudyState((prev) => {
      const others = prev.gatekeepers.filter(
        (g) => g.pageNumber !== currentPage
      );
      return {
        ...prev,
        gatekeepers: [
          ...others,
          {
            pageNumber: currentPage,
            prompt,
            answerHint: gateHint.trim() || undefined,
            createdAt: Date.now(),
          },
        ].sort((a, b) => a.pageNumber - b.pageNumber),
      };
    });
  };

  const handleRemoveGatekeeper = (pageNum: number) => {
    if (readOnlyOriginal) return;
    onPatchStudyState((prev) => ({
      ...prev,
      gatekeepers: prev.gatekeepers.filter((g) => g.pageNumber !== pageNum),
    }));
  };

  const handleCompareFillCopy = async () => {
    if (fillComparing) {
      setFillComparing(false);
      return;
    }
    setFillLoadingText(true);
    try {
      const refText = await onLoadCurrentPageText(currentPage);
      setFillReferenceText(refText);
      setFillComparing(true);
    } finally {
      setFillLoadingText(false);
    }
  };

  const TABS: {id: StudyPanelTab; label: string}[] = [
    {id: 'sprint', label: 'Sprint'},
    {id: 'battle', label: 'Battle'},
    {id: 'gates', label: 'Gates'},
    {id: 'fill', label: 'Fill Copy'},
    {id: 'past', label: 'Past Self'},
  ];

  return (
    <aside
      className="fixed md:static inset-0 md:inset-auto z-40 md:z-auto w-full md:w-[330px] lg:w-[356px] bg-white dark:bg-[#141B29] border-l border-[#E2E8F0] dark:border-[#243044] flex flex-col shrink-0 min-h-0 shadow-2xl md:shadow-none"
      aria-label="Study Mode Workspace"
    >
      {/* Header */}
      <div className="h-11 px-3.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="w-4 h-4 text-[#D93025]" />
          <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
            Study Mode
          </span>
          <span className="font-mono text-[10.5px] text-[#5A6578] dark:text-slate-400">
            p.{currentPage}/{numPages}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
          aria-label="Close Study Mode"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab strip */}
      <div
        className="px-2 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] grid grid-cols-5 gap-1 shrink-0 bg-[#F8FAFC] dark:bg-[#101622]"
        role="tablist"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`py-1 px-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer truncate ${
              tab === t.id
                ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                : 'text-[#5A6578] dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* TAB 1: SPRINT + DOUBT PARKING */}
        {tab === 'sprint' && (
          <>
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#FBF9F4] dark:bg-[#101622] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Focus Sprint</span>
                </span>
                <span className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                  Page-only calm mode
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                    Focus (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    disabled={sprint.active || readOnlyOriginal}
                    value={studyState.focusMinutes}
                    onChange={(e) => {
                      const val = Math.max(
                        1,
                        Math.min(120, Number(e.target.value) || 25)
                      );
                      onPatchStudyState((prev) => ({
                        ...prev,
                        focusMinutes: val,
                      }));
                    }}
                    className="w-full h-8 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2.5 font-mono tabular-nums text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025] disabled:opacity-50"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                    Break (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    disabled={sprint.active || readOnlyOriginal}
                    value={studyState.breakMinutes}
                    onChange={(e) => {
                      const val = Math.max(
                        1,
                        Math.min(60, Number(e.target.value) || 5)
                      );
                      onPatchStudyState((prev) => ({
                        ...prev,
                        breakMinutes: val,
                      }));
                    }}
                    className="w-full h-8 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2.5 font-mono tabular-nums text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025] disabled:opacity-50"
                  />
                </label>
              </div>

              {!sprint.active ? (
                <button
                  type="button"
                  onClick={onStartSprint}
                  className="w-full h-9 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    Start {studyState.focusMinutes}m Sprint (Page-Only)
                  </span>
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#141B29] dark:text-slate-100">
                      {sprint.phase === 'focus' ? 'In Focus' : 'On Break'}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-sm text-[#141B29] dark:text-white">
                      {formatStudyTimer(sprint.remainingSeconds)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onTogglePauseSprint}
                      className="flex-1 h-8 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-xs font-medium text-[#141B29] dark:text-slate-100 inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {sprint.paused ? (
                        <Play className="w-3.5 h-3.5" />
                      ) : (
                        <Pause className="w-3.5 h-3.5" />
                      )}
                      <span>{sprint.paused ? 'Resume' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onStopSprint}
                      className="h-8 px-3 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      Stop
                    </button>
                  </div>
                </div>
              )}

              <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400 leading-relaxed">
                A thin ink line drains quietly at the top. At break, one Cornell
                cue and your parked doubts appear.
              </p>
            </div>

            {/* Doubt Parking Section */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100 inline-flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>
                    Doubt Parking (
                    {studyState.doubts.filter((d) => !d.resolved).length})
                  </span>
                </span>
                <span className="text-[10px] font-mono text-[#5A6578] dark:text-slate-400">
                  Shortcut: D
                </span>
              </div>

              <form onSubmit={handleAddDoubtInline} className="flex gap-1.5">
                <input
                  type="text"
                  disabled={readOnlyOriginal}
                  value={doubtDraft}
                  onChange={(e) => setDoubtDraft(e.target.value)}
                  placeholder={`Park a doubt on Page ${currentPage}...`}
                  className="flex-1 h-8 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                />
                <button
                  type="submit"
                  disabled={!doubtDraft.trim() || readOnlyOriginal}
                  className="h-8 px-2.5 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-medium disabled:opacity-40 cursor-pointer"
                  aria-label="Add doubt"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>

              {studyState.doubts.length === 0 ? (
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400 py-2">
                  No doubts parked yet. Press{' '}
                  <kbd className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">
                    D
                  </kbd>{' '}
                  while reading to jot a question without breaking flow.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {studyState.doubts.map((d) => (
                    <li
                      key={d.id}
                      className={`rounded-lg border px-2.5 py-2 text-xs flex items-start justify-between gap-2 ${
                        d.resolved
                          ? 'border-[#E2E8F0]/70 dark:border-[#243044]/70 bg-slate-50/70 dark:bg-[#0F141E]/50 opacity-65'
                          : 'border-[#E2E8F0] dark:border-[#283347] bg-white dark:bg-[#18202F]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[#141B29] dark:text-slate-100 break-words ${
                            d.resolved ? 'line-through' : ''
                          }`}
                        >
                          {d.text}
                        </p>
                        <button
                          type="button"
                          onClick={() => onJumpToPage(d.pageNumber)}
                          className="mt-0.5 font-mono text-[10px] text-[#D93025] hover:underline cursor-pointer"
                        >
                          Page {d.pageNumber}
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onPatchStudyState((prev) => ({
                              ...prev,
                              doubts: prev.doubts.map((item) =>
                                item.id === d.id
                                  ? {...item, resolved: !item.resolved}
                                  : item
                              ),
                            }))
                          }
                          className="p-1 rounded text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                          title={d.resolved ? 'Reopen doubt' : 'Mark resolved'}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onPatchStudyState((prev) => ({
                              ...prev,
                              doubts: prev.doubts.filter(
                                (item) => item.id !== d.id
                              ),
                            }))
                          }
                          className="p-1 rounded text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                          title="Delete doubt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        {/* TAB 2: HIGHLIGHT BATTLE + IMAGE OCCLUSION */}
        {tab === 'battle' && (
          <>
            {/* Highlight Battle Cloze Deck */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#FBF9F4] dark:bg-[#101622] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                  Highlight Battle
                </span>
                <div className="flex items-center rounded-md border border-[#DDE2EA] dark:border-[#283347] overflow-hidden text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      setBattleFilter('due');
                      setCardIdx(0);
                    }}
                    className={`px-2 py-0.5 cursor-pointer ${
                      battleFilter === 'due'
                        ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-medium'
                        : 'text-[#5A6578] dark:text-slate-400'
                    }`}
                  >
                    Due ({allBattleCards.filter((c) => c.isDue).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBattleFilter('all');
                      setCardIdx(0);
                    }}
                    className={`px-2 py-0.5 cursor-pointer ${
                      battleFilter === 'all'
                        ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-medium'
                        : 'text-[#5A6578] dark:text-slate-400'
                    }`}
                  >
                    All ({allBattleCards.length})
                  </button>
                </div>
              </div>

              {activeBattleCard ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[10.5px] text-[#5A6578] dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      Card {Math.min(cardIdx, visibleBattleCards.length - 1) + 1}
                      /{visibleBattleCards.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToPage(activeBattleCard.pageNumber)}
                      className="font-mono text-[#D93025] hover:underline cursor-pointer"
                    >
                      Page {activeBattleCard.pageNumber}
                    </button>
                  </div>

                  <div className="rounded-lg bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#283347] p-3 text-xs leading-relaxed text-[#141B29] dark:text-slate-100">
                    {cardRevealed
                      ? activeBattleCard.originalText
                      : activeBattleCard.maskedText}
                  </div>

                  {cardRevealed && activeBattleCard.hiddenWords.length > 0 && (
                    <div className="text-[11px] text-[#475569] dark:text-slate-300">
                      <span className="font-semibold">Blanked: </span>
                      <span>{activeBattleCard.hiddenWords.join(', ')}</span>
                    </div>
                  )}

                  {!cardRevealed ? (
                    <button
                      type="button"
                      onClick={() => setCardRevealed(true)}
                      className="w-full h-8 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold cursor-pointer"
                    >
                      Reveal Blanks
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onGradeCard(
                            activeBattleCard.annotationId,
                            'highlight',
                            'knew'
                          );
                          setCardRevealed(false);
                          setCardIdx((i) =>
                            visibleBattleCards.length > 1
                              ? (i + 1) % visibleBattleCards.length
                              : 0
                          );
                        }}
                        className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Knew it</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onGradeCard(
                            activeBattleCard.annotationId,
                            'highlight',
                            'missed'
                          );
                          setCardRevealed(false);
                          setCardIdx((i) =>
                            visibleBattleCards.length > 1
                              ? (i + 1) % visibleBattleCards.length
                              : 0
                          );
                        }}
                        className="h-8 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Missed (1d)</span>
                      </button>
                    </div>
                  )}

                  {visibleBattleCards.length > 1 && (
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCardIdx(
                            (i) =>
                              (i - 1 + visibleBattleCards.length) %
                              visibleBattleCards.length
                          )
                        }
                        className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[#5A6578] cursor-pointer"
                        aria-label="Previous card"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-[10px] text-[#5A6578] dark:text-slate-400">
                        Missed highlights return tomorrow
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCardIdx((i) => (i + 1) % visibleBattleCards.length)
                        }
                        className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[#5A6578] cursor-pointer"
                        aria-label="Next card"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400 leading-relaxed">
                  {allBattleCards.length === 0
                    ? 'Highlight key sentences on the PDF first. FolioForge turns them into fill-in-the-blank cards automatically.'
                    : 'All due highlight cards reviewed for today. Switch to "All" to practice anytime.'}
                </p>
              )}
            </div>

            {/* Image Occlusion Masks Section */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100 inline-flex items-center gap-1.5">
                  <SquareDashedMousePointer className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Image Occlusion</span>
                </span>
                <span className="font-mono text-[10.5px] text-[#5A6578] dark:text-slate-400">
                  {dueOcclusionCount} due / {studyState.occlusionMasks.length}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    {id: 'off', label: 'Off'},
                    {id: 'draw', label: 'Draw Masks'},
                    {id: 'study', label: 'Quiz Masks'},
                  ] as {id: OcclusionLayerMode; label: string}[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.id === 'draw' && readOnlyOriginal}
                    onClick={() => onChangeOcclusionMode(item.id)}
                    className={`h-8 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-45 ${
                      occlusionMode === item.id
                        ? 'bg-[#D93025] border-[#D93025] text-white'
                        : 'border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#5A6578] dark:text-slate-400">
                  Mask colour
                </span>
                <div className="flex items-center gap-1.5">
                  {OCCLUSION_MASK_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onChangeOcclusionColor(hex)}
                      style={{backgroundColor: hex}}
                      className={`w-4 h-4 rounded-full border border-black/20 cursor-pointer ${
                        occlusionColor === hex
                          ? 'ring-2 ring-offset-1 ring-[#D93025]'
                          : ''
                      }`}
                      aria-label={`Occlusion mask colour ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400 leading-relaxed">
                {occlusionMode === 'draw'
                  ? 'Drag directly over diagram labels on any Original PDF page to place hides.'
                  : occlusionMode === 'study'
                    ? 'Tap any hidden mask on the page to reveal the label and grade Knew / Missed.'
                    : 'Choose Draw Masks to cover labels on diagrams, then Quiz Masks to self-test.'}
              </p>

              {studyState.occlusionMasks.length > 0 && (
                <ul className="space-y-1 max-h-40 overflow-y-auto pt-1">
                  {studyState.occlusionMasks.map((mask, i) => {
                    const rev = studyState.reviews[mask.id];
                    const due = !rev || rev.nextReviewAt <= Date.now();
                    return (
                      <li
                        key={mask.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] dark:border-[#283347] px-2.5 py-1.5 text-[11px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToPage(mask.pageNumber);
                            if (occlusionMode === 'off') {
                              onChangeOcclusionMode('study');
                            }
                          }}
                          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{backgroundColor: mask.color}}
                          />
                          <span className="truncate text-[#141B29] dark:text-slate-100">
                            {mask.label || `Mask #${i + 1}`}
                          </span>
                          <span className="font-mono text-[10px] text-[#5A6578] shrink-0">
                            p.{mask.pageNumber}
                          </span>
                          {due && (
                            <span className="text-[9.5px] font-medium text-amber-700 dark:text-amber-300 shrink-0">
                              Due
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={readOnlyOriginal}
                          onClick={() => onDeleteOcclusionMask(mask.id)}
                          className="p-0.5 text-[#5A6578] hover:text-[#D93025] cursor-pointer disabled:opacity-40"
                          aria-label="Delete mask"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}

        {/* TAB 3: GATEKEEPER PAGES */}
        {tab === 'gates' && (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#FBF9F4] dark:bg-[#101622] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Gatekeeper · Page {currentPage}</span>
                </span>
                {currentGate && (
                  <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                    Active
                  </span>
                )}
              </div>

              <textarea
                rows={2}
                disabled={readOnlyOriginal}
                value={gatePrompt}
                onChange={(e) => setGatePrompt(e.target.value)}
                placeholder="Recall question asked before leaving this page..."
                className="w-full rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-2 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025] resize-none"
              />

              <input
                type="text"
                disabled={readOnlyOriginal}
                value={gateHint}
                onChange={(e) => setGateHint(e.target.value)}
                placeholder="Optional self-check hint (revealed on click)"
                className="w-full h-8 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] px-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={readOnlyOriginal}
                  onClick={handleSaveGatekeeper}
                  className="flex-1 h-8 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold disabled:opacity-45 cursor-pointer"
                >
                  {currentGate ? 'Update Gatekeeper' : 'Set Page as Gatekeeper'}
                </button>
                {currentGate && (
                  <button
                    type="button"
                    disabled={readOnlyOriginal}
                    onClick={() => handleRemoveGatekeeper(currentPage)}
                    className="h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                Advancing past a Gatekeeper page pauses briefly to ask for
                recall, then lets you compare with your highlights. Always
                skippable.
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                Document Gatekeepers ({studyState.gatekeepers.length})
              </h3>
              {studyState.gatekeepers.length === 0 ? (
                <p className="text-xs text-[#5A6578] dark:text-slate-400 py-2">
                  No Gatekeeper checkpoints set on this PDF yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {studyState.gatekeepers.map((g) => {
                    const unlocked = unlockedGatekeepers.has(g.pageNumber);
                    return (
                      <li
                        key={g.pageNumber}
                        className="rounded-lg border border-[#E2E8F0] dark:border-[#283347] px-2.5 py-2 text-xs flex items-start justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onJumpToPage(g.pageNumber)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5">
                            {unlocked ? (
                              <Unlock className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Lock className="w-3 h-3 text-[#D93025]" />
                            )}
                            <span className="font-mono font-semibold text-[#141B29] dark:text-slate-100">
                              Page {g.pageNumber}
                            </span>
                            <span className="text-[10px] text-[#5A6578] dark:text-slate-400">
                              {unlocked ? 'Unlocked' : 'Locked'}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#475569] dark:text-slate-300 line-clamp-2">
                            {g.prompt}
                          </p>
                        </button>
                        <button
                          type="button"
                          disabled={readOnlyOriginal}
                          onClick={() => handleRemoveGatekeeper(g.pageNumber)}
                          className="p-1 text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                          aria-label={`Remove Gatekeeper on page ${g.pageNumber}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: FILL THE COPY (ACTIVE RECALL BLANK SHEET) */}
        {tab === 'fill' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100 inline-flex items-center gap-1.5">
                <FileEdit className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Fill the Copy · Page {currentPage}</span>
              </span>
              {fillAttempt.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFillAttempt('');
                    setFillComparing(false);
                  }}
                  className="text-[10.5px] text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <p className="text-[11px] text-[#5A6578] dark:text-slate-400 leading-relaxed">
              Write everything you remember from Page {currentPage} on this
              ruled sheet, then compare offline with the original page text.
            </p>

            <div className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#FBF8F1] dark:bg-[#101622] overflow-hidden">
              <textarea
                rows={9}
                value={fillAttempt}
                onChange={(e) => setFillAttempt(e.target.value)}
                placeholder="Write definitions, formulas, steps, and key points from memory..."
                style={{
                  lineHeight: `${notebookLineHeight}px`,
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent 0, transparent calc(1em + 8px), rgba(148,163,184,0.28) calc(1em + 8px), rgba(148,163,184,0.28) calc(1em + 9px))',
                  backgroundSize: `100% ${notebookLineHeight}px`,
                }}
                className="w-full bg-transparent px-3 py-2 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none resize-y"
              />
            </div>

            <button
              type="button"
              disabled={fillLoadingText}
              onClick={() => void handleCompareFillCopy()}
              className="w-full h-8 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              {fillLoadingText
                ? 'Reading Page Text...'
                : fillComparing
                  ? 'Hide Comparison'
                  : `Compare with Page ${currentPage}`}
            </button>

            {fillComparing && fillEvaluation && (
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-white dark:bg-[#18202F] p-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#141B29] dark:text-slate-100">
                    Keyword Recall
                  </span>
                  <span className="font-mono tabular-nums font-bold text-[#D93025]">
                    {fillEvaluation.scorePct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{width: `${fillEvaluation.scorePct}%`}}
                    className="h-full bg-[#141B29] dark:bg-slate-200"
                  />
                </div>

                {fillEvaluation.missedKeywords.length > 0 && (
                  <div>
                    <p className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400 mb-1">
                      Missed key terms:
                    </p>
                    <p className="text-[11px] text-[#334155] dark:text-slate-300 leading-relaxed">
                      {fillEvaluation.missedKeywords.join(' · ')}
                    </p>
                  </div>
                )}

                <details className="pt-1">
                  <summary className="text-[11px] font-medium text-[#D93025] cursor-pointer">
                    View Page {currentPage} Reference Text
                  </summary>
                  <p className="mt-1.5 max-h-40 overflow-y-auto text-[11px] text-[#475569] dark:text-slate-300 whitespace-pre-wrap leading-relaxed border-t border-[#E2E8F0] dark:border-[#283347] pt-1.5">
                    {fillReferenceText ||
                      'No extractable text found on this page (may be a scanned image).'}
                  </p>
                </details>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: BEAT MY PAST SELF */}
        {tab === 'past' && (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#FBF9F4] dark:bg-[#101622] p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141B29] dark:text-slate-100">
                <Award className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Beat My Past Self</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#283347] p-2.5">
                  <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                    Best Accuracy
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-[#141B29] dark:text-slate-100">
                    {studyState.pastBest.bestAccuracyPct}%
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#283347] p-2.5">
                  <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                    Longest Sprint
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-[#141B29] dark:text-slate-100">
                    {studyState.pastBest.longestSprintMinutes}m
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#283347] p-2.5">
                  <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                    Most Cards / Sprint
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-[#141B29] dark:text-slate-100">
                    {studyState.pastBest.mostCardsInSession}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#18202F] border border-[#E2E8F0] dark:border-[#283347] p-2.5">
                  <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                    Total Focus
                  </div>
                  <div className="text-base font-mono tabular-nums font-bold text-[#141B29] dark:text-slate-100">
                    {studyState.pastBest.totalFocusMinutes}m
                  </div>
                </div>
              </div>

              {/* Quiet yesterday-same-time pace marker */}
              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between text-[10.5px] text-[#5A6578] dark:text-slate-400">
                  <span>Today: {yesterdayComparison.todayMins}m</span>
                  <span>
                    Yesterday by now: {yesterdayComparison.yesterdayMinsByNow}m
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  {(() => {
                    const maxRef = Math.max(
                      studyState.focusMinutes,
                      yesterdayComparison.todayMins,
                      yesterdayComparison.yesterdayMinsByNow,
                      1
                    );
                    const todayPct = Math.min(
                      100,
                      (yesterdayComparison.todayMins / maxRef) * 100
                    );
                    const yesterdayPct = Math.min(
                      100,
                      (yesterdayComparison.yesterdayMinsByNow / maxRef) * 100
                    );
                    return (
                      <>
                        <div
                          style={{width: `${todayPct}%`}}
                          className="h-full bg-[#141B29] dark:bg-slate-200"
                        />
                        {yesterdayComparison.yesterdayMinsByNow > 0 && (
                          <div
                            style={{left: `${yesterdayPct}%`}}
                            className="absolute top-0 bottom-0 w-0.5 bg-[#D93025]/80"
                            title={`Yesterday by this time: ${yesterdayComparison.yesterdayMinsByNow}m`}
                          />
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                Recent Sessions ({studyState.sessions.length})
              </h3>
              {studyState.sessions.length === 0 ? (
                <p className="text-xs text-[#5A6578] dark:text-slate-400 py-2">
                  Complete a Focus Sprint to start logging your calm personal
                  bests locally.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {studyState.sessions.slice(0, 10).map((s) => (
                    <li
                      key={s.id}
                      className="rounded-lg border border-[#E2E8F0] dark:border-[#283347] px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-[#141B29] dark:text-slate-100 font-mono tabular-nums">
                          {s.focusMinutes}m focus
                          {s.cardsReviewed > 0
                            ? ` · ${s.accuracyPct}% (${s.cardsKnew}/${s.cardsReviewed})`
                            : ''}
                        </div>
                        <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                          {new Date(s.completedAt).toLocaleDateString()} ·{' '}
                          {new Date(s.completedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {s.doubtsCaptured > 0
                            ? ` · ${s.doubtsCaptured} doubt${s.doubtsCaptured === 1 ? '' : 's'}`
                            : ''}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
