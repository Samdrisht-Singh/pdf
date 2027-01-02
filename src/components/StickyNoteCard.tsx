import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  Eye,
  FileQuestion,
  Flame,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Layers,
  Link2,
  List,
  Loader2,
  Mic,
  Minimize2,
  Palette,
  PenTool,
  Pin,
  PinOff,
  RotateCcw,
  Sparkles,
  Square,
  StickyNote,
  Tag,
  Trash2,
  Undo2,
  X,
  Lock,
  Unlock,
  Copy,
  ArrowUp,
  ArrowDown,
  ArrowLeftRight,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  getAllAvailableFonts,
  resolveFontSpec,
} from '../engines/handwritingFontsEngine';
import {subscribeCustomFonts} from '../engines/customFontsDb';
import {
  extractWordsFromText,
  learnFromTextEdit,
} from '../engines/handwritingLexiconEngine';
import {recognizeStrokes} from '../engines/handwritingRecognitionEngine';
import {
  loadFavouriteFonts,
  subscribeFavouriteFonts,
} from '../utils/fontPickerStorage';
import {loadPreferences} from '../utils/storage';
import {clampPopoverPosition} from '../utils/viewportPopover';
import {FontPicker} from './FontPicker';
import {
  applyPatchToStickySegments,
  buildZoomRectPatch,
  clampStickyFontSizePx,
  computeFitStickyFontSizePx,
  getStickyRectForZoom,
  resolveStickyFontSizePx,
  resolveStickyPalette,
  STICKY_COLOR_PRESETS,
  STICKY_NEON_PRESETS,
  STICKY_NOTE_TEMPLATES,
  STICKY_NOTE_TYPES,
  STICKY_PAPER_STYLES,
  STICKY_PASTEL_PRESETS,
  STICKY_SIZE_PRESETS,
  syncStickySegmentsOnTextChange,
  type StickySegmentBaseStyle,
} from '../engines/stickyNotesEngine';
import type {
  NotebookFontFamily,
  ReadingFilter,
  StickyInkStroke,
  StickyNotePaperStyle,
  StickyNoteTemplate,
  StickyNoteType,
  StickyRichSegment,
  StickyZoomRect,
} from '../types/document';

export interface StickyNoteCardData {
  id: string;
  pageNumber: number;
  x: number;
  y: number;
  w?: number;
  h?: number;
  title?: string;
  text: string;
  textColor?: string;
  color: string;
  paperStyle?: StickyNotePaperStyle;
  noteType?: StickyNoteType;
  noteTemplate?: StickyNoteTemplate;
  collapsed?: boolean;
  pinnedOpen?: boolean;
  pinnedEveryPage?: boolean;
  shadow?: boolean;
  tilt?: boolean;
  tags?: string[];
  resolved?: boolean;
  anchorPoint?: {x: number; y: number; textSnippet?: string};
  showConnector?: boolean;
  zoomPositions?: Record<string, StickyZoomRect>;
  flashcardId?: string;
  inkStrokes?: StickyInkStroke[];
  attachmentImage?: string;
  attachmentAudio?: string;
  stickyFontSize?: 'sm' | 'md' | 'lg';
  stickyFontFamily?: NotebookFontFamily;
  stickyFontSizePx?: number; // 8..72 px
  stickyBold?: boolean;
  stickyItalic?: boolean;
  stickyTextAlign?: 'left' | 'center' | 'right';
  stickyLineHeight?: number; // 1.1..2.0
  fitTextToSticker?: boolean;
  stickyRichSegments?: StickyRichSegment[];
  stickyVariant?: 'note' | 'arrow-flag' | 'index-tab';
  edgeSide?: 'left' | 'right';
  locked?: boolean;
  zOrder?: number;
  rotation?: number;
  createdAt: number;
  updatedAt?: number;
}

interface StickyNoteCardProps {
  note: StickyNoteCardData;
  pageWidth: number;
  pageHeight: number;
  zoom: number;
  readingFilter: ReadingFilter;
  interactive: boolean;
  isCommentCard?: boolean;
  highlighted?: boolean;
  defaultShowConnector?: boolean;
  defaultAllowShadowTilt?: boolean;
  onUpdate: (patch: Partial<StickyNoteCardData>) => void;
  onDelete: () => void;
  onDuplicate?: () => void;
  onBringToFront?: () => void;
  onSendToBack?: () => void;
  onJumpToPage?: (pageNumber: number) => void;
  onLinkFlashcard?: (note: StickyNoteCardData) => void;
}

function NoteTypeIcon({
  type,
  className = 'w-3.5 h-3.5',
}: {
  type: StickyNoteType;
  className?: string;
}) {
  switch (type) {
    case 'important':
      return <AlertCircle className={className} />;
    case 'doubt':
      return <HelpCircle className={className} />;
    case 'revise':
      return <RotateCcw className={className} />;
    case 'example':
      return <BookOpen className={className} />;
    case 'exam':
      return <GraduationCap className={className} />;
    default:
      return <StickyNote className={className} />;
  }
}

