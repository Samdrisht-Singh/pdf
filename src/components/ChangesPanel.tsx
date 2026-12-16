import {
  AlertTriangle,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Filter,
  Highlighter,
  Image as ImageIcon,
  MessageSquare,
  Palette,
  PenTool,
  Search,
  Shapes,
  Star,
  Trash2,
  Type,
  Underline,
  Undo2,
  Wrench,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  CHANGE_SECTIONS,
  collectWorkingCopyChanges,
  exportChangesToMarkdown,
  exportChangesToPdf,
  filterAndSortChanges,
  getRecentChangesTimeline,
  labelForColorHex,
  type ChangeItem,
  type ChangeSectionId,
} from '../engines/changesEngine';
import {
  ensureDocumentPageIds,
  findOrphanEdits,
  findOrphanTemplateInstances,
} from '../engines/pageIdentityEngine';
import type {TemplatePageInstance} from '../engines/templatesEngine';
import {MARKER_PRESETS} from '../engines/textSelectionGeometry';
import type {
  HistoryEntry,
  NotebookBookmark,
  NotebookStickyNote,
  OriginalPageReflowShift,
  PdfAnnotation,
  StylusStroke,
  TextEditHistoryEntry,
} from '../types/document';
import {downloadBytes} from '../utils/download';

interface ChangesPanelProps {
  docName: string;
  currentPage: number;
  numPages: number;
  annotations: PdfAnnotation[];
  notebookStickies: NotebookStickyNote[];
  stylusStrokes: StylusStroke[];
  bookmarks: number[];
  bookmarkItems?: NotebookBookmark[];
  historyEntries?: HistoryEntry[];
  textEditHistory?: TextEditHistoryEntry[];
  canUndo?: boolean;
  onUndo?: () => void;
  onJumpToChange: (item: ChangeItem) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onUpdateNotebookSticky: (
    id: string,
    patch: Partial<NotebookStickyNote>
  ) => void;
  onDeleteNotebookSticky: (id: string) => void;
  onDeleteStylusStroke?: (id: string) => void;
  onToggleBookmark: (pageNumber: number) => void;
  pageIds?: string[];
  pageReflowShifts?: Record<number, OriginalPageReflowShift[]>;
  templateInstances?: TemplatePageInstance[];
  isNotebookPdf?: boolean;
  onRepairPageLayout?: (pageNumber: number | null) => void;
  onNotify?: (
    tone: 'success' | 'info' | 'error',
    title: string,
    detail?: string
  ) => void;
}

const IMPORTANT_STORAGE_KEY = 'ff_changes_important_ids_v1';
const SECTION_PAGE_SIZE = 30;

