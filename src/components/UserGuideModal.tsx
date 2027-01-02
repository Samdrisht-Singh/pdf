import {
  BookOpen,
  Compass,
  Eye,
  FileCog,
  GraduationCap,
  HelpCircle,
  Keyboard,
  Lock,
  NotebookPen,
  PenTool,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  FREE_TEMPLATE_IDS,
  FREE_VAULT_STARTER_COUNT,
  PRO_FEATURE_LIST,
} from '../config/license';
import {useLicense} from '../context/LicenseContext';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  formatShortcutTokens,
  getEffectiveShortcutCombo,
  SHORTCUT_CATEGORIES,
  SHORTCUT_DEFINITIONS,
  STATIC_SHORTCUT_NOTES,
} from '../engines/shortcutsEngine';

export type UserGuideSectionId =
  | 'getting-started'
  | 'reading-focus'
  | 'annotations-stylus'
  | 'notebooks-studio'
  | 'pdf-tools-ocr'
  | 'exam-os'
  | 'shortcuts'
  | 'backup-privacy'
  | 'troubleshooting';

interface GuideCard {
  id: string;
  title: string;
  summary: string;
  badge?: 'Free' | 'Pro' | 'Free + Pro';
  steps?: string[];
  tips?: string[];
  shortcut?: string;
}

