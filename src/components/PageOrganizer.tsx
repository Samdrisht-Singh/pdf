import {
  ArrowDown,
  ArrowUp,
  Check,
  FilePlus2,
  GripVertical,
  Layers,
  Minus,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import React, {useEffect, useRef, useState} from 'react';
import {bundleFilesAsZip} from '../engines/imageEngine';
import {
  getPdfPageCount,
  mergePdfs,
  parsePageRange,
  reorderPages,
  splitPdfByRanges,
  validatePdfBytes,
} from '../engines/pdfEngine';
import {destroyPdfDocument, loadPdfDocument} from '../engines/pdfjsLoader';
import type {DocumentTab, PageSizeKey} from '../types/document';
import {downloadBlob, downloadPdfBytes, formatBytes} from '../utils/download';

interface PageOrganizerProps {
  tab: DocumentTab;
  allTabs: DocumentTab[];
  selectedPages: number[];
  onChangeSelectedPages: (pages: number[]) => void;
  onReplaceTabBytes: (
    newBytes: Uint8Array,
    newNumPages: number,
    toastTitle: string,
    structuralOp?:
      | {kind: 'insert'; afterPage: number; count: number}
      | {kind: 'delete'; pages: number[]}
      | {kind: 'reorder'; order: number[]}
  ) => void;
  onOpenNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onJumpToReaderPage: (pageNumber: number) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  activeModal: 'none' | 'merge' | 'split' | 'resize';
  onCloseModal: () => void;
  onResizeSelected: (size: Exclude<PageSizeKey, 'Fit'>) => Promise<void>;
}

export const PageOrganizer: React.FC<PageOrganizerProps> = ({
  tab,
  allTabs,
  selectedPages,
  onChangeSelectedPages,
  onReplaceTabBytes,
  onOpenNewTab,
  onJumpToReaderPage,
  onNotify,
  activeModal,
  onCloseModal,
  onResizeSelected,
}) => {
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [thumbWidth, setThumbWidth] = useState(168);
  const [dragPage, setDragPage] = useState<number | null>(null);
  const [dragOverPage, setDragOverPage] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let loaded: PDFDocumentProxy | null = null;

    async function load() {
      try {
        const doc = await loadPdfDocument(tab.bytes);
        if (!active) {
          await destroyPdfDocument(doc);
          return;
        }
        loaded = doc;
        setPdfDoc(doc);
      } catch (err) {
        if (active) {
          onNotify(
            'error',
            'Failed to load thumbnails',
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    }

    void load();
    return () => {
      active = false;
      if (loaded) void destroyPdfDocument(loaded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab.id, tab.version]);

  const toggleSelect = (pageNumber: number) => {
    if (selectedPages.includes(pageNumber)) {
      onChangeSelectedPages(selectedPages.filter((p) => p !== pageNumber));
    } else {
      onChangeSelectedPages([...selectedPages, pageNumber].sort((a, b) => a - b));
    }
  };

  const handleDropReorder = async (targetPage: number) => {
    if (dragPage === null || dragPage === targetPage || busy) {
      setDragPage(null);
      setDragOverPage(null);
      return;
    }

    setBusy(true);
    try {
      const order = Array.from({length: tab.numPages}, (_, i) => i + 1);
      const fromIdx = order.indexOf(dragPage);
      const toIdx = order.indexOf(targetPage);
      order.splice(fromIdx, 1);
      order.splice(toIdx, 0, dragPage);

      const newBytes = await reorderPages(tab.bytes, order);
      onChangeSelectedPages([targetPage]);
      onReplaceTabBytes(
        newBytes,
        tab.numPages,
        `Moved page ${dragPage} to position ${targetPage}`,
        {kind: 'reorder', order}
      );
    } catch (err) {
      onNotify(
        'error',
        'Reorder failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
      setDragPage(null);
      setDragOverPage(null);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#ECEEF2] dark:bg-[#0F141E]">
      {/* Page Grid Area */}
      <div className="flex-1 overflow-auto p-6">
        {!pdfDoc ? (
          <div className="h-full flex items-center justify-center text-sm text-[#5A6578] dark:text-slate-400">
            Rendering page grid...
          </div>
        ) : (
          <div
            className="grid gap-6 justify-items-center"
            style={{
              gridTemplateColumns: `repeat(auto-fill, minmax(${thumbWidth + 28}px, 1fr))`,
            }}
          >
            {Array.from({length: tab.numPages}, (_, i) => i + 1).map((pageNum) => {
              const isSelected = selectedPages.includes(pageNum);
              const isDropTarget = dragOverPage === pageNum && dragPage !== pageNum;
              return (
                <div
                  key={`${tab.id}-${tab.version}-grid-${pageNum}`}
                  draggable={!busy}
                  onDragStart={() => setDragPage(pageNum)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverPage(pageNum);
                  }}
                  onDragLeave={() => {
                    if (dragOverPage === pageNum) setDragOverPage(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleDropReorder(pageNum);
                  }}
                  onDragEnd={() => {
                    setDragPage(null);
                    setDragOverPage(null);
                  }}
                  onDoubleClick={() => onJumpToReaderPage(pageNum)}
                  className={`group flex flex-col items-center gap-2 p-2.5 rounded-md border transition-all select-none cursor-grab active:cursor-grabbing ${
                    isDropTarget
                      ? 'border-[#D93025] bg-[#D93025]/10 scale-[1.02]'
                      : isSelected
                        ? 'border-[#D93025] bg-white dark:bg-[#18202F] shadow-sm'
                        : 'border-transparent hover:bg-white/70 dark:hover:bg-[#18202F]/60'
                  }`}
                >
                  <div
                    onClick={() => toggleSelect(pageNum)}
                    className="relative bg-white border border-[#D4DAE4] dark:border-[#283347] shadow-xs overflow-hidden cursor-pointer"
                  >
                    <GridThumbCanvas
                      pdfDoc={pdfDoc}
                      pageNumber={pageNum}
                      targetWidth={thumbWidth}
                    />
                    <span className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity bg-[#162032]/80 text-white rounded p-0.5">
                      <GripVertical className="w-3 h-3" />
                    </span>
                  </div>

                  <div className="w-full flex items-center justify-between px-1">
                    <button
                      type="button"
                      onClick={() => toggleSelect(pageNum)}
                      className={`w-4 h-4 rounded-xs border flex items-center justify-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#D93025] border-[#D93025] text-white'
                          : 'bg-white dark:bg-[#18202F] border-[#94A3B8] dark:border-slate-500'
                      }`}
                      aria-label={`Select page ${pageNum}`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </button>

                    <span className="text-xs font-mono tabular-nums text-[#141B29] dark:text-slate-200">
                      {pageNum}
                    </span>

                    <button
                      type="button"
                      onClick={() => onJumpToReaderPage(pageNum)}
                      className="text-[11px] text-[#5A6578] hover:text-[#D93025] dark:text-slate-400 dark:hover:text-[#EF4444] cursor-pointer"
                      title="Open page in reader"
                    >
                      View
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Organizer Footer Bar */}
      <footer className="h-9 bg-white dark:bg-[#18202F] border-t border-[#DDE2EA] dark:border-[#283347] px-4 flex items-center justify-between text-xs text-[#5A6578] dark:text-slate-400 shrink-0">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span>
            {selectedPages.length} of {tab.numPages} selected
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-sans hidden sm:inline">
            Drag thumbnails to reorder · Double-click to read
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setThumbWidth((w) => Math.max(110, w - 24))}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Smaller Thumbnails"
          >
            <Minus className="w-3 h-3" />
          </button>
          <input
            type="range"
            min={110}
            max={260}
            step={10}
            value={thumbWidth}
            onChange={(e) => setThumbWidth(Number(e.target.value))}
            className="w-24 accent-[#D93025] cursor-pointer"
            aria-label="Thumbnail Size"
          />
          <button
            type="button"
            onClick={() => setThumbWidth((w) => Math.min(260, w + 24))}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Larger Thumbnails"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      </footer>

      {/* Merge PDFs Modal */}
      {activeModal === 'merge' && (
        <MergePdfModal
          allTabs={allTabs}
          onClose={onCloseModal}
          onOpenNewTab={onOpenNewTab}
          onNotify={onNotify}
        />
      )}

      {/* Split PDF Modal */}
      {activeModal === 'split' && (
        <SplitPdfModal
          tab={tab}
          onClose={onCloseModal}
          onOpenNewTab={onOpenNewTab}
          onNotify={onNotify}
        />
      )}

      {/* Resize Pages Modal */}
      {activeModal === 'resize' && (
        <ResizeModal
          selectedCount={selectedPages.length}
          totalPages={tab.numPages}
          onClose={onCloseModal}
          onApply={onResizeSelected}
        />
      )}
    </div>
  );
};

interface GridThumbCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
}

const GridThumbCanvas: React.FC<GridThumbCanvasProps> = React.memo(
  ({pdfDoc, pageNumber, targetWidth}) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [inView, setInView] = useState(false);

    useEffect(() => {
      const el = wrapperRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') {
        setInView(true);
        return;
      }
      const obs = new IntersectionObserver(
        (entries) => {
          setInView(entries.some((e) => e.isIntersecting));
        },
        {rootMargin: '320px 0px'}
      );
      obs.observe(el);
      return () => obs.disconnect();
    }, []);

    useEffect(() => {
      if (!inView) {
        if (canvasRef.current) {
          canvasRef.current.width = 0;
          canvasRef.current.height = 0;
        }
        return;
      }
      let cancelled = false;
      let task: {cancel: () => void; promise: Promise<void>} | null = null;

      async function draw() {
        try {
          const page = await pdfDoc.getPage(pageNumber);
          if (cancelled || !canvasRef.current) return;
          const base = page.getViewport({scale: 1});
          const scale = targetWidth / Math.max(1, base.width);
          const viewport = page.getViewport({scale});
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const canvas = canvasRef.current;
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, viewport.width, viewport.height);
          task = page.render({canvas, canvasContext: ctx, viewport});
          await task.promise;
        } catch {
          // ignore cancelled
        }
      }

      void draw();
      return () => {
        cancelled = true;
        task?.cancel();
      };
    }, [pdfDoc, pageNumber, targetWidth, inView]);

    return (
      <div
        ref={wrapperRef}
        style={{
          minWidth: targetWidth,
          minHeight: Math.round(targetWidth * 1.35),
        }}
        className="flex items-center justify-center bg-white"
      >
        <canvas ref={canvasRef} className="block" />
      </div>
    );
  }
);
GridThumbCanvas.displayName = 'GridThumbCanvas';

interface MergeItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

const MergePdfModal: React.FC<{
  allTabs: DocumentTab[];
  onClose: () => void;
  onOpenNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({allTabs, onClose, onOpenNewTab, onNotify}) => {
  const [items, setItems] = useState<MergeItem[]>(() =>
    allTabs.map((t) => ({
      id: `tab-${t.id}`,
      name: t.name,
      bytes: t.bytes,
      pageCount: t.numPages,
    }))
  );
  const [outName, setOutName] = useState('merged-document.pdf');
  const [running, setRunning] = useState(false);

  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    const added: MergeItem[] = [];
    for (const file of Array.from(fileList)) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const check = validatePdfBytes(bytes);
        if (!check.valid) {
          onNotify('error', `Skipped "${file.name}"`, check.error);
          continue;
        }
        const pageCount = await getPdfPageCount(bytes);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: file.name,
          bytes,
          pageCount,
        });
      } catch (err) {
        onNotify(
          'error',
          `Could not read "${file.name}"`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
    }
  };

  const move = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const runMerge = async (downloadOnly: boolean) => {
    setRunning(true);
    try {
      const {bytes, pageCount} = await mergePdfs(
        items.map((i) => ({name: i.name, bytes: i.bytes}))
      );
      const finalName = outName.trim().endsWith('.pdf')
        ? outName.trim()
        : `${outName.trim() || 'merged-document'}.pdf`;

      if (downloadOnly) {
        downloadPdfBytes(bytes, finalName);
        onNotify(
          'success',
          'Merged PDF downloaded',
          `${finalName} · ${pageCount} pages · ${formatBytes(bytes.byteLength)}`
        );
      } else {
        await onOpenNewTab(finalName, bytes);
        onNotify(
          'success',
          'Merged PDF opened in new tab',
          `${finalName} · ${pageCount} pages · ${formatBytes(bytes.byteLength)}`
        );
      }
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Merge failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setRunning(false);
    }
  };

  const totalPages = items.reduce((sum, i) => sum + i.pageCount, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Merge PDFs"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl flex flex-col max-h-[85vh] ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#D93025]" />
            <h2
              className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Merge PDFs
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Merge Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#5A6578] dark:text-slate-400">
              Arrange the PDF files in exact output order. Originals are never modified.
            </p>
            <label className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:border-[#D93025] cursor-pointer whitespace-nowrap shrink-0">
              <FilePlus2 className="w-3.5 h-3.5 text-[#D93025]" />
              <span>Add PDFs</span>
              <input
                type="file"
                accept=".pdf,application/pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleAddFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-md divide-y divide-[#DDE2EA] dark:divide-[#283347]">
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#5A6578]">
                Add at least 2 PDF files to merge.
              </p>
            ) : (
              items.map((item, idx) => (
                <div
                  key={item.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[#141B29] dark:text-slate-100 truncate">
                      {idx + 1}. {item.name}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                      {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {formatBytes(item.bytes.byteLength)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => move(idx, -1)}
                      disabled={idx === 0}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(idx, 1)}
                      disabled={idx === items.length - 1}
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) => prev.filter((x) => x.id !== item.id))
                      }
                      className="p-1 rounded text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                      aria-label="Remove file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-medium text-[#141B29] dark:text-slate-200 whitespace-nowrap">
              Output filename
            </label>
            <input
              type="text"
              value={outName}
              onChange={(e) => setOutName(e.target.value)}
              className="flex-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
            />
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between gap-2">
          <span className="text-xs font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
            {items.length} files · {totalPages} total pages
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={items.length < 2 || running}
              onClick={() => void runMerge(true)}
              className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Download
            </button>
            <button
              type="button"
              disabled={items.length < 2 || running}
              onClick={() => void runMerge(false)}
              className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
            >
              {running ? 'Merging...' : 'Merge & Open Tab'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const SplitPdfModal: React.FC<{
  tab: DocumentTab;
  onClose: () => void;
  onOpenNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({tab, onClose, onOpenNewTab, onNotify}) => {
  const midpoint = Math.max(1, Math.floor(tab.numPages / 2));
  const [mode, setMode] = useState<'ranges' | 'every'>('ranges');
  const [rangeText, setRangeText] = useState(
    tab.numPages > 1 ? `1-${midpoint}\n${midpoint + 1}-${tab.numPages}` : '1'
  );
  const [running, setRunning] = useState(false);

  const rangeSpecs =
    mode === 'every'
      ? Array.from({length: tab.numPages}, (_, i) => String(i + 1))
      : rangeText
          .split(/\n|;/)
          .map((s) => s.trim())
          .filter(Boolean);

  const validationError = (() => {
    if (rangeSpecs.length === 0) return 'Enter at least one range.';
    for (const spec of rangeSpecs) {
      const check = parsePageRange(spec, tab.numPages);
      if (check.error) return `"${spec}": ${check.error}`;
    }
    return null;
  })();

  const runSplit = async (asZip: boolean) => {
    if (validationError) return;
    setRunning(true);
    try {
      const parts = await splitPdfByRanges(tab.bytes, rangeSpecs);
      const base = tab.name.replace(/\.pdf$/i, '');

      if (asZip) {
        const zipBlob = await bundleFilesAsZip(
          parts.map((part, idx) => ({
            name: `${base}_part-${idx + 1}_p${part.label}.pdf`,
            blob: new Blob([part.bytes.buffer as ArrayBuffer], {
              type: 'application/pdf',
            }),
          }))
        );
        downloadBlob(zipBlob, `${base}_split.zip`);
        onNotify(
          'success',
          'Split archive downloaded',
          `${parts.length} PDF files bundled in ${base}_split.zip`
        );
      } else {
        for (let i = 0; i < Math.min(parts.length, 6); i++) {
          await onOpenNewTab(
            `${base}_part-${i + 1}_p${parts[i].label}.pdf`,
            parts[i].bytes
          );
        }
        onNotify(
          'success',
          `Split into ${parts.length} PDF${parts.length === 1 ? '' : 's'}`,
          parts.length > 6
            ? 'Opened first 6 parts in tabs (use Download ZIP for all parts).'
            : 'Opened all split parts as document tabs.'
        );
      }
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Split failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Split PDF"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scissors className="w-4 h-4 text-[#D93025]" />
            <h2
              className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Split PDF ({tab.numPages} pages)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Split Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex gap-1 p-1 rounded-md bg-[#ECEEF2] dark:bg-[#0F141E]">
            <button
              type="button"
              onClick={() => setMode('ranges')}
              className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                mode === 'ranges'
                  ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              Custom Ranges
            </button>
            <button
              type="button"
              onClick={() => setMode('every')}
              className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                mode === 'every'
                  ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              Every Page ({tab.numPages} files)
            </button>
          </div>

          {mode === 'ranges' ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#141B29] dark:text-slate-200 block">
                One output PDF per line (e.g. 1-2 on line 1, 3,5 on line 2)
              </label>
              <textarea
                rows={4}
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] p-2.5 text-xs font-mono text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
              />
            </div>
          ) : (
            <p className="text-xs text-[#5A6578] dark:text-slate-400">
              Each of the {tab.numPages} pages will be saved as its own standalone PDF file.
            </p>
          )}

          {validationError && (
            <p className="text-xs text-[#DC2626]">{validationError}</p>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={Boolean(validationError) || running}
            onClick={() => void runSplit(false)}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            Open as Tabs
          </button>
          <button
            type="button"
            disabled={Boolean(validationError) || running}
            onClick={() => void runSplit(true)}
            className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
          >
            {running ? 'Splitting...' : 'Download ZIP'}
          </button>
        </div>
      </div>
    </div>
  );
};

const ResizeModal: React.FC<{
  selectedCount: number;
  totalPages: number;
  onClose: () => void;
  onApply: (size: Exclude<PageSizeKey, 'Fit'>) => Promise<void>;
}> = ({selectedCount, totalPages, onClose, onApply}) => {
  const [size, setSize] = useState<Exclude<PageSizeKey, 'Fit'>>('A4');
  const [running, setRunning] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Resize Pages"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <h2
            className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Resize Pages
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-xs text-[#5A6578] dark:text-slate-400">
            Resizes{' '}
            {selectedCount > 0
              ? `${selectedCount} selected page${selectedCount === 1 ? '' : 's'}`
              : `all ${totalPages} pages`}{' '}
            proportionally to the target paper standard.
          </p>
          <div className="grid grid-cols-3 gap-2">
            {(['A4', 'Letter', 'Legal'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSize(s)}
                className={`py-2 px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                  size === s
                    ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                    : 'border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={running}
            onClick={async () => {
              setRunning(true);
              await onApply(size);
              setRunning(false);
              onClose();
            }}
            className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
          >
            {running ? 'Resizing...' : `Apply ${size}`}
          </button>
        </div>
      </div>
    </div>
  );
};
