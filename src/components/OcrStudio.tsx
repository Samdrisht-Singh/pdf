import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  FileText,
  FolderPlus,
  Loader2,
  Merge,
  PanelLeftClose,
  PanelLeftOpen,
  Save,
  ScanText,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BUNDLED_OCR_LANGUAGES,
  buildSearchablePdf,
  formatOcrLanguageLabel,
  renderPdfPagesForOcr,
  runOcrOnPages,
  type OcrInputPage,
  type OcrLanguage,
  type OcrPageResult,
  type OcrProgressEvent,
} from '../engines/ocrEngine';
import {
  exportOcrToDocx,
  exportOcrToMarkdown,
  exportOcrToTxt,
  ocrPagesToNotebookBlocks,
} from '../engines/ocrExportEngine';
import {
  deleteBlock,
  detectScriptLanguageHint,
  LOW_CONFIDENCE_THRESHOLD,
  mergeAdjacentBlocks,
  moveBlock,
  splitBlock,
  toggleBlockIgnored,
  updateBlockKind,
  updateBlockText,
  type OcrStructuredBlock,
  type OcrStructuredBlockKind,
} from '../engines/ocrLayoutEngine';
import {
  detectChromeBarsFromImageBytes,
  preprocessImageForOcr,
  type DetectedChromeBars,
  type OcrCropRect,
  type OcrPreprocessOptions,
} from '../engines/ocrPreprocessEngine';
import {getPdfPageCount, parsePageRange, validatePdfBytes} from '../engines/pdfEngine';
import {usePinchOnlyZoom} from '../hooks/usePinchOnlyZoom';
import type {DocumentTab, NoteBlock} from '../types/document';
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
  selectedLanguageLabel?: string;
  onLanguageSelectionChange?: (label: string) => void;
  onOpenPdfInNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onSaveToVault: (
    name: string,
    bytes: Uint8Array,
    source: 'converted' | 'created' | 'edited',
    operation: string,
    sourceName: string,
    sourceSize: number
  ) => Promise<void>;
  onSaveToWorkingCopy?: (text: string, blocks: NoteBlock[]) => Promise<void> | void;
  onExportNotebookPage?: (title: string, blocks: NoteBlock[]) => Promise<void> | void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

type SourceMode = 'active-pdf' | 'upload';
type PhoneTab = 'options' | 'image' | 'result';

interface PageResultState extends OcrPageResult {
  previewUrl: string;
}

const BLOCK_COLORS: Record<
  OcrStructuredBlockKind,
  {border: string; bg: string; badge: string; label: string}
