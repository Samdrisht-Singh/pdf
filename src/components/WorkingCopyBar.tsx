import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Copy,
  FileDown,
  FileJson,
  FileText,
  History,
  Layers,
  Package,
  ShieldCheck,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {clampPopoverPosition, useViewportChange} from '../utils/viewportPopover';
import type {
  StorageQuotaStatus,
  WorkingCopyRecord,
  WorkingCopyViewMode,
} from '../types/document';
import type {CopyBarItemId} from '../engines/topBarPrefsEngine';

const DEFAULT_COPY_BAR_ORDER: CopyBarItemId[] = [
  'original',
  'myCopy',
  'savedStatus',
  'copyMenu',
];

interface WorkingCopyBarProps {
  variant?: 'bar' | 'inline';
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
  onFlattenPdf?: () => void;
  onExportJsonBackup: () => void;
  onOpenStudyPack?: (tab?: 'export' | 'import' | 'offline') => void;
  autosaveStatus?: 'idle' | 'saving' | 'saved' | 'error';
  onRetryAutosave?: () => void;
  syncStatusLabel?: string;
  syncConflictCount?: number;
  onOpenSyncSettings?: () => void;
  order?: CopyBarItemId[];
  hiddenIds?: ReadonlySet<CopyBarItemId>;
}

