import type {RibbonTab} from '../types/document';

export type FileToolbarItemId =
  | 'download'
  | 'saveVault'
  | 'print'
  | 'undo'
  | 'redo';

export type ReaderToolbarItemId =
  | 'leftPanel'
  | 'select'
  | 'highlight'
  | 'underline'
  | 'strikethrough'
  | 'note'
  | 'text'
  | 'ink'
  | 'lasso'
  | 'autoPen'
  | 'laser'
  | 'insert'
  | 'assets'
  | 'signForms'
  | 'rotateLeft'
  | 'rotateRight'
  | 'bookmark'
  | 'search'
  | 'comments'
  | 'hideAnnotations'
  | 'notes'
  | 'study'
  | 'dictionary'
  | 'templates'
  | 'examTools';

export type PageStudioToolbarItemId =
  | 'page:merge'
  | 'page:split'
  | 'page:extract'
  | 'page:delete'
  | 'page:blank'
  | 'page:insertPdf'
  | 'page:resize'
  | 'page:rotL'
  | 'page:rotR'
  | 'page:range';

export type StudioToolbarItemId =
  | 'studio:home'
  | 'studio:page'
  | 'studio:convert'
  | 'studio:images'
  | 'studio:ocr'
  | 'studio:scan'
  | 'studio:protect'
  | 'studio:tools';

export type ToolbarItemId =
  | FileToolbarItemId
  | ReaderToolbarItemId
  | PageStudioToolbarItemId
  | StudioToolbarItemId;

export type ToolbarLayoutMode =
  | 'reader'
  | 'start'
  | 'page'
  | 'convert'
  | 'images'
  | 'ocr'
  | 'scan'
  | 'protect'
  | 'tools';

export interface DesktopToolbarLayoutOptions {
  mode: ToolbarLayoutMode;
  activeStudio: RibbonTab;
  highlightActive: boolean;
  hasPendingAnnotations: boolean;
  hasActiveTab: boolean;
  /** Extra width used by customizable Group 1 buttons (e.g. Notebooks, Import, Customize). */
  extraOverheadPx?: number;
}

export interface DesktopToolbarLayoutResult {
  visibleIds: Set<ToolbarItemId>;
  overflowIds: ToolbarItemId[];
  showMoreButton: boolean;
  totalUsedWidthPx: number;
  availableWidthPx: number;
}

/**
 * Conservative pixel budgets (including gap-1 / gap-0.5 spacing and safety margin)
 * so no button is ever clipped or truncated across 768px–1920px viewports.
 */
export const TOOLBAR_CHROME_OVERHEAD_PX = 48; // px-2.5 (20) + outer gap-2 (16) + safety (12)
export const FILES_BUTTON_WIDTH_PX = 78;
export const MORE_BUTTON_WIDTH_PX = 82;
export const HIGHLIGHT_DOTS_WIDTH_PX = 104;
export const FONT_PICKER_BUTTON_WIDTH_PX = 52; // Compact "Aa" on portrait tablets (label shown lg+)
export const APPLY_BUTTON_WIDTH_PX = 108;

/** Fixed widths of non-reader studio sub-mode strips (rendered inline in Group 2). */
export const STUDIO_SUBBAR_WIDTH_PX: Record<
  Exclude<ToolbarLayoutMode, 'reader' | 'start' | 'page'>,
  number
> = {
  convert: 310,
  images: 345,
  protect: 295,
  tools: 430,
  ocr: 295,
  scan: 265,
};

export const TOOLBAR_ITEM_WIDTH_PX: Record<ToolbarItemId, number> = {
  // Group 1 file & history icon buttons (32px + 4px gap)
  download: 36,
  saveVault: 36,
  print: 36,
  undo: 36,
  redo: 36,

  // Group 2 reader tools (inside gap-0.5 container: 32px icon + 2px gap = 34px)
  leftPanel: 34,
  select: 34,
  highlight: 34,
  underline: 34,
  strikethrough: 34,
  note: 34,
  text: 34,
  ink: 34,
  lasso: 34,
  autoPen: 34,
  laser: 34,
  insert: 78,
  assets: 76,
  signForms: 118,
  rotateLeft: 34,
  rotateRight: 34,
  bookmark: 34,
  search: 34,
  comments: 34,
  hideAnnotations: 34,
  notes: 80,
  study: 76,
  dictionary: 94,
  templates: 34,
  examTools: 34,

  // Group 2 page organizer tools
  'page:merge': 76,
  'page:split': 68,
  'page:extract': 36,
  'page:delete': 36,
  'page:blank': 36,
  'page:insertPdf': 36,
  'page:resize': 36,
  'page:rotL': 36,
  'page:rotR': 36,
  'page:range': 210,

  // Group 3 studio switcher buttons
  'studio:home': 58,
  'studio:page': 52,
  'studio:convert': 62,
  'studio:images': 58,
  'studio:ocr': 44,
  'studio:scan': 46,
  'studio:protect': 58,
  'studio:tools': 48,
};

