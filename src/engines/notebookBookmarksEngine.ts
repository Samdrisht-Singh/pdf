import type {BookmarkCategory, NotebookBookmark} from '../types/document';

export interface BookmarkRibbonColor {
  id: string;
  label: string;
  hex: string;
  softBg: string;
  textHex: string;
}

export const BOOKMARK_RIBBON_COLORS: BookmarkRibbonColor[] = [
  {id: 'crimson', label: 'Crimson Red', hex: '#D93025', softBg: '#FEE2E2', textHex: '#991B1B'},
  {id: 'amber', label: 'Amber Gold', hex: '#D97706', softBg: '#FEF3C7', textHex: '#92400E'},
  {id: 'emerald', label: 'Emerald', hex: '#16A34A', softBg: '#DCFCE7', textHex: '#166534'},
  {id: 'royal', label: 'Royal Blue', hex: '#2563EB', softBg: '#DBEAFE', textHex: '#1E40AF'},
  {id: 'violet', label: 'Violet', hex: '#7C3AED', softBg: '#EDE9FE', textHex: '#5B21B6'},
  {id: 'rose', label: 'Berry Pink', hex: '#DB2777', softBg: '#FCE7F3', textHex: '#9D174D'},
  {id: 'teal', label: 'Teal', hex: '#0D9488', softBg: '#CCFBF1', textHex: '#115E59'},
  {id: 'slate', label: 'Ink Slate', hex: '#475569', softBg: '#E2E8F0', textHex: '#1E293B'},
];

export const DEFAULT_BOOKMARK_COLOR = BOOKMARK_RIBBON_COLORS[0].hex;

export interface BookmarkCategoryMeta {
  id: BookmarkCategory;
  label: string;
  defaultColor: string;
}

export const BOOKMARK_CATEGORIES: BookmarkCategoryMeta[] = [
  {id: 'important', label: 'Important', defaultColor: '#D93025'},
  {id: 'revise', label: 'Revise', defaultColor: '#D97706'},
  {id: 'formula', label: 'Formula', defaultColor: '#16A34A'},
  {id: 'chapter', label: 'Chapter', defaultColor: '#2563EB'},
  {id: 'exam', label: 'Exam', defaultColor: '#7C3AED'},
  {id: 'doubt', label: 'Doubt', defaultColor: '#DB2777'},
  {id: 'custom', label: 'General', defaultColor: '#0D9488'},
];

const STORAGE_PREFIX = 'ff_nb_bookmarks_v1::';

export function loadDocBookmarkItems(docKey: string): NotebookBookmark[] {
  if (!docKey) return [];
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${docKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is NotebookBookmark =>
        Boolean(b && typeof b.id === 'string' && typeof b.pageNumber === 'number')
    );
  } catch {
    return [];
  }
}