function formatShortTime(ts: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function SectionIcon({section}: {section: ChangeSectionId}) {
  switch (section) {
    case 'highlights':
      return <Highlighter className="w-3.5 h-3.5 shrink-0" />;
    case 'underlines':
      return <Underline className="w-3.5 h-3.5 shrink-0" />;
    case 'textEdits':
    case 'textBoxes':
      return <Type className="w-3.5 h-3.5 shrink-0" />;
    case 'notesComments':
      return <MessageSquare className="w-3.5 h-3.5 shrink-0" />;
    case 'drawings':
      return <PenTool className="w-3.5 h-3.5 shrink-0" />;
    case 'shapesStamps':
      return <Shapes className="w-3.5 h-3.5 shrink-0" />;
    case 'imagesSignatures':
      return <ImageIcon className="w-3.5 h-3.5 shrink-0" />;
    case 'bookmarksFlags':
      return <Bookmark className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <FileText className="w-3.5 h-3.5 shrink-0" />;
  }
}

export const ChangesPanel: React.FC<ChangesPanelProps> = ({
  docName,
  currentPage,
  numPages,
  annotations,
  notebookStickies,
  stylusStrokes,
  bookmarks,
  bookmarkItems,
  historyEntries,
  textEditHistory,
  canUndo,
  onUndo,
  onJumpToChange,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onUpdateNotebookSticky,
  onDeleteNotebookSticky,
  onDeleteStylusStroke,
  onToggleBookmark,
  pageIds,
  pageReflowShifts,
  templateInstances = [],
  isNotebookPdf = false,
  onRepairPageLayout,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState<'all' | ChangeSectionId>('all');
  const [colorFilter, setColorFilter] = useState('all');
  const [onlyCurrentPage, setOnlyCurrentPage] = useState(false);
  const [timeFilter, setTimeFilter] = useState<'all' | 'today' | 'lastEdit'>('all');
  const [sortBy, setSortBy] = useState<'page' | 'newest' | 'type'>('page');
  const [minPageInput, setMinPageInput] = useState('');
  const [maxPageInput, setMaxPageInput] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [confirmRepair, setConfirmRepair] = useState<{
    scope: number | null;
    strayCount: number;
    orphanCount: number;
  } | null>(null);

  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [sectionLimits, setSectionLimits] = useState<Record<string, number>>({});
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recolorOpenId, setRecolorOpenId] = useState<string | null>(null);

  const [importantIds, setImportantIds] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(IMPORTANT_STORAGE_KEY);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const panelRef = useRef<HTMLDivElement | null>(null);

  const toggleImportant = (item: ChangeItem) => {
    if (item.sourceKind === 'annotation') {
      onUpdateAnnotation(item.sourceId, {important: !item.important});
    } else if (item.sourceKind === 'notebook-sticky') {
      onUpdateNotebookSticky(item.sourceId, {important: !item.important});
    }
    setImportantIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      try {
        localStorage.setItem(
          IMPORTANT_STORAGE_KEY,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const allChanges = useMemo(
    () =>
      collectWorkingCopyChanges({
        annotations,
        notebookStickies,
        stylusStrokes,
        bookmarks,
        bookmarkItems,
        historyEntries,
        textEditHistory,
        docName,
        importantIds,
      }),
    [
      annotations,
      notebookStickies,
      stylusStrokes,
      bookmarks,
      bookmarkItems,
      historyEntries,
      textEditHistory,
      docName,
      importantIds,
    ]
  );

  const filtered = useMemo(
    () =>
      filterAndSortChanges(allChanges, {
        search,
        section: sectionFilter,
        color: colorFilter,
        onlyCurrentPage,
        currentPage,
        minPage: minPageInput ? Number(minPageInput) : undefined,
        maxPage: maxPageInput ? Number(maxPageInput) : undefined,
        timeFilter,
        sortBy,
      }),
    [
      allChanges,
      search,
      sectionFilter,
      colorFilter,
      onlyCurrentPage,
      currentPage,
      minPageInput,
      maxPageInput,
      timeFilter,
      sortBy,
    ]
  );

  const timeline = useMemo(
    () => getRecentChangesTimeline(allChanges, 4),
    [allChanges]
  );

  const distinctColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of allChanges) {
      if (c.color && c.color.startsWith('#')) {
        map.set(c.color.toLowerCase(), c.color);
      }
    }
    return Array.from(map.values());
  }, [allChanges]);

  const resolvedPageIds = useMemo(
    () => ensureDocumentPageIds(pageIds, numPages),
    [pageIds, numPages]
  );

  const orphanEdits = useMemo(
    () => findOrphanEdits(resolvedPageIds, numPages, annotations, pageReflowShifts),
    [resolvedPageIds, numPages, annotations, pageReflowShifts]
  );

  const orphanTemplates = useMemo(
    () =>
      findOrphanTemplateInstances(
        resolvedPageIds,
        templateInstances,
        isNotebookPdf
      ),
    [resolvedPageIds, templateInstances, isNotebookPdf]
  );

  const requestRepairLayout = (scope: number | null) => {
    if (!onRepairPageLayout) return;
    if (orphanTemplates.length > 0 || orphanEdits.length > 0) {
      setConfirmRepair({
        scope,
        strayCount: orphanTemplates.length,
        orphanCount: orphanEdits.length,
      });
      return;
    }
    onRepairPageLayout(scope);
  };

  // Group filtered changes into the 10 strictly separate sections
  const groupedSections = useMemo(() => {
    return CHANGE_SECTIONS.map((sec) => {
      const secItems = filtered.filter((i) => i.section === sec.id);
      return {meta: sec, items: secItems};
    }).filter((g) => g.items.length > 0);
  }, [filtered]);

  // Flat step-through order matching visible sections
  const flatStepList = useMemo(
    () => groupedSections.flatMap((g) => g.items),
    [groupedSections]
  );

  useEffect(() => {
    if (activeIndex >= flatStepList.length) {
      setActiveIndex(flatStepList.length - 1);
    }
  }, [activeIndex, flatStepList.length]);

  const stepTo = (delta: number) => {
    if (flatStepList.length === 0) return;
    const nextIdx =
      activeIndex < 0
        ? delta > 0
          ? 0
          : flatStepList.length - 1
        : (activeIndex + delta + flatStepList.length) % flatStepList.length;
    setActiveIndex(nextIdx);
    onJumpToChange(flatStepList[nextIdx]);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepTo(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepTo(-1);
    }
  };

  const handleDeleteChange = (item: ChangeItem) => {
    if (item.sourceKind === 'annotation') {
      onDeleteAnnotation(item.sourceId);
    } else if (item.sourceKind === 'annotation-comment') {
      onUpdateAnnotation(item.sourceId, {
        comment: undefined,
        commentBox: undefined,
      });
    } else if (item.sourceKind === 'notebook-sticky') {
      onDeleteNotebookSticky(item.sourceId);
    } else if (item.sourceKind === 'stylus') {
      onDeleteStylusStroke?.(item.sourceId);
    } else if (item.sourceKind === 'bookmark') {
      onToggleBookmark(item.pageNumber);
    }
  };

  const handleRecolorChange = (item: ChangeItem, hex: string) => {
    if (
      item.sourceKind === 'annotation' ||
      item.sourceKind === 'annotation-comment'
    ) {
      onUpdateAnnotation(item.sourceId, {color: hex, updatedAt: Date.now()});
    } else if (item.sourceKind === 'notebook-sticky') {
      onUpdateNotebookSticky(item.sourceId, {color: hex, updatedAt: Date.now()});
    }
    setRecolorOpenId(null);
  };

  const handleExportMd = () => {
    const md = exportChangesToMarkdown(docName, filtered);
    const bytes = new TextEncoder().encode(md);
    downloadBytes(
      bytes,
      `${docName.replace(/\.pdf$/i, '')}-changes.md`,
      'text/markdown;charset=utf-8'
    );
    onNotify?.(
      'success',
      'Change summary exported',
      `${filtered.length} changes saved as Markdown.`
    );
  };

  const handleExportPdf = async () => {
    try {
      const pdfBytes = await exportChangesToPdf(docName, filtered);
      downloadBytes(
        pdfBytes,
        `${docName.replace(/\.pdf$/i, '')}-changes.pdf`,
        'application/pdf'
      );
      onNotify?.(
        'success',
        'Change summary PDF exported',
        `${filtered.length} changes exported offline.`
      );
    } catch {
      onNotify?.('error', 'Failed to export change summary PDF');
    }
  };

  const renderChangeRow = (item: ChangeItem) => {
    const flatIdx = flatStepList.findIndex((x) => x.id === item.id);
    const isActive = flatIdx >= 0 && flatIdx === activeIndex;
    const canRecolor =
      item.sourceKind === 'annotation' ||
      item.sourceKind === 'notebook-sticky';
    const canDelete =
      item.sourceKind !== 'history' &&
      (item.sourceKind !== 'stylus' || Boolean(onDeleteStylusStroke));

    return (
      <div
        key={item.id}
        className={`rounded-md border px-2 py-1.5 transition-colors ${
          isActive
            ? 'border-[#D93025] bg-[#D93025]/[0.06] dark:bg-[#D93025]/15'
            : 'border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#18202F] hover:border-[#94A3B8]'
        }`}
      >
        <div className="flex items-start gap-1.5">
          <span
            className="mt-1 w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
            style={{backgroundColor: item.color}}
            title={labelForColorHex(item.color)}
          />
          <button
            type="button"
            onClick={() => {
              setActiveIndex(flatIdx);
              onJumpToChange(item);
            }}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-1 text-[10px] text-[#5A6578] dark:text-slate-400">
              <span className="font-mono font-semibold text-[#D93025]">
                p.{item.pageNumber}
              </span>
              {item.title && (
                <span className="font-semibold text-[#141B29] dark:text-slate-100 truncate">
                  · {item.title}
                </span>
              )}
              {item.updatedAt > 0 && (
                <span className="ml-auto font-mono text-[9px] shrink-0">
                  {formatShortTime(item.updatedAt)}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#141B29] dark:text-slate-200 leading-snug break-words line-clamp-2 mt-0.5">
              {item.preview}
            </p>
            {item.secondaryPreview && (
              <p className="text-[9.5px] text-slate-400 truncate mt-0.5 italic">
                “{item.secondaryPreview}”
              </p>
            )}
          </button>
        </div>

        {/* Quick Actions Row */}
        <div className="flex items-center justify-end gap-1 mt-1 pt-1 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => toggleImportant(item)}
            className={`p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
              item.important ? 'text-amber-500' : 'text-slate-400'
            }`}
            title={item.important ? 'Unpin important' : 'Pin as important'}
            aria-label="Pin as important"
          >
            <Star
              className="w-3 h-3"
              fill={item.important ? 'currentColor' : 'none'}
            />
          </button>
          {canRecolor && (
            <button
              type="button"
              onClick={() =>
                setRecolorOpenId((v) => (v === item.id ? null : item.id))
              }
              className="p-0.5 rounded text-slate-400 hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Recolour"
              aria-label="Recolour change"
            >
              <Palette className="w-3 h-3" />
            </button>
          )}
          {canUndo && onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="p-0.5 rounded text-slate-400 hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Undo latest edit"
              aria-label="Undo latest edit"
            >
              <Undo2 className="w-3 h-3" />
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => handleDeleteChange(item)}
              className="p-0.5 rounded text-slate-400 hover:text-[#DC2626] hover:bg-red-500/10 cursor-pointer"
              title="Delete change"
              aria-label="Delete change"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        {recolorOpenId === item.id && (
          <div className="flex items-center gap-1 pt-1 flex-wrap">
            {MARKER_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleRecolorChange(item, p.hex)}
                style={{backgroundColor: p.hex}}
                className="w-4 h-4 rounded-full border border-black/20 cursor-pointer"
                title={p.label}
              />
            ))}
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#FFE566'}
              onChange={(e) => handleRecolorChange(item, e.target.value)}
              className="w-4 h-4 rounded border-0 bg-transparent cursor-pointer"
              title="Custom colour"
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={panelRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs focus:outline-none"
      aria-label="Changes Panel"
    >
      {/* Layout Repair, Stray Templates & Orphan Edits Guard (B1) */}
      {(onRepairPageLayout ||
        orphanEdits.length > 0 ||
        orphanTemplates.length > 0) && (
        <div className="px-2.5 py-2 border-b border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] space-y-1.5 shrink-0">
          {onRepairPageLayout && (
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                data-repair-layout-btn="true"
                onClick={() => requestRepairLayout(currentPage)}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] hover:border-[#D93025] hover:text-[#D93025] px-2 py-1 text-[10.5px] font-medium text-[#141B29] dark:text-slate-200 cursor-pointer"
                title={`Rebuild cover patches, shifts, and template bindings on Page ${currentPage}`}
              >
                <Wrench className="w-3 h-3" />
                <span>Repair layout (p.{currentPage})</span>
              </button>
              <button
                type="button"
                onClick={() => requestRepairLayout(null)}
                className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-2 py-1 text-[10px] text-[#5A6578] dark:text-slate-300 hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                title="Rebuild layout and clean stray template layers across all pages"
              >
                All
              </button>
            </div>
          )}

          {confirmRepair && onRepairPageLayout && (
            <div
              data-confirm-repair-layout="true"
              className="rounded-md border border-amber-500/80 bg-amber-50 dark:bg-amber-950/40 p-2 space-y-1.5 text-[10.5px] text-amber-950 dark:text-amber-100"
            >
              <div className="font-semibold">
                Save Safety Vault checkpoint and remove{' '}
                {confirmRepair.strayCount > 0
                  ? `${confirmRepair.strayCount} stray template layer${confirmRepair.strayCount === 1 ? '' : 's'}`
                  : ''}
                {confirmRepair.strayCount > 0 && confirmRepair.orphanCount > 0
                  ? ' and '
                  : ''}
                {confirmRepair.orphanCount > 0
                  ? `${confirmRepair.orphanCount} orphan edit${confirmRepair.orphanCount === 1 ? '' : 's'}`
                  : ''}
                ?
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmRepair(null)}
                  className="px-2 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[#141B29] dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const scope = confirmRepair.scope;
                    setConfirmRepair(null);
                    onRepairPageLayout(scope);
                  }}
                  className="px-2 py-0.5 rounded bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold cursor-pointer"
                >
                  Confirm Repair
                </button>
              </div>
            </div>
          )}

          {orphanTemplates.length > 0 && (
            <div
              data-stray-templates-section="true"
              className="rounded-md border border-amber-400/70 bg-amber-50/80 dark:bg-amber-950/30 p-2 space-y-1"
            >
              <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Stray template layers ({orphanTemplates.length})</span>
                </span>
                {onRepairPageLayout && (
                  <button
                    type="button"
                    onClick={() => requestRepairLayout(null)}
                    className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9.5px] font-medium hover:bg-amber-700 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="max-h-20 overflow-y-auto space-y-0.5">
                {orphanTemplates.slice(0, 8).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-1 text-[10px] text-amber-950/90 dark:text-amber-100/90"
                  >
                    <span className="truncate">
                      {t.title} · p.{t.pageNumber}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {orphanEdits.length > 0 && (
            <div
              data-orphan-edits-section="true"
              className="rounded-md border border-amber-400/70 bg-amber-50/80 dark:bg-amber-950/30 p-2 space-y-1"
            >
              <div className="flex items-center justify-between gap-1 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>Orphan edits ({orphanEdits.length})</span>
                </span>
                {onRepairPageLayout && (
                  <button
                    type="button"
                    onClick={() => requestRepairLayout(null)}
                    className="px-1.5 py-0.5 rounded bg-amber-600 text-white text-[9.5px] font-medium hover:bg-amber-700 cursor-pointer"
                  >
                    Clean all
                  </button>
                )}
              </div>
              <div className="max-h-24 overflow-y-auto space-y-1">
                {orphanEdits.slice(0, 12).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-1 text-[10px] text-amber-950/90 dark:text-amber-100/90"
                  >
                    <span className="truncate" title={`${o.label} — ${o.reason}`}>
                      {o.label} · {o.reason}
                    </span>
                    {o.kind === 'annotation' && (
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(o.id)}
                        className="p-0.5 text-amber-800 hover:text-[#DC2626] cursor-pointer shrink-0"
                        title="Remove orphan edit"
                        aria-label={`Remove orphan ${o.label}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mini Timeline of Recent Changes */}
      {timeline.length > 0 && (
        <div className="px-2.5 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] bg-white/70 dark:bg-[#151C28]/70 space-y-1 shrink-0">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-[#5A6578] dark:text-slate-400 uppercase tracking-wide">
            <Clock className="w-3 h-3" />
            <span>Recent Timeline</span>
          </div>
          <div className="space-y-0.5">
            {timeline.map((t) => {
              const secLabel =
                CHANGE_SECTIONS.find((s) => s.id === t.section)?.shortLabel ??
                'Change';
              return (
                <button
                  key={`tl-${t.id}`}
                  type="button"
                  onClick={() => onJumpToChange(t)}
                  className="w-full flex items-center justify-between gap-1 text-[10.5px] text-left px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="truncate text-[#141B29] dark:text-slate-200">
                    {secLabel}, p.{t.pageNumber}
                  </span>
                  <span className="font-mono text-[9.5px] text-slate-400 shrink-0">
                    {formatShortTime(t.updatedAt)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Search + Only This Page + Step Controls */}
      <div className="p-2 border-b border-[#E2E8F0] dark:border-[#243044] space-y-1.5 shrink-0">
        <div className="flex items-center gap-1">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search changes…"
              className="w-full pl-6 pr-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px] focus:outline-none focus:border-[#D93025]"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`p-1.5 rounded-md border cursor-pointer ${
              showFilters
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#DDE2EA] dark:border-[#283347] text-[#5A6578]'
            }`}
            title="Filters & sorting"
            aria-label="Toggle filters"
          >
            <Filter className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-1 text-[10.5px]">
          <label className="inline-flex items-center gap-1 text-[#5A6578] dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyCurrentPage}
              onChange={(e) => setOnlyCurrentPage(e.target.checked)}
            />
            <span>Only p.{currentPage}</span>
          </label>
          <div className="flex items-center gap-0.5">
            <span className="font-mono text-[10px] text-slate-500 mr-1">
              {filtered.length}/{allChanges.length}
            </span>
            <button
              type="button"
              onClick={() => stepTo(-1)}
              disabled={flatStepList.length === 0}
              className="p-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] disabled:opacity-35 cursor-pointer"
              title="Previous change (Up arrow)"
              aria-label="Previous change"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => stepTo(1)}
              disabled={flatStepList.length === 0}
              className="p-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] disabled:opacity-35 cursor-pointer"
              title="Next change (Down arrow)"
              aria-label="Next change"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] space-y-1.5 text-[10.5px]">
            <div className="grid grid-cols-2 gap-1">
              <select
                value={sectionFilter}
                onChange={(e) =>
                  setSectionFilter(e.target.value as 'all' | ChangeSectionId)
                }
                className="px-1.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
                aria-label="Filter by type"
              >
                <option value="all">All types</option>
                {CHANGE_SECTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shortLabel}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'page' | 'newest' | 'type')
                }
                className="px-1.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
                aria-label="Sort changes"
              >
                <option value="page">Sort: Page</option>
                <option value="newest">Sort: Newest</option>
                <option value="type">Sort: Type</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <select
                value={timeFilter}
                onChange={(e) =>
                  setTimeFilter(e.target.value as 'all' | 'today' | 'lastEdit')
                }
                className="px-1 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
                aria-label="Filter by time"
              >
                <option value="all">Any time</option>
                <option value="today">Today</option>
                <option value="lastEdit">Last edit</option>
              </select>
              <input
                type="number"
                min={1}
                max={numPages}
                value={minPageInput}
                onChange={(e) => setMinPageInput(e.target.value)}
                placeholder="From p."
                className="px-1.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
              />
              <input
                type="number"
                min={1}
                max={numPages}
                value={maxPageInput}
                onChange={(e) => setMaxPageInput(e.target.value)}
                placeholder="To p."
                className="px-1.5 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
              />
            </div>
            {distinctColors.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setColorFilter('all')}
                  className={`px-1.5 py-0.5 rounded border text-[9.5px] cursor-pointer ${
                    colorFilter === 'all'
                      ? 'border-[#D93025] text-[#D93025] font-semibold'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  All colours
                </button>
                {distinctColors.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColorFilter(hex)}
                    style={{backgroundColor: hex}}
                    className={`w-3.5 h-3.5 rounded-full border border-black/25 cursor-pointer ${
                      colorFilter.toLowerCase() === hex.toLowerCase()
                        ? 'ring-2 ring-offset-1 ring-[#D93025]'
                        : ''
                    }`}
                    title={labelForColorHex(hex)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Collapsible, Strictly Separate Change Sections (Windowed for 200+ items) */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-0">
        {groupedSections.length === 0 ? (
          <p className="text-[11px] text-[#5A6578] dark:text-slate-400 text-center py-8 px-3">
            {allChanges.length === 0
              ? 'No changes yet in this working copy. Highlight, annotate, edit text, or bookmark pages to track them here.'
              : 'No changes match your current filter.'}
          </p>
        ) : (
          groupedSections.map(({meta, items}) => {
            const isCollapsed = Boolean(collapsedSections[meta.id]);
            const limit = sectionLimits[meta.id] ?? SECTION_PAGE_SIZE;
            const visibleItems = items.slice(0, limit);

            // Highlights section sub-groups by colour cleanly
            const highlightsByColor =
              meta.id === 'highlights'
                ? Array.from(
                    visibleItems.reduce((map, it) => {
                      const key = (it.color || '#FFE566').toLowerCase();
                      const arr = map.get(key) ?? [];
                      arr.push(it);
                      map.set(key, arr);
                      return map;
                    }, new Map<string, ChangeItem[]>())
                  )
                : null;

            return (
              <section
                key={meta.id}
                data-change-section={meta.id}
                className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] overflow-hidden bg-slate-50/70 dark:bg-[#101622]/70"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedSections((prev) => ({
                      ...prev,
                      [meta.id]: !prev[meta.id],
                    }))
                  }
                  className="w-full px-2 py-1.5 flex items-center justify-between gap-1.5 bg-white dark:bg-[#161E2E] hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0 font-semibold text-[11px] text-[#141B29] dark:text-slate-100">
                    <SectionIcon section={meta.id} />
                    <span className="truncate">{meta.shortLabel}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-1.5 py-0.5 rounded-full bg-[#D93025]/10 text-[#D93025] font-mono text-[9.5px] font-bold">
                      {items.length}
                    </span>
                    {isCollapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                </button>

                {!isCollapsed && (
                  <div className="p-1.5 space-y-1.5">
                    {highlightsByColor
                      ? highlightsByColor.map(([hex, colorItems]) => (
                          <div key={hex} className="space-y-1">
                            <div className="flex items-center gap-1 px-1 text-[9.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-black/20"
                                style={{backgroundColor: hex}}
                              />
                              <span>
                                {labelForColorHex(hex)} ({colorItems.length})
                              </span>
                            </div>
                            {colorItems.map(renderChangeRow)}
                          </div>
                        ))
                      : visibleItems.map(renderChangeRow)}

                    {items.length > limit && (
                      <button
                        type="button"
                        onClick={() =>
                          setSectionLimits((prev) => ({
                            ...prev,
                            [meta.id]: (prev[meta.id] ?? SECTION_PAGE_SIZE) + SECTION_PAGE_SIZE,
                          }))
                        }
                        className="w-full py-1 rounded text-[10.5px] font-medium text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                      >
                        Show more ({items.length - limit} remaining)
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>

      {/* Export Change Summary Footer */}
      <div className="p-2 border-t border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleExportMd}
          disabled={filtered.length === 0}
          className="flex-1 py-1.5 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[10.5px] font-medium inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>Summary MD</span>
        </button>
        <button
          type="button"
          onClick={handleExportPdf}
          disabled={filtered.length === 0}
          className="flex-1 py-1.5 px-2 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white text-[10.5px] font-medium inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>Summary PDF</span>
        </button>
      </div>
    </div>
  );
};
