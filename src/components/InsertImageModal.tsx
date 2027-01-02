import {
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Info,
  RotateCcw,
  RotateCw,
  Upload,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  applyFramePreset,
  buildImageCssFilter,
  DEFAULT_IMAGE_FORMAT,
  getImageFrameStyles,
} from '../engines/imageFormatEngine';
import type {
  ImageFormatOptions,
  ImageFramePreset,
  ImageWrapMode,
} from '../types/document';

export interface InsertImagePayload {
  dataUrl: string;
  aspect: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  imageFormat: ImageFormatOptions;
}

interface InsertImageModalProps {
  open: boolean;
  onClose: () => void;
  onInsertDirect: (payload: InsertImagePayload) => void;
  onPlaceManually: (dataUrl: string, aspect: number) => void;
}

type PosKey =
  | 'tl'
  | 'tc'
  | 'tr'
  | 'ml'
  | 'mc'
  | 'mr'
  | 'bl'
  | 'bc'
  | 'br';

const POS_GRID: Array<{key: PosKey; label: string; hAlign: 'left' | 'center' | 'right'; vAlign: 'top' | 'middle' | 'bottom'}> = [
  {key: 'tl', label: 'Top Left', hAlign: 'left', vAlign: 'top'},
  {key: 'tc', label: 'Top Center', hAlign: 'center', vAlign: 'top'},
  {key: 'tr', label: 'Top Right', hAlign: 'right', vAlign: 'top'},
  {key: 'ml', label: 'Middle Left', hAlign: 'left', vAlign: 'middle'},
  {key: 'mc', label: 'Center', hAlign: 'center', vAlign: 'middle'},
  {key: 'mr', label: 'Middle Right', hAlign: 'right', vAlign: 'middle'},
  {key: 'bl', label: 'Bottom Left', hAlign: 'left', vAlign: 'bottom'},
  {key: 'bc', label: 'Bottom Center', hAlign: 'center', vAlign: 'bottom'},
  {key: 'br', label: 'Bottom Right', hAlign: 'right', vAlign: 'bottom'},
];

const FRAME_PRESETS: Array<{id: ImageFramePreset; label: string}> = [
  {id: 'none', label: 'None'},
  {id: 'clean-border', label: 'Border'},
  {id: 'rounded', label: 'Rounded'},
  {id: 'soft-shadow', label: 'Shadow'},
  {id: 'polaroid', label: 'Polaroid'},
  {id: 'circle-crop', label: 'Circle'},
];

const WRAP_LEGEND: Array<{id: ImageWrapMode; label: string; legend: string}> = [
  {id: 'in-front', label: 'In front of text', legend: 'Floats above page content; drag freely anywhere.'},
  {id: 'inline', label: 'In line with text', legend: 'Sits cleanly inside the page flow and shifts text below.'},
  {id: 'top-bottom', label: 'Top & bottom', legend: 'Clears space above and below the image.'},
  {id: 'behind', label: 'Behind text', legend: 'Watermark layer underneath text (keeps text selectable).'},
];

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image.'));
    img.src = src;
  });
}

