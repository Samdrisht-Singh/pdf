import {
  ArrowRightLeft,
  Bookmark,
  BookOpen,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Download,
  FileCheck2,
  FileDiff,
  FileImage,
  FileText,
  FolderOpen,
  GraduationCap,
  Highlighter,
  Lasso,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Lock,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  MousePointer2,
  Package,
  PenLine,
  PenTool,
  ScanLine,
  ScanText,
  Search,
  Sparkles,
  Square,
  Stamp,
  Strikethrough,
  Sun,
  SunMoon,
  Type,
  Underline,
  Undo2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  loadHighlighterSettings,
  type HighlighterPaletteSettings,
} from '../engines/highlighterPaletteEngine';
import {DEFAULT_MARKER_HEX} from '../engines/textSelectionGeometry';
import {HighlighterDotBar} from './HighlighterDotBar';
import type {
  AnnotationTool,
  DocumentTab,
  LeftPanelMode,
  NotebookPaperStyle,
  ReadingFilter,
  RibbonTab,
} from '../types/document';

interface MobileBottomBarProps {
  activeTab: DocumentTab | null;
  ribbonTab: RibbonTab;
  activeTool: AnnotationTool;
  activeColor: string;
  notebookMode: boolean;
  notebookPaper: NotebookPaperStyle;
  notebookLineHeight: number;
  notesOpen: boolean;
  onToggleNotebookMode: () => void;
  onChangeNotebookPaper: (style: NotebookPaperStyle) => void;
  onChangeNotebookLineHeight: (px: number) => void;
  onToggleNotes: () => void;
  onOpenFilesDrawer: () => void;
  onSelectTool: (tool: AnnotationTool, defaultColor?: string) => void;
  onChangeColor: (hex: string) => void;
  onSelectStudio: (tab: RibbonTab) => void;
  onOpenLeftPanel: (panel: LeftPanelMode) => void;
  onUpdateTab: (patch: Partial<DocumentTab>) => void;
  onOpenFind: () => void;
  onOpenDictionary?: () => void;
  onToggleFocusMode: () => void;
  onDownloadPdf: () => void;
  onApplyAnnotations: () => void;
  onOpenEditModal: (
    modal: 'watermark' | 'pagenumbers' | 'headerfooter' | 'signature' | 'forms'
  ) => void;
  stylusActive?: boolean;
  lassoActive?: boolean;
  pendingStylusCount?: number;
  studyModeActive?: boolean;
  laserActive?: boolean;
  templateModalOpen?: boolean;
  isDark?: boolean;
  canUndo?: boolean;
  onUndo?: () => void;
  onOpenFontPicker?: () => void;
  onOpenStylus?: () => void;
  onToggleLasso?: () => void;
  onOpenInkToText?: () => void;
  onOpenWriteBox?: () => void;
  onOpenTemplates?: () => void;
  onOpenStudyMode?: () => void;
  onToggleLaser?: () => void;
  onOpenExamTools?: () => void;
  onOpenToolFinder?: () => void;
  onOpenStudyPacks?: () => void;
  onToggleTheme?: () => void;
}

type SheetMode = 'none' | 'annotate' | 'pages' | 'study' | 'all';

