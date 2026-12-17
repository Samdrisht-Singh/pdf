import {
  BarChart3,
  BookA,
  BookOpen,
  CalendarDays,
  Download,
  FolderKanban,
  Plus,
  Sun,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {
  WEEKDAY_KEYS,
  addSubjectShelf,
  assignDocToShelf,
  buildCalmWeeklySummary,
  buildDefaultChapterChunks,
  buildPrintableRevisionPackPdf,
  lookupOfflineDictionary,
  saveReadingAidsStore,
  type ReadingAidsStore,
} from '../engines/readingAidsEngine';
import {
  ensureDictionaryReady,
  lookupWordOrPhrase,
} from '../engines/dictionaryEngine';
import type {RevisionMemoryStore} from '../engines/revisionMemoryEngine';
import type {
  NotebookBookmark,
  NotebookCustomTheme,
  PdfAnnotation,
} from '../types/document';
import {FloatingPanel} from './FloatingPanel';

interface ReadingAidsPanelProps {
  open: boolean;
  initialQuery?: string;
  docKey: string;
  docName: string;
  openDocNames: string[];
  numPages: number;
  annotations: PdfAnnotation[];
  bookmarks: NotebookBookmark[];
  revisionStore: RevisionMemoryStore;
  pagesReadByDate: Record<string, number[]>;
  notebookTheme: NotebookCustomTheme;
  onUpdateNotebookTheme: (patch: Partial<NotebookCustomTheme>) => void;
  store: ReadingAidsStore;
  onUpdateStore: (next: ReadingAidsStore) => void;
  onJumpToPage: (pageNumber: number) => void;
  onOpenFullDictionary?: (query: string) => void;
  onClose: () => void;
  onNotify?: (tone: 'success' | 'info' | 'error', title: string, detail?: string) => void;
}

export const ReadingAidsPanel: React.FC<ReadingAidsPanelProps> = ({
  open,
  initialQuery = '',
  docKey,
  docName,
  openDocNames,
  numPages,
  annotations,
  bookmarks,
  revisionStore,
  pagesReadByDate,
  notebookTheme,
  onUpdateNotebookTheme,
  store,
  onUpdateStore,
  onJumpToPage,
  onOpenFullDictionary,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<'comfort' | 'chapters' | 'shelves' | 'summary'>('comfort');
  const [dictQuery, setDictQuery] = useState(initialQuery);
  const [dictReadyTick, setDictReadyTick] = useState(0);
  const [newShelfName, setNewShelfName] = useState('');
  const [newShelfColor, setNewShelfColor] = useState('#2563EB');

  // Register daily log draft
  const [logSubject, setLogSubject] = useState('');
  const [logPages, setLogPages] = useState('');
  const [logMinutes, setLogMinutes] = useState(30);
  const [logNotes, setLogNotes] = useState('');
  const [exportingPack, setExportingPack] = useState(false);

  useEffect(() => {
    if (!open || tab !== 'comfort') return;
    void ensureDictionaryReady().then(() => setDictReadyTick((t) => t + 1)).catch(() => {});
  }, [open, tab]);

  useEffect(() => {
    if (initialQuery.trim()) {
      setDictQuery(initialQuery.trim());
      setTab('comfort');
    }
  }, [initialQuery]);

  const dictLookup = useMemo(() => {
    void dictReadyTick;
    return dictQuery.trim() ? lookupWordOrPhrase(dictQuery) : null;
  }, [dictQuery, dictReadyTick]);

  const dictResults = useMemo(() => lookupOfflineDictionary(dictQuery), [dictQuery]);

  const visitedPages = useMemo(
    () => new Set(store.visitedPagesByDoc[docKey] ?? []),
    [store.visitedPagesByDoc, docKey]
  );

  const chapters = useMemo(() => buildDefaultChapterChunks(numPages, 10), [numPages]);

  const weeklySummary = useMemo(
    () =>
      buildCalmWeeklySummary({
        minutesStudiedByDate: store.minutesStudiedByDate,
        pagesReadByDate,
        cardsReviewedByDate: revisionStore.cardsReviewedByDate,
      }),
    [store.minutesStudiedByDate, pagesReadByDate, revisionStore.cardsReviewedByDate]
  );

  const handleDownloadRevisionPack = async () => {
    setExportingPack(true);
    try {
      const bytes = await buildPrintableRevisionPackPdf({
        docName,
        annotations,
        bookmarks,
        flashcards: revisionStore.flashcards.filter((c) => !docKey || c.docKey === docKey),
        mistakes: revisionStore.mistakes.filter((m) => !docKey || m.docKey === docKey),
        reminders: revisionStore.reminders.filter((r) => !docKey || r.docKey === docKey),
      });
      const blob = new Blob([bytes as BlobPart], {type: 'application/pdf'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docName.replace(/\.pdf$/i, '')}_revision_pack.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.('success', 'Printable Revision Pack downloaded');
    } catch {
      onNotify?.('error', 'Could not build Printable Revision Pack');
    } finally {
      setExportingPack(false);
    }
  };

  if (!open) return null;

  const maxWeeklyPages = Math.max(
    1,
    ...weeklySummary.days.map((d) => d.pages + Math.round(d.minutes / 10) + d.cards)
  );

  return (
    <FloatingPanel
      panelId="reading-aids"
      title="Reading Aids, Comfort & Organising"
      headerExtra={<BookOpen className="w-3.5 h-3.5 text-[#D93025]" />}
      defaultPosition={{x: 112, y: 120}}
      defaultWidth={420}
      minWidth={320}
      maxWidth={560}
      onClose={onClose}
    >
      <div className="p-2.5 space-y-2.5 text-xs">
        {/* Sub-tabs */}
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0F141E]">
          {(
            [
              {id: 'comfort', label: 'Dict & Tint', icon: BookA},
              {id: 'chapters', label: 'Chapters', icon: Sun},
              {id: 'shelves', label: 'Shelves & Log', icon: FolderKanban},
              {id: 'summary', label: 'Weekly', icon: BarChart3},
            ] as const
          ).map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-7 px-1 rounded-md inline-flex items-center justify-center gap-1 text-[10.5px] font-medium cursor-pointer ${
                tab === id
                  ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: OFFLINE EN/HI DICTIONARY, BIONIC BOLDING, NOTEBOOK FONT/SPACING & SCHEDULED WARM TINT */}
        {tab === 'comfort' && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
            {/* Offline English, Hindi & Punjabi Dictionary / Translator */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[11px] text-[#141B29] dark:text-slate-100">
                  Dictionary / Translate (EN · हिन्दी · ਪੰਜਾਬੀ)
                </div>
                {onOpenFullDictionary && (
                  <button
                    type="button"
                    onClick={() => onOpenFullDictionary(dictQuery)}
                    className="text-[10.5px] font-semibold text-[#D93025] hover:underline cursor-pointer shrink-0"
                  >
                    Open full pop-up
                  </button>
                )}
              </div>
              <input
                type="text"
                value={dictQuery}
                onChange={(e) => setDictQuery(e.target.value)}
                placeholder="Search English, हिन्दी, or ਪੰਜਾਬੀ word..."
                className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
              />
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {dictLookup?.isSentenceWarning ? (
                  <p className="text-[10.5px] text-amber-700 dark:text-amber-300 leading-snug">
                    Full sentences aren’t translated offline — enter a single word or short phrase.
                  </p>
                ) : dictLookup && dictLookup.found ? (
                  <div className="rounded bg-slate-50 dark:bg-[#0F141E] px-2 py-1.5 text-[10.5px] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#141B29] dark:text-slate-100">
                        {dictLookup.resolvedLemma || dictLookup.query}{' '}
                        {dictLookup.meanings[0]?.pos && (
                          <span className="font-normal text-[#64748B]">
                            ({dictLookup.meanings[0].pos})
                          </span>
                        )}
                      </span>
                      {onOpenFullDictionary && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenFullDictionary(
                              dictLookup.resolvedLemma || dictLookup.query
                            )
                          }
                          className="text-[10px] text-[#D93025] hover:underline cursor-pointer"
                        >
                          More / Audio
                        </button>
                      )}
                    </div>
                    {dictLookup.meanings[0] && (
                      <div className="text-[#5A6578] dark:text-slate-300 leading-snug">
                        {dictLookup.meanings[0].definition}
                      </div>
                    )}
                    {(dictLookup.hindi || dictLookup.punjabi) && (
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 text-[11px]">
                        {dictLookup.hindi && (
                          <span className="font-devanagari text-[#D93025] font-medium">
                            {dictLookup.hindi.devanagari} ({dictLookup.hindi.translit})
                            {dictLookup.hindi.isApproximate && dictLookup.hindi.viaSynonym && (
                              <span className="font-sans text-[9.5px] text-amber-700 dark:text-amber-300 ml-1">
                                [approximate via ‘{dictLookup.hindi.viaSynonym}’]
                              </span>
                            )}
                          </span>
                        )}
                        {dictLookup.punjabi && (
                          <span className="font-gurmukhi text-[#1D4ED8] dark:text-blue-300 font-medium">
                            {dictLookup.punjabi.gurmukhi} ({dictLookup.punjabi.translit})
                            {dictLookup.punjabi.isApproximate && dictLookup.punjabi.viaSynonym && (
                              <span className="font-sans text-[9.5px] text-amber-700 dark:text-amber-300 ml-1">
                                [approximate via ‘{dictLookup.punjabi.viaSynonym}’]
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ) : dictResults.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#5A6578] dark:text-slate-400">
                    <span>
                      {dictQuery.trim()
                        ? 'Not found in installed offline packs.'
                        : 'Type a word to look up meanings & translations.'}
                    </span>
                    {dictQuery.trim() && onOpenFullDictionary && (
                      <button
                        type="button"
                        onClick={() => onOpenFullDictionary(dictQuery)}
                        className="text-[#D93025] hover:underline font-medium cursor-pointer shrink-0"
                      >
                        Add entry
                      </button>
                    )}
                  </div>
                ) : (
                  dictResults.slice(0, 6).map((entry) => (
                    <div
                      key={entry.word}
                      className="rounded bg-slate-50 dark:bg-[#0F141E] px-2 py-1 text-[10.5px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#141B29] dark:text-slate-100">
                          {entry.word}{' '}
                          <span className="font-normal text-[#64748B]">({entry.pos})</span>
                        </span>
                        <span className="font-devanagari text-[#D93025] font-medium">
                          {entry.hindi}
                        </span>
                      </div>
                      <div className="text-[#5A6578] dark:text-slate-300 leading-snug">
                        {entry.meaning}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Bionic Bolding & Notebook Font/Spacing */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <div className="font-semibold text-[11px]">
                    Bionic-style bolding (Notebook view)
                  </div>
                  <div className="text-[10px] text-[#64748B]">
                    Guides eyes across lines: <strong>Bio</strong>nic <strong>rea</strong>ding
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={store.bionicReading}
                  onChange={(e) =>
                    onUpdateStore(
                      saveReadingAidsStore({...store, bionicReading: e.target.checked})
                    )
                  }
                  className="accent-[#D93025]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                    <span>Notebook Font Size</span>
                    <span className="font-mono">
                      {Math.round(notebookTheme.fontSizeRatio * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.55}
                    max={0.9}
                    step={0.05}
                    value={notebookTheme.fontSizeRatio}
                    onChange={(e) =>
                      onUpdateNotebookTheme({fontSizeRatio: Number(e.target.value)})
                    }
                    className="w-full accent-[#D93025]"
                  />
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                    <span>Line Spacing</span>
                    <span className="font-mono">{notebookTheme.lineHeight}px</span>
                  </div>
                  <input
                    type="range"
                    min={22}
                    max={40}
                    step={2}
                    value={notebookTheme.lineHeight}
                    onChange={(e) =>
                      onUpdateNotebookTheme({lineHeight: Number(e.target.value)})
                    }
                    className="w-full accent-[#D93025]"
                  />
                </div>
              </div>
            </div>

            {/* Warm Tint with Schedule */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[11px]">Warm Tint (Eye Comfort)</span>
                <label className="inline-flex items-center gap-1 text-[10.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={store.warmTint.enabled}
                    onChange={(e) =>
                      onUpdateStore(
                        saveReadingAidsStore({
                          ...store,
                          warmTint: {...store.warmTint, enabled: e.target.checked},
                        })
                      )
                    }
                    className="accent-[#D93025]"
                  />
                  <span>On now</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-[#5A6578]">Warmth</span>
                <input
                  type="range"
                  min={0.05}
                  max={0.42}
                  step={0.02}
                  value={store.warmTint.strength}
                  onChange={(e) =>
                    onUpdateStore(
                      saveReadingAidsStore({
                        ...store,
                        warmTint: {
                          ...store.warmTint,
                          strength: Number(e.target.value),
                        },
                      })
                    )
                  }
                  className="flex-1 accent-[#D97706]"
                />
                <span className="font-mono text-[10px] w-8 text-right">
                  {Math.round(store.warmTint.strength * 100)}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={store.warmTint.scheduleEnabled}
                    onChange={(e) =>
                      onUpdateStore(
                        saveReadingAidsStore({
                          ...store,
                          warmTint: {
                            ...store.warmTint,
                            scheduleEnabled: e.target.checked,
                          },
                        })
                      )
                    }
                    className="accent-[#D97706]"
                  />
                  <span>Auto schedule</span>
                </label>
                <div className="flex items-center gap-1 font-mono text-[10px]">
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={store.warmTint.startHour}
                    onChange={(e) =>
                      onUpdateStore(
                        saveReadingAidsStore({
                          ...store,
                          warmTint: {
                            ...store.warmTint,
                            startHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)),
                          },
                        })
                      )
                    }
                    className="w-10 h-6 px-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-center"
                    aria-label="Warm tint start hour"
                  />
                  <span>:00 →</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={store.warmTint.endHour}
                    onChange={(e) =>
                      onUpdateStore(
                        saveReadingAidsStore({
                          ...store,
                          warmTint: {
                            ...store.warmTint,
                            endHour: Math.max(0, Math.min(23, Number(e.target.value) || 0)),
                          },
                        })
                      )
                    }
                    className="w-10 h-6 px-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-center"
                    aria-label="Warm tint end hour"
                  />
                  <span>:00</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CHAPTER CHUNKS WITH PROGRESS RING */}
        {tab === 'chapters' && (
          <div className="space-y-2 max-h-80 overflow-y-auto pr-0.5">
            {chapters.length === 0 ? (
              <p className="text-[11px] text-[#5A6578] text-center py-4">
                Open a PDF to view chapter chunks and reading progress rings.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {chapters.map((ch) => {
                  const total = ch.endPage - ch.startPage + 1;
                  let done = 0;
                  for (let p = ch.startPage; p <= ch.endPage; p++) {
                    if (visitedPages.has(p)) done++;
                  }
                  const ratio = done / Math.max(1, total);
                  const r = 14;
                  const circ = 2 * Math.PI * r;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onJumpToPage(ch.startPage)}
                      className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 flex items-center gap-2.5 hover:border-[#D93025] text-left cursor-pointer"
                    >
                      <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0">
                        <circle
                          cx="18"
                          cy="18"
                          r={r}
                          fill="none"
                          stroke="currentColor"
                          className="text-slate-200 dark:text-slate-700"
                          strokeWidth="3.5"
                        />
                        <circle
                          cx="18"
                          cy="18"
                          r={r}
                          fill="none"
                          stroke="#D93025"
                          strokeWidth="3.5"
                          strokeDasharray={circ}
                          strokeDashoffset={circ * (1 - ratio)}
                          strokeLinecap="round"
                          transform="rotate(-90 18 18)"
                        />
                        <text
                          x="18"
                          y="21"
                          textAnchor="middle"
                          className="fill-current text-[8.5px] font-mono font-bold"
                        >
                          {Math.round(ratio * 100)}%
                        </text>
                      </svg>
                      <div className="min-w-0">
                        <div className="font-semibold text-[11px] truncate">
                          {ch.title}
                        </div>
                        <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                          p.{ch.startPage}–{ch.endPage} · {done}/{total}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SUBJECT SHELVES (DRAG PDFs), REGISTER DAILY LOG, WEEKLY PLANNER & PRINTABLE REVISION PACK */}
        {tab === 'shelves' && (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
            {/* Printable Revision Pack */}
            <button
              type="button"
              disabled={exportingPack}
              onClick={() => void handleDownloadRevisionPack()}
              className="w-full h-8 rounded-lg bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportingPack
                  ? 'Building Printable Revision Pack…'
                  : 'Download Printable Revision Pack (PDF)'}
              </span>
            </button>

            {/* Draggable open PDF chips */}
            {openDocNames.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                  Drag a PDF onto any subject shelf below (or tap Assign):
                </div>
                <div className="flex flex-wrap gap-1">
                  {openDocNames.map((name) => (
                    <span
                      key={name}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', name)}
                      className="px-2 py-0.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-slate-50 dark:bg-[#0F141E] text-[10.5px] cursor-grab active:cursor-grabbing truncate max-w-[180px]"
                      title="Drag onto a subject shelf"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Subject Shelves with Covers */}
            <div className="grid grid-cols-2 gap-1.5">
              {store.shelves.map((shelf) => (
                <div
                  key={shelf.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const droppedName = e.dataTransfer.getData('text/plain');
                    if (droppedName) {
                      onUpdateStore(assignDocToShelf(store, shelf.id, droppedName));
                      onNotify?.('success', `Filed under ${shelf.name}`);
                    }
                  }}
                  style={{borderLeftColor: shelf.color}}
                  className="rounded-lg border border-l-4 border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-[11px] truncate">
                      {shelf.name}
                    </span>
                    {docName && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStore(assignDocToShelf(store, shelf.id, docName))
                        }
                        className="text-[9.5px] text-[#D93025] hover:underline cursor-pointer shrink-0"
                      >
                        + Current
                      </button>
                    )}
                  </div>
                  {shelf.docNames.length === 0 ? (
                    <div className="text-[9.5px] text-[#64748B]">Drop PDF here</div>
                  ) : (
                    <div className="space-y-0.5">
                      {shelf.docNames.slice(0, 3).map((dn) => (
                        <div
                          key={dn}
                          className="text-[10px] text-[#5A6578] dark:text-slate-300 truncate"
                        >
                          • {dn}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <input
                type="color"
                value={newShelfColor}
                onChange={(e) => setNewShelfColor(e.target.value)}
                className="w-7 h-7 rounded border border-[#DDE2EA] cursor-pointer"
                aria-label="New shelf colour"
              />
              <input
                type="text"
                value={newShelfName}
                onChange={(e) => setNewShelfName(e.target.value)}
                placeholder="New subject shelf..."
                className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newShelfName.trim()) return;
                  onUpdateStore(addSubjectShelf(store, newShelfName, newShelfColor));
                  setNewShelfName('');
                }}
                className="h-7 px-2 rounded bg-[#D93025] text-white text-[10.5px] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Shelf</span>
              </button>
            </div>

            {/* Register-Style Daily Log */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="font-semibold text-[11px] flex items-center gap-1">
                <CalendarDays className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Register-Style Daily Log</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <input
                  type="text"
                  value={logSubject}
                  onChange={(e) => setLogSubject(e.target.value)}
                  placeholder="Subject"
                  className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <input
                  type="text"
                  value={logPages}
                  onChange={(e) => setLogPages(e.target.value)}
                  placeholder="Pages (e.g. 1-14)"
                  className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <input
                  type="number"
                  min={5}
                  value={logMinutes}
                  onChange={(e) => setLogMinutes(Number(e.target.value) || 15)}
                  className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px] font-mono"
                  title="Minutes studied"
                />
              </div>
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="Short remark..."
                  className="flex-1 min-w-0 h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!logSubject.trim()) return;
                    const todayIso = new Date().toISOString().slice(0, 10);
                    onUpdateStore(
                      saveReadingAidsStore({
                        ...store,
                        dailyLog: [
                          {
                            id: `dl-${Date.now()}`,
                            dateIso: todayIso,
                            subject: logSubject.trim(),
                            pagesLabel: logPages.trim() || '—',
                            minutes: logMinutes,
                            notes: logNotes.trim(),
                          },
                          ...store.dailyLog,
                        ],
                        minutesStudiedByDate: {
                          ...store.minutesStudiedByDate,
                          [todayIso]:
                            (store.minutesStudiedByDate[todayIso] ?? 0) + logMinutes,
                        },
                      })
                    );
                    setLogSubject('');
                    setLogPages('');
                    setLogNotes('');
                  }}
                  className="h-6 px-2 rounded bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[10px] font-medium cursor-pointer"
                >
                  Log
                </button>
              </div>
              {store.dailyLog.slice(0, 5).map((row) => (
                <div
                  key={row.id}
                  className="grid grid-cols-4 gap-1 border-t border-[#E2E8F0] dark:border-[#243044] pt-1 text-[10px] font-mono"
                >
                  <span>{row.dateIso.slice(5)}</span>
                  <span className="truncate font-sans font-medium">{row.subject}</span>
                  <span className="truncate">p.{row.pagesLabel}</span>
                  <span className="text-right">{row.minutes}m</span>
                </div>
              ))}
            </div>

            {/* Weekly Planner Template */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1">
              <div className="font-semibold text-[11px]">Weekly Planner</div>
              {WEEKDAY_KEYS.map((day) => (
                <div key={day} className="flex items-center gap-1.5">
                  <span className="w-8 font-mono text-[10px] font-semibold text-[#5A6578]">
                    {day}
                  </span>
                  <input
                    type="text"
                    value={store.weeklyPlanner[day] ?? ''}
                    onChange={(e) =>
                      onUpdateStore(
                        saveReadingAidsStore({
                          ...store,
                          weeklyPlanner: {
                            ...store.weeklyPlanner,
                            [day]: e.target.value,
                          },
                        })
                      )
                    }
                    placeholder="Planned chapter or revision..."
                    className="flex-1 min-w-0 h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: CALM WEEKLY SUMMARY (NO BADGES, NO STREAKS, NO PRESSURE) */}
        {tab === 'summary' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 text-center">
                <div className="text-base font-bold font-mono text-[#141B29] dark:text-slate-100">
                  {weeklySummary.totalMinutes}m
                </div>
                <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                  Time studied
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 text-center">
                <div className="text-base font-bold font-mono text-[#141B29] dark:text-slate-100">
                  {weeklySummary.totalPages}
                </div>
                <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                  Pages read
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 text-center">
                <div className="text-base font-bold font-mono text-[#141B29] dark:text-slate-100">
                  {weeklySummary.totalCards}
                </div>
                <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                  Cards reviewed
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2.5 space-y-1.5">
              <div className="text-[10.5px] font-semibold text-[#141B29] dark:text-slate-100">
                Past 7 Days (Calm View)
              </div>
              <div className="grid grid-cols-7 gap-1.5 items-end h-24 pt-2">
                {weeklySummary.days.map((d) => {
                  const score = d.pages + Math.round(d.minutes / 10) + d.cards;
                  const hPct =
                    score > 0
                      ? Math.max(12, Math.round((score / maxWeeklyPages) * 100))
                      : 6;
                  return (
                    <div
                      key={d.dateKey}
                      className="flex flex-col items-center justify-end h-full gap-1"
                      title={`${d.label}: ${d.minutes}m · ${d.pages} pages · ${d.cards} cards`}
                    >
                      <div
                        style={{height: `${hPct}%`}}
                        className={`w-full rounded-t transition-all ${
                          score > 0
                            ? 'bg-[#141B29]/75 dark:bg-amber-400/80'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                      <span className="text-[9.5px] font-mono text-[#5A6578] dark:text-slate-400">
                        {d.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#64748B] dark:text-slate-400">
                Quiet reflection only — no streaks, no badges, no pressure.
              </p>
            </div>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
};
