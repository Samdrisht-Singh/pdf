import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  FileOutput,
  FilePlus2,
  GripVertical,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import React, {useEffect, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {bundleFilesAsZip} from '../engines/imageEngine';
import {
  appendTemplatePageToPdf,
  type NotebookPdfTemplateId,
} from '../engines/notebookPdfCreatorEngine';
import {
  deletePages,
  extractPages,
  getPdfPageCount,
  insertBlankPage,
  mergePdfs,
  parsePageRange,
  reorderPages,
  rotatePages,
  splitPdfByRanges,
  validatePdfBytes,
} from '../engines/pdfEngine';
import {destroyPdfDocument, loadPdfDocument} from '../engines/pdfjsLoader';
import type {SafetyVaultReason} from '../engines/safetyVaultDb';
import type {DocumentTab, PageSizeKey} from '../types/document';
import {downloadBlob, downloadPdfBytes, formatBytes} from '../utils/download';

interface OrganisePagesModalProps {
  open: boolean;
  tab: DocumentTab;
  allTabs: DocumentTab[];
  defaultPageSize: Exclude<PageSizeKey, 'Fit'>;
  onReplaceTabBytes: (
    newBytes: Uint8Array,
    newNumPages: number,
    toastTitle: string,
    structuralOp?:
      | {kind: 'insert'; afterPage: number; count: number}
      | {kind: 'delete'; pages: number[]}
      | {kind: 'reorder'; order: number[]}
  ) => void;
  onOpenNewTab: (name: string, bytes: Uint8Array) => Promise<void>;
  onJumpToPage: (pageNumber: number) => void;
  onSaveSafetyCheckpoint: (reason: SafetyVaultReason) => Promise<unknown>;
  onNotify: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
  onClose: () => void;
}

type ModalSubPanel = 'grid' | 'insert' | 'split' | 'merge';

const QUICK_TEMPLATE_PAGES: Array<{
  id: 'blank' | NotebookPdfTemplateId;
  label: string;
  desc: string;
}> = [
  {id: 'blank', label: 'Blank Page', desc: 'Clean unruled sheet'},
  {id: 'ruled', label: 'Ruled Register', desc: 'Classic horizontal ruled lines'},
  {id: 'school-copy', label: 'Indian School Copy', desc: 'Double crimson margin + Date/Page box'},
  {id: 'grid', label: 'Square Grid', desc: 'Graph & maths grid'},
  {id: 'dotted', label: 'Dot Grid', desc: 'Bullet-journal dots'},
  {id: 'cornell', label: 'Cornell Study Sheet', desc: 'Cue column + Notes + Summary'},
];

export const OrganisePagesModal: React.FC<OrganisePagesModalProps> = ({
  open,
  tab,
  allTabs,
  defaultPageSize,
  onReplaceTabBytes,
  onOpenNewTab,
  onJumpToPage,
  onSaveSafetyCheckpoint,
  onNotify,
  onClose,
}) => {
  const modalPresence = useAnimatedPresence(open, {
    exitDurationMs: 150,
    enterDurationMs: 200,
  });
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [thumbWidth, setThumbWidth] = useState(146);
  const [dragPage, setDragPage] = useState<number | null>(null);
  const [dragOverPage, setDragOverPage] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [subPanel, setSubPanel] = useState<ModalSubPanel>('grid');
  const [confirmDeletePages, setConfirmDeletePages] = useState<number[] | null>(null);

  // Insert template/blank state
  const [insertKind, setInsertKind] = useState<'blank' | NotebookPdfTemplateId>('ruled');
  const [insertCount, setInsertCount] = useState(1);

  // Split state
  const midpoint = Math.max(1, Math.floor(tab.numPages / 2));
  const [splitMode, setSplitMode] = useState<'ranges' | 'every'>('ranges');
  const [splitRanges, setSplitRanges] = useState(
    tab.numPages > 1 ? `1-${midpoint}\n${midpoint + 1}-${tab.numPages}` : '1'
  );

  // Merge state
  const [mergeItems, setMergeItems] = useState<
    Array<{id: string; name: string; bytes: Uint8Array; pageCount: number}>
  >([]);
  const [mergeOutName, setMergeOutName] = useState('merged-document.pdf');

  useEffect(() => {
    if (!open) return;
    setSelectedPages([]);
    setConfirmDeletePages(null);
    setSubPanel('grid');
    setMergeItems(
      allTabs.map((t) => ({
        id: `tab-${t.id}`,
        name: t.name,
        bytes: t.bytes,
        pageCount: t.numPages,
      }))
    );
  }, [open, allTabs]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let loaded: PDFDocumentProxy | null = null;
    async function load() {
      try {
        const doc = await loadPdfDocument(tab.bytes);
        if (!active) {
          await destroyPdfDocument(doc);
          return;
        }
        loaded = doc;
        setPdfDoc(doc);
      } catch (err) {
        if (active) {
          onNotify(
            'error',
            'Could not load page thumbnails',
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    }
    void load();
    return () => {
      active = false;
      if (loaded) void destroyPdfDocument(loaded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab.id, tab.version]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (confirmDeletePages) {
          setConfirmDeletePages(null);
        } else if (subPanel !== 'grid') {
          setSubPanel('grid');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, confirmDeletePages, subPanel, onClose]);

  if (!modalPresence.isMounted) return null;

  const targetPages =
    selectedPages.length > 0 ? selectedPages : [tab.currentPage];

  const toggleSelect = (pNum: number) => {
    setSelectedPages((prev) =>
      prev.includes(pNum)
        ? prev.filter((p) => p !== pNum)
        : [...prev, pNum].sort((a, b) => a - b)
    );
  };

  const handleDropReorder = async (targetPage: number) => {
    if (dragPage === null || dragPage === targetPage || busy) {
      setDragPage(null);
      setDragOverPage(null);
      return;
    }
    setBusy(true);
    try {
      const order = Array.from({length: tab.numPages}, (_, i) => i + 1);
      const fromIdx = order.indexOf(dragPage);
      const toIdx = order.indexOf(targetPage);
      order.splice(fromIdx, 1);
      order.splice(toIdx, 0, dragPage);
      const nextBytes = await reorderPages(tab.bytes, order);
      setSelectedPages([targetPage]);
      onReplaceTabBytes(
        nextBytes,
        tab.numPages,
        `Moved page ${dragPage} to position ${targetPage}`,
        {kind: 'reorder', order}
      );
    } catch (err) {
      onNotify(
        'error',
        'Reorder failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
      setDragPage(null);
      setDragOverPage(null);
    }
  };

  const handleRotate = async (delta: 90 | -90, pages = targetPages) => {
    if (busy || pages.length === 0) return;
    setBusy(true);
    try {
      const nextBytes = await rotatePages(tab.bytes, pages, delta);
      onReplaceTabBytes(
        nextBytes,
        tab.numPages,
        `Rotated ${pages.length} page${pages.length === 1 ? '' : 's'} ${delta > 0 ? 'right' : 'left'}`
      );
    } catch (err) {
      onNotify(
        'error',
        'Rotate failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRequestDelete = (pages = targetPages) => {
    if (pages.length >= tab.numPages) {
      onNotify(
        'info',
        'Cannot delete every page',
        'A PDF must keep at least 1 page.'
      );
      return;
    }
    setConfirmDeletePages(pages);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeletePages || busy) return;
    setBusy(true);
    try {
      // Run 7A mandatory Safety Vault checkpoint BEFORE deleting pages
      await onSaveSafetyCheckpoint('before-delete-pages');
      const nextBytes = await deletePages(tab.bytes, confirmDeletePages);
      const removedCount = confirmDeletePages.length;
      const deletedList = [...confirmDeletePages];
      setSelectedPages([]);
      setConfirmDeletePages(null);
      onReplaceTabBytes(
        nextBytes,
        tab.numPages - removedCount,
        `Deleted ${removedCount} page${removedCount === 1 ? '' : 's'} (Safety Vault saved)`,
        {kind: 'delete', pages: deletedList}
      );
    } catch (err) {
      onNotify(
        'error',
        'Delete failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExtract = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const extracted = await extractPages(tab.bytes, targetPages);
      const base = tab.name.replace(/\.pdf$/i, '');
      await onOpenNewTab(`${base}_extracted.pdf`, extracted);
      onNotify(
        'success',
        `Extracted ${targetPages.length} page${targetPages.length === 1 ? '' : 's'}`,
        'Opened in a new tab.'
      );
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Extract failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleInsertPage = async () => {
    if (busy) return;
    const afterPage =
      selectedPages.length > 0 ? Math.max(...selectedPages) : tab.currentPage;
    setBusy(true);
    try {
      let nextBytes: Uint8Array;
      let addedCount = Math.max(1, Math.min(20, insertCount));
      if (insertKind === 'blank') {
        nextBytes = tab.bytes;
        for (let i = 0; i < addedCount; i++) {
          nextBytes = await insertBlankPage(
            nextBytes,
            afterPage + i,
            defaultPageSize
          );
        }
      } else {
        const res = await appendTemplatePageToPdf(tab.bytes, {
          templateId: insertKind,
          pageSize: defaultPageSize,
          orientation: 'portrait',
          count: addedCount,
          afterPageNumber: afterPage,
        });
        nextBytes = res.bytes;
        addedCount = res.pageCount - tab.numPages;
      }
      onReplaceTabBytes(
        nextBytes,
        tab.numPages + addedCount,
        `Inserted ${addedCount} ${insertKind} page${addedCount === 1 ? '' : 's'} after p.${afterPage}`,
        {kind: 'insert', afterPage, count: addedCount}
      );
      setSubPanel('grid');
    } catch (err) {
      onNotify(
        'error',
        'Insert page failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const splitSpecs =
    splitMode === 'every'
      ? Array.from({length: tab.numPages}, (_, i) => String(i + 1))
      : splitRanges
          .split(/\n|;/)
          .map((s) => s.trim())
          .filter(Boolean);

  const splitError = (() => {
    if (splitSpecs.length === 0) return 'Enter at least one range.';
    for (const s of splitSpecs) {
      const check = parsePageRange(s, tab.numPages);
      if (check.error) return `"${s}": ${check.error}`;
    }
    return null;
  })();

  const handleRunSplit = async (asZip: boolean) => {
    if (splitError || busy) return;
    setBusy(true);
    try {
      const parts = await splitPdfByRanges(tab.bytes, splitSpecs);
      const base = tab.name.replace(/\.pdf$/i, '');
      if (asZip) {
        const zipBlob = await bundleFilesAsZip(
          parts.map((part, idx) => ({
            name: `${base}_part-${idx + 1}_p${part.label}.pdf`,
            blob: new Blob([part.bytes.buffer as ArrayBuffer], {
              type: 'application/pdf',
            }),
          }))
        );
        downloadBlob(zipBlob, `${base}_split.zip`);
        onNotify('success', `Downloaded ${parts.length} split PDFs as ZIP`);
      } else {
        for (let i = 0; i < Math.min(parts.length, 6); i++) {
          await onOpenNewTab(
            `${base}_part-${i + 1}_p${parts[i].label}.pdf`,
            parts[i].bytes
          );
        }
        onNotify('success', `Split into ${parts.length} PDF tab(s)`);
      }
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Split failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAddMergeFiles = async (files: FileList | null) => {
    if (!files) return;
    const added: Array<{id: string; name: string; bytes: Uint8Array; pageCount: number}> = [];
    for (const file of Array.from(files)) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const check = validatePdfBytes(bytes);
        if (!check.valid) continue;
        const pageCount = await getPdfPageCount(bytes);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          bytes,
          pageCount,
        });
      } catch {
        // ignore invalid file
      }
    }
    if (added.length > 0) setMergeItems((prev) => [...prev, ...added]);
  };

  const handleRunMerge = async (downloadOnly: boolean) => {
    if (mergeItems.length < 2 || busy) return;
    setBusy(true);
    try {
      const {bytes, pageCount} = await mergePdfs(
        mergeItems.map((m) => ({name: m.name, bytes: m.bytes}))
      );
      const out = mergeOutName.trim().endsWith('.pdf')
        ? mergeOutName.trim()
        : `${mergeOutName.trim() || 'merged-document'}.pdf`;
      if (downloadOnly) {
        downloadPdfBytes(bytes, out);
        onNotify('success', `Downloaded ${out} (${pageCount} pages)`);
      } else {
        await onOpenNewTab(out, bytes);
        onNotify('success', `Merged ${pageCount} pages into "${out}"`);
      }
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Merge failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-organise-pages-modal="true"
      className={`fixed inset-0 z-[75] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Organise Pages"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-5xl h-[86vh] rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl flex flex-col overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              className="text-sm font-semibold text-[#141B29] dark:text-slate-100 truncate"
              style={{fontFamily: 'var(--font-display)'}}
            >
              Organise Pages · {tab.name}
            </h2>
            <p className="text-[11px] text-[#5A6578] dark:text-slate-400 font-mono tabular-nums">
              {tab.numPages} {tab.numPages === 1 ? 'page' : 'pages'} ·{' '}
              {selectedPages.length} selected · Drag thumbnails to reorder
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Organise Pages"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="px-4 py-2 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center gap-1.5 shrink-0 text-xs">
          <button
            type="button"
            onClick={() => setSubPanel('grid')}
            className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
              subPanel === 'grid'
                ? 'bg-[#141B29] text-white dark:bg-[#D93025]'
                : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            Pages Grid
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRotate(-90)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-slate-200 hover:border-[#D93025] disabled:opacity-40 cursor-pointer"
            title="Rotate selected 90° left"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rotate Left</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRotate(90)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-slate-200 hover:border-[#D93025] disabled:opacity-40 cursor-pointer"
            title="Rotate selected 90° right"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Rotate Right</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setSubPanel(subPanel === 'insert' ? 'grid' : 'insert')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
              subPanel === 'insert'
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-medium'
                : 'border-[#E2E8F0] dark:border-[#2A364B] bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-slate-200 hover:border-[#D93025]'
            }`}
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Insert Page</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExtract()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#2A364B] bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-slate-200 hover:border-[#D93025] disabled:opacity-40 cursor-pointer"
          >
            <FileOutput className="w-3.5 h-3.5" />
            <span>Extract</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setSubPanel(subPanel === 'split' ? 'grid' : 'split')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
              subPanel === 'split'
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-medium'
                : 'border-[#E2E8F0] dark:border-[#2A364B] bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-slate-200 hover:border-[#D93025]'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Split</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setSubPanel(subPanel === 'merge' ? 'grid' : 'merge')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
              subPanel === 'merge'
                ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-medium'
                : 'border-[#E2E8F0] dark:border-[#2A364B] bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-slate-200 hover:border-[#D93025]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Merge PDFs</span>
          </button>

          <div className="flex-1" />

          <button
            type="button"
            disabled={busy || tab.numPages <= 1}
            onClick={() => handleRequestDelete()}
            data-organise-delete-btn="true"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/5 text-[#DC2626] hover:bg-[#DC2626]/12 disabled:opacity-40 cursor-pointer font-medium"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>
              Delete {selectedPages.length > 0 ? `(${selectedPages.length})` : `p.${tab.currentPage}`}
            </span>
          </button>
        </div>

        {/* Inline Safety Vault Delete Confirmation Banner */}
        {confirmDeletePages && (
          <div
            data-delete-pages-confirm="true"
            className="px-4 py-3 border-b border-[#DC2626]/30 bg-[#FEF2F2] dark:bg-[#2A1519] flex flex-wrap items-center justify-between gap-3 shrink-0"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold text-[#991B1B] dark:text-red-200">
                  Delete {confirmDeletePages.length}{' '}
                  {confirmDeletePages.length === 1 ? 'page' : 'pages'} (
                  {confirmDeletePages.slice(0, 8).join(', ')}
                  {confirmDeletePages.length > 8 ? '…' : ''})?
                </p>
                <p className="text-[11px] text-[#7F1D1D] dark:text-red-300/90 inline-flex items-center gap-1 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    A Safety Vault checkpoint will be saved automatically before deleting so you can always recover.
                  </span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmDeletePages(null)}
                className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#334155] bg-white dark:bg-[#161E2E] text-xs font-medium text-[#141B29] dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
                className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Saving Vault & Deleting…' : 'Save Vault & Delete'}
              </button>
            </div>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 bg-[#ECEEF2] dark:bg-[#0F141E]">
          {subPanel === 'insert' && (
            <div className="max-w-xl mx-auto rounded-xl bg-white dark:bg-[#161E2E] border border-[#DDE2EA] dark:border-[#283347] p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#141B29] dark:text-slate-100">
                  Insert Blank or Template Page
                </h3>
                <p className="text-xs text-[#5A6578] dark:text-slate-400 mt-0.5">
                  Inserts after page{' '}
                  {selectedPages.length > 0 ? Math.max(...selectedPages) : tab.currentPage}{' '}
                  ({defaultPageSize}).
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {QUICK_TEMPLATE_PAGES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setInsertKind(tpl.id)}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      insertKind === tpl.id
                        ? 'border-[#D93025] bg-[#D93025]/8 text-[#141B29] dark:text-white'
                        : 'border-[#E2E8F0] dark:border-[#2A364B] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{tpl.label}</div>
                    <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400 mt-0.5">
                      {tpl.desc}
                    </div>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <label className="text-xs font-medium text-[#141B29] dark:text-slate-200 flex items-center gap-2">
                  <span>Count</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={insertCount}
                    onChange={(e) =>
                      setInsertCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                    }
                    className="w-16 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1 text-xs font-mono"
                  />
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSubPanel('grid')}
                    className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleInsertPage()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Inserting…' : `Insert ${insertCount} Page${insertCount === 1 ? '' : 's'}`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {subPanel === 'split' && (
            <div className="max-w-lg mx-auto rounded-xl bg-white dark:bg-[#161E2E] border border-[#DDE2EA] dark:border-[#283347] p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#141B29] dark:text-slate-100">
                Split PDF ({tab.numPages} pages)
              </h3>
              <div className="flex gap-1 p-1 rounded-lg bg-[#ECEEF2] dark:bg-[#0F141E]">
                <button
                  type="button"
                  onClick={() => setSplitMode('ranges')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    splitMode === 'ranges'
                      ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                      : 'text-[#5A6578]'
                  }`}
                >
                  Custom Ranges
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('every')}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    splitMode === 'every'
                      ? 'bg-white dark:bg-[#18202F] text-[#141B29] dark:text-white shadow-xs'
                      : 'text-[#5A6578]'
                  }`}
                >
                  Every Page ({tab.numPages})
                </button>
              </div>
              {splitMode === 'ranges' && (
                <textarea
                  rows={4}
                  value={splitRanges}
                  onChange={(e) => setSplitRanges(e.target.value)}
                  className="w-full rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] p-2.5 text-xs font-mono"
                />
              )}
              {splitError && <p className="text-xs text-[#DC2626]">{splitError}</p>}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <button
                  type="button"
                  onClick={() => setSubPanel('grid')}
                  className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={Boolean(splitError) || busy}
                  onClick={() => void handleRunSplit(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium cursor-pointer disabled:opacity-40"
                >
                  Open as Tabs
                </button>
                <button
                  type="button"
                  disabled={Boolean(splitError) || busy}
                  onClick={() => void handleRunSplit(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                >
                  Download ZIP
                </button>
              </div>
            </div>
          )}

          {subPanel === 'merge' && (
            <div className="max-w-xl mx-auto rounded-xl bg-white dark:bg-[#161E2E] border border-[#DDE2EA] dark:border-[#283347] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#141B29] dark:text-slate-100">
                    Merge PDFs Offline
                  </h3>
                  <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                    Combine open tabs or add local PDF files in exact order.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer hover:border-[#D93025]">
                  <FilePlus2 className="w-3.5 h-3.5 text-[#D93025]" />
                  <span>Add PDFs</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleAddMergeFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="border border-[#DDE2EA] dark:border-[#283347] rounded-lg divide-y divide-[#DDE2EA] dark:divide-[#283347]">
                {mergeItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">
                        {idx + 1}. {item.name}
                      </div>
                      <div className="text-[10.5px] font-mono text-[#5A6578]">
                        {item.pageCount} pages · {formatBytes(item.bytes.byteLength)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          setMergeItems((prev) => {
                            const next = prev.slice();
                            const [m] = next.splice(idx, 1);
                            next.splice(idx - 1, 0, m);
                            return next;
                          })
                        }
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === mergeItems.length - 1}
                        onClick={() =>
                          setMergeItems((prev) => {
                            const next = prev.slice();
                            const [m] = next.splice(idx, 1);
                            next.splice(idx + 1, 0, m);
                            return next;
                          })
                        }
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMergeItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="p-1 rounded text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium whitespace-nowrap">Output name</span>
                <input
                  type="text"
                  value={mergeOutName}
                  onChange={(e) => setMergeOutName(e.target.value)}
                  className="flex-1 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <button
                  type="button"
                  onClick={() => setSubPanel('grid')}
                  className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={mergeItems.length < 2 || busy}
                  onClick={() => void handleRunMerge(true)}
                  className="px-3 py-1.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium cursor-pointer disabled:opacity-40"
                >
                  Download
                </button>
                <button
                  type="button"
                  disabled={mergeItems.length < 2 || busy}
                  onClick={() => void handleRunMerge(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-xs font-semibold text-white cursor-pointer disabled:opacity-40"
                >
                  Merge & Open Tab
                </button>
              </div>
            </div>
          )}

          {subPanel === 'grid' && (
            <>
              {!pdfDoc ? (
                <div className="h-full flex items-center justify-center text-xs text-[#5A6578] dark:text-slate-400">
                  Rendering page thumbnails…
                </div>
              ) : (
                <div
                  className="grid gap-4 justify-items-center"
                  style={{
                    gridTemplateColumns: `repeat(auto-fill, minmax(${thumbWidth + 24}px, 1fr))`,
                  }}
                >
                  {Array.from({length: tab.numPages}, (_, i) => i + 1).map((pageNum) => {
                    const isSelected = selectedPages.includes(pageNum);
                    const isDropTarget =
                      dragOverPage === pageNum && dragPage !== pageNum;
                    return (
                      <div
                        key={`${tab.id}-${tab.version}-modal-p-${pageNum}`}
                        draggable={!busy}
                        onDragStart={() => setDragPage(pageNum)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverPage(pageNum);
                        }}
                        onDragLeave={() => {
                          if (dragOverPage === pageNum) setDragOverPage(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          void handleDropReorder(pageNum);
                        }}
                        onDragEnd={() => {
                          setDragPage(null);
                          setDragOverPage(null);
                        }}
                        onDoubleClick={() => {
                          onJumpToPage(pageNum);
                          onClose();
                        }}
                        className={`group flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-all select-none cursor-grab active:cursor-grabbing ${
                          isDropTarget
                            ? 'border-[#D93025] bg-[#D93025]/10 scale-[1.02]'
                            : isSelected
                              ? 'border-[#D93025] bg-white dark:bg-[#18202F] shadow-sm'
                              : 'border-transparent hover:bg-white/75 dark:hover:bg-[#18202F]/60'
                        }`}
                      >
                        <div
                          onClick={() => toggleSelect(pageNum)}
                          className="relative bg-white border border-[#D4DAE4] dark:border-[#283347] overflow-hidden cursor-pointer"
                        >
                          <ModalThumbCanvas
                            pdfDoc={pdfDoc}
                            pageNumber={pageNum}
                            targetWidth={thumbWidth}
                          />
                          <span className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity bg-[#141B29]/80 text-white rounded p-0.5">
                            <GripVertical className="w-3 h-3" />
                          </span>
                        </div>

                        <div className="w-full flex items-center justify-between px-0.5">
                          <button
                            type="button"
                            onClick={() => toggleSelect(pageNum)}
                            className={`w-4 h-4 rounded-xs border flex items-center justify-center cursor-pointer ${
                              isSelected
                                ? 'bg-[#D93025] border-[#D93025] text-white'
                                : 'bg-white dark:bg-[#18202F] border-[#94A3B8]'
                            }`}
                            aria-label={`Select page ${pageNum}`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </button>

                          <span className="text-[11px] font-mono tabular-nums text-[#141B29] dark:text-slate-200">
                            {pageNum}
                          </span>

                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRotate(90, [pageNum]);
                              }}
                              className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                              title="Rotate 90° right"
                              aria-label={`Rotate page ${pageNum}`}
                            >
                              <RotateCw className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRequestDelete([pageNum]);
                              }}
                              className="p-0.5 rounded text-[#5A6578] hover:text-[#DC2626] cursor-pointer"
                              title="Delete page (saves Safety Vault first)"
                              aria-label={`Delete page ${pageNum}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#161E2E] flex items-center justify-between text-xs text-[#5A6578] dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSelectedPages(
                  selectedPages.length === tab.numPages
                    ? []
                    : Array.from({length: tab.numPages}, (_, i) => i + 1)
                )
              }
              className="text-xs font-medium text-[#141B29] dark:text-slate-200 hover:text-[#D93025] cursor-pointer"
            >
              {selectedPages.length === tab.numPages ? 'Deselect all' : 'Select all'}
            </button>
            <span aria-hidden="true">·</span>
            <span className="hidden sm:inline">Double-click a page to jump in Reader</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setThumbWidth((w) => Math.max(100, w - 20))}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Smaller thumbnails"
            >
              <Minus className="w-3 h-3" />
            </button>
            <input
              type="range"
              min={100}
              max={220}
              step={10}
              value={thumbWidth}
              onChange={(e) => setThumbWidth(Number(e.target.value))}
              className="w-20 accent-[#D93025] cursor-pointer"
              aria-label="Thumbnail size"
            />
            <button
              type="button"
              onClick={() => setThumbWidth((w) => Math.min(220, w + 20))}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Larger thumbnails"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ModalThumbCanvas: React.FC<{
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
}> = React.memo(({pdfDoc, pageNumber, targetWidth}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => setInView(entries.some((e) => e.isIntersecting)),
      {rootMargin: '280px 0px'}
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let task: {cancel: () => void; promise: Promise<void>} | null = null;

    async function draw() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const base = page.getViewport({scale: 1});
        const scale = targetWidth / Math.max(1, base.width);
        const viewport = page.getViewport({scale});
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewport.width, viewport.height);
        task = page.render({canvas, canvasContext: ctx, viewport});
        await task.promise;
      } catch {
        // ignore cancelled render
      }
    }

    void draw();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdfDoc, pageNumber, targetWidth, inView]);

  return (
    <div
      ref={wrapperRef}
      style={{
        minWidth: targetWidth,
        minHeight: Math.round(targetWidth * 1.35),
      }}
      className="flex items-center justify-center bg-white"
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  );
});
ModalThumbCanvas.displayName = 'ModalThumbCanvas';
