import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileArchive,
  FileText,
  Package,
  ShieldCheck,
  Upload,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  DEFAULT_ATTRIBUTION_TEXT,
  inspectStudyPackFolio,
  type InspectStudyPackResult,
  type StudyPackCounts,
} from '../engines/studyPackEngine';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import type {StorageQuotaStatus} from '../types/document';
import {formatBytes} from '../utils/download';
import {PWAInstallButton} from './PWAInstallButton';

export type StudyPackModalTab = 'export' | 'import' | 'offline';

interface StudyPackModalProps {
  open: boolean;
  initialTab?: StudyPackModalTab;
  hasActiveDoc: boolean;
  activeDocName: string;
  activeDocPages: number;
  activeDocSizeBytes: number;
  activeDocHash: string;
  activeCounts: StudyPackCounts;
  includeExportAttribution: boolean;
  storageStatus: StorageQuotaStatus | null;
  pendingImportFile?: File | null;
  onConsumePendingImportFile?: () => void;
  onToggleExportAttribution: (enabled: boolean) => void;
  onExportStudyPack: (opts: {
    packTitle: string;
    author: string;
    description: string;
    includePdf: boolean;
    includeAttribution: boolean;
  }) => Promise<void>;
  onImportStudyPack: (
    parsed: Extract<InspectStudyPackResult, {valid: true}>,
    applyMode: 'auto' | 'active-doc'
  ) => Promise<void>;
  onRequestPersistentStorage: () => Promise<void>;
  onClose: () => void;
}

