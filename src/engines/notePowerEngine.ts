export type StickyFlagMeaning = 'important' | 'doubt' | 'revise' | 'exam';

export interface StickyFlagMeta {
  id: StickyFlagMeaning;
  label: string;
  color: string;
  softBg: string;
}

export const STICKY_FLAG_MEANINGS: StickyFlagMeta[] = [
  {id: 'important', label: 'Important', color: '#D93025', softBg: '#FEE2E2'},
  {id: 'doubt', label: 'Doubt', color: '#DB2777', softBg: '#FCE7F3'},
  {id: 'revise', label: 'Revise', color: '#D97706', softBg: '#FEF3C7'},
  {id: 'exam', label: 'Exam', color: '#7C3AED', softBg: '#EDE9FE'},
];

export type DoodleBorderStyle =
  | 'none'
  | 'hand-drawn'
  | 'notebook-dots'
  | 'corners'
  | 'wavy';

export interface NotebookStickerDef {
  id: string;
  label: string;
  symbol: string;
  color: string;
}

export const NOTEBOOK_STICKERS: NotebookStickerDef[] = [
  {id: 'star', label: 'Key Star', symbol: '★', color: '#D97706'},
  {id: 'idea', label: 'Idea', symbol: '✦', color: '#EAB308'},
  {id: 'target', label: 'Exam Target', symbol: '◎', color: '#D93025'},
  {id: 'check', label: 'Done', symbol: '✓', color: '#16A34A'},
  {id: 'formula', label: 'Formula', symbol: '∑', color: '#2563EB'},
  {id: 'warning', label: 'Trap / Alert', symbol: '▲', color: '#EA580C'},
  {id: 'heart', label: 'Favourite', symbol: '♥', color: '#DB2777'},
  {id: 'book', label: 'Read Again', symbol: '§', color: '#7C3AED'},
];

export interface WashiTapeDef {
  id: string;
  label: string;
  bgCss: string;
  borderColor: string;
}

export const WASHI_TAPES: WashiTapeDef[] = [
  {
    id: 'amber-stripe',
    label: 'Warm Stripe',
    bgCss: 'repeating-linear-gradient(45deg, #FEF3C7, #FEF3C7 6px, #FDE68A 6px, #FDE68A 12px)',
    borderColor: '#F59E0B',
  },
  {
    id: 'sage-grid',
    label: 'Sage Mint',
    bgCss: 'repeating-linear-gradient(90deg, #DCFCE7, #DCFCE7 8px, #BBF7D0 8px, #BBF7D0 16px)',
    borderColor: '#16A34A',
  },
  {
    id: 'berry-dots',
    label: 'Rose Confetti',
    bgCss: 'radial-gradient(#F472B6 1.5px, #FCE7F3 1.5px)',
    borderColor: '#DB2777',
  },
  {
    id: 'sky-diagonal',
    label: 'Sky Notebook',
    bgCss: 'repeating-linear-gradient(-45deg, #DBEAFE, #DBEAFE 6px, #BFDBFE 6px, #BFDBFE 12px)',
    borderColor: '#2563EB',
  },
  {
    id: 'lavender-soft',
    label: 'Lavender Tape',
    bgCss: 'repeating-linear-gradient(45deg, #EDE9FE, #EDE9FE 7px, #DDD6FE 7px, #DDD6FE 14px)',
    borderColor: '#7C3AED',
  },
  {
    id: 'kraft-paper',
    label: 'Kraft Paper',
    bgCss: 'linear-gradient(90deg, #E7D5B8, #DFC7A2)',
    borderColor: '#B45309',
  },
];

export interface LinkedNoteItem {
  id: string;
  docKey: string;
  title: string;
  body: string;
  pageNumber?: number;
  tags: string[];
  linkedNoteIds: string[];
  linkedPages: number[];
  createdAt: number;
  updatedAt: number;
}

export interface LocalVoiceNote {
  id: string;
  docKey: string;
  pageNumber: number;
  title: string;
  durationSec: number;
  audioDataUrl: string;
  tags: string[];
  createdAt: number;
}

export interface PageStickerPlacement {
  id: string;
  pageNumber: number;
  kind: 'sticker' | 'washi' | 'flag';
  itemId: string; // sticker id, washi id, or flag meaning
  label?: string;
  createdAt: number;
}

export interface NotebookCoverConfig {
  enabled: boolean;
  subject: string;
  studentName: string;
  subtitle: string;
  accentColor: string;
  pattern: 'ruled' | 'grid' | 'dots' | 'classic';
}

export interface NotebookFeelSettings {
  pageTurnAnimation: boolean;
  penSound: boolean;
  paperRustleSound: boolean;
  doodleBorder: DoodleBorderStyle;
}

export interface NotePowerDocData {
  cover: NotebookCoverConfig;
  placements: PageStickerPlacement[];
}

export interface NotePowerStore {
  notes: LinkedNoteItem[];
  voiceNotes: LocalVoiceNote[];
  byDoc: Record<string, NotePowerDocData>;
  feel: NotebookFeelSettings;
}

