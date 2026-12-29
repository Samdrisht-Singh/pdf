import {
  GripHorizontal,
  PenLine,
  Plus,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  computeMindMapConnectors,
  computeTemplateGridMetrics,
  shouldHideZoneLabelBand,
  type TemplateDefinition,
  type TemplateGridMetrics,
  type TemplatePageInstance,
  type TemplateZoneDef,
} from '../engines/templatesEngine';
import {
  getPaperThemeById,
  LINE_SPACING_PX,
} from '../engines/notebookPdfCreatorEngine';
import type {
  NotebookCustomTheme,
  NotebookFontFamily,
  StylusSettings,
  StylusStroke,
} from '../types/document';
import {
  getThemeLineAlignment,
  getWritingStyleForTemplate,
  hexToRgba,
  isHexDark,
  notebookFontFamilyCss,
} from '../utils/notebookTheme';
import {
  getDeterministicWordJitter,
  resolveEffectiveInkColor,
  splitWordsPreservingWhitespace,
} from '../engines/handwritingFontsEngine';
import {
  extractWordsFromText,
  learnFromTextEdit,
} from '../engines/handwritingLexiconEngine';
import {recognizeStrokes} from '../engines/handwritingRecognitionEngine';
import {WordPageEditor} from './WordPageEditor';
import {loadPreferences} from '../utils/storage';
import {StylusInkLayer} from './StylusInkLayer';

export interface TemplatePageProps {
  instance: TemplatePageInstance;
  def: TemplateDefinition;
  theme: NotebookCustomTheme;
  stylusSettings: StylusSettings;
  width: number;
  height: number;
  readOnly?: boolean;
  /** Disables browser spell-check wavy underlines in template fields (default false) */
  spellCheck?: boolean;
  /** External controlled drawMode (used by TemplateStudioModal); if omitted, managed locally */
  drawMode?: boolean;
  onDrawModeChange?: (next: boolean) => void;
  /** When mounted on an existing PDF page canvas, keep paper backdrop crisp & mask only zone labels/Mind Map */
  overlayOnPdf?: boolean;
  performanceMode?: boolean;
  /** Show compact floating Type/Stylus + Mind Map Add Branch bar */
  showMiniToolbar?: boolean;
  /** Optional 1-click handler to turn off an active PDF overlay without deleting the sheet */
  onDismissOverlay?: () => void;
  /** Explicitly remove this template layer from the current page (with undo/safety) */
  onRemoveTemplate?: () => void;
  /** Default font preference fallback for newly opened pages/templates */
  defaultWritingFont?: NotebookFontFamily;
  /** Disable pointer interaction on text fields while markup/draw/shape tools are active */
  disableTextInteraction?: boolean;
  onChange: (updated: TemplatePageInstance) => void;
}

type DragAction =
  | {
      kind: 'move';
      zoneId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'resize';
      zoneId: string;
      startX: number;
      startY: number;
      origW: number;
      origH: number;
    };

function buildWritingLinesBackground(
  paperId: string,
  theme: NotebookCustomTheme,
  grid: TemplateGridMetrics,
  darkPaper = false
): React.CSSProperties {
  const lc = hexToRgba(theme.lineColor, darkPaper ? 0.52 : 0.34);
  const s = grid.lineUnitPx;
  const r = grid.ruleOffsetInLinePx;
  if (paperId === 'blank' || paperId === 'mindmap') return {};
  if (paperId === 'grid') {
    const g = s;
    return {
      backgroundImage: `linear-gradient(to right, ${lc} 1px, transparent 1px), linear-gradient(to bottom, ${lc} 1px, transparent 1px)`,
      backgroundSize: `${g}px ${g}px`,
    };
  }
  if (paperId === 'graph') {
    const minor = Math.max(5, Math.round(s / 4));
    const major = minor * 5;
    const gMinor = 'rgba(46, 139, 87, 0.16)';
    const gMajor = 'rgba(46, 139, 87, 0.38)';
    return {
      backgroundImage: `linear-gradient(to right, ${gMajor} 1px, transparent 1px), linear-gradient(to bottom, ${gMajor} 1px, transparent 1px), linear-gradient(to right, ${gMinor} 1px, transparent 1px), linear-gradient(to bottom, ${gMinor} 1px, transparent 1px)`,
      backgroundSize: `${major}px ${major}px, ${major}px ${major}px, ${minor}px ${minor}px, ${minor}px ${minor}px`,
    };
  }
  if (paperId === 'dotted') {
    const g = s;
    return {
      backgroundImage: `radial-gradient(${lc} 1.15px, transparent 1.15px)`,
      backgroundSize: `${g}px ${g}px`,
    };
  }
  if (paperId === 'double-line') {
    const step = s;
    const topGuide = Math.max(2, Math.round(grid.baselineInLinePx - grid.ascentPx * 0.72));
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${topGuide - 1}px, ${lc} ${topGuide - 1}px, ${lc} ${topGuide}px, transparent ${topGuide}px, transparent ${r - 1}px, ${lc} ${r - 1}px, ${lc} ${r}px, transparent ${r}px, transparent ${step}px)`,
      backgroundSize: `100% ${step}px`,
    };
  }
  if (paperId === 'four-line') {
    const step = s;
    const red = 'rgba(214, 72, 72, 0.44)';
    const blue = 'rgba(66, 130, 210, 0.48)';
    const l1 = Math.max(2, Math.round(step * 0.14));
    const l2 = Math.max(l1 + 2, Math.round(grid.baselineInLinePx - grid.ascentPx * 0.62));
    const l3 = r;
    const l4 = Math.min(step - 1, Math.max(l3 + 2, step - 2));
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${l1 - 1}px, ${red} ${l1 - 1}px, ${red} ${l1}px, transparent ${l1}px, transparent ${l2 - 1}px, ${blue} ${l2 - 1}px, ${blue} ${l2}px, transparent ${l2}px, transparent ${l3 - 1}px, ${blue} ${l3 - 1}px, ${blue} ${l3}px, transparent ${l3}px, transparent ${l4 - 1}px, ${red} ${l4 - 1}px, ${red} ${l4}px, transparent ${l4}px, transparent ${step}px)`,
      backgroundSize: `100% ${step}px`,
    };
  }
  // Default ruled grid strictly aligned so text baseline sits 2-3px ABOVE ruleOffsetInLinePx
  return {
    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${r - 1}px, ${lc} ${r - 1}px, ${lc} ${r}px, transparent ${r}px, transparent ${s}px)`,
    backgroundSize: `100% ${s}px`,
  };
}

function buildZoneOverrideLinesBackground(
  bgMode: TemplateZoneDef['bgMode'],
  theme: NotebookCustomTheme,
  grid: TemplateGridMetrics,
  darkPaper: boolean
): React.CSSProperties | undefined {
  if (!bgMode || bgMode === 'plain' || bgMode === 'shaded') return undefined;
  const lc = hexToRgba(theme.lineColor, darkPaper ? 0.52 : 0.42);
  const s = grid.lineUnitPx;
  const r = grid.ruleOffsetInLinePx;
  if (bgMode === 'dot-grid') {
    const g = Math.max(12, Math.round(s * 0.78));
    return {
      backgroundImage: `radial-gradient(${lc} 1.15px, transparent 1.15px)`,
      backgroundSize: `${g}px ${g}px`,
    };
  }
  if (bgMode === 'grid') {
    const g = Math.max(12, Math.round(s * 0.78));
    return {
      backgroundImage: `linear-gradient(to right, ${lc} 1px, transparent 1px), linear-gradient(to bottom, ${lc} 1px, transparent 1px)`,
      backgroundSize: `${g}px ${g}px`,
    };
  }
  return {
    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${r - 1}px, ${lc} ${r - 1}px, ${lc} ${r}px, transparent ${r}px, transparent ${s}px)`,
    backgroundSize: `100% ${s}px`,
  };
}

