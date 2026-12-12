import {
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  Copy,
  Edit3,
  FileDown,
  FileJson,
  FileText,
  HardDrive,
  History,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import React, {useRef, useState} from 'react';
import type {
  StorageQuotaStatus,
  WorkingCopyRecord,
  WorkingCopySnapshot,
} from '../types/document';
import {formatBytes} from '../utils/download';

interface WorkingCopyModalProps {
  initialTab: 'copies' | 'snapshots' | 'export';
  fileName: string;
  contentHash: string;
  activeCopyId: string | null;
  copies: WorkingCopyRecord[];
  snapshots: WorkingCopySnapshot[];
  storageStatus: StorageQuotaStatus | null;
  onClose: () => void;
  onSwitchCopy: (copyId: string) => void;
  onCreateCleanCopy: (name: string) => void;
  onDuplicateCopy: (copyId: string) => void;
  onRenameCopy: (copyId: string, newName: string) => void;
  onDeleteCopy: (copyId: string) => void;
  onCreateSnapshot: (label: string) => void;
  onRestoreSnapshot: (snapshotId: string) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onExportEditedPdf: () => void;
  onExportOriginalPdf: () => void;
  onExportNotebookPdf: () => void;
  onExportJsonBackup: (allDocs: boolean) => void;
  onImportJsonBackup: (file: File) => void;
  onRequestPersist: () => void;
}

export const WorkingCopyModal: React.FC<WorkingCopyModalProps> = ({
  initialTab,
  fileName,
  contentHash,
  activeCopyId,
  copies,
  snapshots,
  storageStatus,
  onClose,
  onSwitchCopy,
  onCreateCleanCopy,
  onDuplicateCopy,
  onRenameCopy,
  onDeleteCopy,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onExportEditedPdf,
  onExportOriginalPdf,
  onExportNotebookPdf,
  onExportJsonBackup,
  onImportJsonBackup,
  onRequestPersist,
}) => {
  const [tab, setTab] = useState<'copies' | 'snapshots' | 'export'>(initialTab);
  const [newCopyName, setNewCopyName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const shortHash = contentHash ? contentHash.slice(0, 12) : '—';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Working Copies and Version History"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden text-[#141B29] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-[#243044] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold truncate">
              Working Copies &amp; Persistence
            </h2>
            <p className="text-xs text-[#5A6578] dark:text-slate-400 mt-0.5 truncate">
              {fileName} · SHA-256 {shortHash} · Original stays untouched
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[#E2E8F0] dark:border-[#243044]">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            {(
              [
                {id: 'copies', label: `Copies (${copies.length})`, icon: Copy},
                {
                  id: 'snapshots',
                  label: `Snapshots (${snapshots.length})`,
                  icon: History,
                },
                {id: 'export', label: 'Export & Storage', icon: HardDrive},
              ] as const
            ).map(({id, label, icon: Icon}) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tab === id
                    ? 'bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 shadow-xs'
                    : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'copies' && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onCreateCleanCopy(newCopyName.trim());
                  setNewCopyName('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newCopyName}
                  onChange={(e) => setNewCopyName(e.target.value)}
                  placeholder="New clean copy name (e.g. Exam Revision)…"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs focus:outline-none focus:border-[#D93025]"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Copy</span>
                </button>
              </form>

              <div className="divide-y divide-[#E2E8F0] dark:divide-[#243044] border border-[#E2E8F0] dark:border-[#243044] rounded-xl overflow-hidden">
                {copies.map((c) => {
                  const isActive = c.id === activeCopyId;
                  const isRenaming = renamingId === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`p-3 flex items-center justify-between gap-3 ${
                        isActive
                          ? 'bg-[#D93025]/[0.05] dark:bg-[#D93025]/[0.12]'
                          : 'bg-white dark:bg-[#151C28]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (renameDraft.trim()) {
                                onRenameCopy(c.id, renameDraft.trim());
                              }
                              setRenamingId(null);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              autoFocus
                              className="flex-1 h-7 px-2 rounded border border-[#D93025] bg-white dark:bg-[#0F141E] text-xs"
                            />
                            <button
                              type="submit"
                              className="h-7 px-2 rounded bg-[#D93025] text-white text-xs cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSwitchCopy(c.id)}
                            className="text-left w-full cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold truncate">
                                {c.name}
                              </span>
                              {isActive && (
                                <span className="text-[11px] font-medium text-[#D93025]">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#5A6578] dark:text-slate-400 mt-0.5 tabular-nums">
                              {c.annotations.length} markups ·{' '}
                              {c.stylusStrokes.length} ink strokes · Updated{' '}
                              {new Date(c.updatedAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </button>
                        )}
                      </div>

                      {!isRenaming && (
                        <div className="flex items-center gap-1 shrink-0">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => onSwitchCopy(c.id)}
                              className="h-7 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer"
                            >
                              Open
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDuplicateCopy(c.id)}
                            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Duplicate copy"
                            aria-label={`Duplicate ${c.name}`}
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(c.id);
                              setRenameDraft(c.name);
                            }}
                            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Rename copy"
                            aria-label={`Rename ${c.name}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCopy(c.id)}
                            disabled={copies.length <= 1}
                            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-30 cursor-pointer"
                            title={
                              copies.length <= 1
                                ? 'Create another copy before deleting the last one'
                                : 'Delete copy'
                            }
                            aria-label={`Delete ${c.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'snapshots' && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onCreateSnapshot(snapshotLabel.trim());
                  setSnapshotLabel('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="Snapshot label (e.g. Before Chapter 3 notes)…"
                  className="flex-1 h-9 px-3 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-xs focus:outline-none focus:border-[#D93025]"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Save Snapshot</span>
                </button>
              </form>

              {snapshots.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#5A6578] dark:text-slate-400">
                  No snapshots yet for this copy. Save a snapshot anytime to
                  create a restore point.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#243044] border border-[#E2E8F0] dark:border-[#243044] rounded-xl overflow-hidden">
                  {snapshots.map((s) => (
                    <div
                      key={s.id}
                      className="p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {s.label}
                        </div>
                        <div className="text-[11px] text-[#5A6578] dark:text-slate-400 mt-0.5 tabular-nums">
                          {new Date(s.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {s.annotationCount} markups · {s.strokeCount} ink ·{' '}
                          {s.noteCount} notes
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onRestoreSnapshot(s.id)}
                          className="h-7 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSnapshot(s.id)}
                          className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[#5A6578] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                          title="Delete snapshot"
                          aria-label={`Delete snapshot ${s.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'export' && (
            <div className="space-y-5">
              {/* PDF Export Actions */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold">Export PDF</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={onExportEditedPdf}
                    className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#243044] hover:border-[#D93025]/50 text-left space-y-1 transition-colors cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-[#D93025]" />
                    <div className="text-xs font-semibold">Edited PDF</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Bakes markups, text edits &amp; ink via pdf-lib
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onExportOriginalPdf}
                    className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#243044] hover:border-slate-400 text-left space-y-1 transition-colors cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#5A6578] dark:text-slate-300" />
                    <div className="text-xs font-semibold">Original PDF</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Exact untouched uploaded file
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onExportNotebookPdf}
                    className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#243044] hover:border-slate-400 text-left space-y-1 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[#5A6578] dark:text-slate-300" />
                    <div className="text-xs font-semibold">Notebook PDF</div>
                    <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
                      Ruled register layout with notes &amp; ink
                    </div>
                  </button>
                </div>
              </div>

              {/* JSON Backup & Restore */}
              <div className="space-y-2 pt-3 border-t border-[#E2E8F0] dark:border-[#243044]">
                <h3 className="text-xs font-semibold">
                  Local JSON Backup &amp; Restore
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onExportJsonBackup(false)}
                    className="h-9 px-3 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>Backup This PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportJsonBackup(true)}
                    className="h-9 px-3 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5" />
                    <span>Backup All Copies</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="h-9 px-3 rounded-lg bg-[#141B29] dark:bg-slate-200 text-white dark:text-[#141B29] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore JSON Backup</span>
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportJsonBackup(f);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {/* Browser Persistent Storage & Quota Warning */}
              <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0] dark:border-[#243044]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold">
                    Offline IndexedDB Storage
                  </h3>
                  {storageStatus?.persisted ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      <span>Persistent storage enabled</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onRequestPersist}
                      className="h-7 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Protect from eviction</span>
                    </button>
                  )}
                </div>

                {storageStatus && (
                  <>
                    {storageStatus.isNearLimit && (
                      <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          Local storage is{' '}
                          {Math.round(storageStatus.usageRatio * 100)}% full.
                          Export a JSON backup or delete unused snapshots to keep
                          autosave running smoothly.
                        </span>
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#5A6578] dark:text-slate-400 tabular-nums">
                        <span>
                          {storageStatus.originalCount} originals ·{' '}
                          {storageStatus.copyCount} copies ·{' '}
                          {storageStatus.snapshotCount} snapshots
                        </span>
                        <span>
                          {formatBytes(storageStatus.usageBytes)}
                          {storageStatus.quotaBytes > 0
                            ? ` / ${formatBytes(storageStatus.quotaBytes)}`
                            : ''}
                        </span>
                      </div>
                      {storageStatus.quotaBytes > 0 && (
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              storageStatus.isCritical
                                ? 'bg-red-600'
                                : storageStatus.isNearLimit
                                  ? 'bg-amber-500'
                                  : 'bg-[#D93025]'
                            }`}
                            style={{
                              width: `${Math.max(
                                2,
                                Math.min(100, storageStatus.usageRatio * 100)
                              )}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
