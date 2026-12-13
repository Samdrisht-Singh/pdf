import {
  CheckCircle2,
  Circle,
  Download,
  FileText,
  Filter,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  collectNotesAndComments,
  exportNotesToMarkdown,
  exportNotesToPdf,
  filterAndSortNotesComments,
  STICKY_COLOR_PRESETS,
  STICKY_NOTE_TYPES,
  type UnifiedNoteCommentItem,
} from '../engines/stickyNotesEngine';
import type {
  NotebookStickyNote,
  PdfAnnotation,
  StickyNoteType,
} from '../types/document';
import {downloadBytes} from '../utils/download';

interface NotesCommentsPanelProps {
  docName: string;
  currentPage: number;
  annotations: PdfAnnotation[];
  notebookStickies: NotebookStickyNote[];
  onJumpToPage: (pageNumber: number) => void;
  onUpdateAnnotation: (id: string, patch: Partial<PdfAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onUpdateNotebookSticky?: (
    id: string,
    patch: Partial<NotebookStickyNote>
  ) => void;
  onDeleteNotebookSticky?: (id: string) => void;
  onCreateStickyNote?: () => void;
  onNotify?: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const NotesCommentsPanel: React.FC<NotesCommentsPanelProps> = ({
  docName,
  currentPage,
  annotations,
  notebookStickies,
  onJumpToPage,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onUpdateNotebookSticky,
  onDeleteNotebookSticky,
  onCreateStickyNote,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | StickyNoteType>('all');
  const [pageFilter, setPageFilter] = useState<'all' | 'current'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'resolved'>(
    'all'
  );
  const [sortBy, setSortBy] = useState<'page' | 'date-desc' | 'date-asc'>(
    'page'
  );
  const [showFilters, setShowFilters] = useState(false);

  const allItems = useMemo(
    () => collectNotesAndComments(annotations, notebookStickies),
    [annotations, notebookStickies]
  );

  const filtered = useMemo(
    () =>
      filterAndSortNotesComments(allItems, {
        search,
        color: colorFilter,
        noteType: typeFilter,
        pageFilter,
        currentPage,
        status: statusFilter,
        sortBy,
      }),
    [
      allItems,
      colorFilter,
      currentPage,
      pageFilter,
      search,
      sortBy,
      statusFilter,
      typeFilter,
    ]
  );

  const openCount = useMemo(
    () => allItems.filter((i) => !i.resolved).length,
    [allItems]
  );

  const handleToggleResolved = (item: UnifiedNoteCommentItem) => {
    const next = !item.resolved;
    if (item.kind === 'notebook-note' && onUpdateNotebookSticky) {
      onUpdateNotebookSticky(item.id, {resolved: next, updatedAt: Date.now()});
    } else {
      onUpdateAnnotation(item.id, {resolved: next, updatedAt: Date.now()});
    }
  };

  const handleDelete = (item: UnifiedNoteCommentItem) => {
    if (item.kind === 'notebook-note' && onDeleteNotebookSticky) {
      onDeleteNotebookSticky(item.id);
    } else if (item.kind === 'pdf-comment') {
      onUpdateAnnotation(item.id, {comment: undefined, updatedAt: Date.now()});
    } else {
      onDeleteAnnotation(item.id);
    }
  };

  const handleExportMd = () => {
    const md = exportNotesToMarkdown(docName, filtered);
    const base = docName.replace(/\.pdf$/i, '') || 'notes';
    downloadBytes(new TextEncoder().encode(md), `${base}-notes.md`, 'text/markdown;charset=utf-8');
    onNotify?.('success', 'Exported notes to Markdown');
  };

  const handleExportPdf = async () => {
    try {
      const bytes = await exportNotesToPdf(docName, filtered);
      const base = docName.replace(/\.pdf$/i, '') || 'notes';
      downloadBytes(bytes, `${base}-notes.pdf`, 'application/pdf');
      onNotify?.('success', 'Exported notes to PDF');
    } catch {
      onNotify?.('error', 'Could not export notes PDF');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header controls: search + new note + export */}
      <div className="p-2.5 border-b border-[#DDE2EA] dark:border-[#283347] space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#141B29] dark:text-slate-100">
            <span>Notes &amp; Comments</span>
            <span className="px-1.5 py-0.5 rounded-full bg-[#D93025]/12 text-[#D93025] font-mono text-[10px]">
              {openCount}/{allItems.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {onCreateStickyNote && (
              <button
                type="button"
                onClick={onCreateStickyNote}
                className="px-1.5 py-1 rounded bg-[#D93025] text-white text-[10px] font-medium inline-flex items-center gap-0.5 cursor-pointer"
                title="Add sticky note on current page"
              >
                <Plus className="w-3 h-3" />
                Note
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`p-1 rounded border text-[10px] cursor-pointer ${
                showFilters
                  ? 'border-[#D93025] text-[#D93025]'
                  : 'border-[#DDE2EA] dark:border-[#283347] text-[#5A6578]'
              }`}
              title="Toggle filters"
            >
              <Filter className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, comments, #tags…"
            className="w-full pl-7 pr-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-xs focus:outline-none focus:border-[#D93025]"
          />
        </div>

        {showFilters && (
          <div className="space-y-1.5 pt-1 text-[10px]">
            <div className="flex flex-wrap items-center gap-1">
              <select
                value={typeFilter}
                onChange={(e) =>
                  setTypeFilter(e.target.value as 'all' | StickyNoteType)
                }
                className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
              >
                <option value="all">All types</option>
                {STICKY_NOTE_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'open' | 'resolved')
                }
                className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
              >
                <option value="all">All status</option>
                <option value="open">Open</option>
                <option value="resolved">Resolved</option>
              </select>
              <select
                value={pageFilter}
                onChange={(e) =>
                  setPageFilter(e.target.value as 'all' | 'current')
                }
                className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
              >
                <option value="all">All pages</option>
                <option value="current">Page {currentPage}</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as 'page' | 'date-desc' | 'date-asc'
                  )
                }
                className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E]"
              >
                <option value="page">Sort: Page</option>
                <option value="date-desc">Sort: Newest</option>
                <option value="date-asc">Sort: Oldest</option>
              </select>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setColorFilter('all')}
                className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                  colorFilter === 'all'
                    ? 'border-[#D93025] font-semibold'
                    : 'border-[#DDE2EA] dark:border-[#283347]'
                }`}
              >
                All colours
              </button>
              {STICKY_COLOR_PRESETS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColorFilter(c.bg)}
                  style={{backgroundColor: c.bg}}
                  className={`w-3.5 h-3.5 rounded-full border border-black/25 cursor-pointer ${
                    colorFilter.toLowerCase() === c.bg.toLowerCase()
                      ? 'ring-2 ring-[#D93025]'
                      : ''
                  }`}
                  title={c.label}
                />
              ))}
            </div>
          </div>
        )}

        {/* Export bar */}
        {allItems.length > 0 && (
          <div className="flex items-center gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={handleExportMd}
              className="flex-1 py-1 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[10px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <FileText className="w-3 h-3" />
              Export MD
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="flex-1 py-1 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[10px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Export PDF
            </button>
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filtered.length === 0 ? (
          <p className="text-xs text-[#5A6578] dark:text-slate-400 text-center py-6 px-2">
            {allItems.length === 0
              ? 'No sticky notes or comments yet. Add a sticky note or comment on any highlight.'
              : 'No matching notes or comments for the current filter.'}
          </p>
        ) : (
          filtered.map((item) => (
            <div
              key={`${item.kind}-${item.id}`}
              onClick={() => onJumpToPage(item.pageNumber)}
              className={`rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-2 text-xs cursor-pointer hover:border-[#D93025] transition-colors space-y-1 ${
                item.resolved ? 'opacity-65' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleResolved(item);
                    }}
                    className="shrink-0 text-[#5A6578] hover:text-[#16A34A] cursor-pointer"
                    title={item.resolved ? 'Mark open' : 'Mark resolved'}
                    aria-label="Toggle resolved"
                  >
                    {item.resolved ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                    ) : (
                      <Circle className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                    style={{backgroundColor: item.color}}
                  />
                  <span className="font-bold text-[#141B29] dark:text-slate-100 truncate">
                    {item.title}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono text-[10px] text-[#5A6578] dark:text-slate-400">
                    p.{item.pageNumber}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item);
                    }}
                    className="p-0.5 text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {item.selectedText && (
                <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400 bg-slate-100/80 dark:bg-slate-800/70 rounded px-1.5 py-0.5 line-clamp-2 italic">
                  “{item.selectedText}”
                </p>
              )}

              {item.body && (
                <p className="text-[11px] text-[#141B29] dark:text-slate-200 line-clamp-3 whitespace-pre-wrap">
                  {item.body}
                </p>
              )}

              <div className="flex items-center justify-between gap-1 text-[9.5px] text-slate-400 pt-0.5">
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="uppercase tracking-wide font-medium">
                    {item.noteType}
                  </span>
                  {item.tags.map((t) => (
                    <span
                      key={t}
                      className="px-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
                <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