export const TemplatePage: React.FC<TemplatePageProps> = ({
  instance,
  def,
  theme,
  stylusSettings,
  width,
  height,
  readOnly = false,
  spellCheck = false,
  drawMode: controlledDrawMode,
  onDrawModeChange,
  overlayOnPdf = false,
  performanceMode = false,
  showMiniToolbar = true,
  onDismissOverlay,
  onRemoveTemplate,
  defaultWritingFont,
  disableTextInteraction = false,
  onChange,
}) => {
  const [localDrawMode, setLocalDrawMode] = useState(false);
  const drawMode = controlledDrawMode ?? localDrawMode;
  const setDrawMode = (next: boolean) => {
    setLocalDrawMode(next);
    onDrawModeChange?.(next);
  };

  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [liveZones, setLiveZones] = useState<TemplateZoneDef[] | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const imageTargetZoneRef = useRef<string | null>(null);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const mirrorRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [draftValues, setDraftValues] = useState<Record<string, string>>(
    () => ({...instance.zoneValues})
  );
  const draftValuesRef = useRef<Record<string, string>>(draftValues);
  draftValuesRef.current = draftValues;
  const lastInstanceIdRef = useRef<string>(instance.id);
  const lastActiveZoneRef = useRef<string | null>(null);
  const zoneHistoryRef = useRef<
    Record<
      string,
      {
        past: Array<{value: string; cursor: number}>;
        future: Array<{value: string; cursor: number}>;
        lastEditAt: number;
        lastOp: 'insert' | 'delete' | 'replace' | 'none';
      }
    >
  >({});

  const emitTemplateHistory = (zoneId: string) => {
    const hist = zoneHistoryRef.current[zoneId];
    window.dispatchEvent(
      new CustomEvent('ff-template-edited', {
        detail: {
          instanceId: instance.id,
          zoneId,
          canUndo: Boolean(hist && hist.past.length > 0),
          canRedo: Boolean(hist && hist.future.length > 0),
        },
      })
    );
  };

  // Reset local drafts & undo history when switching to a different template instance
  useEffect(() => {
    if (lastInstanceIdRef.current !== instance.id) {
      lastInstanceIdRef.current = instance.id;
      zoneHistoryRef.current = {};
      setDraftValues({...instance.zoneValues});
    }
  }, [instance.id, instance.zoneValues]);

  // Keep draftValues in sync if an external change updates a zone we aren't actively typing into
  useEffect(() => {
    setDraftValues((prev) => {
      let changed = false;
      const next = {...prev};
      const allKeys = new Set([
        ...Object.keys(prev),
        ...Object.keys(instance.zoneValues),
      ]);
      for (const k of allKeys) {
        const el = textareaRefs.current[k];
        const isFocused = typeof document !== 'undefined' && document.activeElement === el;
        const incoming = instance.zoneValues[k] ?? '';
        if (!isFocused && (prev[k] ?? '') !== incoming) {
          next[k] = incoming;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [instance.zoneValues]);

  const lastConvertedByZoneRef = useRef<Record<string, string>>({});
  const [tplUndoChip, setTplUndoChip] = useState<{
    conversionId: string;
    zoneId: string;
    prevZoneValue: string;
    engineLabel?: string;
  } | null>(null);
  const [tplHwNotice, setTplHwNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!tplUndoChip) return;
    const t = window.setTimeout(() => setTplUndoChip(null), 6500);
    return () => window.clearTimeout(t);
  }, [tplUndoChip]);

  useEffect(() => {
    if (!tplHwNotice) return;
    const t = window.setTimeout(() => setTplHwNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [tplHwNotice]);

  const getZoneHistory = (zoneId: string) => {
    if (!zoneHistoryRef.current[zoneId]) {
      zoneHistoryRef.current[zoneId] = {
        past: [],
        future: [],
        lastEditAt: 0,
        lastOp: 'none',
      };
    }
    return zoneHistoryRef.current[zoneId];
  };

  const applyZoneValue = (
    zoneId: string,
    val: string,
    cursorPos?: number
  ) => {
    const nextDraft = {...draftValuesRef.current, [zoneId]: val};
    draftValuesRef.current = nextDraft;
    setDraftValues(nextDraft);
    patchInstance((prev) => ({
      ...prev,
      zoneValues: {
        ...prev.zoneValues,
        ...nextDraft,
        [zoneId]: val,
      },
    }));
    if (typeof cursorPos === 'number') {
      requestAnimationFrame(() => {
        const el = textareaRefs.current[zoneId];
        if (el) {
          const safePos = Math.max(0, Math.min(val.length, cursorPos));
          el.setSelectionRange(safePos, safePos);
        }
      });
    }
  };

  const handleZoneUndo = (zoneId: string): boolean => {
    const hist = getZoneHistory(zoneId);
    if (hist.past.length === 0) return false;
    const currentVal = draftValuesRef.current[zoneId] ?? instance.zoneValues[zoneId] ?? '';
    const el = textareaRefs.current[zoneId];
    const currentCursor = el?.selectionStart ?? currentVal.length;
    const prevEntry = hist.past.pop()!;
    hist.future.push({value: currentVal, cursor: currentCursor});
    if (hist.future.length > 100) hist.future.shift();
    hist.lastEditAt = 0;
    hist.lastOp = 'none';
    lastActiveZoneRef.current = zoneId;
    applyZoneValue(zoneId, prevEntry.value, prevEntry.cursor);
    emitTemplateHistory(zoneId);
    return true;
  };

  const handleZoneRedo = (zoneId: string): boolean => {
    const hist = getZoneHistory(zoneId);
    if (hist.future.length === 0) return false;
    const currentVal = draftValuesRef.current[zoneId] ?? instance.zoneValues[zoneId] ?? '';
    const el = textareaRefs.current[zoneId];
    const currentCursor = el?.selectionStart ?? currentVal.length;
    const nextEntry = hist.future.pop()!;
    hist.past.push({value: currentVal, cursor: currentCursor});
    if (hist.past.length > 100) hist.past.shift();
    hist.lastEditAt = 0;
    hist.lastOp = 'none';
    lastActiveZoneRef.current = zoneId;
    applyZoneValue(zoneId, nextEntry.value, nextEntry.cursor);
    emitTemplateHistory(zoneId);
    return true;
  };

  const handleZoneUndoRef = useRef(handleZoneUndo);
  handleZoneUndoRef.current = handleZoneUndo;
  const handleZoneRedoRef = useRef(handleZoneRedo);
  handleZoneRedoRef.current = handleZoneRedo;

  useEffect(() => {
    const onUndoEvt = (e: Event) => {
      const detail = (e as CustomEvent<{instanceId?: string}>).detail;
      if (detail?.instanceId && detail.instanceId !== instance.id) return;
      const zoneId = lastActiveZoneRef.current;
      if (!zoneId) return;
      if (handleZoneUndoRef.current(zoneId)) {
        e.preventDefault();
      }
    };
    const onRedoEvt = (e: Event) => {
      const detail = (e as CustomEvent<{instanceId?: string}>).detail;
      if (detail?.instanceId && detail.instanceId !== instance.id) return;
      const zoneId = lastActiveZoneRef.current;
      if (!zoneId) return;
      if (handleZoneRedoRef.current(zoneId)) {
        e.preventDefault();
      }
    };
    window.addEventListener('ff-template-undo', onUndoEvt);
    window.addEventListener('ff-template-redo', onRedoEvt);
    return () => {
      window.removeEventListener('ff-template-undo', onUndoEvt);
      window.removeEventListener('ff-template-redo', onRedoEvt);
    };
  }, [instance.id]);

  const isMindMap = def.id === 'mindmap';
  const instancePaperTheme = instance.paperTheme
    ? getPaperThemeById(instance.paperTheme)
    : null;
  const isDarkTemplatePage =
    Boolean(instancePaperTheme?.isDark) ||
    def.id === 'grid-dark-charcoal' ||
    def.id === 'grid-dark-black' ||
    def.id === 'lined-dark-charcoal' ||
    def.id === 'dotted-dark-charcoal';
  const effectivePaperSurfaceColor = instancePaperTheme
    ? instancePaperTheme.bgHex
    : isDarkTemplatePage
      ? def.id === 'grid-dark-black'
        ? '#0E0F13'
        : '#1E2128'
      : theme.paperColor;
  const darkPaper = isDarkTemplatePage || isHexDark(effectivePaperSurfaceColor);
  const effectiveBaseLineHeight = instance.lineSpacing
    ? LINE_SPACING_PX[instance.lineSpacing]
    : theme.lineHeight || 24;

  const writingStyle = useMemo(
    () => getWritingStyleForTemplate(theme, def.id, defaultWritingFont),
    [theme, def.id, defaultWritingFont]
  );

  const resolvedInkColor = useMemo(() => {
    const base = resolveEffectiveInkColor({
      paperColor: effectivePaperSurfaceColor,
      inkColor: writingStyle.inkColor,
      inkStyleId: writingStyle.inkStyleId,
    });
    if (darkPaper && isHexDark(base)) {
      return instancePaperTheme?.textHex ?? '#F1F5F9';
    }
    return base;
  }, [
    darkPaper,
    instancePaperTheme?.textHex,
    effectivePaperSurfaceColor,
    writingStyle.inkColor,
    writingStyle.inkStyleId,
  ]);

  const effectiveThemeForRender: NotebookCustomTheme = useMemo(
    () => ({
      ...theme,
      paperColor: effectivePaperSurfaceColor,
      lineColor: instancePaperTheme?.lineHex ?? theme.lineColor,
      marginColor: instancePaperTheme?.marginHex ?? theme.marginColor,
      lineHeight: effectiveBaseLineHeight,
      fontFamily: writingStyle.fontFamily,
      fontSizeRatio: writingStyle.fontSizeRatio,
      inkStyleId: writingStyle.inkStyleId,
      inkColor: resolvedInkColor,
      inkTexture: writingStyle.inkTexture,
      pencilGrain: writingStyle.pencilGrain,
      baselineWobble: writingStyle.baselineWobble,
    }),
    [
      theme,
      effectivePaperSurfaceColor,
      instancePaperTheme?.lineHex,
      instancePaperTheme?.marginHex,
      effectiveBaseLineHeight,
      writingStyle,
      resolvedInkColor,
    ]
  );

  const hasPaperFeelEffects = Boolean(
    writingStyle.baselineWobble || writingStyle.inkTexture || writingStyle.pencilGrain
  );

  useEffect(() => {
    if (!disableTextInteraction) return;
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
    const active = document.activeElement;
    if (
      active instanceof HTMLTextAreaElement &&
      Object.values(textareaRefs.current).includes(active)
    ) {
      active.blur();
    }
  }, [disableTextInteraction]);

  const isBlankSheet = def.id === 'blank';

  const zones: TemplateZoneDef[] = useMemo(() => {
    if (liveZones) return liveZones;
    if (instance.customZones && instance.customZones.length > 0) {
      return instance.customZones;
    }
    // Preserve any legacy saved blank-sheet Title text without showing an empty header strip on new sheets
    if (
      def.id === 'blank' &&
      Boolean(instance.zoneValues.topic?.trim()) &&
      !def.zones.some((z) => z.id === 'topic')
    ) {
      return [
        {
          id: 'topic',
          label: 'Title',
          placeholder: 'Untitled page...',
          x: 0.06,
          y: 0.03,
          w: 0.88,
          h: 0.055,
          accent: true,
          shape: 'underline',
        },
        {
          id: 'body',
          label: 'Blank Sheet',
          placeholder: 'Click anywhere to start typing…',
          x: 0.06,
          y: 0.095,
          w: 0.88,
          h: 0.855,
          shape: 'box',
        },
      ];
    }
    return def.zones;
  }, [liveZones, instance.customZones, instance.zoneValues.topic, def.id, def.zones]);

  const connectors = useMemo(() => {
    if (isMindMap) return computeMindMapConnectors(zones);
    return def.connectors ?? [];
  }, [isMindMap, zones, def.connectors]);

  const lineAlignNudgePx = getThemeLineAlignment(
    effectiveThemeForRender,
    def.id,
    writingStyle.fontFamily
  );

  // Unified grid metrics shared with PDF export & Notebook view so baselines land cleanly above every rule
  const grid = useMemo(
    () =>
      computeTemplateGridMetrics(width, effectiveBaseLineHeight, {
        fontFamily: writingStyle.fontFamily,
        fontSizeRatio: writingStyle.fontSizeRatio,
        lineAlignmentPx: lineAlignNudgePx,
      }),
    [
      width,
      effectiveBaseLineHeight,
      writingStyle.fontFamily,
      writingStyle.fontSizeRatio,
      lineAlignNudgePx,
    ]
  );

  const patchInstance = (
    updater: (prev: TemplatePageInstance) => TemplatePageInstance
  ) => {
    if (readOnly) return;
    onChange({
      ...updater(instance),
      updatedAt: Date.now(),
    });
  };

  const handleAddMindMapBranch = () => {
    if (readOnly || !isMindMap) return;
    const baseZones =
      instance.customZones && instance.customZones.length > 0
        ? instance.customZones
        : def.zones;
    const branchNums = baseZones
      .filter((z) => z.id !== 'center')
      .map((z) => {
        const m = z.label.match(/(\d+)$/);
        return m ? Number(m[1]) : 0;
      });
    const nextNum = Math.max(baseZones.length, ...branchNums) + 1;
    const refBranch = baseZones.find((z) => z.id !== 'center') ?? {
      w: 0.27,
      h: 0.17,
    };
    const angle = ((nextNum - 1) * 53 * Math.PI) / 180;
    const x = Math.max(
      0.03,
      Math.min(1 - refBranch.w - 0.03, 0.5 + Math.cos(angle) * 0.34 - refBranch.w / 2)
    );
    const y = Math.max(
      0.06,
      Math.min(1 - refBranch.h - 0.04, 0.5 + Math.sin(angle) * 0.34 - refBranch.h / 2)
    );
    const nextZone: TemplateZoneDef = {
      id: `branch-${Date.now()}-${nextNum}`,
      label: `Branch ${nextNum}`,
      placeholder: 'Subtopic & links...',
      x,
      y,
      w: refBranch.w,
      h: refBranch.h,
      shape: 'rounded',
    };
    patchInstance((prev) => ({
      ...prev,
      customZones: [...baseZones, nextZone],
    }));
    setSelectedZoneId(nextZone.id);
  };

  const handleRemoveMindMapBranch = (zoneId: string) => {
    if (readOnly || !isMindMap || zoneId === 'center') return;
    const baseZones =
      instance.customZones && instance.customZones.length > 0
        ? instance.customZones
        : def.zones;
    const remaining = baseZones.filter((z) => z.id !== zoneId);
    if (remaining.length < 1) return;
    patchInstance((prev) => {
      const nextVals = {...prev.zoneValues};
      delete nextVals[zoneId];
      const nextImgs = prev.zoneImages ? {...prev.zoneImages} : undefined;
      if (nextImgs) delete nextImgs[zoneId];
      return {
        ...prev,
        customZones: remaining,
        zoneValues: nextVals,
        zoneImages: nextImgs,
      };
    });
    if (selectedZoneId === zoneId) setSelectedZoneId(null);
  };

  const handleStartZoneDrag = (
    e: React.PointerEvent,
    zone: TemplateZoneDef,
    kind: 'move' | 'resize'
  ) => {
    if (readOnly || drawMode || !isMindMap) return;
    e.stopPropagation();
    e.preventDefault();
    try {
      window.getSelection()?.removeAllRanges();
    } catch {
      // ignore
    }
    setSelectedZoneId(zone.id);
    const current = zones.map((z) => ({...z}));
    setLiveZones(current);
    setDragAction(
      kind === 'move'
        ? {
            kind: 'move',
            zoneId: zone.id,
            startX: e.clientX,
            startY: e.clientY,
            origX: zone.x,
            origY: zone.y,
          }
        : {
            kind: 'resize',
            zoneId: zone.id,
            startX: e.clientX,
            startY: e.clientY,
            origW: zone.w,
            origH: zone.h,
          }
    );
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handleZonePointerMove = (e: React.PointerEvent) => {
    if (!dragAction || !liveZones) return;
    e.stopPropagation();
    const dx = (e.clientX - dragAction.startX) / Math.max(1, width);
    const dy = (e.clientY - dragAction.startY) / Math.max(1, height);
    setLiveZones(
      liveZones.map((z) => {
        if (z.id !== dragAction.zoneId) return z;
        if (dragAction.kind === 'move') {
          return {
            ...z,
            x: Math.max(0.015, Math.min(0.985 - z.w, dragAction.origX + dx)),
            y: Math.max(0.02, Math.min(0.98 - z.h, dragAction.origY + dy)),
          };
        }
        return {
          ...z,
          w: Math.max(0.14, Math.min(0.96 - z.x, dragAction.origW + dx)),
          h: Math.max(0.1, Math.min(0.95 - z.y, dragAction.origH + dy)),
        };
      })
    );
  };

  const handleZonePointerUp = () => {
    if (!dragAction || !liveZones) return;
    const committed = liveZones;
    setDragAction(null);
    setLiveZones(null);
    patchInstance((prev) => ({
      ...prev,
      customZones: committed,
    }));
  };

  const handlePickZoneImage = (file: File | undefined) => {
    const zoneId = imageTargetZoneRef.current;
    if (!file || !zoneId || readOnly) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) return;
      patchInstance((prev) => ({
        ...prev,
        zoneImages: {
          ...(prev.zoneImages ?? {}),
          [zoneId]: dataUrl,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const paperBgColor = overlayOnPdf ? 'transparent' : effectivePaperSurfaceColor;
  const isRuledPaperSheet =
    def.id === 'school-copy' ||
    def.id === 'ruled' ||
    def.id === 'double-line' ||
    def.id === 'four-line';

  return (
    <div
      data-template-page="true"
      data-template-id={def.id}
      data-template-instance-id={instance.id}
      data-writing-font={writingStyle.fontFamily}
      data-ink-style={writingStyle.inkStyleId}
      onPointerMove={dragAction ? handleZonePointerMove : undefined}
      onPointerUp={dragAction ? handleZonePointerUp : undefined}
      onPointerCancel={dragAction ? handleZonePointerUp : undefined}
      style={{
        width,
        height,
        backgroundColor: paperBgColor,
        color: resolvedInkColor,
      }}
      className={`relative select-none overflow-hidden ${
        overlayOnPdf ? 'pointer-events-none' : 'rounded-sm shadow-xl ring-1 ring-black/15'
      }`}
    >
      {/* Subtle graphite grain overlay on paper when Pencil grey / grain feel is enabled */}
      {!overlayOnPdf && writingStyle.pencilGrain && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 ff-paper-pencil-grain"
          style={{zIndex: 0}}
        />
      )}
      {/* Paper margin & header divider guides when rendered standalone (non-PDF-overlay) */}
      {!overlayOnPdf && isRuledPaperSheet && (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${width} ${height}`}
          className="pointer-events-none absolute inset-0 w-full h-full"
          style={{zIndex: 1}}
        >
          <line
            x1={0}
            y1={height * 0.081}
            x2={width}
            y2={height * 0.081}
            stroke={theme.marginColor}
            strokeOpacity={0.62}
            strokeWidth={1}
          />
          {def.id === 'school-copy' && (
            <line
              x1={0}
              y1={height * 0.081 + 3}
              x2={width}
              y2={height * 0.081 + 3}
              stroke={theme.marginColor}
              strokeOpacity={0.45}
              strokeWidth={0.8}
            />
          )}
          <line
            x1={Math.max(62, width * 0.125)}
            y1={0}
            x2={Math.max(62, width * 0.125)}
            y2={height}
            stroke={theme.marginColor}
            strokeOpacity={0.62}
            strokeWidth={1}
          />
          {def.id === 'school-copy' && (
            <line
              x1={Math.max(62, width * 0.125) + 3.5}
              y1={0}
              x2={Math.max(62, width * 0.125) + 3.5}
              y2={height}
              stroke={theme.marginColor}
              strokeOpacity={0.45}
              strokeWidth={0.8}
            />
          )}
        </svg>
      )}
      {/* Hidden local image input for adding pictures inside any Mind Map / template box */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          handlePickZoneImage(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Compact Floating Template Mini-Toolbar (Type | Ink + Mind Map Branch + Remove template) */}
      {showMiniToolbar && !readOnly && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto absolute top-1.5 right-2 z-30 flex items-center gap-1 rounded-lg bg-white/92 dark:bg-[#151C28]/92 border border-[#DDE2EA] dark:border-[#283347] px-1.5 py-0.5 shadow-sm text-[10px] font-sans"
        >
          <span className="font-semibold text-[#5A6578] dark:text-slate-300 px-1 hidden sm:inline">
            {def.name}
          </span>
          <button
            type="button"
            onClick={() => setDrawMode(false)}
            className={`px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 cursor-pointer ${
              !drawMode
                ? 'bg-[#D93025] text-white font-semibold'
                : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Type inside template boxes"
          >
            <Type className="w-2.5 h-2.5" />
            <span>Type</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawMode(true)}
            className={`px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 cursor-pointer ${
              drawMode
                ? 'bg-[#D93025] text-white font-semibold'
                : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Write with stylus ink (finger scrolls)"
          >
            <PenLine className="w-2.5 h-2.5" />
            <span>Ink</span>
          </button>
          {isMindMap && (
            <button
              type="button"
              data-mindmap-add-branch="true"
              onClick={handleAddMindMapBranch}
              className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-0.5 cursor-pointer"
              title="Add a new branch box to this Mind Map"
            >
              <Plus className="w-2.5 h-2.5" />
              <span>Branch</span>
            </button>
          )}
          {onRemoveTemplate && (
            <button
              type="button"
              data-remove-template-page="true"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveTemplate();
              }}
              className="px-1.5 py-0.5 rounded text-[#5A6578] hover:text-[#DC2626] hover:bg-red-500/10 dark:text-slate-300 inline-flex items-center gap-0.5 cursor-pointer"
              title="Remove template from this page"
              aria-label="Remove template from this page"
            >
              <Trash2 className="w-2.5 h-2.5" />
              <span className="hidden md:inline">Remove</span>
            </button>
          )}
          {overlayOnPdf && onDismissOverlay && (
            <button
              type="button"
              data-template-dismiss-overlay="true"
              onClick={(e) => {
                e.stopPropagation();
                onDismissOverlay();
              }}
              className="px-1.5 py-0.5 rounded text-[#5A6578] hover:text-[#DC2626] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 inline-flex items-center gap-0.5 cursor-pointer"
              title="Hide template overlay from this PDF page (keeps sheet in Templates Studio)"
              aria-label="Hide template overlay"
            >
              <X className="w-2.5 h-2.5" />
              <span>Hide</span>
            </button>
          )}
        </div>
      )}

      {/* Dynamic SVG Connectors (Mind Map follows dragged/resized boxes live!) */}
      {connectors.length > 0 && (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="pointer-events-none absolute inset-0 w-full h-full"
          style={{zIndex: 1}}
        >
          {connectors.map((c, idx) => (
            <line
              key={idx}
              x1={c.x1 * width}
              y1={c.y1 * height}
              x2={c.x2 * width}
              y2={c.y2 * height}
              stroke={theme.marginColor}
              strokeWidth={Math.max(1.3, 1.8 * grid.scaleRatio)}
              strokeOpacity={0.78}
            />
          ))}
        </svg>
      )}

      {/* Opt-in MS Word-style rich text surface (strictly per-page when wordMode is true) */}
      {isBlankSheet && instance.wordMode ? (
        <WordPageEditor
          html={instance.wordHtml ?? ''}
          plainTextFallback={instance.zoneValues.body ?? ''}
          pageWidth={width}
          readOnly={readOnly}
          drawMode={drawMode}
          darkPaper={darkPaper}
          defaultFontId={theme.fontFamily ?? defaultWritingFont}
          highlighterColor={
            theme.studio?.highlighter.color ?? theme.highlighterColor ?? '#FEF08A'
          }
          highlighterOpacity={theme.studio?.highlighter.opacity ?? 0.45}
          onChange={(nextHtml, nextPlainText) => {
            patchInstance((prev) => ({
              ...prev,
              wordHtml: nextHtml,
              zoneValues: {
                ...prev.zoneValues,
                body: nextPlainText,
              },
            }));
          }}
        />
      ) : (
        /* Writable Template Zones — aligned on the EXACT single lineUnitPx grid */
        zones.map((z) => {
        const borderCol = z.accent ? theme.marginColor : theme.lineColor;
        const isCompactHeader = z.h <= 0.085;
        const hideHeaderBand = !isMindMap && shouldHideZoneLabelBand(def.id, z.id);
        const isSelected = selectedZoneId === z.id;
        const zoneImage = instance.zoneImages?.[z.id];
        const snappedTopPx = isMindMap
          ? Math.round(z.y * height)
          : Number((z.y * height).toFixed(2));
        const zonePxHeight = Math.round(z.h * height);
        const rawText = draftValues[z.id] ?? instance.zoneValues[z.id] ?? '';
        const textLinesCount = Math.max(1, rawText.split('\n').length);

        const zoneGrid = computeTemplateGridMetrics(width, effectiveBaseLineHeight, {
          fontFamily: writingStyle.fontFamily,
          fontSizeRatio: isCompactHeader
            ? Math.max(0.5, (writingStyle.fontSizeRatio || 0.6) * 0.9)
            : writingStyle.fontSizeRatio,
          sampleText: rawText || z.placeholder,
          lineAlignmentPx: lineAlignNudgePx,
        });
        const zoneLinesStyle =
          overlayOnPdf || (isCompactHeader && !z.bgMode)
            ? undefined
            : z.bgMode
              ? buildZoneOverrideLinesBackground(
                  z.bgMode,
                  effectiveThemeForRender,
                  zoneGrid,
                  darkPaper
                )
              : buildWritingLinesBackground(
                  isMindMap ? 'mindmap' : def.id,
                  effectiveThemeForRender,
                  zoneGrid,
                  darkPaper
                );

        const isVisualCard = Boolean(
          z.pillColor || z.bgMode || z.checkboxStrip || z.tagOptions
        );
        const zoneBg = isMindMap
          ? z.accent
            ? darkPaper
              ? '#242D3F'
              : '#FBF7EE'
            : darkPaper
              ? 'rgba(21,28,40,0.92)'
              : 'rgba(255,255,255,0.95)'
          : z.bgMode === 'shaded'
            ? darkPaper
              ? 'rgba(30,38,52,0.72)'
              : 'rgba(246,248,252,0.78)'
            : 'transparent';

        return (
          <div
            key={z.id}
            data-template-zone-id={z.id}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedZoneId(z.id);
            }}
            onDoubleClick={(e) => {
              if (!isMindMap || readOnly || drawMode) return;
              e.stopPropagation();
              textareaRefs.current[z.id]?.focus();
            }}
            style={{
              left: `${z.x * 100}%`,
              top: `${snappedTopPx}px`,
              width: `${z.w * 100}%`,
              minHeight: `${zonePxHeight}px`,
              height: `${zonePxHeight}px`,
              borderColor: isMindMap
                ? isSelected
                  ? '#D93025'
                  : borderCol
                : isVisualCard && !isBlankSheet && z.shape !== 'underline'
                  ? hexToRgba(effectiveThemeForRender.lineColor, darkPaper ? 0.52 : 0.48)
                  : undefined,
              backgroundColor: zoneBg,
              zIndex: isSelected ? 12 : 4,
            }}
            className={`group absolute flex flex-col overflow-clip transition-colors ${
              disableTextInteraction ? 'pointer-events-none' : 'pointer-events-auto'
            } ${
              isMindMap
                ? 'border rounded-lg shadow-xs'
                : isBlankSheet
                  ? 'border border-transparent rounded-none'
                  : isVisualCard && z.shape !== 'underline'
                    ? 'border rounded-md focus-within:border-[#D93025]/60'
                    : 'border border-transparent rounded-[2px] group-hover:border group-hover:border-slate-400/40 focus-within:border-[#D93025]/55'
            }`}
          >
            {/* Paper writing zones hide the header strip completely so row 1 is 100% usable. */}
            {hideHeaderBand ? null : (
              /* Dedicated Label Band (exact 1 × lineUnitPx tall for structured blocks & header strip) */
              <div
                data-template-zone-label="true"
                title={z.label}
                onPointerDown={
                  isMindMap ? (e) => handleStartZoneDrag(e, z, 'move') : undefined
                }
                style={{
                  height: `${zoneGrid.labelBandPx}px`,
                  minHeight: `${zoneGrid.labelBandPx}px`,
                  lineHeight: `${zoneGrid.labelBandPx}px`,
                  backgroundColor:
                    z.pillColor && z.shape !== 'underline'
                      ? darkPaper
                        ? hexToRgba(z.pillColor, 0.24)
                        : hexToRgba(z.pillColor, 0.85)
                      : undefined,
                  color: darkPaper
                    ? z.accent
                      ? '#FCA5A5'
                      : '#E2E8F0'
                    : z.accent
                      ? effectiveThemeForRender.marginColor
                      : resolvedInkColor,
                }}
                className={`shrink-0 px-1.5 flex items-center justify-between gap-1 select-none transition-colors ${
                  isMindMap
                    ? 'bg-black/[0.03] dark:bg-white/[0.04] border-b border-current/15'
                    : z.pillColor && z.shape !== 'underline'
                      ? 'border-b border-black/10 dark:border-white/10'
                      : 'bg-transparent group-hover:bg-black/[0.03] group-focus-within:bg-[#D93025]/[0.05] dark:group-hover:bg-white/[0.04]'
                } ${
                  isMindMap && !readOnly && !drawMode
                    ? 'cursor-grab active:cursor-grabbing'
                    : ''
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  {isMindMap && !readOnly && !drawMode && (
                    <GripHorizontal className="w-2.5 h-2.5 opacity-55 shrink-0" />
                  )}
                  <span
                    style={{
                      fontSize: `${Math.max(8, Math.round(9.5 * zoneGrid.scaleRatio))}px`,
                    }}
                    className={`font-bold uppercase tracking-wide truncate ${
                      isCompactHeader && !z.pillColor
                        ? 'opacity-65 group-hover:opacity-100 group-focus-within:opacity-100'
                        : 'opacity-85 group-hover:opacity-100'
                    }`}
                  >
                    {z.label}
                  </span>
                </div>

                {/* Clickable header pill tags (Pre-lecture / Lab / Exam) */}
                {z.tagOptions && z.tagOptions.length > 0 && !readOnly && (
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {z.tagOptions.map((tag) => {
                      const activeTag = instance.zoneTags?.[z.id] === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            patchInstance((prev) => ({
                              ...prev,
                              zoneTags: {
                                ...(prev.zoneTags ?? {}),
                                [z.id]: activeTag ? '' : tag,
                              },
                            }));
                          }}
                          style={{
                            fontSize: `${Math.max(7.5, Math.round(8.2 * zoneGrid.scaleRatio))}px`,
                          }}
                          className={`px-1.5 py-0.5 leading-none rounded border cursor-pointer transition-colors ${
                            activeTag
                              ? 'bg-emerald-600 text-white border-emerald-600 font-semibold'
                              : darkPaper
                                ? 'bg-white/10 text-slate-200 border-white/20 hover:bg-white/20'
                                : 'bg-white/80 text-slate-600 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Spaced recall checkbox strip (Day 1 / Day 3 / Day 7) */}
                {z.checkboxStrip && z.checkboxStrip.length > 0 && (
                  <div
                    className="flex items-center gap-2 shrink-0"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {z.checkboxStrip.map((cbLabel) => {
                      const cbKey = `${z.id}::${cbLabel}`;
                      const checked = Boolean(instance.zoneCheckboxes?.[cbKey]);
                      return (
                        <label
                          key={cbKey}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            fontSize: `${Math.max(7.5, Math.round(8.5 * zoneGrid.scaleRatio))}px`,
                          }}
                          className="inline-flex items-center gap-1 cursor-pointer font-semibold opacity-90"
                        >
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={checked}
                            onChange={(e) => {
                              const nextChecked = e.target.checked;
                              patchInstance((prev) => ({
                                ...prev,
                                zoneCheckboxes: {
                                  ...(prev.zoneCheckboxes ?? {}),
                                  [cbKey]: nextChecked,
                                },
                              }));
                            }}
                            className="w-2.5 h-2.5 accent-emerald-600 cursor-pointer"
                          />
                          <span>{cbLabel}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {!readOnly && !drawMode && isMindMap && z.id !== 'center' && (
                  <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveMindMapBranch(z.id);
                      }}
                      className="p-0.5 rounded hover:bg-red-500/15 hover:text-[#DC2626] opacity-70 hover:opacity-100 cursor-pointer"
                      title="Remove branch"
                      aria-label={`Remove ${z.label}`}
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Optional Picture Inside Box (height snapped to whole lineUnitPx multiples) */}
            {zoneImage && (
              <div
                className="relative shrink-0 px-1.5 flex items-center justify-center"
                style={{
                  height: `${
                    Math.max(
                      2,
                      Math.ceil(Math.min(z.h * height * 0.42, 160) / zoneGrid.lineUnitPx)
                    ) * zoneGrid.lineUnitPx
                  }px`,
                }}
              >
                <img
                  src={zoneImage}
                  alt={z.label}
                  draggable={false}
                  style={{
                    maxHeight: `${Math.max(28, Math.round(z.h * height * 0.38))}px`,
                  }}
                  className="max-w-full object-contain rounded"
                />
                {!readOnly && !drawMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      patchInstance((prev) => {
                        const nextImgs = {...(prev.zoneImages ?? {})};
                        delete nextImgs[z.id];
                        return {...prev, zoneImages: nextImgs};
                      });
                    }}
                    className="absolute top-1 right-2 p-0.5 rounded-full bg-black/60 text-white hover:bg-[#DC2626] cursor-pointer"
                    title="Remove image"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}

            {/* Ruled Background Layer (stationary) + Real Editable Textarea (with optional paper-feel mirror) */}
            <div className="relative flex-1 w-full min-h-0">
              {zoneLinesStyle && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none overflow-hidden"
                  style={zoneLinesStyle}
                />
              )}
              {hasPaperFeelEffects && rawText.length > 0 && (
                <div
                  ref={(el) => {
                    mirrorRefs.current[z.id] = el;
                  }}
                  data-paper-feel-overlay="true"
                  aria-hidden="true"
                  style={{
                    color: resolvedInkColor,
                    fontFamily: notebookFontFamilyCss(writingStyle.fontFamily),
                    fontSize: `${zoneGrid.fontSizePx}px`,
                    lineHeight: `${zoneGrid.lineUnitPx}px`,
                    paddingTop:
                      zoneGrid.textShiftPx > 0
                        ? `${zoneGrid.textShiftPx}px`
                        : undefined,
                    transform:
                      zoneGrid.textShiftPx < 0
                        ? `translateY(${zoneGrid.textShiftPx}px)`
                        : undefined,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                  className={`pointer-events-none absolute inset-0 z-10 w-full h-full min-h-0 px-1.5 overflow-clip select-none ${
                    writingStyle.pencilGrain ? 'ff-pencil-stroke-text' : ''
                  }`}
                >
                  {(() => {
                    let wordCounter = 0;
                    const tokens = splitWordsPreservingWhitespace(rawText);
                    return tokens.map((tok, ti) => {
                      if (tok.isWhitespace) return tok.value;
                      const wIdx = wordCounter++;
                      const jitter = getDeterministicWordJitter(
                        `${instance.id}::${z.id}`,
                        wIdx,
                        {
                          baselineWobble: writingStyle.baselineWobble,
                          inkTexture: writingStyle.inkTexture,
                          pencilGrain: writingStyle.pencilGrain,
                          scale: zoneGrid.scaleRatio,
                        }
                      );
                      const hasTransform =
                        jitter.dyPx !== 0 || jitter.rotateDeg !== 0;
                      return (
                        <span
                          key={ti}
                          className={hasTransform ? 'ff-wobble-word' : undefined}
                          style={{
                            transform: hasTransform
                              ? `translateY(${jitter.dyPx}px) rotate(${jitter.rotateDeg}deg)`
                              : undefined,
                            opacity:
                              jitter.opacityFactor < 1
                                ? jitter.opacityFactor
                                : undefined,
                          }}
                        >
                          {tok.value}
                        </span>
                      );
                    });
                  })()}
                </div>
              )}
              <textarea
                ref={(el) => {
                  textareaRefs.current[z.id] = el;
                }}
                data-template-field={z.id}
                data-line-count={textLinesCount}
                data-baseline-shift={zoneGrid.textShiftPx}
                spellCheck={spellCheck}
                disabled={readOnly || drawMode}
                readOnly={disableTextInteraction}
                tabIndex={disableTextInteraction ? -1 : 0}
                value={rawText}
                onPointerDown={(e) => e.stopPropagation()}
                onFocus={() => {
                  lastActiveZoneRef.current = z.id;
                  const hist = zoneHistoryRef.current[z.id];
                  if (hist && (hist.past.length > 0 || hist.future.length > 0)) {
                    emitTemplateHistory(z.id);
                  }
                }}
                onBlur={() => {
                  const before = lastConvertedByZoneRef.current[z.id];
                  const after = draftValuesRef.current[z.id] ?? instance.zoneValues[z.id] ?? '';
                  if (before && before !== after) {
                    learnFromTextEdit(before, after);
                    delete lastConvertedByZoneRef.current[z.id];
                  }
                }}
                onKeyDown={(e) => {
                  const mod = e.ctrlKey || e.metaKey;
                  if (mod && !e.altKey) {
                    const key = e.key.toLowerCase();
                    if (key === 'z' && !e.shiftKey) {
                      e.preventDefault();
                      e.stopPropagation();
                      handleZoneUndo(z.id);
                      return;
                    }
                    if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
                      e.preventDefault();
                      e.stopPropagation();
                      handleZoneRedo(z.id);
                      return;
                    }
                  }
                  e.stopPropagation();
                }}
                onPaste={(e) => {
                  if (readOnly || drawMode) return;
                  const items = Array.from(e.clipboardData?.items ?? []);
                  const imgItem = items.find((it) => it.type.startsWith('image/'));
                  if (!imgItem) return;
                  const file = imgItem.getAsFile();
                  if (!file) return;
                  e.preventDefault();
                  e.stopPropagation();
                  const reader = new FileReader();
                  reader.onload = () => {
                    const dataUrl = String(reader.result || '');
                    if (!dataUrl.startsWith('data:image/')) return;
                    patchInstance((prev) => ({
                      ...prev,
                      zoneImages: {
                        ...(prev.zoneImages ?? {}),
                        [z.id]: dataUrl,
                      },
                    }));
                  };
                  reader.readAsDataURL(file);
                }}
                onScroll={(e) => {
                  const mirror = mirrorRefs.current[z.id];
                  if (mirror) {
                    mirror.scrollTop = e.currentTarget.scrollTop;
                  }
                }}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  const prevVal =
                    draftValuesRef.current[z.id] ?? instance.zoneValues[z.id] ?? '';
                  const prevCursor = e.target.selectionStart ?? nextVal.length;
                  const hist = getZoneHistory(z.id);
                  const now = Date.now();
                  const delta = nextVal.length - prevVal.length;
                  const op: 'insert' | 'delete' | 'replace' =
                    delta > 0 ? 'insert' : delta < 0 ? 'delete' : 'replace';
                  const lastChar =
                    delta === 1 && prevCursor > 0
                      ? nextVal[prevCursor - 1]
                      : '';
                  const isBoundary =
                    Math.abs(delta) > 1 ||
                    op !== hist.lastOp ||
                    now - hist.lastEditAt > 450 ||
                    lastChar === ' ' ||
                    lastChar === '\n' ||
                    lastChar === '.' ||
                    lastChar === ',' ||
                    hist.past.length === 0;
                  if (isBoundary && prevVal !== nextVal) {
                    hist.past.push({
                      value: prevVal,
                      cursor: Math.max(0, Math.min(prevVal.length, prevCursor - delta)),
                    });
                    if (hist.past.length > 100) hist.past.shift();
                  }
                  hist.future = [];
                  hist.lastEditAt = now;
                  hist.lastOp = op;
                  lastActiveZoneRef.current = z.id;
                  applyZoneValue(z.id, nextVal);
                  emitTemplateHistory(z.id);
                }}
                placeholder={
                  readOnly || drawMode || disableTextInteraction
                    ? ''
                    : z.placeholder
                }
                style={{
                  color:
                    hasPaperFeelEffects && rawText.length > 0
                      ? 'transparent'
                      : resolvedInkColor,
                  caretColor: disableTextInteraction
                    ? 'transparent'
                    : resolvedInkColor,
                  fontFamily: notebookFontFamilyCss(writingStyle.fontFamily),
                  fontSize: `${zoneGrid.fontSizePx}px`,
                  lineHeight: `${zoneGrid.lineUnitPx}px`,
                  paddingTop:
                    zoneGrid.textShiftPx > 0
                      ? `${zoneGrid.textShiftPx}px`
                      : undefined,
                  transform:
                    zoneGrid.textShiftPx < 0
                      ? `translateY(${zoneGrid.textShiftPx}px)`
                      : undefined,
                }}
                className={`relative z-20 block w-full h-full min-h-0 px-1.5 bg-transparent resize-none overflow-y-auto focus:outline-none ${
                  darkPaper ? 'placeholder:text-[#CBD5E1]/75' : 'placeholder:opacity-55'
                } ${
                  disableTextInteraction ? 'pointer-events-none select-none caret-transparent' : 'select-text'
                }`}
              />
            </div>

            {/* Mind Map Bottom-Right Resize Grip */}
            {isMindMap && !readOnly && !drawMode && (
              <div
                data-mindmap-resize-handle={z.id}
                onPointerDown={(e) => handleStartZoneDrag(e, z, 'resize')}
                title="Drag to resize box"
                className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize flex items-end justify-end p-0.5 opacity-60 hover:opacity-100"
              >
                <span className="block w-2 h-2 border-r-2 border-b-2 border-[#D93025] rounded-br-[1px]" />
              </div>
            )}
          </div>
        );
      })
      )}

      {/* Stylus Ink Layer directly over template sheet (pen writes ink, finger scrolls).
          When overlayOnPdf=true, PdfPageCanvas already mounts the active z-25 StylusInkLayer,
          so never mount a duplicate live capture canvas here (keeps legacy strokes visible read-only). */}
      {(!overlayOnPdf || instance.stylusStrokes.length > 0) && (
        <StylusInkLayer
          pageNumber={instance.pageNumber}
          surface="notebook"
          width={width}
          height={height}
          active={drawMode && !readOnly && !overlayOnPdf}
          hidden={false}
          isDarkSurface={darkPaper}
          performanceMode={performanceMode}
          showConvertedInk={false}
          settings={stylusSettings}
          handwritingCaseMode={loadPreferences().handwritingSettings?.caseMode ?? 'preserve'}
          strokes={instance.stylusStrokes}
          layoutRevision={`${instance.id}-${zones.length}`}
          onCommitPageStrokes={(nextStrokes: StylusStroke[]) => {
            patchInstance((prev) => ({
              ...prev,
              stylusStrokes: nextStrokes,
            }));
          }}
        onConvertStrokesToText={
          readOnly
            ? undefined
            : (payload) => {
                if (payload.strokes.length === 0) return;
                void (async () => {
                  const hwPrefs = loadPreferences().handwritingSettings;
                  const zoneTextSample = Object.values(draftValuesRef.current).join(' ');
                  try {
                    const res = await recognizeStrokes(payload.strokes, {
                      language: hwPrefs?.language ?? 'eng',
                      preferredEngine: hwPrefs?.preferredEngine ?? 'auto',
                      caseMode: payload.caseModeOverride ?? hwPrefs?.caseMode ?? 'preserve',
                      pageWords: extractWordsFromText(zoneTextSample),
                      surfaceWidth: width,
                      surfaceHeight: height,
                    });
                    const clean = res.text.trim();
                    if (!clean) {
                      setTplHwNotice('Could not read ink — try clearer strokes or check Settings → Handwriting.');
                      return;
                    }
                    let avgY = 0;
                    let count = 0;
                    for (const s of payload.strokes) {
                      for (const pt of s.points) {
                        avgY += pt.y;
                        count++;
                      }
                    }
                    const cy = count > 0 ? avgY / count : 0.3;
                    const targetZone =
                      zones.find((z) => cy >= z.y && cy <= z.y + z.h) ??
                      zones.find((z) => z.id === 'notes' || z.id === 'body') ??
                      zones[0];
                    if (!targetZone) return;
                    const conversionId = `tpl-conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    const idSet = new Set(payload.strokes.map((s) => s.id));
                    const prevVal = draftValuesRef.current[targetZone.id] ?? instance.zoneValues[targetZone.id] ?? '';
                    const nextVal = prevVal.trim() ? `${prevVal.trimEnd()}\n${clean}` : clean;
                    lastConvertedByZoneRef.current[targetZone.id] = nextVal;
                    setTplUndoChip({
                      conversionId,
                      zoneId: targetZone.id,
                      prevZoneValue: prevVal,
                      engineLabel: res.engineLabel,
                    });
                    applyZoneValue(targetZone.id, nextVal);
                    patchInstance((prev) => ({
                      ...prev,
                      stylusStrokes: prev.stylusStrokes.map((s) =>
                        idSet.has(s.id) ? {...s, hiddenByConversionId: conversionId} : s
                      ),
                    }));
                  } catch {
                    setTplHwNotice('Recognition failed — strokes kept safely.');
                  }
                })();
              }
        }
        onAutoActivateStylus={() => {
          if (!readOnly) setDrawMode(true);
        }}
        />
      )}

      {tplHwNotice && !tplUndoChip && (
        <div
          data-template-hw-notice="true"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] rounded-full bg-[#141B29] text-white px-3.5 py-2 shadow-xl text-xs font-medium"
        >
          {tplHwNotice}
        </div>
      )}

      {tplUndoChip && (
        <div
          data-template-hw-undo="true"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] flex items-center gap-2 rounded-full bg-[#141B29] text-white px-3.5 py-2 shadow-xl text-xs font-medium"
        >
          <span>
            Converted to text
            {tplUndoChip.engineLabel ? ` · ${tplUndoChip.engineLabel}` : ''}
          </span>
          <button
            type="button"
            onClick={() => {
              const chip = tplUndoChip;
              setTplUndoChip(null);
              delete lastConvertedByZoneRef.current[chip.zoneId];
              applyZoneValue(chip.zoneId, chip.prevZoneValue);
              patchInstance((prev) => ({
                ...prev,
                stylusStrokes: prev.stylusStrokes.map((s) =>
                  s.hiddenByConversionId === chip.conversionId
                    ? {...s, hiddenByConversionId: undefined}
                    : s
                ),
              }));
            }}
            className="px-2 py-0.5 rounded-full bg-[#D93025] text-white font-semibold cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
};
