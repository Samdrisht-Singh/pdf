import JSZip from 'jszip';
import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Contrast,
  Download,
  FileArchive,
  FileDiff,
  FilePlus2,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Minimize2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  comparePdfDocuments,
  computeVisualDiffRgba,
  type PdfCompareReport,
} from '../engines/pdfCompareEngine';
import {
  compressPdfLossless,
  compressPdfRaster,
  convertPdfToGrayscaleRaster,
  convertPdfToGrayscaleTextSafe,
  extractEmbeddedImagesFromPdf,
  repairDamagedPdf,
  type ExtractedPdfImage,
} from '../engines/pdfSecurityEngine';
import {destroyPdfDocument, loadPdfDocument} from '../engines/pdfjsLoader';
import {encodeRgbaToImage} from '../engines/scannerEngine';
import type {DocumentTab} from '../types/document';
import {downloadBlob, downloadBytes, formatBytes} from '../utils/download';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

export type ToolsSubMode = 'compress' | 'grayscale' | 'compare' | 'repair' | 'images';

interface ToolsStudioProps {
  subMode: ToolsSubMode;
  activeTab: DocumentTab | null;
  allTabs: DocumentTab[];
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

export const ToolsStudio: React.FC<ToolsStudioProps> = ({
  subMode,
  activeTab,
  allTabs,
  onOpenPdfInNewTab,
  onSaveToVault,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState('');

  // Compress options
  const [compressMode, setCompressMode] = useState<'lossless' | 'raster'>('lossless');
  const [stripMeta, setStripMeta] = useState(true);
  const [rasterDpi, setRasterDpi] = useState<96 | 120 | 150>(120);
  const [rasterQuality, setRasterQuality] = useState(0.72);
  const [rasterWarnModal, setRasterWarnModal] = useState<'none' | 'compress' | 'grayscale'>('none');
  const [lastCompressSummary, setLastCompressSummary] = useState<string | null>(null);

  // Grayscale options
  const [grayMode, setGrayMode] = useState<'text-safe' | 'raster'>('text-safe');
  const [grayDpi, setGrayDpi] = useState<150 | 216>(150);
  const [lastGraySummary, setLastGraySummary] = useState<string | null>(null);

  // Compare state
  const [docA, setDocA] = useState<{name: string; bytes: Uint8Array} | null>(
    activeTab ? {name: activeTab.name, bytes: activeTab.bytes} : null
  );
  const [docB, setDocB] = useState<{name: string; bytes: Uint8Array} | null>(null);
  const [compareReport, setCompareReport] = useState<PdfCompareReport | null>(null);
  const [comparePage, setComparePage] = useState(1);
  const [visualDiffUrl, setVisualDiffUrl] = useState<string | null>(null);
  const [visualDiffPct, setVisualDiffPct] = useState<number | null>(null);
  const fileARef = useRef<HTMLInputElement | null>(null);
  const fileBRef = useRef<HTMLInputElement | null>(null);

  // Repair state
  const [damagedFile, setDamagedFile] = useState<{name: string; bytes: Uint8Array} | null>(null);
  const [repairWarnings, setRepairWarnings] = useState<string[]>([]);
  const repairInputRef = useRef<HTMLInputElement | null>(null);

  // Extract Images state
  const [extractedImgs, setExtractedImgs] = useState<
    Array<ExtractedPdfImage & {previewUrl: string}>
  >([]);

  useEffect(() => {
    if (rasterWarnModal === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setRasterWarnModal('none');
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rasterWarnModal]);

  const runCompressLossless = async () => {
    if (!activeTab) return;
    setBusy(true);
    try {
      const res = await compressPdfLossless(activeTab.bytes, {stripMetadata: stripMeta});
      const outName = `${activeTab.name.replace(/\.pdf$/i, '')}-optimized.pdf`;
      setLastCompressSummary(
        `${formatBytes(res.originalSize)} → ${formatBytes(res.newSize)} (${res.savedPercent}% saved · Text 100% selectable)`
      );
      await onOpenPdfInNewTab(outName, res.bytes);
      onNotify(
        'success',
        'Lossless optimization complete',
        `${formatBytes(res.originalSize)} → ${formatBytes(res.newSize)} · Selectable text preserved`
      );
    } catch (err) {
      onNotify('error', 'Compression failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const runCompressRasterConfirmed = async () => {
    if (!activeTab) return;
    setRasterWarnModal('none');
    setBusy(true);
    try {
      const res = await compressPdfRaster(activeTab.bytes, {
        dpi: rasterDpi,
        jpegQuality: rasterQuality,
        onProgress: (c, t) => setProgressText(`Raster compressing page ${c}/${t}…`),
      });
      const outName = `${activeTab.name.replace(/\.pdf$/i, '')}-compressed-${rasterDpi}dpi.pdf`;
      setLastCompressSummary(
        `${formatBytes(res.originalSize)} → ${formatBytes(res.newSize)} (${res.savedPercent}% saved · Rasterized at ${rasterDpi} DPI)`
      );
      await onOpenPdfInNewTab(outName, res.bytes);
      onNotify(
        'success',
        'Raster compression complete',
        `${formatBytes(res.originalSize)} → ${formatBytes(res.newSize)}`
      );
    } catch (err) {
      onNotify('error', 'Compression failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const runGrayscaleTextSafe = async () => {
    if (!activeTab) return;
    setBusy(true);
    try {
      const res = await convertPdfToGrayscaleTextSafe(activeTab.bytes);
      const outName = `${activeTab.name.replace(/\.pdf$/i, '')}-grayscale.pdf`;
      const imgNote =
        res.embeddedImageCount > 0
          ? ` Detected ${res.embeddedImageCount} embedded image(s) — use Full Raster Grayscale if color photos must also be desaturated.`
          : '';
      setLastGraySummary(
        `Converted ${res.transformedStreams} vector/text stream(s) · Text remains 100% selectable.${imgNote}`
      );
      await onOpenPdfInNewTab(outName, res.bytes);
      onNotify('success', 'Text-safe grayscale complete', `Text remains 100% selectable.${imgNote}`);
    } catch (err) {
      onNotify('error', 'Grayscale failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const runGrayscaleRasterConfirmed = async () => {
    if (!activeTab) return;
    setRasterWarnModal('none');
    setBusy(true);
    try {
      const out = await convertPdfToGrayscaleRaster(activeTab.bytes, {
        dpi: grayDpi,
        onProgress: (c, t) => setProgressText(`Converting page ${c}/${t} to grayscale…`),
      });
      const outName = `${activeTab.name.replace(/\.pdf$/i, '')}-grayscale-raster.pdf`;
      setLastGraySummary(`Full raster grayscale generated at ${grayDpi} DPI.`);
      await onOpenPdfInNewTab(outName, out);
      onNotify('success', 'Full raster grayscale complete', outName);
    } catch (err) {
      onNotify('error', 'Grayscale failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const renderVisualDiffForPage = async (
    bytesA: Uint8Array,
    bytesB: Uint8Array,
    pageNum: number
  ) => {
    try {
      const renderOne = async (b: Uint8Array) => {
        const doc = await loadPdfDocument(b);
        try {
          if (pageNum > doc.numPages) {
            return {width: 400, height: 560, data: new Uint8ClampedArray(400 * 560 * 4).fill(255)};
          }
          const page = await doc.getPage(pageNum);
          const vp = page.getViewport({scale: 1.0});
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d', {willReadFrequently: true});
          if (!ctx) throw new Error('No 2D context');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({canvasContext: ctx, viewport: vp, canvas}).promise;
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          canvas.width = 0;
          canvas.height = 0;
          return {width: img.width, height: img.height, data: img.data};
        } finally {
          destroyPdfDocument(doc);
        }
      };

      const [bufA, bufB] = await Promise.all([renderOne(bytesA), renderOne(bytesB)]);
      const {diff, changedPercent} = computeVisualDiffRgba(bufA, bufB);
      const encoded = await encodeRgbaToImage(diff, 'image/png');
      setVisualDiffUrl(encoded.dataUrl);
      setVisualDiffPct(changedPercent);
    } catch {
      setVisualDiffUrl(null);
      setVisualDiffPct(null);
    }
  };

  const handleRunCompare = async () => {
    const a = docA ?? (activeTab ? {name: activeTab.name, bytes: activeTab.bytes} : null);
    if (!a || !docB) {
      onNotify('error', 'Two PDFs required', 'Select both Document A and Document B to compare.');
      return;
    }
    setBusy(true);
    try {
      const report = await comparePdfDocuments(a.bytes, docB.bytes);
      setCompareReport(report);
      setComparePage(1);
      await renderVisualDiffForPage(a.bytes, docB.bytes, 1);
      onNotify(
        'success',
        'Comparison complete',
        `${report.changedPageCount} page(s) differ · +${report.totalAddedWords} / -${report.totalRemovedWords} words`
      );
    } catch (err) {
      onNotify('error', 'Compare failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunRepair = async () => {
    if (!damagedFile) return;
    setBusy(true);
    setRepairWarnings([]);
    try {
      const res = await repairDamagedPdf(damagedFile.bytes);
      setRepairWarnings(res.warnings);
      const outName = `${damagedFile.name.replace(/\.pdf$/i, '')}-repaired.pdf`;
      await onOpenPdfInNewTab(outName, res.bytes);
      await onSaveToVault(
        outName,
        res.bytes,
        'edited',
        'Repair PDF',
        damagedFile.name,
        damagedFile.bytes.byteLength
      );
      onNotify(
        'success',
        `Salvaged ${res.salvagedPages} of ${res.totalDetectedPages} page(s)`,
        'Opened clean rebuilt PDF in a new tab.'
      );
    } catch (err) {
      onNotify('error', 'Repair failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleExtractImages = async () => {
    if (!activeTab) return;
    setBusy(true);
    try {
      const imgs = await extractEmbeddedImagesFromPdf(activeTab.bytes);
      const withUrls = imgs.map((im) => ({
        ...im,
        previewUrl: URL.createObjectURL(new Blob([new Uint8Array(im.bytes)], {type: im.mimeType})),
      }));
      setExtractedImgs(withUrls);
      if (withUrls.length === 0) {
        onNotify(
          'info',
          'No embedded JPEG streams found',
          'This PDF contains vector graphics or non-JPEG streams. Use Images & PDF → PDF to Images to render pages.'
        );
      } else {
        onNotify('success', `Extracted ${withUrls.length} embedded JPEG image(s)`);
      }
    } catch (err) {
      onNotify('error', 'Extraction failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadExtractedZip = async () => {
    if (extractedImgs.length === 0) return;
    const zip = new JSZip();
    for (const im of extractedImgs) {
      zip.file(im.name, im.bytes);
    }
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, `${(activeTab?.name ?? 'pdf').replace(/\.pdf$/i, '')}-images.zip`);
  };

  if (isFeatureLocked('pdf-toolkit')) {
    return <ProFeatureGateCard featureKey="pdf-toolkit" />;
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[#ECEEF2] dark:bg-[#0F141E]">
      {subMode === 'compress' && (
        <div className="max-w-xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-[#D93025]/10 text-[#D93025]">
              <Minimize2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Compress PDF (Selectable-Text-First)
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] mt-0.5">
                Structural optimization runs by default so text stays 100% selectable. Optional
                raster compression shrinks scanned PDFs further after your explicit confirmation.
              </p>
            </div>
          </div>

          {!activeTab ? (
            <p className="text-xs text-[#5A6578] dark:text-[#94A3B8]">
              Open a PDF tab first to compress it.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCompressMode('lossless')}
                  className={`p-3 rounded-md border text-left space-y-1 transition-colors ${
                    compressMode === 'lossless'
                      ? 'border-[#D93025] bg-[#D93025]/5'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    Text-Preserving (Default)
                  </div>
                  <div className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                    Rebuilds PDF with object streams &amp; orphan pruning. Keeps text 100%
                    selectable.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCompressMode('raster')}
                  className={`p-3 rounded-md border text-left space-y-1 transition-colors ${
                    compressMode === 'raster'
                      ? 'border-[#D93025] bg-[#D93025]/5'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    Maximum (Rasterize Pages)
                  </div>
                  <div className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                    Converts pages to compact JPEG bitmaps. Text becomes non-selectable (warning
                    required).
                  </div>
                </button>
              </div>

              {compressMode === 'lossless' ? (
                <label className="flex items-center gap-2 text-xs text-[#141B29] dark:text-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripMeta}
                    onChange={(e) => setStripMeta(e.target.checked)}
                    className="accent-[#D93025]"
                  />
                  <span>Also strip document metadata (Author, XMP streams) for extra savings</span>
                </label>
              ) : (
                <div className="space-y-3 rounded-md bg-[#F8FAFC] dark:bg-[#111827] border border-[#DDE2EA] dark:border-[#283347] p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Target DPI</span>
                    <div className="flex gap-1.5">
                      {([96, 120, 150] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setRasterDpi(d)}
                          className={`px-2 py-1 rounded text-[11px] font-mono ${
                            rasterDpi === d
                              ? 'bg-[#D93025] text-white'
                              : 'border border-[#DDE2EA] dark:border-[#283347]'
                          }`}
                        >
                          {d} DPI
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">JPEG Quality</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(rasterQuality * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.45}
                      max={0.88}
                      step={0.05}
                      value={rasterQuality}
                      onChange={(e) => setRasterQuality(Number(e.target.value))}
                      className="w-full accent-[#D93025]"
                    />
                  </div>
                </div>
              )}

              {lastCompressSummary && (
                <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200 font-mono tabular-nums">
                  {lastCompressSummary}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  compressMode === 'lossless'
                    ? void runCompressLossless()
                    : setRasterWarnModal('compress')
                }
                className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-2"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Minimize2 className="w-3.5 h-3.5" />}
                <span>
                  {busy
                    ? progressText || 'Optimizing…'
                    : compressMode === 'lossless'
                      ? 'Optimize PDF (Keep Text Selectable)'
                      : 'Continue to Raster Compression…'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {subMode === 'grayscale' && (
        <div className="max-w-xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-[#D93025]/10 text-[#D93025]">
              <Contrast className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Convert PDF to Grayscale
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] mt-0.5">
                Text-Preserving mode rewrites vector &amp; text color streams to Rec.709 grayscale
                without losing selectable text. Use Raster Grayscale if embedded color photos must
                also be converted.
              </p>
            </div>
          </div>

          {!activeTab ? (
            <p className="text-xs text-[#5A6578] dark:text-[#94A3B8]">
              Open a PDF tab first to convert it to grayscale.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setGrayMode('text-safe')}
                  className={`p-3 rounded-md border text-left space-y-1 ${
                    grayMode === 'text-safe'
                      ? 'border-[#D93025] bg-[#D93025]/5'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    Text-Preserving (Default)
                  </div>
                  <div className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                    Rewrites RGB/CMYK PDF streams to grayscale. Text stays 100% vector &amp;
                    selectable.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setGrayMode('raster')}
                  className={`p-3 rounded-md border text-left space-y-1 ${
                    grayMode === 'raster'
                      ? 'border-[#D93025] bg-[#D93025]/5'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    Full Raster Grayscale
                  </div>
                  <div className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                    Desaturates embedded photos &amp; complex charts too. Converts text to images
                    (warning required).
                  </div>
                </button>
              </div>

              {grayMode === 'raster' && (
                <div className="flex items-center justify-between text-xs rounded-md bg-[#F8FAFC] dark:bg-[#111827] border border-[#DDE2EA] dark:border-[#283347] p-3">
                  <span className="font-medium">Output Resolution</span>
                  <div className="flex gap-1.5">
                    {([150, 216] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setGrayDpi(d)}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono ${
                          grayDpi === d
                            ? 'bg-[#D93025] text-white'
                            : 'border border-[#DDE2EA] dark:border-[#283347]'
                        }`}
                      >
                        {d} DPI
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {lastGraySummary && (
                <div className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                  {lastGraySummary}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  grayMode === 'text-safe'
                    ? void runGrayscaleTextSafe()
                    : setRasterWarnModal('grayscale')
                }
                className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-2"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Contrast className="w-3.5 h-3.5" />}
                <span>
                  {busy
                    ? progressText || 'Converting…'
                    : grayMode === 'text-safe'
                      ? 'Convert to Grayscale (Keep Text Selectable)'
                      : 'Continue to Raster Grayscale…'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {subMode === 'compare' && (
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <FileDiff className="w-5 h-5 text-[#D93025]" />
                <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                  Compare Two PDFs (Text &amp; Visual Diff)
                </h2>
              </div>
              <button
                type="button"
                disabled={busy || !(docA || activeTab) || !docB}
                onClick={() => void handleRunCompare()}
                className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDiff className="w-3.5 h-3.5" />}
                <span>Compare PDFs</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] p-3 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
                  Document A (Baseline)
                </div>
                <input
                  ref={fileARef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setDocA({name: f.name, bytes: new Uint8Array(await f.arrayBuffer())});
                    e.target.value = '';
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileARef.current?.click()}
                    className="px-2.5 py-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium hover:border-[#D93025]"
                  >
                    Upload PDF A
                  </button>
                  {activeTab && (
                    <button
                      type="button"
                      onClick={() => setDocA({name: activeTab.name, bytes: activeTab.bytes})}
                      className="px-2.5 py-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-xs hover:border-[#D93025]"
                    >
                      Use Active Tab
                    </button>
                  )}
                </div>
                <div className="text-xs font-medium truncate text-[#141B29] dark:text-[#F1F5F9]">
                  {docA?.name ?? activeTab?.name ?? 'None selected'}
                </div>
              </div>

              <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] p-3 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
                  Document B (Revised)
                </div>
                <input
                  ref={fileBRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setDocB({name: f.name, bytes: new Uint8Array(await f.arrayBuffer())});
                    e.target.value = '';
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileBRef.current?.click()}
                    className="px-2.5 py-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium hover:border-[#D93025]"
                  >
                    Upload PDF B
                  </button>
                  {allTabs
                    .filter((t) => t.id !== activeTab?.id)
                    .slice(0, 2)
                    .map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDocB({name: t.name, bytes: t.bytes})}
                        className="px-2 py-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-xs truncate max-w-[140px] hover:border-[#D93025]"
                      >
                        {t.name}
                      </button>
                    ))}
                </div>
                <div className="text-xs font-medium truncate text-[#141B29] dark:text-[#F1F5F9]">
                  {docB?.name ?? 'Upload a second PDF to compare'}
                </div>
              </div>
            </div>
          </div>

          {compareReport && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    Text Diff · Page {comparePage}
                  </span>
                  <span className="font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                    +{compareReport.totalAddedWords} added · -{compareReport.totalRemovedWords}{' '}
                    removed
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {compareReport.pageDiffs.map((pd) => (
                    <button
                      key={pd.pageNumber}
                      type="button"
                      onClick={() => {
                        setComparePage(pd.pageNumber);
                        const a = docA ?? (activeTab ? {name: activeTab.name, bytes: activeTab.bytes} : null);
                        if (a && docB) void renderVisualDiffForPage(a.bytes, docB.bytes, pd.pageNumber);
                      }}
                      className={`px-2 py-1 rounded text-[11px] font-mono ${
                        comparePage === pd.pageNumber
                          ? 'bg-[#D93025] text-white'
                          : pd.status === 'identical'
                            ? 'border border-[#DDE2EA] dark:border-[#283347] text-[#5A6578]'
                            : 'border border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      P{pd.pageNumber}
                    </button>
                  ))}
                </div>
                <div className="rounded-md bg-[#F8FAFC] dark:bg-[#111827] border border-[#DDE2EA] dark:border-[#283347] p-3 text-xs leading-relaxed max-h-96 overflow-y-auto whitespace-pre-wrap">
                  {compareReport.pageDiffs[comparePage - 1]?.changes.map((c, idx) => (
                    <span
                      key={idx}
                      className={
                        c.added
                          ? 'bg-emerald-200/70 dark:bg-emerald-900/60 text-emerald-950 dark:text-emerald-100 px-0.5 rounded'
                          : c.removed
                            ? 'bg-rose-200/70 dark:bg-rose-900/60 text-rose-950 dark:text-rose-100 line-through px-0.5 rounded'
                            : 'text-[#141B29] dark:text-[#E2E8F0]'
                      }
                    >
                      {c.value}
                    </span>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    Visual Pixel Diff · Page {comparePage}
                  </span>
                  {visualDiffPct !== null && (
                    <span className="font-mono tabular-nums text-[#D93025]">
                      {visualDiffPct}% pixels changed (highlighted crimson)
                    </span>
                  )}
                </div>
                {visualDiffUrl ? (
                  <img
                    src={visualDiffUrl}
                    alt={`Visual diff page ${comparePage}`}
                    className="w-full max-h-96 object-contain rounded border border-[#DDE2EA] dark:border-[#283347] bg-white"
                  />
                ) : (
                  <p className="text-xs text-[#5A6578] dark:text-[#94A3B8]">
                    Visual diff preview loads after comparing two documents.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {subMode === 'repair' && (
        <div className="max-w-xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-[#D93025]/10 text-[#D93025]">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Repair Damaged PDF
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] mt-0.5">
                Trims corrupted leading bytes before <code className="font-mono">%PDF-</code>,
                parses leniently via <code className="font-mono">@cantoo/pdf-lib</code>, and
                rebuilds every recoverable page into a clean new PDF.
              </p>
            </div>
          </div>

          <input
            ref={repairInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setDamagedFile({name: f.name, bytes: new Uint8Array(await f.arrayBuffer())});
              setRepairWarnings([]);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => repairInputRef.current?.click()}
            className="w-full py-4 px-4 rounded-md border border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#111827] text-xs font-medium flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4 text-[#D93025]" />
            <span>
              {damagedFile
                ? `${damagedFile.name} (${formatBytes(damagedFile.bytes.byteLength)})`
                : 'Choose Damaged PDF to Salvage'}
            </span>
          </button>

          {repairWarnings.length > 0 && (
            <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              {repairWarnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={!damagedFile || busy}
            onClick={() => void handleRunRepair()}
            className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
            <span>Attempt Repair &amp; Open Rebuilt PDF</span>
          </button>
        </div>
      )}

      {subMode === 'images' && (
        <div className="max-w-4xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[#D93025]" />
              <div>
                <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                  Extract Embedded JPEG Images
                </h2>
                <p className="text-xs text-[#5A6578] dark:text-[#94A3B8]">
                  Pulls original embedded JPEG image streams directly from the active PDF without
                  re-encoding.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!activeTab || busy}
                onClick={() => void handleExtractImages()}
                className="px-3.5 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold"
              >
                {busy ? 'Scanning…' : 'Scan Active PDF'}
              </button>
              {extractedImgs.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleDownloadExtractedZip()}
                  className="px-3 py-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium flex items-center gap-1.5 hover:border-[#D93025]"
                >
                  <FileArchive className="w-3.5 h-3.5" />
                  <span>Download ZIP ({extractedImgs.length})</span>
                </button>
              )}
            </div>
          </div>

          {extractedImgs.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2">
              {extractedImgs.map((im) => (
                <div
                  key={im.name}
                  className="rounded-md border border-[#DDE2EA] dark:border-[#283347] p-2 space-y-2 bg-[#F8FAFC] dark:bg-[#111827]"
                >
                  <img
                    src={im.previewUrl}
                    alt={im.name}
                    className="w-full h-32 object-contain bg-white rounded"
                  />
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                      {formatBytes(im.bytes.byteLength)}
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadBytes(im.bytes, im.name, im.mimeType)}
                      className="text-[#D93025] font-medium hover:underline flex items-center gap-0.5"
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
      )}

      {/* Explicit Selectable-Text Warning Modal for Raster Compress & Raster Grayscale */}
      {rasterWarnModal !== 'none' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Selectable Text Warning"
          onClick={() => setRasterWarnModal('none')}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 ff-modal-backdrop-enter"
        >
          <div onClick={(e) => e.stopPropagation()} className="max-w-md w-full rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] p-5 space-y-4 shadow-xl ff-modal-enter">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                  Selectable Text Warning
                </h3>
                <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] leading-relaxed">
                  {rasterWarnModal === 'compress'
                    ? `Maximum Compression renders every page as a compressed ${rasterDpi} DPI JPEG image. Text in the output PDF will no longer be selectable or searchable unless you run Offline OCR afterwards.`
                    : `Full Raster Grayscale renders every page as a ${grayDpi} DPI grayscale image so embedded color photos are also desaturated. Text in the output PDF will no longer be selectable unless you run Offline OCR afterwards.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRasterWarnModal('none')}
                className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium"
              >
                Cancel (Keep Text Selectable)
              </button>
              <button
                type="button"
                onClick={() =>
                  rasterWarnModal === 'compress'
                    ? void runCompressRasterConfirmed()
                    : void runGrayscaleRasterConfirmed()
                }
                className="px-4 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold"
              >
                Proceed &amp; Rasterize
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
