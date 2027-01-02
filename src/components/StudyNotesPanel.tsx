import {VisualCornellSheet} from './VisualCornellSheet';
import {useLicense} from '../context/LicenseContext';
import {ProBadge} from './ProBadge';
import {VisualSketchCanvas} from './VisualSketchCanvas';
import {NoteBlockEditor} from './NoteBlockEditor';
import {MathInlineText} from './MathRichText';
import {InfiniteCanvasView} from './InfiniteCanvasView';
import {buildStructuredNoteFromHighlights} from '../engines/highlightsToNoteEngine';
import {createEmptyInfiniteCanvas} from '../engines/infiniteCanvasEngine';
import {createNoteBlock} from '../engines/noteBlocksEngine';
import {
  findBacklinksForNotebook,
  type PdfBacklinkSource,
} from '../engines/crossLinkEngine';
import {
  FoldersFirstExplorer,
  type ConfirmDeleteFolderState,
} from './FoldersFirstExplorer';
import {NotebooksShelf} from './NotebooksShelf';
import {
  exportSingleNotebookJson,
  exportWorkbookBundleJson,
  parseNotebookImportFile,
} from '../engines/notebookWorkbookEngine';
import {
  Bold,
  BookA,
  BookOpen,
  Check,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  FileType2,
  FolderOpen,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Link2,
  List,
  Package,
  Plus,
  Presentation,
  Search,
  Trash2,
  Type,
  Upload,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  extractLookupPhrase,
  extractWordAtPoint,
} from '../engines/dictionaryEngine';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {computeScaledFigureBox} from '../engines/pdfReflowEngine';
import {
  exportVisualCornellAsStandalonePdf,
  exportVisualSketchAsStandalonePdf,
} from '../engines/notebookPdfCreatorEngine';
import {
  exportNotePrintReadyPdf,
  exportNoteToDocx,
  exportNoteToFolioPack,
  exportNoteToObsidianMarkdown,
} from '../engines/noteExportEngine';
import {
  applyInlineFormat,
  createNoteEntry,
  exportNotebookToPdf,
  parseFormattedLines,
  parseStudyNotesBackup,
  searchStudyNotebooks,
  serializeStudyNotesBackup,
} from '../engines/studyNotesEngine';
import {
  createFolder,
  deleteFolder,
  listFolders,
  renameFolder,
  reorderFolders,
} from '../engines/vaultDb';
import type {
  NoteBlock,
  NotebookPaperStyle,
  PdfAnnotation,
  StudyNoteEntry,
  StudyNoteImage,
  StudyNoteTemplate,
  StudyNotebook,
  VaultFolder,
} from '../types/document';
import {downloadBlob, downloadPdfBytes} from '../utils/download';