export const STUDIO_ITEMS: {id: StudioToolbarItemId; tab: RibbonTab; label: string}[] = [
  {id: 'studio:home', tab: 'home', label: 'Reader'},
  {id: 'studio:page', tab: 'page', label: 'Pages'},
  {id: 'studio:convert', tab: 'convert', label: 'Convert'},
  {id: 'studio:images', tab: 'images', label: 'Images'},
  {id: 'studio:ocr', tab: 'ocr', label: 'OCR'},
  {id: 'studio:scan', tab: 'scan', label: 'Scan'},
  {id: 'studio:protect', tab: 'protect', label: 'Protect'},
  {id: 'studio:tools', tab: 'tools', label: 'Tools'},
];

export function studioTabToItemId(tab: RibbonTab): StudioToolbarItemId {
  switch (tab) {
    case 'page':
      return 'studio:page';
    case 'convert':
      return 'studio:convert';
    case 'images':
      return 'studio:images';
    case 'ocr':
      return 'studio:ocr';
    case 'scan':
      return 'studio:scan';
    case 'protect':
      return 'studio:protect';
    case 'tools':
      return 'studio:tools';
    default:
      return 'studio:home';
  }
}

const FILE_ITEMS: FileToolbarItemId[] = [
  'download',
  'saveVault',
  'print',
  'undo',
  'redo',
];

const ALL_STUDIO_IDS: StudioToolbarItemId[] = STUDIO_ITEMS.map((s) => s.id);

/**
 * Priority order for items in Reader mode (highest priority stays visible on narrow bars;
 * lower priority moves into the "More" overflow menu first).
 * Note: `select` and `highlight` are PINNED and NEVER overflow.
 */
const READER_PRIORITY_ORDER: ToolbarItemId[] = [
  // Core daily actions
  'undo',
  'redo',
  'download',
  'underline',
  'strikethrough',
  'note',
  'text',
  'ink',
  'lasso',
  'autoPen',
  'laser',
  'dictionary',
  'notes',
  'study',
  'templates',
  'examTools',
  'insert',
  'assets',
  'signForms',
  'search',
  'leftPanel',
  // Primary studios
  'studio:home',
  'studio:page',
  // Secondary reader actions
  'comments',
  'bookmark',
  'saveVault',
  // Additional studios
  'studio:convert',
  'studio:images',
  'studio:ocr',
  // Print & hidden annotations (rotateLeft/rotateRight now live cleanly in View / More)
  'print',
  'hideAnnotations',
  // Remaining studios
  'studio:scan',
  'studio:protect',
  'studio:tools',
];

const PAGE_STUDIO_PRIORITY_ORDER: ToolbarItemId[] = [
  'page:merge',
  'page:split',
  'undo',
  'redo',
  'download',
  'page:extract',
  'page:delete',
  'page:blank',
  'page:insertPdf',
  'page:resize',
  'page:rotL',
  'page:rotR',
  'studio:home',
  'studio:page',
  'page:range',
  'saveVault',
  'print',
  'studio:convert',
  'studio:images',
  'studio:ocr',
  'studio:scan',
  'studio:protect',
  'studio:tools',
];

const GENERIC_STUDIO_PRIORITY_ORDER: ToolbarItemId[] = [
  'studio:home',
  'studio:page',
  'studio:convert',
  'studio:images',
  'studio:ocr',
  'studio:scan',
  'studio:protect',
  'studio:tools',
  'download',
  'undo',
  'redo',
  'saveVault',
  'print',
];

