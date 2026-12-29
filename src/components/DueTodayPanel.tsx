import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Eye,
  HelpCircle,
  Layers,
  Target,
  X,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {FloatingPanel} from './FloatingPanel';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';
import {
  buildDueTodayQueue,
  type DueTodayCategory,
  type DueTodayItem,
} from '../engines/dueTodayEngine';
import type {RevisionMemoryStore} from '../engines/revisionMemoryEngine';
import type {DocumentStudyModeState} from '../engines/studyModeEngine';
import type {PdfAnnotation} from '../types/document';

interface DueTodayPanelProps {
  open: boolean;
  revisionStore: RevisionMemoryStore;
  studyState: DocumentStudyModeState;
  annotations: PdfAnnotation[];
  activeDocKey: string;
  activeDocName: string;
  onReviewReminder: (reminderId: string, remembered: boolean) => void;
  onRateFlashcard: (cardId: string, outcome: 'got-it' | 'shaky' | 'missed') => void;
  onGradeStudyReview: (
    reviewId: string,
    kind: 'highlight' | 'occlusion',
    result: 'knew' | 'missed'
  ) => void;
  onResolveDoubt: (doubtId: string) => void;
  onResolveMistake: (mistakeId: string) => void;
  onJumpToPage: (pageNumber: number) => void;
  onClose: () => void;
}

type FilterTab = 'all' | DueTodayCategory;

