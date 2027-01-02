import {
  AlertTriangle,
  Bold,
  BookA,
  BookPlus,
  Copy,
  HelpCircle,
  Highlighter,
  MessageSquarePlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Strikethrough,
  Underline,
  Volume2,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  loadHighlighterSettings,
  selectHighlighterColorIntoToolbar,
  type HighlighterPaletteSettings,
} from '../engines/highlighterPaletteEngine';
import {
  computeSelectionPopupPosition,
  DEFAULT_MARKER_HEX,
  MARKER_PRESETS,
} from '../engines/textSelectionGeometry';
import {HighlighterDotBar} from './HighlighterDotBar';
import {
  classifySelectionInput,
  detectPlatform,
  isCoarsePointerDevice,
  resolveSelectionUiPolicy,
  type DetectedPlatform,
  type SelectionInputKind,
} from '../engines/touchSelectionEngine';
import type {
  ReadingFilter,
  SelectionMode,
  TextEditFontFamily,
} from '../types/document';
import {resolveFontSpec} from '../engines/handwritingFontsEngine';
import {FontPicker} from './FontPicker';

export interface TextSelectionPopupAnchor {
  /** Center X of first line rect in page CSS pixels */
  x: number;
  /** Top Y of first line rect in page CSS pixels */
  topY: number;
  /** Bottom Y of last line rect in page CSS pixels */
  bottomY: number;
  pageWidth: number;
  pageHeight: number;
  /** Visible portion of this page inside the scroll viewport (page-local CSS px) */
  visibleBounds?: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
}

interface TextSelectionPopupProps {
  anchor: TextSelectionPopupAnchor;
  readingFilter: ReadingFilter;
  selectedText: string;
  estimatedFontSizePt: number;
  defaultHighlightColor: string;
  selectionMode?: SelectionMode;
  inputKind?: SelectionInputKind;
  platform?: DetectedPlatform;
  /** Called on passive scroll / resize so the popup stays anchored cleanly without overlap */
  onRequestReposition?: () => void;
  onHighlight: (colorHex: string) => void;
  onUnderline: () => void;
  onStrikethrough: () => void;
  onComment: (commentText: string, colorHex: string) => void;
  onCopy: () => void;
  onEditText: (opts: {
    text: string;
    isBold: boolean;
    isItalic?: boolean;
    fontSize: number;
    fontFamily?: TextEditFontFamily;
    color: string;
  }) => void;
  onAddToNotes?: () => void;
  onMakeQuestion?: () => void;
  onReadAloud?: () => void;
  onDefineWord?: () => void;
  onClose: () => void;
}