export const WorkingCopyBar: React.FC<WorkingCopyBarProps> = ({
  variant = 'inline',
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
  onFlattenPdf,
  onExportJsonBackup,
  onOpenStudyPack,
  autosaveStatus = 'idle',
  onRetryAutosave,
  syncStatusLabel,
  syncConflictCount = 0,
  onOpenSyncSettings,
  order = DEFAULT_COPY_BAR_ORDER,
  hiddenIds,
}) => {
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const {isMounted: renderCopyMenu, isExiting: copyMenuExiting} = useAnimatedPresence(
    copyMenuOpen,
    {exitDurationMs: 110, enterDurationMs: 140}
  );
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({
    top: 42,
    left: 16,
    maxHeight: 420,
  });
  const menuRef = useRef<HTMLDivElement | null>(null);
  const copyBtnRef = useRef<HTMLButtonElement | null>(null);
  const copyMenuPortalRef = useRef<HTMLDivElement | null>(null);

  const updateMenuPosition = useCallback(() => {
    const rect = copyBtnRef.current?.getBoundingClientRect();
    const p = clampPopoverPosition({
      anchorRect: rect ?? null,
      popoverWidth: 244,
      estimatedHeight: 380,
      margin: 8,
      gap: 6,
      bottomReserve: 12,
      align: 'end',
      maxHeightCap: 520,
    });
    setMenuPos({top: p.top, left: p.left, maxHeight: p.maxHeight});
  }, []);

  useViewportChange(copyMenuOpen, updateMenuPosition);

  useEffect(() => {
    if (!copyMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current?.contains(target) ||
        copyMenuPortalRef.current?.contains(target)
      ) {
        return;
      }
      setCopyMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCopyMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [copyMenuOpen]);

  const isInline = variant === 'inline';
  const savedTooltip = lastSavedAt
    ? `Saved locally at ${new Date(lastSavedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    : 'Saved locally in IndexedDB';

  const statusNode =
    viewMode === 'original' ? (
      <span
        className={`text-[11px] whitespace-nowrap ${
          isInline ? 'text-slate-300' : 'text-[#64748B] dark:text-slate-400'
        }`}
        title="Viewing untouched original PDF (read-only)"
      >
        Read-only
      </span>
    ) : autosaveStatus === 'saving' ? (
      <span
        className={`text-[11px] font-medium whitespace-nowrap ${
          isInline
            ? 'text-amber-300'
            : 'text-amber-600 dark:text-amber-400'
        }`}
        title="Saving edits to local working copy…"
      >
        Saving…
      </span>
    ) : autosaveStatus === 'error' ? (
      <button
        type="button"
        onClick={onRetryAutosave}
        className={`text-[11px] font-semibold hover:underline cursor-pointer whitespace-nowrap ${
          isInline ? 'text-red-300' : 'text-[#DC2626]'
        }`}
        title="Local save failed — click to retry"
      >
        Not saved, retry
      </button>
    ) : (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
          isInline
            ? 'text-emerald-400'
            : 'text-emerald-600 dark:text-emerald-400'
        }`}
        title={savedTooltip}
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>Saved</span>
      </span>
    );

  const wrapperClass = isInline
    ? 'relative z-10 flex items-center gap-1.5 shrink-0 select-none text-xs'
    : 'relative z-10 h-9 w-full max-w-full min-w-0 overflow-x-auto no-scrollbar bg-[#F8FAFC] dark:bg-[#111722] border-b border-[#E2E8F0] dark:border-[#243044] px-2.5 sm:px-3.5 flex items-center justify-between gap-2 text-xs shrink-0 select-none';

  const visibleOrder = order.filter((id) => !hiddenIds?.has(id));
  if (visibleOrder.length === 0) return null;

  const isModeSegmented = (id: CopyBarItemId) => id === 'original' || id === 'myCopy';
  const renderedBlocks: React.ReactNode[] = [];

  for (let i = 0; i < visibleOrder.length; i++) {
    const id = visibleOrder[i];
    if (isModeSegmented(id)) {
      const segItems: CopyBarItemId[] = [];
      while (i < visibleOrder.length && isModeSegmented(visibleOrder[i])) {
        segItems.push(visibleOrder[i]);
        i++;
      }
      i--;
      renderedBlocks.push(
        <div
          key={`seg-${segItems.join('-')}`}
          className={`flex items-center p-0.5 rounded-md ${
            isInline
              ? 'bg-white/10'
              : 'bg-[#E2E8F0]/70 dark:bg-[#1E293B]'
          }`}
          role="group"
          aria-label="Document version view"
        >
          {segItems.map((segId) =>
            segId === 'original' ? (
              <button
                key="original"
                type="button"
                onClick={() => onChangeViewMode('original')}
                aria-pressed={viewMode === 'original'}
                className={`h-5 px-2 rounded text-[11px] font-medium ff-btn-press ff-focus-ring whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'original'
                    ? isInline
                      ? 'bg-white text-[#141B29] shadow-xs'
                      : 'bg-white dark:bg-[#0F141E] text-[#141B29] dark:text-slate-100 shadow-xs'
                    : isInline
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
                }`}
                title="View immutable read-only original copy"
              >
                Original copy
              </button>
            ) : (
              <button
                key="myCopy"
                type="button"
                onClick={() => onChangeViewMode('copy')}
                aria-pressed={viewMode === 'copy'}
                className={`h-5 px-2 rounded text-[11px] font-medium ff-btn-press ff-focus-ring whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'copy'
                    ? 'bg-[#D93025] text-white shadow-xs'
                    : isInline
                      ? 'text-slate-300 hover:text-white'
                      : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
                }`}
                title="Work on your autosaved local copy"
              >
                My copy
              </button>
            )
          )}
        </div>
      );
      continue;
    }

    if (id === 'savedStatus') {
      renderedBlocks.push(
        <div key="savedStatus" className="hidden sm:flex items-center shrink-0">
          {statusNode}
        </div>
      );
      continue;
    }

    if (id === 'copyMenu') {
      renderedBlocks.push(
        <div key="copyMenu" ref={menuRef} className="relative shrink-0">
          <button
            ref={copyBtnRef}
            type="button"
            onClick={() => {
              if (!copyMenuOpen && copyBtnRef.current) {
                updateMenuPosition();
              }
              setCopyMenuOpen((v) => !v);
            }}
            aria-expanded={copyMenuOpen}
            className={`h-6 px-2 rounded inline-flex items-center gap-1 text-[11px] font-medium ff-btn-press ff-focus-ring whitespace-nowrap cursor-pointer ${
              isInline
                ? 'text-slate-200 hover:bg-white/10 hover:text-white'
                : 'text-[#141B29] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
            title={`Copy & export options (${activeCopy?.name ?? 'My copy'})`}
          >
            <Copy className="w-3 h-3 shrink-0" />
            <span>Copy</span>
            {(storageStatus?.isNearLimit || syncConflictCount > 0) && (
              <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
            )}
            <ChevronDown className="w-3 h-3 opacity-75 shrink-0 ff-chevron-rotate" />
          </button>

        {renderCopyMenu &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={copyMenuPortalRef}
              style={{
                top: menuPos.top,
                left: menuPos.left,
                maxHeight: menuPos.maxHeight,
              }}
              className={`fixed w-60 max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1.5 z-[90] space-y-0.5 text-[#141B29] dark:text-slate-100 ${
                copyMenuExiting ? 'ff-popover-exit pointer-events-none' : 'ff-popover-enter'
              }`}
            >
              <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] text-[#64748B] dark:text-slate-400">
                <span className="truncate font-semibold text-[#141B29] dark:text-slate-200">
                  {activeCopy?.name ?? 'My copy'}
                </span>
                <span className="shrink-0 flex items-center gap-1 font-mono">
                  {copiesCount > 1 && <span>({copiesCount})</span>}
                  {storageStatus?.persisted && (
                    <ShieldCheck
                      className="w-3 h-3 text-emerald-600 dark:text-emerald-400"
                      aria-label="Persistent local storage active"
                    />
                  )}
                </span>
              </div>

              {storageStatus?.isNearLimit && (
                <button
                  type="button"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    onOpenManager('export');
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2 cursor-pointer ${
                    storageStatus.isCritical
                      ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Storage {Math.round(storageStatus.usageRatio * 100)}% full
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setCopyMenuOpen(false);
                  onOpenManager('copies');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                  <span>Manage Working Copies…</span>
                </span>
                {copiesCount > 1 && (
                  <span className="text-[10px] font-mono text-[#64748B]">
                    {copiesCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                disabled={!activeCopy || viewMode === 'original'}
                onClick={() => {
                  setCopyMenuOpen(false);
                  onQuickSnapshot();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>Save Snapshot</span>
              </button>

              <button
                type="button"
                disabled={!activeCopy}
                onClick={() => {
                  setCopyMenuOpen(false);
                  onOpenManager('snapshots');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 flex items-center gap-2 cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>Snapshots &amp; Restore…</span>
              </button>

              {onOpenSyncSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    onOpenSyncSettings();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Cloud className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                    <span>Sync &amp; Encryption…</span>
                  </span>
                  <span
                    className={`text-[10px] ${
                      syncConflictCount > 0
                        ? 'text-amber-600 font-semibold'
                        : 'text-[#64748B] dark:text-slate-400'
                    }`}
                  >
                    {syncConflictCount > 0
                      ? `${syncConflictCount} conflict`
                      : syncStatusLabel || 'Local'}
                  </span>
                </button>
              )}

              <div className="my-1 border-t border-[#E2E8F0] dark:border-[#243044]" />
              <div className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Export &amp; Backup
              </div>

              <button
                type="button"
                onClick={() => {
                  setCopyMenuOpen(false);
                  onExportEditedPdf();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                <span>Edited PDF (with changes)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCopyMenuOpen(false);
                  onExportOriginalPdf();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>Original PDF (untouched)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCopyMenuOpen(false);
                  onExportNotebookPdf();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>Notebook-styled PDF</span>
              </button>
              {onFlattenPdf && (
                <button
                  type="button"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    onFlattenPdf();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-2 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span>Flatten PDF…</span>
                </button>
              )}
              {onOpenStudyPack && (
                <button
                  type="button"
                  onClick={() => {
                    setCopyMenuOpen(false);
                    onOpenStudyPack('export');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                  <span>Study Pack (.folio)…</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCopyMenuOpen(false);
                  onExportJsonBackup();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-[#5A6578] dark:text-slate-400 shrink-0" />
                <span>JSON Backup (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCopyMenuOpen(false);
                  onOpenManager('export');
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>Restore Backup &amp; Storage…</span>
              </button>
            </div>,
            document.body
          )}
        </div>
      );
    }
  }

  return (
    <div data-working-copy-bar="true" className={wrapperClass}>
      {renderedBlocks}
    </div>
  );
};