export const DueTodayPanel: React.FC<DueTodayPanelProps> = ({
  open,
  revisionStore,
  studyState,
  annotations,
  activeDocKey,
  activeDocName,
  onReviewReminder,
  onRateFlashcard,
  onGradeStudyReview,
  onResolveDoubt,
  onResolveMistake,
  onJumpToPage,
  onClose,
}) => {
  const {isFeatureLocked} = useLicense();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});

  const queue = useMemo(
    () =>
      buildDueTodayQueue({
        revisionStore,
        studyState,
        annotations,
        activeDocKey,
        activeDocName,
      }),
    [revisionStore, studyState, annotations, activeDocKey, activeDocName]
  );

  if (!open) return null;

  const visibleItems =
    filter === 'all'
      ? queue.items
      : queue.items.filter((item) => item.category === filter);

  const tabs: Array<{id: FilterTab; label: string; count: number}> = [
    {id: 'all', label: 'All', count: queue.counts.all},
    {id: 'spaced-card', label: 'Cards', count: queue.counts.spacedCards},
    {id: 'weak-spot', label: 'Weak', count: queue.counts.weakSpots},
    {id: 'doubt', label: 'Doubts', count: queue.counts.doubts},
    {id: 'mistake', label: 'Mistakes', count: queue.counts.mistakes},
  ];

  const renderCategoryIcon = (cat: DueTodayCategory) => {
    switch (cat) {
      case 'spaced-card':
        return <Layers className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#93C5FD]" />;
      case 'weak-spot':
        return <Target className="w-3.5 h-3.5 text-[#D93025]" />;
      case 'doubt':
        return <HelpCircle className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FCD34D]" />;
      case 'mistake':
        return <AlertCircle className="w-3.5 h-3.5 text-[#7C3AED] dark:text-[#C4B5FD]" />;
    }
  };

  const renderActions = (item: DueTodayItem) => {
    switch (item.sourceKind) {
      case 'spaced-reminder':
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onReviewReminder(item.sourceId, true)}
              className="h-7 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Remembered
            </button>
            <button
              type="button"
              onClick={() => onReviewReminder(item.sourceId, false)}
              className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium hover:border-[#D93025] cursor-pointer whitespace-nowrap"
            >
              Repeat 1d
            </button>
          </div>
        );
      case 'flashcard':
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onRateFlashcard(item.sourceId, 'got-it')}
              className="h-7 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Got it
            </button>
            <button
              type="button"
              onClick={() => onRateFlashcard(item.sourceId, 'shaky')}
              className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium hover:border-[#D97706] cursor-pointer whitespace-nowrap"
            >
              Shaky
            </button>
            <button
              type="button"
              onClick={() => onRateFlashcard(item.sourceId, 'missed')}
              className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium text-[#DC2626] hover:border-[#DC2626] cursor-pointer whitespace-nowrap"
            >
              Missed
            </button>
          </div>
        );
      case 'highlight-review':
      case 'occlusion-review': {
        const kind = item.sourceKind === 'occlusion-review' ? 'occlusion' : 'highlight';
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onGradeStudyReview(item.sourceId, kind, 'knew')}
              className="h-7 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Knew it
            </button>
            <button
              type="button"
              onClick={() => onGradeStudyReview(item.sourceId, kind, 'missed')}
              className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium text-[#DC2626] hover:border-[#DC2626] cursor-pointer whitespace-nowrap"
            >
              Missed
            </button>
          </div>
        );
      }
      case 'doubt':
        return (
          <button
            type="button"
            onClick={() => onResolveDoubt(item.sourceId)}
            className="h-7 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Mark resolved</span>
          </button>
        );
      case 'mistake':
        return (
          <button
            type="button"
            onClick={() => onResolveMistake(item.sourceId)}
            className="h-7 px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Fixed</span>
          </button>
        );
    }
  };

  return (
    <FloatingPanel
      panelId="due-today-queue"
      title={`Due Today · ${queue.counts.all}`}
      defaultWidth={400}
      defaultHeight={510}
      onClose={onClose}
    >
      {isFeatureLocked('exam-os') ? (
        <ProFeatureGateCard featureKey="exam-os" className="!p-4" />
      ) : (
      <div
        data-due-today-panel="true"
        className="flex flex-col h-full text-xs text-[#141B29] dark:text-slate-100"
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarClock className="w-4 h-4 text-[#D93025] shrink-0" />
            <div className="min-w-0">
              <div
                className="text-[13px] font-bold tracking-tight truncate"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Due Today
              </div>
              <div className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                {queue.counts.spacedCards} cards · {queue.counts.weakSpots} weak ·{' '}
                {queue.counts.doubts} doubts · {queue.counts.mistakes} mistakes
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-[#141B29] dark:text-slate-400 dark:hover:text-white cursor-pointer"
            aria-label="Close Due Today queue"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Bar */}
        <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-[#243044] flex flex-wrap items-center gap-1 shrink-0 bg-[#F8FAFC] dark:bg-[#101622]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`h-7 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#D93025] text-white font-semibold'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {/* Queue Items */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {visibleItems.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 mx-auto text-[#059669] opacity-80" />
              <div className="text-sm font-semibold">Nothing pending here</div>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                Spaced-repetition cards due today, unresolved doubts, missed weak spots,
                and open mistakes automatically collect here.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const revealed = Boolean(revealedAnswers[item.id]);
              return (
                <div
                  key={item.id}
                  data-due-today-item={item.category}
                  className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#172030] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span className="mt-0.5 shrink-0">
                        {renderCategoryIcon(item.category)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[12px] font-semibold leading-snug break-words">
                          {item.title}
                        </div>
                        <div className="text-[10.5px] text-[#64748B] dark:text-slate-400 mt-0.5">
                          {item.metaLabel} · {item.detail}
                        </div>
                      </div>
                    </div>
                    {item.pageNumber && (
                      <button
                        type="button"
                        onClick={() => onJumpToPage(item.pageNumber!)}
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#1D4ED8] dark:text-[#93C5FD] hover:underline cursor-pointer"
                        title={`Jump to Page ${item.pageNumber}`}
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>p.{item.pageNumber}</span>
                      </button>
                    )}
                  </div>

                  {item.answerHint && (
                    <div>
                      {revealed ? (
                        <div className="rounded-lg bg-[#F8FAFC] dark:bg-[#0F141E] border border-[#E2E8F0] dark:border-[#243044] px-2.5 py-2 text-[11.5px] leading-relaxed">
                          {item.answerHint}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedAnswers((prev) => ({...prev, [item.id]: true}))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#D93025] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reveal answer / correction</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="pt-1 flex items-center justify-between gap-2">
                    {renderActions(item)}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}
    </FloatingPanel>
  );
};