export const TextSelectionPopup: React.FC<TextSelectionPopupProps> = ({
  anchor,
  readingFilter,
  selectedText,
  estimatedFontSizePt,
  defaultHighlightColor,
  selectionMode = 'auto',
  inputKind,
  platform,
  onRequestReposition,
  onHighlight,
  onUnderline,
  onStrikethrough,
  onComment,
  onCopy,
  onEditText,
  onAddToNotes,
  onMakeQuestion,
  onReadAloud,
  onDefineWord,
  onClose,
}) => {
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [panel, setPanel] = useState<
    'bar' | 'colors' | 'more' | 'comment' | 'editText'
  >('bar');
  const [showAllColors, setShowAllColors] = useState(false);
  const [hlSettings, setHlSettings] = useState<HighlighterPaletteSettings>(() =>
    loadHighlighterSettings()
  );
  useEffect(() => {
    const sync = () => setHlSettings(loadHighlighterSettings());
    window.addEventListener('ff-highlighter-settings-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('ff-highlighter-settings-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  const applyHighlightColor = (hex: string) => {
    const next = selectHighlighterColorIntoToolbar(hlSettings, hex);
    setHlSettings(next);
    onHighlight(hex);
  };
  const [commentValue, setCommentValue] = useState('');
  const [commentColor, setCommentColor] = useState(
    defaultHighlightColor || DEFAULT_MARKER_HEX
  );
  useEffect(() => {
    if (defaultHighlightColor) setCommentColor(defaultHighlightColor);
  }, [defaultHighlightColor]);
  const [editTextValue, setEditTextValue] = useState(selectedText);
  const [editBold, setEditBold] = useState(false);
  const [editItalic, setEditItalic] = useState(false);
  const [editFontFamily, setEditFontFamily] =
    useState<TextEditFontFamily>('sans');
  const [showEditFontPicker, setShowEditFontPicker] = useState(false);
  const [editFontSize, setEditFontSize] = useState(
    Math.max(8, Math.min(36, Math.round(estimatedFontSizePt || 12)))
  );
  const [editInkColor, setEditInkColor] = useState('#141B29');

  // Keep editText draft synced if user drags selection handles to expand/shrink selection
  useEffect(() => {
    setEditTextValue(selectedText);
  }, [selectedText]);

  const isCoarse = isCoarsePointerDevice();
  const resolvedPlatform = platform ?? detectPlatform();
  const resolvedInputKind =
    inputKind ?? classifySelectionInput(null, isCoarse);

  const policy = resolveSelectionUiPolicy({
    selectionMode,
    inputKind: resolvedInputKind,
    platform: resolvedPlatform,
    isCoarse,
  });

  // Dismiss on Escape or outside click; smoothly reposition on scroll & viewport resize
  useEffect(() => {
    if (!policy.showAppPopup) return;
    let scrollRaf = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onScrollOrResize = (e: Event) => {
      // Allow scrolling inside the textarea of comment/editText without moving or closing
      if (
        popupRef.current &&
        e.target instanceof Node &&
        popupRef.current.contains(e.target)
      ) {
        return;
      }
      if (onRequestReposition) {
        if (!scrollRaf) {
          scrollRaf = window.requestAnimationFrame(() => {
            scrollRaf = 0;
            onRequestReposition();
          });
        }
      } else {
        onClose();
      }
    };
    const onPointerDownOutside = (e: PointerEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest('[data-ff-sel-handle]')
      ) {
        return;
      }
      if (
        popupRef.current &&
        e.target instanceof Node &&
        !popupRef.current.contains(e.target)
      ) {
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScrollOrResize, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', onScrollOrResize, {passive: true});
    document.addEventListener('pointerdown', onPointerDownOutside, true);
    return () => {
      if (scrollRaf) window.cancelAnimationFrame(scrollRaf);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      document.removeEventListener('pointerdown', onPointerDownOutside, true);
    };
  }, [onClose, onRequestReposition, policy.showAppPopup]);

  if (!policy.showAppPopup) {
    return null;
  }

  // Strictly driven by input kind: stylus ('pen') NEVER receives the finger-touch layout.
  const useTouchLayout = policy.useTouchLayout;

  const dims = (() => {
    if (panel === 'bar') {
      const extraMeaningW = onDefineWord ? (useTouchLayout ? 80 : 78) : 0;
      return useTouchLayout ? {w: 224 + extraMeaningW, h: 44} : {w: 176 + extraMeaningW, h: 36};
    }
    if (panel === 'colors') {
      if (showAllColors) {
        return {w: 248, h: 112};
      }
      const extraDots = Math.max(0, hlSettings.toolbarDots.length - 4);
      return useTouchLayout
        ? {w: 256 + extraDots * 28, h: 44}
        : {w: 212 + extraDots * 22, h: 36};
    }
    if (panel === 'more') {
      const extraRows = (onReadAloud ? 34 : 0) + (onDefineWord ? 34 : 0);
      return {w: 196, h: 198 + extraRows};
    }
    if (panel === 'comment') {
      return {w: 268, h: 152};
    }
    return {w: 312, h: 248};
  })();

  const pos = computeSelectionPopupPosition({
    anchorCenterX: anchor.x,
    selectionTopY: anchor.topY,
    selectionBottomY: anchor.bottomY,
    popupWidth: dims.w,
    popupHeight: dims.h,
    pageWidth: anchor.pageWidth,
    pageHeight: anchor.pageHeight,
    visibleBounds: anchor.visibleBounds,
    gap: policy.safeGapPx,
    margin: 8,
    preferredPlacement: policy.preferredPlacement,
    nativeTopReservePx: policy.nativeTopReservePx,
  });

  // High-contrast frosted glass surface adapted for light, sepia/notebook, and dark modes
  const darkSurface = readingFilter === 'dark';
  const glassSurfaceClass = darkSurface
    ? 'bg-[#161E2E]/[0.85] hover:bg-[#161E2E] text-slate-100 border-slate-600/80 shadow-[0_8px_24px_rgba(0,0,0,0.42)]'
    : 'bg-white/[0.84] hover:bg-white dark:bg-[#161E2E]/[0.85] dark:hover:bg-[#161E2E] text-[#141B29] dark:text-slate-100 border-slate-300/80 dark:border-slate-600/80 shadow-[0_8px_24px_rgba(15,23,42,0.14)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.42)]';

  const btnSizeClass = useTouchLayout ? 'w-10 h-10' : 'w-7 h-7';
  const barHeightClass = useTouchLayout ? 'h-11' : 'h-9 sm:h-9';

  const iconBtnClass = darkSurface
    ? `${btnSizeClass} rounded-lg inline-flex items-center justify-center text-slate-100 hover:bg-white/12 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93025]`
    : `${btnSizeClass} rounded-lg inline-flex items-center justify-center text-[#141B29] dark:text-slate-100 hover:bg-slate-900/[0.07] dark:hover:bg-white/12 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93025]`;

  return (
    <div
      ref={popupRef}
      style={{left: pos.left, top: pos.top}}
      data-selection-placement={pos.placement}
      data-selection-input={resolvedInputKind}
      data-touch-layout={useTouchLayout ? 'true' : 'false'}
      data-native-dedupe={policy.dedupeNativeActions ? 'true' : 'false'}
      data-ff-pending-selection-text={selectedText}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onMouseUp={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      className={`absolute z-40 pointer-events-auto rounded-xl border backdrop-blur-md transition-colors duration-150 select-none ff-popover-enter ${glassSurfaceClass}`}
      role="dialog"
      aria-label="Text selection actions"
    >
      {/* Compact bar: when native menu is likely, Copy stays a single compact icon and native-duplicate actions are omitted */}
      {panel === 'bar' && (
        <div className={`${barHeightClass} px-1 flex items-center gap-0.5`}>
          <button
            type="button"
            onClick={() => setPanel('colors')}
            className={iconBtnClass}
            title="Highlight"
            aria-label="Highlight"
          >
            <span className="relative inline-flex items-center justify-center">
              <Highlighter className="w-4 h-4" />
              <span
                className="w-2 h-2 rounded-full border border-black/25 -ml-0.5 self-end"
                style={{backgroundColor: defaultHighlightColor || DEFAULT_MARKER_HEX}}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={onCopy}
            className={iconBtnClass}
            title="Copy"
            aria-label="Copy"
          >
            <Copy className="w-4 h-4" />
          </button>

          {onDefineWord && (
            <button
              type="button"
              onClick={onDefineWord}
              className={`${
                useTouchLayout ? 'h-10 px-2.5 text-xs' : 'h-7 px-2 text-[11px]'
              } rounded-lg inline-flex items-center justify-center gap-1 font-medium cursor-pointer transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93025] ${
                darkSurface
                  ? 'text-slate-100 hover:bg-white/12'
                  : 'text-[#141B29] dark:text-slate-100 hover:bg-slate-900/[0.07] dark:hover:bg-white/12'
              }`}
              title="Dictionary — look up meaning (EN / हिन्दी / ਪੰਜਾਬੀ, Alt+D)"
              aria-label="Meaning"
            >
              <BookA className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
              <span>Meaning</span>
            </button>
          )}

          <button
            type="button"
            onClick={onUnderline}
            className={iconBtnClass}
            title="Underline"
            aria-label="Underline"
          >
            <Underline className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPanel('comment')}
            className={iconBtnClass}
            title="Comment"
            aria-label="Comment"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>

          <div
            className={`h-4 w-px mx-0.5 ${
              darkSurface
                ? 'bg-slate-600/70'
                : 'bg-slate-300/80 dark:bg-slate-600/70'
            }`}
          />

          <button
            type="button"
            onClick={() => setPanel('more')}
            className={iconBtnClass}
            title="More actions"
            aria-label="More actions"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Highlight color dots — 4 primary + expandable 12 curated presets & custom picker */}
      {panel === 'colors' && (
        <div className={showAllColors ? 'w-[248px] p-2 space-y-1.5' : `${barHeightClass} px-1.5 flex items-center gap-1`}>
          {!showAllColors ? (
            <>
              <HighlighterDotBar
                activeColor={defaultHighlightColor || DEFAULT_MARKER_HEX}
                settings={hlSettings}
                size={useTouchLayout ? 'md' : 'sm'}
                onSelectColor={(hex, next) => {
                  setHlSettings(next);
                  onHighlight(hex);
                }}
                onUpdateSettings={setHlSettings}
              />
              <button
                type="button"
                onClick={() => setShowAllColors(true)}
                className={iconBtnClass}
                title="More highlighter colours (12 presets + custom)"
                aria-label="More highlighter colours"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <div
                className={`h-4 w-px ${
                  darkSurface
                    ? 'bg-slate-600/70'
                    : 'bg-slate-300/80 dark:bg-slate-600/70'
                }`}
              />
              <button
                type="button"
                onClick={() => setPanel('bar')}
                className={iconBtnClass}
                title="Back"
                aria-label="Back to actions"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold">Highlight Colour</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowAllColors(false);
                    setPanel('bar');
                  }}
                  className="p-0.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Close colour grid"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {MARKER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyHighlightColor(preset.hex)}
                    className="h-6 rounded-md border border-black/20 hover:scale-105 transition-transform cursor-pointer"
                    style={{backgroundColor: preset.hex}}
                    title={`${preset.label} — ${hlSettings.customMeanings[preset.id] || preset.meaning}`}
                    aria-label={`Highlight ${preset.label}`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                {hlSettings.customSwatches.slice(0, 4).map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => applyHighlightColor(sw.hex)}
                    className="w-5 h-5 rounded-full border border-black/20 hover:scale-110 transition-transform cursor-pointer shrink-0"
                    style={{backgroundColor: sw.hex}}
                    title={sw.label}
                    aria-label={`Highlight ${sw.label}`}
                  />
                ))}
                <label
                  className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-300 dark:border-slate-600 text-[10.5px] font-medium cursor-pointer hover:border-[#D93025]"
                  title="Pick any custom highlight colour"
                >
                  <Plus className="w-3 h-3" />
                  <span>Custom</span>
                  <input
                    type="color"
                    defaultValue={defaultHighlightColor || DEFAULT_MARKER_HEX}
                    onChange={(e) => applyHighlightColor(e.target.value)}
                    className="sr-only"
                  />
                </label>
              </div>
            </>
          )}
        </div>
      )}

      {/* Extra actions menu under "⋯" */}
      {panel === 'more' && (
        <div className="w-[196px] p-1.5 space-y-0.5">
          {onAddToNotes && (
            <button
              type="button"
              onClick={onAddToNotes}
              className="w-full h-9 sm:h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <BookPlus className="w-3.5 h-3.5 shrink-0 text-[#D93025]" />
              <span>Send to Note</span>
            </button>
          )}
          {onMakeQuestion && (
            <button
              type="button"
              onClick={onMakeQuestion}
              className="w-full h-9 sm:h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#D93025]" />
              <span>Make question</span>
            </button>
          )}
          {onReadAloud && (
            <button
              type="button"
              onClick={onReadAloud}
              className="w-full h-9 sm:h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0 text-[#D93025]" />
              <span>Read aloud</span>
            </button>
          )}
          {onDefineWord && (
            <button
              type="button"
              onClick={onDefineWord}
              className="w-full h-9 sm:h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <BookA className="w-3.5 h-3.5 shrink-0 text-[#D93025]" />
              <span>Define (EN / हिन्दी)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onStrikethrough}
            className="w-full h-9 sm:h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Strikethrough className="w-3.5 h-3.5 shrink-0" />
            <span>Strikethrough</span>
          </button>
          <button
            type="button"
            onClick={() => setPanel('editText')}
            className="w-full h-9 sm:h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium text-[#D93025] hover:bg-[#D93025]/10 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>Edit text</span>
          </button>
          <div className="h-px bg-slate-200/80 dark:bg-slate-700/70 my-1" />
          <button
            type="button"
            onClick={() => setPanel('bar')}
            className="w-full h-8 sm:h-7 px-2.5 rounded-lg flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 hover:bg-slate-900/[0.05] dark:hover:bg-white/10 cursor-pointer"
          >
            <span>Back</span>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Comment editor */}
      {panel === 'comment' && (
        <div className="w-[268px] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold">Add Comment</span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              aria-label="Close comment editor"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 bg-slate-100/80 dark:bg-slate-800/70 rounded-md px-2 py-1 line-clamp-2 italic">
            “{selectedText}”
          </p>
          <textarea
            autoFocus
            rows={2}
            value={commentValue}
            onChange={(e) => setCommentValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (commentValue.trim()) {
                  onComment(commentValue.trim(), commentColor);
                }
              }
            }}
            placeholder="Write a note..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141E] p-1.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              {hlSettings.toolbarDots.map((dot) => (
                <button
                  key={dot.id}
                  type="button"
                  onClick={() => setCommentColor(dot.hex)}
                  style={{backgroundColor: dot.hex}}
                  className={`w-4 h-4 rounded-full border border-black/20 cursor-pointer ${
                    commentColor.toLowerCase() === dot.hex.toLowerCase()
                      ? 'ring-2 ring-offset-1 ring-[#D93025]'
                      : ''
                  }`}
                  title={dot.label || dot.hex}
                  aria-label={dot.label || dot.hex}
                />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPanel('bar')}
                className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!commentValue.trim()}
                onClick={() => onComment(commentValue.trim(), commentColor)}
                className="px-2.5 py-1 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-medium disabled:opacity-40 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit text (Cover & Retype with Bold & explicit non-redaction warning) */}
      {panel === 'editText' && (
        <div className="w-[312px] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold">
              Edit Text (Cover &amp; Retype)
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              aria-label="Close edit text"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-lg border border-amber-400/70 bg-amber-50 dark:bg-amber-950/50 px-2 py-1.5 flex items-start gap-1.5 text-[10.5px] leading-snug text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Not redaction:</strong> Visual cover &amp; retype keeps the
              original text in the PDF. Use{' '}
              <strong>Protect → Permanent Redact</strong> to erase sensitive data.
            </span>
          </div>

          <textarea
            autoFocus
            rows={2}
            value={editTextValue}
            onChange={(e) => setEditTextValue(e.target.value)}
            placeholder="Replacement text..."
            style={{
              fontFamily: resolveFontSpec(editFontFamily).cssFamily,
              fontStyle: editItalic ? 'italic' : 'normal',
            }}
            className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141E] p-1.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025] ${
              editBold ? 'font-bold' : 'font-normal'
            }`}
          />

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                data-selection-font-btn="true"
                onClick={() => setShowEditFontPicker((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141E] text-[11px] font-medium cursor-pointer hover:border-[#D93025]"
                title="Pick font family, size & style"
              >
                <span className="font-bold text-[#D93025]">Aa</span>
                <span
                  className="max-w-[74px] truncate"
                  style={{fontFamily: resolveFontSpec(editFontFamily).cssFamily}}
                >
                  {resolveFontSpec(editFontFamily).shortLabel}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setEditBold((b) => !b)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  editBold
                    ? 'bg-[#D93025] border-[#D93025] text-white'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
                title="Toggle Bold"
                aria-pressed={editBold}
              >
                <Bold className="w-3 h-3" />
              </button>

              <select
                value={editFontSize}
                onChange={(e) => setEditFontSize(Number(e.target.value))}
                className="h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 px-1.5 text-[11px] font-mono"
                aria-label="Replacement font size"
              >
                {[8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}pt
                  </option>
                ))}
              </select>

              <input
                type="color"
                value={editInkColor}
                onChange={(e) => setEditInkColor(e.target.value)}
                className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                title="Text color"
                aria-label="Replacement text color"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPanel('more')}
                className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() =>
                  onEditText({
                    text: editTextValue,
                    isBold: editBold,
                    isItalic: editItalic,
                    fontSize: editFontSize,
                    fontFamily: editFontFamily,
                    color: editInkColor,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-medium cursor-pointer"
              >
                Replace
              </button>
            </div>
          </div>

          {showEditFontPicker && (
            <div className="pt-1.5">
              <FontPicker
                mode="inline"
                title="Selection Font"
                value={{
                  fontFamily: editFontFamily,
                  fontSizePx: editFontSize,
                  bold: editBold,
                  italic: editItalic,
                  color: editInkColor,
                }}
                availableScopes={['selection']}
                activeScope="selection"
                compact={true}
                onChange={(patch) => {
                  if (patch.fontFamily) setEditFontFamily(patch.fontFamily);
                  if (patch.fontSizePx !== undefined) {
                    setEditFontSize(patch.fontSizePx);
                  }
                  if (patch.bold !== undefined) setEditBold(patch.bold);
                  if (patch.italic !== undefined) setEditItalic(patch.italic);
                  if (patch.color !== undefined) setEditInkColor(patch.color);
                }}
                onClose={() => setShowEditFontPicker(false)}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
