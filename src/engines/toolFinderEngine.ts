export type ToolCategory =
  | 'Annotate'
  | 'Edit'
  | 'Pages'
  | 'Convert'
  | 'Study'
  | 'Reading'
  | 'Settings';

export const TOOL_CATEGORIES: ToolCategory[] = [
  'Annotate',
  'Edit',
  'Pages',
  'Convert',
  'Study',
  'Reading',
  'Settings',
];

export interface ToolFinderItem {
  id: string;
  name: string;
  description: string;
  explain: string;
  location: string;
  shortcut?: string;
  category: ToolCategory;
  /** English synonyms + Hindi / Hinglish keywords */
  keywords: string[];
  requiresPdf?: boolean;
  popular?: boolean;
}

/**
 * Single central index of all FolioForge features, tools, views & settings.
 * Adding a new tool here automatically adds it to "Find a tool" (Ctrl+K).
 */
export const TOOL_FINDER_REGISTRY: ToolFinderItem[] = [
  // ANNOTATE
  {
    id: 'tool-highlight',
    name: 'Highlighter',
    description: 'Highlight selected text in yellow, green, pink, or blue.',
    explain: 'Select any text on the page to apply a multiply-blend marker highlight that saves cleanly into your PDF.',
    location: 'Reader → Toolbar',
    category: 'Annotate',
    keywords: ['highlight', 'marker', 'underline', 'colour', 'color', 'rang', 'peela', 'mark', 'selection'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-underline',
    name: 'Underline',
    description: 'Underline important lines and sentences.',
    explain: 'Draws a crisp coloured line beneath selected PDF text without obscuring words.',
    location: 'Reader → Annotate',
    category: 'Annotate',
    keywords: ['underline', 'line', 'rekhankit', 'mark', 'emphasis'],
    requiresPdf: true,
  },
  {
    id: 'tool-strikethrough',
    name: 'Strikethrough',
    description: 'Cross out superseded or completed lines.',
    explain: 'Strikes a clean horizontal line through selected text for revisions and proofreading.',
    location: 'Reader → Annotate',
    category: 'Annotate',
    keywords: ['strike', 'strikethrough', 'cross out', 'kaat', 'cut'],
    requiresPdf: true,
  },
  {
    id: 'tool-stylus',
    name: 'Stylus Doodle & Pen',
    description: 'Freehand pen, pencil, highlighter, eraser, lasso & shape snap.',
    explain: 'Write or sketch directly on PDF or Notebook pages with pressure support and palm rejection.',
    location: 'Reader → Toolbar → Stylus',
    category: 'Annotate',
    keywords: ['stylus', 'pen', 'write with pen', 'draw', 'doodle', 'kalam', 'likhna', 'sketch', 'pencil', 'ink'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-sticky-note',
    name: 'Sticky Note',
    description: 'Add customizable coloured margin notes with title, templates & paper styles.',
    explain: 'Places a resizable, movable sticky note beside your text with custom colours, paper patterns, and checklists.',
    location: 'Reader → Annotate → Sticky Note',
    category: 'Annotate',
    keywords: ['sticky', 'note', 'notes', 'post-it', 'comment', 'tippani', 'likhna', 'rang', 'color'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-shapes',
    name: 'Shapes & Stamps',
    description: 'Draw rectangles, ovals, lines, area boxes, checkmarks & stamps.',
    explain: 'Add clean vector boxes, arrows, or APPROVED/REVIEWED stamps onto any page.',
    location: 'Reader → Annotate',
    category: 'Annotate',
    keywords: ['shape', 'rectangle', 'box', 'circle', 'oval', 'stamp', 'check', 'cross', 'aakar'],
    requiresPdf: true,
  },
  {
    id: 'tool-signature',
    name: 'Sign & Fill Signature',
    description: 'Draw, type, or upload a reusable offline signature.',
    explain: 'Stores your signature locally in the browser and places it cleanly onto forms or contracts.',
    location: 'Reader → Side Panel → Signatures',
    category: 'Annotate',
    keywords: ['sign', 'signature', 'hastakshar', 'autograph', 'fill', 'form'],
    requiresPdf: true,
  },

  // EDIT
  {
    id: 'tool-edit-text',
    name: 'Edit PDF Text',
    description: 'Click any PDF paragraph to edit, reformat, move, or erase text cleanly.',
    explain: 'Masks the underlying PDF text with the page background and lets you retype or delete paragraphs cleanly.',
    location: 'Reader → Toolbar → Edit Text',
    category: 'Edit',
    keywords: ['edit', 'text', 'change text', 'retype', 'delete text', 'badalna', 'likhna', 'font', 'paragraph'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-add-text',
    name: 'Add Text Box',
    description: 'Place a new movable, resizable typed text box anywhere on the page.',
    explain: 'Drops a custom text box with font family, size, alignment, and rotation controls.',
    location: 'Reader → Edit Text → Add Text',
    category: 'Edit',
    keywords: ['add text', 'text box', 'type', 'likhna', 'insert text'],
    requiresPdf: true,
  },
  {
    id: 'tool-changes-panel',
    name: 'Changes Panel',
    description: 'Track every highlight, edit, note, drawing & bookmark in separate sections.',
    explain: 'Lists all working-copy edits by category with timeline, filters, jump-to-page flash, and summary export.',
    location: 'Reader → Left Rail → Changes',
    category: 'Edit',
    keywords: ['changes', 'history', 'edits', 'badlav', 'summary', 'diff', 'track', 'audit'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-notes-panel',
    name: 'Comments & Notes Panel',
    description: 'Search, filter, resolve & export all sticky notes and highlight comments.',
    explain: 'Central sidebar list of every sticky note and highlight comment across the PDF and Notebook views.',
    location: 'Reader → Left Rail → Comments',
    category: 'Edit',
    keywords: ['comments', 'notes panel', 'notes', 'sticky list', 'tippani', 'export notes'],
    requiresPdf: true,
  },
  {
    id: 'tool-undo',
    name: 'Undo Last Edit',
    description: 'Step back the most recent annotation or text edit.',
    explain: 'Reverts the latest change in your current working copy.',
    location: 'Reader → Toolbar',
    shortcut: 'Ctrl+Z',
    category: 'Edit',
    keywords: ['undo', 'wapas', 'revert', 'back'],
    requiresPdf: true,
  },

  // PAGES
  {
    id: 'studio-pages',
    name: 'Organise Pages',
    description: 'Reorder, rotate, delete, extract, or insert blank/PDF pages.',
    explain: 'Opens the visual page grid to drag-reorder, rotate, crop, split, or merge pages offline.',
    location: 'Top Bar → Pages',
    category: 'Pages',
    keywords: ['pages', 'organise', 'organize', 'rotate', 'delete page', 'reorder', 'merge', 'split', 'panna', 'ghuma'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-bookmark',
    name: 'Bookmark Current Page',
    description: 'Add or remove a quick bookmark on the current page.',
    explain: 'Marks the current page in your Bookmarks sidebar so you can jump back instantly.',
    location: 'Reader → Left Rail → Bookmarks',
    category: 'Pages',
    keywords: ['bookmark', 'flag', 'mark page', 'nishan', 'save page'],
    requiresPdf: true,
  },
  {
    id: 'tool-thumbnails',
    name: 'Page Thumbnails Sidebar',
    description: 'Browse visual thumbnails of every page in the PDF.',
    explain: 'Opens the left sidebar showing clickable thumbnails for fast navigation.',
    location: 'Reader → Left Rail → Pages',
    category: 'Pages',
    keywords: ['thumbnails', 'sidebar', 'page list', 'panna', 'index'],
    requiresPdf: true,
  },

  // CONVERT
  {
    id: 'studio-convert',
    name: 'Convert Studio (PDF / Word / Text)',
    description: 'Convert PDFs to Word, text, HTML, Markdown, or create PDFs offline.',
    explain: 'Runs 100% in-browser file conversions with zero uploads.',
    location: 'Top Bar → Convert',
    category: 'Convert',
    keywords: ['convert', 'word', 'docx', 'markdown', 'export', 'badalna', 'file'],
  },
  {
    id: 'studio-images',
    name: 'Images & Scanner Studio',
    description: 'Turn photos into PDF, scan documents, or export PDF pages as PNG/JPG.',
    explain: 'Combine images into a PDF or render PDF pages into crisp images locally.',
    location: 'Top Bar → Images',
    category: 'Convert',
    keywords: ['images', 'photo', 'png', 'jpg', 'scan', 'camera', 'chitra', 'tasveer'],
  },
  {
    id: 'studio-ocr',
    name: 'Offline OCR (English & Hindi)',
    description: 'Extract searchable text from scanned PDFs using offline Tesseract.',
    explain: 'Recognizes English and Devanagari Hindi text on scanned pages completely offline.',
    location: 'Top Bar → OCR',
    category: 'Convert',
    keywords: ['ocr', 'scan text', 'hindi', 'devanagari', 'extract text', 'padhna', 'scanned'],
  },
  {
    id: 'tool-study-pack',
    name: 'Study Pack (.folio Export / Import)',
    description: 'Share or back up a full working copy with notes and highlights.',
    explain: 'Packages annotations, notes, templates, and optional PDF bytes into one offline .folio archive.',
    location: 'Top Bar → Study Pack',
    category: 'Convert',
    keywords: ['study pack', 'folio', 'share', 'export', 'import', 'backup', 'back up'],
  },

  // STUDY
  {
    id: 'tool-study-notes',
    name: 'Study Notes & Cornell Sheet',
    description: 'Open side-by-side Cornell Notes, Visual Sketch, Outline, Q&A & Two-col.',
    explain: 'Provides an interactive Cornell paper sheet with Post-its, freehand sketch canvas, and templates.',
    location: 'Reader → Toolbar → Study Notes',
    category: 'Study',
    keywords: ['cornell', 'study notes', 'notes', 'sketch', 'qa', 'outline', 'padhai', 'likhna', 'notebook'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-study-mode',
    name: 'Study Mode & Sprint Timer',
    description: '25/5 focus sprint, doubt parking, highlight battle & image occlusion.',
    explain: 'Structured exam-prep tools including timed sprints, cloze recall, and occlusion masks.',
    location: 'Reader → Toolbar → Study',
    category: 'Study',
    keywords: ['study', 'sprint', 'timer', 'pomodoro', 'doubt', 'occlusion', 'flashcard', 'exam', 'padhai', 'pariksha'],
    requiresPdf: true,
  },
  {
    id: 'tool-templates',
    name: 'Templates Studio (17 Study Templates)',
    description: 'Mind map, Feynman, KWL, SQ3R, Formula sheet, Revision planner & more.',
    explain: 'Insert or export 17 structured study templates with typing and stylus drawing support.',
    location: 'Reader → More → Templates',
    category: 'Study',
    keywords: ['template', 'mind map', 'feynman', 'formula', 'planner', 'sq3r', 'kwl'],
  },
  {
    id: 'tool-exam-power',
    name: 'Exam Power Tools & Cheat Sheet',
    description: '1-click Cheat Sheet generator, Global Offline Search & Region Snips.',
    explain: 'Compile highlights and notes into a printable cheat sheet or search across every local working copy.',
    location: 'Reader → More → Exam Tools',
    category: 'Study',
    keywords: ['exam', 'cheat sheet', 'global search', 'snip', 'khoj', 'pariksha'],
  },

  // READING
  {
    id: 'tool-laser',
    name: 'Laser Pointer',
    description: 'Dot, fading trail, or horizontal reading-line guide (never saved to PDF).',
    explain: 'Projects a smooth glowing pointer or reading guide bar over your page; stays active even when its panel is closed.',
    location: 'Reader → Toolbar → Laser',
    shortcut: 'L',
    category: 'Reading',
    keywords: ['laser', 'pointer', 'dot', 'trail', 'reading line', 'guide', 'present', 'ishara'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-notebook-view',
    name: 'Notebook View (Reflow Copy)',
    description: 'Switch between Original PDF and ruled Indian-register Notebook View.',
    explain: 'Reflows dense PDF text onto calm ruled paper with custom fonts, margins, and paper themes.',
    location: 'Bottom Bar → Original / Notebook',
    category: 'Reading',
    keywords: ['notebook', 'reflow', 'copy', 'register', 'ruled', 'padhna', 'paper'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-dark-mode',
    name: 'Dark / Night Reading Mode',
    description: 'Toggle dark theme and comfortable low-glare reading filter.',
    explain: 'Switches the interface and page reading filter for comfortable late-night study.',
    location: 'Bottom Bar → Reading Filter / Files → Theme',
    category: 'Reading',
    keywords: ['dark', 'night', 'theme', 'andhera', 'raat', 'warm', 'sepia', 'tint', 'eye comfort'],
    popular: true,
  },
  {
    id: 'tool-sepia-mode',
    name: 'Warm Sepia Reading Tint',
    description: 'Apply a warm paper tint to reduce eye strain.',
    explain: 'Softens bright white PDF pages into warm sepia cream without altering the PDF file.',
    location: 'Bottom Bar → Reading Filter',
    category: 'Reading',
    keywords: ['sepia', 'warm', 'tint', 'yellow paper', 'eye', 'aankh', 'comfort'],
    requiresPdf: true,
  },
  {
    id: 'tool-zoom-in',
    name: 'Zoom In',
    description: 'Enlarge the PDF page for closer reading.',
    explain: 'Increases zoom by 15% with crisp HiDPI rendering.',
    location: 'Bottom Bar → Zoom',
    shortcut: 'Ctrl++',
    category: 'Reading',
    keywords: ['zoom', 'zoom in', 'bada', 'magnify', 'larger', 'scale'],
    requiresPdf: true,
  },
  {
    id: 'tool-zoom-out',
    name: 'Zoom Out',
    description: 'Shrink the PDF page to see more of the layout.',
    explain: 'Decreases zoom by 15%.',
    location: 'Bottom Bar → Zoom',
    shortcut: 'Ctrl+-',
    category: 'Reading',
    keywords: ['zoom', 'zoom out', 'chota', 'smaller', 'scale'],
    requiresPdf: true,
  },
  {
    id: 'tool-focus-mode',
    name: 'Focus Mode (Hide Toolbars)',
    description: 'Hide top and bottom chrome for distraction-free reading.',
    explain: 'Temporarily hides toolbars so only your document fills the viewport; press Esc or button to restore.',
    location: 'Bottom Bar → Full Screen / Focus',
    category: 'Reading',
    keywords: ['focus', 'fullscreen', 'zen', 'hide bars', 'dhyan', 'distraction free'],
    requiresPdf: true,
  },
  {
    id: 'tool-read-aloud',
    name: 'Read Aloud (Offline Voice)',
    description: 'Listen to any PDF page or selected text using local device voices.',
    explain: 'Reads pages sentence-by-sentence offline via your device speech engine with speed, pitch, frequency, voice picker & sleep timer.',
    location: 'Reader → More → Read Aloud',
    category: 'Reading',
    keywords: ['read aloud', 'tts', 'speak', 'voice', 'audio', 'listen', 'bolkar padho', 'sunao', 'awaz', 'padhna', 'pitch', 'frequency'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-focus-tools',
    name: 'Focus Tools (Ruler, Spotlight & Ambient)',
    description: 'Reading ruler, line spotlight, 7-channel ambient mixer, 2-min start, mind-wander log & pre-read.',
    explain: 'Dims distraction lines, plays local rain/cafe/brown-noise mixes, tracks gentle mind-wander check-ins, and shows headings first in Pre-read mode.',
    location: 'Reader → More → Focus Tools',
    category: 'Reading',
    keywords: ['ruler', 'spotlight', 'ambient', 'rain', 'cafe', 'white noise', 'brown noise', 'fireplace', 'forest', 'library', 'pre-read', 'mind wander', 'two minute', 'dhyan', 'barish'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-revision-memory',
    name: 'Revision & Memory (Spaced, Flashcards, Mistakes)',
    description: '1/3/7/21-day spaced reminders, highlight flashcards, draw-to-recall, teach-back, mistake notebook & exam countdown.',
    explain: 'Builds flashcards directly from your highlights and Cornell cues, tracks weak spots, logs mistakes with reasons, and computes calm daily exam page targets.',
    location: 'Reader → More → Revision & Memory',
    category: 'Study',
    keywords: ['revision', 'spaced', 'reminders', 'flashcards', 'weak spots', 'formula', 'definition', 'draw to recall', 'teach back', 'mistake', 'exam countdown', 'yaad', 'dohrana'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-note-power',
    name: 'Note Power & Notebook Feel',
    description: 'Linked notes, tags, local voice notes, stickers, washi tape, sticky flags, cover, TOC & quiet paper/pen sounds.',
    explain: 'Links notes across pages with [[p.N]] and #tags, decorates pages with stickers/washi tape/doodle borders, builds a TOC & keyword index, and adds optional quiet tactile feel.',
    location: 'Reader → More → Note Power',
    category: 'Study',
    keywords: ['linked notes', 'tags', 'voice notes', 'stickers', 'washi tape', 'doodle border', 'cover', 'sticky flags', 'toc', 'table of contents', 'keyword index', 'page turn', 'paper rustle', 'pen sound'],
    requiresPdf: true,
  },
  {
    id: 'tool-reading-aids',
    name: 'Reading Aids, Dictionary & Shelves',
    description: 'Offline English/Hindi dictionary, bionic bolding, scheduled warm tint, chapter rings, subject shelves, planner & weekly summary.',
    explain: 'Look up English & Hindi words offline, turn on Bionic reading or scheduled warm tint, organise PDFs into subject shelves, export a printable revision pack, and view a calm 7-day summary.',
    location: 'Reader → More → Reading Aids',
    category: 'Reading',
    keywords: ['dictionary', 'shabdkosh', 'meaning', 'hindi', 'bionic', 'warm tint', 'schedule', 'chapters', 'progress ring', 'shelves', 'subjects', 'register', 'daily log', 'weekly planner', 'revision pack', 'weekly summary', 'arth'],
    popular: true,
  },
  {
    id: 'tool-split-screen',
    name: 'Split-Screen Second PDF',
    description: 'Open a second PDF side-by-side for comparison or reference.',
    explain: 'Displays two PDFs simultaneously inside the reader workspace.',
    location: 'Reader → More → Split Screen',
    category: 'Reading',
    keywords: ['split', 'side by side', 'compare', 'two pdf', 'do pdf'],
    requiresPdf: true,
  },

  // SETTINGS
  {
    id: 'settings-sync',
    name: 'Local Encrypted Sync (.folio)',
    description: 'Sync working copies across devices with an AES-GCM encrypted .folio file.',
    explain: '100% local offline sync via File System Access API or one-tap Export/Import with per-item merge.',
    location: 'My Copy Bar → Sync',
    category: 'Settings',
    keywords: ['sync', 'back up', 'backup', 'encrypt', 'folio', 'devices', 'merge', 'bachao'],
    popular: true,
  },
  {
    id: 'settings-working-copies',
    name: 'Working Copies & Snapshots',
    description: 'Duplicate, rename, restore snapshots, or compare with the untouched original.',
    explain: 'Manages your local IndexedDB working copies while keeping the original PDF bytes immutable.',
    location: 'My Copy Bar → Copies / History',
    category: 'Settings',
    keywords: ['working copy', 'snapshot', 'version', 'original', 'backup', 'restore', 'copy'],
    requiresPdf: true,
  },
  {
    id: 'settings-files-drawer',
    name: 'Files, Vault & Settings',
    description: 'Open local PDF vault, theme, selection mode, sticky note defaults & privacy.',
    explain: 'Access all saved local PDFs, history, preferences, and panel reset options.',
    location: 'Top Bar → Files',
    category: 'Settings',
    keywords: ['files', 'settings', 'privacy', 'vault', 'preferences', 'selection mode', 'seting'],
  },
  {
    id: 'settings-reset-panels',
    name: 'Reset All Panel Positions',
    description: 'Restore all movable floating panels to their default screen positions.',
    explain: 'Clears saved panel coordinates and docks floating tools back to their clean defaults.',
    location: 'Files → Settings & Privacy',
    category: 'Settings',
    keywords: ['reset panels', 'floating panel', 'layout', 'restore position', 'dock'],
  },
  {
    id: 'tool-open-pdf',
    name: 'Open PDF File',
    description: 'Open a local PDF document from your device.',
    explain: 'Loads any PDF directly into memory and IndexedDB — never uploaded anywhere.',
    location: 'Top Bar → + / Files → Open',
    category: 'Settings',
    keywords: ['open', 'load', 'upload', 'pdf', 'file', 'kholna', 'kholo'],
  },
  {
    id: 'tool-new-notebook-pdf',
    name: 'New Notebook PDF (From Scratch)',
    description: 'Create a multi-page Ruled, Cornell, Grid, Dot Grid, Sketch or template PDF offline.',
    explain: 'Generates a crisp vector multi-page PDF locally in your chosen paper style, size, orientation, and optional cover page.',
    location: 'Start Screen / Files / + Tab Menu',
    category: 'Pages',
    keywords: ['new notebook', 'notebook pdf', 'create pdf', 'blank pdf', 'cornell pdf', 'ruled paper', 'grid', 'dot grid', 'copy', 'naya notebook', 'shuru'],
    popular: true,
  },
  {
    id: 'tool-add-template-page',
    name: 'Add Page to PDF (+ Any Template)',
    description: 'Insert or append Ruled, Cornell, Grid, Dot Grid, Blank, or Study Template pages.',
    explain: 'Appends or inserts 1–20 vector pages of any paper style or study template directly into your active PDF working copy.',
    location: 'Reader → More → + Add Page',
    category: 'Pages',
    keywords: ['add page', 'insert page', 'append page', 'new page', 'template page', 'panna jodo'],
    requiresPdf: true,
    popular: true,
  },
];

const USAGE_STORAGE_KEY = 'ff_tool_finder_usage_v1';

interface ToolUsageStore {
  recentIds: string[];
  counts: Record<string, number>;
}

export function loadToolFinderUsage(): ToolUsageStore {
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return {recentIds: [], counts: {}};
    const parsed = JSON.parse(raw) as Partial<ToolUsageStore>;
    return {
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : [],
      counts: parsed.counts && typeof parsed.counts === 'object' ? parsed.counts : {},
    };
  } catch {
    return {recentIds: [], counts: {}};
  }
}

export function recordToolFinderUse(toolId: string): ToolUsageStore {
  const cur = loadToolFinderUsage();
  const next: ToolUsageStore = {
    recentIds: [toolId, ...cur.recentIds.filter((id) => id !== toolId)].slice(
      0,
      6
    ),
    counts: {
      ...cur.counts,
      [toolId]: (cur.counts[toolId] ?? 0) + 1,
    },
  };
  try {
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/** Lightweight Damerau-Levenshtein edit distance for offline typo tolerance */
export function editDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  if (Math.abs(la - lb) > 3) return Math.abs(la - lb);

  const dp: number[][] = Array.from({length: la + 1}, () =>
    new Array<number>(lb + 1).fill(0)
  );
  for (let i = 0; i <= la; i++) dp[i][0] = i;
  for (let j = 0; j <= lb; j++) dp[0][j] = j;

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[la][lb];
}

function scoreTokenAgainstWord(token: string, word: string): number {
  if (!token || !word) return 0;
  if (word === token) return 100;
  if (word.startsWith(token)) return 85;
  if (word.includes(token)) return 68;

  // Typo tolerance for words >= 3 chars
  if (token.length >= 3) {
    const dist = editDistance(token, word);
    const maxAllowed = token.length >= 6 ? 2 : 1;
    if (dist <= maxAllowed) {
      return dist === 1 ? 62 : 46;
    }
    // Check prefix typo (e.g. "highlter" vs "highlighter")
    if (word.length > token.length) {
      const prefixDist = editDistance(token, word.slice(0, token.length + 1));
      if (prefixDist <= maxAllowed) return 54;
    }
    // Ordered subsequence match for dropped letters (e.g. "highlter" -> "highlighter")
    if (token.length >= 5 && word.length > token.length && word[0] === token[0]) {
      let ti = 0;
      for (let wi = 0; wi < word.length && ti < token.length; wi++) {
        if (word[wi] === token[ti]) ti++;
      }
      if (ti === token.length && token.length / word.length >= 0.65) {
        return 52;
      }
    }
  }
  return 0;
}

export interface ToolSearchMatch {
  tool: ToolFinderItem;
  score: number;
  disabled: boolean;
  disabledReason?: string;
}

export function searchTools(
  query: string,
  hasActivePdf: boolean,
  usage: ToolUsageStore = loadToolFinderUsage()
): ToolSearchMatch[] {
  const q = query.trim().toLowerCase();

  const wrap = (tool: ToolFinderItem, score: number): ToolSearchMatch => {
    const disabled = Boolean(tool.requiresPdf && !hasActivePdf);
    return {
      tool,
      score,
      disabled,
      disabledReason: disabled ? 'Needs a PDF open' : undefined,
    };
  };

  if (!q) {
    return TOOL_FINDER_REGISTRY.map((t) => {
      const recIdx = usage.recentIds.indexOf(t.id);
      const count = usage.counts[t.id] ?? 0;
      const score =
        (recIdx >= 0 ? 100 - recIdx * 8 : 0) +
        count * 12 +
        (t.popular ? 30 : 0);
      return wrap(t, score);
    });
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const results: ToolSearchMatch[] = [];

  for (const tool of TOOL_FINDER_REGISTRY) {
    const nameLower = tool.name.toLowerCase();
    const descLower = tool.description.toLowerCase();
    const catLower = tool.category.toLowerCase();
    const kwLower = tool.keywords.map((k) => k.toLowerCase());

    let totalScore = 0;

    // Whole-query phrase bonuses
    if (nameLower === q) totalScore += 180;
    else if (nameLower.startsWith(q)) totalScore += 130;
    else if (nameLower.includes(q)) totalScore += 95;
    else if (kwLower.some((k) => k === q)) totalScore += 125;
    else if (kwLower.some((k) => k.includes(q) || q.includes(k))) totalScore += 88;

    // Per-token fuzzy scoring
    const nameWords = nameLower.split(/[^a-z0-9]+/).filter(Boolean);
    const kwWords = kwLower.flatMap((k) => k.split(/[^a-z0-9]+/).filter(Boolean));
    const descWords = descLower.split(/[^a-z0-9]+/).filter(Boolean);

    let matchedTokens = 0;
    for (const tok of tokens) {
      let bestTok = 0;
      for (const w of nameWords) {
        bestTok = Math.max(bestTok, scoreTokenAgainstWord(tok, w) * 1.25);
      }
      for (const w of kwWords) {
        bestTok = Math.max(bestTok, scoreTokenAgainstWord(tok, w) * 1.15);
      }
      if (catLower.startsWith(tok)) {
        bestTok = Math.max(bestTok, 65);
      }
      for (const w of descWords) {
        bestTok = Math.max(bestTok, scoreTokenAgainstWord(tok, w) * 0.7);
      }
      if (bestTok > 0) {
        matchedTokens++;
        totalScore += bestTok;
      }
    }

    if (matchedTokens > 0 && (tokens.length === 1 || matchedTokens >= Math.ceil(tokens.length * 0.6))) {
      // Slight personal usage boost
      const usageBoost = Math.min(20, (usage.counts[tool.id] ?? 0) * 3);
      results.push(wrap(tool, totalScore + usageBoost));
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