interface GuideSection {
  id: UserGuideSectionId;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{className?: string}>;
  cards: GuideCard[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'getting-started',
    label: 'Getting Started',
    shortLabel: 'Start',
    description:
      'Open PDFs, organize tabs, install FolioForge offline, and jump to any tool fast.',
    icon: Compass,
    cards: [
      {
        id: 'open-files',
        title: 'Open PDFs & Organize Your Library',
        summary:
          'Everything stays strictly in your browser on this device — no account or upload required.',
        badge: 'Free',
        steps: [
          'Click Open PDF from the Start Screen or open the Files drawer on the top left.',
          'Drag and drop PDF files directly onto the app window to open them in new tabs.',
          'Use folders inside the Library to group textbooks, notes, and question papers.',
          'Open .folio study packs to restore bundled notebooks and resources.',
        ],
        tips: [
          'Closed a tab by mistake? Press Alt+Shift+T to reopen it, or middle-click tabs to close them quickly.',
        ],
      },
      {
        id: 'tool-finder',
        title: 'Find Any Tool Instantly (English + Hinglish)',
        summary:
          'Search every feature, studio, template, or action without hunting through menus.',
        badge: 'Free',
        shortcut: 'Ctrl+K',
        steps: [
          'Press Ctrl+K from anywhere in the workspace.',
          'Type what you need in English or Hinglish (for example: highlight, note, compress, OCR, table).',
          'Use the Up/Down arrow keys and press Enter to launch it right away.',
        ],
      },
      {
        id: 'install-pwa',
        title: 'Install as an Offline Desktop or Tablet App',
        summary:
          'FolioForge is an installable Progressive Web App (PWA) with full offline asset caching.',
        badge: 'Free',
        steps: [
          'Click the Install button in the header or your browser address bar.',
          'Once installed, FolioForge opens in its own standalone window and caches fonts, PDF rendering, dictionary, and OCR models offline.',
          'You can associate .pdf and .folio files to open directly in FolioForge on supported devices.',
        ],
      },
      {
        id: 'customize-toolbar',
        title: 'Customize Toolbars & Appearance',
        summary:
          'Keep your most-used tools visible and move rarely used buttons into the More menu.',
        badge: 'Free',
        steps: [
          'Open More → Customize Toolbars to reorder, pin, or hide top bar controls.',
          'Toggle Light or Dark mode from the header or Files → Settings.',
          'Configure default view mode, zoom, and startup behavior inside Files → Settings (Ctrl+,).',
        ],
      },
    ],
  },
  {
    id: 'reading-focus',
    label: 'Reading & Focus',
    shortLabel: 'Reading',
    description:
      'Switch between Page and Notebook views, cut distractions, split the screen, and read aloud.',
    icon: Eye,
    cards: [
      {
        id: 'page-vs-notebook',
        title: 'Page View vs. Notebook View',
        summary:
          'Read PDFs in their original layout or reflow text onto lined, dotted, grid, or Cornell notebook paper.',
        badge: 'Free',
        shortcut: 'Alt+B',
        steps: [
          'Use the Page view / Notebook view toggle in the bottom bar or press Alt+B.',
          'Pick continuous scrolling or single-page reading and adjust zoom with Ctrl+=, Ctrl+-, or Ctrl+0 (Fit Width).',
          'Use Left/Right arrow keys in single-page mode to flip pages smoothly.',
        ],
      },
      {
        id: 'split-screen',
        title: 'Split Screen & Synchronized Scrolling',
        summary:
          'Compare two PDFs or read a textbook side-by-side with your notes without switching tabs.',
        badge: 'Free',
        steps: [
          'Turn on Split Screen from the view controls to open a second pane.',
          'Optionally enable synchronized scrolling when comparing two versions of the same chapter.',
        ],
      },
      {
        id: 'focus-mode',
        title: 'Distraction-Free Focus Mode & Reading Aids',
        summary:
          'Hide chrome and focus on a single passage with optional ruler and ambient focus tools.',
        badge: 'Free',
        shortcut: 'Shift+F',
        steps: [
          'Press Shift+F to toggle Focus Mode; press Esc to return to the full workspace.',
          'Turn on the Ruler from More → View to track lines while reading dense PDFs.',
          'Use Reading Aids and Focus Tools to reduce eye strain during long study sessions.',
        ],
      },
      {
        id: 'read-aloud-dict',
        title: 'Read Aloud, Offline Dictionary & Laser Pointer',
        summary:
          'Listen to pages, check word meanings offline, and point cleanly while explaining concepts.',
        badge: 'Free',
        steps: [
          'Press Alt+D (or click Meaning) to look up any word in the bundled offline dictionary.',
          'Launch Read Aloud from the reader controls to listen to page text.',
          'Press L to toggle the Laser Pointer when presenting or studying together.',
          'Add Bookmarks in the left rail to jump back to key chapters anytime.',
        ],
      },
    ],
  },
  {
    id: 'annotations-stylus',
    label: 'Annotations, Stylus & Ink',
    shortLabel: 'Annotate',
    description:
      'Highlight with custom palettes, write with a stylus, edit text, and insert images or tables.',
    icon: PenTool,
    cards: [
      {
        id: 'markup-tools',
        title: 'Highlight, Underline, Sticky Notes & Shapes',
        summary:
          'Mark up textbooks cleanly with quick color dots and non-destructive annotations.',
        badge: 'Free',
        steps: [
          'Press V for Select/Pointer or H for Highlighter.',
          'Customize highlighter colors and toolbar dots from the highlighter palette popover.',
          'Add Underline, Strikethrough, Sticky Notes, callouts, arrows, and shapes directly onto any page.',
          'Press Delete to remove a selected item; Ctrl+C / Ctrl+V / Ctrl+D copy, paste, or duplicate it.',
        ],
      },
      {
        id: 'stylus-ink',
        title: 'Stylus & Pen Ink Mode',
        summary:
          'Sketch diagrams, solve math steps, and write naturally with a stylus or mouse.',
        badge: 'Free',
        shortcut: 'P',
        steps: [
          'Press P to enter Stylus & Pen mode.',
          'Choose pen type, color, thickness, or eraser from the Stylus Toolbar.',
          'Use More → View → Hide Ink / Show Ink to temporarily view a clean page without losing strokes.',
          'Open the Handwriting Write Box from Settings or tools when converting neat writing into text.',
        ],
        tips: [
          'Use Ctrl+Z to undo and Ctrl+Shift+Z or Ctrl+Y to redo strokes, edits, and table changes.',
        ],
      },
      {
        id: 'text-fonts',
        title: 'Add / Edit Text & Bundled Fonts',
        summary:
          'Place clean text boxes or edit page content using bundled English, handwriting, Devanagari, and Gurmukhi fonts.',
        badge: 'Free',
        shortcut: 'T',
        steps: [
          'Press T to add or edit text on the page.',
          'Press Alt+Shift+F to open the Font & Text Style picker.',
          'Pick from bundled UI, serif, monospace, handwriting, Hindi (Noto Sans Devanagari), and Punjabi (Noto Sans Gurmukhi) fonts — all usable offline.',
        ],
      },
      {
        id: 'images-tables-sign',
        title: 'Insert Pictures, Tables & Fill/Sign',
        summary:
          'Drop reference images, structured tables, and signatures directly onto PDFs.',
        badge: 'Free',
        steps: [
          'Press Alt+I to open Insert Picture and adjust crop, frame, or opacity with Picture Format.',
          'Press Alt+T to pick table rows and columns, then navigate cells with Shift+Arrows or Ctrl+A.',
          'You can also paste images or Word/Excel tables directly with Ctrl+V.',
          'Use Fill & Sign to complete forms and add signatures offline.',
        ],
      },
    ],
  },
  {
    id: 'notebooks-studio',
    label: 'Notebooks & Studio',
    shortLabel: 'Notebooks',
    description:
      'Create virtual study notebooks with realistic paper styles, templates, custom fonts, and bindings.',
    icon: NotebookPen,
    cards: [
      {
        id: 'create-notebook',
        title: 'Create a Study Notebook PDF',
        summary:
          'Build blank or structured multi-page notebooks right from the Start Screen, Notebooks button, or More menu.',
        badge: 'Free',
        steps: [
          'Open Notebooks & Bundles or More → New Notebook PDF.',
          'Choose page size, page count, cover, and initial paper style.',
          'Organize related books and PDFs into Workbook Folders for each subject.',
        ],
      },
      {
        id: 'paper-styles',
        title: 'Paper Styles & Distinct Layouts',
        summary:
          'Switch paper patterns anytime inside Notebook view without altering your typed notes or ink.',
        badge: 'Free',
        steps: [
          'Ruled — clean horizontal lines with a header divider and vertical margin line.',
          'Dotted — crisp dot-grid spacing ideal for bullet notes and quick sketches.',
          'Grid — full graph squares for math, physics, and structured tables.',
          'Plain — clean open canvas for freeform sketching.',
          'Cornell — header band, left cue column, right notes area, and bottom summary section.',
          'Two-column — side-by-side split for comparisons, vocabulary, or derivations.',
        ],
      },
      {
        id: 'templates',
        title: '41 Study Templates (6 Free Starter Layouts)',
        summary:
          'Start every chapter with a proven layout instead of a blank page.',
        badge: 'Free + Pro',
        steps: [
          `Free forever (${FREE_TEMPLATE_IDS.size} starter templates): ${Array.from(FREE_TEMPLATE_IDS).join(', ')}.`,
          'Pro unlocks all 41 templates, adding 35 specialized layouts for labs, revision, planning, and subject registers.',
        ],
      },
      {
        id: 'studio-pro',
        title: 'Notebook Customization Studio, Custom Fonts & Register Designer',
        summary:
          'Fine-tune the look and feel of every notebook and match real physical registers.',
        badge: 'Pro',
        steps: [
          'Apply 12 Studio presets with spiral, ring, or leather bindings and decorative page borders.',
          'Import your own .ttf, .otf, .woff, or .woff2 fonts locally for headings and notes.',
          'Use the Indian Register & Stamps Designer for exact millimeter ruling and printable stamps.',
          'Export or import reusable .folio Study Packs to share notes or move between devices.',
        ],
      },
    ],
  },
  {
    id: 'pdf-tools-ocr',
    label: 'PDF Tools, Convert & OCR',
    shortLabel: 'PDF & OCR',
    description:
      'Organize pages, scan photos, convert Office documents, run offline OCR, and secure PDFs.',
    icon: FileCog,
    cards: [
      {
        id: 'organise-scan',
        title: 'Organise Pages, Scanner & Images to PDF',
        summary:
          'Manage page order and build clean PDFs from photos or camera scans entirely offline.',
        badge: 'Free',
        steps: [
          'Open Organise Pages to reorder, rotate, duplicate, insert blank pages, or delete pages (with automatic safety checkpoints).',
          'Use Document Scanner or Images to PDF to turn lecture photos into multi-page PDFs with configurable size and quality.',
        ],
      },
      {
        id: 'convert-suite',
        title: 'Office & Note Conversion Suite',
        summary:
          'Convert between PDF and everyday document formats without uploading confidential files.',
        badge: 'Pro',
        steps: [
          'Convert PDF ↔ Word (.docx), Excel (.xlsx), PowerPoint (.pptx), HTML, Markdown, and plain text.',
          'Export Print-Ready PDF notebooks complete with a Cover Page and Table of Contents.',
          'Export Obsidian-ready Markdown (.md) notes for external knowledge bases.',
        ],
      },
      {
        id: 'offline-ocr',
        title: 'Offline OCR & Lasso → OCR (English + Hindi)',
        summary:
          'Turn scanned textbooks, handouts, and circled regions into searchable, editable text on-device.',
        badge: 'Pro',
        steps: [
          'Open OCR Studio to recognize full pages in English (eng) or Hindi Devanagari (hin).',
          'Use Stylus Lasso → OCR to circle any paragraph or formula and turn it straight into a Text Box or Study Note.',
          'Zero uploads and zero page limits — bundled OCR models stay local.',
        ],
      },
      {
        id: 'pdf-toolkit',
        title: 'PDF Security, Repair & Comparison Toolkit',
        summary:
          'Protect sensitive documents, shrink oversized files, and inspect changes precisely.',
        badge: 'Pro',
        steps: [
          'Password encrypt or unlock PDFs and apply permanent visual redaction.',
          'Compress PDFs (lossless or raster) or convert to text-safe grayscale.',
          'Run side-by-side text and pixel visual PDF comparisons.',
          'Repair damaged PDFs and extract embedded JPEG images.',
        ],
      },
    ],
  },
  {
    id: 'exam-os',
    label: 'Exam OS & Study Tools',
    shortLabel: 'Study',
    description:
      'Capture doubts quickly, build active-recall flashcards, revise with slides, and visualize ideas.',
    icon: GraduationCap,
    cards: [
      {
        id: 'notes-capture',
        title: 'Study Notes, Quick Capture & Park a Doubt',
        summary:
          'Keep questions, summaries, and block notes connected to the exact PDF page.',
        badge: 'Free',
        steps: [
          'Open Study Notes and type / to insert structured note blocks.',
          'Press Alt+N for Quick Capture anytime without losing your reading spot.',
          'Press D to Park a Doubt on the current page so you can review tricky topics later.',
          'Use Image Occlusion to hide labels on diagrams and quiz yourself.',
        ],
      },
      {
        id: 'exam-power-tools',
        title: 'Cheat Sheets, Global Search & Revision Memory',
        summary:
          'Turn highlights and notes into a structured exam revision system.',
        badge: 'Pro',
        steps: [
          'Generate 1-click Cheat Sheets from your annotated chapters.',
          'Run Global Offline Search across your library and notes.',
          'Track topics with 1 / 3 / 7 / 21-day Spaced Repetition, Flashcards, and the Due Today panel.',
        ],
      },
      {
        id: 'slides-canvas',
        title: 'Revision Slides, Infinite Canvas & Diagram/Chart Studios',
        summary:
          'Present key takeaways or map out full chapters visually.',
        badge: 'Pro',
        steps: [
          'Launch Revision Slides from a notebook and press Space to advance (pair with L for the laser pointer).',
          'Brainstorm on the Infinite Canvas whiteboard.',
          'Create crisp visuals inside Diagram Studio and Chart Studio and insert them directly into notes.',
        ],
      },
      {
        id: 'asset-vault',
        title: 'Study Asset Vault (Diagrams & Stickers)',
        summary:
          'Drop ready-made biology, physics, chemistry, and math schematics onto any page.',
        badge: 'Free + Pro',
        steps: [
          `The first ${FREE_VAULT_STARTER_COUNT} built-in starter items remain free forever.`,
          'Pro unlocks the full 564-item vault plus custom asset pack import and export.',
        ],
      },
    ],
  },
  {
    id: 'shortcuts',
    label: 'Keyboard Shortcuts',
    shortLabel: 'Shortcuts',
    description:
      'Every shortcut below reflects your current active bindings and can be customized or disabled.',
    icon: Keyboard,
    cards: [],
  },
  {
    id: 'backup-privacy',
    label: 'Backup, Privacy & Pro',
    shortLabel: 'Privacy',
    description:
      'How FolioForge stores your data locally, protects you with free backups, and handles Pro licenses.',
    icon: ShieldCheck,
    cards: [
      {
        id: 'local-privacy',
        title: '100% Local Storage — No Document Server',
        summary:
          'All PDFs, highlights, stylus strokes, annotations, notebooks, and backups live inside your browser’s local IndexedDB.',
        badge: 'Free',
        steps: [
          'FolioForge never uploads your PDFs or notes anywhere.',
          'Production builds enforce a strict offline Content Security Policy allowing outbound requests only to api.gumroad.com when you choose to verify a Gumroad license key.',
          'Offline VIP gift keys (FF-VIP-XXXX-XXXX) are verified locally via SHA-256 with zero network calls.',
        ],
      },
      {
        id: 'working-copy',
        title: 'Working Copy & Safety Vault Backups (Free Forever)',
        summary:
          'Experiment freely while keeping a clean Original copy and local backup checkpoints.',
        badge: 'Free',
        steps: [
          'Switch between Original copy and My copy from the top workspace bar to compare changes or revert safely.',
          'Use Working Copy snapshots and the Changes panel to inspect edits over time.',
          'Configure Safety Vault folder mirroring in Files → Settings so backups stay safe on your own disk.',
        ],
      },
      {
        id: 'zero-lock-in',
        title: 'Zero Lock-In Guarantee',
        summary:
          'Downgrading or removing a license key never deletes, encrypts, or locks your saved PDFs, annotations, or notebooks.',
        badge: 'Free',
        tips: [
          'One-time FolioForge Pro unlock grants personal use across your own browsers/devices. Refunds disable future Pro unlocks on the next online check.',
        ],
      },
    ],
  },
  {
    id: 'troubleshooting',
    label: 'Troubleshooting & Tips',
    shortLabel: 'FAQ',
    description:
      'Quick fixes for updates, lost tabs, paper styling, keyboard typing, and tablet scrolling.',
    icon: HelpCircle,
    cards: [
      {
        id: 'faq-updates',
        title: 'I updated the app or see a connection notice',
        summary:
          'Keep your offline cache clean when a new build is deployed.',
        steps: [
          'When an Update Ready banner appears, click it to swap in the latest cached version cleanly.',
          'Open Files → Status to inspect build info, storage status, and diagnostics.',
          'If a browser tab feels stuck after a deployment, refresh once or reload via the app update prompt.',
        ],
      },
      {
        id: 'faq-tabs',
        title: 'My open PDF or tab disappeared',
        summary:
          'Documents saved in your local Library remain safe even when tabs close.',
        steps: [
          'Press Alt+Shift+T to immediately reopen the last closed tab.',
          'Check Files → Recent or Files → Library to reopen saved PDFs from IndexedDB.',
          'Check Working Copy snapshots if you want to restore an earlier version of your edits.',
        ],
      },
      {
        id: 'faq-typing-shortcuts',
        title: 'Single-letter shortcuts fire when I don’t want them',
        summary:
          'Switch to the Minimal shortcut preset if you prefer Ctrl/Alt-only bindings.',
        steps: [
          'Open More → Shortcuts (or press ?) and change Preset to Minimal (Safe Typing).',
          'You can also uncheck or rebind any individual shortcut with automatic conflict detection.',
        ],
      },
      {
        id: 'faq-paper-zoom',
        title: 'Switching paper styles & zooming in Notebook view',
        summary:
          'Paper backgrounds (Ruled, Dotted, Grid, Plain, Cornell) render independently so your typed text and ink stay intact.',
        steps: [
          'Select your preferred paper style from the Notebook bar; Cornell shows dedicated cue, notes, and summary areas.',
          'If text or tools feel crowded on a small screen, use More → Customize Toolbars or Ctrl+0 to Fit Width.',
        ],
      },
      {
        id: 'faq-stylus-touch',
        title: 'Scrolling vs. drawing with a stylus',
        summary:
          'Toggle Select (V) for effortless reading and scrolling, and Stylus (P) when writing.',
        steps: [
          'Press V whenever you want to pan, highlight text, or click buttons safely.',
          'Press P when writing or sketching; press Esc at any time to drop back to Select.',
        ],
      },
    ],
  },
];

