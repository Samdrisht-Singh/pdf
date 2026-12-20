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
    id: 'tool-ink-to-text',
    name: 'Ink to text (Handwriting)',
    description: 'Convert handwritten stylus ink to editable text offline (Manual, Auto, or Write box).',
    explain: 'Uses the browser Handwriting Recognition API when available, or bundled local Tesseract block-print fallback. Original ink is kept for undo.',
    location: 'Reader → Stylus → Ink to text',
    category: 'Annotate',
    keywords: ['ink to text', 'handwriting', 'convert ink', 'stylus text', 'recognize handwriting', 'likhawat', 'handwriting to text'],
    popular: true,
  },
  {
    id: 'tool-write-box',
    name: 'Write box (Handwriting pad)',
    description: 'Floating writing pad that inserts recognized text into any focused box, note, or Dictionary.',
    explain: 'Click any field (note, sticky note, table cell, Cornell field, template, or Dictionary search), write in the pad, and insert recognized text offline.',
    location: 'Reader → Stylus → Write box',
    category: 'Annotate',
    keywords: ['write box', 'handwriting pad', 'write pad', 'ink pad', 'dictionary write', 'input handwriting'],
  },
  {
    id: 'tool-handwriting-test',
    name: 'Handwriting settings & test pad',
    description: 'Inspect active ink engine, offline packs, and test handwriting recognition accuracy.',
    explain: 'Shows whether the browser Handwriting Recognition API is present on this device, manages same-origin packs, and provides a live test pad.',
    location: 'Settings → Handwriting',
    category: 'Settings',
    keywords: ['handwriting test', 'handwriting settings', 'handwriting pack', 'ink engine', 'onnx'],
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
    id: 'tool-font-picker',
    name: 'Font',
    description: 'Choose or import any font (.ttf/.otf/.woff/.woff2), size, favourites & defaults.',
    explain: 'Opens the unified offline Font & Text Style picker with live hover previews, search, categories, custom font import, and scope choices.',
    location: 'Reader → Toolbar → Aa Font',
    shortcut: 'Alt+Shift+F',
    category: 'Edit',
    keywords: ['font', 'fonts', 'typeface', 'handwriting', 'hindi font', 'punjabi font', 'kalam', 'font size', 'aa', 'akshar', 'likhawat', 'import font', 'custom font', 'upload font', 'ttf', 'otf', 'woff', 'woff2'],
    popular: true,
  },
  {
    id: 'tool-text-style',
    name: 'Text style',
    description: 'Adjust font size, bold, italic, colour, script fallback & writing defaults.',
    explain: 'Opens the unified Font & Text Style picker for the current selection, box, page, document, or app-wide default.',
    location: 'Reader → Toolbar → Aa Font',
    shortcut: 'Alt+Shift+F',
    category: 'Edit',
    keywords: ['text style', 'writing style', 'bold', 'italic', 'colour', 'color', 'size', 'handwriting', 'font'],
    popular: true,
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
  {
    id: 'close-current-tab',
    name: 'Close Current PDF Tab',
    description: 'Close only the active PDF tab without closing the browser window.',
    explain:
      'Flushes autosave and closes just the active PDF tab. Use Alt+W, Ctrl+Alt+W, middle-click on a tab, or Ctrl+W in fullscreen/PWA.',
    location: 'Tab Bar → × / Alt+W / Ctrl+Alt+W',
    category: 'Pages',
    shortcut: 'Alt+W · Ctrl+Alt+W',
    keywords: ['close tab', 'close pdf', 'ctrl+w', 'alt+w', 'band karo', 'tab band'],
    requiresPdf: true,
  },
  {
    id: 'reopen-closed-tab',
    name: 'Reopen Closed PDF Tab',
    description: 'Reopen the most recently closed PDF tab at its last page and zoom.',
    explain: 'Restores the last closed PDF tab from the Recently Closed list.',
    location: 'Tab Bar → Recently Closed / Alt+Shift+T',
    category: 'Pages',
    shortcut: 'Alt+Shift+T',
    keywords: ['reopen tab', 'recently closed', 'undo close', 'wapas kholo', 'closed tab'],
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
    description: 'Offline English/Hindi/Punjabi dictionary, bionic bolding, scheduled warm tint, chapter rings, subject shelves, planner & weekly summary.',
    explain: 'Look up English, Hindi, and Punjabi words offline, turn on Bionic reading or scheduled warm tint, organise PDFs into subject shelves, export a printable revision pack, and view a calm 7-day summary.',
    location: 'Reader → More → Reading Aids',
    category: 'Reading',
    keywords: ['dictionary', 'shabdkosh', 'meaning', 'hindi', 'punjabi', 'gurmukhi', 'translate', 'bionic', 'warm tint', 'schedule', 'chapters', 'progress ring', 'shelves', 'subjects', 'register', 'daily log', 'weekly planner', 'revision pack', 'weekly summary', 'arth'],
    popular: true,
  },
  {
    id: 'tool-dictionary-translator',
    name: 'Offline Dictionary & Word Translator (EN / हिन्दी / ਪੰਜਾਬੀ)',
    description: 'Movable offline dictionary with Princeton WordNet, inflections, offline voice, Hindi Devanagari & Punjabi Gurmukhi.',
    explain: 'Select any word and click Meaning in the selection pop-up, click Meaning in the top bar, use Reading Aids → Dictionary / Translate, or press Alt+D (optional double-click lookup in Settings).',
    location: 'Top toolbar → Meaning · Selection pop-up → Meaning · Reading Aids · Alt+D',
    category: 'Reading',
    keywords: ['dictionary', 'translator', 'translate', 'meaning', 'word list', 'wordnet', 'hindi', 'punjabi', 'devanagari', 'gurmukhi', 'dictionary sources', 'shabdkosh', 'arth'],
    shortcut: 'Alt+D',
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

  // ── RUNS 1–7 CENTRAL FEATURE INDEX (Single Registry — Zero Duplication) ──
  // RUN 1
  {
    id: 'tool-safety-vault',
    name: 'Safety Vault & Auto-Mirror Recovery',
    description: 'Append-only recovery checkpoints before every restore, reset, or page delete.',
    explain: 'Opens Working Copy History → Safety Vault so you can inspect non-empty timestamped checkpoints and recover in 1 click, or mirror backups to a local folder.',
    location: 'My Copy Bar → History → Safety Vault',
    category: 'Settings',
    keywords: ['safety vault', 'vault', 'recover', 'recovery', 'checkpoint', 'auto mirror', 'suraksha', 'bachao', 'backup', 'lost edits'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-folders',
    name: 'Folders & Local PDF Library',
    description: 'Create colour-coded folders, drag-and-drop PDFs, rename, or bulk-move files.',
    explain: 'Opens the Files & Library drawer where every opened or created PDF is organized into local folders without touching your original files.',
    location: 'Top Bar → Files / Start Screen',
    category: 'Settings',
    keywords: ['folder', 'folders', 'new folder', 'library', 'organize files', 'move to folder', 'naya folder', 'fayal'],
  },
  {
    id: 'tool-pdf-to-pptx',
    name: 'PDF to PowerPoint (.pptx, Auto-Paginated)',
    description: 'Convert dense PDF pages into multi-slide PowerPoint decks without truncation.',
    explain: 'Opens Convert Studio to export your PDF into clean 16:9 .pptx slides with continuation headers and zero text clipping.',
    location: 'Top Bar → Convert → PDF to PowerPoint',
    category: 'Convert',
    keywords: ['pptx', 'powerpoint', 'slides', 'presentation', 'pdf to pptx', 'ppt', 'prastuti'],
  },

  // RUN 2 & RUN 3 (Insert & Format Studio + View Aids)
  {
    id: 'tool-insert-image',
    name: 'Insert & Format Image (Crop, Filters, Wrap)',
    description: 'Insert, paste (Ctrl+V), crop, adjust brightness/sharpness, frame & wrap behind/in front of text.',
    explain: 'Adds a local image onto the active page; click any image to open Picture Format with crop ratios, frames, and Behind/In-Front wrap modes.',
    location: 'Reader → Insert → Image',
    category: 'Edit',
    keywords: ['image', 'picture', 'photo', 'crop', 'brightness', 'contrast', 'behind text', 'in front', 'tasveer', 'chitra', 'paste image'],
    requiresPdf: true,
  },
  {
    id: 'tool-insert-table',
    name: 'Insert Formula Table (10×10 Grid & Excel Formulas)',
    description: 'Create or paste structured tables with SUM, AVERAGE, IF, sort, filter & AutoSum.',
    explain: 'Opens the 10×10 grid picker to insert an editable table supporting offline formulas, number formats (₹/$/%), merge cells, and crisp vector PDF export.',
    location: 'Reader → Insert → Table',
    category: 'Edit',
    keywords: ['table', 'formula', 'sum', 'average', 'autosum', 'spreadsheet', 'excel', 'grid', 'paste table', 'sarani', 'talika'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-insert-chart',
    name: 'Insert Chart (Column, Line, Pie, Scatter)',
    description: 'Build offline SVG charts from an editable data sheet or selected table.',
    explain: 'Opens Chart Studio with 7 chart types, 5 palettes, data labels, and crisp vector @cantoo/pdf-lib baking.',
    location: 'Reader → Insert → Chart',
    category: 'Edit',
    keywords: ['chart', 'graph', 'bar chart', 'pie chart', 'line chart', 'scatter', 'doughnut', 'aalekh', 'data'],
    requiresPdf: true,
  },
  {
    id: 'tool-insert-extras',
    name: 'Equations, Symbols, Icons & Hyperlinks',
    description: 'Insert formatted math equations, Greek/math symbols, 24 local SVG icons, or clickable links.',
    explain: 'Opens the Insert Extras studio for LaTeX-lite math equations, categorized symbols, offline icons, and page/external hyperlinks.',
    location: 'Reader → Insert → Equation / Symbol / Icon / Link',
    category: 'Edit',
    keywords: ['equation', 'math', 'symbol', 'icon', 'hyperlink', 'link', 'greek', 'latex', 'samikaran', 'chinh'],
    requiresPdf: true,
  },
  {
    id: 'tool-doc-stats',
    name: 'Word Count & Document Statistics',
    description: 'View word count, characters, pages, estimated reading time & annotation counts.',
    explain: 'Calculates offline word, sentence, reading-time, and markup statistics for the active document.',
    location: 'Reader → Insert / View → Word Count',
    category: 'Reading',
    keywords: ['word count', 'statistics', 'stats', 'characters', 'reading time', 'shabd', 'ginti'],
    requiresPdf: true,
  },
  {
    id: 'tool-hide-ink',
    name: 'Hide / Show Stylus Ink',
    description: 'Temporarily hide all freehand drawings while keeping highlights and text visible.',
    explain: 'Toggles visibility of stylus ink strokes without deleting them.',
    location: 'Reader → View / More → Hide Ink',
    category: 'Reading',
    keywords: ['hide ink', 'show ink', 'toggle ink', 'drawings', 'syahi', 'chhupao'],
    requiresPdf: true,
  },
  {
    id: 'tool-lock-copy',
    name: 'Lock Working Copy (Read-Only Guard)',
    description: 'Lock the current copy against accidental edits or highlights; unlock anytime.',
    explain: 'Switches the active working copy to read-only lock mode so scrolling or stylus taps cannot modify annotations.',
    location: 'My Copy Bar → Lock Copy',
    category: 'Settings',
    keywords: ['lock', 'read only', 'readonly', 'protect copy', 'tala', 'surakshit'],
    requiresPdf: true,
  },
  {
    id: 'tool-ruler-gridlines',
    name: 'Viewport Ruler & Alignment Gridlines',
    description: 'Toggle non-blocking pixel rulers and alignment gridlines inside the PDF viewport.',
    explain: 'Displays subtle edge rulers and a 24px grid overlay inside the document area without covering fixed bars.',
    location: 'Reader → View → Ruler / Gridlines',
    category: 'Reading',
    keywords: ['ruler', 'gridlines', 'grid', 'align', 'patari', 'scale'],
    requiresPdf: true,
  },

  // RUN 4 (Note Blocks, Recall, Callouts, Code)
  {
    id: 'tool-note-blocks',
    name: 'Structured Note Blocks (Slash / Menu, Callouts & Code)',
    description: 'Write notes with /h1 /callout /toggle /code /math /table /columns and {{cloze}} recall.',
    explain: 'Opens Study Notes in Block Editor mode with drag handles, auto TOC, 6 callout types, toggle quiz mode, and offline syntax-highlighted code blocks.',
    location: 'Reader → Study Notes → Blocks',
    shortcut: '/',
    category: 'Study',
    keywords: ['blocks', 'slash', 'callout', 'toggle', 'cloze', 'code block', 'python', 'cpp', 'java', 'sql', 'quiz mode', 'blur recall'],
    requiresPdf: true,
    popular: true,
  },

  // RUN 5 (Diagrams, Infinite Canvas, Highlights -> Note)
  {
    id: 'tool-diagram-studio',
    name: 'Diagram Studio (Flowchart, Mind Map, UML, Venn)',
    description: 'Drag-and-drop & shorthand editor for 7 vector diagram types.',
    explain: 'Creates flowcharts, mind maps, trees, UML class diagrams, cycles, timelines, and Venn diagrams baked as crisp PDF vectors.',
    location: 'Reader → Insert → Diagram',
    category: 'Edit',
    keywords: ['diagram', 'flowchart', 'mindmap', 'mind map', 'tree', 'uml', 'cycle', 'timeline', 'venn', 'chitra', 'naksha'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-infinite-canvas',
    name: 'Infinite Canvas Whiteboard',
    description: 'Pan-and-zoom visual board for snips, sticky notes, ink, tables, charts, code & arrows.',
    explain: 'Opens the Infinite Canvas tab inside Study Notes with connectors and Region / Tiled-A4 PDF export.',
    location: 'Study Notes → Canvas Tab',
    category: 'Study',
    keywords: ['infinite canvas', 'canvas', 'whiteboard', 'board', 'arrows', 'visual notes', 'spatial'],
    requiresPdf: true,
  },
  {
    id: 'tool-highlights-to-note',
    name: 'Highlights → Structured Note (1-Click, Rule-Based)',
    description: 'Convert colour-coded highlights into Definition, Formula, Exam Trap & Example blocks.',
    explain: 'Maps blue→Definition, purple→Formula, red→Exam trap, yellow→Key points, and green→Worked example with clickable [[p.N]] citations.',
    location: 'Study Notes → Highlights → Note',
    category: 'Study',
    keywords: ['highlights to note', 'convert highlights', 'extract highlights', 'structured note', 'summary from highlights'],
    requiresPdf: true,
  },

  // RUN 6 (Study Workflows & Indian Register)
  {
    id: 'tool-quick-capture',
    name: 'Quick Capture (Note / Formula / Doubt)',
    description: 'Jot down a thought, definition, formula, or doubt with automatic [[p.N]] citation.',
    explain: 'Opens the fast Alt+N capture bar from anywhere in the reader and appends directly to your active Study Note or Doubt Parking.',
    location: 'Reader → More → Quick Capture',
    shortcut: 'Alt+N',
    category: 'Study',
    keywords: ['quick capture', 'capture', 'fast note', 'jaldi note', 'alt+n', 'citation', 'formula'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-split-pdf-note',
    name: 'Split Workspace (PDF Left + Study Note Right)',
    description: 'Study your PDF side-by-side with clickable [[p.N]], [[Note Title]] & Backlinks.',
    explain: 'Opens the resizable PDF-left / Study-Note-right split workspace with cross-links and live backlink counts.',
    location: 'Reader → More → Split PDF + Note',
    category: 'Study',
    keywords: ['split workspace', 'pdf and note', 'side by side note', 'cross link', 'backlinks', 'wikilink'],
    requiresPdf: true,
  },
  {
    id: 'tool-lasso-ocr',
    name: 'Lasso → Offline OCR (English & Hindi)',
    description: 'Circle any scanned text with Stylus Lasso to turn it into a PDF text box or Note block.',
    explain: 'Activates Stylus Lasso tool on the PDF canvas; circle any area and tap "OCR → Text Box" or "OCR → Note" using offline eng+hin Tesseract.',
    location: 'Stylus Toolbar → Lasso → OCR',
    category: 'Convert',
    keywords: ['lasso ocr', 'circle ocr', 'hindi ocr', 'english ocr', 'handwriting ocr', 'scanned snip', 'ghera ocr'],
    requiresPdf: true,
  },
  {
    id: 'tool-register-designer',
    name: 'Custom Paper, Indian Register & Stamps Designer',
    description: 'Set 6–12 mm line spacing, Indian double-margin, auto header/footer & custom stamps.',
    explain: 'Design Indian school registers with exact mm ruling, "Subject · Date · Page X of Y" headers, and placeable "Revised ✓", "Ask Teacher", and "VIP" stamps.',
    location: 'Reader → More → Register & Stamps',
    category: 'Pages',
    keywords: ['register', 'indian register', 'double margin', 'line spacing', 'mm', 'custom stamp', 'revised', 'ask teacher', 'vip', 'copy', 'mohar'],
    popular: true,
  },
  {
    id: 'tool-revision-slides',
    name: 'One-Click Revision Slides (with Laser Pointer)',
    description: 'Auto-split any Study Note by H1/H2 into full-screen keyboard slides with laser pointer.',
    explain: 'Turns your active note headings into distraction-free presentation slides; navigate with arrows/Space and press L for the fading laser pointer.',
    location: 'Study Notes → Slides / More → Revision Slides',
    category: 'Study',
    keywords: ['revision slides', 'slides', 'present note', 'slideshow', 'laser', 'revise', 'dohrana'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-due-today',
    name: 'Due Today Queue (Spaced, Doubts, Weak Spots, Mistakes)',
    description: 'One unified queue of spaced cards, unresolved doubts, weak spots & mistake notebook items.',
    explain: 'Opens the movable Due Today floating panel aggregating everything needing review today with direct jump and resolve actions.',
    location: 'Reader → More → Due Today Queue',
    category: 'Study',
    keywords: ['due today', 'today queue', 'daily revision', 'spaced repetition', 'weak spots', 'doubts', 'mistakes', 'aaj ka revision'],
    requiresPdf: true,
    popular: true,
  },

  // RUN 7 (Organise Modal, Note Exports, Shortcuts Sheet)
  {
    id: 'tool-organise-modal',
    name: 'Organise Pages Modal (Reorder, Rotate, Safe Delete, Merge)',
    description: 'Quick modal to drag-reorder thumbnails, rotate, safe-delete with Safety Vault, insert, split, extract & merge.',
    explain: 'Opens the unified Organise Pages modal over your current workspace; deleting pages automatically saves a Safety Vault checkpoint after confirmation.',
    location: 'Reader → More → Organise Pages Modal',
    category: 'Pages',
    keywords: ['organise modal', 'organize pages', 'reorder', 'rotate', 'delete page', 'insert blank', 'split', 'extract', 'merge', 'panna vyavastha'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-export-note-formats',
    name: 'Export Note (Print PDF, Obsidian .md, Word .docx, .folio)',
    description: 'Export Study Notes as Print-Ready PDF (Cover + TOC + Page Numbers), Obsidian Markdown, Word, or .folio.',
    explain: 'Opens your Study Notes export menu for print-ready vector PDFs, Obsidian callout Markdown, Microsoft Word .docx, or portable .folio packs.',
    location: 'Study Notes → Export Menu',
    category: 'Convert',
    keywords: ['export note', 'obsidian', 'markdown', 'docx', 'word', 'print pdf', 'cover page', 'toc', 'folio pack', 'download note'],
    requiresPdf: true,
    popular: true,
  },
  {
    id: 'tool-keyboard-shortcuts',
    name: 'Keyboard Shortcuts Sheet (?)',
    description: 'View every keyboard shortcut across Navigation, Study, Recall, Ink & Editing.',
    explain: 'Opens the quick-reference keyboard shortcuts overlay; you can also press ? anytime while reading.',
    location: 'Press ? / Reader → More → Shortcuts',
    shortcut: '?',
    category: 'Settings',
    keywords: ['shortcuts', 'keyboard', 'hotkeys', 'keys', 'help', 'cheat sheet', 'madad', 'kunji'],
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
