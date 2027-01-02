import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Minus,
  Redo2,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  getAllAvailableFonts,
  resolveFontSpec,
  type BundledFontCatalogEntry,
} from '../engines/handwritingFontsEngine';

const ALLOWED_TAGS = new Set([
  'P',
  'BR',
  'DIV',
  'SPAN',
  'H1',
  'H2',
  'H3',
  'H4',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'SUB',
  'SUP',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'CODE',
  'HR',
  'TABLE',
  'THEAD',
  'TBODY',
  'TR',
  'TH',
  'TD',
  'FONT',
  'IMG',
]);

const ALLOWED_STYLE_PROPS = new Set([
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-align',
  'margin-left',
]);

/**
 * Sanitizes rich-text HTML using a strict tag, attribute, and style allowlist via DOMParser.
 */
export function sanitizeWordHtml(raw: string): string {
  if (!raw || typeof DOMParser === 'undefined') return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'text/html');

  const cleanNode = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as HTMLElement;
      const tag = el.tagName.toUpperCase();
      if (!ALLOWED_TAGS.has(tag)) {
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
          el.remove();
          continue;
        }
        // Unwrap disallowed tags but keep readable text/allowed children
        cleanNode(el);
        const parent = el.parentNode;
        if (parent) {
          while (el.firstChild) parent.insertBefore(el.firstChild, el);
          el.remove();
        }
        continue;
      }

      // Clean attributes
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name === 'style') {
          const safeRules: string[] = [];
          for (const rule of attr.value.split(';')) {
            const colon = rule.indexOf(':');
            if (colon <= 0) continue;
            const prop = rule.slice(0, colon).trim().toLowerCase();
            const val = rule.slice(colon + 1).trim();
            if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
            if (/url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;
            safeRules.push(`${prop}: ${val}`);
          }
          if (safeRules.length > 0) el.setAttribute('style', safeRules.join('; '));
          else el.removeAttribute('style');
        } else if (tag === 'IMG' && (name === 'src' || name === 'alt')) {
          if (
            name === 'src' &&
            !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(attr.value.trim())
          ) {
            el.removeAttribute('src');
          }
        } else if (tag === 'FONT' && (name === 'color' || name === 'face' || name === 'size')) {
          // Allow safe presentation attributes produced by execCommand
        } else if ((tag === 'TD' || tag === 'TH') && (name === 'colspan' || name === 'rowspan')) {
          // Safe table span
        } else {
          el.removeAttribute(attr.name);
        }
      }

      cleanNode(el);
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export interface WordPageEditorProps {
  html: string;
  plainTextFallback?: string;
  pageWidth: number;
  readOnly?: boolean;
  drawMode?: boolean;
  darkPaper?: boolean;
  defaultFontId?: string;
  highlighterColor?: string;
  highlighterOpacity?: number;
  onChange: (nextHtml: string, nextPlainText: string) => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#FEF08A';
  const n = parseInt(clean.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0.15, Math.min(0.95, alpha))})`;
}

const FONT_GROUP_ORDER: Array<{key: BundledFontCatalogEntry['category']; label: string}> = [
  {key: 'core', label: 'Core Fonts (Sans / Serif / Mono)'},
  {key: 'handwriting', label: 'Handwriting'},
  {key: 'custom', label: 'Custom Uploaded'},
  {key: 'system', label: 'System Fonts'},
];

const SIZE_OPTIONS = [
  {label: '11', value: '2'},
  {label: '13', value: '3'},
  {label: '16', value: '4'},
  {label: '20', value: '5'},
  {label: '26', value: '6'},
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

export const WordPageEditor: React.FC<WordPageEditorProps> = ({
  html,
  plainTextFallback = '',
  pageWidth,
  readOnly = false,
  drawMode = false,
  darkPaper = false,
  defaultFontId = 'sans',
  highlighterColor = '#FEF08A',
  highlighterOpacity = 0.45,
  onChange,
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [textColor, setTextColor] = useState(darkPaper ? '#E2E8F0' : '#141B29');
  const [activeFontId, setActiveFontId] = useState<string>(() => resolveFontSpec(defaultFontId).id);
  const [activeHlColor, setActiveHlColor] = useState<string>(highlighterColor);
  const lastEmittedRef = useRef<string>('');
  const scale = Math.max(0.7, Math.min(1.4, pageWidth / 640));

  useEffect(() => {
    setActiveFontId(resolveFontSpec(defaultFontId).id);
  }, [defaultFontId]);

  useEffect(() => {
    setActiveHlColor(highlighterColor);
  }, [highlighterColor]);

  const allFonts = useMemo(() => getAllAvailableFonts(), []);
  const groupedFonts = useMemo(() => {
    const groups = new Map<BundledFontCatalogEntry['category'], BundledFontCatalogEntry[]>();
    for (const f of allFonts) {
      const cat: BundledFontCatalogEntry['category'] = f.category || 'core';
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push(f);
    }
    return FONT_GROUP_ORDER.filter((g) => (groups.get(g.key)?.length ?? 0) > 0).map((g) => ({
      ...g,
      items: groups.get(g.key)!,
    }));
  }, [allFonts]);
  const activeFontSpec = useMemo(() => resolveFontSpec(activeFontId), [activeFontId]);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const desired =
      html && html.trim().length > 0
        ? sanitizeWordHtml(html)
        : plainTextFallback
          ? `<p>${escapeHtml(plainTextFallback)}</p>`
          : '<p><br></p>';
    if (desired === lastEmittedRef.current) return;
    if (el.innerHTML !== desired && document.activeElement !== el) {
      el.innerHTML = desired;
      lastEmittedRef.current = desired;
    }
  }, [html, plainTextFallback]);

  const emitChange = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeWordHtml(el.innerHTML);
    lastEmittedRef.current = clean;
    onChange(clean, (el.innerText || '').trim());
  }, [onChange]);

  const runCmd = useCallback(
    (cmd: string, value?: string) => {
      if (readOnly || drawMode) return;
      editorRef.current?.focus();
      try {
        document.execCommand(cmd, false, value);
      } catch {
        // Ignore unsupported browser command
      }
      emitChange();
    },
    [readOnly, drawMode, emitChange]
  );

  const handleInsertTable = () => {
    const borderColor = darkPaper ? '#475569' : '#CBD5E1';
    const headerBg = darkPaper ? '#1E293B' : '#F8FAFC';
    const tableHtml =
      `<table style="border-collapse:collapse;width:100%;margin:8px 0;">` +
      `<thead><tr>` +
      `<th style="border:1px solid ${borderColor};background:${headerBg};padding:6px 8px;text-align:left;">Header 1</th>` +
      `<th style="border:1px solid ${borderColor};background:${headerBg};padding:6px 8px;text-align:left;">Header 2</th>` +
      `<th style="border:1px solid ${borderColor};background:${headerBg};padding:6px 8px;text-align:left;">Header 3</th>` +
      `</tr></thead>` +
      `<tbody>` +
      `<tr><td style="border:1px solid ${borderColor};padding:6px 8px;"><br></td><td style="border:1px solid ${borderColor};padding:6px 8px;"><br></td><td style="border:1px solid ${borderColor};padding:6px 8px;"><br></td></tr>` +
      `<tr><td style="border:1px solid ${borderColor};padding:6px 8px;"><br></td><td style="border:1px solid ${borderColor};padding:6px 8px;"><br></td><td style="border:1px solid ${borderColor};padding:6px 8px;"><br></td></tr>` +
      `</tbody></table><p><br></p>`;
    runCmd('insertHTML', tableHtml);
  };

  const handleInsertImage = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(dataUrl)) return;
      runCmd(
        'insertHTML',
        `<p><img src="${dataUrl}" alt="${escapeHtml(file.name)}" style="max-width:100%;height:auto;" /></p><p><br></p>`
      );
    };
    reader.readAsDataURL(file);
  };

  const interactive = !readOnly && !drawMode;
  const toolbarVisible = interactive && focused;

  return (
    <div
      data-word-page-editor="true"
      className={`absolute inset-0 flex flex-col ${
        interactive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Clean MS Word-style formatting bar shown strictly while editing this Word-mode page */}
      {toolbarVisible && (
        <div
          onMouseDown={(e) => {
            // Keep caret selection inside the document when clicking toolbar buttons
            if ((e.target as HTMLElement).tagName !== 'SELECT' && (e.target as HTMLElement).tagName !== 'INPUT') {
              e.preventDefault();
            }
          }}
          className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 max-w-[96%] flex items-center gap-0.5 px-2 py-1 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-sm shadow-lg overflow-x-auto no-scrollbar ff-popover-enter"
        >
          <select
            aria-label="Heading style"
            defaultValue="P"
            onChange={(e) => runCmd('formatBlock', e.target.value)}
            className="h-6 px-1 rounded border border-[#E2E8F0] dark:border-[#334155] bg-transparent text-[10.5px] font-medium text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0"
          >
            <option value="P">Normal</option>
            <option value="H1">Heading 1</option>
            <option value="H2">Heading 2</option>
            <option value="H3">Heading 3</option>
          </select>

          <select
            aria-label="Font family"
            value={activeFontSpec.id}
            onChange={(e) => {
              const nextId = e.target.value;
              const spec = resolveFontSpec(nextId);
              setActiveFontId(spec.id);
              runCmd('fontName', spec.cssFamily);
            }}
            className="h-6 max-w-[138px] px-1 rounded border border-[#E2E8F0] dark:border-[#334155] bg-transparent text-[10.5px] text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0"
          >
            {groupedFonts.map((grp) => (
              <optgroup key={grp.key} label={grp.label}>
                {grp.items.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          <select
            aria-label="Font size"
            defaultValue="3"
            onChange={(e) => runCmd('fontSize', e.target.value)}
            className="h-6 px-1 rounded border border-[#E2E8F0] dark:border-[#334155] bg-transparent text-[10.5px] font-mono text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0"
          >
            {SIZE_OPTIONS.map((s) => (
              <option key={s.label} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <div className="w-px h-4 bg-[#E2E8F0] dark:bg-[#334155] mx-0.5 shrink-0" />

          <button type="button" onClick={() => runCmd('bold')} title="Bold" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('italic')} title="Italic" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('underline')} title="Underline" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('strikeThrough')} title="Strikethrough" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Strikethrough className="w-3.5 h-3.5" />
          </button>

          <label title="Text color" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 relative">
            <span className="text-[11px] font-bold" style={{color: textColor, borderBottom: `2px solid ${textColor}`}}>A</span>
            <input
              type="color"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                runCmd('foreColor', e.target.value);
              }}
              className="sr-only"
            />
          </label>
          <div className="inline-flex items-center shrink-0">
            <button
              type="button"
              onClick={() => runCmd('hiliteColor', hexToRgba(activeHlColor, highlighterOpacity))}
              title={`Highlight (${activeHlColor})`}
              className="w-6 h-6 rounded-l inline-flex flex-col items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer"
            >
              <Highlighter className="w-3 h-3" />
              <span
                className="w-3.5 h-[3px] rounded-xs mt-[1px]"
                style={{backgroundColor: activeHlColor, opacity: Math.max(0.35, highlighterOpacity)}}
              />
            </button>
            <label
              title="Pick highlight color"
              className="w-3.5 h-6 rounded-r inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer border-l border-[#E2E8F0] dark:border-[#334155]"
            >
              <span className="w-2 h-2 rounded-full border border-black/15" style={{backgroundColor: activeHlColor}} />
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(activeHlColor) ? activeHlColor : '#FEF08A'}
                onChange={(e) => {
                  setActiveHlColor(e.target.value);
                  runCmd('hiliteColor', hexToRgba(e.target.value, highlighterOpacity));
                }}
                className="sr-only"
              />
            </label>
          </div>

          <div className="w-px h-4 bg-[#E2E8F0] dark:bg-[#334155] mx-0.5 shrink-0" />

          <button type="button" onClick={() => runCmd('justifyLeft')} title="Align left" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('justifyCenter')} title="Align center" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('justifyRight')} title="Align right" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('justifyFull')} title="Justify" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <AlignJustify className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[#E2E8F0] dark:bg-[#334155] mx-0.5 shrink-0" />

          <button type="button" onClick={() => runCmd('insertUnorderedList')} title="Bullet list" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <List className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('insertOrderedList')} title="Numbered list" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={handleInsertTable} title="Insert 3×3 table" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Table2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('insertHorizontalRule')} title="Insert divider" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            title="Insert image"
            className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0"
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[#E2E8F0] dark:bg-[#334155] mx-0.5 shrink-0" />

          <button type="button" onClick={() => runCmd('undo')} title="Undo" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => runCmd('redo')} title="Redo" className="w-6 h-6 rounded inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-[#141B29] dark:text-slate-100 cursor-pointer shrink-0">
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <input
        ref={imgInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          handleInsertImage(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Clean A4-margin MS Word writing surface */}
      <div
        ref={editorRef}
        contentEditable={interactive}
        suppressContentEditableWarning
        data-word-editable="true"
        onFocus={() => setFocused(true)}
        onBlur={() => {
          emitChange();
          // Defer hiding toolbar briefly so select/input clicks complete
          setTimeout(() => {
            if (!editorRef.current?.closest('[data-word-page-editor="true"]')?.contains(document.activeElement)) {
              setFocused(false);
            }
          }, 120);
        }}
        onInput={emitChange}
        style={{
          padding: `${Math.round(42 * scale)}px ${Math.round(48 * scale)}px`,
          fontSize: `${Math.round(13.5 * scale * 10) / 10}px`,
          lineHeight: 1.55,
          color: darkPaper ? '#E2E8F0' : '#141B29',
          fontFamily: activeFontSpec.cssFamily,
        }}
        className="w-full h-full overflow-y-auto focus:outline-none [&_h1]:text-[1.65em] [&_h1]:font-bold [&_h1]:mb-2 [&_h1]:mt-0 [&_h2]:text-[1.32em] [&_h2]:font-semibold [&_h2]:mb-1.5 [&_h2]:mt-3 [&_h3]:text-[1.12em] [&_h3]:font-semibold [&_h3]:mb-1 [&_h3]:mt-2.5 [&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-1.5 [&_hr]:my-3 [&_hr]:border-slate-300 [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:font-semibold"
      />
    </div>
  );
};
