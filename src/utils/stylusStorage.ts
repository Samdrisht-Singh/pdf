import type {
  NotebookInkStroke,
  StylusSettings,
  StylusStroke,
  StylusTool,
} from '../types/document';
import {sanitizeHexColor} from './notebookTheme';

const STYLUS_SETTINGS_KEY = 'folioforge_stylus_settings_v1';
const STYLUS_DOC_PREFIX = 'folioforge_stylus_ink_v1::';

export const DEFAULT_STYLUS_SETTINGS: StylusSettings = {
  tool: 'pen',
  color: '#141b29',
  highlighterColor: '#fde047',
  width: 2.8,
  highlighterWidth: 18,
  eraserRadius: 16,
  palmRejection: true,
  fingerDraws: false,
  shapeStraighten: true,
  autoActivateOnPen: false,
};

const VALID_STYLUS_TOOLS: StylusTool[] = [
  'pen',
  'pencil',
  'highlighter',
  'eraser-stroke',
  'eraser-area',
  'lasso',
  'laser',
];

function safeStorageGet(key: string): string | null {
  try {
    const store =
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage
        : typeof globalThis !== 'undefined'
          ? (globalThis as {localStorage?: Storage}).localStorage
          : undefined;
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    const store =
      typeof window !== 'undefined' && window.localStorage
        ? window.localStorage
        : typeof globalThis !== 'undefined'
          ? (globalThis as {localStorage?: Storage}).localStorage
          : undefined;
    if (store) store.setItem(key, value);
  } catch {
    // Ignore quota / private-browsing storage errors
  }
}

export function sanitizeStylusSettings(
  raw: Partial<StylusSettings> | null | undefined
): StylusSettings {
  const src = raw ?? {};
  return {
    tool: VALID_STYLUS_TOOLS.includes(src.tool as StylusTool)
      ? (src.tool as StylusTool)
      : DEFAULT_STYLUS_SETTINGS.tool,
    color: sanitizeHexColor(src.color, DEFAULT_STYLUS_SETTINGS.color),
    highlighterColor: sanitizeHexColor(
      src.highlighterColor,
      DEFAULT_STYLUS_SETTINGS.highlighterColor
    ),
    width:
      typeof src.width === 'number' && Number.isFinite(src.width)
        ? Math.max(1, Math.min(20, Number(src.width.toFixed(1))))
        : DEFAULT_STYLUS_SETTINGS.width,
    highlighterWidth:
      typeof src.highlighterWidth === 'number' &&
      Number.isFinite(src.highlighterWidth)
        ? Math.max(8, Math.min(36, Math.round(src.highlighterWidth)))
        : DEFAULT_STYLUS_SETTINGS.highlighterWidth,
    eraserRadius:
      typeof src.eraserRadius === 'number' && Number.isFinite(src.eraserRadius)
        ? Math.max(8, Math.min(40, Math.round(src.eraserRadius)))
        : DEFAULT_STYLUS_SETTINGS.eraserRadius,
    palmRejection:
      typeof src.palmRejection === 'boolean'
        ? src.palmRejection
        : DEFAULT_STYLUS_SETTINGS.palmRejection,
    fingerDraws:
      typeof src.fingerDraws === 'boolean'
        ? src.fingerDraws
        : DEFAULT_STYLUS_SETTINGS.fingerDraws,
    shapeStraighten:
      typeof src.shapeStraighten === 'boolean'
        ? src.shapeStraighten
        : DEFAULT_STYLUS_SETTINGS.shapeStraighten,
    selectionMode:
      src.selectionMode === 'rect' || src.selectionMode === 'lasso'
        ? src.selectionMode
        : 'lasso',
    mouseSmoothing:
      typeof src.mouseSmoothing === 'boolean' ? src.mouseSmoothing : false,
    autoActivateOnPen:
      typeof src.autoActivateOnPen === 'boolean'
        ? src.autoActivateOnPen
        : DEFAULT_STYLUS_SETTINGS.autoActivateOnPen,
  };
}

export function loadStylusSettings(): StylusSettings {
  const raw = safeStorageGet(STYLUS_SETTINGS_KEY);
  if (!raw) return {...DEFAULT_STYLUS_SETTINGS};
  try {
    return sanitizeStylusSettings(JSON.parse(raw) as Partial<StylusSettings>);
  } catch {
    return {...DEFAULT_STYLUS_SETTINGS};
  }
}

export function saveStylusSettings(settings: StylusSettings): void {
  safeStorageSet(
    STYLUS_SETTINGS_KEY,
    JSON.stringify(sanitizeStylusSettings(settings))
  );
}