function computeDividerBudget(visible: Set<ToolbarItemId>, mode: ToolbarLayoutMode): number {
  let dividers = 0;

  // Group 1 dividers: after Files if any file/history item visible; between file & undo/redo if both present
  const hasFileGroup =
    visible.has('download') || visible.has('saveVault') || visible.has('print');
  const hasHistoryGroup = visible.has('undo') || visible.has('redo');
  if (hasFileGroup || hasHistoryGroup) dividers += 1;
  if (hasFileGroup && hasHistoryGroup) dividers += 1;

  // Group 2 dividers in reader mode: Select | Mark up | Insert | Navigate | Notes/Study
  if (mode === 'reader') {
    dividers += 1; // Between Select and Mark up (select + highlight always visible)
    const hasInsertGroup =
      visible.has('note') ||
      visible.has('text') ||
      visible.has('insert') ||
      visible.has('assets') ||
      visible.has('signForms');
    if (hasInsertGroup) dividers += 1;
    const hasNavigateGroup =
      visible.has('laser') ||
      visible.has('bookmark') ||
      visible.has('search') ||
      visible.has('comments') ||
      visible.has('hideAnnotations');
    if (hasNavigateGroup) dividers += 1;
    if (
      visible.has('notes') ||
      visible.has('study') ||
      visible.has('dictionary') ||
      visible.has('templates') ||
      visible.has('examTools')
    ) {
      dividers += 1;
    }
  } else if (mode === 'page') {
    const hasLeft = visible.has('page:merge') || visible.has('page:split');
    const hasMid =
      visible.has('page:extract') ||
      visible.has('page:delete') ||
      visible.has('page:blank') ||
      visible.has('page:insertPdf') ||
      visible.has('page:resize') ||
      visible.has('page:rotL') ||
      visible.has('page:rotR');
    if (hasLeft && hasMid) dividers += 1;
    if (visible.has('page:range')) dividers += 1;
  }

  // Group 3 left border divider if any studio tab is shown
  if (ALL_STUDIO_IDS.some((id) => visible.has(id))) {
    dividers += 1;
  }

  return dividers * 12;
}

/**
 * Computes which desktop toolbar items fit cleanly on a single line without clipping
 * and which move into the "More" menu.
 *
 * Guarantees:
 * 1. `totalUsedWidthPx <= availableWidthPx` for every width >= 768px.
 * 2. In Reader mode, `select` and `highlight` (plus inline marker dots when active)
 *    are ALWAYS in `visibleIds` and NEVER overflowed.
 * 3. Every candidate item is either in `visibleIds` or `overflowIds` — none dropped.
 */