export const StudyPackModal: React.FC<StudyPackModalProps> = ({
  open,
  initialTab = 'export',
  hasActiveDoc,
  activeDocName,
  activeDocPages,
  activeDocSizeBytes,
  activeDocHash,
  activeCounts,
  includeExportAttribution,
  storageStatus,
  pendingImportFile,
  onConsumePendingImportFile,
  onToggleExportAttribution,
  onExportStudyPack,
  onImportStudyPack,
  onRequestPersistentStorage,
  onClose,
}) => {
  const isOnline = useOnlineStatus();
  const [tab, setTab] = useState<StudyPackModalTab>(
    hasActiveDoc ? initialTab : initialTab === 'export' ? 'import' : initialTab
  );

  // Export form state
  const [packTitle, setPackTitle] = useState(
    activeDocName.replace(/\.pdf$/i, '') || 'Study Pack'
  );
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [includePdf, setIncludePdf] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Import state
  const [inspecting, setInspecting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [inspected, setInspected] = useState<InspectStudyPackResult | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [dropActive, setDropActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Service worker readiness check
  const [swReady, setSwReady] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setTab(
      pendingImportFile
        ? 'import'
        : hasActiveDoc
          ? initialTab
          : initialTab === 'export'
            ? 'import'
            : initialTab
    );
    setPackTitle(activeDocName.replace(/\.pdf$/i, '') || 'Study Pack');
  }, [open, initialTab, hasActiveDoc, activeDocName, pendingImportFile]);

  useEffect(() => {
    if (!open || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    let cancelled = false;
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!cancelled) {
          setSwReady(Boolean(reg?.active || navigator.serviceWorker.controller));
        }
      })
      .catch(() => {
        if (!cancelled) setSwReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleInspectFile = async (file: File) => {
    setInspecting(true);
    setSelectedFileName(file.name);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await inspectStudyPackFolio(bytes);
      setInspected(result);
    } catch {
      setInspected({
        valid: false,
        error: 'Could not read the selected file.',
      });
    } finally {
      setInspecting(false);
    }
  };

  useEffect(() => {
    if (open && pendingImportFile) {
      void handleInspectFile(pendingImportFile);
      onConsumePendingImportFile?.();
    }
  }, [open, pendingImportFile, onConsumePendingImportFile]);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const handleExportSubmit = async () => {
    if (!hasActiveDoc || exporting) return;
    setExporting(true);
    try {
      await onExportStudyPack({
        packTitle,
        author,
        description,
        includePdf,
        includeAttribution: includeExportAttribution,
      });
    } finally {
      setExporting(false);
    }
  };

  const handleConfirmImport = async (applyMode: 'auto' | 'active-doc') => {
    if (!inspected || !inspected.valid || importing) return;
    setImporting(true);
    try {
      await onImportStudyPack(inspected, applyMode);
      setInspected(null);
      setSelectedFileName('');
      onClose();
    } finally {
      setImporting(false);
    }
  };

  const totalPackItems =
    activeCounts.annotations +
    activeCounts.stylusStrokes +
    activeCounts.notes +
    activeCounts.templateInstances +
    activeCounts.occlusionMasks +
    activeCounts.doubts +
    activeCounts.snips;

  const hashMatchesActive =
    Boolean(
      inspected &&
        inspected.valid &&
        activeDocHash &&
        inspected.manifest.contentHash &&
        inspected.manifest.contentHash === activeDocHash
    );

  return (
    <div
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-3 sm:p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Study Packs and Offline PWA"
        className={`w-full max-w-2xl max-h-[90vh] rounded-2xl bg-white dark:bg-[#141B29] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl flex flex-col overflow-hidden text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#D93025]/10 text-[#D93025] flex items-center justify-center shrink-0">
              <Package className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold truncate"
                style={{fontFamily: 'var(--font-display)'}}
              >
                Study Packs (.folio) &amp; Offline App
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                Share compressed offline study bundles with classmates — zero servers, ₹0 forever
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Study Packs modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('export')}
            disabled={!hasActiveDoc}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              tab === 'export'
                ? 'border-[#D93025] text-[#D93025]'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
            }`}
          >
            Export .folio Pack
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'import'
                ? 'border-[#D93025] text-[#D93025]'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
            }`}
          >
            Import .folio Pack
          </button>
          <button
            type="button"
            onClick={() => setTab('offline')}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'offline'
                ? 'border-[#D93025] text-[#D93025]'
                : 'border-transparent text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
            }`}
          >
            Offline App &amp; Exports
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'export' && (
            <>
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#0F1522] border border-[#E2E8F0] dark:border-[#243044] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                    <span className="truncate">{activeDocName}</span>
                  </span>
                  <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
                    {activeDocPages}p · {formatBytes(activeDocSizeBytes)}
                  </span>
                </div>

                {/* Inventory summary */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1 text-center">
                  {[
                    {label: 'Annotations', val: activeCounts.annotations},
                    {label: 'Ink strokes', val: activeCounts.stylusStrokes},
                    {label: 'Notes/Cues', val: activeCounts.notes},
                    {label: 'Templates', val: activeCounts.templateInstances},
                    {label: 'Occlusions', val: activeCounts.occlusionMasks},
                    {label: 'Snips', val: activeCounts.snips},
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg bg-white dark:bg-[#161F30] border border-[#E2E8F0] dark:border-[#243044] py-1.5 px-1"
                    >
                      <div className="text-sm font-semibold font-mono tabular-nums">
                        {item.val}
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                    Study Pack Title
                  </span>
                  <input
                    type="text"
                    value={packTitle}
                    onChange={(e) => setPackTitle(e.target.value)}
                    placeholder="e.g. Organic Chemistry Ch. 4 Revision"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0F1522] border border-[#CBD5E1] dark:border-[#2C3A52] text-xs focus:outline-none focus:ring-2 focus:ring-[#D93025]/40"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                    Author / Class (optional)
                  </span>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="e.g. Ananya · Sem 4"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0F1522] border border-[#CBD5E1] dark:border-[#2C3A52] text-xs focus:outline-none focus:ring-2 focus:ring-[#D93025]/40"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
                  Note for recipients (optional)
                </span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Includes Cornell cues, formula occlusions & labelled diagrams"
                  className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0F1522] border border-[#CBD5E1] dark:border-[#2C3A52] text-xs focus:outline-none focus:ring-2 focus:ring-[#D93025]/40"
                />
              </label>

              {/* Packaging toggles */}
              <div className="space-y-2.5 rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includePdf}
                    onChange={(e) => setIncludePdf(e.target.checked)}
                    className="mt-0.5 accent-[#D93025]"
                  />
                  <div className="text-xs">
                    <div className="font-medium">
                      Bundle PDF inside .folio pack (recommended for instant open)
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      {includePdf
                        ? `Compressed self-contained pack (~${formatBytes(activeDocSizeBytes)} + notes).`
                        : 'Lightweight notes-only pack (<100 KB). Automatically matches recipients’ own copy of this PDF via SHA-256.'}
                    </div>
                  </div>
                </label>

                <div className="border-t border-[#E2E8F0] dark:border-[#243044]" />

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeExportAttribution}
                    onChange={(e) => onToggleExportAttribution(e.target.checked)}
                    className="mt-0.5 accent-[#D93025]"
                  />
                  <div className="text-xs">
                    <div className="font-medium">
                      Optional subtle attribution footer on exports
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Off by default. When enabled, adds a quiet &ldquo;{DEFAULT_ATTRIBUTION_TEXT}&rdquo; footer to exported PDFs and study packs.
                    </div>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                  {totalPackItems} study item{totalPackItems === 1 ? '' : 's'} ready to compress
                </span>
                <button
                  type="button"
                  disabled={!hasActiveDoc || exporting}
                  onClick={() => void handleExportSubmit()}
                  className="h-9 px-4 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exporting ? 'Compressing .folio…' : 'Download .folio Study Pack'}</span>
                </button>
              </div>
            </>
          )}

          {tab === 'import' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".folio,.zip,application/zip,application/octet-stream"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleInspectFile(f);
                  e.target.value = '';
                }}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDropActive(true);
                }}
                onDragLeave={() => setDropActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleInspectFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
                  dropActive
                    ? 'border-[#D93025] bg-[#D93025]/5'
                    : 'border-[#CBD5E1] dark:border-[#2C3A52] hover:border-[#D93025]/60 bg-[#F8FAFC] dark:bg-[#0F1522]'
                }`}
              >
                <FileArchive className="w-8 h-8 mx-auto text-[#D93025] mb-2" />
                <div className="text-xs font-semibold">
                  {inspecting
                    ? 'Inspecting study pack…'
                    : selectedFileName || 'Drop a .folio Study Pack here or click to choose'}
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1">
                  100% local &amp; offline — preview contents before importing into your workspace
                </p>
              </div>

              {inspected && !inspected.valid && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Invalid Study Pack</div>
                    <div className="mt-0.5">{inspected.error}</div>
                  </div>
                </div>
              )}

              {inspected && inspected.valid && (
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F1522] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">{inspected.manifest.packTitle}</span>
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                        {inspected.manifest.docName} · {inspected.manifest.numPages} pages ·{' '}
                        {formatBytes(inspected.sizeBytes)}
                        {inspected.manifest.author ? ` · by ${inspected.manifest.author}` : ''}
                      </div>
                      {inspected.manifest.description && (
                        <p className="text-xs text-[#475569] dark:text-slate-300 mt-1.5">
                          {inspected.manifest.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                    {[
                      {label: 'Annotations', val: inspected.manifest.counts.annotations},
                      {label: 'Ink strokes', val: inspected.manifest.counts.stylusStrokes},
                      {label: 'Notes/Cues', val: inspected.manifest.counts.notes},
                      {label: 'Templates', val: inspected.manifest.counts.templateInstances},
                      {label: 'Occlusions', val: inspected.manifest.counts.occlusionMasks},
                      {label: 'Snips', val: inspected.manifest.counts.snips},
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-lg bg-white dark:bg-[#161F30] border border-[#E2E8F0] dark:border-[#243044] py-1.5 px-1"
                      >
                        <div className="text-sm font-semibold font-mono tabular-nums">
                          {item.val}
                        </div>
                        <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="text-[11px] text-[#475569] dark:text-slate-300">
                    {inspected.manifest.includesPdf ? (
                      <span>
                        Includes embedded PDF — will open as a fresh Working Copy with all notes,
                        highlights, ink, templates, and occlusion cards intact.
                      </span>
                    ) : hashMatchesActive ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        Notes-only pack matches your currently open PDF (exact SHA-256 match).
                      </span>
                    ) : (
                      <span>
                        Notes-only pack (no PDF embedded). Matches saved originals by SHA-256, or
                        can be applied directly to your currently open PDF.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {!inspected.manifest.includesPdf && hasActiveDoc && !hashMatchesActive && (
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => void handleConfirmImport('active-doc')}
                        className="h-9 px-3.5 rounded-lg border border-[#CBD5E1] dark:border-[#2C3A52] text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-45"
                      >
                        Apply to Active PDF
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={importing || (!inspected.manifest.includesPdf && !hasActiveDoc && !inspected.manifest.contentHash)}
                      onClick={() => void handleConfirmImport('auto')}
                      className="h-9 px-4 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {importing
                          ? 'Importing…'
                          : inspected.manifest.includesPdf
                            ? 'Open Study Pack'
                            : 'Import Study Pack'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'offline' && (
            <div className="space-y-3.5">
              {/* Offline & Service Worker Readiness */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F1522] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    {isOnline ? (
                      <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    )}
                    <span>
                      {isOnline
                        ? 'Online — Offline Cache Active'
                        : 'Offline / Airplane Mode — Full Studio Available'}
                    </span>
                  </div>
                  <PWAInstallButton compact />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg bg-white dark:bg-[#161F30] border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-1">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Offline Service Worker
                    </div>
                    <div className="font-medium flex items-center gap-1.5">
                      <ShieldCheck
                        className={`w-3.5 h-3.5 ${
                          swReady ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      />
                      <span>
                        {swReady ? 'Cached for offline reloads' : 'Registering offline cache'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg bg-white dark:bg-[#161F30] border border-[#E2E8F0] dark:border-[#243044] p-3 space-y-1">
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Persistent IndexedDB Storage
                    </div>
                    <div className="font-medium flex items-center justify-between gap-2">
                      <span>
                        {storageStatus?.persisted ? 'Protected' : 'Standard browser quota'}
                      </span>
                      {!storageStatus?.persisted && (
                        <button
                          type="button"
                          onClick={() => void onRequestPersistentStorage()}
                          className="text-[11px] text-[#D93025] hover:underline cursor-pointer"
                        >
                          Protect
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                  All PDF rendering, OCR (English &amp; Hindi), Devanagari/serif/handwriting fonts,
                  audio ambience, working copies, and .folio packs run 100% locally on your device
                  with zero external API calls.
                </p>
              </div>

              {/* Optional Export Attribution Setting */}
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] p-4">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeExportAttribution}
                    onChange={(e) => onToggleExportAttribution(e.target.checked)}
                    className="mt-0.5 accent-[#D93025]"
                  />
                  <div className="text-xs space-y-0.5">
                    <div className="font-medium">
                      Add subtle attribution footer to exported PDFs &amp; Study Packs
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Completely optional (default off). Places a quiet 7.5pt &ldquo;
                      {DEFAULT_ATTRIBUTION_TEXT}&rdquo; line at the bottom margin of Edited PDFs,
                      Notebook PDFs, Cheat Sheets, and .folio packs.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