export interface UserGuideModalProps {
  open: boolean;
  onClose: () => void;
  initialSection?: UserGuideSectionId;
  customShortcuts?: Record<string, string>;
  disabledShortcuts?: string[];
  onOpenShortcuts?: () => void;
  onOpenToolFinder?: () => void;
}

export const UserGuideModal: React.FC<UserGuideModalProps> = ({
  open,
  onClose,
  initialSection = 'getting-started',
  customShortcuts = {},
  disabledShortcuts = [],
  onOpenShortcuts,
  onOpenToolFinder,
}) => {
  const {isPro, openUpgradeModal, openPrivacyModal} = useLicense();
  const [activeSection, setActiveSection] = useState<UserGuideSectionId>(initialSection);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveSection(initialSection);
    setQuery('');
    const t = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(t);
  }, [open, initialSection]);

  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 150,
    enterDurationMs: 200,
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return null;
    const cardMatches: Array<{section: GuideSection; cards: GuideCard[]}> = [];
    for (const sec of GUIDE_SECTIONS) {
      if (sec.id === 'shortcuts') continue;
      const matched = sec.cards.filter((card) => {
        const hay = [
          sec.label,
          card.title,
          card.summary,
          card.badge ?? '',
          card.shortcut ?? '',
          ...(card.steps ?? []),
          ...(card.tips ?? []),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(normalizedQuery);
      });
      if (matched.length > 0) {
        cardMatches.push({section: sec, cards: matched});
      }
    }

    const shortcutMatches = SHORTCUT_DEFINITIONS.filter((def) => {
      const effective = getEffectiveShortcutCombo(def.id, customShortcuts);
      const hay = `${def.label} ${def.category} ${effective} ${def.hint ?? ''}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });

    const proMatches = PRO_FEATURE_LIST.filter((meta) => {
      const hay = [meta.label, meta.shortLabel, meta.summary, ...meta.highlights]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });

    const total =
      cardMatches.reduce((acc, g) => acc + g.cards.length, 0) +
      shortcutMatches.length +
      proMatches.length;

    return {cardMatches, shortcutMatches, proMatches, total};
  }, [normalizedQuery, customShortcuts]);

  const currentSection = useMemo(
    () => GUIDE_SECTIONS.find((s) => s.id === activeSection) ?? GUIDE_SECTIONS[0],
    [activeSection]
  );

  const groupedShortcuts = useMemo(() => {
    return SHORTCUT_CATEGORIES.map((category) => ({
      category,
      items: SHORTCUT_DEFINITIONS.filter((d) => d.category === category),
    }));
  }, []);

  if (!modalPresence.isMounted) return null;

  const selectSection = (id: UserGuideSectionId) => {
    setActiveSection(id);
    setQuery('');
    contentRef.current?.scrollTo({top: 0, behavior: 'auto'});
  };

  const renderBadge = (badge?: GuideCard['badge']) => {
    if (!badge) return null;
    if (badge === 'Pro') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2997FF]/12 text-[#0B6CD9] dark:text-[#66B5FF] text-[10px] font-semibold shrink-0">
          <Lock className="w-2.5 h-2.5" />
          Pro
        </span>
      );
    }
    if (badge === 'Free + Pro') {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-semibold shrink-0">
          Free + Pro
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
        Free
      </span>
    );
  };

  const renderCard = (card: GuideCard) => (
    <div
      key={card.id}
      className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC]/80 dark:bg-[#101622]/80 p-3.5 space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[13px] font-semibold text-[#141B29] dark:text-slate-100 leading-snug">
            {card.title}
          </h4>
          <p className="text-xs text-[#5A6578] dark:text-slate-400 mt-0.5 leading-relaxed">
            {card.summary}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {card.shortcut && (
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-[#CBD5E1] dark:border-[#334155] font-mono text-[10px] font-semibold text-[#141B29] dark:text-slate-200">
              {card.shortcut}
            </kbd>
          )}
          {renderBadge(card.badge)}
        </div>
      </div>

      {card.steps && card.steps.length > 0 && (
        <ul className="space-y-1 text-xs text-[#334155] dark:text-slate-300 leading-relaxed pl-4 list-disc marker:text-[#94A3B8]">
          {card.steps.map((step, i) => (
            <li key={`${card.id}-step-${i}`}>{step}</li>
          ))}
        </ul>
      )}

      {card.tips && card.tips.length > 0 && (
        <div className="pt-1 space-y-1">
          {card.tips.map((tip, i) => (
            <div
              key={`${card.id}-tip-${i}`}
              className="text-[11px] rounded-lg bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] px-2.5 py-1.5 text-[#475569] dark:text-slate-300"
            >
              <span className="font-semibold text-[#D93025] mr-1">Tip:</span>
              {tip}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderShortcutsContent = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] px-3.5 py-2.5">
        <p className="text-xs text-[#475569] dark:text-slate-300">
          Live view of your active keybindings. Rebind, disable, switch presets, or import/export JSON in the Shortcuts dialog.
        </p>
        {onOpenShortcuts && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenShortcuts();
            }}
            className="px-3 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Keyboard className="w-3.5 h-3.5" />
            Customize Shortcuts
          </button>
        )}
      </div>

      {groupedShortcuts.map(({category, items}) => (
        <div key={category} className="space-y-1.5">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
            {category}
          </div>
          <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] bg-[#F8FAFC]/60 dark:bg-[#101622]/60">
            {items.map((def) => {
              const effective = getEffectiveShortcutCombo(def.id, customShortcuts);
              const tokens = formatShortcutTokens(effective);
              const isOff = disabledShortcuts.includes(def.id);
              return (
                <div
                  key={def.id}
                  className={`px-3 py-2 flex items-center justify-between gap-3 text-xs ${isOff ? 'opacity-55' : ''}`}
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#141B29] dark:text-slate-200">
                      {def.label}
                    </span>
                    {isOff && (
                      <span className="ml-2 text-[9.5px] uppercase font-semibold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[#475569] dark:text-slate-300">
                        Disabled
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {tokens.map((tok, i) => (
                      <React.Fragment key={`${def.id}-${tok}-${i}`}>
                        {i > 0 && <span className="text-[10px] text-[#64748B]">+</span>}
                        <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-[#CBD5E1] dark:border-[#334155] font-mono text-[10.5px] font-semibold text-[#141B29] dark:text-slate-100">
                          {tok}
                        </kbd>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="space-y-1.5">
        <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
          Built-in Editor &amp; Pointer Gestures (Always On)
        </div>
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] bg-[#F8FAFC]/60 dark:bg-[#101622]/60">
          {STATIC_SHORTCUT_NOTES.map((note) => (
            <div
              key={note.label}
              className="px-3 py-1.5 flex items-center justify-between gap-3 text-[11.5px]"
            >
              <span className="text-[#475569] dark:text-slate-300">{note.label}</span>
              <span className="flex items-center gap-1 shrink-0">
                {note.keys.map((k, i) => (
                  <React.Fragment key={`${note.label}-${k}-${i}`}>
                    {i > 0 && <span className="text-[9.5px] text-[#64748B]">+</span>}
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-[#CBD5E1] dark:border-[#334155] font-mono text-[10px] text-[#475569] dark:text-slate-200">
                      {k}
                    </kbd>
                  </React.Fragment>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderProSummaryGrid = () => (
    <div className="space-y-2.5 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
          What FolioForge Pro Unlocks (One-Time)
        </h4>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              openPrivacyModal();
            }}
            className="px-2.5 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#334155] text-[11px] font-medium text-[#475569] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Privacy &amp; Terms
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              openUpgradeModal();
            }}
            className="px-2.5 py-1 rounded-lg bg-[#2997FF] hover:bg-[#1E88E5] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            {isPro ? 'Manage Pro License' : 'Unlock Pro / Enter Key'}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {PRO_FEATURE_LIST.map((meta) => (
          <div
            key={meta.key}
            className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] p-3 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                {meta.shortLabel}
              </div>
              {renderBadge('Pro')}
            </div>
            <p className="text-[11px] text-[#5A6578] dark:text-slate-400 leading-snug">
              {meta.summary}
            </p>
            <ul className="space-y-0.5 text-[11px] text-[#334155] dark:text-slate-300 pl-3.5 list-disc marker:text-[#94A3B8]">
              {meta.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      data-user-guide-modal="true"
      className={`fixed inset-0 z-[95] bg-black/55 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 ${
        modalPresence.isExiting ? 'ff-modal-backdrop-exit' : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="FolioForge User Guide"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-5xl h-[90vh] max-h-[820px] rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#D93025]/10 text-[#D93025] flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold text-[#141B29] dark:text-slate-100 leading-tight truncate"
                style={{fontFamily: 'var(--font-display)'}}
              >
                FolioForge User Guide
              </h2>
              <p className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                Offline handbook for reading, ink, notebooks, OCR, Exam OS &amp; backups
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search guide (e.g. Cornell, OCR, backup)…"
                aria-label="Search User Guide"
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#101622] text-xs text-[#141B29] dark:text-slate-100 focus:outline-none ff-input-focus"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="p-0.5 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2 ff-clear-btn ff-focus-ring cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close User Guide"
              className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 ff-btn-press ff-focus-ring cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile category pills */}
        <div className="md:hidden px-3 py-2 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {GUIDE_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = !normalizedQuery && sec.id === activeSection;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => selectSection(sec.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 ff-btn-press ff-focus-ring ${
                  active
                    ? 'bg-[#D93025] text-white'
                    : 'bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300'
                }`}
              >
                <Icon className="w-3 h-3" />
                {sec.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Desktop sidebar */}
          <aside className="hidden md:flex w-56 shrink-0 border-r border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex-col p-2.5 justify-between overflow-y-auto">
            <nav className="space-y-0.5" aria-label="User Guide sections">
              {GUIDE_SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const active = !normalizedQuery && sec.id === activeSection;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => selectSection(sec.id)}
                    className={`w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium inline-flex items-center gap-2 ff-nav-item ff-focus-ring cursor-pointer ${
                      active
                        ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
                        : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{sec.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-3 mt-3 border-t border-[#E2E8F0] dark:border-[#243044] space-y-1">
              {onOpenToolFinder && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenToolFinder();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Find a Tool (Ctrl+K)</span>
                </button>
              )}
              {onOpenShortcuts && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Keyboard className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Customize Shortcuts</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openPrivacyModal();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Privacy &amp; Terms</span>
              </button>
            </div>
          </aside>

          {/* Main scrollable article area */}
          <div ref={contentRef} className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5">
            <div key={searchResults ? 'search' : activeSection} className="space-y-4 ff-view-fade">
            {searchResults ? (
              searchResults.total === 0 ? (
                <div className="py-14 text-center space-y-1.5">
                  <p className="text-sm font-semibold text-[#141B29] dark:text-slate-200">
                    No guide entries match “{query}”
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Try searching for Cornell, OCR, highlight, backup, stylus, shortcuts, or Pro.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="text-xs text-[#5A6578] dark:text-slate-400">
                    Showing <span className="font-semibold text-[#141B29] dark:text-slate-200">{searchResults.total}</span>{' '}
                    result{searchResults.total === 1 ? '' : 's'} for “{query}”
                  </div>

                  {searchResults.cardMatches.map(({section, cards}) => (
                    <div key={section.id} className="space-y-2">
                      <button
                        type="button"
                        onClick={() => selectSection(section.id)}
                        className="text-[11px] font-bold uppercase tracking-wider text-[#D93025] hover:underline cursor-pointer"
                      >
                        {section.label}
                      </button>
                      <div className="space-y-2.5">{cards.map(renderCard)}</div>
                    </div>
                  ))}

                  {searchResults.proMatches.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B6CD9] dark:text-[#66B5FF]">
                        Pro Features
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {searchResults.proMatches.map((meta) => (
                          <div
                            key={meta.key}
                            className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC]/80 dark:bg-[#101622]/80 p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#141B29] dark:text-slate-100">
                                {meta.label}
                              </span>
                              {renderBadge('Pro')}
                            </div>
                            <p className="text-xs text-[#5A6578] dark:text-slate-400">
                              {meta.summary}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.shortcutMatches.length > 0 && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => selectSection('shortcuts')}
                        className="text-[11px] font-bold uppercase tracking-wider text-[#D93025] hover:underline cursor-pointer"
                      >
                        Keyboard Shortcuts
                      </button>
                      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] bg-[#F8FAFC]/60 dark:bg-[#101622]/60">
                        {searchResults.shortcutMatches.map((def) => {
                          const tokens = formatShortcutTokens(
                            getEffectiveShortcutCombo(def.id, customShortcuts)
                          );
                          return (
                            <div
                              key={def.id}
                              className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                            >
                              <span className="text-[#141B29] dark:text-slate-200 font-medium">
                                {def.label}
                              </span>
                              <span className="flex items-center gap-1 shrink-0">
                                {tokens.map((tok, i) => (
                                  <React.Fragment key={`${def.id}-${tok}-${i}`}>
                                    {i > 0 && <span className="text-[10px] text-[#64748B]">+</span>}
                                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-[#CBD5E1] dark:border-[#334155] font-mono text-[10.5px] font-semibold">
                                      {tok}
                                    </kbd>
                                  </React.Fragment>
                                ))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : (
              <>
                <div className="border-b border-[#E2E8F0] dark:border-[#243044] pb-3">
                  <div className="flex items-center gap-2">
                    <currentSection.icon className="w-4 h-4 text-[#D93025] shrink-0" />
                    <h3
                      className="text-base font-bold text-[#141B29] dark:text-slate-100"
                      style={{fontFamily: 'var(--font-display)'}}
                    >
                      {currentSection.label}
                    </h3>
                  </div>
                  <p className="text-xs text-[#5A6578] dark:text-slate-400 mt-1">
                    {currentSection.description}
                  </p>
                </div>

                {currentSection.id === 'shortcuts' ? (
                  renderShortcutsContent()
                ) : (
                  <div className="space-y-3">
                    {currentSection.cards.map(renderCard)}
                    {currentSection.id === 'backup-privacy' && renderProSummaryGrid()}
                  </div>
                )}
              </>
            )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6578] dark:text-slate-400 shrink-0">
          <span>
            100% offline guide · Open anytime from{' '}
            <strong className="text-[#141B29] dark:text-slate-200">More → User Guide</strong> or{' '}
            <strong className="text-[#141B29] dark:text-slate-200">Files → Settings</strong>
          </span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
};
