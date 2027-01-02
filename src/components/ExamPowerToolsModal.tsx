import {
  Columns2,
  Crop,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  MapPin,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  useLicense,
} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';
import React, {useEffect, useMemo, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  addLabelPinToSnip,
  buildExamCheatSheetData,
  DEFAULT_CHEAT_SHEET_OPTIONS,
  deleteLabelPinFromSnip,
  exportExamCheatSheetPdf,
  searchAcrossOfflineWorkspace,
  SNIP_PIN_COLORS,
  updateLabelPinOnSnip,
  type ExamCheatSheetOptions,
  type GlobalSearchResult,
  type ScannedSnipRecord,
} from '../engines/examPowerEngine';
import type {DocumentStudyModeState} from '../engines/studyModeEngine';
import {
  listAllTemplateInstances,
  type TemplatePageInstance,
} from '../engines/templatesEngine';
import {listAllWorkingCopies} from '../engines/workingCopyDb';
import type {
  DocumentTab,
  NotebookCustomTheme,
  NotebookDocState,
  StudyNotebook,
  WorkingCopyRecord,
} from '../types/document';
import {downloadPdfBytes} from '../utils/download';

export type ExamPowerTab = 'cheatsheet' | 'search' | 'snips';

interface ExamPowerToolsModalProps {
  open: boolean;
  initialTab?: ExamPowerTab;
  onClose: () => void;
  activeTab: DocumentTab;
  docKey: string;
  openTabs: DocumentTab[];
  studyNotebooks: StudyNotebook[];
  notebookDocState: NotebookDocState | null;
  studyModeState: DocumentStudyModeState;
  templateInstances: TemplatePageInstance[];
  notebookTheme: NotebookCustomTheme;
  snips: ScannedSnipRecord[];
  splitScreenActive: boolean;
  readOnlyOriginal?: boolean;
  includeExportAttribution?: boolean;
  onToggleExportAttribution?: (enabled: boolean) => void;
  onToggleSplitScreen: () => void;
  onStartRegionSnip: () => void;
  onUpdateSnips: (next: ScannedSnipRecord[]) => void;
  onJumpToPage: (pageNumber: number) => void;
  onJumpToGlobalResult: (result: GlobalSearchResult) => Promise<void>;
  onSendSnipToNotes?: (snip: ScannedSnipRecord) => void;
  onNotify: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

export const ExamPowerToolsModal: React.FC<ExamPowerToolsModalProps> = ({
  open,
  initialTab = 'cheatsheet',
  onClose,
  activeTab,
  docKey,
  openTabs,
  studyNotebooks,
  notebookDocState,
  studyModeState,
  templateInstances,
  notebookTheme,
  snips,
  splitScreenActive,
  readOnlyOriginal = false,
  includeExportAttribution = false,
  onToggleExportAttribution,
  onToggleSplitScreen,
  onStartRegionSnip,
  onUpdateSnips,
  onJumpToPage,
  onJumpToGlobalResult,
  onSendSnipToNotes,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  const [tab, setTab] = useState<ExamPowerTab>(initialTab);
  const [sheetOpts, setSheetOpts] = useState<ExamCheatSheetOptions>(
    DEFAULT_CHEAT_SHEET_OPTIONS
  );
  const [exportingSheet, setExportingSheet] = useState(false);

  // Global IndexedDB Search state
  const [globalQuery, setGlobalQuery] = useState('');
  const [allWorkingCopies, setAllWorkingCopies] = useState<WorkingCopyRecord[]>(
    []
  );
  const [allTemplates, setAllTemplates] = useState<TemplatePageInstance[]>([]);
  const [loadingIndex, setLoadingIndex] = useState(false);

  // Snip & Manual Label Pin state
  const [selectedSnipId, setSelectedSnipId] = useState<string | null>(
    snips[0]?.id ?? null
  );
  const [activePinColor, setActivePinColor] = useState(SNIP_PIN_COLORS[0]);
  const [quizHidePinLabels, setQuizHidePinLabels] = useState(false);
  const [revealedPinIds, setRevealedPinIds] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (snips.length > 0 && !snips.some((s) => s.id === selectedSnipId)) {
      setSelectedSnipId(snips[0].id);
    }
  }, [snips, selectedSnipId]);