export const MobileBottomBar: React.FC<MobileBottomBarProps> = ({
  activeTab,
  ribbonTab,
  activeTool,
  activeColor,
  notebookMode,
  notebookPaper,
  notebookLineHeight,
  notesOpen,
  onToggleNotebookMode,
  onChangeNotebookPaper,
  onChangeNotebookLineHeight,
  onToggleNotes,
  onOpenFilesDrawer,
  onSelectTool,
  onChangeColor,
  onSelectStudio,
  onOpenLeftPanel,
  onUpdateTab,
  onOpenFind,
  onOpenDictionary,
  onToggleFocusMode,
  onDownloadPdf,
  onApplyAnnotations,
  onOpenEditModal,
  stylusActive = false,
  lassoActive = false,
  pendingStylusCount = 0,
  studyModeActive = false,
  laserActive = false,
  templateModalOpen = false,
  isDark = false,
  canUndo = false,
  onUndo,
  onOpenFontPicker,
  onOpenStylus,
  onToggleLasso,
  onOpenInkToText,
  onOpenWriteBox,
  onOpenTemplates,
  onOpenStudyMode,
  onToggleLaser,
  onOpenExamTools,
  onOpenToolFinder,
  onOpenStudyPacks,
  onToggleTheme,
}) => {
  const [sheet, setSheet] = useState<SheetMode>('none');
  const [lastSheet, setLastSheet] = useState<Exclude<SheetMode, 'none'>>('annotate');
  const {isMounted: renderSheet, isExiting: sheetExiting} = useAnimatedPresence(
    sheet !== 'none',
    {exitDurationMs: 170, enterDurationMs: 220}
  );
  const activeSheet: Exclude<SheetMode, 'none'> = sheet === 'none' ? lastSheet : sheet;
  const [allQuery, setAllQuery] = useState('');
  const [hlSettings, setHlSettings] = useState<HighlighterPaletteSettings>(() =>
    loadHighlighterSettings()
  );

  useEffect(() => {
    if (sheet !== 'none') {
      setLastSheet(sheet);
    }
  }, [sheet]);

  useEffect(() => {
    const sync = () => setHlSettings(loadHighlighterSettings());
    window.addEventListener('ff-highlighter-settings-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('ff-highlighter-settings-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (sheet !== 'all') setAllQuery('');
  }, [sheet]);

  const isReader =
    ribbonTab === 'home' ||
    ribbonTab === 'comment' ||
    ribbonTab === 'edit' ||
    ribbonTab === 'fillsign';

  const cycleFilter = () => {
    if (!activeTab) return;
    const order: ReadingFilter[] = ['normal', 'sepia', 'dark'];
    const next =
      order[(order.indexOf(activeTab.readingFilter) + 1) % order.length];
    onUpdateTab({readingFilter: next});
  };

  const quickActions = useMemo(
    () => [
      {
        id: 'finder',
        label: 'Find Tool',
        keywords: 'search command all tools',
        icon: Search,
        run: () => onOpenToolFinder?.(),
      },
      {
        id: 'font',
        label: 'Font Aa',
        keywords: 'font size handwriting style hindi punjabi',
        icon: Type,
        run: () => onOpenFontPicker?.(),
      },
      {
        id: 'write-box',
        label: 'Write Box',
        keywords: 'handwriting ink pad dictionary',
        icon: PenTool,
        run: () => onOpenWriteBox?.(),
      },
      {
        id: 'ink-text',
        label: 'Ink→Text',
        keywords: 'handwriting convert stylus ocr',
        icon: Sparkles,
        run: () => onOpenInkToText?.(),
      },
      {
        id: 'packs',
        label: 'Packs',
        keywords: 'study pack folio backup export offline',
        icon: Package,
        run: () => onOpenStudyPacks?.(),
      },
      {
        id: 'theme',
        label: isDark ? 'Light' : 'Dark',
        keywords: 'theme night mode light mode',
        icon: isDark ? Sun : Moon,
        run: () => onToggleTheme?.(),
      },
      {
        id: 'focus',
        label: 'Focus',
        keywords: 'fullscreen distraction free read',
        icon: Maximize2,
        run: () => onToggleFocusMode(),
      },
      {
        id: 'save',
        label: 'Save PDF',
        keywords: 'download export save file',
        icon: Download,
        accent: true,
        run: () => onDownloadPdf(),
      },
    ],
    [
      isDark,
      onDownloadPdf,
      onOpenFontPicker,
      onOpenInkToText,
      onOpenStudyPacks,
      onOpenToolFinder,
      onOpenWriteBox,
      onToggleFocusMode,
      onToggleTheme,
    ]
  );

  const workspaces = useMemo(
    () => [
      {id: 'home' as RibbonTab, label: 'Reader', icon: FileText, keywords: 'read pdf'},
      {id: 'page' as RibbonTab, label: 'Pages', icon: Layers, keywords: 'organize reorder rotate merge split'},
      {id: 'convert' as RibbonTab, label: 'Convert', icon: ArrowRightLeft, keywords: 'word docx html markdown'},
      {id: 'images' as RibbonTab, label: 'Images', icon: FileImage, keywords: 'photo jpg png'},
      {id: 'ocr' as RibbonTab, label: 'OCR', icon: ScanText, keywords: 'scan text recognize'},
      {id: 'scan' as RibbonTab, label: 'Scan', icon: ScanLine, keywords: 'camera scan document'},
      {id: 'protect' as RibbonTab, label: 'Protect', icon: Lock, keywords: 'password encrypt lock'},
      {id: 'tools' as RibbonTab, label: 'Studio', icon: Wrench, keywords: 'tools studio utilities'},
    ],
    []
  );

  const q = allQuery.trim().toLowerCase();
  const filteredWorkspaces = q
    ? workspaces.filter(
        (w) =>
          w.label.toLowerCase().includes(q) ||
          w.keywords.toLowerCase().includes(q)
      )
    : workspaces;
  const filteredQuick = q
    ? quickActions.filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.keywords.toLowerCase().includes(q)
      )
    : quickActions;

  const sheetCloseBtn = (
    <button
      type="button"
      onClick={() => setSheet('none')}
      className="w-10 h-10 -mr-2 rounded-lg inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
      aria-label="Close"
    >
      <X className="w-4 h-4" />
    </button>
  );

  return (
    <>
      {/* Slide-up Mobile Sheet */}
      {renderSheet && (
        <div className={`ff-mobile-flex fixed inset-0 z-40 flex-col justify-end ${sheetExiting ? 'pointer-events-none' : ''}`}>
          <div
            onClick={() => setSheet('none')}
            className={`flex-1 bg-black/45 backdrop-blur-[1px] ${
              sheetExiting ? 'ff-modal-backdrop-exit' : 'ff-modal-backdrop-enter'
            }`}
          />
          <div
            data-mobile-sheet={activeSheet}
            className={`bg-white dark:bg-[#151C28] rounded-t-2xl border-t border-[#E2E8F0] dark:border-[#243044] shadow-2xl px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))] max-h-[78vh] overflow-y-auto ${
              sheetExiting ? 'ff-sheet-exit' : 'ff-sheet-enter'
            }`}
          >
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-2" />

            {activeSheet === 'annotate' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100">
                    Annotate &amp; Write
                  </span>
                  {sheetCloseBtn}
                </div>

                {/* Synced Dynamic Highlighter Color Dots */}
                <div className="flex items-center justify-between gap-2 py-1">
                  <span className="text-xs text-[#5A6578] dark:text-slate-400 shrink-0">
                    Marker color
                  </span>
                  <HighlighterDotBar
                    activeColor={activeColor}
                    settings={hlSettings}
                    size="md"
                    onSelectColor={(hex, next) => {
                      setHlSettings(next);
                      onChangeColor(hex);
                      onSelectTool('highlight', hex);
                      setSheet('none');
                    }}
                    onUpdateSettings={setHlSettings}
                  />
                </div>

                {/* 4x3 = 12 balanced touch controls */}
                <div className="grid grid-cols-4 gap-2">
                  {[
                    {
                      id: 'select',
                      label: 'Select',
                      icon: MousePointer2,
                      active: activeTool === 'select' && !stylusActive,
                      onTap: () => onSelectTool('select'),
                    },
                    {
                      id: 'highlight',
                      label: 'Highlight',
                      icon: Highlighter,
                      active: activeTool === 'highlight',
                      onTap: () =>
                        onSelectTool(
                          'highlight',
                          activeColor ||
                            hlSettings.toolbarDots[0]?.hex ||
                            DEFAULT_MARKER_HEX
                        ),
                    },
                    {
                      id: 'underline',
                      label: 'Underline',
                      icon: Underline,
                      active: activeTool === 'underline',
                      onTap: () => onSelectTool('underline', '#16A34A'),
                    },
                    {
                      id: 'strikethrough',
                      label: 'Strike',
                      icon: Strikethrough,
                      active: activeTool === 'strikethrough',
                      onTap: () => onSelectTool('strikethrough', '#D93025'),
                    },
                    {
                      id: 'note',
                      label: 'Note',
                      icon: MessageSquarePlus,
                      active: activeTool === 'note',
                      onTap: () => onSelectTool('note', '#F59E0B'),
                    },
                    {
                      id: 'text',
                      label: 'Text',
                      icon: Type,
                      active: activeTool === 'text',
                      onTap: () => onSelectTool('text', '#141B29'),
                    },
                    {
                      id: 'font',
                      label: 'Font Aa',
                      icon: Type,
                      active: false,
                      onTap: () => onOpenFontPicker?.(),
                    },
                    {
                      id: 'ink',
                      label: 'Stylus',
                      icon: PenLine,
                      active: stylusActive && !lassoActive,
                      onTap: () =>
                        onOpenStylus
                          ? onOpenStylus()
                          : onSelectTool('ink', '#141B29'),
                    },
                    {
                      id: 'lasso',
                      label: 'Lasso',
                      icon: Lasso,
                      active: lassoActive,
                      onTap: () => {
                        if (onToggleLasso) onToggleLasso();
                        else onOpenStylus?.();
                      },
                    },
                    {
                      id: 'ink-to-text',
                      label: 'Ink→Text',
                      icon: Sparkles,
                      active: false,
                      onTap: () => onOpenInkToText?.(),
                    },
                    {
                      id: 'write-box',
                      label: 'Write Box',
                      icon: PenTool,
                      active: false,
                      onTap: () => onOpenWriteBox?.(),
                    },
                    {
                      id: 'area',
                      label: 'Area',
                      icon: Square,
                      active: activeTool === 'area',
                      onTap: () => onSelectTool('area', '#F59E0B'),
                    },
                    {
                      id: 'stamp',
                      label: 'Stamp',
                      icon: Stamp,
                      active: activeTool === 'stamp',
                      onTap: () => onSelectTool('stamp', '#D93025'),
                    },
                  ].map(({id, label, icon: Icon, active, onTap}) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!activeTab && id !== 'font' && id !== 'write-box'}
                      onClick={() => {
                        onTap();
                        setSheet('none');
                      }}
                      className={`min-h-[56px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'bg-[#D93025]/10 border-[#D93025]/45 text-[#D93025]'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="truncate max-w-full px-1">{label}</span>
                    </button>
                  ))}
                </div>

                {/* Sign / Forms / Watermark row */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {id: 'signature' as const, label: 'Sign', icon: PenTool},
                    {id: 'forms' as const, label: 'Forms', icon: FileCheck2},
                    {id: 'watermark' as const, label: 'Watermark', icon: Layers},
                  ].map(({id, label, icon: Icon}) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!activeTab}
                      onClick={() => {
                        onOpenEditModal(id);
                        setSheet('none');
                      }}
                      className="min-h-[44px] rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium border border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {activeTab && activeTab.annotations.length + pendingStylusCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyAnnotations();
                      setSheet('none');
                    }}
                    className="w-full h-11 rounded-xl bg-[#D93025] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      Save {activeTab.annotations.length + pendingStylusCount} Annotation
                      {activeTab.annotations.length + pendingStylusCount === 1 ? '' : 's'} into PDF
                    </span>
                  </button>
                )}
              </div>
            )}

            {activeSheet === 'pages' && activeTab && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100">
                    Page &amp; Reading View
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                      {activeTab.currentPage} / {activeTab.numPages}
                    </span>
                    {sheetCloseBtn}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {(() => {
                    const pairStart =
                      activeTab.currentPage % 2 === 1
                        ? activeTab.currentPage
                        : Math.max(1, activeTab.currentPage - 1);
                    const canPrev =
                      activeTab.viewMode === 'double'
                        ? pairStart > 1
                        : activeTab.currentPage > 1;
                    const canNext =
                      activeTab.viewMode === 'double'
                        ? pairStart + 1 < activeTab.numPages
                        : activeTab.currentPage < activeTab.numPages;
                    return (
                      <>
                        <button
                          type="button"
                          disabled={!canPrev}
                          onClick={() =>
                            onUpdateTab({
                              currentPage:
                                activeTab.viewMode === 'double'
                                  ? Math.max(1, pairStart - 2)
                                  : Math.max(1, activeTab.currentPage - 1),
                            })
                          }
                          className="flex-1 h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1 text-xs font-medium disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canNext}
                          onClick={() =>
                            onUpdateTab({
                              currentPage:
                                activeTab.viewMode === 'double'
                                  ? Math.min(activeTab.numPages, pairStart + 2)
                                  : Math.min(
                                      activeTab.numPages,
                                      activeTab.currentPage + 1
                                    ),
                            })
                          }
                          className="flex-1 h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1 text-xs font-medium disabled:opacity-40 cursor-pointer"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTab({
                        fitMode: 'custom',
                        zoom: Math.max(0.25, Number((activeTab.zoom - 0.2).toFixed(2))),
                      })
                    }
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center cursor-pointer"
                    aria-label="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateTab({fitMode: 'width'})}
                    className={`h-11 rounded-xl border text-xs font-medium cursor-pointer ${
                      activeTab.fitMode === 'width'
                        ? 'border-[#D93025] text-[#D93025] bg-[#D93025]/5'
                        : 'border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTab({
                        fitMode: 'custom',
                        zoom: Math.min(4, Number((activeTab.zoom + 0.2).toFixed(2))),
                      })
                    }
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center cursor-pointer"
                    aria-label="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={cycleFilter}
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1 text-[11px] font-medium capitalize cursor-pointer"
                  >
                    <SunMoon className="w-3.5 h-3.5" />
                    <span>{activeTab.readingFilter}</span>
                  </button>
                </div>

                {/* Page view | Notebook view switch & Paper controls */}
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-2.5 space-y-2 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#D93025] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                          Reading view
                        </div>
                        <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                          Original PDF or ruled notebook
                        </div>
                      </div>
                    </div>
                    <div
                      className="flex items-center rounded-lg border border-[#DDE2EA] dark:border-[#283347] overflow-hidden shrink-0"
                      role="group"
                      aria-label="Reading view mode"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (notebookMode) onToggleNotebookMode();
                        }}
                        className={`h-9 px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          !notebookMode
                            ? 'bg-[#162032] dark:bg-slate-700 text-white'
                            : 'text-[#5A6578] dark:text-slate-300'
                        }`}
                        aria-pressed={!notebookMode}
                      >
                        Page
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!notebookMode) onToggleNotebookMode();
                        }}
                        className={`h-9 px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          notebookMode
                            ? 'bg-[#D93025] text-white'
                            : 'text-[#5A6578] dark:text-slate-300'
                        }`}
                        aria-pressed={notebookMode}
                      >
                        Notebook
                      </button>
                    </div>
                  </div>
                  {notebookMode && (
                    <div className="space-y-2 pt-0.5">
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            {id: 'ruled', label: 'Ruled'},
                            {id: 'grid', label: 'Grid'},
                            {id: 'dotted', label: 'Dotted'},
                            {id: 'plain', label: 'Plain'},
                            {id: 'cornell', label: 'Cornell'},
                            {id: 'twocolumn', label: 'Two-col'},
                          ] as {id: NotebookPaperStyle; label: string}[]
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => onChangeNotebookPaper(st.id)}
                            className={`h-10 rounded-lg border text-xs font-medium cursor-pointer ${
                              notebookPaper === st.id
                                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                                : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400 whitespace-nowrap">
                          Line unit
                        </span>
                        <input
                          type="range"
                          min={20}
                          max={32}
                          step={2}
                          value={notebookLineHeight}
                          onChange={(e) =>
                            onChangeNotebookLineHeight(Number(e.target.value))
                          }
                          className="flex-1 accent-[#D93025] cursor-pointer"
                          aria-label="Notebook line height"
                        />
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-[#141B29] dark:text-slate-100 w-9 text-right">
                          {notebookLineHeight}px
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStudio('home');
                      onOpenLeftPanel('thumbnails');
                      setSheet('none');
                    }}
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>Thumbnails</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStudio('home');
                      onOpenLeftPanel('bookmarks');
                      setSheet('none');
                    }}
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4" />
                    <span>Bookmarks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStudio('home');
                      onOpenLeftPanel('changes');
                      setSheet('none');
                    }}
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                  >
                    <FileDiff className="w-4 h-4" />
                    <span>Changes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectStudio('page');
                      setSheet('none');
                    }}
                    className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Organize</span>
                  </button>
                </div>
              </div>
            )}

            {activeSheet === 'study' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100">
                    Study &amp; Templates
                  </span>
                  {sheetCloseBtn}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      id: 'notes',
                      label: 'Study Notes',
                      sub: 'Cornell & outlines',
                      icon: BookOpen,
                      active: notesOpen,
                      onTap: () => {
                        onSelectStudio('home');
                        onToggleNotes();
                      },
                    },
                    {
                      id: 'study-mode',
                      label: 'Study Mode',
                      sub: 'Sprint & occlusion',
                      icon: BookOpenCheck,
                      active: studyModeActive,
                      onTap: () => onOpenStudyMode?.(),
                    },
                    {
                      id: 'templates',
                      label: 'Templates',
                      sub: '17 study templates',
                      icon: LayoutTemplate,
                      active: templateModalOpen,
                      onTap: () => onOpenTemplates?.(),
                    },
                    {
                      id: 'exam',
                      label: 'Exam Tools',
                      sub: 'Cheat sheet & snips',
                      icon: GraduationCap,
                      active: false,
                      onTap: () => onOpenExamTools?.(),
                    },
                    {
                      id: 'laser',
                      label: 'Laser Pointer',
                      sub: 'Present & guide',
                      icon: CircleDot,
                      active: laserActive,
                      onTap: () => onToggleLaser?.(),
                    },
                    {
                      id: 'dict',
                      label: 'Dictionary',
                      sub: 'Offline meanings',
                      icon: BookOpen,
                      active: false,
                      onTap: () => onOpenDictionary?.(),
                    },
                  ].map(({id, label, sub, icon: Icon, active, onTap}) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!activeTab && id !== 'dict' && id !== 'templates'}
                      onClick={() => {
                        onTap();
                        setSheet('none');
                      }}
                      className={`min-h-[60px] rounded-xl border px-3 py-2 flex items-center gap-2.5 text-left cursor-pointer disabled:opacity-40 ${
                        active
                          ? 'border-[#D93025]/45 bg-[#D93025]/10 text-[#D93025]'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-100'
                      }`}
                    >
                      <Icon className="w-5 h-5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{label}</div>
                        <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400 truncate">
                          {sub}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {activeTab && (
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFind();
                        setSheet('none');
                      }}
                      className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>Find in PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={() => {
                        onUndo?.();
                        setSheet('none');
                      }}
                      className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>Undo</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeSheet === 'all' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100">
                    All Features &amp; Workspaces
                  </span>
                  {sheetCloseBtn}
                </div>

                {/* Live quick filter for all mobile actions */}
                <div className="relative">
                  <Search className="w-4 h-4 text-[#5A6578] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={allQuery}
                    onChange={(e) => setAllQuery(e.target.value)}
                    placeholder="Filter tools (font, OCR, handwriting, pack…)"
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#101826] text-xs focus:outline-none focus:ring-2 focus:ring-[#D93025]/35"
                    aria-label="Filter mobile tools"
                  />
                </div>

                {filteredWorkspaces.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
                      Workspaces
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {filteredWorkspaces.map(({id, label, icon: Icon}) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onSelectStudio(id);
                            setSheet('none');
                          }}
                          className={`min-h-[58px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border cursor-pointer ${
                            ribbonTab === id
                              ? 'bg-[#D93025]/10 border-[#D93025]/45 text-[#D93025]'
                              : 'border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="truncate max-w-full px-0.5">{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {filteredQuick.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
                      Quick Actions
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {filteredQuick.map(({id, label, icon: Icon, accent, run}) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            run();
                            setSheet('none');
                          }}
                          className={`min-h-[58px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border cursor-pointer ${
                            accent
                              ? 'bg-[#D93025] border-[#D93025] text-white'
                              : 'border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span className="truncate max-w-full px-0.5">{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab && !q && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-[#5A6578] dark:text-slate-400">
                      Document Panels
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        {id: 'thumbnails' as const, label: 'Pages', icon: FileText},
                        {id: 'bookmarks' as const, label: 'Marks', icon: Bookmark},
                        {id: 'comments' as const, label: 'Notes', icon: MessageSquare},
                        {id: 'changes' as const, label: 'Changes', icon: FileDiff},
                      ].map(({id, label, icon: Icon}) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onSelectStudio('home');
                            onOpenLeftPanel(id);
                            setSheet('none');
                          }}
                          className="min-h-[48px] rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-[#141B29] dark:text-slate-200 cursor-pointer"
                        >
                          <Icon className="w-4 h-4" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Thumb-Zone Mobile Bottom Navigation Toolbar (< 768px) */}
      <nav
        data-mobile-bottom-bar="true"
        aria-label="Mobile toolbar"
        className="ff-mobile-grid w-full max-w-full min-w-0 overflow-x-auto no-scrollbar min-h-[60px] pb-[env(safe-area-inset-bottom)] bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#243044] grid-cols-5 items-center shrink-0 select-none z-30"
      >
        <button
          type="button"
          onClick={onOpenFilesDrawer}
          className="h-full min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400 active:text-[#D93025] ff-nav-item ff-focus-ring cursor-pointer"
        >
          <FolderOpen className="w-5 h-5" />
          <span>Files</span>
        </button>

        <button
          type="button"
          disabled={!activeTab}
          onClick={() => setSheet(sheet === 'pages' ? 'none' : 'pages')}
          className={`h-full min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ff-nav-item ff-focus-ring disabled:opacity-35 cursor-pointer ${
            sheet === 'pages'
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <FileText className="w-5 h-5" />
          <span className="tabular-nums">
            {activeTab
              ? notebookMode
                ? `Nb ${activeTab.currentPage}/${activeTab.numPages}`
                : `${activeTab.currentPage}/${activeTab.numPages}`
              : 'Pages'}
          </span>
        </button>

        <button
          type="button"
          disabled={!activeTab}
          onClick={() => setSheet(sheet === 'annotate' ? 'none' : 'annotate')}
          className={`h-full min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ff-nav-item ff-focus-ring disabled:opacity-35 cursor-pointer ${
            sheet === 'annotate' || stylusActive
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <PenLine className="w-5 h-5" />
          <span>Annotate</span>
        </button>

        <button
          type="button"
          onClick={() => setSheet(sheet === 'study' ? 'none' : 'study')}
          className={`h-full min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ff-nav-item ff-focus-ring cursor-pointer ${
            sheet === 'study' || notesOpen || studyModeActive
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span>Study</span>
        </button>

        <button
          type="button"
          onClick={() => setSheet(sheet === 'all' ? 'none' : 'all')}
          className={`h-full min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ff-nav-item ff-focus-ring cursor-pointer ${
            sheet === 'all' || !isReader
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span>Tools</span>
        </button>
      </nav>
    </>
  );
};