export const StickyNoteCard: React.FC<StickyNoteCardProps> = ({
  note,
  pageWidth,
  pageHeight,
  zoom,
  readingFilter,
  interactive,
  isCommentCard = false,
  highlighted = false,
  defaultShowConnector = true,
  defaultAllowShadowTilt = true,
  onUpdate,
  onDelete,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  onJumpToPage,
  onLinkFlashcard,
}) => {
  const rect = getStickyRectForZoom(note, zoom);
  const isCollapsed = note.pinnedOpen ? false : Boolean(note.collapsed);
  const stickyVariant = note.stickyVariant ?? 'note';
  const isArrowFlag = stickyVariant === 'arrow-flag';
  const isIndexTab = stickyVariant === 'index-tab';
  const minW = isIndexTab ? 40 : isArrowFlag ? 54 : 48;
  const minH = isIndexTab ? 24 : isArrowFlag ? 24 : 26;
  const cardWidth = Math.max(minW, Math.min(Math.max(minW, pageWidth - 8), rect.w * pageWidth));
  const cardHeight = Math.max(minH, Math.min(Math.max(minH, pageHeight - 8), rect.h * pageHeight));
  const isStripNote = cardHeight < 64 || cardWidth < 110 || isArrowFlag || isIndexTab;
  const maxLeft = isCollapsed
    ? Math.max(4, pageWidth - 44)
    : Math.max(4, pageWidth - cardWidth - 4);
  const maxTop = isCollapsed
    ? Math.max(4, pageHeight - 32)
    : Math.max(4, pageHeight - cardHeight - 4);
  const left = Math.max(4, Math.min(maxLeft, rect.x * pageWidth));
  const top = Math.max(4, Math.min(maxTop, rect.y * pageHeight));
  const palette = resolveStickyPalette(note.color, readingFilter);
  const paperStyle: StickyNotePaperStyle = note.paperStyle ?? 'classic';
  const noteType: StickyNoteType = note.noteType ?? 'general';
  const showShadow = (note.shadow ?? true) && defaultAllowShadowTilt;
  const showTilt = Boolean(note.tilt) && defaultAllowShadowTilt;

  const [showTools, setShowTools] = useState(false);
  const [showStyleMenu, setShowStyleMenu] = useState(false);
  const [showFontPicker, setShowFontPicker] = useState(false);
  const [showInkPad, setShowInkPad] = useState(false);
  const [inkConverting, setInkConverting] = useState(false);
  const [inkStatus, setInkStatus] = useState<string | null>(null);
  const lastConvertedTextRef = useRef<string | null>(null);
  const [inkUndoSnapshot, setInkUndoSnapshot] = useState<{
    prevText: string;
    prevStrokes: StickyInkStroke[];
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [pageLinkInput, setPageLinkInput] = useState('');
  const [showPageLinkInput, setShowPageLinkInput] = useState(false);
  const [applyScope, setApplyScope] = useState<'whole' | 'selection'>('whole');
  const [selectionRange, setSelectionRange] = useState<{start: number; end: number}>({
    start: 0,
    end: 0,
  });
  const [undoHistory, setUndoHistory] = useState<
    Array<{title: string; text: string; stickyRichSegments?: StickyRichSegment[]}>
  >([]);

  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<StickyInkStroke | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const chosenFontSizePx = resolveStickyFontSizePx(note);
  const [customFontsTick, setCustomFontsTick] = useState(0);
  const [favouriteFonts, setFavouriteFonts] = useState<string[]>(() =>
    loadFavouriteFonts()
  );
  useEffect(() => {
    const unsubCustom = subscribeCustomFonts(() =>
      setCustomFontsTick((v) => v + 1)
    );
    const unsubFav = subscribeFavouriteFonts(() =>
      setFavouriteFonts(loadFavouriteFonts())
    );
    return () => {
      unsubCustom();
      unsubFav();
    };
  }, []);
  const [contextMenu, setContextMenu] = useState<{x: number; y: number} | null>(
    null
  );
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);
  const openContextMenu = (e: React.MouseEvent) => {
    if (!interactive) return;
    e.preventDefault();
    e.stopPropagation();
    const clamped = clampPopoverPosition({
      anchorRect: {
        left: e.clientX,
        top: e.clientY,
        right: e.clientX,
        bottom: e.clientY,
      },
      popoverWidth: 180,
      estimatedHeight: 220,
      margin: 8,
      gap: 2,
    });
    setContextMenu({x: clamped.left, y: clamped.top});
  };
  void customFontsTick;
  const stickyFontFamily: NotebookFontFamily = note.stickyFontFamily ?? 'sans';
  const stickyFontSpec = resolveFontSpec(stickyFontFamily);
  const stickyLineHeight =
    typeof note.stickyLineHeight === 'number' && Number.isFinite(note.stickyLineHeight)
      ? Math.max(1.1, Math.min(2.0, note.stickyLineHeight))
      : 1.45;
  const stickyTextAlign = note.stickyTextAlign ?? 'left';
  const fitTextToSticker = Boolean(note.fitTextToSticker);
  const displayFontSizePx = fitTextToSticker
    ? computeFitStickyFontSizePx(
        note.text ?? '',
        cardWidth,
        Math.max(18, cardHeight - (isStripNote ? 8 : 30)),
        stickyLineHeight,
        chosenFontSizePx
      )
    : chosenFontSizePx;

  const baseSegmentStyle: StickySegmentBaseStyle = {
    bold: Boolean(note.stickyBold),
    italic: Boolean(note.stickyItalic),
    color: note.textColor || palette.text,
    fontSizePx: chosenFontSizePx,
    fontFamily: stickyFontFamily,
  };

  const hasValidRichSegments =
    Array.isArray(note.stickyRichSegments) &&
    note.stickyRichSegments.length > 0 &&
    note.stickyRichSegments.map((s) => s.text).join('') === (note.text ?? '');

  const dragStateRef = useRef<{
    mode: 'move' | 'resize' | 'resize-x' | 'resize-y';
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    origW: number;
    origH: number;
  } | null>(null);

  const pushUndo = () => {
    setUndoHistory((prev) => [
      ...prev.slice(-19),
      {
        title: note.title ?? '',
        text: note.text ?? '',
        stickyRichSegments: note.stickyRichSegments,
      },
    ]);
  };

  const handleUndo = () => {
    if (undoHistory.length === 0) return;
    const prev = undoHistory[undoHistory.length - 1];
    setUndoHistory((h) => h.slice(0, -1));
    onUpdate({
      title: prev.title,
      text: prev.text,
      stickyRichSegments: prev.stickyRichSegments,
      updatedAt: Date.now(),
    });
  };

  const updateTextareaSelection = () => {
    const el = bodyRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    setSelectionRange({start, end});
    if (end > start) {
      setApplyScope('selection');
    }
  };

  const applyRichOrWholeStyle = (
    wholePatch: Partial<StickyNoteCardData>,
    segmentPatch: Partial<StickySegmentBaseStyle>
  ) => {
    const el = bodyRef.current;
    const curStart = el?.selectionStart ?? selectionRange.start;
    const curEnd = el?.selectionEnd ?? selectionRange.end;
    const hasSelection = curEnd > curStart && (note.text?.length ?? 0) > 0;
    if (applyScope === 'selection' && hasSelection) {
      const nextSegs = applyPatchToStickySegments(
        note.text ?? '',
        hasValidRichSegments ? note.stickyRichSegments : undefined,
        curStart,
        curEnd,
        segmentPatch,
        baseSegmentStyle
      );
      onUpdate({stickyRichSegments: nextSegs, updatedAt: Date.now()});
    } else {
      const nextSegs = hasValidRichSegments
        ? applyPatchToStickySegments(
            note.text ?? '',
            note.stickyRichSegments,
            0,
            (note.text ?? '').length,
            segmentPatch,
            baseSegmentStyle
          )
        : undefined;
      onUpdate({
        ...wholePatch,
        ...(nextSegs ? {stickyRichSegments: nextSegs} : {}),
        updatedAt: Date.now(),
      });
    }
  };

  const handleDragPointerDown = (
    mode: 'move' | 'resize' | 'resize-x' | 'resize-y',
    e: React.PointerEvent
  ) => {
    if (!interactive || note.locked || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origLeft: left,
      origTop: top,
      origW: cardWidth,
      origH: cardHeight,
    };

    const onMove = (ev: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dx = ev.clientX - ds.startX;
      const dy = ev.clientY - ds.startY;
      if (ds.mode === 'move') {
        const nextX = Math.max(
          0.005,
          Math.min(0.96, (ds.origLeft + dx) / Math.max(1, pageWidth))
        );
        const nextY = Math.max(
          0.005,
          Math.min(0.96, (ds.origTop + dy) / Math.max(1, pageHeight))
        );
        const nextRect: StickyZoomRect = {
          x: nextX,
          y: nextY,
          w: rect.w,
          h: rect.h,
        };
        onUpdate({
          x: nextX,
          y: nextY,
          zoomPositions: buildZoomRectPatch(note.zoomPositions, zoom, nextRect),
          updatedAt: Date.now(),
        });
      } else {
        const nextW =
          ds.mode === 'resize-y'
            ? rect.w
            : Math.max(
                minW / Math.max(1, pageWidth),
                Math.min(0.95, (ds.origW + dx) / Math.max(1, pageWidth))
              );
        const nextH =
          ds.mode === 'resize-x'
            ? rect.h
            : Math.max(
                minH / Math.max(1, pageHeight),
                Math.min(0.95, (ds.origH + dy) / Math.max(1, pageHeight))
              );
        const nextRect: StickyZoomRect = {
          x: rect.x,
          y: rect.y,
          w: nextW,
          h: nextH,
        };
        onUpdate({
          w: nextW,
          h: nextH,
          zoomPositions: buildZoomRectPatch(note.zoomPositions, zoom, nextRect),
          updatedAt: Date.now(),
        });
      }
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Render hand-drawn strokes inside mini canvas
  useEffect(() => {
    if (!showInkPad && (!note.inkStrokes || note.inkStrokes.length === 0)) {
      return;
    }
    const canvas = inkCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of note.inkStrokes ?? []) {
      if (stroke.points.length < 2) continue;
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(
        stroke.points[0].x * canvas.width,
        stroke.points[0].y * canvas.height
      );
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(
          stroke.points[i].x * canvas.width,
          stroke.points[i].y * canvas.height
        );
      }
      ctx.stroke();
    }
  }, [note.inkStrokes, showInkPad]);

  const insertFormatting = (prefix: string, suffix = '') => {
    const el = bodyRef.current;
    pushUndo();
    if (!el) {
      onUpdate({
        text: `${note.text}${prefix}${suffix}`,
        updatedAt: Date.now(),
      });
      return;
    }
    const start = el.selectionStart ?? note.text.length;
    const end = el.selectionEnd ?? note.text.length;
    const selected = note.text.slice(start, end);
    const next =
      note.text.slice(0, start) +
      prefix +
      (selected || 'text') +
      suffix +
      note.text.slice(end);
    onUpdate({text: next, updatedAt: Date.now()});
  };

  const toggleVoiceRecord = async () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(audioChunksRef.current, {type: 'audio/webm'});
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            onUpdate({
              attachmentAudio: reader.result,
              updatedAt: Date.now(),
            });
          }
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      // Microphone permission denied or unavailable
      setIsRecording(false);
    }
  };

  const handleImageAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdate({attachmentImage: reader.result, updatedAt: Date.now()});
      }
    };
    reader.readAsDataURL(file);
  };

  // Extract [[p.N]] page links from note text
  const pageLinks = Array.from(
    new Set(
      Array.from((note.text || '').matchAll(/\[\[p\.(\d+)\]\]/gi)).map((m) =>
        Number(m[1])
      )
    )
  ).filter((p) => Number.isFinite(p) && p >= 1);

  // Paper pattern CSS background
  const paperBackgroundStyle: React.CSSProperties = (() => {
    const base: React.CSSProperties = {
      backgroundColor: palette.bg,
      borderColor: palette.border,
      color: note.textColor || palette.text,
    };
    const lineTint =
      readingFilter === 'dark'
        ? 'rgba(255,255,255,0.08)'
        : 'rgba(15,23,42,0.09)';
    if (paperStyle === 'lined') {
      base.backgroundImage = `repeating-linear-gradient(transparent, transparent 19px, ${lineTint} 20px)`;
    } else if (paperStyle === 'grid') {
      base.backgroundImage = `linear-gradient(${lineTint} 1px, transparent 1px), linear-gradient(90deg, ${lineTint} 1px, transparent 1px)`;
      base.backgroundSize = '16px 16px';
    } else if (paperStyle === 'index') {
      base.backgroundImage = `linear-gradient(transparent 26px, rgba(220,38,38,0.45) 27px, transparent 28px), repeating-linear-gradient(transparent, transparent 19px, ${lineTint} 20px)`;
    }
    return base;
  })();

  const showConnector =
    Boolean(note.anchorPoint) && (note.showConnector ?? defaultShowConnector);

  const displayTitle =
    note.title?.trim() || (isCommentCard ? 'Comment' : 'Sticky Note');

  return (
    <>
      {/* Optional SVG connector line to anchored text spot */}
      {showConnector && note.anchorPoint && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-hidden="true"
        >
          <line
            x1={note.anchorPoint.x * pageWidth}
            y1={note.anchorPoint.y * pageHeight}
            x2={left + (isCollapsed ? 18 : 12)}
            y2={top + 12}
            stroke={palette.border}
            strokeWidth={1.4}
            strokeDasharray="4 3"
            opacity={0.75}
          />
          <circle
            cx={note.anchorPoint.x * pageWidth}
            cy={note.anchorPoint.y * pageHeight}
            r={3}
            fill={palette.border}
          />
        </svg>
      )}

      {isCollapsed ? (
        /* Collapsed state: small coloured tab/pin OR Index Tab OR Arrow Flag */
        (() => {
          const variant = note.stickyVariant ?? 'note';
          const side = note.edgeSide ?? 'right';
          if (variant === 'index-tab') {
            return (
              <div
                data-sticky-card={note.id}
                data-sticky-variant="index-tab"
                style={{
                  left: side === 'left' ? 0 : undefined,
                  right: side === 'right' ? 0 : undefined,
                  top,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.text,
                  zIndex: note.zOrder ? 20 + note.zOrder : 24,
                }}
                onPointerDown={(e) => handleDragPointerDown('move', e)}
                onContextMenu={openContextMenu}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdate({collapsed: false, updatedAt: Date.now()});
                }}
                className={`absolute inline-flex items-center gap-1 max-w-[132px] px-2.5 py-1 border text-[10.5px] font-bold select-none shadow-md ${
                  side === 'left' ? 'rounded-r-lg border-l-0' : 'rounded-l-lg border-r-0'
                } ${interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                title={`${displayTitle} — Edge Index Tab (click to edit)`}
              >
                {note.locked && <Lock className="w-2.5 h-2.5 shrink-0 opacity-75" />}
                <span className="truncate">{displayTitle}</span>
              </div>
            );
          }
          if (variant === 'arrow-flag') {
            return (
              <div
                data-sticky-card={note.id}
                data-sticky-variant="arrow-flag"
                style={{
                  left,
                  top,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.text,
                  zIndex: note.zOrder ? 20 + note.zOrder : 25,
                  clipPath:
                    side === 'right'
                      ? 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%)'
                      : 'polygon(14px 0, 100% 0, 100% 100%, 14px 100%, 0 50%)',
                }}
                onPointerDown={(e) => handleDragPointerDown('move', e)}
                onContextMenu={openContextMenu}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdate({collapsed: false, updatedAt: Date.now()});
                }}
                className={`absolute inline-flex items-center gap-1 max-w-[190px] py-1 border text-[11px] font-bold select-none shadow-md ${
                  side === 'right' ? 'pl-2.5 pr-5' : 'pl-5 pr-2.5'
                } ${interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}`}
                title={`${displayTitle} — Arrow Flag (click to edit)`}
              >
                {note.locked && <Lock className="w-2.5 h-2.5 shrink-0 opacity-75" />}
                <span className="truncate">{displayTitle}</span>
              </div>
            );
          }
          return (
            <div
              data-sticky-card={note.id}
              style={{
                left,
                top,
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.text,
                zIndex: note.zOrder ? 20 + note.zOrder : 20,
              }}
              onPointerDown={(e) => handleDragPointerDown('move', e)}
              onContextMenu={openContextMenu}
              onClick={(e) => {
                e.stopPropagation();
                onUpdate({collapsed: false, updatedAt: Date.now()});
              }}
              className={`absolute inline-flex items-center gap-1.5 max-w-[175px] px-2 py-1 rounded-full border text-[11px] font-bold select-none transition-transform hover:scale-[1.03] ${
                showShadow ? 'shadow-md' : 'shadow-xs'
              } ${interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'} ${
                note.resolved ? 'opacity-65' : ''
              }`}
              title={`${displayTitle} — Click to expand`}
            >
              {note.locked && <Lock className="w-2.5 h-2.5 shrink-0 opacity-75" />}
              <NoteTypeIcon type={noteType} className="w-3 h-3 shrink-0" />
              <span className="truncate">{displayTitle}</span>
              {note.pinnedEveryPage && (
                <Pin className="w-2.5 h-2.5 shrink-0 opacity-75" />
              )}
            </div>
          );
        })()
      ) : (
        /* Expanded two-part sticky note / comment card */
        <div
          data-sticky-card={note.id}
          data-sticky-variant={note.stickyVariant ?? 'note'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={openContextMenu}
          style={{
            left:
              note.stickyVariant === 'index-tab' && (note.edgeSide ?? 'right') === 'left'
                ? 0
                : note.stickyVariant === 'index-tab' && (note.edgeSide ?? 'right') === 'right'
                  ? undefined
                  : left,
            right:
              note.stickyVariant === 'index-tab' && (note.edgeSide ?? 'right') === 'right'
                ? 0
                : undefined,
            top,
            width: cardWidth,
            height: cardHeight,
            zIndex: showTools || showStyleMenu ? 55 : note.zOrder ? 30 + note.zOrder : 30,
            transform:
              typeof note.rotation === 'number' && note.rotation !== 0
                ? `rotate(${note.rotation}deg)`
                : showTilt
                  ? 'rotate(-0.9deg)'
                  : undefined,
            ...paperBackgroundStyle,
          }}
          className={`group/sticky absolute flex flex-col border ${
            isArrowFlag
              ? note.edgeSide === 'left'
                ? 'rounded-r-md rounded-l-none border-l-[3px]'
                : 'rounded-l-md rounded-r-none border-r-[3px]'
              : isIndexTab
                ? (note.edgeSide ?? 'right') === 'left'
                  ? 'rounded-r-lg border-l-0'
                  : 'rounded-l-lg border-r-0'
                : paperStyle === 'torn'
                  ? 'rounded-t-md rounded-b-none border-b-2 border-dashed'
                  : 'rounded-md'
          } ${showShadow ? 'shadow-[0_4px_14px_rgba(15,23,42,0.14)]' : 'shadow-xs'} ${
            interactive ? 'pointer-events-auto' : 'pointer-events-none'
          } ${highlighted ? 'ff-change-flash' : ''}`}
        >
          {/* Decorative arrow tip for expanded Arrow Flags */}
          {isArrowFlag && (
            <div
              aria-hidden="true"
              style={{
                backgroundColor: palette.bg,
                clipPath:
                  (note.edgeSide ?? 'right') === 'right'
                    ? 'polygon(0 0, 100% 50%, 0 100%)'
                    : 'polygon(100% 0, 0 50%, 100% 100%)',
                width: Math.min(18, Math.max(10, Math.round(cardHeight * 0.45))),
              }}
              className={`pointer-events-none absolute top-0 bottom-0 ${
                (note.edgeSide ?? 'right') === 'right' ? '-right-[11px]' : '-left-[11px]'
              }`}
            />
          )}

          {/* Tape-on-top decorative strip */}
          {paperStyle === 'tape' && (
            <div
              aria-hidden="true"
              className="mx-auto -mt-2 mb-0.5 w-12 h-2.5 rounded-xs bg-amber-100/75 dark:bg-amber-200/30 border border-black/10 pointer-events-none"
            />
          )}

          {/* Hover / active floating micro action bar for compact strips & tabs */}
          {isStripNote ? (
            <div
              onPointerDown={(e) => handleDragPointerDown('move', e)}
              className={`absolute ${
                top < 30 ? 'top-full mt-1' : '-top-6'
              } ${
                isIndexTab && (note.edgeSide ?? 'right') === 'right' ? 'right-0' : 'left-0'
              } z-30 flex items-center gap-0.5 rounded-md border border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-[#18202F]/95 px-1 py-0.5 shadow-sm text-slate-700 dark:text-slate-200 cursor-move select-none transition-opacity ${
                showTools || showStyleMenu
                  ? 'opacity-100 pointer-events-auto'
                  : 'opacity-0 group-hover/sticky:opacity-100 group-focus-within/sticky:opacity-100 pointer-events-none group-hover/sticky:pointer-events-auto group-focus-within/sticky:pointer-events-auto'
              }`}
              title="Drag to move"
            >
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setShowTools((v) => !v)}
                className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${
                  showTools ? 'text-[#D93025]' : ''
                }`}
                title="Customize colour, font & style"
                aria-label="Customize sticky note"
              >
                <Palette className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() =>
                  onUpdate({
                    locked: !note.locked,
                    updatedAt: Date.now(),
                  })
                }
                className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${
                  note.locked ? 'text-[#D93025]' : ''
                }`}
                title={note.locked ? 'Unlock' : 'Lock in place'}
                aria-label={note.locked ? 'Unlock note' : 'Lock note'}
              >
                {note.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  if (!note.locked) onDelete();
                }}
                disabled={Boolean(note.locked)}
                className="p-0.5 rounded hover:bg-red-500/20 hover:text-[#DC2626] cursor-pointer disabled:opacity-30"
                title={note.locked ? 'Unlock before deleting' : 'Delete'}
                aria-label="Delete note"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ) : (
            /* Slim 1-line TITLE row (minimal chrome — drag title to move) */
            <div
              onPointerDown={(e) => handleDragPointerDown('move', e)}
              className="flex items-center gap-1 px-1.5 py-0.5 border-b border-black/[0.08] dark:border-white/10 cursor-move select-none shrink-0"
              title="Drag title to move"
            >
              <NoteTypeIcon type={noteType} className="w-3 h-3 shrink-0 opacity-75" />
              <input
                type="text"
                value={note.title ?? ''}
                placeholder={isCommentCard ? 'Comment…' : 'Title…'}
                onPointerDown={(e) => e.stopPropagation()}
                onFocus={pushUndo}
                onChange={(e) =>
                  onUpdate({title: e.target.value, updatedAt: Date.now()})
                }
                className="flex-1 min-w-0 bg-transparent text-[11px] font-bold focus:outline-none placeholder:opacity-45 truncate"
              />
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setShowTools((v) => !v)}
                className={`p-0.5 rounded hover:bg-black/10 cursor-pointer shrink-0 ${
                  showTools ? 'bg-[#D93025] text-white' : 'opacity-70 hover:opacity-100'
                }`}
                title="Formatting, colours & options"
                aria-label="Customize sticky note"
              >
                <Palette className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() =>
                  onUpdate({
                    collapsed: true,
                    pinnedOpen: false,
                    updatedAt: Date.now(),
                  })
                }
                className="p-0.5 rounded hover:bg-black/10 opacity-65 hover:opacity-100 cursor-pointer shrink-0"
                title="Minimize to pin"
                aria-label="Minimize note"
              >
                <Minimize2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  if (!note.locked) onDelete();
                }}
                disabled={Boolean(note.locked)}
                className="p-0.5 rounded hover:bg-red-500/20 hover:text-[#DC2626] opacity-65 hover:opacity-100 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                title={note.locked ? 'Unlock before deleting' : 'Delete'}
                aria-label="Delete note"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Floating Customize & Formatting Panel (toggled via Palette button so the note itself stays compact & clean!) */}
          {showTools && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                backgroundColor: readingFilter === 'dark' ? '#18202F' : '#FFFFFF',
                width: Math.min(280, Math.max(228, pageWidth - 16)),
                maxHeight: Math.min(340, Math.max(220, pageHeight - 40)),
                ...(top + cardHeight + 280 < pageHeight
                  ? {top: 'calc(100% + 6px)'}
                  : {bottom: 'calc(100% + 6px)'}),
                ...(left + 260 > pageWidth ? {right: 0} : {left: 0}),
              }}
              className="absolute z-[90] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-y-auto text-[10.5px] text-slate-800 dark:text-slate-100 font-sans"
            >
              <div className="flex items-center justify-between gap-1 px-2 py-1 border-b border-slate-200 dark:border-slate-700 shrink-0">
                <span className="font-semibold text-[10.5px]">Note Options</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        locked: !note.locked,
                        updatedAt: Date.now(),
                      })
                    }
                    className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${
                      note.locked ? 'text-[#D93025]' : 'opacity-70'
                    }`}
                    title={note.locked ? 'Unlock note' : 'Lock note in place'}
                    aria-label={note.locked ? 'Unlock note' : 'Lock note'}
                  >
                    {note.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        pinnedOpen: !note.pinnedOpen,
                        collapsed: false,
                        updatedAt: Date.now(),
                      })
                    }
                    className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${
                      note.pinnedOpen ? 'text-[#D93025]' : 'opacity-70'
                    }`}
                    title={note.pinnedOpen ? 'Unpin open' : 'Pin open'}
                    aria-label="Pin open"
                  >
                    {note.pinnedOpen ? <Pin className="w-3 h-3" /> : <PinOff className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowTools(false);
                      setShowStyleMenu(false);
                    }}
                    className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                    aria-label="Close options"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>

          {/* Compact rich-text & options bar */}
          <div className="flex flex-wrap items-center gap-0.5 px-1.5 py-1 border-b border-black/10 dark:border-white/10 text-[10px]">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                applyRichOrWholeStyle(
                  {stickyBold: !note.stickyBold},
                  {bold: !note.stickyBold}
                )
              }
              aria-pressed={Boolean(note.stickyBold)}
              className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${
                note.stickyBold ? 'bg-[#D93025] text-white' : 'hover:bg-black/10'
              }`}
              title="Bold (selection or whole note)"
            >
              B
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                applyRichOrWholeStyle(
                  {stickyItalic: !note.stickyItalic},
                  {italic: !note.stickyItalic}
                )
              }
              aria-pressed={Boolean(note.stickyItalic)}
              className={`px-1.5 py-0.5 rounded italic cursor-pointer ${
                note.stickyItalic ? 'bg-[#D93025] text-white' : 'hover:bg-black/10'
              }`}
              title="Italic (selection or whole note)"
            >
              I
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = clampStickyFontSizePx(chosenFontSizePx - 2);
                applyRichOrWholeStyle({stickyFontSizePx: next}, {fontSizePx: next});
              }}
              className="px-1 py-0.5 rounded hover:bg-black/10 font-semibold cursor-pointer"
              title="Decrease text size"
              aria-label="Decrease sticky font size"
            >
              A-
            </button>
            <span
              data-sticky-font-size-readout="true"
              className="px-1 font-mono tabular-nums text-[9.5px] opacity-80"
              title="Current sticky text size"
            >
              {chosenFontSizePx}px
            </span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const next = clampStickyFontSizePx(chosenFontSizePx + 2);
                applyRichOrWholeStyle({stickyFontSizePx: next}, {fontSizePx: next});
              }}
              className="px-1 py-0.5 rounded hover:bg-black/10 font-semibold cursor-pointer"
              title="Increase text size"
              aria-label="Increase sticky font size"
            >
              A+
            </button>
            <button
              type="button"
              onClick={() => insertFormatting('\n- ', '')}
              className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
              title="Bullet list"
            >
              <List className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => insertFormatting('\n- [ ] ', '')}
              className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
              title="Checklist item"
            >
              <CheckSquare className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setShowPageLinkInput((v) => !v)}
              className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
              title="Link to page"
            >
              <Link2 className="w-3 h-3" />
            </button>
            {undoHistory.length > 0 && (
              <button
                type="button"
                onClick={handleUndo}
                className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                title="Undo edit"
              >
                <Undo2 className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowInkPad((v) => !v)}
              className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${
                showInkPad ? 'bg-black/15' : ''
              }`}
              title="Hand-drawn note pad"
            >
              <PenTool className="w-3 h-3" />
            </button>
            <label
              className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
              title="Attach local image"
            >
              <ImagePlus className="w-3 h-3" />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageAttach}
              />
            </label>
            <button
              type="button"
              onClick={toggleVoiceRecord}
              className={`p-0.5 rounded hover:bg-black/10 cursor-pointer ${
                isRecording ? 'text-[#DC2626] animate-pulse' : ''
              }`}
              title={isRecording ? 'Stop voice clip' : 'Record local voice clip'}
            >
              <Mic className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setShowStyleMenu((v) => !v)}
              className={`ml-auto px-1.5 py-0.5 rounded inline-flex items-center gap-1 font-semibold cursor-pointer ${
                showStyleMenu
                  ? 'bg-[#D93025] text-white'
                  : 'bg-black/[0.07] hover:bg-black/15'
              }`}
              title="Customize note colour, paper style, type, font size & templates"
            >
              <Palette className="w-3 h-3" />
              <span>Customize</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* Direct 1-click Colour Swatches + Custom Colour Picker always visible on card */}
          <div className="flex items-center gap-1 px-2 py-1 border-b border-black/10 dark:border-white/10">
            {STICKY_COLOR_PRESETS.slice(0, 7).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onUpdate({color: c.bg, updatedAt: Date.now()})}
                style={{backgroundColor: c.bg}}
                className={`w-3.5 h-3.5 rounded-full border border-black/25 transition-transform hover:scale-110 cursor-pointer shrink-0 ${
                  note.color.toLowerCase() === c.bg.toLowerCase()
                    ? 'ring-2 ring-offset-1 ring-[#D93025]'
                    : ''
                }`}
                title={`Change colour: ${c.label}`}
                aria-label={`Change colour to ${c.label}`}
              />
            ))}
            <label
              className="w-4 h-4 rounded-full border border-dashed border-black/35 flex items-center justify-center cursor-pointer overflow-hidden shrink-0 ml-0.5"
              title="Pick any custom sticky note colour"
              aria-label="Custom sticky note colour"
            >
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(note.color) ? note.color : '#FEF08A'}
                onChange={(e) =>
                  onUpdate({color: e.target.value, updatedAt: Date.now()})
                }
                className="w-6 h-6 -m-1 cursor-pointer border-0 bg-transparent"
              />
            </label>
            <span className="ml-auto text-[9px] opacity-60 capitalize truncate">
              {paperStyle}
            </span>
          </div>

          {/* Page link helper */}
          {showPageLinkInput && (
            <div className="flex items-center gap-1 px-2 py-1 bg-black/5 text-[10px]">
              <span>Link page:</span>
              <input
                type="number"
                min={1}
                value={pageLinkInput}
                onChange={(e) => setPageLinkInput(e.target.value)}
                placeholder="12"
                className="w-12 px-1 py-0.5 rounded border border-black/20 bg-white/80 text-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  const p = Number(pageLinkInput);
                  if (p >= 1) {
                    insertFormatting(` [[p.${p}]] `, '');
                    setPageLinkInput('');
                    setShowPageLinkInput(false);
                  }
                }}
                className="px-1.5 py-0.5 rounded bg-[#D93025] text-white cursor-pointer"
              >
                Add
              </button>
            </div>
          )}

          {/* Options drawer (all 10 colors + custom, text color, font size, paper styles, note types, templates, pin-every-page, shadow/tilt, flashcard) */}
          {showStyleMenu && (
            <div className="p-2 border-b border-black/10 bg-black/[0.04] space-y-1.5 text-[10px]">
              {/* Variant selector: Sticky Note / Arrow Flag / Index Tab + Flip Side */}
              <div className="flex items-center justify-between gap-1 flex-wrap pb-1 border-b border-black/10">
                <span className="opacity-70">Type:</span>
                <div className="inline-flex rounded border border-black/15 overflow-hidden">
                  {(
                    [
                      {id: 'note', label: 'Note'},
                      {id: 'arrow-flag', label: 'Arrow Flag'},
                      {id: 'index-tab', label: 'Index Tab'},
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        onUpdate({
                          stickyVariant: v.id,
                          edgeSide: note.edgeSide ?? 'right',
                          updatedAt: Date.now(),
                        })
                      }
                      className={`px-1.5 py-0.5 cursor-pointer ${
                        (note.stickyVariant ?? 'note') === v.id
                          ? 'bg-[#D93025] text-white font-semibold'
                          : 'bg-white/50 text-slate-900 hover:bg-white/80'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
                {(note.stickyVariant === 'arrow-flag' ||
                  note.stickyVariant === 'index-tab') && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        edgeSide: (note.edgeSide ?? 'right') === 'right' ? 'left' : 'right',
                        updatedAt: Date.now(),
                      })
                    }
                    className="px-1.5 py-0.5 rounded border border-black/15 bg-white/50 text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                    title="Flip left / right side"
                  >
                    <ArrowLeftRight className="w-2.5 h-2.5" />
                    <span>{(note.edgeSide ?? 'right') === 'right' ? 'Right' : 'Left'}</span>
                  </button>
                )}
              </div>

              {/* Pastel & Classic color swatches */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="opacity-70 mr-0.5">Pastel:</span>
                {STICKY_PASTEL_PRESETS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdate({color: c.bg, updatedAt: Date.now()})}
                    style={{backgroundColor: c.bg}}
                    className={`w-4 h-4 rounded-full border border-black/25 cursor-pointer ${
                      note.color.toLowerCase() === c.bg.toLowerCase()
                        ? 'ring-2 ring-[#D93025]'
                        : ''
                    }`}
                    title={c.label}
                  />
                ))}
              </div>

              {/* Neon color swatches + custom color wheel */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="opacity-70 mr-0.5">Neon:</span>
                {STICKY_NEON_PRESETS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdate({color: c.bg, updatedAt: Date.now()})}
                    style={{backgroundColor: c.bg}}
                    className={`w-4 h-4 rounded-full border border-black/30 cursor-pointer ${
                      note.color.toLowerCase() === c.bg.toLowerCase()
                        ? 'ring-2 ring-[#D93025]'
                        : ''
                    }`}
                    title={c.label}
                  />
                ))}
                <label
                  className="px-1.5 py-0.5 rounded border border-black/20 bg-white/60 text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  title="Pick any custom sticky background colour"
                >
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(note.color) ? note.color : '#FEF08A'}
                    onChange={(e) =>
                      onUpdate({color: e.target.value, updatedAt: Date.now()})
                    }
                    className="w-3.5 h-3.5 border-0 bg-transparent cursor-pointer"
                  />
                  <span>Custom</span>
                </label>
              </div>

              {/* Stacking & duplicate quick actions (accessible without right-click on tablets) */}
              <div className="flex items-center gap-1 flex-wrap pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({zOrder: (note.zOrder ?? 1) + 1, updatedAt: Date.now()})
                  }
                  className="px-1.5 py-0.5 rounded border border-black/15 bg-white/50 text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                  title="Bring to front"
                >
                  <ArrowUp className="w-2.5 h-2.5" />
                  <span>Front</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      zOrder: Math.max(0, (note.zOrder ?? 1) - 1),
                      updatedAt: Date.now(),
                    })
                  }
                  className="px-1.5 py-0.5 rounded border border-black/15 bg-white/50 text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                  title="Send to back"
                >
                  <ArrowDown className="w-2.5 h-2.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      rotation: (((note.rotation ?? 0) + 15 + 45) % 90) - 45,
                      updatedAt: Date.now(),
                    })
                  }
                  className="px-1.5 py-0.5 rounded border border-black/15 bg-white/50 text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                  title="Rotate note tilt"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Tilt</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({locked: !note.locked, updatedAt: Date.now()})
                  }
                  className="px-1.5 py-0.5 rounded border border-black/15 bg-white/50 text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                  title={note.locked ? 'Unlock note' : 'Lock note'}
                >
                  {note.locked ? <Unlock className="w-2.5 h-2.5" /> : <Lock className="w-2.5 h-2.5" />}
                  <span>{note.locked ? 'Unlock' : 'Lock'}</span>
                </button>
                {onDuplicate && (
                  <button
                    type="button"
                    onClick={() => onDuplicate()}
                    className="px-1.5 py-0.5 rounded border border-black/15 bg-white/50 text-slate-900 inline-flex items-center gap-0.5 cursor-pointer"
                    title="Duplicate note"
                  >
                    <Copy className="w-2.5 h-2.5" />
                    <span>Duplicate</span>
                  </button>
                )}
              </div>

              {/* Scope: Selected text vs Whole note */}
              <div className="flex items-center justify-between gap-1 pb-0.5">
                <span className="opacity-70">Apply format to:</span>
                <div className="inline-flex rounded border border-black/15 overflow-hidden">
                  <button
                    type="button"
                    data-sticky-scope="whole"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setApplyScope('whole')}
                    className={`px-1.5 py-0.5 cursor-pointer ${
                      applyScope === 'whole'
                        ? 'bg-[#D93025] text-white font-semibold'
                        : 'hover:bg-black/5'
                    }`}
                  >
                    Whole note
                  </button>
                  <button
                    type="button"
                    data-sticky-scope="selection"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setApplyScope('selection')}
                    className={`px-1.5 py-0.5 cursor-pointer ${
                      applyScope === 'selection'
                        ? 'bg-[#D93025] text-white font-semibold'
                        : 'hover:bg-black/5'
                    }`}
                  >
                    Selection
                    {selectionRange.end > selectionRange.start
                      ? ` (${selectionRange.end - selectionRange.start})`
                      : ''}
                  </button>
                </div>
              </div>

              {/* Sticky Font Family + Align */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="opacity-70">Font:</span>
                <button
                  type="button"
                  data-sticky-font-picker-btn="true"
                  onClick={() => setShowFontPicker((v) => !v)}
                  className="min-h-[32px] px-1.5 rounded border border-black/20 bg-white/90 hover:bg-white text-slate-900 text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  title="Open full Font Picker with search, favourites & previews"
                >
                  <span className="font-bold text-[#D93025]">Aa</span>
                  <span style={{fontFamily: stickyFontSpec.cssFamily}}>
                    {stickyFontSpec.shortLabel}
                  </span>
                </button>
                <select
                  data-sticky-font-select="true"
                  aria-label="Sticky font family"
                  value={stickyFontFamily}
                  onChange={(e) => {
                    const nextFont = e.target.value as NotebookFontFamily;
                    applyRichOrWholeStyle(
                      {stickyFontFamily: nextFont},
                      {fontFamily: nextFont}
                    );
                  }}
                  style={{fontFamily: stickyFontSpec.cssFamily}}
                  className="flex-1 min-w-[80px] h-6 px-1.5 rounded border border-black/20 bg-white/80 text-slate-900 text-[10.5px] cursor-pointer"
                >
                  {(() => {
                    const all = getAllAvailableFonts();
                    const favs = favouriteFonts
                      .map((id) => all.find((f) => f.id === id))
                      .filter((f): f is (typeof all)[number] => Boolean(f));
                    const custom = all.filter((f) => f.isCustom);
                    const bundled = all.filter((f) => !f.isCustom && !f.isSystem);
                    const system = all.filter((f) => f.isSystem);
                    return (
                      <>
                        {favs.length > 0 && (
                          <optgroup label="★ Favorite Fonts">
                            {favs.map((f) => (
                              <option key={`fav-${f.id}`} value={f.id}>
                                ★ {f.shortLabel}
                                {f.isCustom ? ' (Imported)' : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {custom.length > 0 && (
                          <optgroup label="Imported Fonts">
                            {custom.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.shortLabel}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Bundled Fonts">
                          {bundled.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.shortLabel}
                            </option>
                          ))}
                        </optgroup>
                        {system.length > 0 && (
                          <optgroup label="My Laptop Fonts">
                            {system.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.shortLabel}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    );
                  })()}
                </select>
                {showFontPicker &&
                  createPortal(
                    <div
                      className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-3 bg-black/20 max-h-[100dvh] ff-modal-backdrop-enter"
                      onClick={() => setShowFontPicker(false)}
                    >
                    <div className="flex flex-col max-h-full max-w-full min-h-0 ff-modal-enter" onClick={(e) => e.stopPropagation()}>
                      <FontPicker
                        mode="popover"
                        className="min-h-0 max-h-full"
                        title="Sticky Note & Sticker Font"
                        contextLabel={
                          applyScope === 'selection'
                            ? 'Applies to selected text'
                            : 'Applies to this sticky note'
                        }
                        value={{
                          fontFamily: stickyFontFamily,
                          fontSizePx: chosenFontSizePx,
                          bold: Boolean(note.stickyBold),
                          italic: Boolean(note.stickyItalic),
                          color: palette.text,
                        }}
                        availableScopes={['selection', 'box']}
                        activeScope={applyScope === 'selection' ? 'selection' : 'box'}
                        onScopeChange={(sc) =>
                          setApplyScope(sc === 'selection' ? 'selection' : 'whole')
                        }
                        compact={true}
                        onChange={(patch) => {
                          const notePatch: Record<string, unknown> = {};
                          const richPatch: Record<string, unknown> = {};
                          if (patch.fontFamily) {
                            notePatch.stickyFontFamily =
                              patch.fontFamily as NotebookFontFamily;
                            richPatch.fontFamily =
                              patch.fontFamily as NotebookFontFamily;
                          }
                          if (patch.fontSizePx !== undefined) {
                            const clamped = clampStickyFontSizePx(patch.fontSizePx);
                            notePatch.stickyFontSizePx = clamped;
                            richPatch.fontSizePx = clamped;
                          }
                          if (patch.bold !== undefined) {
                            notePatch.stickyBold = patch.bold;
                            richPatch.bold = patch.bold;
                          }
                          if (patch.italic !== undefined) {
                            notePatch.stickyItalic = patch.italic;
                            richPatch.italic = patch.italic;
                          }
                          if (patch.color !== undefined) {
                            richPatch.color = patch.color;
                          }
                          applyRichOrWholeStyle(notePatch, richPatch);
                        }}
                        onClose={() => setShowFontPicker(false)}
                      />
                    </div>
                  </div>,
                    document.body
                  )}
                <div className="inline-flex rounded border border-black/15 overflow-hidden">
                  {(
                    [
                      {id: 'left', icon: AlignLeft, label: 'Align left'},
                      {id: 'center', icon: AlignCenter, label: 'Align center'},
                      {id: 'right', icon: AlignRight, label: 'Align right'},
                    ] as const
                  ).map(({id, icon: Icon, label}) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        onUpdate({stickyTextAlign: id, updatedAt: Date.now()})
                      }
                      aria-label={label}
                      title={label}
                      className={`p-1 cursor-pointer ${
                        stickyTextAlign === id
                          ? 'bg-[#D93025] text-white'
                          : 'hover:bg-black/5'
                      }`}
                    >
                      <Icon className="w-2.5 h-2.5" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Size Slider (8..72 px) + S / M / L / XL presets */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor={`sticky-fs-${note.id}`}
                    className="opacity-70"
                  >
                    Font size
                  </label>
                  <div className="flex items-center gap-0.5">
                    {STICKY_SIZE_PRESETS.map((sz) => (
                      <button
                        key={sz.id}
                        type="button"
                        data-sticky-size-preset={sz.id}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          applyRichOrWholeStyle(
                            {
                              stickyFontSizePx: sz.px,
                              stickyFontSize:
                                sz.id === 'xl' ? 'lg' : sz.id,
                            },
                            {fontSizePx: sz.px}
                          )
                        }
                        className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                          chosenFontSizePx === sz.px
                            ? 'border-[#D93025] bg-[#D93025]/15 font-bold'
                            : 'border-black/15 hover:bg-black/5'
                        }`}
                        title={`${sz.label} (${sz.px} px)`}
                      >
                        {sz.label}
                      </button>
                    ))}
                    <span className="font-mono tabular-nums ml-1">
                      {chosenFontSizePx}px
                    </span>
                  </div>
                </div>
                <input
                  id={`sticky-fs-${note.id}`}
                  data-sticky-font-size-slider="true"
                  type="range"
                  min={8}
                  max={72}
                  step={1}
                  value={chosenFontSizePx}
                  onMouseDown={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const px = clampStickyFontSizePx(Number(e.target.value));
                    applyRichOrWholeStyle(
                      {stickyFontSizePx: px},
                      {fontSizePx: px}
                    );
                  }}
                  className="w-full accent-[#D93025] cursor-pointer"
                />
              </div>

              {/* Line Height (1.1..2.0) + Fit Text to Sticker */}
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1 flex-1 min-w-0">
                  <span className="opacity-70 shrink-0">Line:</span>
                  <input
                    data-sticky-line-height-slider="true"
                    type="range"
                    min={1.1}
                    max={2.0}
                    step={0.05}
                    value={stickyLineHeight}
                    onChange={(e) =>
                      onUpdate({
                        stickyLineHeight: Number(e.target.value),
                        updatedAt: Date.now(),
                      })
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[9.5px] shrink-0">
                    {stickyLineHeight.toFixed(2)}
                  </span>
                </label>
                <label className="inline-flex items-center gap-1 shrink-0 cursor-pointer">
                  <input
                    data-sticky-fit-text="true"
                    type="checkbox"
                    checked={fitTextToSticker}
                    onChange={(e) =>
                      onUpdate({
                        fitTextToSticker: e.target.checked,
                        updatedAt: Date.now(),
                      })
                    }
                  />
                  <span>Fit text</span>
                </label>
              </div>

              {/* Text Ink Color */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="opacity-70">Ink:</span>
                {['#1E293B', '#DC2626', '#2563EB', '#15803D', '#7C3AED', '#F8FAFC'].map(
                  (tc) => (
                    <button
                      key={tc}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        applyRichOrWholeStyle({textColor: tc}, {color: tc})
                      }
                      style={{backgroundColor: tc}}
                      className={`w-3.5 h-3.5 rounded-xs border border-black/25 cursor-pointer ${
                        note.textColor?.toLowerCase() === tc.toLowerCase()
                          ? 'ring-2 ring-[#D93025]'
                          : ''
                      }`}
                      title={`Text ${tc}`}
                    />
                  )
                )}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    applyRichOrWholeStyle(
                      {textColor: undefined},
                      {color: undefined}
                    )
                  }
                  className="px-1 py-0.5 rounded border border-black/15 hover:bg-black/5 cursor-pointer"
                  title="Auto readable text colour"
                >
                  Auto
                </button>
              </div>

              {/* Paper styles */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="opacity-70">Paper:</span>
                {STICKY_PAPER_STYLES.map((ps) => (
                  <button
                    key={ps.id}
                    type="button"
                    onClick={() =>
                      onUpdate({paperStyle: ps.id, updatedAt: Date.now()})
                    }
                    className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                      paperStyle === ps.id
                        ? 'border-[#D93025] bg-[#D93025]/15 font-semibold'
                        : 'border-black/15 hover:bg-black/5'
                    }`}
                  >
                    {ps.label}
                  </button>
                ))}
              </div>

              {/* Note Types */}
              <div className="flex items-center gap-1 flex-wrap">
                <span className="opacity-70">Type:</span>
                {STICKY_NOTE_TYPES.map((nt) => (
                  <button
                    key={nt.id}
                    type="button"
                    onClick={() =>
                      onUpdate({noteType: nt.id, updatedAt: Date.now()})
                    }
                    className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                      noteType === nt.id
                        ? 'border-[#D93025] bg-[#D93025]/15 font-semibold'
                        : 'border-black/15 hover:bg-black/5'
                    }`}
                  >
                    {nt.label}
                  </button>
                ))}
              </div>

              {/* Templates */}
              {!isCommentCard && (
                <div className="flex items-center gap-1 flex-wrap">
                  <span className="opacity-70">Template:</span>
                  {(
                    Object.keys(STICKY_NOTE_TEMPLATES) as StickyNoteTemplate[]
                  ).map((tk) => (
                    <button
                      key={tk}
                      type="button"
                      onClick={() => {
                        pushUndo();
                        const tpl = STICKY_NOTE_TEMPLATES[tk];
                        onUpdate({
                          noteTemplate: tk,
                          noteType: tpl.noteType,
                          title: note.title?.trim() ? note.title : tpl.title,
                          text: note.text?.trim()
                            ? `${note.text}\n${tpl.body}`
                            : tpl.body,
                          updatedAt: Date.now(),
                        });
                      }}
                      className="px-1.5 py-0.5 rounded border border-black/15 hover:bg-black/5 cursor-pointer"
                    >
                      {STICKY_NOTE_TEMPLATES[tk].label}
                    </button>
                  ))}
                </div>
              )}

              {/* Toggles */}
              <div className="flex items-center gap-2 flex-wrap pt-0.5">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={note.shadow ?? true}
                    onChange={(e) =>
                      onUpdate({shadow: e.target.checked, updatedAt: Date.now()})
                    }
                  />
                  Shadow
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(note.tilt)}
                    onChange={(e) =>
                      onUpdate({tilt: e.target.checked, updatedAt: Date.now()})
                    }
                  />
                  Tilt
                </label>
                {!isCommentCard && (
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(note.pinnedEveryPage)}
                      onChange={(e) =>
                        onUpdate({
                          pinnedEveryPage: e.target.checked,
                          updatedAt: Date.now(),
                        })
                      }
                    />
                    Pin to all pages
                  </label>
                )}
                {note.anchorPoint && (
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={note.showConnector ?? defaultShowConnector}
                      onChange={(e) =>
                        onUpdate({
                          showConnector: e.target.checked,
                          updatedAt: Date.now(),
                        })
                      }
                    />
                    Connector
                  </label>
                )}
                {onLinkFlashcard && (
                  <button
                    type="button"
                    onClick={() => onLinkFlashcard(note)}
                    className="px-1.5 py-0.5 rounded bg-[#D93025]/15 text-[#D93025] font-medium cursor-pointer"
                  >
                    {note.flashcardId ? 'Flashcard linked' : 'Link flashcard'}
                  </button>
                )}
              </div>
            </div>
          )}
            </div>
          )}

          {/* Part 2: Clean Paper BODY area (fills exact resized box size!) */}
          <div className={`flex-1 flex flex-col min-h-0 overflow-hidden ${isStripNote ? 'px-1.5 py-0.5 gap-0.5' : 'p-1.5 gap-1'}`}>
            <div className="relative flex-1 min-h-0">
              {hasValidRichSegments && (
                <div
                  ref={mirrorRef}
                  aria-hidden="true"
                  data-sticky-rich-mirror="true"
                  style={{
                    fontFamily: stickyFontSpec.cssFamily,
                    fontSize: `${displayFontSizePx}px`,
                    lineHeight: stickyLineHeight,
                    textAlign: stickyTextAlign,
                    color: note.textColor || palette.text,
                  }}
                  className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words"
                >
                  {note.stickyRichSegments!.map((seg, idx) => {
                    const segSpec = seg.fontFamily
                      ? resolveFontSpec(seg.fontFamily)
                      : stickyFontSpec;
                    const segSize =
                      typeof seg.fontSizePx === 'number' && !fitTextToSticker
                        ? seg.fontSizePx
                        : displayFontSizePx;
                    return (
                      <span
                        key={idx}
                        style={{
                          fontFamily: segSpec.cssFamily,
                          fontSize: `${segSize}px`,
                          fontWeight: seg.bold ?? note.stickyBold ? 700 : 400,
                          fontStyle:
                            seg.italic ?? note.stickyItalic ? 'italic' : 'normal',
                          color: seg.color || note.textColor || palette.text,
                        }}
                      >
                        {seg.text}
                      </span>
                    );
                  })}
                </div>
              )}
              <textarea
                ref={bodyRef}
                data-sticky-body-input="true"
                value={note.text}
                onFocus={pushUndo}
                onBlur={() => {
                  const before = lastConvertedTextRef.current;
                  if (before && before !== (note.text ?? '')) {
                    learnFromTextEdit(before, note.text ?? '');
                    lastConvertedTextRef.current = null;
                  }
                }}
                onSelect={updateTextareaSelection}
                onKeyUp={updateTextareaSelection}
                onMouseUp={updateTextareaSelection}
                onScroll={(e) => {
                  if (mirrorRef.current) {
                    mirrorRef.current.scrollTop = e.currentTarget.scrollTop;
                  }
                }}
                onChange={(e) => {
                  const nextText = e.target.value;
                  const nextSegments = syncStickySegmentsOnTextChange(
                    note.text ?? '',
                    nextText,
                    hasValidRichSegments ? note.stickyRichSegments : undefined,
                    baseSegmentStyle
                  );
                  onUpdate({
                    text: nextText,
                    ...(nextSegments ? {stickyRichSegments: nextSegments} : {}),
                    updatedAt: Date.now(),
                  });
                }}
                placeholder={
                  isStripNote
                    ? isIndexTab
                      ? 'Tab…'
                      : isArrowFlag
                        ? 'Flag…'
                        : 'Note…'
                    : isCommentCard
                      ? 'Write comment…'
                      : 'Write note…'
                }
                style={{
                  fontFamily: stickyFontSpec.cssFamily,
                  fontSize: `${displayFontSizePx}px`,
                  fontWeight: note.stickyBold ? 700 : isArrowFlag || isIndexTab ? 600 : 400,
                  fontStyle: note.stickyItalic ? 'italic' : 'normal',
                  textAlign: isArrowFlag || isIndexTab ? 'center' : stickyTextAlign,
                  lineHeight: stickyLineHeight,
                  color: hasValidRichSegments
                    ? 'transparent'
                    : note.textColor || palette.text,
                  caretColor: note.textColor || palette.text,
                }}
                className="relative z-10 w-full h-full min-h-0 resize-none bg-transparent focus:outline-none overflow-y-auto"
              />
            </div>

            {/* Clickable page links */}
            {pageLinks.length > 0 && onJumpToPage && (
              <div className="flex flex-wrap gap-1">
                {pageLinks.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onJumpToPage(p)}
                    className="px-1.5 py-0.5 rounded bg-black/10 hover:bg-black/20 text-[10px] font-medium cursor-pointer"
                  >
                    Jump to p.{p}
                  </button>
                ))}
              </div>
            )}

            {/* Hand-drawn stylus mini-pad */}
            {(showInkPad || (note.inkStrokes && note.inkStrokes.length > 0)) && (
              <div className="relative rounded border border-black/15 bg-white/40 dark:bg-black/20 overflow-hidden">
                <canvas
                  ref={inkCanvasRef}
                  width={220}
                  height={76}
                  className="w-full h-[76px] touch-none cursor-crosshair block"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const rectBox = e.currentTarget.getBoundingClientRect();
                    const pt = {
                      x: (e.clientX - rectBox.left) / Math.max(1, rectBox.width),
                      y: (e.clientY - rectBox.top) / Math.max(1, rectBox.height),
                    };
                    activeStrokeRef.current = {
                      color: note.textColor || palette.text,
                      width: 2,
                      points: [pt],
                    };
                  }}
                  onPointerMove={(e) => {
                    if (!activeStrokeRef.current) return;
                    const rectBox = e.currentTarget.getBoundingClientRect();
                    const pt = {
                      x: (e.clientX - rectBox.left) / Math.max(1, rectBox.width),
                      y: (e.clientY - rectBox.top) / Math.max(1, rectBox.height),
                    };
                    activeStrokeRef.current.points.push(pt);
                    const ctx = e.currentTarget.getContext('2d');
                    if (ctx) {
                      const pts = activeStrokeRef.current.points;
                      const prev = pts[pts.length - 2];
                      ctx.beginPath();
                      ctx.strokeStyle = activeStrokeRef.current.color;
                      ctx.lineWidth = activeStrokeRef.current.width;
                      ctx.lineCap = 'round';
                      ctx.moveTo(
                        prev.x * e.currentTarget.width,
                        prev.y * e.currentTarget.height
                      );
                      ctx.lineTo(
                        pt.x * e.currentTarget.width,
                        pt.y * e.currentTarget.height
                      );
                      ctx.stroke();
                    }
                  }}
                  onPointerUp={() => {
                    if (!activeStrokeRef.current) return;
                    const finished = activeStrokeRef.current;
                    activeStrokeRef.current = null;
                    onUpdate({
                      inkStrokes: [...(note.inkStrokes ?? []), finished],
                      updatedAt: Date.now(),
                    });
                  }}
                />
                {note.inkStrokes && note.inkStrokes.length > 0 && (
                  <div className="flex items-center justify-end gap-1 px-1.5 py-1 border-t border-black/10 bg-black/[0.04]">
                    <button
                      type="button"
                      disabled={inkConverting}
                      onClick={async (e) => {
                        e.stopPropagation();
                        const rawStrokes = note.inkStrokes ?? [];
                        if (rawStrokes.length === 0) return;
                        setInkConverting(true);
                        try {
                          const stylusStrokes = rawStrokes.map((rs, idx) => ({
                            id: `sn-ink-${idx}-${Date.now()}`,
                            pageNumber: note.pageNumber,
                            surface: 'pdf' as const,
                            tool: 'pen' as const,
                            color: rs.color || '#141B29',
                            width: Math.max(2, rs.width || 2),
                            opacity: 1,
                            createdAt: Date.now(),
                            points: rs.points.map((pt, pIdx) => ({
                              x: pt.x,
                              y: pt.y,
                              p: 0.5,
                              t: pIdx * 12,
                            })),
                          }));
                          const hwPrefs = loadPreferences().handwritingSettings;
                          const res = await recognizeStrokes(stylusStrokes, {
                            language: hwPrefs?.language ?? 'eng',
                            preferredEngine: hwPrefs?.preferredEngine ?? 'auto',
                            caseMode: hwPrefs?.caseMode ?? 'preserve',
                            pageWords: extractWordsFromText(note.text),
                            surfaceWidth: 220,
                            surfaceHeight: 76,
                          });
                          const recognized = res.text.trim();
                          if (!recognized) {
                            setInkStatus('Could not read ink — try writing clearer or pick a different engine in Settings.');
                            window.setTimeout(() => setInkStatus(null), 5000);
                            return;
                          }
                          const prevText = note.text ?? '';
                          const nextText = prevText.trim()
                            ? `${prevText.trimEnd()}\n${recognized}`
                            : recognized;
                          lastConvertedTextRef.current = nextText;
                          setInkStatus(`Recognized with ${res.engineLabel}`);
                          window.setTimeout(() => setInkStatus(null), 5000);
                          setInkUndoSnapshot({
                            prevText,
                            prevStrokes: rawStrokes,
                          });
                          onUpdate({
                            text: nextText,
                            inkStrokes: [],
                            updatedAt: Date.now(),
                          });
                          window.setTimeout(() => setInkUndoSnapshot(null), 6500);
                        } catch {
                          setInkStatus('Recognition failed — strokes kept safely.');
                          window.setTimeout(() => setInkStatus(null), 5000);
                        } finally {
                          setInkConverting(false);
                        }
                      }}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-50 text-white text-[9px] font-semibold cursor-pointer"
                      title="Convert sticky note ink to text"
                    >
                      {inkConverting ? (
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-2.5 h-2.5" />
                      )}
                      <span>{inkConverting ? 'Reading…' : 'To text'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({inkStrokes: [], updatedAt: Date.now()})
                      }
                      className="px-1 py-0.5 rounded bg-black/50 text-white text-[9px] cursor-pointer"
                    >
                      Clear ink
                    </button>
                  </div>
                )}
              </div>
            )}

            {inkStatus && (
              <div
                data-sticky-ink-status="true"
                className="px-2 py-0.5 rounded bg-black/10 text-[9.5px] opacity-85"
              >
                {inkStatus}
              </div>
            )}

            {inkUndoSnapshot && (
              <div
                data-sticky-ink-undo="true"
                className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#141B29] text-white text-[10px]"
              >
                <span>Converted to text</span>
                <button
                  type="button"
                  onClick={() => {
                    lastConvertedTextRef.current = null;
                    onUpdate({
                      text: inkUndoSnapshot.prevText,
                      inkStrokes: inkUndoSnapshot.prevStrokes,
                      updatedAt: Date.now(),
                    });
                    setInkUndoSnapshot(null);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[#D93025] text-white font-semibold cursor-pointer"
                >
                  Undo
                </button>
              </div>
            )}

            {/* Local image attachment */}
            {note.attachmentImage && (
              <div className="relative">
                <img
                  src={note.attachmentImage}
                  alt="Note attachment"
                  className="max-h-24 rounded border border-black/15 object-contain"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({attachmentImage: undefined, updatedAt: Date.now()})
                  }
                  className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white cursor-pointer"
                  aria-label="Remove image"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            )}

            {/* Local voice clip attachment */}
            {note.attachmentAudio && (
              <div className="flex items-center gap-1">
                <audio
                  controls
                  src={note.attachmentAudio}
                  className="h-7 flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({attachmentAudio: undefined, updatedAt: Date.now()})
                  }
                  className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                  aria-label="Remove voice clip"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Footer: tags & done checkbox shown when Options open or explicitly present (never bloats small notes!) */}
          {(showTools || (note.tags && note.tags.length > 0)) && !isStripNote && (
            <div className="flex items-center justify-between gap-1 px-1.5 py-0.5 border-t border-black/[0.08] dark:border-white/10 text-[9.5px] shrink-0">
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
                <Tag className="w-2.5 h-2.5 shrink-0 opacity-60" />
                {(note.tags ?? []).map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-0.5 px-1 rounded bg-black/10 shrink-0"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          tags: (note.tags ?? []).filter((x) => x !== t),
                          updatedAt: Date.now(),
                        })
                      }
                      className="cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {showTools && (
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && tagInput.trim()) {
                        e.preventDefault();
                        const clean = tagInput.trim().replace(/^#/, '');
                        const nextTags = Array.from(
                          new Set([...(note.tags ?? []), clean])
                        );
                        onUpdate({tags: nextTags, updatedAt: Date.now()});
                        setTagInput('');
                      }
                    }}
                    placeholder="+tag"
                    className="w-12 bg-transparent focus:outline-none placeholder:opacity-50"
                  />
                )}
              </div>

              {showTools && (
                <label className="inline-flex items-center gap-1 shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(note.resolved)}
                    onChange={(e) =>
                      onUpdate({resolved: e.target.checked, updatedAt: Date.now()})
                    }
                  />
                  <span>Done</span>
                </label>
              )}
            </div>
          )}

          {/* Free multi-edge resize handles (bottom-right corner + right edge + bottom edge) */}
          {interactive && !note.locked && (
            <>
              <div
                onPointerDown={(e) => handleDragPointerDown('resize-x', e)}
                className="absolute top-1 bottom-2 -right-1 w-2.5 cursor-ew-resize touch-none opacity-0 group-hover/sticky:opacity-100"
                title="Drag edge to resize width"
                aria-hidden="true"
              />
              <div
                onPointerDown={(e) => handleDragPointerDown('resize-y', e)}
                className="absolute left-1 right-2 -bottom-1 h-2.5 cursor-ns-resize touch-none opacity-0 group-hover/sticky:opacity-100"
                title="Drag edge to resize height"
                aria-hidden="true"
              />
              <div
                data-sticky-resize-handle="true"
                onPointerDown={(e) => handleDragPointerDown('resize', e)}
                className="absolute -bottom-1 -right-1 w-4 h-4 cursor-nwse-resize touch-none flex items-end justify-end p-0.5 opacity-55 hover:opacity-100 transition-opacity"
                title="Drag corner to resize freely"
              >
                <svg width="9" height="9" viewBox="0 0 10 10">
                  <path
                    d="M9 1L1 9M9 5L5 9"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            </>
          )}
        </div>
      )}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="menu"
            aria-label="Sticky note actions"
            data-sticky-context-menu="true"
            onPointerDown={(e) => e.stopPropagation()}
            style={{left: contextMenu.x, top: contextMenu.y}}
            className="fixed z-[1000] min-w-[168px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18202F] shadow-xl py-1 text-xs font-sans text-slate-800 dark:text-slate-100 select-none ff-popover-enter"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                if (onBringToFront) onBringToFront();
                else onUpdate({zOrder: (note.zOrder ?? 1) + 1, updatedAt: Date.now()});
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5 opacity-70" />
              <span>Bring to front</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                if (onSendToBack) onSendToBack();
                else
                  onUpdate({
                    zOrder: Math.max(0, (note.zOrder ?? 1) - 1),
                    updatedAt: Date.now(),
                  });
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5 opacity-70" />
              <span>Send to back</span>
            </button>
            {(note.stickyVariant === 'arrow-flag' ||
              note.stickyVariant === 'index-tab') && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onUpdate({
                    edgeSide: (note.edgeSide ?? 'right') === 'right' ? 'left' : 'right',
                    updatedAt: Date.now(),
                  });
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 opacity-70" />
                <span>Flip left / right</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                onUpdate({locked: !note.locked, updatedAt: Date.now()});
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
            >
              {note.locked ? (
                <Unlock className="w-3.5 h-3.5 opacity-70" />
              ) : (
                <Lock className="w-3.5 h-3.5 opacity-70" />
              )}
              <span>{note.locked ? 'Unlock' : 'Lock in place'}</span>
            </button>
            {onDuplicate && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setContextMenu(null);
                  onDuplicate();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 opacity-70" />
                <span>Duplicate</span>
              </button>
            )}
            <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
            <button
              type="button"
              role="menuitem"
              disabled={Boolean(note.locked)}
              onClick={() => {
                setContextMenu(null);
                if (!note.locked) onDelete();
              }}
              className="w-full px-3 py-1.5 text-left hover:bg-red-50 dark:hover:bg-red-950/40 text-[#DC2626] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{note.locked ? 'Locked (unlock to delete)' : 'Delete'}</span>
            </button>
          </div>,
          document.body
        )}
    </>
  );
};