export const DEFAULT_COVER_CONFIG: NotebookCoverConfig = {
  enabled: false,
  subject: '',
  studentName: '',
  subtitle: 'Study Notebook',
  accentColor: '#D93025',
  pattern: 'ruled',
};

export const DEFAULT_FEEL_SETTINGS: NotebookFeelSettings = {
  pageTurnAnimation: false,
  penSound: false,
  paperRustleSound: false,
  doodleBorder: 'none',
};

export const DEFAULT_NOTE_POWER_STORE: NotePowerStore = {
  notes: [],
  voiceNotes: [],
  byDoc: {},
  feel: {...DEFAULT_FEEL_SETTINGS},
};

const STORAGE_KEY = 'ff_note_power_v1';

export function loadNotePowerStore(): NotePowerStore {
  try {
    if (typeof localStorage === 'undefined') return {...DEFAULT_NOTE_POWER_STORE};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_NOTE_POWER_STORE};
    const parsed = JSON.parse(raw) as Partial<NotePowerStore>;
    return {
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      voiceNotes: Array.isArray(parsed.voiceNotes)
        ? parsed.voiceNotes.slice(0, 30)
        : [],
      byDoc: parsed.byDoc && typeof parsed.byDoc === 'object' ? parsed.byDoc : {},
      feel: {
        ...DEFAULT_FEEL_SETTINGS,
        ...(parsed.feel ?? {}),
      },
    };
  } catch {
    return {...DEFAULT_NOTE_POWER_STORE};
  }
}

export function saveNotePowerStore(next: NotePowerStore): NotePowerStore {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage quota errors
  }
  return next;
}

/**
 * Parses inline wiki-style links `[[p.12]]`, `[[page 5]]` and `#tags` from note body.
 */
