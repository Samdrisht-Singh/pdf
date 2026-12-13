import {
  Bookmark,
  Download,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  BOOKMARK_CATEGORIES,
  BOOKMARK_RIBBON_COLORS,
  DEFAULT_BOOKMARK_COLOR,
  exportBookmarksToMarkdown,
  filterAndSortBookmarks,
} from '../engines/notebookBookmarksEngine';
import type {BookmarkCategory, NotebookBookmark} from '../types/document';
import {downloadBytes} from '../utils/download';

interface BookmarksPanelProps {
  docName: string;
  currentPage: number;
  bookmarkItems: NotebookBookmark[];
  onJumpToPage: (pageNumber: number) => void;
  onUpsertBookmark: (input: {
    pageNumber: number;
    title: string;
    color: string;
    category: BookmarkCategory;
    note?: string;
    starred?: boolean;
  }) => void;
  onRemoveBookmark: (pageNumber: number) => void;
  onNotify?: (
    tone: 'success' | 'info' | 'error',
    title: string,
    detail?: string
  ) => void;
}

export const BookmarksPanel: React.FC<BookmarksPanelProps> = ({
  docName,
  currentPage,
  bookmarkItems,
  onJumpToPage,
  onUpsertBookmark,
  onRemoveBookmark,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | BookmarkCategory>('all');
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [sortBy, setSortBy] = useState<'page' | 'newest' | 'color'>('page');

  const [editorPage, setEditorPage] = useState<number | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftColor, setDraftColor] = useState(DEFAULT_BOOKMARK_COLOR);
  const [draftCategory, setDraftCategory] = useState<BookmarkCategory>('important');
  const [draftNote, setDraftNote] = useState('');

  const currentBookmark = useMemo(
    () => bookmarkItems.find((b) => b.pageNumber === currentPage) ?? null,
    [bookmarkItems, currentPage]
  );

  const visibleBookmarks = useMemo(
    () =>
      filterAndSortBookmarks(bookmarkItems, {
        search,
        category: categoryFilter,
        color: 'all',
        onlyStarred,
        sortBy,
      }),
    [bookmarkItems, search, categoryFilter, onlyStarred, sortBy]
  );

  const openEditorForPage = (pageNum: number) => {
    const existing = bookmarkItems.find((b) => b.pageNumber === pageNum);
    setEditorPage(pageNum);
    setDraftTitle(existing?.title ?? `Page ${pageNum}`);
    setDraftColor(existing?.color ?? DEFAULT_BOOKMARK_COLOR);
    setDraftCategory(existing?.category ?? 'important');
    setDraftNote(existing?.note ?? '');
  };

  const handleSaveEditor = () => {
    if (editorPage === null) return;
    onUpsertBookmark({
      pageNumber: editorPage,
      title: draftTitle.trim() || `Page ${editorPage}`,
      color: draftColor,
      category: draftCategory,
      note: draftNote.trim() || undefined,
    });
    setEditorPage(null);
  };

  const handleExportMd = () => {
    if (bookmarkItems.length === 0) {
      onNotify?.('info', 'No bookmarks to export');
      return;
    }
    const md = exportBookmarksToMarkdown(docName, bookmarkItems);
    const bytes = new TextEncoder().encode(md);
    const base = docName.replace(/\.pdf$/i, '');
    downloadBytes(bytes, `${base}-bookmarks.md`, 'text/markdown;charset=utf-8');
    onNotify?.('success', 'Exported Bookmarks TOC (.md)');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden text-xs">
      {/* Top Action: Quick Bookmark Current Page */}
      <div className="p-2.5 border-b border-[#E2E8F0] dark:border-[#243044] space-y-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEditorForPage(currentPage)}
            className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white py-1.5 px-2.5 text-xs font-medium transition-colors cursor-pointer"
          >
            {currentBookmark ? (
              <>
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit p.{currentPage} Ribbon</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Bookmark Page {currentPage}</span>
              </>
            )}
          </button>
          {bookmarkItems.length > 0 && (
            <button
              type="button"
              onClick={handleExportMd}
              className="p-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300 hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
              title="Export Bookmarks Table of Contents (.md)"
              aria-label="Export Bookmarks to Markdown"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Inline Notebook Ribbon Editor */}
        {editorPage !== null && (
          <div className="rounded-lg border border-[#DDE2EA] dark:border-[#2A374E] bg-white dark:bg-[#18202F] p-2.5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#141B29] dark:text-slate-100">
                Ribbon Tab — Page {editorPage}
              </span>
              <button
                type="button"
                onClick={() => setEditorPage(null)}
                className="p-0.5 text-[#5A6578] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                aria-label="Close bookmark editor"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Bookmark title (e.g. Ch. 3 Formulas)"
              className="w-full h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#2A374E] bg-slate-50 dark:bg-[#0F141E] text-xs text-[#141B29] dark:text-slate-100 outline-none focus:border-[#D93025]"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveEditor();
              }}
              autoFocus
            />

            {/* Ribbon Colour Swatches */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {BOOKMARK_RIBBON_COLORS.map((rc) => (
                <button
                  key={rc.id}
                  type="button"
                  onClick={() => setDraftColor(rc.hex)}
                  style={{backgroundColor: rc.hex}}
                  className={`w-5 h-5 rounded-full border border-black/15 cursor-pointer transition-transform ${
                    draftColor.toLowerCase() === rc.hex.toLowerCase()
                      ? 'ring-2 ring-offset-1 ring-[#141B29] dark:ring-white dark:ring-offset-[#18202F] scale-110'
                      : 'hover:scale-110'
                  }`}
                  title={rc.label}
                  aria-label={`Ribbon colour ${rc.label}`}
                />
              ))}
            </div>

            {/* Category Chips */}
            <div className="flex flex-wrap gap-1">
              {BOOKMARK_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setDraftCategory(cat.id);
                    setDraftColor(cat.defaultColor);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium border cursor-pointer transition-colors ${
                    draftCategory === cat.id
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                      : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <textarea
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="Optional short note…"
              rows={2}
              className="w-full px-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#2A374E] bg-slate-50 dark:bg-[#0F141E] text-[11px] text-[#141B29] dark:text-slate-100 outline-none focus:border-[#D93025] resize-none"
            />

            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditorPage(null)}
                className="px-2 py-1 rounded text-[11px] text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEditor}
                className="px-2.5 py-1 rounded bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-medium cursor-pointer"
              >
                Save Ribbon
              </button>
            </div>
          </div>
        )}

        {/* Search & Filter Row */}
        {bookmarkItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#5A6578] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bookmarks…"
                className="w-full h-7 pl-7 pr-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[11px] text-[#141B29] dark:text-slate-100 outline-none focus:border-[#D93025]"
              />
            </div>
            <div className="flex items-center justify-between gap-1">
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'all' | BookmarkCategory)
                }
                className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[10.5px] text-[#141B29] dark:text-slate-200 outline-none"
                aria-label="Filter bookmarks by category"
              >
                <option value="all">All tags</option>
                {BOOKMARK_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setOnlyStarred((v) => !v)}
                className={`h-6 px-1.5 rounded border text-[10.5px] inline-flex items-center gap-0.5 cursor-pointer ${
                  onlyStarred
                    ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                    : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[#5A6578] dark:text-slate-300'
                }`}
                title="Show starred bookmarks only"
              >
                <Star className="w-3 h-3" />
              </button>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'page' | 'newest' | 'color')
                }
                className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[10.5px] text-[#141B29] dark:text-slate-200 outline-none"
                aria-label="Sort bookmarks"
              >
                <option value="page">Page</option>
                <option value="newest">Newest</option>
                <option value="color">Colour</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Notebook Ribbon List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {bookmarkItems.length === 0 ? (
          <div className="text-center py-8 px-3 space-y-2">
            <Bookmark className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs text-[#5A6578] dark:text-slate-400">
              No notebook bookmarks yet. Add coloured ribbon tabs to mark chapters, formulas, or exam pages.
            </p>
          </div>
        ) : visibleBookmarks.length === 0 ? (
          <p className="text-xs text-[#5A6578] dark:text-slate-400 text-center py-6">
            No bookmarks match your filter.
          </p>
        ) : (
          visibleBookmarks.map((bm) => {
            const active = bm.pageNumber === currentPage;
            const catLabel =
              BOOKMARK_CATEGORIES.find((c) => c.id === bm.category)?.label ??
              bm.category;
            return (
              <div
                key={bm.id}
                className={`group rounded-lg border transition-all overflow-hidden flex ${
                  active
                    ? 'border-[#D93025]/60 bg-white dark:bg-[#1A2436] shadow-xs'
                    : 'border-[#E2E8F0] dark:border-[#243044] bg-white/80 dark:bg-[#151D2B] hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                {/* Coloured Notebook Ribbon Edge */}
                <div
                  className="w-1.5 shrink-0"
                  style={{backgroundColor: bm.color}}
                />
                <div className="flex-1 min-w-0 p-2 space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onJumpToPage(bm.pageNumber)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold text-white shrink-0"
                          style={{backgroundColor: bm.color}}
                        >
                          p.{bm.pageNumber}
                        </span>
                        <span className="font-semibold text-[#141B29] dark:text-slate-100 truncate">
                          {bm.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[#5A6578] dark:text-slate-300">
                          {catLabel}
                        </span>
                        {bm.note && (
                          <span className="text-[10.5px] text-[#5A6578] dark:text-slate-400 truncate">
                            {bm.note}
                          </span>
                        )}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpsertBookmark({
                            pageNumber: bm.pageNumber,
                            title: bm.title,
                            color: bm.color,
                            category: bm.category,
                            note: bm.note,
                            starred: !bm.starred,
                          })
                        }
                        className={`p-1 rounded cursor-pointer ${
                          bm.starred
                            ? 'text-amber-500'
                            : 'text-slate-400 hover:text-amber-500'
                        }`}
                        title={bm.starred ? 'Unstar' : 'Star bookmark'}
                        aria-label={bm.starred ? 'Unstar' : 'Star bookmark'}
                      >
                        <Star
                          className="w-3 h-3"
                          fill={bm.starred ? 'currentColor' : 'none'}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditorForPage(bm.pageNumber)}
                        className="p-1 rounded text-slate-400 hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                        title="Edit bookmark"
                        aria-label="Edit bookmark"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(bm.pageNumber)}
                        className="p-1 rounded text-slate-400 hover:text-[#DC2626] cursor-pointer"
                        title="Remove bookmark"
                        aria-label="Remove bookmark"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