  // Load IndexedDB corpus when opening Global Search tab
  useEffect(() => {
    if (!open || tab !== 'search') return;
    let cancelled = false;
    setLoadingIndex(true);
    void Promise.all([listAllWorkingCopies(), listAllTemplateInstances()])
      .then(([copies, tpls]) => {
        if (cancelled) return;
        setAllWorkingCopies(copies);
        setAllTemplates(tpls);
      })
      .finally(() => {
        if (!cancelled) setLoadingIndex(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  const cheatSheetData = useMemo(
    () =>
      buildExamCheatSheetData({
        docName: activeTab.name,
        docKey,
        annotations: activeTab.annotations,
        studyNotebooks,
        notebookDocState,
        studyModeState,
        templateInstances,
        options: sheetOpts,
      }),
    [
      activeTab.name,
      activeTab.annotations,
      docKey,
      studyNotebooks,
      notebookDocState,
      studyModeState,
      templateInstances,
      sheetOpts,
    ]
  );

  const searchResults = useMemo(
    () =>
      searchAcrossOfflineWorkspace(globalQuery, {
        openTabs,
        workingCopies: allWorkingCopies,
        studyNotebooks,
        templateInstances: allTemplates,
        activeDocSnips: snips,
      }),
    [
      globalQuery,
      openTabs,
      allWorkingCopies,
      studyNotebooks,
      allTemplates,
      snips,
    ]
  );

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

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const activeSnip =
    snips.find((s) => s.id === selectedSnipId) ?? snips[0] ?? null;

  const handleExportCheatSheet = async () => {
    if (exportingSheet) return;
    setExportingSheet(true);
    try {
      const pdfBytes = await exportExamCheatSheetPdf(
        cheatSheetData,
        notebookTheme,
        {...sheetOpts, includeAttribution: includeExportAttribution}
      );
      const base = activeTab.name.replace(/\.pdf$/i, '') || 'exam';
      downloadPdfBytes(pdfBytes, `${base}-exam-cheatsheet.pdf`);
      onNotify(
        'success',
        'Exported Night-Before-Exam Cheat Sheet',
        `${cheatSheetData.totalItems} condensed items saved offline.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not export Cheat Sheet PDF',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setExportingSheet(false);
    }
  };

  const handleDropPinOnSnip = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeSnip || readOnlyOriginal || quizHidePinLabels) return;
    if ((e.target as HTMLElement).closest('[data-snip-pin]')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const updated = addLabelPinToSnip(activeSnip, {
      x,
      y,
      label: `Label ${activeSnip.pins.length + 1}`,
      color: activePinColor,
    });
    onUpdateSnips(snips.map((s) => (s.id === activeSnip.id ? updated : s)));
  };

  const handleDownloadSnipPng = (snip: ScannedSnipRecord) => {
    const a = document.createElement('a');
    a.href = snip.dataUrl;
    a.download = `${snip.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'snip'}.png`;
    a.click();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exam Power Tools"
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 bg-[#0F141E]/55 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
    >
      <div
        className={`w-full max-w-5xl h-[88vh] rounded-2xl bg-white dark:bg-[#141B29] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="h-12 px-4 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#D93025] shrink-0" />
            <span className="text-sm font-semibold text-[#141B29] dark:text-slate-100 truncate">
              Exam &amp; Multi-Doc Power Tools
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onToggleSplitScreen();
                onClose();
              }}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                splitScreenActive
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                  : 'border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-200 hover:border-[#D93025]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>
                {splitScreenActive ? 'Close Split-Screen' : 'Split-Screen PDF'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-slate-300 cursor-pointer"
              aria-label="Close Exam Power Tools"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {isFeatureLocked('exam-os') ? (
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
            <ProFeatureGateCard featureKey="exam-os" />
          </div>
        ) : (
        <>

        {/* Tab Strip */}
        <div className="px-4 py-2 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center gap-1.5 shrink-0">
          {(
            [
              {
                id: 'cheatsheet',
                label: 'Night-Before Cheat Sheet',
                icon: FileSpreadsheet,
              },
              {id: 'search', label: 'Global Offline Search', icon: Search},
              {
                id: 'snips',
                label: `Scanned Snips & Pins (${snips.length})`,
                icon: Crop,
              },
            ] as {
              id: ExamPowerTab;
              label: string;
              icon: typeof FileSpreadsheet;
            }[]
          ).map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: 1-CLICK NIGHT-BEFORE-EXAM CHEAT SHEET */}
        {tab === 'cheatsheet' && (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            {/* Options Sidebar */}
            <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#E2E8F0] dark:border-[#243044] p-4 space-y-4 overflow-y-auto shrink-0 bg-[#F8FAFC] dark:bg-[#101622]">
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                  Include Sections
                </div>
                {(
                  [
                    {key: 'includeMissedCards', label: 'Missed Recall Cards'},
                    {key: 'includeCornellCues', label: 'Cornell Cues & Notes'},
                    {key: 'includeHighlights', label: 'Highlights & Comments'},
                    {key: 'includeTemplates', label: 'Templates & Formulas'},
                    {key: 'includeGatekeepers', label: 'Gatekeeper Prompts'},
                    {key: 'includeDoubts', label: 'Open Parked Doubts'},
                  ] as {
                    key: keyof ExamCheatSheetOptions;
                    label: string;
                  }[]
                ).map(({key, label}) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 text-xs text-[#141B29] dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(sheetOpts[key])}
                      onChange={(e) =>
                        setSheetOpts((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                      className="accent-[#D93025] rounded"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                  Print Layout
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setSheetOpts((prev) => ({...prev, columns: 2}))
                    }
                    className={`h-8 rounded-lg text-xs font-medium border cursor-pointer ${
                      sheetOpts.columns === 2
                        ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] border-transparent'
                        : 'border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    2-Column
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSheetOpts((prev) => ({...prev, columns: 1}))
                    }
                    className={`h-8 rounded-lg text-xs font-medium border cursor-pointer ${
                      sheetOpts.columns === 1
                        ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] border-transparent'
                        : 'border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    1-Column
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#141B29] dark:text-slate-200 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={sheetOpts.compactFont}
                    onChange={(e) =>
                      setSheetOpts((prev) => ({
                        ...prev,
                        compactFont: e.target.checked,
                      }))
                    }
                    className="accent-[#D93025]"
                  />
                  <span>Compact high-density print</span>
                </label>
                {onToggleExportAttribution && (
                  <label className="flex items-center gap-2 text-xs text-[#475569] dark:text-slate-300 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={includeExportAttribution}
                      onChange={(e) => onToggleExportAttribution(e.target.checked)}
                      className="accent-[#D93025]"
                    />
                    <span>Optional subtle FolioForge footer</span>
                  </label>
                )}
              </div>

              <button
                type="button"
                disabled={exportingSheet}
                onClick={() => void handleExportCheatSheet()}
                className="w-full h-9 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <FileDown className="w-4 h-4" />
                <span>
                  {exportingSheet
                    ? 'Building PDF…'
                    : `Export Cheat Sheet PDF (${cheatSheetData.totalItems})`}
                </span>
              </button>
            </aside>

            {/* Live Condensed Cheat Sheet Preview */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#ECEEF2] dark:bg-[#0D1119]">
              <div
                style={{
                  backgroundColor: notebookTheme.paperColor,
                  color: notebookTheme.inkColor,
                }}
                className="max-w-3xl mx-auto rounded-lg shadow-lg ring-1 ring-black/10 p-5 sm:p-7 space-y-5"
              >
                <div
                  style={{borderColor: notebookTheme.marginColor}}
                  className="pb-2.5 border-b flex items-baseline justify-between gap-2"
                >
                  <div>
                    <h2 className="text-base font-bold">
                      Night-Before-Exam Cheat Sheet
                    </h2>
                    <p className="text-xs opacity-70">{activeTab.name}</p>
                  </div>
                  <span className="font-mono text-xs opacity-70">
                    {cheatSheetData.totalItems} items
                  </span>
                </div>

                {cheatSheetData.sections.length === 0 ? (
                  <p className="text-xs opacity-70 py-8 text-center">
                    Highlight passages, add Cornell cues, park doubts, or fill a
                    Formula Sheet template—this 1-click exam sheet compiles them
                    all offline automatically.
                  </p>
                ) : (
                  <div
                    className={
                      sheetOpts.columns === 2
                        ? 'columns-1 sm:columns-2 gap-6 space-y-5'
                        : 'space-y-5'
                    }
                  >
                    {cheatSheetData.sections.map((sec) => (
                      <section
                        key={sec.id}
                        className="break-inside-avoid-column space-y-2"
                      >
                        <h3
                          style={{
                            color: notebookTheme.marginColor,
                            borderColor: notebookTheme.lineColor,
                          }}
                          className="text-[11px] font-bold uppercase tracking-wider pb-1 border-b"
                        >
                          {sec.title} ({sec.items.length})
                        </h3>
                        <ul className="space-y-2">
                          {sec.items.map((item) => (
                            <li key={item.id} className="text-xs leading-snug">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  {item.heading && (
                                    <div className="font-semibold">
                                      {item.heading}
                                    </div>
                                  )}
                                  <p className="opacity-90 break-words">
                                    {item.body}
                                  </p>
                                  {item.subtext && (
                                    <p className="text-[11px] opacity-65 mt-0.5">
                                      {item.subtext}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onJumpToPage(item.pageNumber);
                                    onClose();
                                  }}
                                  className="font-mono text-[10px] text-[#D93025] hover:underline shrink-0 cursor-pointer"
                                >
                                  p.{item.pageNumber}
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: GLOBAL OFFLINE SEARCH ACROSS INDEXEDDB */}
        {tab === 'search' && (
          <div className="flex-1 flex flex-col min-h-0 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5A6578] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Search highlights, notes, Cornell cues, doubts, templates & snips across all saved PDFs..."
                  className="w-full h-10 rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] pl-9 pr-3 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                />
              </div>
              <span className="font-mono text-xs text-[#5A6578] dark:text-slate-400 shrink-0">
                {loadingIndex
                  ? 'Indexing…'
                  : globalQuery.trim().length >= 2
                    ? `${searchResults.length} hits`
                    : `${allWorkingCopies.length} copies · ${studyNotebooks.length} notebooks`}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {globalQuery.trim().length < 2 ? (
                <div className="py-12 text-center text-xs text-[#5A6578] dark:text-slate-400">
                  Type at least 2 characters to search across every PDF,
                  IndexedDB working copy, study notebook, template, and labelled
                  snip—100% offline.
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#5A6578] dark:text-slate-400">
                  No matches found for &ldquo;{globalQuery}&rdquo; across your
                  local workspace.
                </div>
              ) : (
                searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      void onJumpToGlobalResult(res).then(() => onClose());
                    }}
                    className="w-full text-left rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#101622] hover:border-[#D93025] p-3 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-[#141B29] dark:text-slate-100 truncate">
                          {res.fileName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-medium text-[#475569] dark:text-slate-300 uppercase">
                          {res.sourceType}
                        </span>
                      </div>
                      <span className="font-mono text-[#D93025] shrink-0">
                        Page {res.pageNumber}
                      </span>
                    </div>
                    <p className="text-xs text-[#334155] dark:text-slate-300 leading-relaxed">
                      {res.snippet}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SCANNED-PAGE REGION SNIPPING & MANUAL LABEL PINS */}
        {tab === 'snips' && (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            {/* Snips List Sidebar */}
            <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-col shrink-0 max-h-44 md:max-h-none">
              <div className="p-3 border-b border-[#E2E8F0] dark:border-[#243044]">
                <button
                  type="button"
                  disabled={readOnlyOriginal}
                  onClick={() => {
                    onStartRegionSnip();
                    onClose();
                  }}
                  className="w-full h-8 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Snip Region on Page {activeTab.currentPage}</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {snips.length === 0 ? (
                  <p className="text-[11px] text-[#5A6578] dark:text-slate-400 text-center py-6 px-2">
                    No snipped regions yet. Drag a box over any scanned page or
                    diagram to crop and drop manual label pins.
                  </p>
                ) : (
                  snips.map((snip) => (
                    <div
                      key={snip.id}
                      onClick={() => setSelectedSnipId(snip.id)}
                      className={`rounded-lg p-2 flex items-center gap-2 cursor-pointer border transition-colors ${
                        activeSnip?.id === snip.id
                          ? 'bg-white dark:bg-[#18202F] border-[#D93025]/60'
                          : 'border-transparent hover:bg-white/70 dark:hover:bg-[#18202F]/50'
                      }`}
                    >
                      <img
                        src={snip.dataUrl}
                        alt={snip.title}
                        className="w-11 h-11 rounded object-cover border border-black/10 shrink-0 bg-white"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-[#141B29] dark:text-slate-100 truncate">
                          {snip.title}
                        </div>
                        <div className="text-[10px] font-mono text-[#5A6578] dark:text-slate-400">
                          p.{snip.pageNumber} · {snip.pins.length} pin
                          {snip.pins.length === 1 ? '' : 's'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={readOnlyOriginal}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateSnips(snips.filter((s) => s.id !== snip.id));
                        }}
                        className="p-1 text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                        aria-label={`Delete snip ${snip.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </aside>

            {/* Interactive Pin Board */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">
              {activeSnip ? (
                <>
                  <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
                    <input
                      type="text"
                      disabled={readOnlyOriginal}
                      value={activeSnip.title}
                      onChange={(e) => {
                        const title = e.target.value;
                        onUpdateSnips(
                          snips.map((s) =>
                            s.id === activeSnip.id ? {...s, title} : s
                          )
                        );
                      }}
                      className="h-7 w-44 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2 text-xs font-semibold text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                      aria-label="Snip title"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="flex items-center gap-1 mr-1">
                        {SNIP_PIN_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setActivePinColor(c)}
                            style={{backgroundColor: c}}
                            className={`w-4 h-4 rounded-full border border-black/20 cursor-pointer ${
                              activePinColor === c
                                ? 'ring-2 ring-offset-1 ring-[#D93025]'
                                : ''
                            }`}
                            aria-label={`Pin colour ${c}`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizHidePinLabels((v) => !v);
                          setRevealedPinIds(new Set());
                        }}
                        className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                          quizHidePinLabels
                            ? 'bg-[#D93025] border-[#D93025] text-white'
                            : 'border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300'
                        }`}
                      >
                        {quizHidePinLabels ? (
                          <EyeOff className="w-3 h-3" />
                        ) : (
                          <Eye className="w-3 h-3" />
                        )}
                        <span>
                          {quizHidePinLabels ? 'Quiz: Tap Pins' : 'Quiz Pins'}
                        </span>
                      </button>
                      {onSendSnipToNotes && (
                        <button
                          type="button"
                          onClick={() => onSendSnipToNotes(activeSnip)}
                          className="h-7 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:border-[#D93025] cursor-pointer"
                        >
                          Add to Notes
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadSnipPng(activeSnip)}
                        className="h-7 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:border-[#D93025] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>PNG</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 overflow-auto p-4 bg-[#ECEEF2] dark:bg-[#0D1119] space-y-4">
                    <p className="text-[11px] text-[#5A6578] dark:text-slate-400 text-center">
                      {quizHidePinLabels
                        ? 'Tap any numbered pin to reveal its label for diagram recall.'
                        : 'Click anywhere on the snipped image to drop a manual label pin.'}
                    </p>

                    <div className="flex justify-center">
                      <div
                        onClick={handleDropPinOnSnip}
                        className={`relative inline-block max-w-full rounded-lg overflow-visible shadow-lg ring-1 ring-black/15 bg-white ${
                          quizHidePinLabels
                            ? 'cursor-default'
                            : 'cursor-crosshair'
                        }`}
                      >
                        <img
                          src={activeSnip.dataUrl}
                          alt={activeSnip.title}
                          className="block max-h-[46vh] max-w-full rounded-lg select-none"
                          draggable={false}
                        />
                        {activeSnip.pins.map((pin, idx) => {
                          const revealed =
                            !quizHidePinLabels || revealedPinIds.has(pin.id);
                          return (
                            <div
                              key={pin.id}
                              data-snip-pin={pin.id}
                              style={{
                                left: `${pin.x * 100}%`,
                                top: `${pin.y * 100}%`,
                              }}
                              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (quizHidePinLabels) {
                                    setRevealedPinIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(pin.id)) next.delete(pin.id);
                                      else next.add(pin.id);
                                      return next;
                                    });
                                  }
                                }}
                                style={{backgroundColor: pin.color}}
                                className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shadow ring-2 ring-white cursor-pointer"
                                title={revealed ? pin.label : 'Tap to reveal'}
                              >
                                {idx + 1}
                              </button>
                              {revealed && (
                                <span className="px-1.5 py-0.5 rounded bg-[#141B29]/90 text-white text-[10.5px] font-medium whitespace-nowrap shadow">
                                  {pin.label}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pin Labels Editor Table */}
                    {activeSnip.pins.length > 0 && (
                      <div className="max-w-xl mx-auto rounded-xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-slate-400 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#D93025]" />
                          <span>Manual Label Pins ({activeSnip.pins.length})</span>
                        </div>
                        {activeSnip.pins.map((pin, idx) => (
                          <div
                            key={pin.id}
                            className="flex items-center gap-2 text-xs"
                          >
                            <span
                              style={{backgroundColor: pin.color}}
                              className="w-5 h-5 rounded-full text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                            >
                              {idx + 1}
                            </span>
                            <input
                              type="text"
                              disabled={readOnlyOriginal}
                              value={pin.label}
                              onChange={(e) => {
                                const updated = updateLabelPinOnSnip(
                                  activeSnip,
                                  pin.id,
                                  {label: e.target.value}
                                );
                                onUpdateSnips(
                                  snips.map((s) =>
                                    s.id === activeSnip.id ? updated : s
                                  )
                                );
                              }}
                              className="flex-1 h-7 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                              aria-label={`Pin ${idx + 1} label`}
                            />
                            <button
                              type="button"
                              disabled={readOnlyOriginal}
                              onClick={() => {
                                const updated = deleteLabelPinFromSnip(
                                  activeSnip,
                                  pin.id
                                );
                                onUpdateSnips(
                                  snips.map((s) =>
                                    s.id === activeSnip.id ? updated : s
                                  )
                                );
                              }}
                              className="p-1 text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                              aria-label={`Delete pin ${idx + 1}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                  <Crop className="w-8 h-8 text-[#5A6578] opacity-50" />
                  <p className="text-sm font-medium text-[#141B29] dark:text-slate-100">
                    Snip diagrams &amp; scanned regions, then drop manual label
                    pins
                  </p>
                  <button
                    type="button"
                    disabled={readOnlyOriginal}
                    onClick={() => {
                      onStartRegionSnip();
                      onClose();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#D93025] text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Snip Region on Page {activeTab.currentPage}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
};
