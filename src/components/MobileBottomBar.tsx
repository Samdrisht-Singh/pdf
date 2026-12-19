import {
  ArrowRightLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  FileImage,
  FileText,
  FolderOpen,
  Highlighter,
  Layers,
  Lock,
  Maximize2,
  MessageSquarePlus,
  MousePointer2,
  PenLine,
  PenTool,
  ScanLine,
  ScanText,
  Search,
  Square,
  Stamp,
  Strikethrough,
  SunMoon,
  Type,
  Underline,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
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
  pendingStylusCount?: number;
}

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
  pendingStylusCount = 0,
}) => {
  const [sheet, setSheet] = useState<'none' | 'annotate' | 'pages' | 'studios'>(
    'none'
  );
  const [hlSettings, setHlSettings] = useState<HighlighterPaletteSettings>(() =>
    loadHighlighterSettings()
  );
  useEffect(() => {
    const sync = () => setHlSettings(loadHighlighterSettings());
    window.addEventListener('ff-highlighter-settings-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('ff-highlighter-settings-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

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

  return (
    <>
      {/* Slide-up Mobile Sheet */}
      {sheet !== 'none' && (
        <div className="md:hidden fixed inset-0 z-40 flex flex-col justify-end">
          <div
            onClick={() => setSheet('none')}
            className="flex-1 bg-black/40 backdrop-blur-[1px]"
          />
          <div className="bg-white dark:bg-[#151C28] rounded-t-2xl border-t border-[#E2E8F0] dark:border-[#243044] shadow-2xl px-4 pt-2.5 pb-6 max-h-[70vh] overflow-y-auto ff-popup-enter">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mb-3" />

            {sheet === 'annotate' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                    Annotate &amp; Edit
                  </span>
                  <button
                    type="button"
                    onClick={() => setSheet('none')}
                    className="p-1.5 rounded-lg text-slate-500 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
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

                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      {id: 'select', label: 'Select', icon: MousePointer2},
                      {id: 'highlight', label: 'Highlight', icon: Highlighter, color: activeColor || hlSettings.toolbarDots[0]?.hex || DEFAULT_MARKER_HEX},
                      {id: 'underline', label: 'Underline', icon: Underline, color: '#16A34A'},
                      {id: 'strikethrough', label: 'Strike', icon: Strikethrough, color: '#D93025'},
                      {id: 'note', label: 'Note', icon: MessageSquarePlus, color: '#F59E0B'},
                      {id: 'text', label: 'Text', icon: Type, color: '#141B29'},
                      {id: 'ink', label: 'Draw', icon: PenLine, color: '#141B29'},
                      {id: 'area', label: 'Area', icon: Square, color: '#F59E0B'},
                      {id: 'stamp', label: 'Stamp', icon: Stamp, color: '#D93025'},
                    ] as {
                      id: AnnotationTool;
                      label: string;
                      icon: typeof MousePointer2;
                      color?: string;
                    }[]
                  ).map(({id, label, icon: Icon, color}) => (
                    <button
                      key={id}
                      type="button"
                      disabled={!activeTab}
                      onClick={() => {
                        onSelectTool(id, color);
                        setSheet('none');
                      }}
                      className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
                        activeTool === id || (id === 'ink' && stylusActive)
                          ? 'bg-[#D93025]/10 border-[#D93025]/40 text-[#D93025]'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={!activeTab}
                    onClick={() => {
                      onOpenEditModal('signature');
                      setSheet('none');
                    }}
                    className="min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <PenTool className="w-4 h-4" />
                    <span>Sign</span>
                  </button>
                  <button
                    type="button"
                    disabled={!activeTab}
                    onClick={() => {
                      onOpenEditModal('forms');
                      setSheet('none');
                    }}
                    className="min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    <span>Forms</span>
                  </button>
                  <button
                    type="button"
                    disabled={!activeTab}
                    onClick={() => {
                      onOpenEditModal('watermark');
                      setSheet('none');
                    }}
                    className="min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium border border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    <span>Watermark</span>
                  </button>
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

            {sheet === 'pages' && activeTab && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                    Page &amp; Reading View
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                    Page {activeTab.currentPage} / {activeTab.numPages}
                  </span>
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

                {/* Page view | Notebook view segmented switch & Paper controls */}
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-2.5 space-y-2 bg-[#F8FAFC] dark:bg-[#111723]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#D93025] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                          Reading view
                        </div>
                        <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                          Page view or ruled Notebook view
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
                        className={`h-8 px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          !notebookMode
                            ? 'bg-[#162032] dark:bg-slate-700 text-white'
                            : 'text-[#5A6578] dark:text-slate-300'
                        }`}
                        aria-pressed={!notebookMode}
                      >
                        Page view
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!notebookMode) onToggleNotebookMode();
                        }}
                        className={`h-8 px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          notebookMode
                            ? 'bg-[#D93025] text-white'
                            : 'text-[#5A6578] dark:text-slate-300'
                        }`}
                        aria-pressed={notebookMode}
                      >
                        Notebook view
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
                            className={`h-9 rounded-lg border text-xs font-medium cursor-pointer ${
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
                      onToggleNotes();
                      setSheet('none');
                    }}
                    className={`h-11 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                      notesOpen
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Study Notes</span>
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

            {sheet === 'studios' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                    Workspaces &amp; Quick Actions
                  </span>
                  <button
                    type="button"
                    onClick={() => setSheet('none')}
                    className="p-1.5 rounded-lg text-slate-500 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {id: 'home', label: 'Reader', icon: FileText},
                      {id: 'page', label: 'Pages', icon: Layers},
                      {id: 'convert', label: 'Convert', icon: ArrowRightLeft},
                      {id: 'images', label: 'Images', icon: FileImage},
                      {id: 'ocr', label: 'OCR', icon: ScanText},
                      {id: 'scan', label: 'Scan', icon: ScanLine},
                      {id: 'protect', label: 'Protect', icon: Lock},
                      {id: 'tools', label: 'Tools', icon: Wrench},
                    ] as {id: RibbonTab; label: string; icon: typeof FileText}[]
                  ).map(({id, label, icon: Icon}) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onSelectStudio(id);
                        setSheet('none');
                      }}
                      className={`min-h-[54px] rounded-xl flex flex-col items-center justify-center gap-1 text-xs font-medium border cursor-pointer ${
                        ribbonTab === id
                          ? 'bg-[#D93025]/10 border-[#D93025]/40 text-[#D93025]'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#141B29] dark:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {activeTab && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectStudio('home');
                        onToggleNotes();
                        setSheet('none');
                      }}
                      className={`h-11 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer ${
                        notesOpen
                          ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                          : 'border-[#E2E8F0] dark:border-[#243044]'
                      }`}
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Study Notes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenFind();
                        setSheet('none');
                      }}
                      className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Search className="w-4 h-4" />
                      <span>Find</span>
                    </button>
                    {onOpenDictionary && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDictionary();
                          setSheet('none');
                        }}
                        className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4 text-[#D93025]" />
                        <span>Meaning</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onToggleFocusMode();
                        setSheet('none');
                      }}
                      className="h-11 rounded-xl border border-[#E2E8F0] dark:border-[#243044] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                      <span>Focus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDownloadPdf();
                        setSheet('none');
                      }}
                      className="h-11 rounded-xl bg-[#D93025] text-white flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Save</span>
                    </button>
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
        className="md:hidden h-14 bg-white/92 dark:bg-[#151C28]/92 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#243044] grid grid-cols-5 items-center shrink-0 select-none z-30"
      >
        <button
          type="button"
          onClick={onOpenFilesDrawer}
          className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#5A6578] dark:text-slate-400 active:text-[#D93025] cursor-pointer"
        >
          <FolderOpen className="w-5 h-5" />
          <span>Files</span>
        </button>

        <button
          type="button"
          disabled={!activeTab}
          onClick={() => {
            if (!isReader) onSelectStudio('home');
            onSelectTool(
              activeTool === 'highlight' ? 'select' : 'highlight',
              activeColor || hlSettings.toolbarDots[0]?.hex || DEFAULT_MARKER_HEX
            );
          }}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium disabled:opacity-35 cursor-pointer ${
            activeTool === 'highlight' && isReader
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <Highlighter className="w-5 h-5" />
          <span>Highlight</span>
        </button>

        <button
          type="button"
          disabled={!activeTab}
          onClick={() => setSheet(sheet === 'annotate' ? 'none' : 'annotate')}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium disabled:opacity-35 cursor-pointer ${
            sheet === 'annotate'
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <PenLine className="w-5 h-5" />
          <span>Annotate</span>
        </button>

        <button
          type="button"
          disabled={!activeTab}
          onClick={() => setSheet(sheet === 'pages' ? 'none' : 'pages')}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium disabled:opacity-35 cursor-pointer ${
            sheet === 'pages'
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <FileText className="w-5 h-5" />
          <span>
            {activeTab
              ? notebookMode
                ? `Nb ${activeTab.currentPage}/${activeTab.numPages}`
                : `${activeTab.currentPage}/${activeTab.numPages}`
              : 'Pages'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSheet(sheet === 'studios' ? 'none' : 'studios')}
          className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
            sheet === 'studios' || !isReader
              ? 'text-[#D93025]'
              : 'text-[#5A6578] dark:text-slate-400'
          }`}
        >
          <Layers className="w-5 h-5" />
          <span>Tools</span>
        </button>
      </nav>
    </>
  );
};