export const InsertImageModal: React.FC<InsertImageModalProps> = ({
  open,
  onClose,
  onInsertDirect,
  onPlaceManually,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [aspect, setAspect] = useState<number>(1.33);
  const [widthPct, setWidthPct] = useState<number>(42);
  const [posKey, setPosKey] = useState<PosKey>('mc');
  const [format, setFormat] = useState<ImageFormatOptions>(() => ({
    ...DEFAULT_IMAGE_FORMAT,
    wrapMode: 'in-front',
    framePreset: 'none',
    caption: '',
    altText: '',
  }));
  const [dragOver, setDragOver] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, WebP, GIF, or SVG).');
      return;
    }
    setErrorMsg(null);
    const url = URL.createObjectURL(file);
    try {
      const img = await loadHtmlImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = Math.min(Math.max(1, img.naturalWidth), 1600);
      canvas.height = Math.max(
        1,
        Math.round((canvas.width / Math.max(1, img.naturalWidth)) * img.naturalHeight)
      );
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setDataUrl(canvas.toDataURL('image/png'));
      setAspect(canvas.width / Math.max(1, canvas.height));
      setFileName(file.name);
      if (!format.altText) {
        const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        setFormat((prev) => ({...prev, altText: cleanTitle}));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image import failed.');
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Compute normalized rectangle on a standard A4 sheet (aspect ~ 0.707 width/height)
  const placement = useMemo(() => {
    const w = Math.max(0.15, Math.min(0.92, widthPct / 100));
    // A4 page ratio w/h = 0.707 -> normalized h = w * 0.707 / imageAspect
    const h = Math.max(0.06, Math.min(0.84, (w * 0.707) / Math.max(0.25, aspect)));
    const spec = POS_GRID.find((p) => p.key === posKey) ?? POS_GRID[4];
    const marginX = 0.06;
    const marginY = 0.07;

    const x =
      spec.hAlign === 'left'
        ? marginX
        : spec.hAlign === 'right'
          ? Math.max(marginX, 1 - marginX - w)
          : Math.max(marginX, (1 - w) / 2);

    const y =
      spec.vAlign === 'top'
        ? marginY
        : spec.vAlign === 'bottom'
          ? Math.max(marginY, 1 - marginY - h - (format.caption?.trim() ? 0.035 : 0))
          : Math.max(marginY, (1 - h) / 2);

    return {x, y, w, h, label: spec.label};
  }, [widthPct, aspect, posKey, format.caption]);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const frameStyle = getImageFrameStyles(format);
  const cssFilter = buildImageCssFilter(format);
  const transformParts: string[] = [];
  if (format.rotation) transformParts.push(`rotate(${format.rotation}deg)`);
  if (format.flipH) transformParts.push('scaleX(-1)');
  if (format.flipV) transformParts.push('scaleY(-1)');

  const activeWrap = WRAP_LEGEND.find((w) => w.id === format.wrapMode) ?? WRAP_LEGEND[0];

  const handleInsert = () => {
    if (!dataUrl) {
      fileInputRef.current?.click();
      return;
    }
    onInsertDirect({
      dataUrl,
      aspect,
      x: placement.x,
      y: placement.y,
      w: placement.w,
      h: placement.h,
      imageFormat: format,
    });
    onClose();
  };

  return (
    <div
      data-insert-image-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label="Insert Picture"
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-3 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-[min(96vw,840px)] max-h-[90vh] rounded-2xl border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 bg-[#F8FAFC] dark:bg-[#101622]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#D93025]/10 text-[#D93025] shrink-0">
              <ImagePlus className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Insert Image</h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                Choose picture, page position, caption/legend, wrap mode &amp; styling
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Insert Image dialog"
            className="flex items-center justify-center rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 w-8 h-8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          data-insert-image-file-input="true"
          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            void loadFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-[270px_minmax(0,1fr)] gap-4">
          {/* Left: Live Sheet Preview & Upload */}
          <div className="space-y-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void loadFile(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-xl border-2 border-dashed p-3 flex flex-col items-center justify-center gap-2 transition-colors ${
                dragOver
                  ? 'border-[#D93025] bg-[#D93025]/5'
                  : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F141E]'
              }`}
            >
              {/* Mini A4 Page Sheet Preview */}
              <div
                data-insert-image-preview-page="true"
                className="relative w-full max-w-[210px] aspect-[1/1.414] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] rounded shadow-sm overflow-hidden"
              >
                {/* Faint ruled guide lines to clarify positioning */}
                <div className="absolute inset-0 pointer-events-none opacity-35">
                  <div className="absolute top-[7%] left-[6%] right-[6%] h-px bg-slate-300 dark:bg-slate-600" />
                  <div className="absolute top-[50%] left-[6%] right-[6%] border-t border-dashed border-slate-300 dark:border-slate-600" />
                  <div className="absolute bottom-[7%] left-[6%] right-[6%] h-px bg-slate-300 dark:bg-slate-600" />
                  <div className="absolute left-[50%] top-[7%] bottom-[7%] w-px bg-slate-200 dark:bg-slate-700" />
                </div>

                {dataUrl ? (
                  <div
                    style={{
                      left: `${placement.x * 100}%`,
                      top: `${placement.y * 100}%`,
                      width: `${placement.w * 100}%`,
                    }}
                    className="absolute flex flex-col items-center"
                  >
                    <div
                      style={{
                        border: frameStyle.border,
                        borderRadius: frameStyle.borderRadius,
                        boxShadow: frameStyle.boxShadow,
                        padding: frameStyle.padding,
                        background: frameStyle.backgroundColor,
                        opacity:
                          format.wrapMode === 'behind'
                            ? Math.min(0.45, format.opacity)
                            : format.opacity,
                        transform:
                          transformParts.length > 0
                            ? transformParts.join(' ')
                            : undefined,
                      }}
                      className="w-full overflow-hidden"
                    >
                      <img
                        src={dataUrl}
                        alt={format.altText || 'Preview'}
                        style={{filter: cssFilter || undefined}}
                        className="w-full h-auto block object-contain"
                      />
                    </div>
                    {format.caption?.trim() && (
                      <div className="mt-0.5 text-[7px] leading-tight italic text-center text-[#475569] dark:text-slate-300 bg-white/85 dark:bg-[#151C28]/85 px-1 rounded max-w-full truncate">
                        {format.caption.trim()}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center gap-1.5 text-[#64748B] dark:text-slate-400">
                    <ImagePlus className="w-8 h-8 opacity-50" />
                    <span className="text-[11px] font-medium">
                      Drop image here
                    </span>
                    <span className="text-[9.5px]">
                      PNG, JPG, WebP, GIF, or SVG
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                data-insert-image-choose-btn="true"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-8 rounded-lg border border-[#D93025]/40 bg-[#D93025]/10 hover:bg-[#D93025] text-[#D93025] hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{dataUrl ? 'Change image' : 'Choose image file'}</span>
              </button>
              {fileName && (
                <div className="text-[10px] text-[#64748B] truncate max-w-full">
                  {fileName}
                </div>
              )}
              {errorMsg && (
                <div className="text-[10.5px] text-red-600 dark:text-red-400 text-center">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Positioning Readout */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 py-2 text-[10.5px] text-[#475569] dark:text-slate-300 space-y-0.5">
              <div className="flex justify-between">
                <span>Position:</span>
                <span className="font-semibold text-[#141B29] dark:text-slate-100">
                  {placement.label}
                </span>
              </div>
              <div className="flex justify-between font-mono text-[10px]">
                <span>Coordinates:</span>
                <span>
                  X {Math.round(placement.x * 100)}% · Y {Math.round(placement.y * 100)}% · W {Math.round(placement.w * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Right: Positioning, Legend/Caption, Wrap Mode, Frame & Adjustments */}
          <div className="space-y-3.5">
            {/* 1. Image Positioning Grid + Size */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-2.5 bg-white dark:bg-[#101622]">
              <div className="text-xs font-semibold">1. Image Position &amp; Size</div>
              <div className="flex flex-wrap items-start gap-4">
                <div
                  data-insert-image-pos-grid="true"
                  className="grid grid-cols-3 gap-1"
                  aria-label="Page position grid"
                >
                  {POS_GRID.map((cell) => {
                    const active = posKey === cell.key;
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        data-insert-image-pos={cell.key}
                        title={cell.label}
                        aria-label={cell.label}
                        aria-pressed={active}
                        onClick={() => setPosKey(cell.key)}
                        className={`w-10 h-9 rounded border relative cursor-pointer transition-colors ${
                          active
                            ? 'border-[#D93025] bg-[#D93025]/10'
                            : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#151C28] hover:border-[#94A3B8]'
                        }`}
                      >
                        <span
                          className={`absolute w-3 h-2.5 rounded-[1px] ${
                            active ? 'bg-[#D93025]' : 'bg-slate-400 dark:bg-slate-500'
                          } ${
                            cell.hAlign === 'left'
                              ? 'left-1'
                              : cell.hAlign === 'right'
                                ? 'right-1'
                                : 'left-1/2 -translate-x-1/2'
                          } ${
                            cell.vAlign === 'top'
                              ? 'top-1'
                              : cell.vAlign === 'bottom'
                                ? 'bottom-1'
                                : 'top-1/2 -translate-y-1/2'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                <div className="flex-1 min-w-[160px] space-y-2">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-medium">Width on page</span>
                      <span className="font-mono">{widthPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={90}
                      value={widthPct}
                      onChange={(e) => setWidthPct(Number(e.target.value))}
                      className="w-full accent-[#D93025] cursor-pointer"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[25, 42, 60, 82].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setWidthPct(preset)}
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-mono cursor-pointer ${
                          widthPct === preset
                            ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                            : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8]'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Legend / Caption & Alt Text */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-2 bg-white dark:bg-[#101622]">
              <div className="text-xs font-semibold">2. Image Legend / Caption</div>
              <input
                type="text"
                data-insert-image-caption="true"
                value={format.caption ?? ''}
                onChange={(e) =>
                  setFormat((prev) => ({...prev, caption: e.target.value}))
                }
                placeholder="e.g. Fig. 1 — System Architecture Diagram (shown below image)"
                className="w-full h-8 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#151C28] px-2.5 text-xs focus:outline-none focus:border-[#D93025]"
              />
              <input
                type="text"
                data-insert-image-alt="true"
                value={format.altText ?? ''}
                onChange={(e) =>
                  setFormat((prev) => ({...prev, altText: e.target.value}))
                }
                placeholder="Alt text / accessible description (optional)"
                className="w-full h-7 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#151C28] px-2.5 text-[11px] focus:outline-none focus:border-[#D93025]"
              />
            </div>

            {/* 3. Text Wrap & Layer (with Legend Key) */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-2 bg-white dark:bg-[#101622]">
              <div className="text-xs font-semibold">3. Text Wrap &amp; Layer</div>
              <div className="grid grid-cols-2 gap-1.5">
                {WRAP_LEGEND.map((item) => {
                  const active = format.wrapMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-insert-image-wrap={item.id}
                      onClick={() =>
                        setFormat((prev) => ({...prev, wrapMode: item.id}))
                      }
                      className={`text-left rounded-lg border px-2.5 py-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                          : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{item.label}</div>
                      <div className="text-[9.5px] text-[#64748B] dark:text-slate-400 leading-tight">
                        {item.legend}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-start gap-1.5 rounded-lg bg-[#F8FAFC] dark:bg-[#0F141E] border border-[#E2E8F0] dark:border-[#243044] px-2.5 py-1.5 text-[10px] text-[#5A6578] dark:text-slate-400">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#D93025]" />
                <span>
                  <strong>Active legend:</strong> {activeWrap.label} — {activeWrap.legend}
                </span>
              </div>
            </div>

            {/* 4. Frame, Rotate / Flip & Adjustments */}
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-2.5 bg-white dark:bg-[#101622]">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold">4. Frame &amp; Adjustments</div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Rotate left 90°"
                    aria-label="Rotate left 90 degrees"
                    onClick={() =>
                      setFormat((prev) => ({
                        ...prev,
                        rotation: (((prev.rotation ?? 0) - 90) % 360 + 360) % 360,
                      }))
                    }
                    className="p-1.5 rounded border border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Rotate right 90°"
                    aria-label="Rotate right 90 degrees"
                    onClick={() =>
                      setFormat((prev) => ({
                        ...prev,
                        rotation: ((prev.rotation ?? 0) + 90) % 360,
                      }))
                    }
                    className="p-1.5 rounded border border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Flip horizontal"
                    aria-label="Flip horizontal"
                    onClick={() =>
                      setFormat((prev) => ({...prev, flipH: !prev.flipH}))
                    }
                    className={`p-1.5 rounded border cursor-pointer ${
                      format.flipH
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Flip vertical"
                    aria-label="Flip vertical"
                    onClick={() =>
                      setFormat((prev) => ({...prev, flipV: !prev.flipV}))
                    }
                    className={`p-1.5 rounded border cursor-pointer ${
                      format.flipV
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025]'
                    }`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {FRAME_PRESETS.map((fp) => {
                  const active = format.framePreset === fp.id;
                  return (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() =>
                        setFormat((prev) => applyFramePreset(prev, fp.id))
                      }
                      className={`px-2 py-1 rounded-md border text-[10.5px] font-medium cursor-pointer ${
                        active
                          ? 'border-[#D93025] bg-[#D93025] text-white'
                          : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#94A3B8]'
                      }`}
                    >
                      {fp.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                <label className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Opacity</span>
                    <span className="font-mono">{Math.round(format.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(format.opacity * 100)}
                    onChange={(e) =>
                      setFormat((prev) => ({
                        ...prev,
                        opacity: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Bright</span>
                    <span className="font-mono">{format.brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={format.brightness}
                    onChange={(e) =>
                      setFormat((prev) => ({
                        ...prev,
                        brightness: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Contrast</span>
                    <span className="font-mono">{format.contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={format.contrast}
                    onChange={(e) =>
                      setFormat((prev) => ({
                        ...prev,
                        contrast: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Gray</span>
                    <span className="font-mono">{format.grayscale}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={format.grayscale}
                    onChange={(e) =>
                      setFormat((prev) => ({
                        ...prev,
                        grayscale: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center justify-between gap-2">
          <div className="text-[10.5px] text-[#64748B] dark:text-slate-400">
            Select an inserted image anytime to drag, resize, crop, or open Picture Format.
          </div>
          <div className="flex items-center gap-2 ml-auto">
            {dataUrl && (
              <button
                type="button"
                data-insert-image-manual-btn="true"
                onClick={() => {
                  onPlaceManually(dataUrl, aspect);
                  onClose();
                }}
                className="h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] text-xs font-medium hover:border-[#D93025] cursor-pointer"
              >
                Click to place
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-insert-image-confirm-btn="true"
              onClick={handleInsert}
              className="h-9 px-4 rounded-lg bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
            >
              {dataUrl ? 'Insert Image' : 'Choose Image'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
