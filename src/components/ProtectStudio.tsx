import React, {useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  FilePlus2,
  FolderPlus,
  KeyRound,
  Loader2,
  Lock,
  ShieldAlert,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  buildRedactedFreshPdf,
  encryptPdfBytes,
  renderRedactedPagesInBrowser,
  unlockPdfBytes,
  type RedactionBox,
} from '../engines/pdfSecurityEngine';
import {destroyPdfDocument, loadPdfDocument} from '../engines/pdfjsLoader';
import type {DocumentTab} from '../types/document';
import {downloadBytes, formatBytes} from '../utils/download';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

export type ProtectSubMode = 'encrypt' | 'unlock' | 'redact';

interface ProtectStudioProps {
  subMode: ProtectSubMode;
  activeTab: DocumentTab | null;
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

export const ProtectStudio: React.FC<ProtectStudioProps> = ({
  subMode,
  activeTab,
  onOpenPdfInNewTab,
  onSaveToVault,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  // Encrypt state
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(false);
  const [allowModifying, setAllowModifying] = useState(false);
  const [encBusy, setEncBusy] = useState(false);

  // Unlock state
  const [lockedFile, setLockedFile] = useState<{name: string; bytes: Uint8Array} | null>(null);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const unlockInputRef = useRef<HTMLInputElement | null>(null);

  // Redact state
  const [redactPage, setRedactPage] = useState(1);
  const [redactions, setRedactions] = useState<RedactionBox[]>([]);
  const [flattenAllPages, setFlattenAllPages] = useState(false);
  const [confirmRedactOpen, setConfirmRedactOpen] = useState(false);
  const [redactBusy, setRedactBusy] = useState(false);
  const [redactProgress, setRedactProgress] = useState('');
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [draftBox, setDraftBox] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  // Reset redaction page when active tab changes
  useEffect(() => {
    setRedactPage(1);
    setRedactions([]);
  }, [activeTab?.id, activeTab?.version]);

  useEffect(() => {
    if (!confirmRedactOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setConfirmRedactOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [confirmRedactOpen]);

  // Render preview canvas for redaction page
  useEffect(() => {
    if (subMode !== 'redact' || !activeTab) {
      setPagePreviewUrl(null);
      return;
    }
    let cancelled = false;
    const renderPreview = async () => {
      try {
        const doc = await loadPdfDocument(activeTab.bytes);
        try {
          const safePage = Math.max(1, Math.min(redactPage, doc.numPages));
          const page = await doc.getPage(safePage);
          const vp = page.getViewport({scale: 1.5});
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({canvasContext: ctx, viewport: vp, canvas}).promise;
          const url = canvas.toDataURL('image/png');
          canvas.width = 0;
          canvas.height = 0;
          if (!cancelled) setPagePreviewUrl(url);
        } finally {
          destroyPdfDocument(doc);
        }
      } catch {
        if (!cancelled) setPagePreviewUrl(null);
      }
    };
    void renderPreview();
    return () => {
      cancelled = true;
    };
  }, [subMode, activeTab?.id, activeTab?.version, redactPage]);

  const handleEncrypt = async (action: 'download' | 'vault') => {
    if (!activeTab) return;
    if (!userPassword.trim()) {
      onNotify('error', 'Password required', 'Enter a document open password.');
      return;
    }
    if (userPassword !== confirmPassword) {
      onNotify('error', 'Passwords do not match', 'Confirm your open password accurately.');
      return;
    }

    setEncBusy(true);
    try {
      const encrypted = await encryptPdfBytes(activeTab.bytes, {
        userPassword,
        ownerPassword: ownerPassword.trim() || undefined,
        allowPrinting,
        allowCopying,
        allowModifying,
      });
      const outName = `${activeTab.name.replace(/\.pdf$/i, '')}-encrypted.pdf`;
      if (action === 'download') {
        downloadBytes(encrypted, outName);
        onNotify(
          'success',
          'AES-256 encrypted PDF downloaded',
          `${outName} · ${formatBytes(encrypted.byteLength)}`
        );
      } else {
        await onSaveToVault(
          outName,
          encrypted,
          'edited',
          'AES-256 Encrypt PDF',
          activeTab.name,
          activeTab.bytes.byteLength
        );
      }
      setUserPassword('');
      setConfirmPassword('');
      setOwnerPassword('');
    } catch (err) {
      onNotify(
        'error',
        'Encryption failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setEncBusy(false);
    }
  };

  const handleUnlock = async (action: 'open' | 'download' | 'vault') => {
    if (!lockedFile) {
      onNotify('error', 'Select an encrypted PDF first');
      return;
    }
    if (!unlockPassword) {
      onNotify('error', 'Password required', 'Enter the authorized password for this PDF.');
      return;
    }
    setUnlockBusy(true);
    try {
      const unlocked = await unlockPdfBytes(lockedFile.bytes, unlockPassword);
      const outName = `${lockedFile.name.replace(/\.pdf$/i, '')}-unlocked.pdf`;
      if (action === 'open') {
        await onOpenPdfInNewTab(outName, unlocked);
        onNotify('success', 'PDF unlocked and opened', outName);
      } else if (action === 'download') {
        downloadBytes(unlocked, outName);
        onNotify('success', 'Unlocked PDF downloaded', outName);
      } else {
        await onSaveToVault(
          outName,
          unlocked,
          'edited',
          'Unlock PDF',
          lockedFile.name,
          lockedFile.bytes.byteLength
        );
      }
      setUnlockPassword('');
    } catch (err) {
      onNotify(
        'error',
        'Unlock failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setUnlockBusy(false);
    }
  };

  const getRelCoords = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleApplyPermanentRedaction = async () => {
    if (!activeTab || redactions.length === 0) return;
    setConfirmRedactOpen(false);
    setRedactBusy(true);
    try {
      const pagesToBurn = flattenAllPages
        ? Array.from({length: activeTab.numPages}, (_, i) => i + 1)
        : Array.from(new Set(redactions.map((r) => r.pageNumber))).sort((a, b) => a - b);

      const burnedImages = await renderRedactedPagesInBrowser(
        activeTab.bytes,
        pagesToBurn,
        redactions,
        (cur, tot) => setRedactProgress(`Rasterizing & scrubbing page ${cur} of ${tot}…`)
      );

      setRedactProgress('Building fresh metadata-stripped PDF…');
      const freshBytes = await buildRedactedFreshPdf(activeTab.bytes, burnedImages, {
        flattenAllPages,
      });

      const outName = `${activeTab.name.replace(/\.pdf$/i, '')}-redacted.pdf`;
      await onOpenPdfInNewTab(outName, freshBytes);
      setRedactions([]);
      onNotify(
        'success',
        'Permanent redaction complete',
        `Built fresh metadata-stripped PDF (${burnedImages.length} scrubbed page${burnedImages.length === 1 ? '' : 's'}).`
      );
    } catch (err) {
      onNotify(
        'error',
        'Redaction failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setRedactBusy(false);
      setRedactProgress('');
    }
  };

  if (isFeatureLocked('pdf-toolkit')) {
    return <ProFeatureGateCard featureKey="pdf-toolkit" />;
  }

  if (subMode === 'encrypt') {
    return (
      <div className="flex-1 overflow-y-auto p-6 bg-[#ECEEF2] dark:bg-[#0F141E]">
        <div className="max-w-xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-[#D93025]/10 text-[#D93025]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Encrypt PDF (Real AES-256)
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] mt-0.5">
                Protects your document locally using real PDF AES-256 encryption via{' '}
                <code className="font-mono">@cantoo/pdf-lib</code>. Passwords are never stored or
                transmitted.
              </p>
            </div>
          </div>

          {!activeTab ? (
            <div className="rounded-md border border-dashed border-[#CBD5E1] dark:border-[#334155] p-6 text-center text-xs text-[#5A6578] dark:text-[#94A3B8]">
              Open a PDF tab first to apply AES-256 password encryption.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-md bg-[#F8FAFC] dark:bg-[#111827] border border-[#DDE2EA] dark:border-[#283347] px-3 py-2 text-xs flex items-center justify-between">
                <span className="font-medium truncate text-[#141B29] dark:text-[#F1F5F9]">
                  {activeTab.name}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-[#5A6578] dark:text-[#94A3B8] shrink-0 ml-2">
                  {activeTab.numPages} pages · {formatBytes(activeTab.bytes.byteLength)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141B29] dark:text-[#E2E8F0]">
                    Open Password (Required)
                  </label>
                  <input
                    type="password"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    placeholder="Enter strong password"
                    className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[#141B29] dark:text-[#E2E8F0]">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#141B29] dark:text-[#E2E8F0]">
                  Owner Permissions Password (Optional)
                </label>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Defaults to open password if left blank"
                  className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] px-3 py-2 text-xs"
                />
              </div>

              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
                  Document Permissions
                </span>
                <div className="flex flex-wrap gap-4 text-xs text-[#141B29] dark:text-[#E2E8F0]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowPrinting}
                      onChange={(e) => setAllowPrinting(e.target.checked)}
                      className="accent-[#D93025]"
                    />
                    <span>Allow Printing</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowCopying}
                      onChange={(e) => setAllowCopying(e.target.checked)}
                      className="accent-[#D93025]"
                    />
                    <span>Allow Text Copy</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowModifying}
                      onChange={(e) => setAllowModifying(e.target.checked)}
                      className="accent-[#D93025]"
                    />
                    <span>Allow Editing</span>
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={encBusy || !userPassword}
                  onClick={() => void handleEncrypt('download')}
                  className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  {encBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>Encrypt &amp; Download PDF</span>
                </button>
                <button
                  type="button"
                  disabled={encBusy || !userPassword}
                  onClick={() => void handleEncrypt('vault')}
                  className="px-3.5 py-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium hover:border-[#D93025] flex items-center gap-1.5"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Save Encrypted to Vault</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (subMode === 'unlock') {
    return (
      <div className="flex-1 overflow-y-auto p-6 bg-[#ECEEF2] dark:bg-[#0F141E]">
        <div className="max-w-xl mx-auto bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] rounded-lg shadow-sm p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-[#D93025]/10 text-[#D93025]">
              <Unlock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold font-display text-[#141B29] dark:text-[#F1F5F9]">
                Unlock / Remove PDF Password
              </h2>
              <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] mt-0.5">
                Decrypts an authorized password-protected PDF locally and rebuilds an unencrypted
                copy. Requires the valid document password (does not crack unknown passwords).
              </p>
            </div>
          </div>

          <input
            ref={unlockInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const bytes = new Uint8Array(await f.arrayBuffer());
              setLockedFile({name: f.name, bytes});
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => unlockInputRef.current?.click()}
            className="w-full py-4 px-4 rounded-md border border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#111827] text-xs font-medium flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4 text-[#D93025]" />
            <span>
              {lockedFile
                ? `${lockedFile.name} (${formatBytes(lockedFile.bytes.byteLength)}) — Click to change`
                : 'Choose Password-Protected PDF'}
            </span>
          </button>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[#141B29] dark:text-[#E2E8F0]">
              Authorized Document Password
            </label>
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-[#5A6578] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="Enter current PDF password"
                className="w-full rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F172A] pl-8 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!lockedFile || !unlockPassword || unlockBusy}
              onClick={() => void handleUnlock('open')}
              className="px-4 py-2 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {unlockBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
              <span>Unlock &amp; Open in Reader</span>
            </button>
            <button
              type="button"
              disabled={!lockedFile || !unlockPassword || unlockBusy}
              onClick={() => void handleUnlock('download')}
              className="px-3.5 py-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium hover:border-[#D93025] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Unlocked</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Permanent Redaction Sub-Mode
  const pageBoxes = redactions.filter((r) => r.pageNumber === redactPage);

  return (
    <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-[#ECEEF2] dark:bg-[#0F141E] overflow-hidden">
      {/* Left Redaction Controls */}
      <aside className="w-full lg:w-80 shrink-0 border-b lg:border-b-0 lg:border-r border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-4 flex flex-col gap-4 overflow-y-auto">
        <div>
          <div className="flex items-center gap-2 text-[#141B29] dark:text-[#F1F5F9]">
            <Eraser className="w-4 h-4 text-[#D93025]" />
            <h2 className="text-sm font-semibold font-display">Permanent Redaction</h2>
          </div>
          <p className="mt-1 text-xs text-[#5A6578] dark:text-[#94A3B8] leading-relaxed">
            Drag solid black masks over sensitive regions. Applying redaction builds a{' '}
            <strong>brand-new PDF</strong>, burns masks into 216 DPI bitmaps (destroying underlying
            text streams), and strips all metadata.
          </p>
        </div>

        {activeTab && (
          <>
            <div className="flex items-center justify-between rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#111827] px-2.5 py-1.5 text-xs">
              <button
                type="button"
                disabled={redactPage <= 1}
                onClick={() => setRedactPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono tabular-nums">
                Page {redactPage} / {activeTab.numPages}
              </span>
              <button
                type="button"
                disabled={redactPage >= activeTab.numPages}
                onClick={() => setRedactPage((p) => Math.min(activeTab.numPages, p + 1))}
                className="p-1 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#5A6578] dark:text-[#94A3B8]">
                <span>Marked Regions ({redactions.length})</span>
                {redactions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRedactions([])}
                    className="text-[#D93025] normal-case font-medium hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>
              <div className="max-h-44 overflow-y-auto space-y-1">
                {redactions.length === 0 ? (
                  <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] py-2">
                    Click and drag anywhere on the page preview to draw redaction masks.
                  </p>
                ) : (
                  redactions.map((box, idx) => (
                    <div
                      key={box.id}
                      onClick={() => setRedactPage(box.pageNumber)}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]"
                    >
                      <span className="font-mono tabular-nums">
                        #{idx + 1} · Page {box.pageNumber} ({Math.round(box.w * 100)}%×
                        {Math.round(box.h * 100)}%)
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRedactions((prev) => prev.filter((r) => r.id !== box.id));
                        }}
                        className="p-1 text-[#D93025] hover:bg-[#D93025]/10 rounded"
                        title="Remove mask"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <label className="flex items-start gap-2 text-xs text-[#141B29] dark:text-[#E2E8F0] cursor-pointer pt-1 border-t border-[#DDE2EA] dark:border-[#283347]">
              <input
                type="checkbox"
                checked={flattenAllPages}
                onChange={(e) => setFlattenAllPages(e.target.checked)}
                className="mt-0.5 accent-[#D93025]"
              />
              <span>
                Flatten <strong>all pages</strong> (maximum scrubbing; leave unchecked to keep
                unredacted pages text-selectable)
              </span>
            </label>

            <div className="mt-auto pt-2">
              <button
                type="button"
                disabled={redactions.length === 0 || redactBusy}
                onClick={() => setConfirmRedactOpen(true)}
                className="w-full py-2.5 px-4 rounded-md bg-[#D93025] hover:bg-[#B91C1C] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                {redactBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{redactProgress || 'Applying…'}</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    <span>Apply Permanent Redaction ({redactions.length})</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </aside>

      {/* Interactive Page Redaction Canvas */}
      <main className="flex-1 min-w-0 min-h-0 flex items-center justify-center p-5 overflow-auto">
        {!activeTab ? (
          <div className="text-xs text-[#5A6578] dark:text-[#94A3B8]">
            Open a PDF tab first to mark regions for permanent redaction.
          </div>
        ) : !pagePreviewUrl ? (
          <div className="flex items-center gap-2 text-xs text-[#5A6578]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Rendering page {redactPage}…</span>
          </div>
        ) : (
          <div
            ref={stageRef}
            className="relative inline-block select-none touch-none shadow-md border border-[#CBD5E1] dark:border-[#334155] cursor-crosshair bg-white"
            onPointerDown={(e) => {
              const pt = getRelCoords(e.clientX, e.clientY);
              if (!pt) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraftBox({startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y});
            }}
            onPointerMove={(e) => {
              if (!draftBox) return;
              const pt = getRelCoords(e.clientX, e.clientY);
              if (!pt) return;
              setDraftBox((prev) => (prev ? {...prev, curX: pt.x, curY: pt.y} : null));
            }}
            onPointerUp={() => {
              if (!draftBox) return;
              const x = Math.min(draftBox.startX, draftBox.curX);
              const y = Math.min(draftBox.startY, draftBox.curY);
              const w = Math.abs(draftBox.curX - draftBox.startX);
              const h = Math.abs(draftBox.curY - draftBox.startY);
              setDraftBox(null);
              if (w > 0.01 && h > 0.008) {
                setRedactions((prev) => [
                  ...prev,
                  {
                    id: `red-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    pageNumber: redactPage,
                    x,
                    y,
                    w,
                    h,
                  },
                ]);
              }
            }}
          >
            <img
              src={pagePreviewUrl}
              alt={`Page ${redactPage}`}
              draggable={false}
              className="block max-h-[72vh] max-w-full object-contain pointer-events-none"
            />

            {pageBoxes.map((box) => (
              <div
                key={box.id}
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.w * 100}%`,
                  height: `${box.h * 100}%`,
                }}
                className="absolute bg-black/95 border border-[#EF4444] pointer-events-none"
              />
            ))}

            {draftBox && (
              <div
                style={{
                  left: `${Math.min(draftBox.startX, draftBox.curX) * 100}%`,
                  top: `${Math.min(draftBox.startY, draftBox.curY) * 100}%`,
                  width: `${Math.abs(draftBox.curX - draftBox.startX) * 100}%`,
                  height: `${Math.abs(draftBox.curY - draftBox.startY) * 100}%`,
                }}
                className="absolute bg-black/75 border-2 border-dashed border-[#EF4444] pointer-events-none"
              />
            )}
          </div>
        )}
      </main>

      {/* Pre-Run Permanent Redaction Confirmation Modal */}
      {confirmRedactOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Permanent Redaction"
          onClick={() => setConfirmRedactOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 ff-modal-backdrop-enter"
        >
          <div onClick={(e) => e.stopPropagation()} className="max-w-md w-full rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] p-5 space-y-4 shadow-xl ff-modal-enter">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#D93025] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#141B29] dark:text-[#F1F5F9]">
                  Confirm Permanent Content-Destructive Redaction
                </h3>
                <p className="text-xs text-[#5A6578] dark:text-[#94A3B8] leading-relaxed">
                  FolioForge will build a <strong>fresh PDF</strong>, strip all document metadata,
                  and rasterize{' '}
                  {flattenAllPages ? 'all pages' : 'redacted pages'} at 216 DPI with solid black
                  burn-in masks. Underlying text on scrubbed pages is permanently removed and will
                  no longer be selectable unless re-OCR&apos;d. Your original tab remains untouched.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRedactOpen(false)}
                className="px-3 py-1.5 rounded-md border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleApplyPermanentRedaction()}
                className="px-4 py-1.5 rounded-md bg-[#D93025] hover:bg-[#B91C1C] text-white text-xs font-semibold"
              >
                Build Scrubbed PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
