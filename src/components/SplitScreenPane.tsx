import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  FolderOpen,
  Link2,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import React, {useEffect, useRef, useState} from 'react';
import {destroyPdfDocument, loadPdfDocument} from '../engines/pdfjsLoader';
import {
  clampDocZoom,
  createTwoFingerPinchTracker,
  normalizeWheelPinchScale,
  shouldHandleWheelAsPagePinch,
} from '../engines/pinchZoomEngine';
import type {DocumentTab, PinchZoomTarget, VaultFile} from '../types/document';

export interface SplitScreenSource {
  id: string;
  name: string;
  bytes: Uint8Array;
}

interface SplitScreenPaneProps {
  source: SplitScreenSource | null;
  openTabs: DocumentTab[];
  vaultFiles: VaultFile[];
  syncScroll?: boolean;
  onToggleSyncScroll?: () => void;
  primaryPageNumber?: number;
  primaryScrollRatio?: number;
  onSecondaryScrollRatio?: (ratio: number, page: number) => void;
  onSelectSource: (src: SplitScreenSource) => void;
  onClose: () => void;
  pinchZoomTarget?: PinchZoomTarget;
}

export const SplitScreenPane: React.FC<SplitScreenPaneProps> = ({
  source,
  openTabs,
  vaultFiles,
  syncScroll = false,
  onToggleSyncScroll,
  primaryPageNumber,
  primaryScrollRatio,
  onSecondaryScrollRatio,
  onSelectSource,
  onClose,
  pinchZoomTarget = 'page',
}) => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(1);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const suppressSyncRef = useRef(false);

  useEffect(() => {
    let active = true;
    let loaded: PDFDocumentProxy | null = null;
    if (!source) {
      setPdfDoc(null);
      setNumPages(1);
      setPageNumber(1);
      return undefined;
    }
    setLoading(true);
    setError(null);
    void loadPdfDocument(source.bytes)
      .then((doc) => {
        if (!active) {
          void destroyPdfDocument(doc);
          return;
        }
        loaded = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNumber(1);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load PDF');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (loaded) void destroyPdfDocument(loaded);
    };
  }, [source]);

  // Synchronous page & scroll from primary viewer
  useEffect(() => {
    if (!syncScroll || !pdfDoc || !primaryPageNumber) return;
    const clamped = Math.max(1, Math.min(numPages, primaryPageNumber));
    setPageNumber((prev) => (prev === clamped ? prev : clamped));
  }, [syncScroll, pdfDoc, primaryPageNumber, numPages]);

  useEffect(() => {
    if (!syncScroll || primaryScrollRatio === undefined) return;
    const el = viewportRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    if (maxScroll <= 0) return;
    suppressSyncRef.current = true;
    el.scrollTop = Math.round(primaryScrollRatio * maxScroll);
    const t = window.setTimeout(() => {
      suppressSyncRef.current = false;
    }, 60);
    return () => window.clearTimeout(t);
  }, [syncScroll, primaryScrollRatio]);

  useEffect(() => {
    return () => {
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    };
  }, []);

  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const physicalCtrlHeldRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') physicalCtrlHeldRef.current = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') physicalCtrlHeldRef.current = false;
    };
    const resetCtrl = () => {
      physicalCtrlHeldRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', resetCtrl);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', resetCtrl);
    };
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const tracker = createTwoFingerPinchTracker();
    let gestureStartScale = scaleRef.current;

    const onWheel = (e: WheelEvent) => {
      if (
        !shouldHandleWheelAsPagePinch({
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          physicalCtrlHeld: physicalCtrlHeldRef.current,
          pinchZoomTarget,
        })
      ) {
        return;
      }
      e.preventDefault();
      const next = normalizeWheelPinchScale(scaleRef.current, e.deltaY, e.deltaMode);
      setScale(next);
    };

    const onGestureStart = (e: Event) => {
      if (pinchZoomTarget !== 'page') return;
      e.preventDefault();
      gestureStartScale = scaleRef.current;
    };

    const onGestureChange = (e: Event) => {
      if (pinchZoomTarget !== 'page') return;
      e.preventDefault();
      const ge = e as Event & {scale?: number};
      if (typeof ge.scale === 'number') {
        setScale(clampDocZoom(gestureStartScale * ge.scale));
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (pinchZoomTarget !== 'page') return;
      if (e.pointerType === 'pen') return;
      tracker.onPointerDown(e, scaleRef.current);
      if (tracker.getTouchCount() >= 2) {
        el.style.touchAction = 'none';
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (pinchZoomTarget !== 'page') return;
      if (e.pointerType === 'pen') return;
      const snap = tracker.onPointerMove(e);
      if (snap && Math.abs(snap.targetScale - scaleRef.current) >= 0.01) {
        setScale(snap.targetScale);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      tracker.onPointerUpOrCancel(e.pointerId);
      if (tracker.getTouchCount() < 2) {
        el.style.touchAction = pinchZoomTarget === 'page' ? 'pan-x pan-y' : 'auto';
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (pinchZoomTarget !== 'page') return;
      if (e.touches.length >= 2) {
        el.style.touchAction = 'none';
        e.preventDefault();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (pinchZoomTarget !== 'page') return;
      if (e.touches.length >= 2) {
        e.preventDefault();
      }
    };

    el.addEventListener('wheel', onWheel, {passive: false});
    el.addEventListener('touchstart', onTouchStart, {passive: false});
    el.addEventListener('touchmove', onTouchMove, {passive: false});
    el.addEventListener('gesturestart', onGestureStart, {passive: false});
    el.addEventListener('gesturechange', onGestureChange, {passive: false});
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
    };
  }, [pinchZoomTarget]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return undefined;
    let cancelled = false;
    let task: {cancel: () => void; promise: Promise<void>} | null = null;

    async function render() {
      try {
        const page = await pdfDoc!.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({scale});
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pixelW = Math.max(1, Math.floor(viewport.width * dpr));
        const pixelH = Math.max(1, Math.floor(viewport.height * dpr));
        const offscreen = document.createElement('canvas');
        offscreen.width = pixelW;
        offscreen.height = pixelH;
        const offCtx = offscreen.getContext('2d');
        if (!offCtx) return;
        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, viewport.width, viewport.height);
        task = page.render({canvas: offscreen, canvasContext: offCtx, viewport});
        await task.promise;
        if (cancelled || !canvasRef.current) {
          offscreen.width = 0;
          offscreen.height = 0;
          return;
        }
        const canvas = canvasRef.current;
        if (canvas.width !== pixelW) canvas.width = pixelW;
        if (canvas.height !== pixelH) canvas.height = pixelH;
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const visCtx = canvas.getContext('2d');
        if (visCtx) {
          visCtx.setTransform(1, 0, 0, 1, 0, 0);
          visCtx.drawImage(offscreen, 0, 0);
        }
        offscreen.width = 0;
        offscreen.height = 0;
      } catch {
        // ignore cancel
      }
    }
    void render();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  const handlePickLocalFile = async (file: File | undefined) => {
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    onSelectSource({
      id: `local-${Date.now()}`,
      name: file.name,
      bytes: buf,
    });
  };

  return (
    <section
      className="w-full lg:w-[44%] xl:w-[46%] h-[46vh] lg:h-auto border-t lg:border-t-0 lg:border-l border-[#DDE2EA] dark:border-[#243044] bg-[#ECEEF2] dark:bg-[#0D1119] flex flex-col shrink-0 min-h-0"
      aria-label="Split-screen secondary PDF viewer"
    >
      {/* Header Controls */}
      <div className="h-10 px-2.5 bg-white dark:bg-[#151C28] border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 shrink-0 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <Columns2 className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
          <select
            value={source?.id ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              const tabMatch = openTabs.find((t) => t.id === id);
              if (tabMatch) {
                onSelectSource({
                  id: tabMatch.id,
                  name: tabMatch.name,
                  bytes: tabMatch.bytes,
                });
                return;
              }
              const vaultMatch = vaultFiles.find((v) => v.id === id);
              if (vaultMatch) {
                onSelectSource({
                  id: vaultMatch.id,
                  name: vaultMatch.name,
                  bytes: vaultMatch.bytes,
                });
              }
            }}
            className="h-7 max-w-[140px] sm:max-w-[180px] rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2 text-[11px] text-[#141B29] dark:text-slate-100 truncate focus:outline-none focus:border-[#D93025]"
            aria-label="Select PDF for split-screen pane"
          >
            <option value="">Choose second PDF…</option>
            {openTabs.length > 0 && (
              <optgroup label="Open Tabs">
                {openTabs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            )}
            {vaultFiles.length > 0 && (
              <optgroup label="Offline Vault">
                {vaultFiles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] text-[11px] font-medium text-[#475569] dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
            title="Open a local PDF in this split pane"
          >
            <FolderOpen className="w-3 h-3" />
            <span className="hidden sm:inline">File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => {
              void handlePickLocalFile(e.target.files?.[0]);
              e.currentTarget.value = '';
            }}
          />

          {onToggleSyncScroll && (
            <button
              type="button"
              onClick={onToggleSyncScroll}
              aria-pressed={syncScroll}
              className={`h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                syncScroll
                  ? 'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1E3A5F]/40 text-[#2563EB] dark:text-blue-300'
                  : 'border-[#DDE2EA] dark:border-[#283347] text-[#475569] dark:text-slate-300 hover:border-[#2563EB]'
              }`}
              title="Synchronous scrolling with main PDF"
            >
              <Link2 className="w-3 h-3" />
              <span className="hidden sm:inline">Sync</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {pdfDoc && (
            <>
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                aria-label="Split previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono tabular-nums text-[11px] text-[#475569] dark:text-slate-300 px-0.5">
                {pageNumber}/{numPages}
              </span>
              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                aria-label="Split next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setScale((s) => clampDocZoom(s - 0.15))
                }
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Split zoom out"
                title="Zoom Out"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setScale((s) => clampDocZoom(s + 0.15))
                }
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Split zoom in"
                title="Zoom In"
              >
                <Plus className="w-3 h-3" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#5A6578] hover:text-[#D93025] cursor-pointer"
            title="Close Split-Screen"
            aria-label="Close Split-Screen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={viewportRef}
        style={{touchAction: pinchZoomTarget === 'page' ? 'pan-x pan-y' : 'auto'}}
        onScroll={(e) => {
          if (!syncScroll || suppressSyncRef.current || !onSecondaryScrollRatio) {
            return;
          }
          const el = e.currentTarget;
          const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
          const ratio = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
          onSecondaryScrollRatio(ratio, pageNumber);
        }}
        className="flex-1 overflow-auto p-4 flex items-start justify-center"
      >
        {!source ? (
          <div className="my-auto max-w-xs text-center space-y-2.5">
            <Columns2 className="w-7 h-7 mx-auto text-[#5A6578] opacity-60" />
            <p className="text-xs font-medium text-[#141B29] dark:text-slate-100">
              Multi-PDF Split-Screen
            </p>
            <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
              Pick another open tab, a Vault PDF, or open a local PDF to read
              side-by-side offline.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] text-xs font-semibold cursor-pointer"
            >
              Open Second PDF
            </button>
          </div>
        ) : loading ? (
          <div className="my-auto text-xs text-[#5A6578] dark:text-slate-400">
            Rendering split PDF locally…
          </div>
        ) : error ? (
          <div className="my-auto text-xs text-[#D93025]">{error}</div>
        ) : (
          <div className="bg-white shadow-lg ring-1 ring-black/10 rounded-[2px] overflow-hidden shrink-0">
            <canvas ref={canvasRef} className="block" />
          </div>
        )}
      </div>
    </section>
  );
};
