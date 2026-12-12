import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  ScanText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildSearchablePdf,
  renderPdfPagesForOcr,
  runOcrOnPages,
  type OcrInputPage,
  type OcrLanguage,
  type OcrPageResult,
  type OcrProgressEvent,
} from '../engines/ocrEngine';
import {getPdfPageCount, parsePageRange, validatePdfBytes} from '../engines/pdfEngine';
import type {DocumentTab} from '../types/document';
import {downloadBlob, downloadBytes, formatBytes} from '../utils/download';

export interface OcrQueuedImage {
  id: string;
  name: string;
  width: number;
  height: number;
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
  previewUrl: string;
}

interface OcrStudioProps {
  activeTab: DocumentTab | null;
  queuedFromScanner?: OcrQueuedImage[];
  onClearScannerQueue?: () => void;
  onOpenPdfInNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onSaveToVault: (
    name: string,
    bytes: Uint8Array,
    source: 'converted' | 'created' | 'edited',
    operation: string,
    sourceName: string,
    sourceSize: number
  ) => Promise<void>;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type SourceMode = 'active-pdf' | 'upload';

async function fileToRasterPage(file: File): Promise<OcrQueuedImage> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      el.src = url;
    });

    const maxSide = 2200;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to normalize image for OCR.'))),
        'image/png'
      );
    });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const previewUrl = canvas.toDataURL('image/jpeg', 0.8);
    canvas.width = 0;
    canvas.height = 0;

    return {
      id: `ocr-img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: file.name,
      width,
      height,
      bytes,
      mime: 'image/png',
      previewUrl,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const OcrStudio: React.FC<OcrStudioProps> = ({
  activeTab,
  queuedFromScanner,
  onClearScannerQueue,
  onOpenPdfInNewTab,
  onSaveToVault,
  onNotify,
}) => {
  const [sourceMode, setSourceMode] = useState<SourceMode>(
    queuedFromScanner && queuedFromScanner.length > 0
      ? 'upload'
      : activeTab
        ? 'active-pdf'
        : 'upload'
  );
  const [language, setLanguage] = useState<OcrLanguage>('eng');
  const [pageRangeInput, setPageRangeInput] = useState<string>('');
  const [renderScale, setRenderScale] = useState<number>(2.0);

  const [uploadedPdf, setUploadedPdf] = useState<{
    name: string;
    bytes: Uint8Array;
    numPages: number;
  } | null>(null);
  const [uploadedImages, setUploadedImages] = useState<OcrQueuedImage[]>([]);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<OcrProgressEvent | null>(null);
  const [results, setResults] = useState<OcrPageResult[]>([]);
  const [selectedResultIdx, setSelectedResultIdx] = useState<number>(-1); // -1 = all pages combined
  const [searchablePdfBytes, setSearchablePdfBytes] = useState<Uint8Array | null>(null);
  const [outputBaseName, setOutputBaseName] = useState<string>('document');
  const [sourceByteSize, setSourceByteSize] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Pull in scanned pages handed over from Document Scanner
  useEffect(() => {
    if (queuedFromScanner && queuedFromScanner.length > 0) {
      setSourceMode('upload');
      setUploadedPdf(null);
      setUploadedImages(queuedFromScanner);
      setResults([]);
      setSearchablePdfBytes(null);
      onClearScannerQueue?.();
    }
  }, [queuedFromScanner, onClearScannerQueue]);

  // Abort any in-flight OCR worker on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const combinedText = useMemo(() => {
    if (results.length === 0) return '';
    if (selectedResultIdx >= 0 && results[selectedResultIdx]) {
      return results[selectedResultIdx].text;
    }
    return results
      .map((r) => `--- Page ${r.pageNumber} ---\n${r.text}`)
      .join('\n\n');
  }, [results, selectedResultIdx]);

  const stats = useMemo(() => {
    if (results.length === 0) return null;
    const totalWords = results.reduce((acc, r) => acc + r.words.length, 0);
    const avgConf = Math.round(
      results.reduce((acc, r) => acc + r.confidence, 0) / results.length
    );
    return {pages: results.length, totalWords, avgConf};
  }, [results]);

  const activePdfTarget =
    sourceMode === 'active-pdf' && activeTab
      ? {name: activeTab.name, bytes: activeTab.bytes, numPages: activeTab.numPages}
      : sourceMode === 'upload' && uploadedPdf
        ? uploadedPdf
        : null;

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    // If a single PDF was picked, load it as PDF source
    if (
      files.length === 1 &&
      (files[0].type === 'application/pdf' || files[0].name.toLowerCase().endsWith('.pdf'))
    ) {
      try {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const check = validatePdfBytes(bytes);
        if (!check.valid) {
          onNotify('error', 'Invalid PDF file', check.error);
          return;
        }
        const numPages = await getPdfPageCount(bytes);
        setUploadedPdf({name: files[0].name, bytes, numPages});
        setUploadedImages([]);
        setSourceMode('upload');
        setPageRangeInput('');
        setResults([]);
        setSearchablePdfBytes(null);
        onNotify('info', 'PDF ready for OCR', `${files[0].name} · ${numPages} pages`);
      } catch (err) {
        onNotify(
          'error',
          'Could not open PDF',
          err instanceof Error ? err.message : String(err)
        );
      }
      return;
    }

    // Otherwise decode all image files
    const imageFiles = files.filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      onNotify(
        'error',
        'Unsupported file type',
        'Upload a PDF or PNG, JPG, WEBP, or BMP images for offline OCR.'
      );
      return;
    }

    try {
      const decoded: OcrQueuedImage[] = [];
      for (const f of imageFiles) {
        decoded.push(await fileToRasterPage(f));
      }
      setUploadedPdf(null);
      setUploadedImages((prev) => [...prev, ...decoded]);
      setSourceMode('upload');
      setResults([]);
      setSearchablePdfBytes(null);
      onNotify('info', `Added ${decoded.length} image(s)`, 'Ready for offline OCR.');
    } catch (err) {
      onNotify(
        'error',
        'Image import failed',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleRunOcr = async () => {
    if (isRunning) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setResults([]);
    setSearchablePdfBytes(null);
    setSelectedResultIdx(-1);

    try {
      let inputPages: OcrInputPage[] = [];
      let baseName = 'scanned-document';
      let srcSize = 0;

      if (activePdfTarget) {
        baseName = activePdfTarget.name.replace(/\.pdf$/i, '');
        srcSize = activePdfTarget.bytes.byteLength;
        let pages1Based: number[];
        if (pageRangeInput.trim()) {
          const parsed = parsePageRange(pageRangeInput, activePdfTarget.numPages);
          if (parsed.error || parsed.pages.length === 0) {
            onNotify('error', 'Invalid page range', parsed.error ?? 'No pages selected.');
            setIsRunning(false);
            return;
          }
          pages1Based = parsed.pages;
        } else {
          pages1Based = Array.from({length: activePdfTarget.numPages}, (_, i) => i + 1);
        }

        inputPages = await renderPdfPagesForOcr(activePdfTarget.bytes, pages1Based, {
          scale: renderScale,
          onProgress: setProgress,
          signal: controller.signal,
        });
      } else if (uploadedImages.length > 0) {
        baseName =
          uploadedImages.length === 1
            ? uploadedImages[0].name.replace(/\.[^.]+$/, '')
            : 'scanned-images';
        srcSize = uploadedImages.reduce((acc, img) => acc + img.bytes.byteLength, 0);
        inputPages = uploadedImages.map((img, idx) => ({
          pageNumber: idx + 1,
          width: img.width,
          height: img.height,
          imageBytes: img.bytes,
          imageMime: img.mime,
        }));
      } else {
        onNotify(
          'error',
          'No source document',
          'Open a PDF tab or upload images/PDF to run offline OCR.'
        );
        setIsRunning(false);
        return;
      }

      const ocrResults = await runOcrOnPages(inputPages, language, {
        onProgress: setProgress,
        signal: controller.signal,
      });

      const pdfBytes = await buildSearchablePdf(ocrResults, {
        title: `${baseName} (Searchable OCR)`,
        onProgress: setProgress,
      });

      setOutputBaseName(baseName);
      setSourceByteSize(srcSize);
      setResults(ocrResults);
      setSearchablePdfBytes(pdfBytes);

      const wordTotal = ocrResults.reduce((acc, r) => acc + r.words.length, 0);
      onNotify(
        'success',
        'Offline OCR complete',
        `Recognized ${wordTotal} word${wordTotal === 1 ? '' : 's'} across ${ocrResults.length} page${ocrResults.length === 1 ? '' : 's'}.`
      );
    } catch (err) {
      if (err instanceof Error && (err.name === 'AbortError' || err.message === 'OCR cancelled')) {
        onNotify('info', 'OCR cancelled', 'Local worker terminated cleanly.');
      } else {
        onNotify(
          'error',
          'OCR failed',
          err instanceof Error ? err.message : String(err)
        );
      }
    } finally {
      setIsRunning(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleCopyText = async () => {
    if (!combinedText) return;
    try {
      await navigator.clipboard.writeText(combinedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('error', 'Copy failed', 'Clipboard access was blocked by the browser.');
    }
  };

  const handleDownloadTxt = () => {
    if (!combinedText) return;
    const blob = new Blob([combinedText], {type: 'text/plain;charset=utf-8'});
    downloadBlob(blob, `${outputBaseName}-ocr.txt`);
  };

  const handleDownloadSearchablePdf = () => {
    if (!searchablePdfBytes) return;
    downloadBytes(searchablePdfBytes, `${outputBaseName}-searchable.pdf`);
  };

  const handleOpenSearchableInTab = async () => {
    if (!searchablePdfBytes) return;
    await onOpenPdfInNewTab(`${outputBaseName}-searchable.pdf`, searchablePdfBytes);
  };

  const handleSaveSearchableToVault = async () => {
    if (!searchablePdfBytes) return;
    await onSaveToVault(
      `${outputBaseName}-searchable.pdf`,
      searchablePdfBytes,
      'converted',
      `Offline OCR (${language})`,
      activePdfTarget?.name ?? `${uploadedImages.length} image(s)`,
      sourceByteSize
    );
  };

  const canRun = Boolean(activePdfTarget || uploadedImages.length > 0);

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-[#ECEEF2] dark:bg-[#0F141E] overflow-hidden">
      {/* Left Configuration Sidebar */}
      <aside className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-4 flex flex-col gap-4 overflow-y-auto">
        <div>
          <div className="flex items-center gap-2 text-[#141B29] dark:text-[#F1F5F9]">
            <ScanText className="w-4 h-4 text-[#D93025] dark:text-[#EF4444] shrink-0" />
            <h2 className="text-sm font-semibold font-display tracking-tight">
              Offline OCR Studio
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#5A6578] dark:text-[#94A3B8] leading-relaxed">
            Runs 100% locally via self-hosted Tesseract.js WASM and bundled English &amp; Hindi
            models. Zero files leave your device.
          </p>
        </div>

        {/* Source Picker */}
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
            Document Source
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!activeTab || isRunning}
              onClick={() => setSourceMode('active-pdf')}
              className={`px-2.5 py-2 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                sourceMode === 'active-pdf' && activeTab
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] dark:text-[#FCA5A5]'
                  : 'border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] disabled:opacity-40'
              }`}
            >
              Active PDF Tab
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setSourceMode('upload')}
              className={`px-2.5 py-2 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                sourceMode === 'upload'
                  ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] dark:text-[#FCA5A5]'
                  : 'border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B]'
              }`}
            >
              Upload / Scans
            </button>
          </div>

          {sourceMode === 'active-pdf' && activeTab ? (
            <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] p-2.5 text-xs">
              <div className="flex items-center gap-2 font-medium text-[#141B29] dark:text-[#F1F5F9] truncate">
                <FileText className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                <span className="truncate">{activeTab.name}</span>
              </div>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                {activeTab.numPages} pages · {formatBytes(activeTab.bytes.byteLength)}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,image/png,image/jpeg,image/webp,image/bmp"
                className="hidden"
                onChange={(e) => {
                  void handleUploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={isRunning}
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 px-3 rounded-md border border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#111827] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] flex items-center justify-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4 text-[#D93025]" />
                <span>Choose PDF or Images</span>
              </button>

              {uploadedPdf && (
                <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] p-2.5 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate text-[#141B29] dark:text-[#F1F5F9]">
                      {uploadedPdf.name}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                      {uploadedPdf.numPages} pages · {formatBytes(uploadedPdf.bytes.byteLength)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => setUploadedPdf(null)}
                    className="p-1 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] text-[#5A6578]"
                    title="Remove PDF"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {uploadedImages.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                  <div className="flex items-center justify-between text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                    <span className="font-mono tabular-nums">
                      {uploadedImages.length} image{uploadedImages.length === 1 ? '' : 's'} queued
                    </span>
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => setUploadedImages([])}
                      className="text-[#D93025] hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  {uploadedImages.map((img, idx) => (
                    <div
                      key={img.id}
                      className="flex items-center gap-2 p-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] text-xs"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="w-7 h-9 object-cover rounded border border-[#DDE2EA] dark:border-[#283347] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[#141B29] dark:text-[#F1F5F9]">
                          {idx + 1}. {img.name}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                          {img.width}×{img.height}px
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() =>
                          setUploadedImages((prev) => prev.filter((item) => item.id !== img.id))
                        }
                        className="p-1 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] text-[#5A6578]"
                        title="Remove image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Language Picker */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
            OCR Language (Offline Models)
          </label>
          <select
            value={language}
            disabled={isRunning}
            onChange={(e) => setLanguage(e.target.value as OcrLanguage)}
            className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-2.5 py-2 text-xs text-[#141B29] dark:text-[#F1F5F9] focus:outline-none focus:border-[#D93025]"
          >
            <option value="eng">English (eng)</option>
            <option value="hin">Hindi — देवनागरी (hin)</option>
            <option value="eng+hin">English + Hindi Bilingual (eng+hin)</option>
          </select>
          <p className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
            Searchable PDFs embed self-hosted Noto Sans Devanagari automatically when Hindi text is
            detected.
          </p>
        </div>

        {/* PDF-only Options */}
        {activePdfTarget && (
          <div className="space-y-3 pt-1 border-t border-[#DDE2EA] dark:border-[#283347]">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
                Page Range (blank = all {activePdfTarget.numPages} pages)
              </label>
              <input
                type="text"
                disabled={isRunning}
                value={pageRangeInput}
                onChange={(e) => setPageRangeInput(e.target.value)}
                placeholder={`e.g. 1-${Math.min(3, activePdfTarget.numPages)}`}
                className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-2.5 py-1.5 text-xs font-mono text-[#141B29] dark:text-[#F1F5F9] focus:outline-none focus:border-[#D93025]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
                Rasterization Accuracy
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {label: 'Standard (144 DPI)', value: 2.0},
                  {label: 'High (216 DPI)', value: 3.0},
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isRunning}
                    onClick={() => setRenderScale(opt.value)}
                    className={`px-2 py-1.5 rounded-md text-[11px] font-medium border transition-colors ${
                      renderScale === opt.value
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] dark:text-[#FCA5A5]'
                        : 'border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-[#E2E8F0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Run / Cancel */}
        <div className="pt-2 mt-auto space-y-2">
          {isRunning ? (
            <div className="space-y-2">
              <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium text-[#141B29] dark:text-[#F1F5F9]">
                  <span className="flex items-center gap-1.5 truncate">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93025] shrink-0" />
                    <span className="truncate">{progress?.status ?? 'Running OCR…'}</span>
                  </span>
                  {progress && (
                    <span className="font-mono tabular-nums text-[11px] text-[#5A6578] dark:text-[#94A3B8] shrink-0 ml-2">
                      {progress.currentPage}/{progress.totalPages}
                    </span>
                  )}
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] dark:bg-[#1E293B] overflow-hidden">
                  <div
                    className="h-full bg-[#D93025] transition-all duration-150"
                    style={{
                      width: `${Math.max(
                        6,
                        Math.round(
                          progress
                            ? ((progress.currentPage - 1 + progress.pageProgress) /
                                Math.max(1, progress.totalPages)) *
                                100
                            : 10
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-2 px-3 rounded-md border border-[#D93025] text-[#D93025] dark:text-[#FCA5A5] text-xs font-semibold hover:bg-[#D93025]/10 transition-colors"
              >
                Cancel OCR
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!canRun}
              onClick={() => void handleRunOcr()}
              className="w-full py-2.5 px-4 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <ScanText className="w-4 h-4" />
              <span>Run Offline OCR</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Results Viewport */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        {results.length === 0 ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-md text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] mx-auto flex items-center justify-center">
                <ScanText className="w-6 h-6 text-[#D93025]" />
              </div>
              <h3 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Convert Scanned PDFs &amp; Photos into Searchable Text
              </h3>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] leading-relaxed">
                Select your active PDF tab or upload scanned pages, pick English, Hindi
                (Devanagari), or both, and click <strong>Run Offline OCR</strong> to extract plain
                text and generate a real searchable PDF with an aligned invisible text layer.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Export Toolbar */}
            <div className="shrink-0 bg-white dark:bg-[#18202F] border-b border-[#DDE2EA] dark:border-[#283347] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#5A6578] dark:text-[#94A3B8] font-mono tabular-nums">
                {stats && (
                  <span>
                    {stats.pages} page{stats.pages === 1 ? '' : 's'} · {stats.totalWords} words ·{' '}
                    {stats.avgConf}% confidence
                  </span>
                )}
                {searchablePdfBytes && (
                  <span>· PDF {formatBytes(searchablePdfBytes.byteLength)}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Text'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.TXT</span>
                </button>
                <button
                  type="button"
                  disabled={!searchablePdfBytes}
                  onClick={() => void handleSaveSearchableToVault()}
                  className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Save to Vault</span>
                </button>
                <button
                  type="button"
                  disabled={!searchablePdfBytes}
                  onClick={handleDownloadSearchablePdf}
                  className="px-2.5 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium text-[#141B29] dark:text-[#E2E8F0] hover:bg-[#F5F7FA] dark:hover:bg-[#1E293B] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Searchable PDF</span>
                </button>
                <button
                  type="button"
                  disabled={!searchablePdfBytes}
                  onClick={() => void handleOpenSearchableInTab()}
                  className="px-3 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>Open in Reader</span>
                </button>
              </div>
            </div>

            {/* Page Filter Strip */}
            {results.length > 1 && (
              <div className="shrink-0 bg-[#F8FAFC] dark:bg-[#111827] border-b border-[#DDE2EA] dark:border-[#283347] px-4 py-1.5 flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setSelectedResultIdx(-1)}
                  className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                    selectedResultIdx === -1
                      ? 'bg-[#162032] text-white dark:bg-[#D93025]'
                      : 'text-[#5A6578] dark:text-[#94A3B8] hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B]'
                  }`}
                >
                  All Pages ({results.length})
                </button>
                {results.map((r, idx) => (
                  <button
                    key={r.pageNumber}
                    type="button"
                    onClick={() => setSelectedResultIdx(idx)}
                    className={`px-2.5 py-1 rounded text-xs font-mono tabular-nums whitespace-nowrap ${
                      selectedResultIdx === idx
                        ? 'bg-[#162032] text-white dark:bg-[#D93025]'
                        : 'text-[#5A6578] dark:text-[#94A3B8] hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B]'
                    }`}
                  >
                    Page {r.pageNumber} ({r.confidence}%)
                  </button>
                ))}
              </div>
            )}

            {/* Extracted Text Output */}
            <div className="flex-1 min-h-0 p-4 overflow-y-auto">
              <div className="max-w-4xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm overflow-hidden">
                <div className="px-4 py-2 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between text-xs text-[#5A6578] dark:text-[#94A3B8]">
                  <span className="font-medium text-[#141B29] dark:text-[#F1F5F9]">
                    {selectedResultIdx === -1
                      ? 'Extracted Text (Reading Order)'
                      : `Page ${results[selectedResultIdx]?.pageNumber} Extracted Text`}
                  </span>
                  <span className="flex items-center gap-1 text-[11px]">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Invisible searchable text layer aligned to word coordinates
                  </span>
                </div>
                <textarea
                  readOnly
                  value={combinedText || '(No readable text detected on the selected page.)'}
                  className="w-full min-h-[420px] p-4 bg-transparent text-sm leading-relaxed text-[#141B29] dark:text-[#F1F5F9] focus:outline-none resize-y font-sans"
                  style={{
                    fontFamily:
                      "'Public Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif",
                  }}
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
