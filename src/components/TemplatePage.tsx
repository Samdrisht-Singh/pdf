import {
  GripHorizontal,
  ImagePlus,
  PenLine,
  Plus,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {
  computeMindMapConnectors,
  type TemplateDefinition,
  type TemplatePageInstance,
  type TemplateZoneDef,
} from '../engines/templatesEngine';
import type {
  NotebookCustomTheme,
  StylusSettings,
  StylusStroke,
} from '../types/document';
import {hexToRgba, isHexDark} from '../utils/notebookTheme';
import {StylusInkLayer} from './StylusInkLayer';

export interface TemplatePageProps {
  instance: TemplatePageInstance;
  def: TemplateDefinition;
  theme: NotebookCustomTheme;
  stylusSettings: StylusSettings;
  width: number;
  height: number;
  readOnly?: boolean;
  /** External controlled drawMode (used by TemplateStudioModal); if omitted, managed locally */
  drawMode?: boolean;
  onDrawModeChange?: (next: boolean) => void;
  /** When mounted on an existing PDF page canvas, keep paper backdrop crisp & mask only zone labels/Mind Map */
  overlayOnPdf?: boolean;
  /** Show compact floating Type/Stylus + Mind Map Add Branch bar */
  showMiniToolbar?: boolean;
  /** Optional 1-click handler to turn off an active PDF overlay without deleting the sheet */
  onDismissOverlay?: () => void;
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
  linePx: number
): React.CSSProperties {
  const lc = hexToRgba(theme.lineColor, 0.34);
  if (paperId === 'blank' || paperId === 'mindmap') return {};
  if (paperId === 'grid') {
    const g = Math.max(14, Math.round(linePx * 0.85));
    return {
      backgroundImage: `linear-gradient(to right, ${lc} 1px, transparent 1px), linear-gradient(to bottom, ${lc} 1px, transparent 1px)`,
      backgroundSize: `${g}px ${g}px`,
    };
  }
  if (paperId === 'graph') {
    const minor = Math.max(6, Math.round(linePx * 0.32));
    const major = minor * 5;
    const gMinor = 'rgba(46, 139, 87, 0.18)';
    const gMajor = 'rgba(46, 139, 87, 0.42)';
    return {
      backgroundImage: `linear-gradient(to right, ${gMajor} 1px, transparent 1px), linear-gradient(to bottom, ${gMajor} 1px, transparent 1px), linear-gradient(to right, ${gMinor} 1px, transparent 1px), linear-gradient(to bottom, ${gMinor} 1px, transparent 1px)`,
      backgroundSize: `${major}px ${major}px, ${major}px ${major}px, ${minor}px ${minor}px, ${minor}px ${minor}px`,
    };
  }
  if (paperId === 'dotted') {
    const g = Math.max(14, Math.round(linePx * 0.85));
    return {
      backgroundImage: `radial-gradient(${lc} 1.2px, transparent 1.2px)`,
      backgroundSize: `${g}px ${g}px`,
    };
  }
  if (paperId === 'double-line') {
    const step = Math.max(22, Math.round(linePx * 1.15));
    const inner = Math.max(8, Math.round(step * 0.38));
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${step - inner - 1}px, ${lc} ${step - inner - 1}px, ${lc} ${step - inner}px, transparent ${step - inner}px, transparent ${step - 1}px, ${lc} ${step - 1}px, ${lc} ${step}px)`,
      backgroundSize: `100% ${step}px`,
    };
  }
  if (paperId === 'four-line') {
    const step = Math.max(26, Math.round(linePx * 1.35));
    const g = Math.max(5, Math.round(step / 4));
    const red = 'rgba(214, 72, 72, 0.48)';
    const blue = 'rgba(66, 130, 210, 0.52)';
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, ${red} 0px, ${red} 1px, transparent 1px, transparent ${g}px, ${blue} ${g}px, ${blue} ${g + 1}px, transparent ${g + 1}px, transparent ${g * 2}px, ${blue} ${g * 2}px, ${blue} ${g * 2 + 1}px, transparent ${g * 2 + 1}px, transparent ${g * 3}px, ${red} ${g * 3}px, ${red} ${g * 3 + 1}px, transparent ${g * 3 + 1}px, transparent ${step}px)`,
      backgroundSize: `100% ${step}px`,
    };
  }
  // Default ruled line grid strictly aligned to textarea lineHeight!
  return {
    backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${linePx - 1}px, ${lc} ${linePx - 1}px, ${lc} ${linePx}px)`,
    backgroundSize: `100% ${linePx}px`,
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
  drawMode: controlledDrawMode,
  onDrawModeChange,
  overlayOnPdf = false,
  showMiniToolbar = true,
  onDismissOverlay,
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

  const isMindMap = def.id === 'mindmap';
  const darkPaper = isHexDark(theme.paperColor);

  const zones: TemplateZoneDef[] = useMemo(() => {
    if (liveZones) return liveZones;
    if (instance.customZones && instance.customZones.length > 0) {
      return instance.customZones;
    }
    return def.zones;
  }, [liveZones, instance.customZones, def.zones]);

  const connectors = useMemo(() => {
    if (isMindMap) return computeMindMapConnectors(zones);
    return def.connectors ?? [];
  }, [isMindMap, zones, def.connectors]);

  // Scale line height cleanly with zoom so text ALWAYS sits squarely on ruled lines
  const scaleRatio = Math.max(0.55, Math.min(2.2, width / 680));
  const baseLinePx = Math.max(16, Math.round((theme.lineHeight || 24) * scaleRatio));
  const fontSizePx = Math.max(9.5, Math.min(18, Math.round(baseLinePx * 0.56 * 10) / 10));
  const labelHeightPx = Math.max(16, Math.round(20 * scaleRatio));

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
    // Pick a clean non-overlapping slot cycling around top/bottom/sides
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

  const paperBgColor = overlayOnPdf ? 'transparent' : theme.paperColor;
  const labelBgColor = darkPaper ? '#1B2332' : theme.paperColor || '#FFFFFF';
  const accentLabelBg = darkPaper ? '#242D3F' : '#FBF7EE';
  const writingLinesStyle = useMemo(
    () =>
      overlayOnPdf
        ? {}
        : buildWritingLinesBackground(
            def.id === 'mindmap' ? 'mindmap' : def.id,
            theme,
            baseLinePx
          ),
    [overlayOnPdf, def.id, theme, baseLinePx]
  );

  return (
    <div
      data-template-page="true"
      data-template-id={def.id}
      data-template-instance-id={instance.id}
      onPointerMove={dragAction ? handleZonePointerMove : undefined}
      onPointerUp={dragAction ? handleZonePointerUp : undefined}
      onPointerCancel={dragAction ? handleZonePointerUp : undefined}
      style={{
        width,
        height,
        backgroundColor: paperBgColor,
        color: theme.inkColor,
      }}
      className={`relative select-none overflow-hidden ${
        overlayOnPdf ? 'pointer-events-none' : 'rounded-sm shadow-xl ring-1 ring-black/15'
      }`}
    >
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

      {/* Compact Floating Template Mini-Toolbar (Type | Stylus + Mind Map Add Branch) */}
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
              strokeWidth={Math.max(1.3, 1.8 * scaleRatio)}
              strokeOpacity={0.78}
            />
          ))}
        </svg>
      )}

      {/* Writable Template Zones — dedicated label header bar so ruled lines NEVER cross labels */}
      {zones.map((z) => {
        const borderCol = z.accent ? theme.marginColor : theme.lineColor;
        const isCompactHeader = z.h <= 0.085;
        const isSelected = selectedZoneId === z.id;
        const zoneImage = instance.zoneImages?.[z.id];
        const zoneBg = isMindMap
          ? z.accent
            ? accentLabelBg
            : darkPaper
              ? 'rgba(21,28,40,0.92)'
              : 'rgba(255,255,255,0.95)'
          : overlayOnPdf
            ? 'transparent'
            : z.accent
              ? darkPaper
                ? 'rgba(255,255,255,0.03)'
                : 'rgba(255,255,255,0.55)'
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
              top: `${z.y * 100}%`,
              width: `${z.w * 100}%`,
              height: `${z.h * 100}%`,
              borderColor: isSelected && isMindMap ? '#D93025' : borderCol,
              backgroundColor: zoneBg,
              zIndex: isSelected ? 12 : 4,
            }}
            className={`pointer-events-auto absolute flex flex-col overflow-hidden ${
              z.shape === 'underline'
                ? 'border-b-2'
                : z.shape === 'rounded'
                  ? 'border rounded-lg shadow-xs'
                  : 'border rounded-[2px]'
            }`}
          >
            {/* Dedicated Label Band (solid background masks any ruled lines so lines NEVER cross labels!) */}
            <div
              data-template-zone-label="true"
              onPointerDown={
                isMindMap ? (e) => handleStartZoneDrag(e, z, 'move') : undefined
              }
              style={{
                minHeight: `${labelHeightPx}px`,
                backgroundColor: z.accent ? accentLabelBg : labelBgColor,
                color: z.accent ? theme.marginColor : theme.inkColor,
                borderBottom: isCompactHeader
                  ? undefined
                  : `1px solid ${hexToRgba(borderCol, 0.32)}`,
              }}
              className={`shrink-0 px-1.5 py-0.5 flex items-center justify-between gap-1 select-none ${
                isMindMap && !readOnly && !drawMode ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <div className="flex items-center gap-1 min-w-0">
                {isMindMap && !readOnly && !drawMode && (
                  <GripHorizontal className="w-2.5 h-2.5 opacity-55 shrink-0" />
                )}
                <span
                  style={{fontSize: `${Math.max(8, Math.round(10 * scaleRatio))}px`}}
                  className="font-bold uppercase tracking-wide truncate opacity-90"
                >
                  {z.label}
                </span>
              </div>

              {!readOnly && !drawMode && (isMindMap || !isCompactHeader) && (
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      imageTargetZoneRef.current = z.id;
                      imageInputRef.current?.click();
                    }}
                    className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 opacity-65 hover:opacity-100 cursor-pointer"
                    title="Add image inside this box"
                    aria-label={`Add image to ${z.label}`}
                  >
                    <ImagePlus className="w-2.5 h-2.5" />
                  </button>
                  {isMindMap && z.id !== 'center' && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveMindMapBranch(z.id);
                      }}
                      className="p-0.5 rounded hover:bg-red-500/15 hover:text-[#DC2626] opacity-65 hover:opacity-100 cursor-pointer"
                      title="Remove branch"
                      aria-label={`Remove ${z.label}`}
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Optional Picture Inside Box */}
            {zoneImage && (
              <div className="relative shrink-0 px-1.5 pt-1 flex justify-center">
                <img
                  src={zoneImage}
                  alt={z.label}
                  draggable={false}
                  style={{maxHeight: `${Math.max(36, Math.round(z.h * height * 0.42))}px`}}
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
                    className="absolute top-1.5 right-2 p-0.5 rounded-full bg-black/60 text-white hover:bg-[#DC2626] cursor-pointer"
                    title="Remove image"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            )}

            {/* Real Editable Writing Area — text sits squarely on ruled lines, wraps inside region, scrolls cleanly */}
            <textarea
              ref={(el) => {
                textareaRefs.current[z.id] = el;
              }}
              data-template-field={z.id}
              disabled={readOnly || drawMode}
              value={instance.zoneValues[z.id] ?? ''}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = e.target.value;
                patchInstance((prev) => ({
                  ...prev,
                  zoneValues: {
                    ...prev.zoneValues,
                    [z.id]: val,
                  },
                }));
              }}
              placeholder={z.placeholder}
              style={{
                color: theme.inkColor,
                fontSize: `${fontSizePx}px`,
                lineHeight: `${isCompactHeader ? Math.max(14, Math.round(baseLinePx * 0.85)) : baseLinePx}px`,
                ...(isCompactHeader ? {} : writingLinesStyle),
              }}
              className="flex-1 w-full min-h-0 px-1.5 py-0.5 bg-transparent resize-none overflow-y-auto focus:outline-none placeholder:opacity-45 select-text"
            />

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
      })}

      {/* Stylus Ink Layer directly over template sheet (pen writes ink, finger scrolls) */}
      <StylusInkLayer
        pageNumber={instance.pageNumber}
        surface="notebook"
        width={width}
        height={height}
        active={drawMode && !readOnly}
        hidden={false}
        isDarkSurface={darkPaper}
        settings={stylusSettings}
        strokes={instance.stylusStrokes}
        layoutRevision={`${instance.id}-${zones.length}`}
        onCommitPageStrokes={(nextStrokes: StylusStroke[]) => {
          patchInstance((prev) => ({
            ...prev,
            stylusStrokes: nextStrokes,
          }));
        }}
        onAutoActivateStylus={() => {
          if (!readOnly) setDrawMode(true);
        }}
      />
    </div>
  );
};