interface StudyNotesPanelProps {
  open: boolean;
  onClose: () => void;
  notebooks: StudyNotebook[];
  activeNotebook: StudyNotebook | null;
  vaultFolders?: VaultFolder[];
  onFoldersChanged?: () => Promise<void> | void;
  currentPage: number;
  numPages: number;
  notebookMode: boolean;
  notebookPaper: NotebookPaperStyle;
  notebookLineHeight?: number;
  saveStatus: 'saved' | 'saving';
  onSelectNotebook: (id: string) => void;
  onCreateNotebook: (template?: StudyNoteTemplate) => void;
  onUpdateNotebook: (updated: StudyNotebook) => void;
  onDeleteNotebook: (id: string) => void;
  onRestoreBackup: (restored: StudyNotebook[]) => Promise<void>;
  onImportNotebooks?: (
    imported: StudyNotebook[],
    mode: 'merge' | 'copy'
  ) => Promise<void> | void;
  standalone?: boolean;
  onJumpToPage: (pageNumber: number) => void;
  onOpenExportedPdfTab?: (bytes: Uint8Array, fileName: string) => Promise<void>;
  /** Run 5C: Active PDF annotations for 1-click Highlights → Structured Note */
  pdfAnnotations?: PdfAnnotation[];
  onCreateNotebookWithBlocks?: (title: string, blocks: NoteBlock[]) => void;
  /** Run 6B/6E: Cross-links, Backlinks & One-Click Revision Slides */
  pdfBacklinkSources?: PdfBacklinkSource[];
  onOpenNoteLink?: (noteTitle: string) => void;
  onOpenPdfLink?: (pdfName: string, pageNumber: number) => void;
  onOpenRevisionSlides?: (notebook: StudyNotebook) => void;
  onDefineWordText?: (
    text: string,
    avoidRect?: {left: number; top: number; right: number; bottom: number}
  ) => void;
  openDictionaryOnDoubleClick?: boolean;
  onNotify: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

const TEMPLATES: {id: StudyNoteTemplate; label: string}[] = [
  {id: 'cornell', label: 'Cornell'},
  {id: 'blocks', label: 'Blocks'},
  {id: 'canvas', label: 'Canvas'},
  {id: 'sketch', label: 'Visual Sketch'},
  {id: 'blank', label: 'Blank'},
  {id: 'outline', label: 'Outline'},
  {id: 'qa', label: 'Q&A'},
  {id: 'twocolumn', label: 'Two-col'},
];

interface ActiveFieldTarget {
  kind: 'cue' | 'note' | 'summary';
  entryId?: string;
}

export const StudyNotesPanel: React.FC<StudyNotesPanelProps> = ({
  open,
  onClose,
  notebooks,
  activeNotebook,
  vaultFolders,
  onFoldersChanged,
  currentPage,
  numPages,
  notebookMode,
  notebookPaper,
  notebookLineHeight = 24,
  saveStatus,
  onSelectNotebook,
  onCreateNotebook,
  onUpdateNotebook,
  onDeleteNotebook,
  onRestoreBackup,
  onImportNotebooks,
  standalone = false,
  onJumpToPage,
  onOpenExportedPdfTab,
  pdfAnnotations = [],
  onCreateNotebookWithBlocks,
  pdfBacklinkSources = [],
  onOpenNoteLink,
  onOpenPdfLink,
  onOpenRevisionSlides,
  onDefineWordText,
  openDictionaryOnDoubleClick = false,
  onNotify,
}) => {
  const {isFeatureLocked, requirePro} = useLicense();
  const [revisionMode, setRevisionMode] = useState(false);
  const [backlinksExpanded, setBacklinksExpanded] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [summaryRevealed, setSummaryRevealed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [foldersViewOpen, setFoldersViewOpen] = useState(false);
  const [libraryDrawerTab, setLibraryDrawerTab] = useState<'shelf' | 'folders'>('shelf');
  const [localFolders, setLocalFolders] = useState<VaultFolder[]>([]);
  const [confirmDeleteFolder, setConfirmDeleteFolder] =
    useState<ConfirmDeleteFolderState | null>(null);
  const [notesCollapsed, setNotesCollapsed] = useState(false);
  const [expandedCanvas, setExpandedCanvas] = useState(false);
  const [panelWidthPx, setPanelWidthPx] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('ff_notes_panel_width_v1'));
      return saved >= 220 && saved <= 640 ? saved : 380;
    } catch {
      return 380;
    }
  });
  const [viewportW, setViewportW] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize, {passive: true});
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [exportingPdf, setExportingPdf] = useState(false);

  const activeFieldRef = useRef<ActiveFieldTarget | null>(null);
  const activeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const attachImageInputRef = useRef<HTMLInputElement | null>(null);
  const attachImageEntryIdRef = useRef<string | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const lastNotesTapRef = useRef<{time: number; x: number; y: number} | null>(null);

  // Close export popover on outside click or Escape
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [exportMenuOpen]);

  // Reset reveal state when switching notebooks or toggling revision mode
  useEffect(() => {
    setRevealedIds({});
    setSummaryRevealed(false);
  }, [activeNotebook?.id, revisionMode]);

  const searchHits = useMemo(
    () => (searchOpen ? searchStudyNotebooks(notebooks, searchQuery) : []),
    [notebooks, searchOpen, searchQuery]
  );

  const backlinks = useMemo(
    () =>
      activeNotebook
        ? findBacklinksForNotebook(activeNotebook, notebooks, pdfBacklinkSources)
        : null,
    [activeNotebook, notebooks, pdfBacklinkSources]
  );

  useEffect(() => {
    if (!open || vaultFolders) return;
    void listFolders()
      .then((list) => setLocalFolders(list))
      .catch(() => {});
  }, [open, vaultFolders]);

  const effectiveFolders = vaultFolders ?? localFolders;
  const noteExplorerItems = useMemo(
    () =>
      notebooks.map((nb) => ({
        id: nb.id,
        name: nb.title || 'Untitled Notes',
        subtitle: `${nb.entries.length} ${nb.entries.length === 1 ? 'row' : 'rows'}`,
        extension: nb.template,
        updatedAt: nb.updatedAt,
        folderId: nb.folderId ?? null,
      })),
    [notebooks]
  );

  if (!open || !activeNotebook) return null;

  const unitPx = Math.max(20, Math.min(32, Math.round(notebookLineHeight || 24)));
  const isHandwriting = activeNotebook.font === 'handwriting';
  const noteFontSizePx = isHandwriting
    ? Math.round(unitPx * 0.64)
    : Math.round(unitPx * 0.56);

  const gridSurfaceClass =
    notebookPaper === 'ruled' ||
    notebookPaper === 'cornell' ||
    notebookPaper === 'twocolumn'
      ? 'ff-nb-ruled-surface'
      : notebookPaper === 'grid'
        ? 'ff-nb-grid-surface'
        : notebookPaper === 'dotted'
          ? 'ff-nb-dotted-surface'
          : '';

  const fontClass = isHandwriting ? 'font-handwriting' : '';
  const fieldGridStyle: React.CSSProperties = {
    lineHeight: `${unitPx}px`,
    fontSize: `${noteFontSizePx}px`,
    paddingTop: 0,
    paddingBottom: 0,
  };

  const paperBgClass = notebookMode
    ? 'ff-notebook-paper'
    : 'bg-white dark:bg-[#151C28]';

  const patchNotebook = (patch: Partial<StudyNotebook>) => {
    onUpdateNotebook({
      ...activeNotebook,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const patchEntry = (entryId: string, patch: Partial<StudyNoteEntry>) => {
    const now = Date.now();
    patchNotebook({
      entries: activeNotebook.entries.map((e) =>
        e.id === entryId ? {...e, ...patch, updatedAt: now} : e
      ),
    });
  };

  const addEntry = () => {
    const entry = createNoteEntry({
      cue: '',
      note: '',
      pageNumber: currentPage,
    });
    patchNotebook({
      entries: [...activeNotebook.entries, entry],
    });
  };

  const deleteEntry = (entryId: string) => {
    const remaining = activeNotebook.entries.filter((e) => e.id !== entryId);
    patchNotebook({
      entries:
        remaining.length > 0
          ? remaining
          : [createNoteEntry({pageNumber: currentPage})],
    });
  };

  const handleApplyFormat = (format: 'bold' | 'bullet' | 'highlight') => {
    const target = activeFieldRef.current;
    const el = activeTextareaRef.current;
    if (!target || !el) {
      onNotify('info', 'Click inside a cue, note, or summary field first to format text.');
      return;
    }

    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const {nextValue, nextStart, nextEnd} = applyInlineFormat(
      el.value,
      start,
      end,
      format
    );

    if (target.kind === 'summary') {
      patchNotebook({summary: nextValue});
    } else if (target.entryId) {
      patchEntry(target.entryId, {[target.kind]: nextValue});
    }

    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextStart, nextEnd);
    });
  };

  const handleMeaningFromNotes = (btnEl?: HTMLElement | null) => {
    if (!onDefineWordText) return;
    const ta = activeTextareaRef.current;
    if (ta && ta.selectionEnd > ta.selectionStart) {
      const selected = extractLookupPhrase(
        ta.value.slice(ta.selectionStart, ta.selectionEnd)
      );
      if (selected) {
        const r = ta.getBoundingClientRect();
        onDefineWordText(selected, {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
        });
        return;
      }
    }
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
      const selected = extractLookupPhrase(sel.toString());
      if (selected) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        onDefineWordText(
          selected,
          r.width > 0 || r.height > 0
            ? {left: r.left, top: r.top, right: r.right, bottom: r.bottom}
            : undefined
        );
        return;
      }
    }
    const r = btnEl?.getBoundingClientRect();
    onDefineWordText(
      '',
      r ? {left: r.left, top: r.top, right: r.right, bottom: r.bottom} : undefined
    );
  };

  const handleNotesSheetDoubleLookup = (
    clientX: number,
    clientY: number,
    target: EventTarget | null
  ) => {
    if (!onDefineWordText) return;
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
      const start = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? 0;
      if (end > start) {
        const cleaned = extractLookupPhrase(target.value.slice(start, end));
        if (cleaned) {
          const r = target.getBoundingClientRect();
          onDefineWordText(cleaned, {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
          });
        }
      }
      return;
    }
    if (
      target instanceof Element &&
      target.closest('button, select, [data-sticky-note]')
    ) {
      return;
    }
    const hit = extractWordAtPoint(clientX, clientY);
    if (hit) {
      onDefineWordText(hit.word, hit.rect);
    }
  };

  const handleExportObsidianMarkdown = () => {
    if (!requirePro('office-convert', 'Obsidian Markdown (.md) Export')) return;
    const {markdown, fileName} = exportNoteToObsidianMarkdown(activeNotebook);
    downloadBlob(
      new Blob([markdown], {type: 'text/markdown;charset=utf-8'}),
      fileName
    );
    setExportMenuOpen(false);
    onNotify(
      'success',
      'Exported Obsidian Markdown (.md)',
      `Saved ${fileName} with frontmatter, callouts & [[wikilinks]].`
    );
  };

  const handleExportPrintReadyPdf = async (openAsNewTab = false) => {
    if (!requirePro('office-convert', 'Print-Ready PDF (Cover + TOC)')) return;
    setExportingPdf(true);
    try {
      const {bytes, fileName, pageCount} = await exportNotePrintReadyPdf(
        activeNotebook,
        {
          includeCover: true,
          includeToc: true,
          includePageNumbers: true,
        }
      );
      if (openAsNewTab && onOpenExportedPdfTab) {
        await onOpenExportedPdfTab(bytes, fileName);
        downloadPdfBytes(bytes, fileName);
        setExportMenuOpen(false);
        onNotify(
          'success',
          'Exported Print-Ready PDF',
          `Opened ${fileName} (${pageCount} pages, cover + TOC) & saved locally.`
        );
      } else {
        downloadPdfBytes(bytes, fileName);
        setExportMenuOpen(false);
        onNotify(
          'success',
          'Exported Print-Ready PDF',
          `Saved ${fileName} (${pageCount} pages with cover, TOC & page numbers).`
        );
      }
    } catch (err) {
      onNotify(
        'error',
        'Print-Ready PDF export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportWordDocx = async () => {
    if (!requirePro('office-convert', 'Word Document (.docx) Export')) return;
    setExportingPdf(true);
    try {
      const {bytes, fileName} = await exportNoteToDocx(activeNotebook);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      downloadBlob(
        new Blob([copy], {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        fileName
      );
      setExportMenuOpen(false);
      onNotify(
        'success',
        'Exported Word Document (.docx)',
        `Saved ${fileName} with headings, shaded callouts, tables & page numbers.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Word (.docx) export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportFolioPack = async () => {
    setExportingPdf(true);
    try {
      const {bytes, fileName} = await exportNoteToFolioPack(activeNotebook, {
        numPages,
      });
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      downloadBlob(
        new Blob([copy], {type: 'application/octet-stream'}),
        fileName
      );
      setExportMenuOpen(false);
      onNotify(
        'success',
        'Exported Study Pack (.folio)',
        `Saved ${fileName} — importable into any FolioForge instance offline.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Study Pack (.folio) export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const appendImageFileToEntry = async (entryId: string, file: File) => {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode pasted image.'));
        el.src = dataUrl;
      });

      const maxDim = 1100;
      const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
      const outW = Math.max(1, Math.round(img.naturalWidth * scale));
      const outH = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(img, 0, 0, outW, outH);
      const isPng = file.type === 'image/png';
      const encoded = isPng
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', 0.86);

      const nextImg: StudyNoteImage = {
        id: `nimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl: encoded,
        width: outW,
        height: outH,
        caption: '',
      };

      const targetEntry = activeNotebook.entries.find((e) => e.id === entryId);
      if (!targetEntry) return;
      patchEntry(entryId, {
        images: [...(targetEntry.images ?? []), nextImg],
      });
      onNotify('success', 'Image added to note (snapped to line grid)');
    } catch (err) {
      onNotify(
        'error',
        'Could not add image',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleEntryPaste = (
    entryId: string,
    e: React.ClipboardEvent<HTMLTextAreaElement>
  ) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void appendImageFileToEntry(entryId, file);
          return;
        }
      }
    }
  };

  const handleUpdateEntryImageCaption = (
    entryId: string,
    imageId: string,
    caption: string
  ) => {
    const entry = activeNotebook.entries.find((e) => e.id === entryId);
    if (!entry || !entry.images) return;
    patchEntry(entryId, {
      images: entry.images.map((im) =>
        im.id === imageId ? {...im, caption} : im
      ),
    });
  };

  const handleDeleteEntryImage = (entryId: string, imageId: string) => {
    const entry = activeNotebook.entries.find((e) => e.id === entryId);
    if (!entry || !entry.images) return;
    patchEntry(entryId, {
      images: entry.images.filter((im) => im.id !== imageId),
    });
  };

  const handleExportPdf = async (openAsNewTab = false) => {
    setExportingPdf(true);
    try {
      let pdfBytes: Uint8Array;
      if (activeNotebook.template === 'cornell') {
        pdfBytes = await exportVisualCornellAsStandalonePdf(activeNotebook, {
          pageSize: 'A4',
        });
      } else if (activeNotebook.template === 'sketch') {
        pdfBytes = await exportVisualSketchAsStandalonePdf(activeNotebook, {
          pageSize: 'A4',
        });
      } else {
        pdfBytes = await exportNotebookToPdf(activeNotebook, {
          paperStyle: notebookPaper,
          creamPaper: true,
          lineHeightPx: unitPx,
        });
      }
      const slug = (activeNotebook.title || 'study-notes')
        .toLowerCase()
        .replace(/[^a-z0-9\u0900-\u097f]+/gi, '-')
        .replace(/^-|-$/g, '');
      const fileName = `${slug || 'study-notes'}-notes.pdf`;
      if (openAsNewTab && onOpenExportedPdfTab) {
        await onOpenExportedPdfTab(pdfBytes, fileName);
        downloadPdfBytes(pdfBytes, fileName);
        setExportMenuOpen(false);
        onNotify(
          'success',
          'Exported notes as New PDF',
          `Opened "${fileName}" in a new tab & saved locally.`
        );
      } else {
        downloadPdfBytes(pdfBytes, fileName);
        setExportMenuOpen(false);
        onNotify('success', 'Exported study notes as PDF');
      }
    } catch (err) {
      onNotify(
        'error',
        'PDF export failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleBackupAll = () => {
    const json = serializeStudyNotesBackup(notebooks);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      `folioforge-notes-backup-${stamp}.json`
    );
    setExportMenuOpen(false);
    onNotify(
      'success',
      `Backed up ${notebooks.length} notebook${notebooks.length === 1 ? '' : 's'}`
    );
  };

  const handleExportSingleNotebook = () => {
    const {json, fileName} = exportSingleNotebookJson(activeNotebook);
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      fileName
    );
    setExportMenuOpen(false);
    onNotify('success', `Exported "${activeNotebook.title}"`, fileName);
  };

  const handleExportAllWorkbook = () => {
    const {json, fileName} = exportWorkbookBundleJson(notebooks, {
      title: 'FolioForge Study Workbook',
    });
    downloadBlob(
      new Blob([json], {type: 'application/json;charset=utf-8'}),
      fileName
    );
    setExportMenuOpen(false);
    onNotify(
      'success',
      `Exported ${notebooks.length} notebook${notebooks.length === 1 ? '' : 's'} as workbook`,
      fileName
    );
  };

  const handleRestoreFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsedBundle = parseNotebookImportFile(text);
      if (parsedBundle.valid) {
        if (onImportNotebooks) {
          await onImportNotebooks(parsedBundle.notebooks, 'merge');
        } else {
          await onRestoreBackup(parsedBundle.notebooks);
        }
        setExportMenuOpen(false);
        onNotify(
          'success',
          `Imported ${parsedBundle.notebooks.length} notebook${parsedBundle.notebooks.length === 1 ? '' : 's'}`,
          parsedBundle.kind === 'workbook' ? parsedBundle.title : undefined
        );
        return;
      }
      const {notebooks: parsed, error} = parseStudyNotesBackup(text);
      if (error) {
        onNotify('error', 'Import failed', parsedBundle.error || error);
        return;
      }
      await onRestoreBackup(parsed);
      setExportMenuOpen(false);
      onNotify(
        'success',
        `Restored ${parsed.length} notebook${parsed.length === 1 ? '' : 's'}`
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not read file',
        err instanceof Error ? err.message : String(err)
      );
    }
  };

  const handleJump = (pageNumber: number) => {
    const clamped = Math.max(1, Math.min(numPages, pageNumber));
    onJumpToPage(clamped);
    // On phones, close the full-screen notes sheet so the jumped PDF page is immediately visible
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      onClose();
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({...prev, [id]: !prev[id]}));
  };

  const nonEmptyEntries = activeNotebook.entries.filter(
    (e) =>
      e.cue.trim() ||
      e.note.trim() ||
      (Array.isArray(e.images) && e.images.length > 0)
  );
  const revealedCount = nonEmptyEntries.filter((e) => revealedIds[e.id]).length;

  const isTwoCol =
    activeNotebook.template === 'cornell' ||
    activeNotebook.template === 'twocolumn';

  return (
    <aside
      data-study-notes-panel="true"
      aria-label="Study Notes"
      style={{
        '--nb-unit': `${unitPx}px`,
        ...(viewportW >= 768 && !standalone
          ? {
              width: notesCollapsed
                ? '36px'
                : `${Math.max(220, Math.min(expandedCanvas ? Math.floor(viewportW * 0.45) : panelWidthPx, Math.floor(viewportW * 0.45)))}px`,
              maxWidth: '45vw',
            }
          : {}),
      } as React.CSSProperties}
      className={
        standalone
          ? 'flex-1 min-h-0 w-full min-w-0 flex flex-col relative bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 select-text overflow-hidden'
          : 'fixed inset-0 z-40 md:static md:inset-auto md:z-10 w-full min-w-0 shrink-0 flex flex-col relative border-l border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] text-[#141B29] dark:text-slate-100 select-text overflow-hidden'
      }
    >
      {/* Desktop resize handle (left edge) */}
      {!standalone && !notesCollapsed && viewportW >= 768 && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize notes panel"
          onPointerDown={(e) => {
            e.preventDefault();
            const startX = e.clientX;
            const startW = Math.max(220, Math.min(panelWidthPx, Math.floor(viewportW * 0.45)));
            const onMove = (ev: PointerEvent) => {
              const maxW = Math.max(220, Math.floor(window.innerWidth * 0.45));
              const nextW = Math.max(220, Math.min(maxW, startW + (startX - ev.clientX)));
              setPanelWidthPx(nextW);
              try {
                localStorage.setItem('ff_notes_panel_width_v1', String(nextW));
              } catch {}
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          }}
          className="hidden md:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-[#D93025]/40 z-20"
          title="Drag to resize notes panel (max 45%)"
        />
      )}
      {notesCollapsed && viewportW >= 768 ? (
        <div className="flex-1 flex flex-col items-center py-3 gap-2">
          <button
            type="button"
            onClick={() => setNotesCollapsed(false)}
            className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-[#D93025] cursor-pointer"
            title="Expand Notes Panel"
            aria-label="Expand Notes Panel"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span
            style={{writingMode: 'vertical-rl'}}
            className="text-[10px] font-semibold tracking-wider uppercase text-slate-500 rotate-180 select-none"
          >
            Notes
          </span>
        </div>
      ) : (
        <>
      <input
        ref={restoreInputRef}
        type="file"
        accept=".json,.notebook.json,.workbook.json,application/json"
        className="hidden"
        onChange={(e) => {
          void handleRestoreFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={attachImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetId = attachImageEntryIdRef.current;
          if (file && targetId) {
            void appendImageFileToEntry(targetId, file);
          }
          e.target.value = '';
        }}
      />

      {/* Top Panel Header (two clean rows so actions never clip above the panel on tablets) */}
      <div className="border-b border-[#E2E8F0] dark:border-[#243044] shrink-0 select-none bg-white dark:bg-[#151C28]">
        {/* Row 1: Notebook switcher + Save status + Close */}
        <div className="h-10 px-2.5 flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <BookOpen className="w-4 h-4 text-[#D93025] shrink-0" />
            <select
              value={activeNotebook.id}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  onCreateNotebook(activeNotebook.template);
                } else {
                  onSelectNotebook(e.target.value);
                }
              }}
              className="min-w-0 flex-1 max-w-[240px] h-7 rounded-md border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] px-1.5 text-xs font-semibold truncate focus:outline-none focus:border-[#D93025] cursor-pointer"
              aria-label="Select study notebook"
            >
              {notebooks.map((nb) => (
                <option key={nb.id} value={nb.id}>
                  {nb.title || 'Untitled Notes'}
                </option>
              ))}
              <option value="__new__">+ New study sheet…</option>
            </select>

            <span className="text-[10.5px] text-[#64748B] dark:text-slate-400 whitespace-nowrap shrink-0">
              {saveStatus === 'saving' ? 'Saving…' : 'Saved'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer shrink-0"
            title="Close Notes"
            aria-label="Close Study Notes"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Row 2: Single-line horizontally scrollable actions (zero clipping, zero wrapping) */}
        <div className="px-2 py-1 border-t border-[#E2E8F0]/70 dark:border-[#243044]/70 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setRevisionMode((v) => !v)}
            className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              revisionMode
                ? 'bg-[#D93025] text-white'
                : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
            }`}
            title="Revision mode: hide notes and tap cues to reveal"
            aria-pressed={revisionMode}
          >
            {revisionMode ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>Revise</span>
          </button>

          {onOpenRevisionSlides && (
            <button
              type="button"
              data-revision-slides-btn="true"
              onClick={() => onOpenRevisionSlides(activeNotebook)}
              className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#D93025] transition-colors cursor-pointer whitespace-nowrap"
              title="One-Click Revision Slides (auto-splits by H1/H2 with laser pointer)"
            >
              <Presentation className="w-3.5 h-3.5 text-[#D93025]" />
              <span>Slides</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setFoldersViewOpen((v) => !v)}
            className={`h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              foldersViewOpen
                ? 'bg-[#D93025] text-white'
                : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
            }`}
            title="Browse Notebooks shelf, import/export workbooks, and organize folders"
            aria-pressed={foldersViewOpen}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Notebooks</span>
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              searchOpen
                ? 'bg-[#D93025]/10 text-[#D93025]'
                : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
            }`}
            title="Search across all notes"
            aria-label="Search across all notes"
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              patchNotebook({
                font:
                  activeNotebook.font === 'handwriting'
                    ? 'normal'
                    : 'handwriting',
              })
            }
            className={`h-7 w-7 rounded-md inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isHandwriting
                ? 'bg-[#D93025]/10 text-[#D93025]'
                : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
            }`}
            title={
              isHandwriting
                ? 'Font: Handwriting (click for Normal)'
                : 'Font: Normal (click for Handwriting)'
            }
            aria-label="Toggle handwriting or normal font"
          >
            <Type className="w-3.5 h-3.5" />
          </button>
          </div>

          {/* Export & Backup Menu */}
          <div ref={exportMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className={`h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                exportMenuOpen
                  ? 'bg-[#D93025]/10 text-[#D93025]'
                  : 'text-[#475569] dark:text-slate-300 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]'
              }`}
              title="Export & Backup notes"
              aria-label="Export and Backup notes"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>

            {exportMenuOpen && (
              <div
                data-note-export-menu="true"
                className="absolute right-0 top-9 z-50 w-60 rounded-xl bg-white/95 dark:bg-[#161E2E]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-1.5 text-xs ff-popover-enter"
              >
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Export Note (4 Formats)
                </div>
                <button
                  type="button"
                  disabled={exportingPdf}
                  data-export-print-pdf="true"
                  onClick={() => void handleExportPrintReadyPdf(true)}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-50 font-semibold text-[#D93025]"
                >
                  <FileDown className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span>{exportingPdf ? 'Exporting…' : 'Print-Ready PDF'}</span>
                      {isFeatureLocked('office-convert') && <ProBadge compact />}
                    </div>
                    <div className="text-[10px] font-normal text-[#64748B] dark:text-slate-400">
                      Cover, TOC, page numbers & vectors
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  data-export-obsidian-md="true"
                  onClick={handleExportObsidianMarkdown}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span>Obsidian Markdown (.md)</span>
                      {isFeatureLocked('office-convert') && <ProBadge compact />}
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                      YAML, [[links]], callouts & LaTeX
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  data-export-word-docx="true"
                  onClick={() => void handleExportWordDocx()}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-50"
                >
                  <FileType2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 font-medium">
                      <span>Word Document (.docx)</span>
                      {isFeatureLocked('office-convert') && <ProBadge compact />}
                    </div>
                    <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                      Styled headings, callouts & tables
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  data-export-folio-pack="true"
                  onClick={() => void handleExportFolioPack()}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-50"
                >
                  <Package className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium">Study Pack (.folio)</div>
                    <div className="text-[10px] text-[#64748B] dark:text-slate-400">
                      Shareable offline FolioForge pack
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportPdf(false)}
                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left disabled:opacity-50 text-[11px] text-[#475569] dark:text-slate-300"
                >
                  <FileDown className="w-3.5 h-3.5 shrink-0" />
                  <span>Quick Sheet PDF (no cover)</span>
                </button>
                <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Notebooks &amp; Workbooks
                </div>
                <button
                  type="button"
                  onClick={handleExportSingleNotebook}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                  <span>Export this notebook (.notebook.json)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAllWorkbook}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
                >
                  <Package className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300 shrink-0" />
                  <span>Export workbook bundle (.workbook.json)</span>
                </button>
                <button
                  type="button"
                  onClick={handleBackupAll}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
                >
                  <Download className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300" />
                  <span>Backup all notes (.json)</span>
                </button>
                <button
                  type="button"
                  onClick={() => restoreInputRef.current?.click()}
                  className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] cursor-pointer text-left"
                >
                  <Upload className="w-3.5 h-3.5 text-[#475569] dark:text-slate-300" />
                  <span>Import notebook / workbook / backup</span>
                </button>
                {notebooks.length > 1 && (
                  <>
                    <div className="h-px bg-[#E2E8F0] dark:bg-[#243044] my-1" />
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        onDeleteNotebook(activeNotebook.id);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg flex items-center gap-2 text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete this sheet</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {foldersViewOpen ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-1">
            <div className="inline-flex rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-0.5">
              <button
                type="button"
                onClick={() => setLibraryDrawerTab('shelf')}
                className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  libraryDrawerTab === 'shelf'
                    ? 'bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-white shadow-xs'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
                }`}
              >
                Shelf
              </button>
              <button
                type="button"
                onClick={() => setLibraryDrawerTab('folders')}
                className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  libraryDrawerTab === 'folders'
                    ? 'bg-white dark:bg-[#161E2E] text-[#141B29] dark:text-white shadow-xs'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
                }`}
              >
                Folders
              </button>
            </div>
            <button
              type="button"
              onClick={() => setFoldersViewOpen(false)}
              className="text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer whitespace-nowrap"
            >
              Back to active note
            </button>
          </div>
          {libraryDrawerTab === 'shelf' ? (
            <NotebooksShelf
              notebooks={notebooks}
              activeNotebookId={activeNotebook.id}
              folders={effectiveFolders}
              compact={!standalone}
              onSelectNotebook={(id) => {
                onSelectNotebook(id);
                setFoldersViewOpen(false);
              }}
              onCreateNotebook={(tpl) => {
                onCreateNotebook(tpl);
                setFoldersViewOpen(false);
              }}
              onDeleteNotebook={onDeleteNotebook}
              onImportNotebooks={async (imported, mode) => {
                if (onImportNotebooks) {
                  await onImportNotebooks(imported, mode);
                } else {
                  await onRestoreBackup(imported);
                }
              }}
              onNotify={onNotify}
            />
          ) : (
          <FoldersFirstExplorer
            items={noteExplorerItems}
            folders={effectiveFolders}
            compact
            emptyLabel="No study notes in this folder yet."
            searchPlaceholder="Search study notes across folders..."
            showFilterChips={false}
            showFavorites={false}
            showConvertedFilter={false}
            showSort={false}
            showSize={false}
            showDelete={notebooks.length > 1}
            onOpenItem={(item) => {
              onSelectNotebook(item.id);
              setFoldersViewOpen(false);
            }}
            onMoveItems={(ids, folderId) => {
              const idSet = new Set(ids);
              for (const nb of notebooks) {
                if (idSet.has(nb.id)) {
                  onUpdateNotebook({
                    ...nb,
                    folderId,
                    updatedAt: Date.now(),
                  });
                }
              }
              const destName = folderId
                ? effectiveFolders.find((f) => f.id === folderId)?.name ?? 'folder'
                : 'Not in a folder';
              onNotify('success', `Moved ${ids.length} note${ids.length === 1 ? '' : 's'} to ${destName}`);
            }}
            onDeleteItem={
              notebooks.length > 1
                ? (item) => onDeleteNotebook(item.id)
                : undefined
            }
            onCreateFolder={async (name, color, parentId) => {
              const created = await createFolder(name, color, parentId);
              if (onFoldersChanged) {
                await onFoldersChanged();
              } else {
                setLocalFolders(await listFolders());
              }
              onNotify('success', `Created folder "${created.name}"`);
              return created;
            }}
            onRenameFolder={async (id, name, color) => {
              await renameFolder(id, name, color);
              if (onFoldersChanged) {
                await onFoldersChanged();
              } else {
                setLocalFolders(await listFolders());
              }
              onNotify('success', `Renamed folder to "${name}"`);
            }}
            onDeleteFolder={async (id, name) => {
              await deleteFolder(id);
              for (const nb of notebooks) {
                if (nb.folderId === id) {
                  onUpdateNotebook({
                    ...nb,
                    folderId: null,
                    updatedAt: Date.now(),
                  });
                }
              }
              if (onFoldersChanged) {
                await onFoldersChanged();
              } else {
                setLocalFolders(await listFolders());
              }
              onNotify(
                'info',
                `Deleted folder "${name}"`,
                'Notes moved safely to Not in a folder.'
              );
            }}
            onReorderFolders={async (orderedIds) => {
              await reorderFolders(orderedIds);
              if (onFoldersChanged) {
                await onFoldersChanged();
              } else {
                setLocalFolders(await listFolders());
              }
            }}
            confirmDeleteFolder={confirmDeleteFolder}
            onConfirmDeleteFolderChange={setConfirmDeleteFolder}
          />
          )}
        </div>
      ) : (
        <>
      {/* Cross-Notebook Search Drawer */}
      {searchOpen && (
        <div className="px-3 py-2 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] space-y-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search across all study notes…"
              autoFocus
              className="flex-1 bg-transparent text-xs focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-0.5 text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchQuery.trim() && (
            <div className="max-h-40 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#243044]">
              {searchHits.length === 0 ? (
                <div className="py-2 text-[11px] text-[#64748B] dark:text-slate-400">
                  No matching notes found.
                </div>
              ) : (
                searchHits.slice(0, 20).map((hit, i) => (
                  <button
                    key={`${hit.notebookId}-${hit.entryId ?? hit.matchField}-${i}`}
                    type="button"
                    onClick={() => {
                      onSelectNotebook(hit.notebookId);
                      if (hit.pageNumber) handleJump(hit.pageNumber);
                      setSearchOpen(false);
                    }}
                    className="w-full py-1.5 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="truncate">{hit.notebookTitle}</span>
                      {hit.pageNumber && (
                        <span className="font-mono tabular-nums text-[#D93025] shrink-0">
                          p. {hit.pageNumber}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                      {hit.snippet}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Template Switcher + Formatting Bar (single clean scrollable row) */}
      <div className="px-2 py-1 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#111723] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 select-none min-w-0">
        <div className="flex items-center gap-0.5 shrink-0">
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => patchNotebook({template: t.id})}
              className={`h-6 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeNotebook.template === t.id
                  ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <span className="w-px h-4 bg-[#E2E8F0] dark:bg-[#243044] shrink-0" />

        <button
          type="button"
          data-highlights-to-note-btn="true"
          onClick={() => {
            const res = buildStructuredNoteFromHighlights({
              docName: activeNotebook.docName || activeNotebook.title || 'PDF',
              annotations: pdfAnnotations,
              groupBy: 'colour',
            });
            if (res.highlightCount === 0) {
              onNotify(
                'info',
                'No text highlights found yet',
                'Highlight text in the PDF (Blue=Definition, Purple=Formula, Red=Trap, Yellow=Key, Green=Example), then click again.'
              );
              return;
            }
            if (onCreateNotebookWithBlocks) {
              onCreateNotebookWithBlocks(res.title, res.blocks);
            } else {
              patchNotebook({
                template: 'blocks',
                blocks: res.blocks,
              });
            }
            onNotify(
              'success',
              `Built structured note from ${res.highlightCount} highlight${res.highlightCount === 1 ? '' : 's'}`,
              'Mapped by colour with clickable [[p.N]] page citations.'
            );
          }}
          title="One-click rule-based Highlights → Structured Note (Blue=Definition, Purple=Formula, Red=Exam Trap, Yellow=Key, Green=Example)"
          className="h-6 px-2 rounded-md border border-[#DCE1EA] dark:border-[#2C3548] bg-white dark:bg-[#1B2230] text-[11px] font-semibold text-[#141B29] dark:text-[#EDF1F7] hover:border-[#D93025] hover:text-[#D93025] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Highlighter className="w-3 h-3 text-[#D93025]" />
          <span>Highlights → Note</span>
        </button>

        {!revisionMode && (
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleApplyFormat('bold')}
              className="h-6 w-6 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] inline-flex items-center justify-center text-[#475569] dark:text-slate-300 cursor-pointer"
              title="Bold (**text**)"
              aria-label="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleApplyFormat('bullet')}
              className="h-6 w-6 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] inline-flex items-center justify-center text-[#475569] dark:text-slate-300 cursor-pointer"
              title="Bullet list (- item)"
              aria-label="Bullet list"
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleApplyFormat('highlight')}
              className="h-6 w-6 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] inline-flex items-center justify-center text-[#475569] dark:text-slate-300 cursor-pointer"
              title="Highlight (==text==)"
              aria-label="Highlight text"
            >
              <Highlighter className="w-3.5 h-3.5" />
            </button>
            {onDefineWordText && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => handleMeaningFromNotes(e.currentTarget)}
                className="h-6 px-1.5 rounded hover:bg-[#E2E8F0] dark:hover:bg-[#1E293B] inline-flex items-center gap-1 text-[10px] font-medium text-[#475569] dark:text-slate-300 hover:text-[#D93025] cursor-pointer whitespace-nowrap"
                title="Dictionary & Hindi/Punjabi Translate (select a word first, or click to type)"
                aria-label="Meaning"
              >
                <BookA className="w-3.5 h-3.5 text-[#D93025]" />
                <span className="hidden sm:inline">Meaning</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewMode((v) => !v)}
              className={`h-6 px-1.5 rounded text-[10px] font-semibold cursor-pointer whitespace-nowrap ml-0.5 ${
                previewMode
                  ? 'bg-[#D93025]/10 text-[#D93025]'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-white'
              }`}
              title="Toggle formatted reading view"
            >
              {previewMode ? 'Edit' : 'View'}
            </button>
          </div>
        )}
      </div>

      {/* Main Scrollable Study Sheet */}
      <div
        onDoubleClick={(e) => {
          if (openDictionaryOnDoubleClick) {
            handleNotesSheetDoubleLookup(e.clientX, e.clientY, e.target);
          }
        }}
        onTouchEnd={(e) => {
          if (!openDictionaryOnDoubleClick) {
            lastNotesTapRef.current = null;
            return;
          }
          const touch = e.changedTouches[0];
          if (!touch) return;
          const now = Date.now();
          const prev = lastNotesTapRef.current;
          if (
            prev &&
            now - prev.time < 320 &&
            Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) < 26
          ) {
            lastNotesTapRef.current = null;
            handleNotesSheetDoubleLookup(touch.clientX, touch.clientY, e.target);
            return;
          }
          lastNotesTapRef.current = {
            time: now,
            x: touch.clientX,
            y: touch.clientY,
          };
        }}
        className={`flex-1 min-h-0 overflow-y-auto relative ${paperBgClass}`}
      >
        {/* Authentic register left red margin line when Notebook theme is on */}
        {notebookMode && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-3 ff-notebook-margin-line z-0"
          />
        )}

        <div className={`relative z-10 ${notebookMode ? 'pl-6 pr-3.5' : 'px-3.5'} py-3 space-y-3`}>
          {/* Title, Subject & Date Header */}
          <div className="space-y-1.5">
            <input
              type="text"
              value={activeNotebook.title}
              onChange={(e) => patchNotebook({title: e.target.value})}
              placeholder="Topic or chapter title…"
              className={`w-full bg-transparent font-bold text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none ${
                isHandwriting ? 'font-handwriting text-xl' : 'text-base'
              }`}
            />
            <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
              <input
                type="text"
                value={activeNotebook.subject}
                onChange={(e) => patchNotebook({subject: e.target.value})}
                placeholder="Subject (e.g. History, Physics)"
                className="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-[#D93025] py-0.5 text-xs text-[#334155] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none"
              />
              <span aria-hidden="true">·</span>
              <input
                type="date"
                value={activeNotebook.date}
                onChange={(e) => patchNotebook({date: e.target.value})}
                className="bg-transparent text-[11px] font-mono tabular-nums text-[#475569] dark:text-slate-300 focus:outline-none cursor-pointer"
                aria-label="Study date"
              />
            </div>
          </div>

          <div
            className={
              notebookMode
                ? 'ff-notebook-header-rule'
                : 'h-px bg-[#E2E8F0] dark:bg-[#243044]'
            }
          />

          {/* Revision Mode Banner */}
          {revisionMode && (
            <div className="flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-[#D93025]/[0.07] dark:bg-[#D93025]/15 text-xs">
              <span className="text-[#141B29] dark:text-slate-100 font-medium">
                Tap any cue to reveal notes ·{' '}
                <span className="font-mono tabular-nums text-[#D93025]">
                  {revealedCount}/{nonEmptyEntries.length}
                </span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const all: Record<string, boolean> = {};
                    nonEmptyEntries.forEach((e) => {
                      all[e.id] = true;
                    });
                    setRevealedIds(all);
                    setSummaryRevealed(true);
                  }}
                  className="text-[11px] font-semibold text-[#D93025] hover:underline cursor-pointer"
                >
                  Reveal all
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRevealedIds({});
                    setSummaryRevealed(false);
                  }}
                  className="text-[11px] font-medium text-[#64748B] dark:text-slate-300 hover:underline cursor-pointer"
                >
                  Hide
                </button>
              </div>
            </div>
          )}

          {activeNotebook.template === 'cornell' && !revisionMode ? (
            <VisualCornellSheet
              notebook={activeNotebook}
              currentPage={currentPage}
              expanded={expandedCanvas}
              onToggleExpand={() => setExpandedCanvas((v) => !v)}
              onPatchNotebook={patchNotebook}
              onJumpToPage={handleJump}
              onExportAsNewPdf={() => void handleExportPdf(true)}
              exportingPdf={exportingPdf}
            />
          ) : activeNotebook.template === 'sketch' ? (
            <VisualSketchCanvas
              notebook={activeNotebook}
              expanded={expandedCanvas}
              onToggleExpand={() => setExpandedCanvas((v) => !v)}
              onPatchNotebook={patchNotebook}
              onExportAsNewPdf={() => void handleExportPdf(true)}
              exportingPdf={exportingPdf}
            />
          ) : activeNotebook.template === 'blocks' ? (
            <NoteBlockEditor
              blocks={
                activeNotebook.blocks && activeNotebook.blocks.length > 0
                  ? activeNotebook.blocks
                  : [createNoteBlock('paragraph', {text: ''})]
              }
              onChange={(nextBlocks) => patchNotebook({blocks: nextBlocks})}
              currentPage={currentPage}
              numPages={numPages}
              onJumpToPage={handleJump}
              onOpenNoteLink={onOpenNoteLink}
              onOpenPdfLink={onOpenPdfLink}
              notebookMode={notebookMode}
              onNotify={onNotify}
            />
          ) : activeNotebook.template === 'canvas' ? (
            <InfiniteCanvasView
              title={activeNotebook.title || 'Infinite Canvas'}
              state={activeNotebook.canvasState ?? createEmptyInfiniteCanvas()}
              currentPdfPage={currentPage}
              darkMode={
                typeof document !== 'undefined' &&
                document.documentElement.classList.contains('dark')
              }
              onChange={(nextCanvas) => patchNotebook({canvasState: nextCanvas})}
              onJumpToPage={handleJump}
              onNotify={(msg) => onNotify('success', msg)}
            />
          ) : (
            <>
          {/* Column Headings for Cornell / Two-Column */}
          {isTwoCol && !revisionMode && (
            <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#D93025]/85 dark:text-red-400/90">
              <div className="col-span-5">
                {activeNotebook.template === 'cornell'
                  ? 'Cues / Questions'
                  : 'Column A'}
              </div>
              <div className="col-span-7 pl-2">
                {activeNotebook.template === 'cornell' ? 'Notes' : 'Column B'}
              </div>
            </div>
          )}

          {/* Entries List */}
          <div className="space-y-2.5">
            {activeNotebook.entries.map((entry, idx) => {
              const isRevealed = Boolean(revealedIds[entry.id]);

              if (revisionMode) {
                if (
                  !entry.cue.trim() &&
                  !entry.note.trim() &&
                  !(entry.images && entry.images.length > 0)
                ) {
                  return null;
                }
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white/75 dark:bg-[#1A2232]/80 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleReveal(entry.id)}
                      className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03] ${gridSurfaceClass}`}
                    >
                      <div
                        className={`min-w-0 flex-1 font-semibold text-[#141B29] dark:text-slate-100 ${fontClass}`}
                        style={fieldGridStyle}
                      >
                        {entry.cue.trim() ? (
                          <FormattedText text={entry.cue} unitPx={unitPx} />
                        ) : (
                          <span className="text-[#64748B] italic">
                            Note #{idx + 1} (tap to reveal)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        {entry.pageNumber && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleJump(entry.pageNumber!);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                                handleJump(entry.pageNumber!);
                              }
                            }}
                            className="text-[11px] font-mono tabular-nums text-[#D93025] hover:underline"
                            title={`Jump to PDF page ${entry.pageNumber}`}
                          >
                            p. {entry.pageNumber}
                          </span>
                        )}
                        <ChevronRight
                          className={`w-4 h-4 text-[#64748B] transition-transform ${
                            isRevealed ? 'rotate-90 text-[#D93025]' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isRevealed && (
                      <div
                        className={`px-3 py-2 border-t border-[#E2E8F0]/80 dark:border-[#243044] text-[#1E293B] dark:text-slate-200 ${fontClass} ${gridSurfaceClass}`}
                        style={fieldGridStyle}
                      >
                        {entry.note.trim() ? (
                          <FormattedText text={entry.note} unitPx={unitPx} />
                        ) : entry.images && entry.images.length > 0 ? null : (
                          <span className="text-xs italic text-[#64748B]">
                            No notes written for this cue yet.
                          </span>
                        )}
                        {entry.images && entry.images.length > 0 && (
                          <EntryImagesBlock
                            images={entry.images}
                            unitPx={unitPx}
                            maxWidthPx={260}
                            readOnly
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              // Edit or Formatted Preview Mode
              return (
                <div
                  key={entry.id}
                  className="group relative border-b border-[#E2E8F0]/75 dark:border-[#243044]/75 pb-2.5 last:border-b-0"
                >
                  {/* Page Link + Row Actions */}
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5">
                      {entry.pageNumber ? (
                        <button
                          type="button"
                          onClick={() => handleJump(entry.pageNumber!)}
                          className="text-[11px] font-mono tabular-nums font-semibold text-[#D93025] hover:underline cursor-pointer"
                          title={`Jump to PDF page ${entry.pageNumber}`}
                        >
                          Page {entry.pageNumber}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            patchEntry(entry.id, {pageNumber: currentPage})
                          }
                          className="text-[11px] text-[#64748B] hover:text-[#D93025] cursor-pointer"
                        >
                          + Link p. {currentPage}
                        </button>
                      )}

                      {activeNotebook.template === 'outline' && (
                        <div className="flex items-center gap-0.5 ml-1">
                          <button
                            type="button"
                            onClick={() =>
                              patchEntry(entry.id, {
                                indent: Math.max(0, (entry.indent ?? 0) - 1),
                              })
                            }
                            className="p-0.5 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                            title="Outdent"
                            aria-label="Outdent"
                          >
                            <IndentDecrease className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchEntry(entry.id, {
                                indent: Math.min(2, (entry.indent ?? 0) + 1),
                              })
                            }
                            className="p-0.5 rounded text-[#64748B] hover:text-[#141B29] dark:hover:text-white cursor-pointer"
                            title="Indent"
                            aria-label="Indent"
                          >
                            <IndentIncrease className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          attachImageEntryIdRef.current = entry.id;
                          attachImageInputRef.current?.click();
                        }}
                        className="opacity-70 group-hover:opacity-100 p-1 rounded text-[#64748B] hover:text-[#D93025] cursor-pointer transition-opacity"
                        title="Attach image (or Ctrl+V paste into notes)"
                        aria-label="Attach image to note"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEntry(entry.id)}
                        className="opacity-60 group-hover:opacity-100 p-1 rounded text-[#64748B] hover:text-[#DC2626] cursor-pointer transition-opacity"
                        title="Delete entry"
                        aria-label="Delete note entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Template-specific fields — ALL locked to shared --nb-unit line grid */}
                  {isTwoCol ? (
                    <div className="grid grid-cols-12 gap-2 items-start min-w-0">
                      <div className="col-span-5 pr-1">
                        {previewMode ? (
                          <div
                            className={`font-semibold text-[#1E293B] dark:text-slate-100 ${fontClass} ${gridSurfaceClass}`}
                            style={{...fieldGridStyle, minHeight: `${unitPx * 3}px`}}
                          >
                            <FormattedText text={entry.cue || '—'} unitPx={unitPx} />
                          </div>
                        ) : (
                          <textarea
                            rows={3}
                            value={entry.cue}
                            onPaste={(e) => handleEntryPaste(entry.id, e)}
                            onFocus={(e) => {
                              activeFieldRef.current = {
                                kind: 'cue',
                                entryId: entry.id,
                              };
                              activeTextareaRef.current = e.currentTarget;
                            }}
                            onChange={(e) =>
                              patchEntry(entry.id, {cue: e.target.value})
                            }
                            placeholder={
                              activeNotebook.template === 'cornell'
                                ? 'Cue or question…'
                                : 'Left topic…'
                            }
                            style={fieldGridStyle}
                            className={`w-full resize-y bg-transparent text-[#1E293B] dark:text-slate-100 font-semibold placeholder:font-normal placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                          />
                        )}
                      </div>

                      <div className="col-span-7 pl-2 border-l border-[#D93025]/25 dark:border-red-400/25">
                        {previewMode ? (
                          <div
                            className={`text-[#141B29] dark:text-slate-200 ${fontClass} ${gridSurfaceClass}`}
                            style={{...fieldGridStyle, minHeight: `${unitPx * 3}px`}}
                          >
                            <FormattedText text={entry.note || '—'} unitPx={unitPx} />
                          </div>
                        ) : (
                          <textarea
                            rows={3}
                            value={entry.note}
                            onPaste={(e) => handleEntryPaste(entry.id, e)}
                            onFocus={(e) => {
                              activeFieldRef.current = {
                                kind: 'note',
                                entryId: entry.id,
                              };
                              activeTextareaRef.current = e.currentTarget;
                            }}
                            onChange={(e) =>
                              patchEntry(entry.id, {note: e.target.value})
                            }
                            placeholder={
                              activeNotebook.template === 'cornell'
                                ? 'Notes, **bold**, - bullets, Ctrl+V image…'
                                : 'Right comparison / details…'
                            }
                            style={fieldGridStyle}
                            className={`w-full resize-y bg-transparent text-[#141B29] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                          />
                        )}
                        {entry.images && entry.images.length > 0 && (
                          <EntryImagesBlock
                            images={entry.images}
                            unitPx={unitPx}
                            maxWidthPx={210}
                            readOnly={previewMode}
                            onChangeCaption={(imgId, cap) =>
                              handleUpdateEntryImageCaption(entry.id, imgId, cap)
                            }
                            onDelete={(imgId) =>
                              handleDeleteEntryImage(entry.id, imgId)
                            }
                          />
                        )}
                      </div>
                    </div>
                  ) : activeNotebook.template === 'qa' ? (
                    <div>
                      {previewMode ? (
                        <div className={gridSurfaceClass} style={fieldGridStyle}>
                          <div
                            className={`font-semibold text-[#D93025] dark:text-red-400 ${fontClass}`}
                            style={fieldGridStyle}
                          >
                            Q{idx + 1}.{' '}
                            <FormattedText text={entry.cue || '—'} unitPx={unitPx} />
                          </div>
                          <div
                            className={`text-[#141B29] dark:text-slate-200 ${fontClass}`}
                            style={fieldGridStyle}
                          >
                            <FormattedText text={entry.note || '—'} unitPx={unitPx} />
                          </div>
                        </div>
                      ) : (
                        <>
                          <textarea
                            rows={2}
                            value={entry.cue}
                            onPaste={(e) => handleEntryPaste(entry.id, e)}
                            onFocus={(e) => {
                              activeFieldRef.current = {
                                kind: 'cue',
                                entryId: entry.id,
                              };
                              activeTextareaRef.current = e.currentTarget;
                            }}
                            onChange={(e) =>
                              patchEntry(entry.id, {cue: e.target.value})
                            }
                            placeholder={`Q${idx + 1}. Question…`}
                            style={fieldGridStyle}
                            className={`w-full resize-y bg-transparent font-semibold text-[#141B29] dark:text-slate-100 placeholder:font-normal placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                          />
                          <textarea
                            rows={2}
                            value={entry.note}
                            onPaste={(e) => handleEntryPaste(entry.id, e)}
                            onFocus={(e) => {
                              activeFieldRef.current = {
                                kind: 'note',
                                entryId: entry.id,
                              };
                              activeTextareaRef.current = e.currentTarget;
                            }}
                            onChange={(e) =>
                              patchEntry(entry.id, {note: e.target.value})
                            }
                            placeholder="Answer… (Ctrl+V to paste image)"
                            style={fieldGridStyle}
                            className={`w-full resize-y bg-transparent text-[#1E293B] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                          />
                        </>
                      )}
                      {entry.images && entry.images.length > 0 && (
                        <EntryImagesBlock
                          images={entry.images}
                          unitPx={unitPx}
                          maxWidthPx={310}
                          readOnly={previewMode}
                          onChangeCaption={(imgId, cap) =>
                            handleUpdateEntryImageCaption(entry.id, imgId, cap)
                          }
                          onDelete={(imgId) =>
                            handleDeleteEntryImage(entry.id, imgId)
                          }
                        />
                      )}
                    </div>
                  ) : activeNotebook.template === 'outline' ? (
                    <div
                      style={{
                        paddingLeft: `${Math.max(0, Math.min(2, entry.indent ?? 0)) * 16}px`,
                      }}
                    >
                      {previewMode ? (
                        <div className={gridSurfaceClass} style={fieldGridStyle}>
                          {entry.cue && (
                            <div
                              className={`font-semibold ${fontClass}`}
                              style={fieldGridStyle}
                            >
                              • <FormattedText text={entry.cue} unitPx={unitPx} />
                            </div>
                          )}
                          {entry.note && (
                            <div
                              className={`pl-3 text-[#334155] dark:text-slate-300 ${fontClass}`}
                              style={fieldGridStyle}
                            >
                              <FormattedText text={entry.note} unitPx={unitPx} />
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <textarea
                            rows={1}
                            value={entry.cue}
                            onPaste={(e) => handleEntryPaste(entry.id, e)}
                            onFocus={(e) => {
                              activeFieldRef.current = {
                                kind: 'cue',
                                entryId: entry.id,
                              };
                              activeTextareaRef.current = e.currentTarget;
                            }}
                            onChange={(e) =>
                              patchEntry(entry.id, {cue: e.target.value})
                            }
                            placeholder="Outline heading…"
                            style={fieldGridStyle}
                            className={`w-full resize-none bg-transparent font-semibold text-[#141B29] dark:text-slate-100 placeholder:font-normal placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                          />
                          <textarea
                            rows={2}
                            value={entry.note}
                            onPaste={(e) => handleEntryPaste(entry.id, e)}
                            onFocus={(e) => {
                              activeFieldRef.current = {
                                kind: 'note',
                                entryId: entry.id,
                              };
                              activeTextareaRef.current = e.currentTarget;
                            }}
                            onChange={(e) =>
                              patchEntry(entry.id, {note: e.target.value})
                            }
                            placeholder="Sub-points or details…"
                            style={fieldGridStyle}
                            className={`w-full resize-y bg-transparent text-[#334155] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                          />
                        </>
                      )}
                      {entry.images && entry.images.length > 0 && (
                        <EntryImagesBlock
                          images={entry.images}
                          unitPx={unitPx}
                          maxWidthPx={290}
                          readOnly={previewMode}
                          onChangeCaption={(imgId, cap) =>
                            handleUpdateEntryImageCaption(entry.id, imgId, cap)
                          }
                          onDelete={(imgId) =>
                            handleDeleteEntryImage(entry.id, imgId)
                          }
                        />
                      )}
                    </div>
                  ) : (
                    /* Blank template */
                    <div>
                      {previewMode ? (
                        <div
                          className={`text-[#141B29] dark:text-slate-200 ${fontClass} ${gridSurfaceClass}`}
                          style={{...fieldGridStyle, minHeight: `${unitPx * 3}px`}}
                        >
                          <FormattedText
                            text={[entry.cue, entry.note]
                              .filter(Boolean)
                              .join('\n')}
                            unitPx={unitPx}
                          />
                        </div>
                      ) : (
                        <textarea
                          rows={4}
                          value={entry.note}
                          onPaste={(e) => handleEntryPaste(entry.id, e)}
                          onFocus={(e) => {
                            activeFieldRef.current = {
                              kind: 'note',
                              entryId: entry.id,
                            };
                            activeTextareaRef.current = e.currentTarget;
                          }}
                          onChange={(e) =>
                            patchEntry(entry.id, {note: e.target.value})
                          }
                          placeholder="Write notes… (**bold**, - bullets, ==highlight==, Ctrl+V image)"
                          style={fieldGridStyle}
                          className={`w-full resize-y bg-transparent text-[#141B29] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
                        />
                      )}
                      {entry.images && entry.images.length > 0 && (
                        <EntryImagesBlock
                          images={entry.images}
                          unitPx={unitPx}
                          maxWidthPx={310}
                          readOnly={previewMode}
                          onChangeCaption={(imgId, cap) =>
                            handleUpdateEntryImageCaption(entry.id, imgId, cap)
                          }
                          onDelete={(imgId) =>
                            handleDeleteEntryImage(entry.id, imgId)
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!revisionMode && (
            <>
              <button
                type="button"
                onClick={addEntry}
                className="w-full h-9 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#D93025] hover:text-[#D93025] text-xs font-medium text-[#64748B] dark:text-slate-400 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add entry (linked to Page {currentPage})</span>
              </button>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
                <NoteBlockEditor
                  compact
                  blocks={activeNotebook.blocks ?? []}
                  onChange={(nextBlocks) => patchNotebook({blocks: nextBlocks})}
                  currentPage={currentPage}
                  numPages={numPages}
                  onJumpToPage={handleJump}
                  onOpenNoteLink={onOpenNoteLink}
                  onOpenPdfLink={onOpenPdfLink}
                  notebookMode={notebookMode}
                  onNotify={onNotify}
                  placeholder="Type / to add heading, callout, toggle quiz, code, math, columns…"
                />
              </div>
            </>
          )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Cornell Summary Section — locked to the exact same --nb-unit line grid */}
      {!(
        (activeNotebook.template === 'cornell' && !revisionMode) ||
        activeNotebook.template === 'sketch' ||
        activeNotebook.template === 'canvas'
      ) && (
      <div
        className={`shrink-0 border-t-2 border-[#D93025]/35 dark:border-red-400/30 px-3.5 py-2 ${
          notebookMode
            ? 'bg-[#FAF2DE] dark:bg-[#191815]'
            : 'bg-[#F8FAFC] dark:bg-[#111723]'
        }`}
      >
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#D93025] dark:text-red-400">
            Summary
          </span>
          {revisionMode && activeNotebook.summary.trim() && (
            <button
              type="button"
              onClick={() => setSummaryRevealed((v) => !v)}
              className="text-[11px] font-medium text-[#D93025] hover:underline cursor-pointer"
            >
              {summaryRevealed ? 'Hide' : 'Tap to reveal'}
            </button>
          )}
        </div>

        {revisionMode ? (
          summaryRevealed ? (
            <div
              className={`text-[#141B29] dark:text-slate-200 overflow-y-auto ${fontClass} ${gridSurfaceClass}`}
              style={{...fieldGridStyle, maxHeight: `${unitPx * 4}px`}}
            >
              <FormattedText
                text={activeNotebook.summary || 'No summary yet.'}
                unitPx={unitPx}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSummaryRevealed(true)}
              className="w-full py-2 text-left text-xs italic text-[#64748B] dark:text-slate-400 cursor-pointer"
            >
              {activeNotebook.summary.trim()
                ? 'Summary hidden in Revision mode — tap to reveal'
                : 'No summary written yet.'}
            </button>
          )
        ) : previewMode ? (
          <div
            className={`text-[#141B29] dark:text-slate-200 overflow-y-auto ${fontClass} ${gridSurfaceClass}`}
            style={{...fieldGridStyle, maxHeight: `${unitPx * 4}px`}}
          >
            <FormattedText
              text={activeNotebook.summary || 'No summary yet.'}
              unitPx={unitPx}
            />
          </div>
        ) : (
          <textarea
            rows={3}
            value={activeNotebook.summary}
            onFocus={(e) => {
              activeFieldRef.current = {kind: 'summary'};
              activeTextareaRef.current = e.currentTarget;
            }}
            onChange={(e) => patchNotebook({summary: e.target.value})}
            placeholder="Summarize the key takeaways in your own words…"
            style={{...fieldGridStyle, height: `${unitPx * 3}px`}}
            className={`w-full resize-none bg-transparent text-[#141B29] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none ff-nb-textarea ${gridSurfaceClass} ${fontClass}`}
          />
        )}
      </div>
      )}

      {/* Run 6B: Live Backlinks Footer ("Linked from X notes & Y PDFs") */}
      {backlinks && (
        <div
          data-backlinks-footer="true"
          className="border-t border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] px-3 py-1.5 text-[11px] shrink-0"
        >
          <button
            type="button"
            onClick={() => setBacklinksExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left text-[#475569] dark:text-slate-300 hover:text-[#141B29] dark:hover:text-white cursor-pointer"
            aria-expanded={backlinksExpanded}
          >
            <span className="inline-flex items-center gap-1.5 font-medium truncate">
              <Link2 className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
              <span className="truncate">{backlinks.summaryLabel}</span>
            </span>
            {backlinks.totalCount > 0 && (
              <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
                {backlinksExpanded ? 'Hide' : 'Show'}
              </span>
            )}
          </button>

          {backlinksExpanded && backlinks.totalCount > 0 && (
            <div className="mt-1.5 max-h-36 overflow-y-auto space-y-1 border-t border-[#E2E8F0] dark:border-[#243044] pt-1.5">
              {backlinks.noteBacklinks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectNotebook(item.sourceId)}
                  className="w-full px-2 py-1 rounded-md text-left hover:bg-white dark:hover:bg-[#182030] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                    <span className="truncate">{item.sourceTitle}</span>
                    <span className="text-[10px] font-normal text-[#64748B] shrink-0">Note</span>
                  </div>
                  <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                    {item.snippet}
                  </div>
                </button>
              ))}
              {backlinks.pdfBacklinks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (onOpenPdfLink) {
                      onOpenPdfLink(item.sourceTitle, item.pageNumber ?? 1);
                    } else if (item.pageNumber) {
                      handleJump(item.pageNumber);
                    }
                  }}
                  className="w-full px-2 py-1 rounded-md text-left hover:bg-white dark:hover:bg-[#182030] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#1D4ED8] dark:text-[#93C5FD]">
                    <span className="truncate">{item.sourceTitle}</span>
                    <span className="text-[10px] font-mono shrink-0">
                      p.{item.pageNumber ?? 1}
                    </span>
                  </div>
                  <div className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                    {item.snippet}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Subtle footer status on desktop */}
      <div className="hidden md:flex h-7 px-3 border-t border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] items-center justify-between text-[10px] text-[#64748B] dark:text-slate-400 shrink-0 select-none">
        <span>
          {nonEmptyEntries.length} note{nonEmptyEntries.length === 1 ? '' : 's'} ·{' '}
          {isHandwriting ? 'Handwriting' : 'Normal'} · {unitPx}px grid
        </span>
        <span className="inline-flex items-center gap-1">
          <Check className="w-3 h-3 text-[#16A34A]" />
          <span>Offline autosave</span>
        </span>
      </div>
        </>
      )}
        </>
      )}
    </aside>
  );
};

const EntryImagesBlock: React.FC<{
  images: StudyNoteImage[];
  unitPx: number;
  maxWidthPx: number;
  readOnly?: boolean;
  onChangeCaption?: (imageId: string, caption: string) => void;
  onDelete?: (imageId: string) => void;
}> = ({images, unitPx, maxWidthPx, readOnly, onChangeCaption, onDelete}) => {
  return (
    <div style={{marginTop: `${unitPx}px`}}>
      {images.map((img) => {
        const box = computeScaledFigureBox(
          img.width || 320,
          img.height || 200,
          maxWidthPx,
          unitPx * 8,
          unitPx
        );
        return (
          <figure
            key={img.id}
            className="relative group/img flex flex-col items-center"
            style={{marginBottom: `${unitPx}px`}}
          >
            <div
              className="relative w-full flex items-center justify-center rounded-lg bg-white/85 dark:bg-[#10151F]/80 border border-black/10 dark:border-white/10 overflow-hidden"
              style={{height: `${box.slotHeightPx}px`}}
            >
              <img
                src={img.dataUrl}
                alt={img.caption || 'Note diagram'}
                style={{
                  width: `${box.drawW}px`,
                  height: `${box.drawH}px`,
                  objectFit: 'contain',
                }}
                className="rounded-sm"
              />
              {!readOnly && onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(img.id)}
                  className="absolute top-1 right-1 h-6 w-6 rounded-md bg-white/90 dark:bg-[#161E2E]/90 border border-[#E2E8F0] dark:border-[#243044] inline-flex items-center justify-center text-[#64748B] hover:text-[#DC2626] opacity-80 group-hover/img:opacity-100 cursor-pointer"
                  title="Remove image"
                  aria-label="Remove image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {readOnly ? (
              img.caption ? (
                <figcaption
                  className="text-center text-[#64748B] dark:text-slate-400 italic truncate w-full"
                  style={{
                    height: `${unitPx}px`,
                    lineHeight: `${unitPx}px`,
                    fontSize: `${Math.max(11, Math.round(unitPx * 0.48))}px`,
                  }}
                >
                  {img.caption}
                </figcaption>
              ) : null
            ) : (
              <input
                type="text"
                value={img.caption ?? ''}
                onChange={(e) => onChangeCaption?.(img.id, e.target.value)}
                placeholder="Add caption (optional)…"
                style={{
                  height: `${unitPx}px`,
                  lineHeight: `${unitPx}px`,
                  fontSize: `${Math.max(11, Math.round(unitPx * 0.48))}px`,
                }}
                className="w-full text-center bg-transparent text-[#64748B] dark:text-slate-400 placeholder:text-[#94A3B8] italic focus:outline-none"
              />
            )}
          </figure>
        );
      })}
    </div>
  );
};

const FormattedText: React.FC<{text: string; unitPx: number}> = ({
  text,
  unitPx,
}) => {
  const lines = parseFormattedLines(text);
  if (lines.length === 0) return null;

  return (
    <div className="break-words">
      {lines.map((line, lineIdx) => (
        <div
          key={lineIdx}
          style={{minHeight: `${unitPx}px`, lineHeight: `${unitPx}px`}}
          className={line.isBullet ? 'flex items-start gap-1.5 pl-1' : ''}
        >
          {line.isBullet && (
            <span className="select-none text-[#D93025] font-bold">•</span>
          )}
          <span className="min-w-0 flex-1">
            {line.tokens.map((tok, tokIdx) => {
              if (tok.kind === 'bold') {
                return (
                  <strong key={tokIdx} className="font-bold">
                    {tok.text}
                  </strong>
                );
              }
              if (tok.kind === 'highlight') {
                return (
                  <mark
                    key={tokIdx}
                    className="rounded-xs px-0.5 bg-[#FDE047]/65 dark:bg-[#FDE047]/30 text-inherit"
                  >
                    {tok.text}
                  </mark>
                );
              }
              return <MathInlineText key={tokIdx} text={tok.text} />;
            })}
          </span>
        </div>
      ))}
    </div>
  );
};