export function parseNoteLinksAndTags(body: string): {
  tags: string[];
  linkedPages: number[];
} {
  const tagSet = new Set<string>();
  const pageSet = new Set<number>();

  const tagMatches = body.match(/#([A-Za-z0-9_-]{2,28})/g) ?? [];
  for (const t of tagMatches) tagSet.add(t.slice(1).toLowerCase());

  const pageMatches = body.matchAll(/\[\[(?:p\.?\s*|page\s+)(\d{1,4})\]\]/gi);
  for (const m of pageMatches) {
    const p = Number(m[1]);
    if (Number.isFinite(p) && p >= 1) pageSet.add(p);
  }

  return {
    tags: Array.from(tagSet),
    linkedPages: Array.from(pageSet).sort((a, b) => a - b),
  };
}

export function upsertLinkedNote(
  store: NotePowerStore,
  input: {
    id?: string;
    docKey: string;
    title: string;
    body: string;
    pageNumber?: number;
    extraTags?: string[];
    linkedNoteIds?: string[];
  }
): NotePowerStore {
  const now = Date.now();
  const parsed = parseNoteLinksAndTags(`${input.title} ${input.body}`);
  const mergedTags = Array.from(
    new Set([
      ...parsed.tags,
      ...(input.extraTags ?? [])
        .map((t) => t.trim().replace(/^#/, '').toLowerCase())
        .filter(Boolean),
    ])
  );

  if (input.id) {
    return saveNotePowerStore({
      ...store,
      notes: store.notes.map((n) =>
        n.id === input.id
          ? {
              ...n,
              title: input.title.trim() || 'Untitled note',
              body: input.body,
              pageNumber: input.pageNumber ?? n.pageNumber,
              tags: mergedTags,
              linkedPages: parsed.linkedPages,
              linkedNoteIds: input.linkedNoteIds ?? n.linkedNoteIds,
              updatedAt: now,
            }
          : n
      ),
    });
  }

  const created: LinkedNoteItem = {
    id: `ln-${now}-${Math.random().toString(36).slice(2, 6)}`,
    docKey: input.docKey,
    title: input.title.trim() || 'Untitled note',
    body: input.body,
    pageNumber: input.pageNumber,
    tags: mergedTags,
    linkedPages: parsed.linkedPages,
    linkedNoteIds: input.linkedNoteIds ?? [],
    createdAt: now,
    updatedAt: now,
  };

  return saveNotePowerStore({
    ...store,
    notes: [created, ...store.notes],
  });
}

export function searchLinkedNotes(
  notes: LinkedNoteItem[],
  query: string,
  tagFilter: string = ''
): LinkedNoteItem[] {
  const q = query.trim().toLowerCase();
  const tf = tagFilter.trim().toLowerCase();
  return notes.filter((n) => {
    if (tf && !n.tags.includes(tf)) return false;
    if (!q) return true;
    const hay = `${n.title} ${n.body} ${n.tags.join(' ')} p.${n.pageNumber ?? ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function addPagePlacement(
  store: NotePowerStore,
  docKey: string,
  placement: Omit<PageStickerPlacement, 'id' | 'createdAt'>
): NotePowerStore {
  const curDoc: NotePowerDocData = store.byDoc[docKey] ?? {
    cover: {...DEFAULT_COVER_CONFIG},
    placements: [],
  };
  const nextPlacement: PageStickerPlacement = {
    ...placement,
    id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    createdAt: Date.now(),
  };
  return saveNotePowerStore({
    ...store,
    byDoc: {
      ...store.byDoc,
      [docKey]: {
        ...curDoc,
        placements: [...curDoc.placements, nextPlacement],
      },
    },
  });
}

export function removePagePlacement(
  store: NotePowerStore,
  docKey: string,
  placementId: string
): NotePowerStore {
  const curDoc = store.byDoc[docKey];
  if (!curDoc) return store;
  return saveNotePowerStore({
    ...store,
    byDoc: {
      ...store.byDoc,
      [docKey]: {
        ...curDoc,
        placements: curDoc.placements.filter((p) => p.id !== placementId),
      },
    },
  });
}

export function updateDocCover(
  store: NotePowerStore,
  docKey: string,
  patch: Partial<NotebookCoverConfig>
): NotePowerStore {
  const curDoc: NotePowerDocData = store.byDoc[docKey] ?? {
    cover: {...DEFAULT_COVER_CONFIG},
    placements: [],
  };
  return saveNotePowerStore({
    ...store,
    byDoc: {
      ...store.byDoc,
      [docKey]: {
        ...curDoc,
        cover: {...curDoc.cover, ...patch},
      },
    },
  });
}

export interface TocHeadingEntry {
  title: string;
  pageNumber: number;
  level: 1 | 2;
}

export interface KeywordIndexEntry {
  term: string;
  pages: number[];
  count: number;
}

/**
 * Builds an offline Table of Contents and alphabetical Keyword Index from per-page plain text.
 */
export function buildTocAndKeywordIndex(
  pages: {pageNumber: number; text: string}[]
): {toc: TocHeadingEntry[]; keywords: KeywordIndexEntry[]} {
  const toc: TocHeadingEntry[] = [];
  const seenToc = new Set<string>();
  const termPages = new Map<string, {pages: Set<number>; count: number}>();

  const stopWords = new Set([
    'about', 'above', 'after', 'again', 'against', 'almost', 'alone', 'along',
    'already', 'also', 'although', 'always', 'among', 'another', 'around', 'because',
    'before', 'being', 'below', 'between', 'could', 'doing', 'during', 'either',
    'every', 'first', 'found', 'further', 'given', 'great', 'having', 'however',
    'important', 'including', 'instead', 'large', 'later', 'least', 'little', 'might',
    'never', 'often', 'other', 'others', 'pages', 'place', 'point', 'possible',
    'present', 'right', 'second', 'several', 'should', 'since', 'small', 'still',
    'study', 'their', 'there', 'these', 'thing', 'things', 'think', 'those',
    'through', 'under', 'using', 'value', 'values', 'where', 'which', 'while',
    'within', 'without', 'would', 'write', 'example', 'chapter', 'section', 'figure',
  ]);

  for (const {pageNumber, text} of pages) {
    const lines = text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 3);

    for (const ln of lines) {
      if (
        ln.length <= 74 &&
        !/[.!?]$/.test(ln) &&
        (/^(?:chapter|unit|part|lesson|module|\d+(?:\.\d+)?\.?)\s+\S+/i.test(ln) ||
          (ln === ln.toUpperCase() && /[A-Z]{3}/.test(ln) && ln.length <= 54))
      ) {
        const key = `${pageNumber}:${ln.toLowerCase()}`;
        if (!seenToc.has(key)) {
          seenToc.add(key);
          const isMajor = /^(?:chapter|unit|part|\d+\.?\s)/i.test(ln);
          toc.push({
            title: ln,
            pageNumber,
            level: isMajor ? 1 : 2,
          });
        }
      }
    }

    const words = text.match(/\b[A-Za-z]{5,24}\b/g) ?? [];
    for (const rawWord of words) {
      const w = rawWord.toLowerCase();
      if (stopWords.has(w)) continue;
      const entry = termPages.get(w) ?? {pages: new Set<number>(), count: 0};
      entry.pages.add(pageNumber);
      entry.count++;
      termPages.set(w, entry);
    }
  }

  const keywords: KeywordIndexEntry[] = Array.from(termPages.entries())
    .filter(([, v]) => v.count >= 2)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 48)
    .map(([term, v]) => ({
      term: term[0].toUpperCase() + term.slice(1),
      pages: Array.from(v.pages).sort((a, b) => a - b),
      count: v.count,
    }))
    .sort((a, b) => a.term.localeCompare(b.term));

  return {toc: toc.slice(0, 80), keywords};
}

/**
 * Synthesizes subtle, quiet optional tactile sounds via Web Audio API (no external MP3s).
 */
export function playSubtleTactileSound(kind: 'paper-rustle' | 'pen-tick'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const dur = kind === 'paper-rustle' ? 0.16 : 0.045;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * (kind === 'paper-rustle' ? 0.09 : 0.05);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = kind === 'paper-rustle' ? 1900 : 2800;
    filter.Q.value = kind === 'paper-rustle' ? 1.2 : 2.5;
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    src.onended = () => {
      void ctx.close().catch(() => undefined);
    };
  } catch {
    // ignore audio autoplay restrictions
  }
}
