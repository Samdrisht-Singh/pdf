import {
  ArrowDown,
  ArrowUp,
  Download,
  FileImage,
  FileOutput,
  FlipHorizontal2,
  FlipVertical2,
  FolderArchive,
  ImagePlus,
  Lock,
  RotateCw,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  bundleFilesAsZip,
  detectWebpEncodeSupport,
  extensionForMime,
  getSupportedImageOutputFormats,
  imagesToPdf,
  loadHtmlImage,
  pdfPagesToImages,
  processImageOnCanvas,
} from '../engines/imageEngine';
import {getPdfPageCount, parsePageRange, validatePdfBytes} from '../engines/pdfEngine';
import type {
  DocumentTab,
  ImageEditOptions,
  ImageOutputFormat,
  PageSizeKey,
} from '../types/document';
import {usePinchOnlyZoom} from '../hooks/usePinchOnlyZoom';
import {downloadBlob, downloadPdfBytes, formatBytes} from '../utils/download';

export type ImagesStudioSubMode = 'convert' | 'img2pdf' | 'pdf2img';

interface ImagesPdfStudioProps {
  subMode: ImagesStudioSubMode;
  activeTab: DocumentTab | null;
  defaultPageSize: Exclude<PageSizeKey, 'Fit'>;
  defaultImageQuality: number;
  onOpenNewPdfTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

interface LoadedImageItem {
  id: string;
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}

export const ImagesPdfStudio: React.FC<ImagesPdfStudioProps> = ({
  subMode,
  activeTab,
  defaultPageSize,
  defaultImageQuality,
  onOpenNewPdfTab,
  onNotify,
}) => {
  const supportedFormats = useMemo(() => getSupportedImageOutputFormats(), []);
  const webpSupported = useMemo(() => detectWebpEncodeSupport(), []);

  if (subMode === 'convert') {
    return (
      <ImageConverterPanel
        supportedFormats={supportedFormats}
        webpSupported={webpSupported}
        defaultQuality={defaultImageQuality}
        onNotify={onNotify}
      />
    );
  }
  if (subMode === 'img2pdf') {
    return (
      <ImagesToPdfPanel
        defaultPageSize={defaultPageSize}
        onOpenNewPdfTab={onOpenNewPdfTab}
        onNotify={onNotify}
      />
    );
  }
  return (
    <PdfToImagesPanel
      activeTab={activeTab}
      supportedFormats={supportedFormats}
      webpSupported={webpSupported}
      defaultQuality={defaultImageQuality}
      onNotify={onNotify}
    />
  );
};

const ImageConverterPanel: React.FC<{
  supportedFormats: {mime: ImageOutputFormat; label: string; ext: string}[];
  webpSupported: boolean;
  defaultQuality: number;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({supportedFormats, webpSupported, defaultQuality, onNotify}) => {
  const [images, setImages] = useState<LoadedImageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lockAspect, setLockAspect] = useState(true);
  const [format, setFormat] = useState<ImageOutputFormat>('image/png');
  const [quality, setQuality] = useState(defaultQuality);
  const [targetWidth, setTargetWidth] = useState(800);
  const [targetHeight, setTargetHeight] = useState(600);
  const [rotateDegrees, setRotateDegrees] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [crop, setCrop] = useState({x: 0, y: 0, w: 1, h: 1});

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewSize, setPreviewSize] = useState<number>(0);
  const [previewDims, setPreviewDims] = useState<{w: number; h: number}>({
    w: 0,
    h: 0,
  });
  const [processing, setProcessing] = useState(false);

  const selectedImage = images.find((i) => i.id === selectedId) ?? null;
  const previewPinch = usePinchOnlyZoom({minScale: 0.5, maxScale: 4.0});

