import {FloatingPanel} from './FloatingPanel';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderSync,
  History,
  KeyRound,
  Laptop,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import React, {useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  hasFileSystemAccessApi,
  readSyncVersionHistory,
  type SyncConflictItem,
  type SyncSettingsState,
} from '../engines/syncEngine';

interface SyncSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: SyncSettingsState;
  passphrase: string;
  onPassphraseChange: (val: string) => void;
  onUpdateSettings: (patch: Partial<SyncSettingsState>) => void;
  isOnline: boolean;
  syncStatus: 'idle' | 'syncing' | 'error' | 'paused' | 'conflict';
  syncError: string | null;
  conflicts: SyncConflictItem[];
  estimatedPdfMb: number;
  onPickSyncFile: () => void;
  onSyncNow: () => void;
  onExportSyncFile: () => void;
  onImportSyncFile: (file: File) => void;
  onResolveConflict: (
    conflictId: string,
    choice: 'local' | 'remote' | 'both'
  ) => void;
  onForgetDevice: () => void;
}

export const SyncSettingsModal: React.FC<SyncSettingsModalProps> = ({
  open,
  onClose,
  settings,
  passphrase,
  onPassphraseChange,
  onUpdateSettings,
  isOnline,
  syncStatus,
  syncError,
  conflicts,
  estimatedPdfMb,
  onPickSyncFile,
  onSyncNow,
  onExportSyncFile,
  onImportSyncFile,
  onResolveConflict,
  onForgetDevice,
}) => {
  const [showHistory, setShowHistory] = useState(false);
  const fsApiSupported = hasFileSystemAccessApi();
  const versionHistory = readSyncVersionHistory();

  const backdropPresence = useAnimatedPresence(open, {
    enterDurationMs: 180,
    exitDurationMs: 135,
  });

  if (!backdropPresence.isMounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 bg-black/45 backdrop-blur-xs ${
        backdropPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onAnimationEnd={backdropPresence.handleAnimationEnd}
      onClick={onClose}
    >
      <div onClick={(e) => e.stopPropagation()}>
        <FloatingPanel
          panelId="sync-settings-dialog"
          title="Cross-Device Sync (Offline-First · E2E Encrypted)"
          variant="dialog"
          open={open}
          onClose={onClose}
          defaultWidth={660}
          defaultHeight={560}
          maxWidth={760}
        >
        {/* Body */}
        <div className="p-4 space-y-4 text-xs text-[#141B29] dark:text-slate-100">
          {/* Status & Quick Actions */}
          <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 font-semibold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    !isOnline
                      ? 'bg-slate-400'
                      : syncStatus === 'error'
                        ? 'bg-red-500'
                        : syncStatus === 'conflict'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                  }`}
                />
                <span>
                  {!isOnline
                    ? 'Offline — changes queued locally'
                    : settings.paused
                      ? 'Sync paused'
                      : syncStatus === 'syncing'
                        ? 'Syncing…'
                        : settings.lastSyncedAt
                          ? `Last synced ${new Date(settings.lastSyncedAt).toLocaleTimeString()}`
                          : 'Ready to sync'}
                </span>
              </div>
              {syncError && (
                <p className="text-[11px] text-[#DC2626]">{syncError}</p>
              )}
              {settings.limitHitReason && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  Sync stopped: {settings.limitHitReason}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing'}
                className="px-2.5 py-1.5 rounded-lg bg-[#D93025] text-white font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                />
                Sync now
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({paused: !settings.paused})}
                className="px-2.5 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] inline-flex items-center gap-1 cursor-pointer"
              >
                {settings.paused ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </>
                )}
              </button>
            </div>
          </div>

          {/* E2E Encryption Passphrase */}
          <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-[#D93025]" />
              <span>End-to-End Encryption Passphrase</span>
            </div>
            <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
              Your passphrase encrypts all sync data locally with AES-GCM before
              saving to your .folio file. Nothing is ever uploaded to any server.
            </p>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => onPassphraseChange(e.target.value)}
              placeholder="Set or enter your sync passphrase (min 4 chars)…"
              className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-xs"
            />
          </div>

          {/* Local Encrypted .folio Sync File */}
            <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 font-semibold">
                <FolderSync className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Encrypted .folio Sync File (100% Local)</span>
              </div>

              {fsApiSupported ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                    Choose a folder inside your local Google Drive, OneDrive, or
                    Dropbox directory to keep one encrypted{' '}
                    <code>folioforge-sync.folio</code> file automatically merged
                    across devices.
                  </p>
                  <button
                    type="button"
                    onClick={onPickSyncFile}
                    className="px-3 py-1.5 rounded-lg bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-medium cursor-pointer"
                  >
                    Choose / Link .folio Sync File
                  </button>
                </div>
              ) : (
                <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/60 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="font-semibold">
                    Safari / Firefox detected — Folder Picker Unavailable
                  </div>
                  <p>
                    Safari (iPhone, iPad, Mac) and Firefox do not support the
                    File System Access folder picker. Use the one-tap Export and
                    Import buttons below with the exact same encrypted{' '}
                    <code>.folio</code> file in your Files / iCloud / Drive app.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onExportSyncFile}
                  className="px-2.5 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  One-tap Export .folio
                </button>
                <label className="px-2.5 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] inline-flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  One-tap Import &amp; Merge .folio
                  <input
                    type="file"
                    accept=".folio,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportSyncFile(f);
                    }}
                  />
                </label>
              </div>
            </div>
          {/* PDFs toggle with size warning */}
          <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3 space-y-1.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <div>
                <div className="font-semibold">
                  Also sync original PDF files (optional)
                </div>
                <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                  Off by default — syncs working copies, highlights, notes, ink,
                  bookmarks, study data, templates &amp; settings fast.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.includePdfs}
                onChange={(e) =>
                  onUpdateSettings({includePdfs: e.target.checked})
                }
              />
            </label>
            {settings.includePdfs && estimatedPdfMb > 10 && (
              <div className="text-[10.5px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Size warning: current PDFs total ~{estimatedPdfMb.toFixed(1)} MB
                  and may increase the size of your .folio sync file.
                </span>
              </div>
            )}
          </div>

          {/* Conflicts (keep both & let user choose) */}
          {conflicts.length > 0 && (
            <div className="rounded-lg border border-amber-400 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-2">
              <div className="font-semibold text-amber-900 dark:text-amber-200">
                Sync Conflicts ({conflicts.length}) — Both versions kept safely
              </div>
              {conflicts.map((c) => (
                <div
                  key={c.id}
                  className="p-2 rounded bg-white dark:bg-[#18202F] border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-medium">{c.summary}</div>
                    <div className="text-[10px] text-slate-500">
                      Local: {new Date(c.localUpdatedAt).toLocaleTimeString()} ·
                      Remote: {new Date(c.remoteUpdatedAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onResolveConflict(c.id, 'local')}
                      className="px-2 py-0.5 rounded border text-[10px] cursor-pointer"
                    >
                      Keep Local
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveConflict(c.id, 'remote')}
                      className="px-2 py-0.5 rounded border text-[10px] cursor-pointer"
                    >
                      Keep Remote
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveConflict(c.id, 'both')}
                      className="px-2 py-0.5 rounded bg-[#D93025] text-white text-[10px] cursor-pointer"
                    >
                      Keep Both
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Devices & Version History */}
          <div className="rounded-lg border border-[#DDE2EA] dark:border-[#283347] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5" />
                <span>Connected Devices ({settings.devices.length || 1})</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="text-[10.5px] text-[#5A6578] hover:text-[#141B29] inline-flex items-center gap-1 cursor-pointer"
                >
                  <History className="w-3 h-3" />
                  Version history ({versionHistory.length})
                </button>
                <button
                  type="button"
                  onClick={onForgetDevice}
                  className="text-[10.5px] text-[#DC2626] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Forget this device
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#5A6578]">This device:</span>
              <input
                type="text"
                value={settings.deviceName}
                onChange={(e) =>
                  onUpdateSettings({deviceName: e.target.value})
                }
                className="px-2 py-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
              />
            </div>

            {settings.devices.length > 0 && (
              <div className="space-y-1 pt-1">
                {settings.devices.map((d) => (
                  <div
                    key={d.deviceId}
                    className="flex items-center justify-between text-[11px] text-[#5A6578] dark:text-slate-400"
                  >
                    <span>
                      {d.deviceName}{' '}
                      {d.deviceId === settings.deviceId ? '(this device)' : ''}
                    </span>
                    <span>
                      {new Date(d.lastSeenAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {showHistory && versionHistory.length > 0 && (
              <div className="pt-2 border-t border-[#DDE2EA] dark:border-[#283347] space-y-1">
                {versionHistory.map((h, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-[10.5px] text-slate-500"
                  >
                    <span>{h.summary}</span>
                    <span>{new Date(h.savedAt).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        </FloatingPanel>
      </div>
    </div>
  );
};