> = {
  heading: {
    border: '#2563EB',
    bg: 'rgba(37, 99, 235, 0.14)',
    badge: 'bg-blue-600 text-white',
    label: 'Heading',
  },
  paragraph: {
    border: '#059669',
    bg: 'rgba(5, 150, 105, 0.10)',
    badge: 'bg-emerald-600 text-white',
    label: 'Paragraph',
  },
  list: {
    border: '#7C3AED',
    bg: 'rgba(124, 58, 237, 0.12)',
    badge: 'bg-violet-600 text-white',
    label: 'List',
  },
  table: {
    border: '#0891B2',
    bg: 'rgba(8, 145, 178, 0.14)',
    badge: 'bg-cyan-600 text-white',
    label: 'Table',
  },
  caption: {
    border: '#475569',
    bg: 'rgba(71, 85, 105, 0.12)',
    badge: 'bg-slate-600 text-white',
    label: 'Caption',
  },
  sidebar: {
    border: '#D97706',
    bg: 'rgba(217, 119, 6, 0.14)',
    badge: 'bg-amber-600 text-white',
    label: 'Sidebar',
  },
};

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  const blob = new Blob([new Uint8Array(bytes)], {type: mime});
  return URL.createObjectURL(blob);
}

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
    const previewUrl = canvas.toDataURL('image/jpeg', 0.85);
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
  onLanguageSelectionChange,
  onOpenPdfInNewTab,
  onSaveToVault,
  onSaveToWorkingCopy,
  onExportNotebookPage,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  const [sourceMode, setSourceMode] = useState<SourceMode>(
    queuedFromScanner && queuedFromScanner.length > 0
      ? 'upload'
      : activeTab
        ? 'active-pdf'
        : 'upload'
  );
  // Multi-select language checkboxes + auto-detect
  const [langEng, setLangEng] = useState(true);
  const [langHin, setLangHin] = useState(false);
  const [langAuto, setLangAuto] = useState(false);

  const [pageRangeInput, setPageRangeInput] = useState<string>('');
  const [renderScale, setRenderScale] = useState<number>(2.0);

  // Pre-processing options
  const [prepGrayscale, setPrepGrayscale] = useState(false);
  const [prepContrast, setPrepContrast] = useState(false);
  const [prepThreshold, setPrepThreshold] = useState(false);
  const [prepDeskew, setPrepDeskew] = useState(true);
  const [prepUpscale, setPrepUpscale] = useState(true);

  // Crop & chrome bar auto-detection state
  const [cropMode, setCropMode] = useState(false);
  const [cropRect, setCropRect] = useState<OcrCropRect | null>(null);
  const [detectedChrome, setDetectedChrome] = useState<DetectedChromeBars | null>(null);
  const [draggingCrop, setDraggingCrop] = useState<{startX: number; startY: number} | null>(null);

  // Responsive layout state
  const [isPhoneViewport, setIsPhoneViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsPhoneViewport(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [optionsOpen, setOptionsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('options');
  const [imagePanePct, setImagePanePct] = useState<number>(50);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const [uploadedPdf, setUploadedPdf] = useState<{
    name: string;
    bytes: Uint8Array;
    numPages: number;
  } | null>(null);
  const [uploadedImages, setUploadedImages] = useState<OcrQueuedImage[]>([]);
  const [previewUploadIdx, setPreviewUploadIdx] = useState(0);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<OcrProgressEvent | null>(null);
  const [results, setResults] = useState<PageResultState[]>([]);
  const [activePageIdx, setActivePageIdx] = useState<number>(0);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [searchablePdfBytes, setSearchablePdfBytes] = useState<Uint8Array | null>(null);
  const [outputBaseName, setOutputBaseName] = useState<string>('document');
  const [sourceByteSize, setSourceByteSize] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const imageBoxRef = useRef<HTMLDivElement | null>(null);
  const blockCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const resolvedLanguage: OcrLanguage = useMemo(() => {
    if (langAuto) return 'eng+hin';
    if (langEng && langHin) return 'eng+hin';
    if (langHin) return 'hin';
    return 'eng';
  }, [langAuto, langEng, langHin]);

  const displayLanguageLabel = useMemo(() => {
    if (langAuto) return 'Auto-detect';
    return formatOcrLanguageLabel(resolvedLanguage);
  }, [langAuto, resolvedLanguage]);

  // Keep top header badge synced with dropdown/checkbox selection
  useEffect(() => {
    onLanguageSelectionChange?.(displayLanguageLabel);
  }, [displayLanguageLabel, onLanguageSelectionChange]);

  // Close export menu on outside click / Escape
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportMenuOpen]);

  // Pinch-only zoom on the OCR preview image surface
  const imagePinch = usePinchOnlyZoom({
    minScale: 0.6,
    maxScale: 4.0,
    disablePan: cropMode,
    shouldIgnorePan: (target) =>
      target instanceof HTMLElement && Boolean(target.closest('button, [data-ocr-box="true"]')),
  });

  // Pull in scanned pages handed over from Document Scanner
  useEffect(() => {
    if (queuedFromScanner && queuedFromScanner.length > 0) {
      setSourceMode('upload');
      setUploadedPdf(null);
      setUploadedImages(queuedFromScanner);
      setPreviewUploadIdx(0);
      setResults([]);
      setSearchablePdfBytes(null);
      setCropRect(null);
      setDetectedChrome(null);
      onClearScannerQueue?.();
    }
  }, [queuedFromScanner, onClearScannerQueue]);

  // Clean up generated object URLs on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Auto-detect phone status bar / browser bar chrome when user adds images
  useEffect(() => {
    const target = uploadedImages[previewUploadIdx];
    if (!target || results.length > 0) {
      setDetectedChrome(null);
      return;
    }
    let cancelled = false;
    detectChromeBarsFromImageBytes(target.bytes, target.mime)
      .then((res) => {
        if (!cancelled && (res.topCropPx > 0 || res.bottomCropPx > 0)) {
          setDetectedChrome(res);
        } else if (!cancelled) {
          setDetectedChrome(null);
        }
      })
      .catch(() => {
        if (!cancelled) setDetectedChrome(null);
      });
    return () => {
      cancelled = true;
    };
  }, [uploadedImages, previewUploadIdx, results.length]);

  const activePdfTarget =
    sourceMode === 'active-pdf' && activeTab
      ? {name: activeTab.name, bytes: activeTab.bytes, numPages: activeTab.numPages}
      : sourceMode === 'upload' && uploadedPdf
        ? uploadedPdf
        : null;

  const activeResultPage = results[activePageIdx] ?? null;
  const activePreviewUrl = activeResultPage
    ? activeResultPage.previewUrl
    : uploadedImages[previewUploadIdx]?.previewUrl ?? null;

  const stats = useMemo(() => {
    if (results.length === 0) return null;
    const totalBlocks = results.reduce(
      (acc, r) => acc + r.blocks.filter((b) => !b.ignored).length,
      0
    );
    const totalWords = results.reduce((acc, r) => acc + r.words.length, 0);
    const lowConfWords = results.reduce(
      (acc, r) => acc + r.words.filter((w) => w.confidence < LOW_CONFIDENCE_THRESHOLD).length,
      0
    );
    const avgConf = Math.round(
      results.reduce((acc, r) => acc + r.confidence, 0) / results.length
    );
    return {pages: results.length, totalBlocks, totalWords, lowConfWords, avgConf};
  }, [results]);

  const handleUploadFiles = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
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
        setCropRect(null);
        onNotify('info', 'PDF ready for OCR', `${files[0].name} · ${numPages} pages`);
      } catch (err) {
        onNotify('error', 'Could not open PDF', err instanceof Error ? err.message : String(err));
      }
      return;
    }

    const imageFiles = files.filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      onNotify('error', 'Unsupported file type', 'Choose a PDF or PNG, JPG, WEBP, or BMP images.');
      return;
    }
    try {
      const decoded: OcrQueuedImage[] = [];
      for (const f of imageFiles) {
        decoded.push(await fileToRasterPage(f));
      }
      setUploadedPdf(null);
      setUploadedImages((prev) => [...prev, ...decoded]);
      setPreviewUploadIdx(0);
      setSourceMode('upload');
      setResults([]);
      setSearchablePdfBytes(null);
      setCropRect(null);
      setPhoneTab('image');
      onNotify('info', `Added ${decoded.length} image(s)`, 'Ready for offline OCR.');
    } catch (err) {
      onNotify('error', 'Image import failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleRunOcr = async () => {
    if (isRunning) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setResults([]);
    setSearchablePdfBytes(null);
    setSelectedBlockId(null);
    setEditingBlockId(null);
    setActivePageIdx(0);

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
        onNotify('error', 'No source document', 'Open a PDF tab or upload images/PDF first.');
        setIsRunning(false);
        return;
      }

      // Apply Canvas pre-processing & crop when any option is enabled
      const prepOpts: OcrPreprocessOptions = {
        grayscale: prepGrayscale,
        contrastBoost: prepContrast ? 1.35 : 1.0,
        adaptiveThreshold: prepThreshold,
        deskew: prepDeskew,
        upscaleSmallText: prepUpscale,
        crop: cropRect,
      };
      const needsPreprocess =
        prepGrayscale || prepContrast || prepThreshold || prepDeskew || prepUpscale || Boolean(cropRect);

      const processedPages: OcrInputPage[] = [];
      const previewUrls: string[] = [];
      for (let i = 0; i < inputPages.length; i++) {
        if (controller.signal.aborted) {
          throw new DOMException('OCR cancelled', 'AbortError');
        }
        const pg = inputPages[i];
        if (needsPreprocess) {
          setProgress({
            phase: 'rendering',
            currentPage: i + 1,
            totalPages: inputPages.length,
            pageProgress: (i + 0.5) / Math.max(1, inputPages.length),
            status: `Pre-processing page ${pg.pageNumber} (${i + 1}/${inputPages.length})…`,
          });
          const pre = await preprocessImageForOcr(pg.imageBytes, pg.imageMime, prepOpts);
          processedPages.push({
            ...pg,
            width: pre.width,
            height: pre.height,
            imageBytes: pre.bytes,
            imageMime: pre.mime,
          });
          previewUrls.push(pre.previewUrl);
        } else {
          processedPages.push(pg);
          previewUrls.push(bytesToDataUrl(pg.imageBytes, pg.imageMime));
        }
      }

      const ocrResults = await runOcrOnPages(processedPages, resolvedLanguage, {
        onProgress: setProgress,
        signal: controller.signal,
      });

      const enriched: PageResultState[] = ocrResults.map((r, i) => ({
        ...r,
        previewUrl: previewUrls[i] ?? bytesToDataUrl(r.imageBytes, r.imageMime),
      }));

      const pdfBytes = await buildSearchablePdf(ocrResults, {
        title: `${baseName} (Searchable OCR)`,
        onProgress: setProgress,
      });

      setOutputBaseName(baseName);
      setSourceByteSize(srcSize);
      setResults(enriched);
      setSearchablePdfBytes(pdfBytes);
      setCropMode(false);
      setPhoneTab('result');

      const combinedAll = enriched.map((r) => r.text).join('\n');
      const hint = langAuto ? detectScriptLanguageHint(combinedAll) : resolvedLanguage;
      const wordTotal = enriched.reduce((acc, r) => acc + r.words.length, 0);
      onNotify(
        'success',
        'Offline OCR complete',
        `${wordTotal} words · ${enriched.length} page(s) · detected ${formatOcrLanguageLabel(hint)}`
      );
    } catch (err) {
      if (err instanceof Error && (err.name === 'AbortError' || err.message === 'OCR cancelled')) {
        onNotify('info', 'OCR cancelled', 'Local worker terminated cleanly.');
      } else {
        onNotify('error', 'OCR failed', err instanceof Error ? err.message : String(err));
      }
    } finally {
      setIsRunning(false);
      setProgress(null);
      abortRef.current = null;
    }
  };

  const mutateActiveBlocks = useCallback(
    (updater: (blocks: OcrStructuredBlock[]) => OcrStructuredBlock[]) => {
      setResults((prev) =>
        prev.map((page, idx) => {
          if (idx !== activePageIdx) return page;
          const nextBlocks = updater(page.blocks);
          return {
            ...page,
            blocks: nextBlocks,
            text: nextBlocks
              .filter((b) => !b.ignored)
              .map((b) => b.text)
              .join('\n\n'),
          };
        })
      );
    },
    [activePageIdx]
  );

  const selectBlockFromImage = (blockId: string) => {
    setSelectedBlockId(blockId);
    setPhoneTab('result');
    const card = blockCardRefs.current.get(blockId);
    card?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  };

  // Drag handle for tablet two-pane resizing
  const startPaneResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) => {
      const r = container.getBoundingClientRect();
      if (r.width <= 0) return;
      const pct = ((ev.clientX - r.left) / r.width) * 100;
      setImagePanePct(Math.max(28, Math.min(72, pct)));
    };
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  // Manual crop box drag on image surface
  const onCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropMode || !imageBoxRef.current) return;
    e.stopPropagation();
    const rect = imageBoxRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingCrop({startX: nx, startY: ny});
    setCropRect({x: nx, y: ny, w: 0.01, h: 0.01});
  };

  const onCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingCrop || !imageBoxRef.current) return;
    const rect = imageBoxRef.current.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const x = Math.min(draggingCrop.startX, nx);
    const y = Math.min(draggingCrop.startY, ny);
    const w = Math.max(0.05, Math.abs(nx - draggingCrop.startX));
    const h = Math.max(0.05, Math.abs(ny - draggingCrop.startY));
    setCropRect({x, y, w: Math.min(1 - x, w), h: Math.min(1 - y, h)});
  };

  const onCropPointerUp = () => {
    setDraggingCrop(null);
  };

  // Exports inside single "Export" menu
  const handleCopyText = async () => {
    const txt = exportOcrToTxt(results);
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
      onNotify('success', 'Copied structured text');
    } catch {
      onNotify('error', 'Copy failed', 'Clipboard access was blocked.');
    }
    setExportMenuOpen(false);
  };

  const handleDownloadTxt = () => {
    const txt = exportOcrToTxt(results);
    if (!txt) return;
    downloadBlob(new Blob([txt], {type: 'text/plain;charset=utf-8'}), `${outputBaseName}-ocr.txt`);
    setExportMenuOpen(false);
  };

  const handleDownloadMd = () => {
    const md = exportOcrToMarkdown(results);
    if (!md) return;
    downloadBlob(new Blob([md], {type: 'text/markdown;charset=utf-8'}), `${outputBaseName}-ocr.md`);
    setExportMenuOpen(false);
  };

  const handleDownloadDocx = async () => {
    if (results.length === 0) return;
    try {
      const bytes = await exportOcrToDocx(results, outputBaseName);
      downloadBytes(
        bytes,
        `${outputBaseName}-ocr.docx`,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      onNotify('success', 'Exported Word (.docx)', `${outputBaseName}-ocr.docx`);
    } catch (err) {
      onNotify('error', 'DOCX export failed', err instanceof Error ? err.message : String(err));
    }
    setExportMenuOpen(false);
  };

  const handleExportNotebook = async () => {
    if (results.length === 0) return;
    const blocks = ocrPagesToNotebookBlocks(results);
    if (onExportNotebookPage) {
      await onExportNotebookPage(outputBaseName, blocks);
    } else {
      onNotify('info', 'Notebook export ready', `Prepared ${blocks.length} structured block(s).`);
    }
    setExportMenuOpen(false);
  };

  const handleSaveWorkingCopy = async () => {
    if (results.length === 0) return;
    const txt = exportOcrToTxt(results);
    const blocks = ocrPagesToNotebookBlocks(results);
    if (onSaveToWorkingCopy) {
      await onSaveToWorkingCopy(txt, blocks);
    } else {
      onNotify('info', 'Working copy updated', `${blocks.length} structured block(s) prepared.`);
    }
    setExportMenuOpen(false);
  };

  const canRun = Boolean(activePdfTarget || uploadedImages.length > 0);

  const renderBlockTextWithAmberConfidence = (block: OcrStructuredBlock) => {
    if (block.words.length === 0) return block.text;
    const hasLow = block.words.some((w) => w.confidence < LOW_CONFIDENCE_THRESHOLD);
    if (!hasLow) return block.text;
    return (
      <span>
        {block.words.map((w, i) => (
          <React.Fragment key={i}>
            {w.confidence < LOW_CONFIDENCE_THRESHOLD ? (
              <mark
                className="bg-amber-200/80 dark:bg-amber-500/35 text-amber-950 dark:text-amber-100 rounded px-0.5"
                title={`Low confidence: ${Math.round(w.confidence)}%`}
              >
                {w.text}
              </mark>
            ) : (
              <span>{w.text}</span>
            )}
            {i < block.words.length - 1 ? ' ' : ''}
          </React.Fragment>
        ))}
      </span>
    );
  };

  const renderOptionsPanel = () => (
    <div className="p-3 flex flex-col gap-3 overflow-y-auto h-full">
      {/* PRIMARY ACTION AT TOP OF OPTIONS */}
      <div className="space-y-2 shrink-0">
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
              onClick={() => abortRef.current?.abort()}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#D93025] text-[#D93025] dark:text-[#FCA5A5] text-xs font-semibold hover:bg-[#D93025]/10 cursor-pointer"
            >
              Cancel OCR
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!canRun}
            onClick={() => void handleRunOcr()}
            data-ocr-run-button="true"
            className="w-full min-h-[44px] px-4 rounded-lg bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ScanText className="w-4 h-4" />
            <span>Run OCR</span>
          </button>
        )}
      </div>

      {/* Multi-select Language + Auto-detect */}
      <div className="space-y-1.5 border-t border-[#E2E8F0] dark:border-[#243044] pt-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
            Languages
          </span>
          <span className="text-[11px] font-mono text-[#D93025]" data-ocr-lang-label="true">
            {displayLanguageLabel}
          </span>
        </div>
        <label className="flex items-center gap-2 min-h-[36px] px-2 rounded-md bg-[#F8FAFC] dark:bg-[#111827] border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={langAuto}
            disabled={isRunning}
            onChange={(e) => setLangAuto(e.target.checked)}
            className="accent-[#D93025]"
          />
          <Sparkles className="w-3.5 h-3.5 text-[#D93025]" />
          <span>Auto-detect (Eng + Hin)</span>
        </label>
        <div className="space-y-1">
          {BUNDLED_OCR_LANGUAGES.map((lang) => {
            const checked =
              lang.code === 'eng'
                ? langEng
                : lang.code === 'hin'
                  ? langHin
                  : false;
            return (
              <label
                key={lang.code}
                className={`flex items-center justify-between gap-2 min-h-[40px] px-2 py-1 rounded-md border text-xs ${
                  lang.bundledOffline
                    ? 'border-[#DDE2EA] dark:border-[#283347] cursor-pointer hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]'
                    : 'border-dashed border-[#CBD5E1] dark:border-[#334155] opacity-70 cursor-not-allowed'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={!langAuto && checked}
                    disabled={!lang.bundledOffline || langAuto || isRunning}
                    onChange={(e) => {
                      if (lang.code === 'eng') {
                        const next = e.target.checked;
                        if (!next && !langHin) return;
                        setLangEng(next);
                      } else if (lang.code === 'hin') {
                        const next = e.target.checked;
                        if (!next && !langEng) return;
                        setLangHin(next);
                      }
                    }}
                    className="accent-[#D93025] shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block leading-tight">
                      {lang.bundledOffline ? lang.label : 'Punjabi (ਪੰਜਾਬੀ)'}
                    </span>
                    {!lang.bundledOffline && (
                      <span className="block text-[10px] text-[#64748B] dark:text-slate-400 leading-tight">
                        Not bundled offline
                      </span>
                    )}
                  </span>
                </span>
                {lang.bundledOffline ? (
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
                    offline
                  </span>
                ) : (
                  <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 shrink-0">
                    missing
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {/* Document Source */}
      <div className="space-y-2 border-t border-[#E2E8F0] dark:border-[#243044] pt-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
          Source
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!activeTab || isRunning}
            onClick={() => setSourceMode('active-pdf')}
            className={`min-h-[40px] px-2 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 ${
              sourceMode === 'active-pdf' && activeTab
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#DDE2EA] dark:border-[#283347]'
            }`}
          >
            Active PDF
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setSourceMode('upload')}
            className={`min-h-[40px] px-2 rounded-md text-xs font-medium border cursor-pointer ${
              sourceMode === 'upload'
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#DDE2EA] dark:border-[#283347]'
            }`}
          >
            Upload
          </button>
        </div>

        {sourceMode === 'active-pdf' && activeTab ? (
          <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] p-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium truncate">
              <FileText className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
              <span className="truncate">{activeTab.name}</span>
            </div>
            <div className="text-[11px] font-mono text-[#5A6578] dark:text-[#94A3B8]">
              {activeTab.numPages}p · {formatBytes(activeTab.bytes.byteLength)}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,image/png,image/jpeg,image/webp,image/bmp"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files ? Array.from(e.target.files) : [];
                e.target.value = '';
                if (picked.length > 0) void handleUploadFiles(picked);
              }}
            />
            <button
              type="button"
              disabled={isRunning}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[44px] px-3 rounded-md border border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#111827] text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#D93025]" />
              <span>Choose PDF or Images</span>
            </button>
            {uploadedPdf && (
              <div className="flex items-center justify-between gap-2 p-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] text-xs">
                <span className="truncate">{uploadedPdf.name}</span>
                <button
                  type="button"
                  onClick={() => setUploadedPdf(null)}
                  className="p-1 text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                  aria-label="Remove PDF"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {uploadedImages.length > 0 && (
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {uploadedImages.map((img, idx) => (
                  <div
                    key={img.id}
                    onClick={() => setPreviewUploadIdx(idx)}
                    className={`flex items-center gap-2 p-1.5 rounded border text-xs cursor-pointer ${
                      idx === previewUploadIdx
                        ? 'border-[#D93025] bg-[#D93025]/5'
                        : 'border-[#DDE2EA] dark:border-[#283347]'
                    }`}
                  >
                    <img
                      src={img.previewUrl}
                      alt={img.name}
                      className="w-6 h-8 object-cover rounded shrink-0"
                    />
                    <span className="truncate flex-1">{idx + 1}. {img.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUploadedImages((prev) => prev.filter((item) => item.id !== img.id));
                      }}
                      className="p-1 text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                      aria-label="Remove image"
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

      {/* PDF Page Range & DPI */}
      {activePdfTarget && (
        <div className="space-y-2 border-t border-[#E2E8F0] dark:border-[#243044] pt-2.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
            Page Range (all {activePdfTarget.numPages})
            <input
              type="text"
              value={pageRangeInput}
              disabled={isRunning}
              onChange={(e) => setPageRangeInput(e.target.value)}
              placeholder={`1-${Math.min(3, activePdfTarget.numPages)}`}
              className="mt-1 w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-2.5 py-1.5 text-xs font-mono"
            />
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              {label: '144 DPI', value: 2.0},
              {label: '216 DPI', value: 3.0},
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRenderScale(opt.value)}
                className={`min-h-[36px] rounded-md text-xs font-medium border cursor-pointer ${
                  renderScale === opt.value
                    ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                    : 'border-[#DDE2EA] dark:border-[#283347]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Canvas Pre-processing Options */}
      <div className="space-y-1.5 border-t border-[#E2E8F0] dark:border-[#243044] pt-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
          Pre-process (Canvas)
        </span>
        {[
          {label: 'Deskew tilted lines', value: prepDeskew, set: setPrepDeskew},
          {label: 'Upscale small text', value: prepUpscale, set: setPrepUpscale},
          {label: 'Grayscale', value: prepGrayscale, set: setPrepGrayscale},
          {label: 'Contrast boost', value: prepContrast, set: setPrepContrast},
          {label: 'Adaptive threshold (B&W)', value: prepThreshold, set: setPrepThreshold},
        ].map((item) => (
          <label key={item.label} className="flex items-center gap-2 text-xs min-h-[28px] cursor-pointer">
            <input
              type="checkbox"
              checked={item.value}
              disabled={isRunning}
              onChange={(e) => item.set(e.target.checked)}
              className="accent-[#D93025]"
            />
            <span>{item.label}</span>
          </label>
        ))}

        {detectedChrome && (
          <div className="rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-2 space-y-1.5 text-[11px] text-amber-900 dark:text-amber-200">
            <div className="font-semibold">Browser/phone bar detected</div>
            <div>
              {detectedChrome.topReason}
              {detectedChrome.topReason && detectedChrome.bottomReason ? ' · ' : ''}
              {detectedChrome.bottomReason}
            </div>
            <button
              type="button"
              onClick={() => {
                setCropRect(detectedChrome.suggestedCrop);
                onNotify('success', 'Applied auto-crop', 'Status & nav bars removed before OCR.');
              }}
              className="w-full min-h-[34px] rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
            >
              Crop detected bars
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const renderImagePane = () => (
    <div className="flex flex-col h-full min-h-0 bg-[#E5E7EB] dark:bg-[#0B101B]">
      {/* Compact Image Bar */}
      <div className="shrink-0 px-2.5 py-1.5 bg-white dark:bg-[#151C28] border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          {!optionsOpen && (
            <button
              type="button"
              onClick={() => setOptionsOpen(true)}
              className="min-h-[36px] px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
              title="Show OCR options"
            >
              <PanelLeftOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Options</span>
            </button>
          )}
          <button
            type="button"
            disabled={!activePreviewUrl}
            onClick={() => setCropMode((v) => !v)}
            className={`min-h-[36px] px-2 rounded-md border inline-flex items-center gap-1 text-xs font-medium cursor-pointer disabled:opacity-40 ${
              cropMode
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                : 'border-[#DDE2EA] dark:border-[#283347]'
            }`}
          >
            <Crop className="w-3.5 h-3.5" />
            <span>{cropMode ? 'Cropping' : 'Crop'}</span>
          </button>
          {cropRect && (
            <button
              type="button"
              onClick={() => setCropRect(null)}
              className="min-h-[36px] px-2 rounded-md text-xs text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
            >
              Reset crop
            </button>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => imagePinch.zoomBy(0.85)}
            className="min-h-[36px] min-w-[36px] rounded-md border border-[#DDE2EA] dark:border-[#283347] inline-flex items-center justify-center cursor-pointer"
            aria-label="Zoom out OCR preview"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => imagePinch.resetView()}
            className="min-h-[36px] px-2 rounded-md text-[11px] font-mono tabular-nums cursor-pointer"
            title="Reset zoom"
          >
            {Math.round(imagePinch.scale * 100)}%
          </button>
          <button
            type="button"
            onClick={() => imagePinch.zoomBy(1.2)}
            className="min-h-[36px] min-w-[36px] rounded-md border border-[#DDE2EA] dark:border-[#283347] inline-flex items-center justify-center cursor-pointer"
            aria-label="Zoom in OCR preview"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Pinch-only image canvas */}
      <div
        ref={imagePinch.containerRef}
        data-ocr-pinch-stage="true"
        className="flex-1 min-h-0 overflow-auto p-3 flex items-center justify-center ff-pinch-surface"
      >
        {!activePreviewUrl ? (
          <div className="text-center max-w-xs space-y-2 text-[#5A6578] dark:text-slate-400">
            <ScanText className="w-8 h-8 mx-auto text-[#D93025]/70" />
            <p className="text-xs leading-relaxed">
              Add a photo or open a PDF, then click <strong>Run OCR</strong> to preview detected
              columns, sidebars, tables, and headings overlaid on the page.
            </p>
          </div>
        ) : (
          <div
            ref={imagePinch.stageRef}
            className="relative inline-block max-w-full shadow-lg bg-white"
          >
            <div
              ref={imageBoxRef}
              onPointerDown={onCropPointerDown}
              onPointerMove={onCropPointerMove}
              onPointerUp={onCropPointerUp}
              onPointerCancel={onCropPointerUp}
              className={`relative inline-block ${cropMode ? 'cursor-crosshair' : ''}`}
            >
              <img
                src={activePreviewUrl}
                alt="OCR Page Preview"
                draggable={false}
                className="block max-h-[68vh] max-w-full object-contain select-none pointer-events-none"
              />

              {/* Crop overlay */}
              {cropRect && (
                <div
                  className="absolute border-2 border-[#D93025] bg-[#D93025]/10 pointer-events-none"
                  style={{
                    left: `${cropRect.x * 100}%`,
                    top: `${cropRect.y * 100}%`,
                    width: `${cropRect.w * 100}%`,
                    height: `${cropRect.h * 100}%`,
                  }}
                />
              )}

              {/* Coloured structured block boxes */}
              {activeResultPage &&
                activeResultPage.blocks.map((block) => {
                  const palette = BLOCK_COLORS[block.kind];
                  const isSel = selectedBlockId === block.id;
                  const left = (block.bbox.x0 / Math.max(1, activeResultPage.width)) * 100;
                  const top = (block.bbox.y0 / Math.max(1, activeResultPage.height)) * 100;
                  const width =
                    ((block.bbox.x1 - block.bbox.x0) / Math.max(1, activeResultPage.width)) * 100;
                  const height =
                    ((block.bbox.y1 - block.bbox.y0) / Math.max(1, activeResultPage.height)) * 100;
                  return (
                    <button
                      key={block.id}
                      type="button"
                      data-ocr-box="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        selectBlockFromImage(block.id);
                      }}
                      title={`${palette.label} · ${block.confidence}% confidence`}
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: `${Math.max(1, width)}%`,
                        height: `${Math.max(1, height)}%`,
                        borderColor: block.ignored ? '#64748B' : palette.border,
                        backgroundColor: block.ignored ? 'rgba(100,116,139,0.12)' : palette.bg,
                        borderStyle: block.ignored ? 'dashed' : 'solid',
                        borderWidth: isSel ? 2.5 : 1.5,
                      }}
                      className="absolute rounded-[2px] cursor-pointer transition-opacity hover:opacity-100"
                    />
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const renderResultPane = () => (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#151C28]">
      {/* Result Bar with SINGLE Export Menu */}
      <div className="shrink-0 px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9] whitespace-nowrap">
            Structured Text
          </span>
          {stats && (
            <span className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8] truncate">
              {stats.totalBlocks} blocks · {stats.avgConf}%
              {stats.lowConfWords > 0 && (
                <span className="ml-1 text-amber-600 dark:text-amber-400">
                  ({stats.lowConfWords} low)
                </span>
              )}
            </span>
          )}
        </div>

        <div ref={exportMenuRef} className="relative shrink-0">
          <button
            type="button"
            data-ocr-export-trigger="true"
            disabled={results.length === 0}
            onClick={() => setExportMenuOpen((v) => !v)}
            className="min-h-[38px] px-3 rounded-lg bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          {exportMenuOpen && (
            <div
              data-ocr-export-menu="true"
              className="absolute right-0 mt-1 w-60 z-50 rounded-xl bg-white dark:bg-[#161E2E] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1.5 space-y-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy Text</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download .TXT</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMd}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Download Markdown (.md)</span>
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadDocx()}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
              >
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>Download Word (.docx)</span>
              </button>
              <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
              <button
                type="button"
                onClick={() => void handleExportNotebook()}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Export to Notebook Page</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveWorkingCopy()}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
              >
                <Save className="w-3.5 h-3.5 text-emerald-600" />
                <span>Save to Working Copy</span>
              </button>
              <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
              <button
                type="button"
                disabled={!searchablePdfBytes}
                onClick={() => {
                  if (searchablePdfBytes) {
                    downloadBytes(searchablePdfBytes, `${outputBaseName}-searchable.pdf`);
                  }
                  setExportMenuOpen(false);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Searchable PDF</span>
              </button>
              <button
                type="button"
                disabled={!searchablePdfBytes}
                onClick={() => {
                  if (searchablePdfBytes) {
                    void onSaveToVault(
                      `${outputBaseName}-searchable.pdf`,
                      searchablePdfBytes,
                      'converted',
                      `Offline OCR (${resolvedLanguage})`,
                      activePdfTarget?.name ?? `${uploadedImages.length} image(s)`,
                      sourceByteSize
                    );
                  }
                  setExportMenuOpen(false);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-40"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Save PDF to Vault</span>
              </button>
              <button
                type="button"
                disabled={!searchablePdfBytes}
                onClick={() => {
                  if (searchablePdfBytes) {
                    void onOpenPdfInNewTab(`${outputBaseName}-searchable.pdf`, searchablePdfBytes);
                  }
                  setExportMenuOpen(false);
                }}
                className="w-full min-h-[38px] px-2.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left font-semibold text-[#D93025] disabled:opacity-40"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Open PDF in Reader</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Multi-page tabs */}
      {results.length > 1 && (
        <div className="shrink-0 px-2.5 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center gap-1 overflow-x-auto no-scrollbar">
          {results.map((r, idx) => (
            <button
              key={r.pageNumber}
              type="button"
              onClick={() => {
                setActivePageIdx(idx);
                setSelectedBlockId(null);
              }}
              className={`min-h-[34px] px-2.5 rounded-md text-xs font-mono tabular-nums whitespace-nowrap cursor-pointer ${
                idx === activePageIdx
                  ? 'bg-[#162032] text-white dark:bg-[#D93025]'
                  : 'text-[#5A6578] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
              }`}
            >
              P.{r.pageNumber} ({r.confidence}%)
            </button>
          ))}
        </div>
      )}

      {/* Full-height structured blocks list */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2">
        {!activeResultPage ? (
          <div className="h-full flex items-center justify-center p-6 text-center text-xs text-[#5A6578] dark:text-slate-400">
            Extracted blocks appear here in reading order. Click any block to highlight it on the
            page image; low-confidence words appear in amber.
          </div>
        ) : activeResultPage.blocks.length === 0 ? (
          <div className="p-4 text-xs text-[#5A6578] dark:text-slate-400">
            {activeResultPage.text || '(No readable text detected on this page.)'}
          </div>
        ) : (
          activeResultPage.blocks.map((block, idx) => {
            const palette = BLOCK_COLORS[block.kind];
            const isSel = selectedBlockId === block.id;
            const isEditing = editingBlockId === block.id;
            const nextBlock = activeResultPage.blocks[idx + 1];
            return (
              <div
                key={block.id}
                ref={(el) => {
                  if (el) blockCardRefs.current.set(block.id, el);
                  else blockCardRefs.current.delete(block.id);
                }}
                onClick={() => setSelectedBlockId(block.id)}
                className={`rounded-lg border p-2.5 space-y-1.5 transition-colors cursor-pointer ${
                  block.ignored
                    ? 'opacity-50 border-dashed border-slate-400 bg-slate-50 dark:bg-slate-900/40'
                    : isSel
                      ? 'border-[#D93025] bg-[#D93025]/5 shadow-xs'
                      : 'border-[#E2E8F0] dark:border-[#243044] hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={block.kind}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        mutateActiveBlocks((bs) =>
                          updateBlockKind(bs, block.id, e.target.value as OcrStructuredBlockKind)
                        )
                      }
                      className={`text-[10px] font-semibold uppercase tracking-wide rounded px-1.5 py-0.5 cursor-pointer ${palette.badge}`}
                    >
                      <option value="heading">Heading</option>
                      <option value="paragraph">Paragraph</option>
                      <option value="list">List</option>
                      <option value="table">Table</option>
                      <option value="caption">Caption</option>
                      <option value="sidebar">Sidebar</option>
                    </select>
                    <span className="text-[10px] font-mono tabular-nums text-[#5A6578] dark:text-slate-400">
                      {block.confidence}%
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => mutateActiveBlocks((bs) => moveBlock(bs, block.id, -1))}
                      className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] disabled:opacity-30 cursor-pointer"
                      title="Move up"
                      aria-label="Move block up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeResultPage.blocks.length - 1}
                      onClick={() => mutateActiveBlocks((bs) => moveBlock(bs, block.id, 1))}
                      className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] disabled:opacity-30 cursor-pointer"
                      title="Move down"
                      aria-label="Move block down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {nextBlock && (
                      <button
                        type="button"
                        onClick={() =>
                          mutateActiveBlocks((bs) => mergeAdjacentBlocks(bs, block.id, nextBlock.id))
                        }
                        className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                        title="Merge with next block"
                        aria-label="Merge with next block"
                      >
                        <Merge className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => mutateActiveBlocks((bs) => splitBlock(bs, block.id))}
                      className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                      title="Split block"
                      aria-label="Split block"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => mutateActiveBlocks((bs) => toggleBlockIgnored(bs, block.id))}
                      className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer"
                      title={block.ignored ? 'Include block' : 'Ignore block'}
                      aria-label={block.ignored ? 'Include block' : 'Ignore block'}
                    >
                      {block.ignored ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => mutateActiveBlocks((bs) => deleteBlock(bs, block.id))}
                      className="p-1.5 rounded text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
                      title="Delete block"
                      aria-label="Delete block"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <textarea
                    autoFocus
                    value={block.text}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={() => setEditingBlockId(null)}
                    onChange={(e) =>
                      mutateActiveBlocks((bs) => updateBlockText(bs, block.id, e.target.value))
                    }
                    rows={Math.max(2, Math.min(8, block.text.split('\n').length + 1))}
                    className="w-full rounded border border-[#D93025] bg-white dark:bg-[#0F172A] p-2 text-xs leading-relaxed focus:outline-none"
                  />
                ) : (
                  <div
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingBlockId(block.id);
                    }}
                    className={`text-xs leading-relaxed whitespace-pre-wrap ${
                      block.kind === 'heading' ? 'font-bold text-sm' : ''
                    } ${block.ignored ? 'line-through' : ''}`}
                    style={{
                      fontFamily:
                        "'Public Sans', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif",
                    }}
                  >
                    {renderBlockTextWithAmberConfidence(block)}
                  </div>
                )}

                {!isEditing && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingBlockId(block.id);
                    }}
                    className="text-[11px] font-medium text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                  >
                    Edit text
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (isFeatureLocked('offline-ocr')) {
    return <ProFeatureGateCard featureKey="offline-ocr" />;
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-[#ECEEF2] dark:bg-[#0F141E] overflow-hidden">
      {isPhoneViewport ? (
        <>
          {/* Phone Tab Switcher (< 768px) */}
          <div className="flex shrink-0 bg-white dark:bg-[#151C28] border-b border-[#E2E8F0] dark:border-[#243044]">
            {(
              [
                {id: 'options', label: 'Options'},
                {id: 'image', label: 'Image'},
                {id: 'result', label: `Result${results.length ? ` (${results.length})` : ''}`},
              ] as {id: PhoneTab; label: string}[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPhoneTab(t.id)}
                className={`flex-1 min-h-[44px] text-xs font-semibold border-b-2 cursor-pointer ${
                  phoneTab === t.id
                    ? 'border-[#D93025] text-[#D93025]'
                    : 'border-transparent text-[#5A6578] dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Phone Single Active Pane (< 768px) */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {phoneTab === 'options' && (
              <div className="h-full bg-white dark:bg-[#18202F]">{renderOptionsPanel()}</div>
            )}
            {phoneTab === 'image' && renderImagePane()}
            {phoneTab === 'result' && renderResultPane()}
          </div>
        </>
      ) : (
        /* Tablet & Desktop Multi-Pane Workspace (>= 768px) */
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Collapsible Source & Options Sidebar */}
          {optionsOpen && (
            <aside className="w-64 xl:w-72 shrink-0 border-r border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] flex flex-col min-h-0">
              <div className="shrink-0 px-3 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
                <span className="text-xs font-semibold font-display">OCR Options</span>
                <button
                  type="button"
                  onClick={() => setOptionsOpen(false)}
                  className="p-1.5 rounded hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] text-[#5A6578] cursor-pointer"
                  title="Collapse options"
                  aria-label="Collapse OCR options"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">{renderOptionsPanel()}</div>
            </aside>
          )}

          {/* Two-Pane Image + Result with Draggable Resize Handle */}
          <div ref={splitContainerRef} className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
            <div className="min-w-0 min-h-0 overflow-hidden" style={{width: `${imagePanePct}%`}}>
              {renderImagePane()}
            </div>

            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize image and result panes"
              data-ocr-resize-handle="true"
              onPointerDown={startPaneResize}
              className="w-2.5 shrink-0 bg-[#E2E8F0] dark:bg-[#243044] hover:bg-[#D93025]/60 active:bg-[#D93025] cursor-col-resize flex items-center justify-center touch-none transition-colors"
              title="Drag to resize panes"
            >
              <div className="w-0.5 h-8 rounded-full bg-slate-500/60" />
            </div>

            <div className="flex-1 min-w-0 min-h-0 overflow-hidden">
              {renderResultPane()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