  useEffect(() => {
    return () => {
      images.forEach((img) => URL.revokeObjectURL(img.objectUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleImportImages = async (fileList: FileList | File[] | null) => {
    if (!fileList) return;
    const loaded: LoadedImageItem[] = [];
    for (const file of Array.from(fileList)) {
      if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|bmp)$/i.test(file.name)) {
        onNotify('error', `Unsupported file "${file.name}"`, 'Select PNG, JPG, WEBP, or BMP images.');
        continue;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const blob = new Blob([bytes.buffer as ArrayBuffer], {type: file.type || 'image/png'});
      const objectUrl = URL.createObjectURL(blob);
      try {
        const htmlImg = await loadHtmlImage(objectUrl);
        loaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: file.name,
          mimeType: file.type || 'image/png',
          bytes,
          objectUrl,
          naturalWidth: htmlImg.naturalWidth,
          naturalHeight: htmlImg.naturalHeight,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        onNotify(
          'error',
          `Could not decode "${file.name}"`,
          err instanceof Error ? err.message : 'Browser cannot decode this format.'
        );
      }
    }
    if (loaded.length > 0) {
      setImages((prev) => [...prev, ...loaded]);
      if (!selectedId) {
        const first = loaded[0];
        setSelectedId(first.id);
        setTargetWidth(first.naturalWidth);
        setTargetHeight(first.naturalHeight);
        setCrop({x: 0, y: 0, w: 1, h: 1});
        setRotateDegrees(0);
        setFlipH(false);
        setFlipV(false);
      }
    }
  };

  const selectItem = (item: LoadedImageItem) => {
    setSelectedId(item.id);
    setTargetWidth(item.naturalWidth);
    setTargetHeight(item.naturalHeight);
    setCrop({x: 0, y: 0, w: 1, h: 1});
    setRotateDegrees(0);
    setFlipH(false);
    setFlipV(false);
  };

  // Live preview render for the selected image
  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl(null);
      setPreviewSize(0);
      return;
    }
    let cancelled = false;
    let nextUrl: string | null = null;

    const timer = setTimeout(async () => {
      try {
        const htmlImg = await loadHtmlImage(selectedImage.objectUrl);
        if (cancelled) return;
        const opts: ImageEditOptions = {
          format,
          quality,
          targetWidth,
          targetHeight,
          rotateDegrees,
          flipHorizontal: flipH,
          flipVertical: flipV,
          crop,
          backgroundColor: bgColor,
        };
        const out = await processImageOnCanvas(htmlImg, opts);
        if (cancelled) return;
        nextUrl = URL.createObjectURL(out.blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setPreviewSize(out.blob.size);
        setPreviewDims({w: out.width, h: out.height});
      } catch {
        // Handled cleanly on export
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    selectedImage,
    format,
    quality,
    targetWidth,
    targetHeight,
    rotateDegrees,
    flipH,
    flipV,
    crop,
    bgColor,
  ]);

  const applyWidth = (w: number) => {
    const safeW = Math.max(1, Math.min(8000, w || 1));
    setTargetWidth(safeW);
    if (lockAspect && selectedImage) {
      const cropAspect =
        (selectedImage.naturalWidth * crop.w) /
        Math.max(1, selectedImage.naturalHeight * crop.h);
      setTargetHeight(Math.max(1, Math.round(safeW / cropAspect)));
    }
  };

  const applyHeight = (h: number) => {
    const safeH = Math.max(1, Math.min(8000, h || 1));
    setTargetHeight(safeH);
    if (lockAspect && selectedImage) {
      const cropAspect =
        (selectedImage.naturalWidth * crop.w) /
        Math.max(1, selectedImage.naturalHeight * crop.h);
      setTargetWidth(Math.max(1, Math.round(safeH * cropAspect)));
    }
  };

  const applyCropPreset = (ratio: number | null) => {
    if (!selectedImage) return;
    if (ratio === null) {
      setCrop({x: 0, y: 0, w: 1, h: 1});
      setTargetWidth(selectedImage.naturalWidth);
      setTargetHeight(selectedImage.naturalHeight);
      return;
    }
    const natRatio = selectedImage.naturalWidth / selectedImage.naturalHeight;
    let w = 1;
    let h = 1;
    if (natRatio > ratio) {
      w = ratio / natRatio;
    } else {
      h = natRatio / ratio;
    }
    const x = (1 - w) / 2;
    const y = (1 - h) / 2;
    setCrop({x, y, w, h});
    setTargetWidth(Math.round(selectedImage.naturalWidth * w));
    setTargetHeight(Math.round(selectedImage.naturalHeight * h));
  };

  const handleExportCurrent = async () => {
    if (!selectedImage) return;
    setProcessing(true);
    try {
      const htmlImg = await loadHtmlImage(selectedImage.objectUrl);
      const out = await processImageOnCanvas(htmlImg, {
        format,
        quality,
        targetWidth,
        targetHeight,
        rotateDegrees,
        flipHorizontal: flipH,
        flipVertical: flipV,
        crop,
        backgroundColor: bgColor,
      });
      const base = selectedImage.name.replace(/\.[^.]+$/, '');
      const ext = extensionForMime(out.mimeType);
      downloadBlob(out.blob, `${base}.${ext}`);
      onNotify(
        'success',
        `Exported ${base}.${ext}`,
        `${out.width}×${out.height}px · ${formatBytes(out.blob.size)}`
      );
    } catch (err) {
      onNotify(
        'error',
        'Image export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleBatchExportZip = async () => {
    if (images.length === 0) return;
    setProcessing(true);
    try {
      const outFiles: {name: string; blob: Blob}[] = [];
      const ext = extensionForMime(format);
      for (const item of images) {
        const htmlImg = await loadHtmlImage(item.objectUrl);
        const isCurrent = item.id === selectedId;
        const out = await processImageOnCanvas(htmlImg, {
          format,
          quality,
          targetWidth: isCurrent ? targetWidth : item.naturalWidth,
          targetHeight: isCurrent ? targetHeight : item.naturalHeight,
          rotateDegrees: isCurrent ? rotateDegrees : 0,
          flipHorizontal: isCurrent ? flipH : false,
          flipVertical: isCurrent ? flipV : false,
          crop: isCurrent ? crop : {x: 0, y: 0, w: 1, h: 1},
          backgroundColor: bgColor,
        });
        const base = item.name.replace(/\.[^.]+$/, '');
        outFiles.push({name: `${base}.${ext}`, blob: out.blob});
      }
      const zip = await bundleFilesAsZip(outFiles);
      downloadBlob(zip, `folioforge-images-${ext}.zip`);
      onNotify(
        'success',
        `Batch exported ${outFiles.length} images`,
        `Downloaded as folioforge-images-${ext}.zip`
      );
    } catch (err) {
      onNotify(
        'error',
        'Batch export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-[#ECEEF2] dark:bg-[#0F141E]">
      {/* Left Queue & Upload Column */}
      <div className="w-full lg:w-64 bg-white dark:bg-[#18202F] border-b lg:border-b-0 lg:border-r border-[#DDE2EA] dark:border-[#283347] p-4 flex flex-col gap-3 shrink-0">
        <label className="w-full flex items-center justify-center gap-2 rounded-md border border-dashed border-[#D93025]/60 bg-[#D93025]/5 hover:bg-[#D93025]/10 px-3 py-2.5 text-xs font-medium text-[#D93025] cursor-pointer transition-colors">
          <ImagePlus className="w-4 h-4" />
          <span>Import Images</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/bmp,.bmp"
            multiple
            className="hidden"
            onChange={(e) => {
              const picked = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              if (picked.length > 0) void handleImportImages(picked);
            }}
          />
        </label>

        <div className="flex-1 overflow-y-auto space-y-1.5 max-h-48 lg:max-h-none">
          {images.length === 0 ? (
            <p className="text-xs text-[#5A6578] dark:text-slate-400 text-center py-6">
              Import PNG, JPG, WEBP, or BMP files to convert, resize, crop, or compress locally.
            </p>
          ) : (
            images.map((item) => (
              <div
                key={item.id}
                onClick={() => selectItem(item)}
                className={`flex items-center gap-2 p-2 rounded border cursor-pointer transition-colors ${
                  item.id === selectedId
                    ? 'border-[#D93025] bg-[#D93025]/5'
                    : 'border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <img
                  src={item.objectUrl}
                  alt={item.name}
                  className="w-9 h-9 object-cover rounded-xs border border-[#DDE2EA] dark:border-[#283347] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#141B29] dark:text-slate-100 truncate">
                    {item.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                    {item.naturalWidth}×{item.naturalHeight} · {formatBytes(item.bytes.byteLength)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    URL.revokeObjectURL(item.objectUrl);
                    const next = images.filter((x) => x.id !== item.id);
                    setImages(next);
                    if (selectedId === item.id) {
                      if (next[0]) selectItem(next[0]);
                      else setSelectedId(null);
                    }
                  }}
                  className="p-1 text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                  aria-label="Remove image"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {images.length > 1 && (
          <button
            type="button"
            disabled={processing}
            onClick={() => void handleBatchExportZip()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] py-2 px-3 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:border-[#D93025] cursor-pointer"
          >
            <FolderArchive className="w-3.5 h-3.5 text-[#D93025]" />
            <span>Convert All ({images.length}) to ZIP</span>
          </button>
        )}
      </div>

      {/* Center Live Canvas Preview (touch pinch zooms only the image) */}
      <div
        ref={previewPinch.containerRef}
        data-images-pinch-stage="true"
        className="flex-1 min-w-0 p-6 flex flex-col items-center justify-center overflow-auto ff-pinch-surface"
      >
        {!selectedImage ? (
          <div className="max-w-md text-center space-y-2">
            <FileImage className="w-10 h-10 mx-auto text-[#5A6578]/60" />
            <h3
              className="text-base font-semibold text-[#141B29] dark:text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Local Image Converter &amp; Editor
            </h3>
            <p className="text-xs text-[#5A6578] dark:text-slate-400">
              Convert between PNG, JPG, {webpSupported ? 'verified WEBP, ' : ''}and true
              24-bit uncompressed BMP with crop, resize, rotate, flip, and background fill.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 max-w-full">
            <div
              ref={previewPinch.stageRef}
              className="bg-[repeating-conic-gradient(#d1d5db_0%_25%,#ffffff_0%_50%)] dark:bg-[repeating-conic-gradient(#283347_0%_25%,#18202F_0%_50%)] [background-size:16px_16px] p-3 rounded-md border border-[#DDE2EA] dark:border-[#283347] shadow-xs max-w-full"
            >
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Converted Preview"
                  draggable={false}
                  className="max-h-[52vh] max-w-full object-contain block pointer-events-none select-none"
                />
              )}
            </div>
            <div className="text-xs font-mono tabular-nums text-[#5A6578] dark:text-slate-400 flex items-center gap-2">
              <span>
                Output: {previewDims.w}×{previewDims.h}px
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(previewSize)}</span>
              <span aria-hidden="true">·</span>
              <span>{format}</span>
            </div>
          </div>
        )}
      </div>

      {/* Right Inspector Controls */}
      <div className="w-full lg:w-76 bg-white dark:bg-[#18202F] border-t lg:border-t-0 lg:border-l border-[#DDE2EA] dark:border-[#283347] p-4 overflow-y-auto space-y-4 shrink-0">
        <div>
          <label className="block text-xs font-semibold text-[#141B29] dark:text-slate-200 mb-1.5">
            Output Format
          </label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ImageOutputFormat)}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
          >
            {supportedFormats.map((f) => (
              <option key={f.mime} value={f.mime}>
                {f.label} (.{f.ext})
              </option>
            ))}
          </select>
          {!webpSupported && (
            <p className="mt-1 text-[11px] text-[#5A6578] dark:text-slate-400">
              WEBP export is hidden because this browser does not support native WEBP encoding.
            </p>
          )}
        </div>

        {(format === 'image/jpeg' || format === 'image/webp') && (
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-[#141B29] dark:text-slate-200">
                Quality
              </span>
              <span className="font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                {Math.round(quality * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(quality * 100)}
              onChange={(e) => setQuality(Number(e.target.value) / 100)}
              className="w-full accent-[#D93025] cursor-pointer"
            />
          </div>
        )}

        {(format === 'image/jpeg' || format === 'image/bmp') && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#141B29] dark:text-slate-200">
              Background Fill
            </span>
            <label className="inline-flex items-center gap-2 text-xs font-mono cursor-pointer">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-6 h-6 rounded border border-[#DDE2EA] cursor-pointer"
              />
              <span className="text-[#5A6578] dark:text-slate-400">{bgColor}</span>
            </label>
          </div>
        )}

        <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#141B29] dark:text-slate-200">
              Resize (px)
            </span>
            <button
              type="button"
              onClick={() => setLockAspect((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-[#5A6578] hover:text-[#141B29] dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              {lockAspect ? (
                <Lock className="w-3 h-3 text-[#D93025]" />
              ) : (
                <Unlock className="w-3 h-3" />
              )}
              <span>{lockAspect ? 'Aspect locked' : 'Free resize'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-[#5A6578] dark:text-slate-400">
              Width
              <input
                type="number"
                min={1}
                max={8000}
                value={targetWidth}
                disabled={!selectedImage}
                onChange={(e) => applyWidth(Number(e.target.value))}
                className="mt-0.5 w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1 text-xs font-mono tabular-nums text-[#141B29] dark:text-slate-100"
              />
            </label>
            <label className="text-[11px] text-[#5A6578] dark:text-slate-400">
              Height
              <input
                type="number"
                min={1}
                max={8000}
                value={targetHeight}
                disabled={!selectedImage}
                onChange={(e) => applyHeight(Number(e.target.value))}
                className="mt-0.5 w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1 text-xs font-mono tabular-nums text-[#141B29] dark:text-slate-100"
              />
            </label>
          </div>
        </div>

        <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-3 space-y-2">
          <span className="block text-xs font-semibold text-[#141B29] dark:text-slate-200">
            Transform
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!selectedImage}
              onClick={() =>
                setRotateDegrees((d) => (((d + 90) % 360) as 0 | 90 | 180 | 270))
              }
              className="flex items-center justify-center gap-1 rounded border border-[#DDE2EA] dark:border-[#283347] py-1.5 text-xs hover:border-[#D93025] disabled:opacity-40 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>{rotateDegrees}°</span>
            </button>
            <button
              type="button"
              disabled={!selectedImage}
              onClick={() => setFlipH((v) => !v)}
              className={`flex items-center justify-center gap-1 rounded border py-1.5 text-xs disabled:opacity-40 cursor-pointer ${
                flipH
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                  : 'border-[#DDE2EA] dark:border-[#283347]'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>Flip H</span>
            </button>
            <button
              type="button"
              disabled={!selectedImage}
              onClick={() => setFlipV((v) => !v)}
              className={`flex items-center justify-center gap-1 rounded border py-1.5 text-xs disabled:opacity-40 cursor-pointer ${
                flipV
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                  : 'border-[#DDE2EA] dark:border-[#283347]'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span>Flip V</span>
            </button>
          </div>
        </div>

        <div className="border-t border-[#DDE2EA] dark:border-[#283347] pt-3 space-y-2">
          <span className="block text-xs font-semibold text-[#141B29] dark:text-slate-200">
            Crop Presets &amp; Trim
          </span>
          <div className="grid grid-cols-4 gap-1">
            {[
              {label: 'Full', ratio: null},
              {label: '1:1', ratio: 1},
              {label: '4:3', ratio: 4 / 3},
              {label: '16:9', ratio: 16 / 9},
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={!selectedImage}
                onClick={() => applyCropPreset(p.ratio)}
                className="rounded border border-[#DDE2EA] dark:border-[#283347] py-1 text-[11px] hover:border-[#D93025] disabled:opacity-40 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#5A6578] dark:text-slate-400">
            <label>
              Width {Math.round(crop.w * 100)}%
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(crop.w * 100)}
                disabled={!selectedImage}
                onChange={(e) => {
                  const nw = Number(e.target.value) / 100;
                  setCrop((c) => ({...c, w: nw, x: Math.min(c.x, 1 - nw)}));
                }}
                className="w-full accent-[#D93025]"
              />
            </label>
            <label>
              Height {Math.round(crop.h * 100)}%
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(crop.h * 100)}
                disabled={!selectedImage}
                onChange={(e) => {
                  const nh = Number(e.target.value) / 100;
                  setCrop((c) => ({...c, h: nh, y: Math.min(c.y, 1 - nh)}));
                }}
                className="w-full accent-[#D93025]"
              />
            </label>
          </div>
        </div>

        <button
          type="button"
          disabled={!selectedImage || processing}
          onClick={() => void handleExportCurrent()}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#D93025] hover:bg-[#B9261C] py-2 px-4 text-xs font-medium text-white disabled:opacity-40 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{processing ? 'Encoding...' : 'Download Converted Image'}</span>
        </button>
      </div>
    </div>
  );
};

const ImagesToPdfPanel: React.FC<{
  defaultPageSize: Exclude<PageSizeKey, 'Fit'>;
  onOpenNewPdfTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({defaultPageSize, onOpenNewPdfTab, onNotify}) => {
  const [items, setItems] = useState<LoadedImageItem[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeKey>(defaultPageSize);
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>(
    'auto'
  );
  const [marginPt, setMarginPt] = useState(24);
  const [outputName, setOutputName] = useState('images-bundle.pdf');
  const [building, setBuilding] = useState(false);

  useEffect(() => {
    return () => {
      items.forEach((i) => URL.revokeObjectURL(i.objectUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addImages = async (fileList: FileList | null) => {
    if (!fileList) return;
    const loaded: LoadedImageItem[] = [];
    for (const file of Array.from(fileList)) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const blob = new Blob([bytes.buffer as ArrayBuffer], {type: file.type || 'image/png'});
      const url = URL.createObjectURL(blob);
      try {
        const img = await loadHtmlImage(url);
        loaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: file.name,
          mimeType: file.type || 'image/png',
          bytes,
          objectUrl: url,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        });
      } catch {
        URL.revokeObjectURL(url);
        onNotify('error', `Skipped "${file.name}"`, 'Unsupported or unreadable image file.');
      }
    }
    if (loaded.length > 0) setItems((prev) => [...prev, ...loaded]);
  };

  const move = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = prev.slice();
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const buildPdf = async (openInReader: boolean) => {
    if (items.length === 0) return;
    setBuilding(true);
    try {
      const pdfBytes = await imagesToPdf(
        items.map((i) => ({name: i.name, bytes: i.bytes, mimeType: i.mimeType})),
        {pageSize, orientation, marginPt}
      );
      const safeName = outputName.trim().toLowerCase().endsWith('.pdf')
        ? outputName.trim()
        : `${outputName.trim() || 'images-bundle'}.pdf`;

      if (openInReader) {
        await onOpenNewPdfTab(safeName, pdfBytes);
        onNotify(
          'success',
          `Created ${safeName}`,
          `${items.length} page${items.length === 1 ? '' : 's'} · ${formatBytes(pdfBytes.byteLength)}`
        );
      } else {
        downloadPdfBytes(pdfBytes, safeName);
        onNotify(
          'success',
          `Downloaded ${safeName}`,
          `${items.length} page${items.length === 1 ? '' : 's'} · ${formatBytes(pdfBytes.byteLength)}`
        );
      }
    } catch (err) {
      onNotify(
        'error',
        'Images to PDF failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-[#ECEEF2] dark:bg-[#0F141E]">
      <div className="flex-1 p-6 overflow-auto">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                className="text-base font-semibold text-[#141B29] dark:text-slate-100"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Combine Images into One PDF
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-slate-400">
                Supports PNG, JPG, WEBP, and BMP. Arrange page order before building.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-2 text-xs font-medium text-white cursor-pointer">
              <ImagePlus className="w-4 h-4" />
              <span>Add Images</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/bmp,.bmp"
                multiple
                className="hidden"
                onChange={(e) => {
                  void addImages(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD2DD] dark:border-[#283347] bg-white dark:bg-[#18202F] p-12 text-center space-y-2">
              <Upload className="w-8 h-8 mx-auto text-[#5A6578]/60" />
              <p className="text-sm font-medium text-[#141B29] dark:text-slate-200">
                No images added yet
              </p>
              <p className="text-xs text-[#5A6578] dark:text-slate-400">
                Click “Add Images” to select one or multiple photos or scans.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md p-3 flex flex-col gap-2"
                >
                  <div className="h-36 bg-[#F7F8FA] dark:bg-[#0F141E] rounded-xs flex items-center justify-center overflow-hidden">
                    <img
                      src={item.objectUrl}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#141B29] dark:text-slate-100 truncate">
                        Page {idx + 1} · {item.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                        {item.naturalWidth}×{item.naturalHeight}px
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        aria-label="Move earlier"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(idx, 1)}
                        disabled={idx === items.length - 1}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        aria-label="Move later"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(item.objectUrl);
                          setItems((prev) => prev.filter((x) => x.id !== item.id));
                        }}
                        className="p-1 rounded text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right PDF Settings Panel */}
      <div className="w-full lg:w-76 bg-white dark:bg-[#18202F] border-t lg:border-t-0 lg:border-l border-[#DDE2EA] dark:border-[#283347] p-4 space-y-4 shrink-0">
        <div>
          <label className="block text-xs font-semibold text-[#141B29] dark:text-slate-200 mb-1">
            Page Size
          </label>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(e.target.value as PageSizeKey)}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs text-[#141B29] dark:text-slate-100"
          >
            <option value="A4">A4 (210 × 297 mm)</option>
            <option value="Letter">US Letter (8.5 × 11 in)</option>
            <option value="Legal">US Legal (8.5 × 14 in)</option>
            <option value="Fit">Fit Page to Each Image</option>
          </select>
        </div>

        {pageSize !== 'Fit' && (
          <div>
            <label className="block text-xs font-semibold text-[#141B29] dark:text-slate-200 mb-1">
              Orientation
            </label>
            <select
              value={orientation}
              onChange={(e) =>
                setOrientation(e.target.value as 'auto' | 'portrait' | 'landscape')
              }
              className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs text-[#141B29] dark:text-slate-100"
            >
              <option value="auto">Auto (match image aspect)</option>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold text-[#141B29] dark:text-slate-200">
              Page Margin
            </span>
            <span className="font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
              {marginPt} pt
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={72}
            step={6}
            value={marginPt}
            onChange={(e) => setMarginPt(Number(e.target.value))}
            className="w-full accent-[#D93025] cursor-pointer"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#141B29] dark:text-slate-200 mb-1">
            Output Filename
          </label>
          <input
            type="text"
            value={outputName}
            onChange={(e) => setOutputName(e.target.value)}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs text-[#141B29] dark:text-slate-100"
          />
        </div>

        <div className="space-y-2 pt-2">
          <button
            type="button"
            disabled={items.length === 0 || building}
            onClick={() => void buildPdf(true)}
            className="w-full rounded-md bg-[#D93025] hover:bg-[#B9261C] py-2 px-3 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
          >
            {building ? 'Creating PDF...' : 'Create & Open in Reader'}
          </button>
          <button
            type="button"
            disabled={items.length === 0 || building}
            onClick={() => void buildPdf(false)}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] py-2 px-3 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            Create &amp; Download PDF
          </button>
        </div>
      </div>
    </div>
  );
};

const PdfToImagesPanel: React.FC<{
  activeTab: DocumentTab | null;
  supportedFormats: {mime: ImageOutputFormat; label: string; ext: string}[];
  webpSupported: boolean;
  defaultQuality: number;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({activeTab, supportedFormats, webpSupported, defaultQuality, onNotify}) => {
  const [externalPdf, setExternalPdf] = useState<{
    name: string;
    bytes: Uint8Array;
    numPages: number;
  } | null>(null);
  const [useExternal, setUseExternal] = useState(false);

  const sourcePdf =
    useExternal && externalPdf
      ? externalPdf
      : activeTab
        ? {name: activeTab.name, bytes: activeTab.bytes, numPages: activeTab.numPages}
        : null;

  const [pageSelection, setPageSelection] = useState<'all' | 'range'>('all');
  const [rangeInput, setRangeInput] = useState('1');
  const [format, setFormat] = useState<ImageOutputFormat>('image/png');
  const [quality, setQuality] = useState(defaultQuality);
  const [scale, setScale] = useState(2);
  const [bgColor, setBgColor] = useState('#ffffff');

  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<{done: number; total: number}>({
    done: 0,
    total: 0,
  });
  const cancelRef = useRef<{cancelled: boolean}>({cancelled: false});
  const [outputs, setOutputs] = useState<
    {name: string; blob: Blob; url: string; pageNumber: number}[]
  >([]);

  useEffect(() => {
    return () => {
      outputs.forEach((o) => URL.revokeObjectURL(o.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadExternalPdf = async (file: File | undefined) => {
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const check = validatePdfBytes(bytes);
      if (!check.valid) {
        onNotify('error', 'Invalid PDF', check.error);
        return;
      }
      const numPages = await getPdfPageCount(bytes);
      setExternalPdf({name: file.name, bytes, numPages});
      setUseExternal(true);
      setRangeInput(`1-${numPages}`);
    } catch (err) {
      onNotify(
        'error',
        'Could not load PDF',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const runExport = async () => {
    if (!sourcePdf) return;
    let pageNumbers: number[];
    if (pageSelection === 'all') {
      pageNumbers = Array.from({length: sourcePdf.numPages}, (_, i) => i + 1);
    } else {
      const parsed = parsePageRange(rangeInput, sourcePdf.numPages);
      if (parsed.error) {
        onNotify('error', 'Invalid page range', parsed.error);
        return;
      }
      pageNumbers = parsed.pages;
    }

    outputs.forEach((o) => URL.revokeObjectURL(o.url));
    setOutputs([]);
    cancelRef.current = {cancelled: false};
    setExporting(true);
    setProgress({done: 0, total: pageNumbers.length});

    try {
      const rendered = await pdfPagesToImages(
        sourcePdf.bytes,
        sourcePdf.name,
        {
          pageNumbers,
          format,
          quality,
          scale,
          backgroundColor: bgColor,
        },
        (done, total) => setProgress({done, total}),
        cancelRef.current
      );
      const withUrls = rendered.map((r) => ({
        ...r,
        url: URL.createObjectURL(r.blob),
      }));
      setOutputs(withUrls);
      onNotify(
        'success',
        `Rendered ${withUrls.length} page image${withUrls.length === 1 ? '' : 's'}`,
        `Format: ${extensionForMime(format).toUpperCase()} at ${scale * 72} DPI`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify(msg === 'Export cancelled.' ? 'info' : 'error', msg);
    } finally {
      setExporting(false);
    }
  };

  const downloadZip = async () => {
    if (outputs.length === 0 || !sourcePdf) return;
    const zip = await bundleFilesAsZip(
      outputs.map((o) => ({name: o.name, blob: o.blob}))
    );
    const base = sourcePdf.name.replace(/\.pdf$/i, '');
    downloadBlob(zip, `${base}-images.zip`);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row bg-[#ECEEF2] dark:bg-[#0F141E]">
      {/* Main Rendered Gallery */}
      <div className="flex-1 p-6 overflow-auto">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                className="text-base font-semibold text-[#141B29] dark:text-slate-100"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Export PDF Pages as Images
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-slate-400">
                {sourcePdf
                  ? `Source: ${sourcePdf.name} · ${sourcePdf.numPages} pages`
                  : 'Open a PDF tab or import a PDF file to render pages.'}
              </p>
            </div>
            {outputs.length > 0 && (
              <button
                type="button"
                onClick={() => void downloadZip()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#162032] dark:bg-slate-700 hover:opacity-90 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span>Download All ({outputs.length}) as ZIP</span>
              </button>
            )}
          </div>

          {exporting && (
            <div className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md p-4 flex items-center justify-between gap-4">
              <div className="flex-1 space-y-1.5">
                <div className="flex justify-between text-xs font-mono tabular-nums">
                  <span>Rendering pages locally...</span>
                  <span>
                    {progress.done} / {progress.total}
                  </span>
                </div>
                <div className="h-1.5 bg-[#ECEEF2] dark:bg-[#0F141E] rounded overflow-hidden">
                  <div
                    className="h-full bg-[#D93025] transition-all"
                    style={{
                      width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelRef.current.cancelled = true;
                }}
                className="rounded border border-[#DDE2EA] dark:border-[#283347] px-2.5 py-1 text-xs font-medium hover:border-[#DC2626] hover:text-[#DC2626] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {outputs.length === 0 && !exporting ? (
            <div className="rounded-lg border border-dashed border-[#CBD2DD] dark:border-[#283347] bg-white dark:bg-[#18202F] p-12 text-center space-y-2">
              <FileOutput className="w-8 h-8 mx-auto text-[#5A6578]/60" />
              <p className="text-sm font-medium text-[#141B29] dark:text-slate-200">
                Ready to render PDF pages
              </p>
              <p className="text-xs text-[#5A6578] dark:text-slate-400">
                Choose format and resolution on the right, then click “Render Pages”.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {outputs.map((item) => (
                <div
                  key={item.name}
                  className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-md p-3 flex flex-col gap-2"
                >
                  <div className="h-44 bg-[#F7F8FA] dark:bg-[#0F141E] rounded-xs flex items-center justify-center overflow-hidden">
                    <img
                      src={item.url}
                      alt={item.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#141B29] dark:text-slate-100 truncate">
                        Page {item.pageNumber}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                        {formatBytes(item.blob.size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlob(item.blob, item.name)}
                      className="inline-flex items-center gap-1 rounded border border-[#DDE2EA] dark:border-[#283347] px-2 py-1 text-[11px] font-medium hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Settings Column */}
      <div className="w-full lg:w-76 bg-white dark:bg-[#18202F] border-t lg:border-t-0 lg:border-l border-[#DDE2EA] dark:border-[#283347] p-4 space-y-4 shrink-0">
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#141B29] dark:text-slate-200">
            Source PDF
          </span>
          <div className="flex gap-1 p-1 rounded bg-[#ECEEF2] dark:bg-[#0F141E]">
            <button
              type="button"
              onClick={() => setUseExternal(false)}
              className={`flex-1 py-1 text-xs font-medium rounded cursor-pointer ${
                !useExternal
                  ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                  : 'text-[#5A6578]'
              }`}
            >
              Active Tab
            </button>
            <button
              type="button"
              onClick={() => setUseExternal(true)}
              className={`flex-1 py-1 text-xs font-medium rounded cursor-pointer ${
                useExternal
                  ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                  : 'text-[#5A6578]'
              }`}
            >
              Choose File
            </button>
          </div>
          {useExternal && (
            <label className="block text-center rounded border border-dashed border-[#DDE2EA] dark:border-[#283347] py-2 px-2 text-xs text-[#D93025] cursor-pointer hover:border-[#D93025]">
              {externalPdf ? externalPdf.name : 'Select PDF from device...'}
              <input
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  void handleLoadExternalPdf(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-[#141B29] dark:text-slate-200">
            Pages
          </span>
          <div className="flex gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                checked={pageSelection === 'all'}
                onChange={() => setPageSelection('all')}
                className="accent-[#D93025]"
              />
              <span>All ({sourcePdf?.numPages ?? 0})</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                checked={pageSelection === 'range'}
                onChange={() => setPageSelection('range')}
                className="accent-[#D93025]"
              />
              <span>Range</span>
            </label>
          </div>
          {pageSelection === 'range' && (
            <input
              type="text"
              value={rangeInput}
              onChange={(e) => setRangeInput(e.target.value)}
              placeholder="e.g. 1, 3-4"
              className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs font-mono"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#141B29] dark:text-slate-200 mb-1">
            Image Format
          </label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ImageOutputFormat)}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
          >
            {supportedFormats.map((f) => (
              <option key={f.mime} value={f.mime}>
                {f.label} (.{f.ext})
              </option>
            ))}
          </select>
          {!webpSupported && (
            <p className="mt-1 text-[11px] text-[#5A6578]">
              WEBP hidden (unsupported in this browser).
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#141B29] dark:text-slate-200 mb-1">
            Resolution
          </label>
          <select
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
          >
            <option value={1}>72 DPI (Fast / Web)</option>
            <option value={2}>144 DPI (Sharp / Standard)</option>
            <option value={3}>216 DPI (High-Res Print)</option>
          </select>
        </div>

        {(format === 'image/jpeg' || format === 'image/webp') && (
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold">Quality</span>
              <span className="font-mono tabular-nums">
                {Math.round(quality * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={Math.round(quality * 100)}
              onChange={(e) => setQuality(Number(e.target.value) / 100)}
              className="w-full accent-[#D93025]"
            />
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">Page Background</span>
          <input
            type="color"
            value={bgColor}
            onChange={(e) => setBgColor(e.target.value)}
            className="w-6 h-6 rounded border border-[#DDE2EA] cursor-pointer"
          />
        </div>

        <button
          type="button"
          disabled={!sourcePdf || exporting}
          onClick={() => void runExport()}
          className="w-full rounded-md bg-[#D93025] hover:bg-[#B9261C] py-2 px-3 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
        >
          {exporting ? 'Rendering...' : 'Render Pages'}
        </button>
      </div>
    </div>
  );
};
