import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CameraOff,
  Check,
  Crop,
  Download,
  FilePlus2,
  FolderPlus,
  RotateCw,
  ScanLine,
  ScanText,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {imagesToPdf} from '../engines/imageEngine';
import {
  applyScanFilter,
  defaultDocumentQuad,
  detectDocumentQuad,
  encodeRgbaToImage,
  mediaToRgba,
  rotateRgba90,
  warpPerspectiveRgba,
  type DocumentQuad,
  type RgbaBuffer,
  type ScanFilterMode,
} from '../engines/scannerEngine';
import type {PageSizeKey} from '../types/document';
import {usePinchOnlyZoom} from '../hooks/usePinchOnlyZoom';
import {downloadBytes, formatBytes} from '../utils/download';
import type {OcrQueuedImage} from './OcrStudio';

interface ScannedPageItem {
  id: string;
  name: string;
  rawRgba: RgbaBuffer;
  rawPreviewUrl: string;
  quad: DocumentQuad;
  filter: ScanFilterMode;
  processedRgba: RgbaBuffer;
  processedPreviewUrl: string;
  encodedBytes: Uint8Array;
}

interface DocumentScannerProps {
  defaultPageSize: Exclude<PageSizeKey, 'Fit'>;
  onOpenPdfInNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onSaveToVault: (
    name: string,
    bytes: Uint8Array,
    source: 'converted' | 'created' | 'edited',
    operation: string,
    sourceName: string,
    sourceSize: number
  ) => Promise<void>;
  onSendToOcr: (images: OcrQueuedImage[]) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type CornerKey = keyof DocumentQuad;

const FILTER_OPTIONS: Array<{id: ScanFilterMode; label: string; desc: string}> = [
  {id: 'magic', label: 'Magic Color', desc: 'White paper + crisp ink'},
  {id: 'bw', label: 'Adaptive B&W', desc: 'Shadow-free monochrome'},
  {id: 'grayscale', label: 'Grayscale', desc: 'Auto-level monochrome'},
  {id: 'original', label: 'Original', desc: 'Straightened photo'},
];

async function renderScanItem(
  id: string,
  name: string,
  rawRgba: RgbaBuffer,
  rawPreviewUrl: string,
  quad: DocumentQuad,
  filter: ScanFilterMode
): Promise<ScannedPageItem> {
  const warped = warpPerspectiveRgba(rawRgba, quad, 1800);
  const filtered = applyScanFilter(warped, filter);
  const encoded = await encodeRgbaToImage(filtered, 'image/jpeg', 0.9);
  return {
    id,
    name,
    rawRgba,
    rawPreviewUrl,
    quad,
    filter,
    processedRgba: filtered,
    processedPreviewUrl: encoded.dataUrl,
    encodedBytes: encoded.bytes,
  };
}

export const DocumentScanner: React.FC<DocumentScannerProps> = ({
  defaultPageSize,
  onOpenPdfInNewTab,
  onSaveToVault,
  onSendToOcr,
  onNotify,
}) => {
  const [pages, setPages] = useState<ScannedPageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<'crop' | 'preview'>('crop');
  const [isBusy, setIsBusy] = useState(false);

  // Live Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const [draggingCorner, setDraggingCorner] = useState<CornerKey | null>(null);
  const scanPinch = usePinchOnlyZoom({
    minScale: 0.75,
    maxScale: 4.0,
    disablePan: Boolean(draggingCorner),
    shouldIgnorePan: (target) =>
      target instanceof HTMLElement && Boolean(target.closest('button, input, select')),
  });

  const selectedPage = pages.find((p) => p.id === selectedId) ?? pages[0] ?? null;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async (desiredFacing: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera capture is unavailable in this browser context. Use Import Photo instead.'
      );
      return;
    }
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: {ideal: desiredFacing},
          width: {ideal: 1920},
          height: {ideal: 1080},
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      // Bind stream once video element mounts
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Camera permission was denied or no camera was detected.';
      setCameraError(msg);
      setCameraActive(false);
    }
  };

  const addRgbaAsScannedPage = async (rgba: RgbaBuffer, label: string) => {
    setIsBusy(true);
    try {
      const rawEncoded = await encodeRgbaToImage(rgba, 'image/jpeg', 0.85);
      const quad = detectDocumentQuad(rgba);
      const id = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const item = await renderScanItem(id, label, rgba, rawEncoded.dataUrl, quad, 'magic');
      setPages((prev) => [...prev, item]);
      setSelectedId(id);
      setEditorMode('crop');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCaptureCameraFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      onNotify('error', 'Camera not ready', 'Wait a moment for the video feed to start.');
      return;
    }
    try {
      const rgba = mediaToRgba(video, 2000);
      await addRgbaAsScannedPage(rgba, `Scan Page ${pages.length + 1}`);
      stopCamera();
      onNotify('success', 'Page captured', 'Adjust the 4 corners or switch to Enhanced Preview.');
    } catch (err) {
      onNotify(
        'error',
        'Capture failed',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleImportPhotos = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name)
    );
    if (files.length === 0) {
      onNotify('error', 'No images found', 'Select PNG, JPG, WEBP, or BMP document photos.');
      return;
    }
    stopCamera();
    setIsBusy(true);
    try {
      let lastId: string | null = null;
      const newItems: ScannedPageItem[] = [];
      for (const file of files) {
        const url = URL.createObjectURL(file);
        try {
          const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error(`Could not decode "${file.name}".`));
            el.src = url;
          });
          const rgba = mediaToRgba(img, 2000);
          const rawEncoded = await encodeRgbaToImage(rgba, 'image/jpeg', 0.85);
          const quad = detectDocumentQuad(rgba);
          const id = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const item = await renderScanItem(
            id,
            file.name.replace(/\.[^.]+$/, ''),
            rgba,
            rawEncoded.dataUrl,
            quad,
            'magic'
          );
          newItems.push(item);
          lastId = id;
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      setPages((prev) => [...prev, ...newItems]);
      if (lastId) setSelectedId(lastId);
      setEditorMode('crop');
      onNotify(
        'success',
        `Imported ${newItems.length} scan photo${newItems.length === 1 ? '' : 's'}`,
        'Edges auto-detected. Drag corners to fine-tune.'
      );
    } catch (err) {
      onNotify(
        'error',
        'Photo import failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setIsBusy(false);
    }
  };

  const reprocessPage = async (
    page: ScannedPageItem,
    nextQuad: DocumentQuad,
    nextFilter: ScanFilterMode
  ) => {
    setIsBusy(true);
    try {
      const updated = await renderScanItem(
        page.id,
        page.name,
        page.rawRgba,
        page.rawPreviewUrl,
        nextQuad,
        nextFilter
      );
      setPages((prev) => prev.map((p) => (p.id === page.id ? updated : p)));
    } catch (err) {
      onNotify(
        'error',
        'Perspective warp failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRotateSelected = async () => {
    if (!selectedPage || isBusy) return;
    setIsBusy(true);
    try {
      const rotatedRaw = rotateRgba90(selectedPage.rawRgba, true);
      const rawEncoded = await encodeRgbaToImage(rotatedRaw, 'image/jpeg', 0.85);
      // Rotate normalized quad clockwise 90 deg: (x, y) -> (1 - y, x)
      const rotPt = (pt: {x: number; y: number}) => ({x: 1 - pt.y, y: pt.x});
      const nextQuad: DocumentQuad = {
        tl: rotPt(selectedPage.quad.bl),
        tr: rotPt(selectedPage.quad.tl),
        br: rotPt(selectedPage.quad.tr),
        bl: rotPt(selectedPage.quad.br),
      };
      const updated = await renderScanItem(
        selectedPage.id,
        selectedPage.name,
        rotatedRaw,
        rawEncoded.dataUrl,
        nextQuad,
        selectedPage.filter
      );
      setPages((prev) => prev.map((p) => (p.id === selectedPage.id ? updated : p)));
    } finally {
      setIsBusy(false);
    }
  };

  const updateCornerFromPointer = (corner: CornerKey, clientX: number, clientY: number) => {
    if (!selectedPage || !cropStageRef.current) return;
    const rect = cropStageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    setPages((prev) =>
      prev.map((p) =>
        p.id === selectedPage.id
          ? {...p, quad: {...p.quad, [corner]: {x: nx, y: ny}}}
          : p
      )
    );
  };

  const handleCornerPointerUp = () => {
    if (!draggingCorner || !selectedPage) return;
    setDraggingCorner(null);
    void reprocessPage(selectedPage, selectedPage.quad, selectedPage.filter);
  };

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const deletePage = (id: string) => {
    setPages((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const buildCombinedPdf = async (): Promise<Uint8Array> => {
    return imagesToPdf(
      pages.map((p) => ({
        name: `${p.name}.jpg`,
        bytes: p.encodedBytes,
        mimeType: 'image/jpeg',
      })),
      {
        pageSize: defaultPageSize,
        orientation: 'auto',
        marginPt: 18,
      }
    );
  };

  const handleExportPdf = async (action: 'open' | 'download' | 'vault') => {
    if (pages.length === 0 || isBusy) return;
    setIsBusy(true);
    try {
      const pdfBytes = await buildCombinedPdf();
      const fileName =
        pages.length === 1
          ? `${pages[0].name}-scan.pdf`
          : `FolioForge-Scan-${pages.length}p.pdf`;
      const srcSize = pages.reduce((acc, p) => acc + p.encodedBytes.byteLength, 0);

      if (action === 'open') {
        await onOpenPdfInNewTab(fileName, pdfBytes);
      } else if (action === 'download') {
        downloadBytes(pdfBytes, fileName);
        onNotify('success', 'Scan PDF downloaded', `${fileName} · ${formatBytes(pdfBytes.byteLength)}`);
      } else {
        await onSaveToVault(
          fileName,
          pdfBytes,
          'created',
          'Document Scan → PDF',
          `${pages.length} scanned page(s)`,
          srcSize
        );
      }
    } catch (err) {
      onNotify(
        'error',
        'Scan PDF export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownloadCurrentImage = async (mime: 'image/jpeg' | 'image/png') => {
    if (!selectedPage) return;
    const encoded = await encodeRgbaToImage(selectedPage.processedRgba, mime, 0.92);
    const ext = mime === 'image/png' ? 'png' : 'jpg';
    downloadBytes(encoded.bytes, `${selectedPage.name}-scan.${ext}`, mime);
  };

  const handleSendQueueToOcr = () => {
    if (pages.length === 0) return;
    const queue: OcrQueuedImage[] = pages.map((p) => ({
      id: p.id,
      name: `${p.name}.jpg`,
      width: p.processedRgba.width,
      height: p.processedRgba.height,
      bytes: p.encodedBytes,
      mime: 'image/jpeg',
      previewUrl: p.processedPreviewUrl,
    }));
    onSendToOcr(queue);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-[#ECEEF2] dark:bg-[#0F141E] overflow-hidden">
      {/* Main Capture & Perspective Crop Area */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {/* Scanner Toolbar */}
        <div className="shrink-0 bg-white dark:bg-[#18202F] border-b border-[#DDE2EA] dark:border-[#283347] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/bmp"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files ? Array.from(e.target.files) : [];
                e.target.value = '';
                if (picked.length > 0) void handleImportPhotos(picked);
              }}
            />
            <button
              type="button"
              onClick={() => (cameraActive ? stopCamera() : void startCamera())}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                cameraActive
                  ? 'bg-[#162032] text-white dark:bg-[#334155]'
                  : 'bg-[#D93025] hover:bg-[#B91C1C] text-white'
              }`}
            >
              {cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
              <span>{cameraActive ? 'Stop Camera' : 'Live Camera'}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#D93025]" />
              <span>Import Photo(s)</span>
            </button>

            {selectedPage && !cameraActive && (
              <>
                <div className="w-px h-5 bg-[#DDE2EA] dark:bg-[#283347] mx-1" />
                <button
                  type="button"
                  onClick={() => setEditorMode('crop')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                    editorMode === 'crop'
                      ? 'bg-[#162032] text-white dark:bg-[#D93025]'
                      : 'text-[#5A6578] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>4-Corner Crop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                    editorMode === 'preview'
                      ? 'bg-[#162032] text-white dark:bg-[#D93025]'
                      : 'text-[#5A6578] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Enhanced Result</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void reprocessPage(
                      selectedPage,
                      detectDocumentQuad(selectedPage.rawRgba),
                      selectedPage.filter
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] whitespace-nowrap"
                >
                  Auto-Detect
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void reprocessPage(selectedPage, defaultDocumentQuad(), selectedPage.filter)
                  }
                  className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] whitespace-nowrap"
                >
                  Reset Frame
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRotateSelected()}
                  className="p-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B]"
                  title="Rotate 90° clockwise"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          {selectedPage && !cameraActive && (
            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
              <span>
                {selectedPage.processedRgba.width}×{selectedPage.processedRgba.height}px ·{' '}
                {formatBytes(selectedPage.encodedBytes.byteLength)}
              </span>
            </div>
          )}
        </div>

        {/* Filter Strip when a page is selected */}
        {selectedPage && !cameraActive && (
          <div className="shrink-0 bg-[#F8FAFC] dark:bg-[#111827] border-b border-[#DDE2EA] dark:border-[#283347] px-4 py-2 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8] mr-1">
              Enhancement
            </span>
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isBusy}
                onClick={() => void reprocessPage(selectedPage, selectedPage.quad, opt.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                  selectedPage.filter === opt.id
                    ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] dark:text-[#FCA5A5]'
                    : 'border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[#141B29] dark:text-[#E2E8F0] hover:border-[#94A3B8]'
                }`}
                title={opt.desc}
              >
                {opt.label}
              </button>
            ))}

            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleDownloadCurrentImage('image/jpeg')}
                className="px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[11px] font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                Save JPG
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadCurrentImage('image/png')}
                className="px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-[11px] font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                Save PNG
              </button>
            </div>
          </div>
        )}

        {/* Stage Canvas (two-finger pinch zooms only the scanned page) */}
        <div
          ref={scanPinch.containerRef}
          data-scan-pinch-stage="true"
          className="flex-1 min-h-0 flex items-center justify-center p-5 overflow-auto ff-pinch-surface"
        >
          {cameraActive ? (
            <div className="flex flex-col items-center gap-3 max-w-2xl w-full">
              <div className="relative w-full rounded-lg overflow-hidden bg-black border border-[#283347] shadow-lg">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-[62vh] object-contain"
                />
                {/* Framing corner guides */}
                <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-white/60 rounded" />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCaptureCameraFrame()}
                  className="px-5 py-2.5 rounded-md bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Page</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = facingMode === 'environment' ? 'user' : 'environment';
                    setFacingMode(next);
                    void startCamera(next);
                  }}
                  className="px-3 py-2.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0]"
                >
                  Flip Camera
                </button>
              </div>
            </div>
          ) : selectedPage ? (
            editorMode === 'crop' ? (
              <div className="flex flex-col items-center gap-2 max-w-full max-h-full">
                <div
                  ref={(el) => {
                    cropStageRef.current = el;
                    (scanPinch.stageRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
                  }}
                  className="relative inline-block select-none touch-none shadow-md bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347]"
                  onPointerMove={(e) => {
                    if (draggingCorner) {
                      updateCornerFromPointer(draggingCorner, e.clientX, e.clientY);
                    }
                  }}
                  onPointerUp={handleCornerPointerUp}
                  onPointerCancel={handleCornerPointerUp}
                >
                  <img
                    src={selectedPage.rawPreviewUrl}
                    alt={selectedPage.name}
                    draggable={false}
                    className="block max-h-[62vh] max-w-full object-contain pointer-events-none"
                  />

                  {/* Perspective Quadrilateral Overlay */}
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <polygon
                      points={`${selectedPage.quad.tl.x * 100},${selectedPage.quad.tl.y * 100} ${selectedPage.quad.tr.x * 100},${selectedPage.quad.tr.y * 100} ${selectedPage.quad.br.x * 100},${selectedPage.quad.br.y * 100} ${selectedPage.quad.bl.x * 100},${selectedPage.quad.bl.y * 100}`}
                      fill="rgba(217, 48, 37, 0.12)"
                      stroke="#D93025"
                      strokeWidth="0.6"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  {/* 4 Draggable Corner Handles */}
                  {(['tl', 'tr', 'br', 'bl'] as CornerKey[]).map((key) => {
                    const pt = selectedPage.quad[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-label={`Drag ${key.toUpperCase()} corner`}
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          setDraggingCorner(key);
                        }}
                        style={{
                          left: `${pt.x * 100}%`,
                          top: `${pt.y * 100}%`,
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#D93025] border-2 border-white shadow-md cursor-grab active:cursor-grabbing flex items-center justify-center text-[9px] font-bold text-white"
                      >
                        {key.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                  Drag the 4 corner handles onto the page corners, then click{' '}
                  <button
                    type="button"
                    onClick={() => setEditorMode('preview')}
                    className="text-[#D93025] font-semibold hover:underline"
                  >
                    Enhanced Result
                  </button>{' '}
                  to inspect the straightened scan.
                </p>
              </div>
            ) : (
              <div
                ref={scanPinch.stageRef}
                className="flex flex-col items-center gap-2 max-w-full max-h-full"
              >
                <img
                  src={selectedPage.processedPreviewUrl}
                  alt={`${selectedPage.name} enhanced`}
                  draggable={false}
                  className="max-h-[64vh] max-w-full object-contain rounded shadow-md bg-white border border-[#DDE2EA] dark:border-[#283347] pointer-events-none select-none"
                />
                <div className="flex items-center gap-2 text-xs text-[#5A6578] dark:text-[#94A3B8]">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>
                    Rectified via 3×3 perspective homography · Filter:{' '}
                    <strong className="text-[#141B29] dark:text-[#F1F5F9]">
                      {FILTER_OPTIONS.find((f) => f.id === selectedPage.filter)?.label}
                    </strong>
                  </span>
                </div>
              </div>
            )
          ) : (
            <div className="max-w-md text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] mx-auto flex items-center justify-center">
                <ScanLine className="w-6 h-6 text-[#D93025]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                  Offline Document Scanner
                </h3>
                <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] leading-relaxed">
                  Capture paper sheets with your camera or import existing photos. FolioForge
                  detects page corners, applies a 4-point perspective warp, enhances readability,
                  and exports a clean multi-page PDF or hands pages directly to Offline OCR.
                </p>
              </div>
              {cameraError && (
                <div className="rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  {cameraError}
                </div>
              )}
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Start Camera</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9] flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Photo(s)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Multi-Page Scan Queue & Export Panel */}
      <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-3.5 flex flex-col gap-3 overflow-hidden">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
            Scan Queue ({pages.length})
          </h3>
          {pages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPages([]);
                setSelectedId(null);
              }}
              className="text-[11px] text-[#D93025] hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
          {pages.length === 0 ? (
            <div className="text-xs text-[#5A6578] dark:text-[#94A3B8] py-8 text-center">
              Captured or imported pages appear here in PDF export order.
            </div>
          ) : (
            pages.map((p, idx) => {
              const active = selectedPage?.id === p.id;
              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`flex items-center gap-2.5 p-2 rounded-md border cursor-pointer transition-colors ${
                    active
                      ? 'border-[#D93025] bg-[#D93025]/5'
                      : 'border-[#DDE2EA] dark:border-[#283347] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <img
                    src={p.processedPreviewUrl}
                    alt={p.name}
                    className="w-11 h-14 object-cover rounded border border-[#DDE2EA] dark:border-[#283347] bg-white shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#141B29] dark:text-[#F1F5F9] truncate">
                      {idx + 1}. {p.name}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                      {FILTER_OPTIONS.find((f) => f.id === p.filter)?.label} ·{' '}
                      {formatBytes(p.encodedBytes.byteLength)}
                    </div>
                  </div>
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        movePage(idx, -1);
                      }}
                      className="p-1 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#334155] disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        movePage(idx, 1);
                      }}
                      className="p-1 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#334155] disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePage(p.id);
                      }}
                      className="p-1 rounded text-[#D93025] hover:bg-[#D93025]/10"
                      title="Remove page"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Queue Export Actions */}
        <div className="pt-2 border-t border-[#DDE2EA] dark:border-[#283347] space-y-1.5">
          <button
            type="button"
            disabled={pages.length === 0 || isBusy}
            onClick={() => void handleExportPdf('open')}
            className="w-full py-2 px-3 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Open Scanned PDF ({pages.length}p)</span>
          </button>
          <button
            type="button"
            disabled={pages.length === 0 || isBusy}
            onClick={handleSendQueueToOcr}
            className="w-full py-2 px-3 rounded-md border border-[#D93025] text-[#D93025] dark:text-[#FCA5A5] hover:bg-[#D93025]/10 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <ScanText className="w-3.5 h-3.5" />
            <span>Send to Offline OCR</span>
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={pages.length === 0 || isBusy}
              onClick={() => void handleExportPdf('vault')}
              className="py-1.5 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] disabled:opacity-40 flex items-center justify-center gap-1"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Save Vault</span>
            </button>
            <button
              type="button"
              disabled={pages.length === 0 || isBusy}
              onClick={() => void handleExportPdf('download')}
              className="py-1.5 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] disabled:opacity-40 flex items-center justify-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