function sanitizeStroke(raw: unknown): StylusStroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<StylusStroke>;
  if (
    typeof s.id !== 'string' ||
    typeof s.pageNumber !== 'number' ||
    !Array.isArray(s.points) ||
    s.points.length === 0
  ) {
    return null;
  }
  const tool =
    s.tool === 'pencil' || s.tool === 'highlighter' ? s.tool : 'pen';
  const surface = s.surface === 'notebook' ? 'notebook' : 'pdf';
  const points = (s.points as unknown[])
    .filter(
      (pt): pt is {x: number; y: number; p?: number; t?: number} =>
        Boolean(pt) &&
        typeof pt === 'object' &&
        typeof (pt as {x?: unknown}).x === 'number' &&
        typeof (pt as {y?: unknown}).y === 'number' &&
        Number.isFinite((pt as {x: number}).x) &&
        Number.isFinite((pt as {y: number}).y)
    )
    .map((pt) => ({
      x: pt.x,
      y: pt.y,
      p:
        typeof pt.p === 'number' && Number.isFinite(pt.p)
          ? Math.max(0.05, Math.min(1, pt.p))
          : 0.5,
      ...(typeof pt.t === 'number' ? {t: pt.t} : {}),
    }));
  if (points.length === 0) return null;

  return {
    id: s.id,
    pageNumber: Math.max(1, Math.round(s.pageNumber)),
    surface,
    tool,
    color: sanitizeHexColor(s.color, '#141b29'),
    width:
      typeof s.width === 'number' && Number.isFinite(s.width)
        ? Math.max(0.8, Math.min(40, s.width))
        : tool === 'highlighter'
          ? 18
          : 2.8,
    opacity:
      typeof s.opacity === 'number' && Number.isFinite(s.opacity)
        ? Math.max(0.1, Math.min(1, s.opacity))
        : tool === 'highlighter'
          ? 0.46
          : tool === 'pencil'
            ? 0.68
            : 0.96,
    points,
    anchor:
      s.anchor &&
      typeof s.anchor.blockId === 'string' &&
      typeof s.anchor.refBlockW === 'number' &&
      typeof s.anchor.refBlockH === 'number'
        ? {
            blockId: s.anchor.blockId,
            textSnippet:
              typeof s.anchor.textSnippet === 'string'
                ? s.anchor.textSnippet
                : undefined,
            refBlockW: s.anchor.refBlockW,
            refBlockH: s.anchor.refBlockH,
          }
        : undefined,
    shapeKind: s.shapeKind,
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
  };
}

/**
 * Loads autosaved stylus strokes for a document from localStorage,
 * seamlessly migrating any legacy NotebookInkStroke entries if present.
 */
export function loadDocumentStylusStrokes(
  docKey: string,
  legacyNotebookStrokes?: NotebookInkStroke[]
): StylusStroke[] {
  if (!docKey) return [];
  const raw = safeStorageGet(`${STYLUS_DOC_PREFIX}${docKey}`);
  let loaded: StylusStroke[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        loaded = parsed
          .map(sanitizeStroke)
          .filter((s): s is StylusStroke => s !== null);
      }
    } catch {
      loaded = [];
    }
  }

  // One-time merge of legacy NotebookInkStroke items without duplicating
  if (legacyNotebookStrokes && legacyNotebookStrokes.length > 0) {
    const existingIds = new Set(loaded.map((s) => s.id));
    for (const legacy of legacyNotebookStrokes) {
      if (existingIds.has(legacy.id) || legacy.points.length < 2) continue;
      loaded.push({
        id: legacy.id,
        pageNumber: legacy.pageNumber,
        surface: 'notebook',
        tool: 'pen',
        color: sanitizeHexColor(legacy.color, '#1d4ed8'),
        width: Math.max(1.5, legacy.width || 2.2),
        opacity: 0.96,
        points: legacy.points.map((pt) => ({x: pt.x, y: pt.y, p: 0.55})),
        createdAt: Date.now(),
      });
    }
  }

  return loaded;
}

export function saveDocumentStylusStrokes(
  docKey: string,
  strokes: StylusStroke[]
): void {
  if (!docKey) return;
  safeStorageSet(`${STYLUS_DOC_PREFIX}${docKey}`, JSON.stringify(strokes));
}

export interface StylusHistoryState {
  strokes: StylusStroke[];
  undoStack: StylusStroke[][];
  redoStack: StylusStroke[][];
}

export const EMPTY_STYLUS_HISTORY: StylusHistoryState = {
  strokes: [],
  undoStack: [],
  redoStack: [],
};

const MAX_UNDO_DEPTH = 60;

export function commitStylusChange(
  history: StylusHistoryState,
  nextStrokes: StylusStroke[]
): StylusHistoryState {
  return {
    strokes: nextStrokes,
    undoStack: [...history.undoStack.slice(-(MAX_UNDO_DEPTH - 1)), history.strokes],
    redoStack: [],
  };
}

export function undoStylusHistory(
  history: StylusHistoryState
): StylusHistoryState {
  if (history.undoStack.length === 0) return history;
  const previous = history.undoStack[history.undoStack.length - 1];
  return {
    strokes: previous,
    undoStack: history.undoStack.slice(0, -1),
    redoStack: [...history.redoStack.slice(-(MAX_UNDO_DEPTH - 1)), history.strokes],
  };
}

export function redoStylusHistory(
  history: StylusHistoryState
): StylusHistoryState {
  if (history.redoStack.length === 0) return history;
  const next = history.redoStack[history.redoStack.length - 1];
  return {
    strokes: next,
    undoStack: [...history.undoStack.slice(-(MAX_UNDO_DEPTH - 1)), history.strokes],
    redoStack: history.redoStack.slice(0, -1),
  };
}