export function computeDesktopToolbarLayout(
  toolbarWidthPx: number,
  options: DesktopToolbarLayoutOptions
): DesktopToolbarLayoutResult {
  const {
    mode,
    activeStudio,
    highlightActive,
    hasPendingAnnotations,
    hasActiveTab,
    extraOverheadPx = 0,
  } = options;

  const availableWidthPx = Math.max(
    0,
    Math.floor(toolbarWidthPx - TOOLBAR_CHROME_OVERHEAD_PX - Math.max(0, extraOverheadPx))
  );

  // Build pinned set and ordered overflowable candidate list for the active mode
  const pinnedIds = new Set<ToolbarItemId>();
  let priorityCandidates: ToolbarItemId[] = [];
  let fixedSubBarPx = 0;

  if (mode === 'reader') {
    // Select, Highlight, Insert & unified Assets stay ALWAYS visible (including portrait tablets)
    pinnedIds.add('select');
    pinnedIds.add('highlight');
    pinnedIds.add('insert');
    pinnedIds.add('assets');
    priorityCandidates = READER_PRIORITY_ORDER.filter((id) => !pinnedIds.has(id));
  } else if (mode === 'page' && hasActiveTab) {
    pinnedIds.add('studio:page');
    priorityCandidates = PAGE_STUDIO_PRIORITY_ORDER.filter((id) => !pinnedIds.has(id));
  } else if (mode === 'start') {
    priorityCandidates = GENERIC_STUDIO_PRIORITY_ORDER.filter((id) => {
      // On start screen with no active tab, file buttons are still present (disabled)
      return !pinnedIds.has(id);
    });
  } else {
    // Non-reader studios (convert, images, ocr, scan, protect, tools)
    const activeStudioId = studioTabToItemId(activeStudio);
    pinnedIds.add(activeStudioId);
    fixedSubBarPx =
      STUDIO_SUBBAR_WIDTH_PX[
        mode as Exclude<ToolbarLayoutMode, 'reader' | 'start' | 'page'>
      ] ?? 0;
    priorityCandidates = GENERIC_STUDIO_PRIORITY_ORDER.filter(
      (id) => !pinnedIds.has(id)
    );
  }

  // Fixed width of always-present controls (Files button + pinned items + dynamic highlight dots/apply + sub-bar)
  const pinnedBaseWidth = (): number => {
    let w = FILES_BUTTON_WIDTH_PX + fixedSubBarPx;
    for (const id of pinnedIds) {
      w += TOOLBAR_ITEM_WIDTH_PX[id];
    }
    if (mode === 'reader') {
      w += FONT_PICKER_BUTTON_WIDTH_PX;
      if (highlightActive) w += HIGHLIGHT_DOTS_WIDTH_PX;
      if (hasPendingAnnotations) w += APPLY_BUTTON_WIDTH_PX;
    }
    return w;
  };

  const measureVisibleWidth = (
    vis: Set<ToolbarItemId>,
    withMoreButton: boolean
  ): number => {
    let w = pinnedBaseWidth();
    for (const id of vis) {
      if (!pinnedIds.has(id)) {
        w += TOOLBAR_ITEM_WIDTH_PX[id];
      }
    }
    w += computeDividerBudget(vis, mode);
    if (withMoreButton) w += MORE_BUTTON_WIDTH_PX;
    return w;
  };

  // First check: can ALL items fit with NO "More" button?
  const allVisible = new Set<ToolbarItemId>(pinnedIds);
  for (const id of priorityCandidates) allVisible.add(id);
  const allFitWidth = measureVisibleWidth(allVisible, false);

  if (allFitWidth <= availableWidthPx) {
    return {
      visibleIds: allVisible,
      overflowIds: [],
      showMoreButton: false,
      totalUsedWidthPx: allFitWidth,
      availableWidthPx,
    };
  }

  // Otherwise reserve space for the "More" button and greedily add candidates in priority order
  const visibleIds = new Set<ToolbarItemId>(pinnedIds);
  const overflowIds: ToolbarItemId[] = [];

  for (const id of priorityCandidates) {
    const trial = new Set<ToolbarItemId>(visibleIds);
    trial.add(id);
    const trialWidth = measureVisibleWidth(trial, true);
    if (trialWidth <= availableWidthPx) {
      visibleIds.add(id);
    } else {
      overflowIds.push(id);
    }
  }

  // Keep overflowIds in a clean canonical display order (tools -> page -> files -> studios)
  const canonicalOrder: ToolbarItemId[] = [
    // Reader tools
    'leftPanel',
    'select',
    'highlight',
    'underline',
    'strikethrough',
    'note',
    'text',
    'ink',
    'laser',
    'insert',
    'assets',
    'signForms',
    'notes',
    'study',
    'dictionary',
    'templates',
    'examTools',
    'search',
    'comments',
    'bookmark',
    'rotateLeft',
    'rotateRight',
    'hideAnnotations',
    // Page organizer tools
    'page:merge',
    'page:split',
    'page:extract',
    'page:delete',
    'page:blank',
    'page:insertPdf',
    'page:resize',
    'page:rotL',
    'page:rotR',
    'page:range',
    // File & history actions
    ...FILE_ITEMS,
    // Workspaces
    ...ALL_STUDIO_IDS,
  ];
  const orderMap = new Map<ToolbarItemId, number>(
    canonicalOrder.map((id, index) => [id, index])
  );
  overflowIds.sort(
    (a, b) => (orderMap.get(a) ?? 999) - (orderMap.get(b) ?? 999)
  );

  const showMoreButton = overflowIds.length > 0;
  const totalUsedWidthPx = measureVisibleWidth(visibleIds, showMoreButton);

  return {
    visibleIds,
    overflowIds,
    showMoreButton,
    totalUsedWidthPx,
    availableWidthPx,
  };
}