export function saveDocBookmarkItems(
  docKey: string,
  items: NotebookBookmark[]
): void {
  if (!docKey) return;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${STORAGE_PREFIX}${docKey}`, JSON.stringify(items));
    }
  } catch {
    // ignore quota errors
  }
}

/**
 * Reconciles legacy `bookmarks: number[]` with rich `NotebookBookmark[]`
 * so both always stay 100% in sync without losing titles, notes, or colours.
 */
export function reconcileBookmarkItems(
  pageNumbers: number[],
  existing?: NotebookBookmark[]
): NotebookBookmark[] {
  const byPage = new Map<number, NotebookBookmark>();
  const now = Date.now();
  for (const item of existing ?? []) {
    if (item.pageNumber >= 1) {
      byPage.set(item.pageNumber, item);
    }
  }
  const uniquePages = Array.from(
    new Set(pageNumbers.filter((p) => Number.isFinite(p) && p >= 1))
  ).sort((a, b) => a - b);

  return uniquePages.map((pageNumber) => {
    const found = byPage.get(pageNumber);
    if (found) return found;
    return {
      id: `bm-p${pageNumber}-${now}`,
      pageNumber,
      title: `Page ${pageNumber}`,
      color: DEFAULT_BOOKMARK_COLOR,
      category: 'important',
      createdAt: now,
      updatedAt: now,
    };
  });
}

export function extractBookmarkPageNumbers(items: NotebookBookmark[]): number[] {
  return Array.from(
    new Set(items.map((b) => b.pageNumber).filter((p) => p >= 1))
  ).sort((a, b) => a - b);
}

export function upsertNotebookBookmark(
  items: NotebookBookmark[],
  input: {
    pageNumber: number;
    title?: string;
    color?: string;
    category?: BookmarkCategory;
    note?: string;
    starred?: boolean;
  }
): NotebookBookmark[] {
  const now = Date.now();
  const existing = items.find((b) => b.pageNumber === input.pageNumber);
  if (existing) {
    return items.map((b) =>
      b.pageNumber === input.pageNumber
        ? {
            ...b,
            title: (input.title ?? b.title).trim() || `Page ${input.pageNumber}`,
            color: input.color ?? b.color,
            category: input.category ?? b.category,
            note: input.note !== undefined ? input.note.trim() || undefined : b.note,
            starred: input.starred !== undefined ? input.starred : b.starred,
            updatedAt: now,
          }
        : b
    );
  }
  const cat = input.category ?? 'important';
  const catMeta = BOOKMARK_CATEGORIES.find((c) => c.id === cat);
  const created: NotebookBookmark = {
    id: `bm-${input.pageNumber}-${now}-${Math.random().toString(36).slice(2, 5)}`,
    pageNumber: input.pageNumber,
    title: (input.title || '').trim() || `Page ${input.pageNumber}`,
    color: input.color || catMeta?.defaultColor || DEFAULT_BOOKMARK_COLOR,
    category: cat,
    note: input.note?.trim() || undefined,
    starred: Boolean(input.starred),
    createdAt: now,
    updatedAt: now,
  };
  return [...items, created].sort((a, b) => a.pageNumber - b.pageNumber);
}

export function removeNotebookBookmark(
  items: NotebookBookmark[],
  pageNumber: number
): NotebookBookmark[] {
  return items.filter((b) => b.pageNumber !== pageNumber);
}

export interface BookmarkFilterOptions {
  search: string;
  category: 'all' | BookmarkCategory;
  color: 'all' | string;
  onlyStarred: boolean;
  sortBy: 'page' | 'newest' | 'color';
}

export function filterAndSortBookmarks(
  items: NotebookBookmark[],
  opts: BookmarkFilterOptions
): NotebookBookmark[] {
  const q = opts.search.trim().toLowerCase();
  const filtered = items.filter((bm) => {
    if (opts.onlyStarred && !bm.starred) return false;
    if (opts.category !== 'all' && bm.category !== opts.category) return false;
    if (
      opts.color !== 'all' &&
      bm.color.toLowerCase() !== opts.color.toLowerCase()
    ) {
      return false;
    }
    if (q) {
      const hay = `${bm.title} ${bm.note ?? ''} ${bm.category} page ${bm.pageNumber} p.${bm.pageNumber}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (opts.sortBy === 'newest') {
    sorted.sort((a, b) => b.updatedAt - a.updatedAt);
  } else if (opts.sortBy === 'color') {
    sorted.sort((a, b) => {
      const cmp = a.color.localeCompare(b.color);
      return cmp !== 0 ? cmp : a.pageNumber - b.pageNumber;
    });
  } else {
    sorted.sort((a, b) => a.pageNumber - b.pageNumber);
  }
  return sorted;
}

export function exportBookmarksToMarkdown(
  docName: string,
  items: NotebookBookmark[]
): string {
  const sorted = [...items].sort((a, b) => a.pageNumber - b.pageNumber);
  const lines: string[] = [
    `# Bookmarks — ${docName}`,
    '',
    `Exported ${new Date().toLocaleString()} · ${sorted.length} bookmark${sorted.length === 1 ? '' : 's'}`,
    '',
  ];
  for (const bm of sorted) {
    const catLabel =
      BOOKMARK_CATEGORIES.find((c) => c.id === bm.category)?.label ?? bm.category;
    const star = bm.starred ? '★ ' : '';
    lines.push(`- **p.${bm.pageNumber}** — ${star}${bm.title} _(${catLabel})_`);
    if (bm.note) {
      lines.push(`  > ${bm.note}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}
