import {Keyboard, X} from 'lucide-react';
import React, {useEffect} from 'react';

interface ShortcutEntry {
  keys: string[];
  label: string;
  detail?: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

export const KEYBOARD_SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Tabs & Windows',
    items: [
      {keys: ['Alt', 'W'], label: 'Close only the current PDF tab (always works)'},
      {keys: ['Ctrl', 'Alt', 'W'], label: 'Close only the current PDF tab (alternate)'},
      {keys: ['Alt', 'Shift', 'T'], label: 'Reopen last closed PDF tab'},
      {keys: ['Middle-Click'], label: 'Close a tab directly from the tab strip'},
      {
        keys: ['Ctrl', 'W'],
        label: 'Closes active tab in Chrome/Edge fullscreen or installed PWA (browser-reserved in regular tabs)',
      },
    ],
  },
  {
    title: 'Navigation & Search',
    items: [
      {keys: ['Ctrl', 'K'], label: 'Find a tool (English + Hindi/Hinglish)'},
      {keys: ['?'], label: 'Open Keyboard Shortcuts sheet'},
      {keys: ['Ctrl', 'F'], label: 'Find text in active PDF'},
      {keys: ['←', '→'], label: 'Previous / Next page (Single & Double view)'},
      {keys: ['Shift', 'F'], label: 'Toggle distraction-free Focus Mode'},
      {keys: ['Esc'], label: 'Close modal, exit tool, or cancel snip'},
    ],
  },
  {
    title: 'Study & Active Recall',
    items: [
      {keys: ['Alt', 'D'], label: 'Look up selected word in Dictionary / Translate (Meaning)'},
      {keys: ['Alt', 'N'], label: 'Quick Capture note or doubt with [[p.N]]'},
      {keys: ['D'], label: 'Park a Doubt on the current page'},
      {keys: ['L'], label: 'Toggle Laser Pointer (Reader & Revision Slides)'},
      {keys: ['Space'], label: 'Next slide inside Revision Slides'},
    ],
  },
  {
    title: 'Notes, Tables, Text Editing & Safety',
    items: [
      {keys: ['Alt', 'Shift', 'F'], label: 'Open Font & Text Style picker'},
      {keys: ['Ctrl', 'Z'], label: 'Undo last edit / annotation / table change'},
      {keys: ['Ctrl', 'Shift', 'Z'], label: 'Redo edit'},
      {keys: ['Ctrl', 'A'], label: 'Select all text on page (Edit Text) or all table cells'},
      {keys: ['Shift', 'Arrows'], label: 'Extend multi-cell selection in tables or multi-line text'},
      {keys: ['Delete'], label: 'Clear selected table cells or delete marquee-selected text lines'},
      {keys: ['Ctrl', 'S'], label: 'Download / Save active edited PDF'},
      {keys: ['Ctrl', 'V'], label: 'Paste image, Excel/Word table, or text onto page'},
      {keys: ['/'], label: 'Open Slash block menu inside Study Notes'},
    ],
  },
];

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-shortcuts-modal="true"
      className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[82vh] rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden ff-popup-enter"
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#D93025]" />
            <h2
              className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Keyboard Shortcuts"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {KEYBOARD_SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#5A6578] dark:text-slate-400">
                {group.title}
              </div>
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] divide-y divide-[#E2E8F0] dark:divide-[#243044] bg-[#F8FAFC]/60 dark:bg-[#101622]/70">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[#141B29] dark:text-slate-200">
                      {item.label}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={`${item.label}-${k}-${idx}`}>
                          {idx > 0 && (
                            <span className="text-[10px] text-[#64748B]">+</span>
                          )}
                          <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#1B2435] border border-[#CBD5E1] dark:border-[#334155] font-mono text-[10.5px] font-semibold text-[#141B29] dark:text-slate-100 shadow-2xs">
                            {k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-2 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex items-center justify-between text-[11px] text-[#5A6578] dark:text-slate-400">
          <span>Tip: Press Ctrl+K anytime to search all tools by English or Hinglish</span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
};
