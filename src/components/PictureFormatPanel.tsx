import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  Lock,
  Minimize2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  DEFAULT_IMAGE_FORMAT,
  applyFramePreset,
  compressImageDataUrl,
  computeAspectCropRect,
  computeAspectLockedDimensions,
  normalizeImageFormat,
} from '../engines/imageFormatEngine';
import type {
  ImageCropAspect,
  ImageFormatOptions,
  ImageFramePreset,
  ImageWrapMode,
  PdfAnnotation,
} from '../types/document';
import {FloatingPanel} from './FloatingPanel';

interface PictureFormatPanelProps {
  annotation: PdfAnnotation;
  onUpdate: (patch: Partial<PdfAnnotation>) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDelete: () => void;
  onClose: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type PictureTab = 'adjust' | 'frame' | 'layout' | 'crop';

const FRAME_PRESETS: Array<{id: ImageFramePreset; label: string}> = [
  {id: 'none', label: 'None'},
  {id: 'clean-border', label: 'Clean Border'},
  {id: 'rounded', label: 'Rounded'},
  {id: 'soft-shadow', label: 'Soft Shadow'},
  {id: 'polaroid', label: 'Polaroid'},
  {id: 'circle-crop', label: 'Circle Crop'},
];

const WRAP_MODES: Array<{id: ImageWrapMode; label: string; hint: string}> = [
  {id: 'inline', label: 'In line with text', hint: 'Pushes content down'},
  {id: 'in-front', label: 'In front of text', hint: 'Floats above page'},
  {id: 'behind', label: 'Behind text', hint: 'Watermarks under text'},
  {id: 'top-bottom', label: 'Top & bottom', hint: 'Clears lines below'},
];

export const PictureFormatPanel: React.FC<PictureFormatPanelProps> = ({
  annotation,
  onUpdate,
  onBringForward,
  onSendBackward,
  onDelete,
  onClose,
  onNotify,
}) => {
  const [tab, setTab] = useState<PictureTab>('adjust');
  const [compressing, setCompressing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const fmt = normalizeImageFormat(annotation.imageFormat);
  const crop = fmt.crop ?? {x: 0, y: 0, w: 1, h: 1};
  const currentRotation = Math.round(
    (((fmt.rotation ?? annotation.rotation ?? 0) % 360) + 360) % 360
  );

  const widthPct = Math.round(annotation.w * 100);
  const heightPct = Math.round(annotation.h * 100);
  const [widthDraft, setWidthDraft] = useState(String(widthPct));
  const [heightDraft, setHeightDraft] = useState(String(heightPct));

  useEffect(() => {
    setWidthDraft(String(widthPct));
  }, [widthPct, annotation.id]);

  useEffect(() => {
    setHeightDraft(String(heightPct));
  }, [heightPct, annotation.id]);

  const patchFmt = (patch: Partial<ImageFormatOptions>) => {
    const extra: Partial<PdfAnnotation> = {};
    if (patch.rotation !== undefined) {
      extra.rotation = patch.rotation;
    }
    onUpdate({
      ...extra,
      imageFormat: {...fmt, ...patch},
      updatedAt: Date.now(),
    });
  };

  const setRotation = (nextDeg: number) => {
    const norm = Math.round(((nextDeg % 360) + 360) % 360);
    patchFmt({rotation: norm});
  };

  const handleCompress = async () => {
    if (!annotation.imageDataUrl || compressing) return;
    setCompressing(true);
    try {
      const res = await compressImageDataUrl(annotation.imageDataUrl, 0.72);
      const savedKb = Math.max(0, Math.round((res.beforeBytes - res.afterBytes) / 1024));
      onUpdate({
        originalImageDataUrl:
          annotation.originalImageDataUrl ?? annotation.imageDataUrl,
        imageDataUrl: res.dataUrl,
        updatedAt: Date.now(),
      });
      onNotify(
        'success',
        savedKb > 0 ? `Compressed image (−${savedKb} KB)` : 'Image is already compact'
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleChangePicture = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (!url) return;
      onUpdate({
        imageDataUrl: url,
        originalImageDataUrl: url,
        updatedAt: Date.now(),
      });
      onNotify('success', 'Picture replaced');
    };
    reader.readAsDataURL(file);
  };

  const handleResetPicture = () => {
    onUpdate({
      imageDataUrl: annotation.originalImageDataUrl ?? annotation.imageDataUrl,
      rotation: 0,
      imageFormat: {...DEFAULT_IMAGE_FORMAT},
      updatedAt: Date.now(),
    });
    onNotify('info', 'Picture reset to original');
  };

  const handleApplyCropAspect = (aspect: ImageCropAspect) => {
    const nextCrop = computeAspectCropRect(
      Math.max(1, annotation.w * 1000),
      Math.max(1, annotation.h * 1000),
      aspect
    );
    patchFmt({crop: nextCrop});
  };

  return (
    <FloatingPanel
      panelId="picture-format"
      title="Picture Format"
      defaultPosition={{x: 24, y: 120}}
      defaultWidth={332}
      defaultHeight={470}
      minWidth={280}
      onClose={onClose}
      headerExtra={
        <button
          type="button"
          onClick={handleResetPicture}
          title="Reset all picture edits"
          className="px-1.5 py-0.5 rounded text-[10px] font-medium text-[#5A6578] hover:text-[#D93025] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          Reset
        </button>
      }
    >
      <div className="flex flex-col h-full text-xs text-[#141B29] dark:text-slate-100">
        {/* Contextual Sub-tabs */}
        <div className="grid grid-cols-4 gap-1 p-2 border-b border-[#E2E8F0] dark:border-[#243044] shrink-0">
          {(
            [
              {id: 'adjust', label: 'Adjust', icon: SlidersHorizontal},
              {id: 'frame', label: 'Frame', icon: ImageIcon},
              {id: 'layout', label: 'Layout', icon: ArrowUp},
              {id: 'crop', label: 'Crop', icon: Crop},
            ] as const
          ).map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-1.5 px-1 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-[#D93025] text-white'
                  : 'bg-[#F8FAFC] dark:bg-[#0F141E] text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {tab === 'adjust' && (
            <>
              {(
                [
                  {key: 'brightness', label: 'Brightness', min: -100, max: 100, step: 2, suffix: '%'},
                  {key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 2, suffix: '%'},
                  {key: 'sharpness', label: 'Sharpness', min: 0, max: 100, step: 5, suffix: '%'},
                  {key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 5, suffix: '%'},
                  {key: 'tint', label: 'Warm / Cool Tint', min: -100, max: 100, step: 5, suffix: ''},
                  {key: 'grayscale', label: 'Grayscale', min: 0, max: 100, step: 5, suffix: '%'},
                  {key: 'sepia', label: 'Sepia', min: 0, max: 100, step: 5, suffix: '%'},
                  {key: 'blur', label: 'Blur', min: 0, max: 10, step: 0.5, suffix: 'px'},
                ] as const
              ).map((slider) => (
                <label key={slider.key} className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#5A6578] dark:text-slate-400">
                      {slider.label}
                    </span>
                    <span className="font-mono tabular-nums">
                      {fmt[slider.key]}
                      {slider.suffix}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    value={fmt[slider.key]}
                    onChange={(e) =>
                      patchFmt({[slider.key]: Number(e.target.value)})
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
              ))}

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#5A6578] dark:text-slate-400">
                    Transparency (Opacity)
                  </span>
                  <span className="font-mono tabular-nums">
                    {Math.round(fmt.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={Math.round(fmt.opacity * 100)}
                  onChange={(e) =>
                    patchFmt({opacity: Number(e.target.value) / 100})
                  }
                  className="w-full accent-[#D93025] cursor-pointer"
                />
              </label>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#243044] grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCompress()}
                  disabled={compressing}
                  className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Minimize2 className="w-3 h-3" />
                  <span>{compressing ? 'Compressing…' : 'Compress'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Change Picture</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    handleChangePicture(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </div>
            </>
          )}

          {tab === 'frame' && (
            <>
              <div>
                <div className="text-[11px] font-semibold mb-1.5">Frame Presets</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FRAME_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => patchFmt(applyFramePreset(fmt, p.id))}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                        fmt.framePreset === p.id
                          ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                          : 'border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025]/50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#5A6578] dark:text-slate-400">
                    Border ({fmt.borderWidth}px)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={fmt.borderWidth}
                    onChange={(e) =>
                      patchFmt({borderWidth: Number(e.target.value)})
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#5A6578] dark:text-slate-400">
                    Border Colour
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={fmt.borderColor}
                      onChange={(e) => patchFmt({borderColor: e.target.value})}
                      className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span className="font-mono text-[10px]">{fmt.borderColor}</span>
                  </div>
                </label>
              </div>

              <label className="flex items-center justify-between text-[11px] cursor-pointer">
                <span>Drop shadow</span>
                <input
                  type="checkbox"
                  checked={fmt.shadow}
                  onChange={(e) => patchFmt({shadow: e.target.checked})}
                  className="accent-[#D93025]"
                />
              </label>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium">Caption (baked into PDF)</span>
                  <input
                    type="text"
                    value={fmt.caption ?? ''}
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => patchFmt({caption: e.target.value})}
                    placeholder="Figure 1: Diagram caption…"
                    className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium">Alt Text (accessibility)</span>
                  <input
                    type="text"
                    value={fmt.altText ?? ''}
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => patchFmt({altText: e.target.value})}
                    placeholder="Describe this picture…"
                    className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs"
                  />
                </label>
              </div>
            </>
          )}

          {tab === 'layout' && (
            <>
              <div>
                <div className="text-[11px] font-semibold mb-1.5">Wrap &amp; Position</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {WRAP_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => patchFmt({wrapMode: m.id})}
                      className={`p-2 rounded-lg border text-left cursor-pointer ${
                        fmt.wrapMode === m.id
                          ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                          : 'border-[#DDE2EA] dark:border-[#283347]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold">{m.label}</div>
                      <div className="text-[10px] opacity-75">{m.hint}</div>
                    </button>
                  ))}
                </div>
                {fmt.wrapMode === 'behind' && (
                  <p
                    data-behind-text-bg-warning="true"
                    className="mt-2 rounded-lg bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-800/50 px-2.5 py-1.5 text-[10.5px] leading-snug text-amber-900 dark:text-amber-200"
                  >
                    Behind Text blends with multiply so dark text stays visible and
                    selectable on top. Coloured or tinted page backgrounds may shift
                    image colours. Drag via the &ldquo;Behind text&rdquo; handle or
                    border edge.
                  </p>
                )}
              </div>

              <div>
                <div className="text-[11px] font-semibold mb-1.5">Align on Page</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdate({x: 0.05, updatedAt: Date.now()})}
                    className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlignLeft className="w-3 h-3" />
                    <span>Left</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        x: Math.max(0.02, Math.min(0.95, (1 - annotation.w) / 2)),
                        updatedAt: Date.now(),
                      })
                    }
                    className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlignCenter className="w-3 h-3" />
                    <span>Center</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        x: Math.max(0.02, 0.95 - annotation.w),
                        updatedAt: Date.now(),
                      })
                    }
                    className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <AlignRight className="w-3 h-3" />
                    <span>Right</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onBringForward}
                  className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-3 h-3" />
                  <span>Bring Forward</span>
                </button>
                <button
                  type="button"
                  onClick={onSendBackward}
                  className="py-1.5 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowDown className="w-3 h-3" />
                  <span>Send Backward</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold">Rotate &amp; Flip</div>
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() => setRotation(currentRotation - 90)}
                    className="py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
                    title="Rotate 90° left"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation(currentRotation + 90)}
                    className="py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
                    title="Rotate 90° right"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => patchFmt({flipH: !fmt.flipH})}
                    className={`py-1.5 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                      fmt.flipH
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#DDE2EA] dark:border-[#283347]'
                    }`}
                    title="Flip horizontal"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => patchFmt({flipV: !fmt.flipV})}
                    className={`py-1.5 rounded-lg border inline-flex items-center justify-center cursor-pointer ${
                      fmt.flipV
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                        : 'border-[#DDE2EA] dark:border-[#283347]'
                    }`}
                    title="Flip vertical"
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#5A6578] dark:text-slate-400">Free rotation</span>
                    <span className="font-mono tabular-nums">{currentRotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={currentRotation}
                    onChange={(e) => setRotation(Number(e.target.value))}
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Exact Size (% of page)</span>
                  <button
                    type="button"
                    onClick={() => patchFmt({lockAspectRatio: !fmt.lockAspectRatio})}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                      fmt.lockAspectRatio
                        ? 'bg-[#D93025]/10 text-[#D93025]'
                        : 'bg-slate-100 dark:bg-slate-800 text-[#5A6578]'
                    }`}
                  >
                    {fmt.lockAspectRatio ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                    <span>Lock ratio</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#5A6578]">Width (%)</span>
                    <input
                      type="number"
                      min={5}
                      max={98}
                      value={widthDraft}
                      onPointerDown={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setWidthDraft(raw);
                        const num = Number(raw);
                        if (Number.isFinite(num) && num >= 5 && num <= 98) {
                          const next = computeAspectLockedDimensions(
                            annotation.w,
                            annotation.h,
                            'w',
                            num / 100,
                            fmt.lockAspectRatio
                          );
                          onUpdate({w: next.w, h: next.h});
                        }
                      }}
                      onBlur={() => {
                        const num = Math.max(5, Math.min(98, Number(widthDraft) || widthPct));
                        setWidthDraft(String(Math.round(num)));
                        const next = computeAspectLockedDimensions(
                          annotation.w,
                          annotation.h,
                          'w',
                          num / 100,
                          fmt.lockAspectRatio
                        );
                        onUpdate({w: next.w, h: next.h});
                      }}
                      className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] font-mono text-xs"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[#5A6578]">Height (%)</span>
                    <input
                      type="number"
                      min={5}
                      max={98}
                      value={heightDraft}
                      onPointerDown={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setHeightDraft(raw);
                        const num = Number(raw);
                        if (Number.isFinite(num) && num >= 5 && num <= 98) {
                          const next = computeAspectLockedDimensions(
                            annotation.w,
                            annotation.h,
                            'h',
                            num / 100,
                            fmt.lockAspectRatio
                          );
                          onUpdate({w: next.w, h: next.h});
                        }
                      }}
                      onBlur={() => {
                        const num = Math.max(5, Math.min(98, Number(heightDraft) || heightPct));
                        setHeightDraft(String(Math.round(num)));
                        const next = computeAspectLockedDimensions(
                          annotation.w,
                          annotation.h,
                          'h',
                          num / 100,
                          fmt.lockAspectRatio
                        );
                        onUpdate({w: next.w, h: next.h});
                      }}
                      className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] font-mono text-xs"
                    />
                  </label>
                </div>
              </div>
            </>
          )}

          {tab === 'crop' && (
            <>
              <div>
                <div className="text-[11px] font-semibold mb-1.5">Aspect Ratio Crop</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['free', '1:1', '4:3', '16:9'] as ImageCropAspect[]).map((asp) => (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => handleApplyCropAspect(asp)}
                      className="py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium cursor-pointer"
                    >
                      {asp === 'free' ? 'Full' : asp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Left inset</span>
                    <span className="font-mono">{Math.round(crop.x * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    value={Math.round(crop.x * 100)}
                    onChange={(e) => {
                      const nx = Number(e.target.value) / 100;
                      patchFmt({
                        crop: {
                          ...crop,
                          x: nx,
                          w: Math.max(0.1, Math.min(crop.w, 1 - nx)),
                        },
                      });
                    }}
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Top inset</span>
                    <span className="font-mono">{Math.round(crop.y * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    value={Math.round(crop.y * 100)}
                    onChange={(e) => {
                      const ny = Number(e.target.value) / 100;
                      patchFmt({
                        crop: {
                          ...crop,
                          y: ny,
                          h: Math.max(0.1, Math.min(crop.h, 1 - ny)),
                        },
                      });
                    }}
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Crop width</span>
                    <span className="font-mono">{Math.round(crop.w * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={Math.round((1 - crop.x) * 100)}
                    value={Math.round(crop.w * 100)}
                    onChange={(e) =>
                      patchFmt({
                        crop: {...crop, w: Math.max(0.1, Number(e.target.value) / 100)},
                      })
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[11px]">
                    <span>Crop height</span>
                    <span className="font-mono">{Math.round(crop.h * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={Math.round((1 - crop.y) * 100)}
                    value={Math.round(crop.h * 100)}
                    onChange={(e) =>
                      patchFmt({
                        crop: {...crop, h: Math.max(0.1, Number(e.target.value) / 100)},
                      })
                    }
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-2 border-t border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Picture</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-[11px] font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </FloatingPanel>
  );
};
