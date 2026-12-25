import React, {useCallback, useRef, useState} from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Maximize2,
  PencilLine,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {useContainedDiagramZoom} from '../hooks/useContainedDiagramZoom';
import {
  getInkOnPaperBlendStyle,
  MILDLINER_PALETTE,
} from '../engines/realNotebookEngine';
import type {PlacedVaultAsset, VaultAssetPin} from '../types/document';

export function getVaultArtDataUrl(artSrc: string, isInlineSvg?: boolean): string {
  const trimmed = artSrc.trim();
  if (isInlineSvg || trimmed.startsWith('<svg')) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(trimmed)}`;
  }
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  ) {
    return trimmed;
  }
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '/');
  if (trimmed.startsWith('/')) {
    // Avoid double-prefixing if already prefixed with base URL (e.g. /pdf/vault/...)
    if (base !== '/' && trimmed.startsWith(base)) {
      return trimmed;
    }
    return `${base}${trimmed.replace(/^\/+/, '')}`;
  }
  return `${base}${trimmed.replace(/^\.\//, '')}`;
}

interface VaultAssetViewerProps {
  asset: PlacedVaultAsset;
  isDarkPaper?: boolean;
  inkBlendMode?: boolean;
  editable?: boolean;
  onChange?: (next: PlacedVaultAsset) => void;
  compact?: boolean;
  /** Hide floating controls bar (used inside minimal thumbnail cards) */
  hideControls?: boolean;
  /** Start in pin-editing mode */
  defaultEditPins?: boolean;
  /** Enable local Ctrl+Wheel / pinch zoom inside viewer (set false inside Infinite Canvas) */
  allowLocalZoom?: boolean;
  /** Show compact zoom buttons even when hideControls is true */
  showZoomControls?: boolean;
}

type DragTarget = {
  pinId: string;
  part: 'anchor' | 'label';
};

/**
 * 2-Layer Study Asset Vault Renderer:
 *  - Layer 1: Clean unlabeled SVG/WebP/PNG artwork blended onto paper grain/grid lines
 *  - Layer 2: Structured JSON `labelMap` with draggable anchor dots, crisp leader lines,
 *             inline-editable pastel Mildliner pills, and Active Recall Quiz toggle.
 */
export const VaultAssetViewer: React.FC<VaultAssetViewerProps> = ({
  asset,
  isDarkPaper = false,
  inkBlendMode = true,
  editable = false,
  onChange,
  compact = false,
  hideControls = false,
  defaultEditPins = false,
  allowLocalZoom = true,
  showZoomControls = false,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const {
    viewportRef,
    zoom,
    pan,
    zoomIn,
    zoomOut,
    resetView,
    onPointerDownZoom,
    onPointerMoveZoom,
    onPointerUpZoom,
    isPinching,
  } = useContainedDiagramZoom({enabled: allowLocalZoom, minZoom: 0.75, maxZoom: 4});
  const [editPins, setEditPins] = useState(defaultEditPins);
  const [addingPin, setAddingPin] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [revealedQuizIds, setRevealedQuizIds] = useState<Record<string, boolean>>({});
  const dragRef = useRef<DragTarget | null>(null);

  const showLabels = asset.showLabels !== false;
  const applyBlend = inkBlendMode && asset.inkBlend !== false;
  const blendStyle = getInkOnPaperBlendStyle(isDarkPaper, applyBlend);
  const artUrl = getVaultArtDataUrl(asset.artSrc, asset.isInlineSvg);

  const safeW = Math.max(100, asset.width || 400);
  const safeH = Math.max(80, asset.height || 300);

  const updatePins = useCallback(
    (updater: (pins: VaultAssetPin[]) => VaultAssetPin[]) => {
      if (!onChange) return;
      onChange({...asset, labelMap: updater(asset.labelMap)});
    },
    [asset, onChange]
  );

  const toggleShowLabels = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!onChange) return;
    setRevealedQuizIds({});
    if (showLabels) {
      setEditPins(false);
      setAddingPin(false);
      setEditingLabelId(null);
    }
    onChange({...asset, showLabels: !showLabels});
  };

  const toNorm = (clientX: number, clientY: number): {x: number; y: number} | null => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0.03, Math.min(0.97, (clientX - rect.left) / rect.width));
    const y = Math.max(0.04, Math.min(0.96, (clientY - rect.top) / rect.height));
    return {x: Number(x.toFixed(4)), y: Number(y.toFixed(4))};
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editable || !editPins || !addingPin) return;
    const pt = toNorm(e.clientX, e.clientY);
    if (!pt) return;
    const newId = `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const lx = pt.x < 0.5 ? Math.max(0.12, pt.x - 0.14) : Math.min(0.88, pt.x + 0.14);
    const ly = pt.y < 0.5 ? Math.max(0.08, pt.y - 0.08) : Math.min(0.92, pt.y + 0.08);
    const defaultColor = MILDLINER_PALETTE[asset.labelMap.length % MILDLINER_PALETTE.length].hex;
    const newPin: VaultAssetPin = {
      id: newId,
      label: 'New Label',
      x: pt.x,
      y: pt.y,
      lx: Number(lx.toFixed(4)),
      ly: Number(ly.toFixed(4)),
      color: defaultColor,
    };
    updatePins((pins) => [...pins, newPin]);
    setSelectedPinId(newId);
    setEditingLabelId(newId);
    setAddingPin(false);
  };

  const startDrag = (
    e: React.PointerEvent,
    pinId: string,
    part: 'anchor' | 'label'
  ) => {
    if (!editable || !editPins) return;
    e.stopPropagation();
    setSelectedPinId(pinId);
    dragRef.current = {pinId, part};
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isPinching()) return;
    const drag = dragRef.current;
    if (!drag || !editable || !editPins) return;
    const pt = toNorm(e.clientX, e.clientY);
    if (!pt) return;
    updatePins((pins) =>
      pins.map((p) => {
        if (p.id !== drag.pinId) return p;
        return drag.part === 'anchor'
          ? {...p, x: pt.x, y: pt.y}
          : {...p, lx: pt.x, ly: pt.y};
      })
    );
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const selectedPin = asset.labelMap.find((p) => p.id === selectedPinId) ?? null;

  return (
    <div
      className="group relative flex h-full w-full flex-col select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setSelectedPinId(null);
          setEditingLabelId(null);
        }
      }}
    >
      {/* Top-right floating toolbar */}
      {!hideControls && (
        <div
          className={`mb-1 flex flex-wrap items-center justify-between gap-1 ${
            compact ? 'text-[10px]' : 'text-[11px]'
          }`}
        >
          <span className="truncate font-semibold text-[#334155] dark:text-slate-200">
            {asset.title}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {editable && onChange && (
              <button
                type="button"
                onClick={toggleShowLabels}
                title={showLabels ? 'Hide labels to quiz yourself' : 'Reveal all labels'}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                  showLabels
                    ? 'border-[#CBD5E1] bg-white/90 text-[#1E293B] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B]/90 dark:text-slate-100'
                    : 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200 dark:border-amber-500 dark:bg-amber-950/80 dark:text-amber-200'
                }`}
              >
                {showLabels ? (
                  <>
                    <EyeOff className="h-3 w-3" />
                    <span>Blank for Quiz</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" />
                    <span>Show Labels</span>
                  </>
                )}
              </button>
            )}

            {editable && onChange && showLabels && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditPins((v) => !v);
                  setAddingPin(false);
                }}
                title="Drag pins, rename labels, or add callouts"
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                  editPins
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#CBD5E1] bg-white/90 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B]/90 dark:text-slate-200'
                }`}
              >
                {editPins ? <Check className="h-3 w-3" /> : <PencilLine className="h-3 w-3" />}
                <span>{editPins ? 'Done' : 'Edit Pins'}</span>
              </button>
            )}

            {editable && onChange && editPins && showLabels && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAddingPin((v) => !v);
                }}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                  addingPin
                    ? 'border-[#D93025] bg-[#D93025] text-white'
                    : 'border-[#CBD5E1] bg-white/90 text-[#334155] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B]/90 dark:text-slate-200'
                }`}
              >
                <Plus className="h-3 w-3" />
                <span>{addingPin ? 'Click diagram' : 'Add Pin'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compact color + delete bar for selected pin while editing */}
      {!hideControls && editable && editPins && showLabels && selectedPin && (
        <div className="mb-1 flex flex-wrap items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white/95 px-2 py-1 text-[10px] shadow-xs dark:border-[#334155] dark:bg-[#161B26]/95">
          <span className="font-medium text-[#64748B] dark:text-slate-400">Pill:</span>
          {MILDLINER_PALETTE.map((sw) => (
            <button
              key={sw.id}
              type="button"
              title={sw.label}
              onClick={(e) => {
                e.stopPropagation();
                updatePins((pins) =>
                  pins.map((p) => (p.id === selectedPin.id ? {...p, color: sw.hex} : p))
                );
              }}
              className={`h-4 w-4 rounded-full border cursor-pointer ${
                selectedPin.color.toLowerCase() === sw.hex.toLowerCase()
                  ? 'border-[#0F172A] ring-2 ring-[#0F172A]/25 dark:border-white'
                  : 'border-black/20'
              }`}
              style={{backgroundColor: sw.hex}}
            />
          ))}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              updatePins((pins) => pins.filter((p) => p.id !== selectedPin.id));
              setSelectedPinId(null);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-red-600 hover:bg-red-50 cursor-pointer dark:text-red-400 dark:hover:bg-red-950/50"
          >
            <Trash2 className="h-3 w-3" />
            <span>Remove</span>
          </button>
        </div>
      )}

      {/* 2-Layer Aligned Zoomable Stage */}
      <div
        ref={viewportRef}
        onPointerDown={(e) => onPointerDownZoom(e, !editPins && !addingPin)}
        onPointerMove={onPointerMoveZoom}
        onPointerUp={onPointerUpZoom}
        onPointerCancel={onPointerUpZoom}
        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${
          allowLocalZoom ? 'touch-none' : ''
        } ${zoom > 1.02 && !editPins && !addingPin ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        {(showZoomControls || (!hideControls && allowLocalZoom)) && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute right-1.5 bottom-1.5 z-[10] flex items-center gap-0.5 rounded-md border border-[#CBD5E1] bg-white/92 px-1 py-0.5 text-[10px] shadow-xs backdrop-blur dark:border-[#334155] dark:bg-[#111723]/92"
          >
            <button
              type="button"
              onClick={zoomOut}
              title="Zoom out diagram"
              className="rounded p-0.5 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <span className="w-8 text-center font-medium tabular-nums text-[#334155] dark:text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={zoomIn}
              title="Zoom in diagram"
              className="rounded p-0.5 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Reset zoom"
              className="rounded p-0.5 hover:bg-slate-100 cursor-pointer dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        )}
        <div
          ref={stageRef}
          onClick={handleStageClick}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className={`relative max-h-full max-w-full ${
            addingPin ? 'cursor-crosshair' : ''
          }`}
          style={{
            aspectRatio: `${safeW} / ${safeH}`,
            width: '100%',
            maxHeight: '100%',
            transform: allowLocalZoom && (zoom !== 1 || pan.x !== 0 || pan.y !== 0)
              ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
              : undefined,
            transformOrigin: 'center center',
            willChange: zoom !== 1 ? 'transform' : undefined,
          }}
        >
          {/* Layer 1: Clean Unlabeled Artwork with smart ink-on-paper blending */}
          <img
            src={artUrl}
            alt={asset.title}
            draggable={false}
            className="pointer-events-none block h-full w-full object-contain"
            style={blendStyle}
          />

          {/* Layer 2A: SVG leader lines */}
          {asset.labelMap.length > 0 && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            >
              {asset.labelMap.map((pin) => {
                const isRevealed = showLabels || Boolean(revealedQuizIds[pin.id]);
                if (!isRevealed) return null;
                return (
                  <g key={`ln-${pin.id}`}>
                    <line
                      x1={pin.x * 100}
                      y1={pin.y * 100}
                      x2={pin.lx * 100}
                      y2={pin.ly * 100}
                      stroke={isDarkPaper ? '#CBD5E1' : '#334155'}
                      strokeWidth="0.45"
                      strokeOpacity={selectedPinId === pin.id ? 0.95 : 0.7}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
            </svg>
          )}

          {/* Layer 2B: Anchor dots & pastel label pills */}
          {asset.labelMap.map((pin, idx) => {
            const isSelected = selectedPinId === pin.id;
            const isEditing = editingLabelId === pin.id;
            const isRevealed = showLabels || Boolean(revealedQuizIds[pin.id]);
            const dotBg = pin.color || '#FEF08A';

            return (
              <React.Fragment key={pin.id}>
                {/* Anchor dot on artwork */}
                <button
                  type="button"
                  onPointerDown={(e) => startDrag(e, pin.id, 'anchor')}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!showLabels) {
                      setRevealedQuizIds((prev) => ({...prev, [pin.id]: !prev[pin.id]}));
                    } else if (editPins) {
                      setSelectedPinId(pin.id);
                    }
                  }}
                  title={
                    !showLabels
                      ? revealedQuizIds[pin.id]
                        ? 'Click to hide'
                        : `Quiz #${idx + 1}: Click to reveal`
                      : editPins
                      ? 'Drag pin anchor'
                      : pin.label
                  }
                  style={{
                    left: `${pin.x * 100}%`,
                    top: `${pin.y * 100}%`,
                    backgroundColor: !showLabels && !isRevealed ? '#F59E0B' : dotBg,
                    transform: 'translate(-50%, -50%)',
                  }}
                  className={`absolute z-[4] flex items-center justify-center rounded-full border border-[#0F172A]/75 shadow-sm transition-transform ${
                    !showLabels && !isRevealed
                      ? 'h-5 w-5 text-[10px] font-bold text-white hover:scale-110 cursor-pointer'
                      : editPins
                      ? 'h-3.5 w-3.5 cursor-grab active:cursor-grabbing hover:scale-125'
                      : 'h-2.5 w-2.5 pointer-events-none'
                  } ${isSelected ? 'ring-2 ring-[#0F766E]' : ''}`}
                >
                  {!showLabels && !isRevealed ? idx + 1 : null}
                </button>

                {/* Pastel Pill Label */}
                {isRevealed && (
                  <div
                    onPointerDown={(e) => {
                      if (!isEditing) startDrag(e, pin.id, 'label');
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!showLabels) {
                        setRevealedQuizIds((prev) => ({...prev, [pin.id]: false}));
                        return;
                      }
                      if (editPins) {
                        setSelectedPinId(pin.id);
                      }
                    }}
                    onDoubleClick={(e) => {
                      if (!editable || !showLabels) return;
                      e.stopPropagation();
                      setEditPins(true);
                      setSelectedPinId(pin.id);
                      setEditingLabelId(pin.id);
                    }}
                    style={{
                      left: `${pin.lx * 100}%`,
                      top: `${pin.ly * 100}%`,
                      backgroundColor: dotBg,
                      color: '#0F172A',
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute z-[5] max-w-[140px] rounded-md border px-1.5 py-0.5 text-center leading-tight font-semibold shadow-sm ${
                      compact ? 'text-[9px]' : 'text-[10.5px]'
                    } ${
                      isSelected
                        ? 'border-[#0F766E] ring-2 ring-[#0F766E]/30'
                        : 'border-[#0F172A]/25'
                    } ${
                      editPins ? 'cursor-grab active:cursor-grabbing' : showLabels ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    {isEditing ? (
                      <input
                        autoFocus
                        type="text"
                        value={pin.label}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const val = e.target.value;
                          updatePins((pins) =>
                            pins.map((p) => (p.id === pin.id ? {...p, label: val} : p))
                          );
                        }}
                        onBlur={() => setEditingLabelId(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            e.preventDefault();
                            setEditingLabelId(null);
                          }
                        }}
                        className="w-24 rounded bg-white/85 px-1 text-[10.5px] font-semibold text-[#0F172A] outline-none"
                      />
                    ) : (
                      <span className="block truncate">{pin.label}</span>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Subtle hint in quiz mode */}
      {!hideControls && !showLabels && asset.labelMap.length > 0 && (
        <div className="mt-1 text-center text-[10px] font-medium text-amber-700 dark:text-amber-300">
          Active Recall Mode — Click numbered dots (1–{asset.labelMap.length}) to test &amp; reveal labels
        </div>
      )}
    </div>
  );
};
