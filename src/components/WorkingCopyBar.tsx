import {
  AlertTriangle,
  BookOpen,
  Camera,
  ChevronDown,
  Copy,
  Download,
  FileDown,
  FileJson,
  FileText,
  History,
  Package,
  Cloud,
  ShieldCheck,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {
  StorageQuotaStatus,
  WorkingCopyRecord,
  WorkingCopyViewMode,
} from '../types/document';

interface WorkingCopyBarProps {
  viewMode: WorkingCopyViewMode;
  activeCopy: WorkingCopyRecord | null;
  copiesCount: number;
  lastSavedAt: number | null;
  storageStatus: StorageQuotaStatus | null;
  onChangeViewMode: (mode: WorkingCopyViewMode) => void;
  onOpenManager: (initialTab?: 'copies' | 'snapshots' | 'safety' | 'export') => void;
  onQuickSnapshot: () => void;
  onExportEditedPdf: () => void;
  onExportOriginalPdf: () => void;
  onExportNotebookPdf: () => void;
  onExportJsonBackup: () => void;
  onOpenStudyPack?: (tab?: 'export' | 'import' | 'offline') => void;
  autosaveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  onRetryAutosave?: () => void;
  syncStatusLabel?: string;
  syncConflictCount?: number;
  onOpenSyncSettings?: () => void;
}

export const WorkingCopyBar: React.FC<WorkingCopyBarProps> = ({
  viewMode,
  activeCopy,
  copiesCount,
  lastSavedAt,
  storageStatus,
  onChangeViewMode,
  onOpenManager,
  onQuickSnapshot,
  onExportEditedPdf,
  onExportOriginalPdf,
  onExportNotebookPdf,
  onExportJsonBackup,
  onOpenStudyPack,
  autosaveStatus = 'idle',
  onRetryAutosave,
  syncStatusLabel,
  syncConflictCount = 0,
  onOpenSyncSettings,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMenuPos, setExportMenuPos] = useState<{top: number; left: number}>({
    top: 112,
    left: 16,
  });
  const menuRef = useRef<HTMLDivElement | null>(null);
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);
  const exportMenuPortalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        exportMenuPortalRef.current?.contains(target)
      ) {
        return;
      }
      setExportOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [exportOpen]);

  const savedLabel =
    autosaveStatus === 'saving'
      ? 'Saving…'
      : autosaveStatus === 'error'
        ? 'Not saved, retry'
        : lastSavedAt
          ? `Saved at ${new Date(lastSavedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}`
          : 'Autosave ready';

  return (
    <div
      data-working-copy-bar="true"
      data-locked-top-bar="true"
      className="relative z-10 h-9 w-full max-w-full min-w-0 overflow-x-auto no-scrollbar bg-[#F8FAFC] dark:bg-[#111722] border-b border-[#E2E8F0] dark:border-[#243044] px-2.5 sm:px-3.5 flex items-center justify-between gap-2 text-xs shrink-0 select-none"
    >
      {/* Left: Original | My copy segmented toggle + active copy name */}
      <div className="flex items-center gap-2 min-w-0">
        <div
          className="flex items-center p-0.5 rounded-lg bg-[#E2E8F0]/70 dark:bg-[#1E293B]"
          role="group"
          aria-label="Document version view"
        >
          <button
            type="button"
            onClick={() => onChangeViewMode('original')}
            aria-pressed={viewMode === 'original'}
            className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'original'
                ? 'bg-white dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 shadow-xs'
                : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
            }`}
            title="View immutable read-only original PDF"
          >
            Original
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('copy')}
            aria-pressed={viewMode === 'copy'}
            className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'copy'
                ? 'bg-[#D93025] text-white shadow-xs'
                : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
            }`}
            title="Work on your local autosaved copy"
          >
            My copy
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenManager('copies')}
          className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors min-w-0 cursor-pointer"
          title="Manage working copies (duplicate, rename, delete)"
        >
          <Copy className="w-3 h-3 text-[#5A6578] dark:text-slate-400 shrink-0" />
          <span className="truncate max-w-[120px] sm:max-w-[180px]">
            {activeCopy?.name ?? 'My Copy'}
          </span>
          {copiesCount > 1 && (
            <span className="text-[10px] font-mono tabular-nums text-[#64748B] dark:text-slate-400 shrink-0">
              ({copiesCount})
            </span>
          )}
        </button>

        {/* Quiet unboxed status metadata (zero-pill discipline) */}
        <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400 whitespace-nowrap">
          <span aria-hidden="true">·</span>
          {viewMode === 'original' ? (
            <span>Read-only original</span>
          ) : autosaveStatus === 'error' && onRetryAutosave ? (
            <button
              type="button"
              onClick={onRetryAutosave}
              className="text-[#DC2626] font-medium hover:underline cursor-pointer"
            >
              {savedLabel}
            </button>
          ) : (
            <span>{savedLabel}</span>
          )}
          {storageStatus?.persisted && (
            <>
              <span aria-hidden="true">·</span>
              <ShieldCheck
                className="w-3 h-3 text-emerald-600 dark:text-emerald-400 inline"
                aria-label="Persistent local storage active"
              />
            </>
          )}
        </span>
      </div>

      {/* Right: Quota warning (if near limit), Snapshot, History, Export */}
      <div className="flex items-center gap-1 shrink-0">
        {storageStatus?.isNearLimit && (
          <button
            type="button"
            onClick={() => onOpenManager('export')}
            className={`h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
              storageStatus.isCritical
                ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
            }`}
            title="Local storage is getting full — open Storage & Backup"
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">
              Storage {Math.round(storageStatus.usageRatio * 100)}%
            </span>
          </button>
        )}

        {onOpenSyncSettings && (
          <button
            type="button"
            onClick={onOpenSyncSettings}
            className={`h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              syncConflictCount > 0
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
            title="Cross-device sync & encryption settings"
          >
            <Cloud className="w-3 h-3 shrink-0" />
            <span className="hidden md:inline">
              {syncConflictCount > 0
                ? `${syncConflictCount} conflict`
                : syncStatusLabel || 'Sync'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onQuickSnapshot}
          disabled={!activeCopy || viewMode === 'original'}
          className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
          title="Save a restore-point snapshot"
        >
          <Camera className="w-3 h-3 shrink-0" />
          <span className="hidden sm:inline">Snapshot</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenManager('snapshots')}
          disabled={!activeCopy}
          className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
          title="Version history & restore snapshots"
        >
          <History className="w-3 h-3 shrink-0" />
          <span className="hidden lg:inline">History</span>
        </button>

        {/* Export dropdown */}
        <div ref={menuRef} className="relative">
          <button
            ref={exportBtnRef}
            type="button"
            onClick={() => {
              if (!exportOpen && exportBtnRef.current) {
                const rect = exportBtnRef.current.getBoundingClientRect();
                const menuW = 224;
                setExportMenuPos({
                  top: Math.round(rect.bottom + 6),
                  left: Math.max(
                    8,
                    Math.min(
                      Math.round(rect.right - menuW),
                      window.innerWidth - menuW - 8
                    )
                  ),
                });
              }
              setExportOpen((v) => !v);
            }}
            aria-expanded={exportOpen}
            className="h-6 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            title="Export Edited PDF, Original PDF, Notebook PDF, or JSON Backup"
          >
            <Download className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">Export</span>
            <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
          </button>

          {exportOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={exportMenuPortalRef}
                style={{top: exportMenuPos.top, left: exportMenuPos.left}}
                className="fixed w-56 rounded-xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1.5 z-[90] space-y-0.5"
              >
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportEditedPdf();
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                <span>Edited PDF (with changes)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportOriginalPdf();
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>Original PDF (untouched)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportNotebookPdf();
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>Notebook-styled PDF</span>
              </button>
              <div className="my-1 border-t border-[#E2E8F0] dark:border-[#243044]" />
              {onOpenStudyPack && (
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    onOpenStudyPack('export');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                  <span>Study Pack (.folio)…</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportJsonBackup();
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#141B29] dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>JSON Backup (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onOpenManager('export');
                }}
                className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>Restore Backup &amp; Storage…</span>
              </button>
              </div>,
              document.body
            )}
        </div>
      </div>
    </div>
  );
};
