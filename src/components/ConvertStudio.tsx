import React, {useRef, useState} from 'react';
import {
  ArrowRightLeft,
  Download,
  FileCode2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Info,
  Loader2,
  Presentation,
  Upload,
} from 'lucide-react';
import {
  convertFileToPdf,
  pdfToDocx,
  pdfToHtml,
  pdfToMarkdown,
  pdfToPlainText,
  pdfToPptx,
  pdfToXlsx,
} from '../engines/officeConvertEngine';
import type {DocumentTab, PageSizeKey} from '../types/document';
import {downloadBlob, downloadBytes, formatBytes} from '../utils/download';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

export type ConvertSubMode = 'pdf-to-office' | 'office-to-pdf';

interface ConvertStudioProps {
  subMode: ConvertSubMode;
  activeTab: DocumentTab | null;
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
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const ConvertStudio: React.FC<ConvertStudioProps> = ({
  subMode,
  activeTab,
  defaultPageSize,
  onOpenPdfInNewTab,
  onSaveToVault,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [officeBusy, setOfficeBusy] = useState(false);
  const [pptxRunOcr, setPptxRunOcr] = useState(true);
  const [pptxTextMode, setPptxTextMode] = useState<'notes' | 'overlay'>('notes');
  const [lastConvertedPdf, setLastConvertedPdf] = useState<{
    name: string;
    bytes: Uint8Array;
    sourceName: string;
    sourceSize: number;
  } | null>(null);
  const officeInputRef = useRef<HTMLInputElement | null>(null);

  const runPdfExport = async (
    fmt: 'docx' | 'xlsx' | 'pptx' | 'txt' | 'md' | 'html'
  ) => {
    if (!activeTab) return;
    setBusyFormat(fmt);
    const base = activeTab.name.replace(/\.pdf$/i, '');
    try {
      if (fmt === 'docx') {
        const out = await pdfToDocx(activeTab.bytes, base);
        downloadBytes(
          out,
          `${base}.docx`,
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        );
        onNotify('success', 'Exported Word (.docx)', `${base}.docx · ${formatBytes(out.byteLength)}`);
      } else if (fmt === 'xlsx') {
        const out = await pdfToXlsx(activeTab.bytes);
        downloadBytes(
          out,
          `${base}.xlsx`,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        onNotify('success', 'Exported Excel (.xlsx)', `${base}.xlsx · ${formatBytes(out.byteLength)}`);
      } else if (fmt === 'pptx') {
        const out = await pdfToPptx(activeTab.bytes, base, {
          runOcr: pptxRunOcr,
          ocrTextMode: pptxTextMode,
          ocrLanguage: 'eng+hin',
        });
        downloadBytes(
          out,
          `${base}.pptx`,
          'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        );
        onNotify('success', 'Exported PowerPoint (.pptx)', `${base}.pptx · ${formatBytes(out.byteLength)}`);
      } else if (fmt === 'txt') {
        const text = await pdfToPlainText(activeTab.bytes);
        downloadBlob(new Blob([text], {type: 'text/plain;charset=utf-8'}), `${base}.txt`);
        onNotify('success', 'Exported Plain Text (.txt)', `${base}.txt`);
      } else if (fmt === 'md') {
        const md = await pdfToMarkdown(activeTab.bytes);
        downloadBlob(new Blob([md], {type: 'text/markdown;charset=utf-8'}), `${base}.md`);
        onNotify('success', 'Exported Markdown (.md)', `${base}.md`);
      } else if (fmt === 'html') {
        const html = await pdfToHtml(activeTab.bytes, base);
        downloadBlob(new Blob([html], {type: 'text/html;charset=utf-8'}), `${base}.html`);
        onNotify('success', 'Exported HTML (.html)', `${base}.html`);
      }
    } catch (err) {
      onNotify(
        'error',
        `PDF → ${fmt.toUpperCase()} failed`,
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusyFormat(null);
    }
  };

  const handleOfficeFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setOfficeBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const {pdfBytes, kind} = await convertFileToPdf(file.name, bytes, {
        pageSize: defaultPageSize,
      });
      const outName = `${file.name.replace(/\.[^.]+$/, '')}.pdf`;
      setLastConvertedPdf({
        name: outName,
        bytes: pdfBytes,
        sourceName: file.name,
        sourceSize: bytes.byteLength,
      });
      onNotify(
        'success',
        `Converted ${kind.toUpperCase()} → PDF`,
        `${outName} · ${formatBytes(pdfBytes.byteLength)}`
      );
    } catch (err) {
      onNotify(
        'error',
        'Conversion failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setOfficeBusy(false);
    }
  };

  if (isFeatureLocked('office-convert')) {
    return <ProFeatureGateCard featureKey="office-convert" />;
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[#ECEEF2] dark:bg-[#0F141E]">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Honest Bidirectional Fidelity Disclosure */}
        <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#D93025] shrink-0 mt-0.5" />
          <div className="text-xs text-[#5A6578] dark:text-[#94A3B8] space-y-1 leading-relaxed">
            <div className="font-semibold text-[#141B29] dark:text-[#F1F5F9]">
              100% Local Offline Conversion · Honest Fidelity Limits
            </div>
            <p>
              <strong>PDF → Office:</strong> Reconstructs headings, paragraphs, X/Y table columns,
              and slides from real extracted PDF text geometry. Complex magazine multi-column
              layouts, vector charts, and merged table cells may simplify. For scanned image PDFs,
              run <strong>Offline OCR</strong> first.
            </p>
            <p>
              <strong>Office → PDF:</strong> Rebuilds clean paginated PDFs from semantic Office
              XML/HTML structure (with automatic Devanagari font embedding). It does{' '}
              <strong>not</strong> run Microsoft Office or LibreOffice—macros, pivot charts,
              SmartArt, floating text boxes, and proprietary font metrics are simplified or
              reflowed. Legacy binary <code className="font-mono">.doc</code> /{' '}
              <code className="font-mono">.ppt</code> files are skipped (save as{' '}
              <code className="font-mono">.docx</code> / <code className="font-mono">.pptx</code>{' '}
              first).
            </p>
          </div>
        </div>

        {subMode === 'pdf-to-office' ? (
          <div className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-5 h-5 text-[#D93025]" />
                <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                  Convert Active PDF to Office &amp; Text Formats
                </h2>
              </div>
              {activeTab && (
                <span className="text-xs font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                  {activeTab.name} · {activeTab.numPages} pages
                </span>
              )}
            </div>

            {!activeTab ? (
              <div className="rounded-md border border-dashed border-[#CBD5E1] dark:border-[#334155] p-8 text-center text-xs text-[#5A6578] dark:text-[#94A3B8]">
                Open a PDF tab first to convert it to Word, Excel, PowerPoint, Text, Markdown, or
                HTML.
              </div>
            ) : (
              <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  {
                    id: 'docx' as const,
                    label: 'PDF → Word (.docx)',
                    lib: 'docx · MIT',
                    desc: 'Reconstructs headings, paragraphs, page breaks & detected tables.',
                    icon: FileText,
                  },
                  {
                    id: 'xlsx' as const,
                    label: 'PDF → Excel (.xlsx)',
                    lib: 'xlsx · Apache-2.0',
                    desc: 'Clusters X/Y coordinates into multi-sheet spreadsheet columns.',
                    icon: FileSpreadsheet,
                  },
                  {
                    id: 'pptx' as const,
                    label: 'PDF → PowerPoint (.pptx)',
                    lib: 'pptxgenjs · MIT',
                    desc: 'Creates 16:9 slides with detected titles & structured text blocks.',
                    icon: Presentation,
                  },
                  {
                    id: 'txt' as const,
                    label: 'PDF → Plain Text (.txt)',
                    lib: 'pdfjs-dist · Apache-2.0',
                    desc: 'Clean reading-order text extraction with page headers.',
                    icon: FileText,
                  },
                  {
                    id: 'md' as const,
                    label: 'PDF → Markdown (.md)',
                    lib: 'pdfjs-dist · Apache-2.0',
                    desc: 'Structured headings, paragraphs, tables & page breaks.',
                    icon: FileCode2,
                  },
                  {
                    id: 'html' as const,
                    label: 'PDF → HTML (.html)',
                    lib: 'pdfjs-dist · Apache-2.0',
                    desc: 'Standalone escaped semantic HTML document.',
                    icon: FileCode2,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const loading = busyFormat === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={busyFormat !== null}
                      onClick={() => void runPdfExport(item.id)}
                      className="p-4 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#111827] text-left flex flex-col gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="w-4 h-4 text-[#D93025]" />
                        <span className="text-[10px] font-mono text-[#5A6578] dark:text-[#94A3B8]">
                          {item.lib}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                        {loading ? 'Converting…' : item.label}
                      </div>
                      <div className="text-[11px] text-[#5A6578] dark:text-[#94A3B8] leading-snug">
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pptxRunOcr}
                    onChange={(e) => setPptxRunOcr(e.target.checked)}
                    className="accent-[#D93025]"
                  />
                  <span>
                    <strong>Scanned PDF → PPTX:</strong> full-slide page image + offline OCR text
                  </span>
                </label>
                {pptxRunOcr && (
                  <select
                    value={pptxTextMode}
                    onChange={(e) => setPptxTextMode(e.target.value as 'notes' | 'overlay')}
                    className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-2 py-1 text-xs"
                  >
                    <option value="notes">Place OCR text in Speaker Notes</option>
                    <option value="overlay">Place OCR text as editable layer</option>
                  </select>
                )}
              </div>
              </>
            )}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Convert Office &amp; Document Files to PDF
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] mt-1">
                Supported offline formats:{' '}
                <span className="font-mono">
                  .docx · .xlsx · .xls · .csv · .ods · .pptx · .odt · .md · .html · .rtf · .txt
                </span>
              </p>
            </div>

            <input
              ref={officeInputRef}
              type="file"
              accept=".docx,.xlsx,.xls,.csv,.ods,.pptx,.odt,.md,.markdown,.html,.htm,.rtf,.txt"
              className="hidden"
              onChange={(e) => {
                void handleOfficeFileUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={officeBusy}
              onClick={() => officeInputRef.current?.click()}
              className="w-full py-8 px-4 rounded-lg border-2 border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#111827] flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {officeBusy ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#D93025]" />
              ) : (
                <Upload className="w-6 h-6 text-[#D93025]" />
              )}
              <span className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                {officeBusy
                  ? 'Parsing & building paginated PDF locally…'
                  : 'Select an Office, Spreadsheet, Presentation, or Document File'}
              </span>
              <span className="text-[11px] text-[#5A6578] dark:text-[#94A3B8]">
                Auto-detects format · Supports English &amp; Hindi Devanagari · Zero uploads
              </span>
            </button>

            {lastConvertedPdf && (
              <div className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                    {lastConvertedPdf.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#5A6578] dark:text-[#94A3B8]">
                    Source: {lastConvertedPdf.sourceName} ({formatBytes(lastConvertedPdf.sourceSize)}) →
                    PDF {formatBytes(lastConvertedPdf.bytes.byteLength)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onOpenPdfInNewTab(lastConvertedPdf.name, lastConvertedPdf.bytes)}
                    className="px-3 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Open in Reader</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onSaveToVault(
                        lastConvertedPdf.name,
                        lastConvertedPdf.bytes,
                        'converted',
                        'Office/Doc → PDF',
                        lastConvertedPdf.sourceName,
                        lastConvertedPdf.sourceSize
                      )
                    }
                    className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-xs font-medium flex items-center gap-1.5"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>Save to Vault</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBytes(lastConvertedPdf.bytes, lastConvertedPdf.name)}
                    className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] text-xs font-medium flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
