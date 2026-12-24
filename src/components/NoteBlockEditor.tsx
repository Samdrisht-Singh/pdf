import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Layers,
  Lightbulb,
  Link2,
  ListTree,
  Minus,
  Plus,
  Quote,
  RefreshCw,
  ShieldAlert,
  Sigma,
  Table2,
  Terminal,
  Trash2,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {EditableTableBlock} from './EditableTableBlock';
import {DiagramStudioModal} from './DiagramStudioModal';
import {StudyAssetVaultModal} from './StudyAssetVaultModal';
import {VaultAssetViewer} from './VaultAssetViewer';
import {MathExpression, MathInlineText} from './MathRichText';
import {
  CHART_PALETTES,
  renderChartToSvg,
} from '../engines/chartEngine';
import {renderDiagramToSvg} from '../engines/diagramEngine';
import {getInkOnPaperBlendStyle} from '../engines/realNotebookEngine';
import {formatEquationExpression} from '../engines/insertExtrasEngine';
import {
  CALLOUT_KINDS,
  CALLOUT_PRESETS,
  SLASH_COMMANDS,
  convertBlockType,
  countClozesInBlocks,
  createNoteBlock,
  deleteBlock,
  duplicateBlock,
  extractBlocksToc,
  filterSlashCommands,
  parseInlineRecallTokens,
  reorderBlocks,
  setAllTogglesCollapsed,
  type SlashCommandDef,
} from '../engines/noteBlocksEngine';
import {
  CODE_LANGUAGES,
  getSyntaxTokenClass,
  tokenizeCode,
} from '../engines/syntaxHighlightEngine';
import type {
  CalloutKind,
  ChartType,
  CodeLanguage,
  DiagramData,
  NoteBlock,
  NoteBlockType,
} from '../types/document';

interface NoteBlockEditorProps {
  blocks: NoteBlock[];
  onChange: (nextBlocks: NoteBlock[]) => void;
  currentPage?: number;
  numPages?: number;
  onJumpToPage?: (pageNumber: number) => void;
  onOpenNoteLink?: (noteTitle: string) => void;
  onOpenPdfLink?: (pdfName: string, pageNumber: number) => void;
  darkSurface?: boolean;
  notebookMode?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  placeholder?: string;
  /** Increment to open the slash block picker on demand from a hover margin button or '/' shortcut */
  openSlashTrigger?: number;
  onNotify?: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

function CalloutIcon({kind, className}: {kind: CalloutKind; className?: string}) {
  switch (kind) {
    case 'definition':
      return <BookOpen className={className} />;
    case 'formula':
      return <Sigma className={className} />;
    case 'exam':
      return <AlertTriangle className={className} />;
    case 'mistake':
      return <ShieldAlert className={className} />;
    case 'example':
      return <Lightbulb className={className} />;
    case 'summary':
    default:
      return <FileText className={className} />;
  }
}

function SlashCommandIcon({type, className}: {type: NoteBlockType; className?: string}) {
  switch (type) {
    case 'h1':
      return <Heading1 className={className} />;
    case 'h2':
      return <Heading2 className={className} />;
    case 'h3':
      return <Heading3 className={className} />;
    case 'callout':
      return <BookOpen className={className} />;
    case 'toggle':
      return <ChevronRight className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'math':
      return <Sigma className={className} />;
    case 'table':
      return <Table2 className={className} />;
    case 'chart':
      return <BarChart3 className={className} />;
    case 'diagram':
      return <GitBranch className={className} />;
    case 'vault-asset':
      return <Layers className={className} />;
    case 'image':
      return <ImagePlus className={className} />;
    case 'checklist':
      return <CheckSquare className={className} />;
    case 'quote':
      return <Quote className={className} />;
    case 'divider':
      return <Minus className={className} />;
    case 'columns':
      return <Columns2 className={className} />;
    case 'page-link':
      return <Link2 className={className} />;
    default:
      return <FileText className={className} />;
  }
}

const CONVERT_TARGETS: Array<{type: NoteBlockType; label: string}> = [
  {type: 'paragraph', label: 'Paragraph'},
  {type: 'h1', label: 'Heading 1'},
  {type: 'h2', label: 'Heading 2'},
  {type: 'h3', label: 'Heading 3'},
  {type: 'callout', label: 'Callout Box'},
  {type: 'toggle', label: 'Toggle (Quiz)'},
  {type: 'code', label: 'Code Block'},
  {type: 'math', label: 'Math Equation'},
  {type: 'checklist', label: 'Checklist'},
  {type: 'quote', label: 'Quote'},
  {type: 'columns', label: '2 Columns'},
];

const CHART_TYPE_OPTIONS: Array<{id: ChartType; label: string}> = [
  {id: 'column-clustered', label: 'Column'},
  {id: 'column-stacked', label: 'Stacked'},
  {id: 'line', label: 'Line'},
  {id: 'bar', label: 'Bar'},
  {id: 'pie', label: 'Pie'},
  {id: 'doughnut', label: 'Doughnut'},
  {id: 'scatter', label: 'Scatter'},
];

/** Renders inline text with clickable `{{cloze}}` recall blanks, `[[p.N]]` links, **bold**, ==highlight==, `code`. */
const RecallRichText: React.FC<{
  text: string;
  blockId: string;
  blurAll: boolean;
  revealedClozes: Record<string, boolean>;
  onToggleCloze: (key: string) => void;
  onJumpToPage?: (p: number) => void;
  onOpenNoteLink?: (noteTitle: string) => void;
  onOpenPdfLink?: (pdfName: string, pageNumber: number) => void;
}> = ({
  text,
  blockId,
  blurAll,
  revealedClozes,
  onToggleCloze,
  onJumpToPage,
  onOpenNoteLink,
  onOpenPdfLink,
}) => {
  const lines = text.split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, lIdx) => {
        const tokens = parseInlineRecallTokens(line);
        return (
          <div key={lIdx} className="leading-relaxed break-words">
            {tokens.map((tok, tIdx) => {
              if (tok.kind === 'cloze') {
                const key = `${blockId}:${lIdx}:${tok.clozeIndex}`;
                const revealed = Boolean(revealedClozes[key]);
                return (
                  <button
                    key={tIdx}
                    type="button"
                    data-cloze-token="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCloze(key);
                    }}
                    title={revealed ? 'Click to hide recall answer' : 'Click to reveal recall answer'}
                    className={`inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded border text-[0.95em] font-medium transition-all cursor-pointer ${
                      revealed
                        ? 'bg-[#ECFDF5] dark:bg-[#052E16]/60 border-[#6EE7B7] dark:border-[#047857] text-[#047857] dark:text-[#6EE7B7]'
                        : 'bg-[#FFFBEB] dark:bg-[#451A03]/60 border-[#FCD34D] dark:border-[#B45309] text-[#B45309] dark:text-[#FCD34D]'
                    }`}
                  >
                    <span className={revealed ? '' : 'blur-[5px] select-none'}>
                      {tok.text}
                    </span>
                  </button>
                );
              }
              if (tok.kind === 'page-link') {
                return (
                  <button
                    key={tIdx}
                    type="button"
                    data-page-link-token={tok.pageNumber}
                    onClick={(e) => {
                      e.stopPropagation();
                      onJumpToPage?.(tok.pageNumber);
                    }}
                    className="inline-flex items-center gap-0.5 px-1 py-0.5 mx-0.5 rounded bg-[#EFF6FF] dark:bg-[#1E3A8A]/45 text-[#1D4ED8] dark:text-[#93C5FD] font-mono text-[0.88em] font-semibold hover:underline cursor-pointer"
                    title={`Jump to Page ${tok.pageNumber}`}
                  >
                    {`[[p.${tok.pageNumber}]]`}
                  </button>
                );
              }
              if (tok.kind === 'pdf-page-link') {
                return (
                  <button
                    key={tIdx}
                    type="button"
                    data-pdf-link-token={`${tok.pdfName}#p.${tok.pageNumber}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenPdfLink?.(tok.pdfName, tok.pageNumber);
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded bg-[#FEF2F2] dark:bg-[#7F1D1D]/40 text-[#B91C1C] dark:text-[#FCA5A5] font-mono text-[0.85em] font-semibold hover:underline cursor-pointer"
                    title={`Open ${tok.pdfName} at Page ${tok.pageNumber}`}
                  >
                    {tok.raw}
                  </button>
                );
              }
              if (tok.kind === 'note-link') {
                return (
                  <button
                    key={tIdx}
                    type="button"
                    data-note-link-token={tok.noteTitle}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenNoteLink?.(tok.noteTitle);
                    }}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded bg-[#F5F3FF] dark:bg-[#4C1D95]/45 text-[#6D28D9] dark:text-[#C4B5FD] text-[0.9em] font-semibold hover:underline cursor-pointer"
                    title={`Open note "${tok.noteTitle}"`}
                  >
                    {tok.raw}
                  </button>
                );
              }
              if (tok.kind === 'bold') {
                return (
                  <strong key={tIdx} className={blurAll ? 'blur-[5px] select-none' : ''}>
                    {tok.text}
                  </strong>
                );
              }
              if (tok.kind === 'highlight') {
                return (
                  <mark
                    key={tIdx}
                    className={`bg-amber-200/80 dark:bg-amber-500/35 text-inherit rounded px-0.5 ${
                      blurAll ? 'blur-[5px] select-none' : ''
                    }`}
                  >
                    {tok.text}
                  </mark>
                );
              }
              if (tok.kind === 'code') {
                return (
                  <code
                    key={tIdx}
                    className={`font-mono text-[0.9em] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 ${
                      blurAll ? 'blur-[5px] select-none' : ''
                    }`}
                  >
                    {tok.text}
                  </code>
                );
              }
              return (
                <span key={tIdx} className={blurAll ? 'blur-[5px] select-none' : ''}>
                  <MathInlineText text={tok.text} />
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export const NoteBlockEditor: React.FC<NoteBlockEditorProps> = ({
  blocks,
  onChange,
  currentPage = 1,
  numPages = 1,
  onJumpToPage,
  onOpenNoteLink,
  onOpenPdfLink,
  darkSurface = false,
  notebookMode = false,
  readOnly = false,
  compact = false,
  openSlashTrigger = 0,
}: NoteBlockEditorProps) => {
  const [slashState, setSlashState] = useState<{
    open: boolean;
    blockId: string | null; // null = append at end via on-demand slash trigger
    query: string;
    selectedIndex: number;
  }>({open: false, blockId: null, query: '', selectedIndex: 0});

  useEffect(() => {
    if (openSlashTrigger > 0 && !readOnly) {
      setSlashState({open: true, blockId: null, query: '', selectedIndex: 0});
    }
  }, [openSlashTrigger, readOnly]);

  const [blurRecall, setBlurRecall] = useState(false);
  const [revealedBlocks, setRevealedBlocks] = useState<Record<string, boolean>>({});
  const [revealedClozes, setRevealedClozes] = useState<Record<string, boolean>>({});
  const [tocOpen, setTocOpen] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [openMenuBlockId, setOpenMenuBlockId] = useState<string | null>(null);
  const [convertSubmenuFor, setConvertSubmenuFor] = useState<string | null>(null);
  const [editingCodeIds, setEditingCodeIds] = useState<Record<string, boolean>>({});
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [editingChartIds, setEditingChartIds] = useState<Record<string, boolean>>({});
  const [editingDiagramBlockId, setEditingDiagramBlockId] = useState<string | null>(null);
  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [vaultTargetBlockId, setVaultTargetBlockId] = useState<string | null>(null);

  const imageUploadBlockIdRef = useRef<string | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const blockNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filteredSlash = useMemo(
    () => filterSlashCommands(slashState.query),
    [slashState.query]
  );

  const tocEntries = useMemo(() => extractBlocksToc(blocks), [blocks]);
  const toggleCount = useMemo(
    () => blocks.filter((b) => b.type === 'toggle').length,
    [blocks]
  );
  const allTogglesCollapsed = useMemo(() => {
    const toggles = blocks.filter((b) => b.type === 'toggle');
    return toggles.length > 0 && toggles.every((t) => t.collapsed);
  }, [blocks]);
  const clozeCount = useMemo(() => countClozesInBlocks(blocks), [blocks]);

  // Close menus on outside click / Escape
  useEffect(() => {
    if (!openMenuBlockId && !slashState.open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenuBlockId(null);
        setConvertSubmenuFor(null);
        setSlashState((s) => (s.open ? {...s, open: false} : s));
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuBlockId(null);
        setConvertSubmenuFor(null);
        setSlashState((s) => (s.open ? {...s, open: false} : s));
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openMenuBlockId, slashState.open]);

  const updateBlock = (blockId: string, patch: Partial<NoteBlock>) => {
    const now = Date.now();
    onChange(
      blocks.map((b) => (b.id === blockId ? {...b, ...patch, updatedAt: now} : b))
    );
  };

  const applySlashCommand = (cmd: SlashCommandDef, targetBlockId: string | null) => {
    const created = createNoteBlock(cmd.blockType, {
      calloutKind: cmd.calloutKind,
      columnCount: cmd.columnCount,
      pageNumber: currentPage,
    });

    if (targetBlockId) {
      const idx = blocks.findIndex((b) => b.id === targetBlockId);
      if (idx >= 0) {
        const target = blocks[idx];
        // If the block only had the slash command text, replace it cleanly; otherwise insert below
        const stripped = target.text.trim();
        if (stripped.startsWith('/') || stripped === '') {
          const next = [...blocks];
          next[idx] = {...created, id: target.id};
          onChange(next);
        } else {
          const next = [...blocks];
          next.splice(idx + 1, 0, created);
          onChange(next);
        }
      }
    } else {
      onChange([...blocks, created]);
    }

    if (created.type === 'code') {
      setEditingCodeIds((prev) => ({...prev, [created.id]: true}));
    }
    if (created.type === 'image') {
      imageUploadBlockIdRef.current = created.id;
      setTimeout(() => imageFileInputRef.current?.click(), 20);
    }
    if (created.type === 'vault-asset') {
      setVaultTargetBlockId(created.id);
      setVaultModalOpen(true);
    }

    setSlashState({open: false, blockId: null, query: '', selectedIndex: 0});
  };

  const handleToggleCloze = (key: string) => {
    setRevealedClozes((prev) => ({...prev, [key]: !prev[key]}));
  };

  const handleRevealAll = () => {
    const allBlks: Record<string, boolean> = {};
    blocks.forEach((b) => {
      allBlks[b.id] = true;
    });
    const allClozes: Record<string, boolean> = {};
    blocks.forEach((b) => {
      const lines = (b.text || '').split('\n');
      lines.forEach((line, lIdx) => {
        for (const tok of parseInlineRecallTokens(line)) {
          if (tok.kind === 'cloze') {
            allClozes[`${b.id}:${lIdx}:${tok.clozeIndex}`] = true;
          }
        }
      });
    });
    setRevealedBlocks(allBlks);
    setRevealedClozes(allClozes);
  };

  const handleHideAll = () => {
    setRevealedBlocks({});
    setRevealedClozes({});
  };

  const handleCopyCode = async (blockId: string, code: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCodeId(blockId);
      setTimeout(() => {
        setCopiedCodeId((curr) => (curr === blockId ? null : curr));
      }, 1500);
    } catch {
      // ignore clipboard error in restricted iframes
    }
  };

  const handleImageFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = imageUploadBlockIdRef.current;
    e.target.value = '';
    if (!file || !targetId) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateBlock(targetId, {imageDataUrl: reader.result});
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSlashKeyDown = (
    e: React.KeyboardEvent,
    targetBlockId: string | null
  ): boolean => {
    if (!slashState.open || slashState.blockId !== targetBlockId) return false;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSlashState((s) => ({
        ...s,
        selectedIndex:
          filteredSlash.length > 0 ? (s.selectedIndex + 1) % filteredSlash.length : 0,
      }));
      return true;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSlashState((s) => ({
        ...s,
        selectedIndex:
          filteredSlash.length > 0
            ? (s.selectedIndex - 1 + filteredSlash.length) % filteredSlash.length
            : 0,
      }));
      return true;
    }
    if (e.key === 'Enter' && filteredSlash.length > 0) {
      e.preventDefault();
      const chosen = filteredSlash[Math.min(slashState.selectedIndex, filteredSlash.length - 1)];
      if (chosen) applySlashCommand(chosen, targetBlockId);
      return true;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setSlashState((s) => ({...s, open: false}));
      return true;
    }
    return false;
  };

  const scrollToHeadingBlock = (blockId: string) => {
    const node = blockNodesRef.current.get(blockId);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({behavior: 'smooth', block: 'center'});
    }
  };

  const renderSlashMenuPopover = (targetBlockId: string | null) => {
    if (!slashState.open || slashState.blockId !== targetBlockId) return null;
    return (
      <div
        role="listbox"
        aria-label="Slash block commands"
        data-slash-menu="true"
        className="mt-1.5 z-40 w-full max-w-sm rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] shadow-xl overflow-hidden text-xs"
      >
        <div className="px-2.5 py-1.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
          {targetBlockId === null ? (
            <input
              type="text"
              autoFocus
              value={slashState.query}
              onChange={(e) =>
                setSlashState((s) => ({
                  ...s,
                  query: e.target.value,
                  selectedIndex: 0,
                }))
              }
              onKeyDown={(e) => handleSlashKeyDown(e, null)}
              placeholder="Filter block type…"
              className="min-w-0 flex-1 bg-transparent text-xs text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none"
            />
          ) : (
            <span>Insert block</span>
          )}
          <span className="shrink-0">↑↓ Enter · Esc</span>
        </div>
        <div className="max-h-64 overflow-y-auto py-1">
          {filteredSlash.length === 0 ? (
            <div className="px-3 py-3 text-center text-[#64748B] dark:text-slate-400">
              No matching block for “/{slashState.query}”
            </div>
          ) : (
            filteredSlash.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                role="option"
                aria-selected={idx === slashState.selectedIndex}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applySlashCommand(cmd, targetBlockId);
                }}
                className={`w-full px-2.5 py-1.5 text-left flex items-start gap-2.5 cursor-pointer transition-colors ${
                  idx === slashState.selectedIndex
                    ? 'bg-[#EFF6FF] dark:bg-[#1E3A5F]/50 text-[#141B29] dark:text-white'
                    : 'text-[#141B29] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="mt-0.5 p-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[#D93025] shrink-0">
                  <SlashCommandIcon type={cmd.blockType} className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-semibold truncate">{cmd.label}</span>
                    <span className="font-mono text-[10px] text-[#64748B] dark:text-slate-400 shrink-0">
                      {cmd.command}
                    </span>
                  </span>
                  <span className="block text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                    {cmd.description}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      data-note-block-editor="true"
      className={`space-y-2.5 ${compact ? 'text-xs' : 'text-sm'}`}
    >
      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFilePicked}
      />

      {/* Active Recall, Quiz Mode & Auto-TOC Control Bar (only when blocks exist in notebook mode, never a permanent white bar on empty pages) */}
      {(blocks.length > 0 || (!compact && !notebookMode && !readOnly)) && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 py-1.5 px-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC]/90 dark:bg-[#111723]/90 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {tocEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  tocOpen
                    ? 'bg-[#D93025]/10 text-[#D93025]'
                    : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <ListTree className="w-3 h-3" />
                <span>Contents ({tocEntries.length})</span>
              </button>
            )}

            {toggleCount > 0 && (
              <button
                type="button"
                data-quiz-toggle-all="true"
                onClick={() =>
                  onChange(setAllTogglesCollapsed(blocks, !allTogglesCollapsed))
                }
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  allTogglesCollapsed
                    ? 'bg-[#D93025] text-white'
                    : 'bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-100 hover:border-[#D93025]'
                }`}
                title="Collapse or expand all toggle blocks for active-recall quizzing"
              >
                {allTogglesCollapsed ? (
                  <>
                    <ChevronDown className="w-3 h-3" />
                    <span>Expand all ({toggleCount})</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="w-3 h-3" />
                    <span>Quiz: Collapse all ({toggleCount})</span>
                  </>
                )}
              </button>
            )}

            {blocks.length > 0 && (
              <button
                type="button"
                data-blur-recall-toggle="true"
                onClick={() => {
                  setBlurRecall((prev) => {
                    const next = !prev;
                    if (next) {
                      setRevealedBlocks({});
                      setRevealedClozes({});
                    }
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  blurRecall
                    ? 'bg-[#D93025] text-white'
                    : 'bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-100 hover:border-[#D93025]'
                }`}
                title="Blur text and {{answers}} for active recall"
              >
                {blurRecall ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{blurRecall ? 'Blur active' : 'Blur for recall'}</span>
              </button>
            )}

            {(blurRecall || clozeCount > 0) && (
              <>
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="px-1.5 py-1 rounded text-[11px] font-medium text-[#1D4ED8] dark:text-[#93C5FD] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Reveal all
                </button>
                <button
                  type="button"
                  onClick={handleHideAll}
                  className="px-1.5 py-1 rounded text-[11px] font-medium text-[#64748B] dark:text-slate-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Hide all
                </button>
              </>
            )}
          </div>

          {!readOnly && (!notebookMode || blocks.length > 0) && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setVaultTargetBlockId(null);
                  setVaultModalOpen(true);
                }}
                title="Browse 50+ offline STEM & study diagrams with editable pins"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#0F766E]/35 bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 font-semibold cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3 h-3" />
                <span>Study Vault</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlashState((s) =>
                    s.open && s.blockId === null
                      ? {...s, open: false}
                      : {open: true, blockId: null, query: '', selectedIndex: 0}
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>Add block</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Auto-Indexed Table of Contents (H1 / H2 / H3) */}
      {tocOpen && tocEntries.length > 0 && (
        <nav
          aria-label="Note Table of Contents"
          data-note-toc="true"
          className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white/95 dark:bg-[#151C28]/95 px-3 py-2 space-y-1 text-xs"
        >
          <div className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
            Table of Contents
          </div>
          {tocEntries.map((item) => (
            <button
              key={item.blockId}
              type="button"
              onClick={() => scrollToHeadingBlock(item.blockId)}
              style={{paddingLeft: `${(item.level - 1) * 14}px`}}
              className={`block w-full text-left py-0.5 hover:text-[#D93025] truncate cursor-pointer ${
                item.level === 1
                  ? 'font-semibold text-[#141B29] dark:text-slate-100'
                  : 'text-[#475569] dark:text-slate-300'
              }`}
            >
              {item.text}
            </button>
          ))}
        </nav>
      )}

      {/* Block List */}
      <div className="space-y-2">
        {blocks.map((block, idx) => {
          const isBlockBlurred = blurRecall && !revealedBlocks[block.id];
          const hasInlineTokens =
            block.text.includes('{{') || block.text.includes('[[');

          return (
            <div
              key={block.id}
              ref={(el) => {
                if (el) blockNodesRef.current.set(block.id, el);
                else blockNodesRef.current.delete(block.id);
              }}
              data-note-block-id={block.id}
              data-note-block-type={block.type}
              draggable={!readOnly}
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                if (dragIndex === null) return;
                e.preventDefault();
                setDragOverIndex(idx);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  onChange(reorderBlocks(blocks, dragIndex, idx));
                }
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              className={`group/blk relative flex items-start gap-1.5 rounded-lg transition-colors ${
                dragOverIndex === idx && dragIndex !== idx
                  ? 'ring-2 ring-[#2563EB]/60 bg-[#EFF6FF]/40 dark:bg-[#1E3A8A]/20'
                  : ''
              }`}
            >
              {/* Drag Handle & Block Action Menu */}
              {!readOnly && (
                <div className="relative pt-1.5 shrink-0">
                  <button
                    type="button"
                    data-block-drag-handle={block.id}
                    onClick={() => {
                      setOpenMenuBlockId((curr) =>
                        curr === block.id ? null : block.id
                      );
                      setConvertSubmenuFor(null);
                    }}
                    title="Drag to reorder · Click for Duplicate, Convert, or Delete"
                    aria-label="Block options and drag handle"
                    className="p-1 rounded text-[#94A3B8] hover:text-[#141B29] dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-grab active:cursor-grabbing"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </button>

                  {openMenuBlockId === block.id && (
                    <div
                      data-block-menu={block.id}
                      className="absolute left-0 top-8 z-50 w-44 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#151C28] shadow-xl py-1 text-xs text-[#141B29] dark:text-slate-100"
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          onChange(reorderBlocks(blocks, idx, idx - 1));
                          setOpenMenuBlockId(null);
                        }}
                        className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                        <span>Move up</span>
                      </button>
                      <button
                        type="button"
                        disabled={idx === blocks.length - 1}
                        onClick={() => {
                          onChange(reorderBlocks(blocks, idx, idx + 1));
                          setOpenMenuBlockId(null);
                        }}
                        className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                        <span>Move down</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChange(duplicateBlock(blocks, block.id));
                          setOpenMenuBlockId(null);
                        }}
                        className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConvertSubmenuFor((c) =>
                            c === block.id ? null : block.id
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Convert to</span>
                        </span>
                        <ChevronRight className="w-3 h-3" />
                      </button>

                      {convertSubmenuFor === block.id && (
                        <div className="border-t border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] py-1 max-h-44 overflow-y-auto">
                          {CONVERT_TARGETS.map((t) => (
                            <button
                              key={t.type}
                              type="button"
                              onClick={() => {
                                onChange(
                                  blocks.map((b) =>
                                    b.id === block.id
                                      ? convertBlockType(b, t.type, {
                                          pageNumber: currentPage,
                                        })
                                      : b
                                  )
                                );
                                setOpenMenuBlockId(null);
                                setConvertSubmenuFor(null);
                              }}
                              className="w-full px-4 py-1 text-left text-[11px] hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="my-1 border-t border-[#E2E8F0] dark:border-[#243044]" />
                      <button
                        type="button"
                        onClick={() => {
                          onChange(deleteBlock(blocks, block.id));
                          setOpenMenuBlockId(null);
                        }}
                        className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 text-[#D93025] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete block</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Block Body */}
              <div
                className="min-w-0 flex-1"
                onClick={() => {
                  if (isBlockBlurred) {
                    setRevealedBlocks((prev) => ({...prev, [block.id]: true}));
                  }
                }}
              >
                {/* HEADINGS H1 / H2 / H3 */}
                {(block.type === 'h1' || block.type === 'h2' || block.type === 'h3') && (
                  <input
                    type="text"
                    readOnly={readOnly}
                    value={block.text}
                    onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                    placeholder={
                      block.type === 'h1'
                        ? 'Heading 1…'
                        : block.type === 'h2'
                          ? 'Heading 2…'
                          : 'Heading 3…'
                    }
                    className={`w-full bg-transparent focus:outline-none text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] ${
                      block.type === 'h1'
                        ? 'text-lg font-bold pb-1 border-b border-[#E2E8F0] dark:border-[#243044]'
                        : block.type === 'h2'
                          ? 'text-base font-bold'
                          : 'text-sm font-semibold'
                    }`}
                  />
                )}

                {/* PARAGRAPH */}
                {block.type === 'paragraph' && (
                  <div>
                    {isBlockBlurred || (readOnly && hasInlineTokens) ? (
                      <div
                        className={`px-2 py-1.5 rounded-lg border border-transparent ${
                          isBlockBlurred ? 'cursor-pointer hover:bg-slate-100/60 dark:hover:bg-slate-800/50' : ''
                        }`}
                      >
                        <RecallRichText
                          text={block.text || 'Empty paragraph'}
                          blockId={block.id}
                          blurAll={isBlockBlurred}
                          revealedClozes={revealedClozes}
                          onToggleCloze={handleToggleCloze}
                          onJumpToPage={onJumpToPage}
                          onOpenNoteLink={onOpenNoteLink}
                          onOpenPdfLink={onOpenPdfLink}
                        />
                      </div>
                    ) : (
                      <>
                        <textarea
                          rows={Math.max(1, block.text.split('\n').length)}
                          readOnly={readOnly}
                          value={block.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateBlock(block.id, {text: val});
                            if (val.startsWith('/')) {
                              setSlashState({
                                open: true,
                                blockId: block.id,
                                query: val.slice(1),
                                selectedIndex: 0,
                              });
                            } else if (slashState.open && slashState.blockId === block.id) {
                              setSlashState((s) => ({...s, open: false}));
                            }
                          }}
                          onKeyDown={(e) => {
                            if (handleSlashKeyDown(e, block.id)) return;
                          }}
                          placeholder="Write text, {{recall answer}}, [[p.1]], or type / for blocks…"
                          className="w-full bg-transparent resize-none leading-relaxed text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none py-1 px-1 rounded focus:bg-slate-50/70 dark:focus:bg-slate-800/40"
                        />
                        {hasInlineTokens && (
                          <div className="mt-0.5 px-1.5 py-1 rounded-md bg-slate-50/80 dark:bg-slate-800/40 text-xs">
                            <RecallRichText
                              text={block.text}
                              blockId={block.id}
                              blurAll={false}
                              revealedClozes={revealedClozes}
                              onToggleCloze={handleToggleCloze}
                              onJumpToPage={onJumpToPage}
                            />
                          </div>
                        )}
                        {renderSlashMenuPopover(block.id)}
                      </>
                    )}
                  </div>
                )}

                {/* CALLOUT (6 Presets, crisp hairline border + icon + readable in Dark & Notebook themes) */}
                {block.type === 'callout' && (() => {
                  const kind = block.calloutKind ?? 'definition';
                  const preset = CALLOUT_PRESETS[kind];
                  return (
                    <div
                      data-callout-kind={kind}
                      className={`rounded-xl border ${preset.borderClass} ${preset.surfaceClass} p-3 space-y-2`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            className={`p-1 rounded-lg shrink-0 ${preset.iconBgClass}`}
                          >
                            <CalloutIcon kind={kind} className="w-3.5 h-3.5" />
                          </span>
                          <input
                            type="text"
                            readOnly={readOnly}
                            value={block.calloutTitle ?? preset.label}
                            onChange={(e) =>
                              updateBlock(block.id, {calloutTitle: e.target.value})
                            }
                            className={`min-w-0 flex-1 bg-transparent font-semibold text-xs focus:outline-none ${preset.titleClass}`}
                          />
                        </div>
                        {!readOnly && (
                          <select
                            aria-label="Callout type"
                            value={kind}
                            onChange={(e) => {
                              const nextKind = e.target.value as CalloutKind;
                              updateBlock(block.id, {
                                calloutKind: nextKind,
                                calloutTitle: CALLOUT_PRESETS[nextKind].label,
                              });
                            }}
                            className="h-6 px-1.5 rounded-md border border-black/10 dark:border-white/15 bg-white/80 dark:bg-[#0F141E]/80 text-[11px] text-[#141B29] dark:text-slate-100 cursor-pointer"
                          >
                            {CALLOUT_KINDS.map((k) => (
                              <option key={k} value={k}>
                                {CALLOUT_PRESETS[k].label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      {isBlockBlurred ? (
                        <div className="cursor-pointer">
                          <RecallRichText
                            text={block.text || 'Tap to reveal callout notes'}
                            blockId={block.id}
                            blurAll={true}
                            revealedClozes={revealedClozes}
                            onToggleCloze={handleToggleCloze}
                            onJumpToPage={onJumpToPage}
                          />
                        </div>
                      ) : (
                        <>
                          <textarea
                            rows={Math.max(2, block.text.split('\n').length)}
                            readOnly={readOnly}
                            value={block.text}
                            onChange={(e) =>
                              updateBlock(block.id, {text: e.target.value})
                            }
                            placeholder={`Write ${preset.label.toLowerCase()}… (supports {{cloze}} & [[p.${currentPage}]])`}
                            className="w-full bg-transparent resize-none leading-relaxed text-[#141B29] dark:text-slate-100 placeholder:text-[#64748B]/75 focus:outline-none"
                          />
                          {hasInlineTokens && (
                            <div className="pt-1 border-t border-black/5 dark:border-white/10 text-xs">
                              <RecallRichText
                                text={block.text}
                                blockId={block.id}
                                blurAll={false}
                                revealedClozes={revealedClozes}
                                onToggleCloze={handleToggleCloze}
                                onJumpToPage={onJumpToPage}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* TOGGLE BLOCK (Quiz / Active Recall Collapsible) */}
                {block.type === 'toggle' && (
                  <div
                    data-toggle-block="true"
                    data-toggle-collapsed={block.collapsed ? 'true' : 'false'}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white/85 dark:bg-[#151C28]/85 overflow-hidden"
                  >
                    <div className="flex items-center gap-1.5 px-2.5 py-2 bg-[#F8FAFC]/80 dark:bg-[#111723]/80">
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {collapsed: !block.collapsed})
                        }
                        aria-expanded={!block.collapsed}
                        aria-label={block.collapsed ? 'Expand toggle' : 'Collapse toggle'}
                        className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-[#D93025] cursor-pointer shrink-0"
                      >
                        {block.collapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                      <input
                        type="text"
                        readOnly={readOnly}
                        value={block.toggleTitle ?? ''}
                        onChange={(e) =>
                          updateBlock(block.id, {toggleTitle: e.target.value})
                        }
                        placeholder="Question or prompt (visible when collapsed)…"
                        className="min-w-0 flex-1 bg-transparent font-semibold text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none"
                      />
                      <span className="text-[10px] text-[#64748B] dark:text-slate-400 shrink-0">
                        {block.collapsed ? 'Hidden' : 'Shown'}
                      </span>
                    </div>

                    {!block.collapsed && (
                      <div className="px-3 py-2.5 border-t border-[#E2E8F0] dark:border-[#243044]">
                        {isBlockBlurred ? (
                          <div className="cursor-pointer">
                            <RecallRichText
                              text={block.text || 'Tap to reveal answer'}
                              blockId={block.id}
                              blurAll={true}
                              revealedClozes={revealedClozes}
                              onToggleCloze={handleToggleCloze}
                              onJumpToPage={onJumpToPage}
                            />
                          </div>
                        ) : (
                          <>
                            <textarea
                              rows={Math.max(2, block.text.split('\n').length)}
                              readOnly={readOnly}
                              value={block.text}
                              onChange={(e) =>
                                updateBlock(block.id, {text: e.target.value})
                              }
                              placeholder="Answer or explanation (hidden in Quiz mode)…"
                              className="w-full bg-transparent resize-none leading-relaxed text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none"
                            />
                            {hasInlineTokens && (
                              <div className="mt-1 pt-1 border-t border-[#E2E8F0] dark:border-[#243044] text-xs">
                                <RecallRichText
                                  text={block.text}
                                  blockId={block.id}
                                  blurAll={false}
                                  revealedClozes={revealedClozes}
                                  onToggleCloze={handleToggleCloze}
                                  onJumpToPage={onJumpToPage}
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* CODE BLOCK (Offline Syntax Highlighting, Filename, Line Numbers, Copy, Expected Output) */}
                {block.type === 'code' && (() => {
                  const lang: CodeLanguage = block.codeLanguage ?? 'python';
                  const isEditingCode = Boolean(editingCodeIds[block.id]) && !readOnly;
                  const tokenizedLines = tokenizeCode(block.text || '', lang);
                  return (
                    <div
                      data-code-block-lang={lang}
                      className="rounded-xl border border-[#CBD5E1] dark:border-[#334155] overflow-hidden bg-[#F8FAFC] dark:bg-[#0F172A]"
                    >
                      {/* Filename & Controls Header */}
                      <div className="px-2.5 py-1.5 bg-[#1E293B] text-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Code2 className="w-3.5 h-3.5 text-[#F87171] shrink-0" />
                          <input
                            type="text"
                            readOnly={readOnly}
                            value={block.codeFilename ?? ''}
                            onChange={(e) =>
                              updateBlock(block.id, {codeFilename: e.target.value})
                            }
                            placeholder="filename.py"
                            className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!readOnly && (
                            <select
                              aria-label="Code language"
                              value={lang}
                              onChange={(e) => {
                                const nextLang = e.target.value as CodeLanguage;
                                const meta = CODE_LANGUAGES.find((l) => l.id === nextLang);
                                updateBlock(block.id, {
                                  codeLanguage: nextLang,
                                  codeFilename:
                                    block.codeFilename?.trim()
                                      ? block.codeFilename
                                      : meta?.defaultFilename ?? `code.${nextLang}`,
                                });
                              }}
                              className="h-6 px-1.5 rounded bg-[#0F172A] border border-slate-600 text-[11px] font-mono text-slate-100 cursor-pointer"
                            >
                              {CODE_LANGUAGES.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingCodeIds((prev) => ({
                                  ...prev,
                                  [block.id]: !prev[block.id],
                                }))
                              }
                              className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-medium cursor-pointer"
                            >
                              {isEditingCode ? 'Highlight' : 'Edit'}
                            </button>
                          )}

                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() =>
                                updateBlock(block.id, {
                                  showExpectedOutput: !block.showExpectedOutput,
                                })
                              }
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                                block.showExpectedOutput
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                              }`}
                              title="Toggle Expected output box"
                            >
                              <Terminal className="w-3 h-3" />
                              <span>Output</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleCopyCode(block.id, block.text)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-medium cursor-pointer"
                            title="Copy code"
                          >
                            {copiedCodeId === block.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Code Body with Line Numbers */}
                      {isEditingCode ? (
                        <textarea
                          rows={Math.max(4, block.text.split('\n').length + 1)}
                          value={block.text}
                          onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                          spellCheck={false}
                          placeholder={`Write ${lang} code here…`}
                          className="w-full p-3 font-mono text-xs leading-5 bg-[#F8FAFC] dark:bg-[#0F172A] text-[#141B29] dark:text-slate-100 focus:outline-none resize-y"
                        />
                      ) : (
                        <div
                          onClick={() => {
                            if (!readOnly && !isBlockBlurred) {
                              setEditingCodeIds((prev) => ({...prev, [block.id]: true}));
                            }
                          }}
                          className={`overflow-x-auto font-mono text-xs leading-5 py-2 ${
                            !readOnly ? 'cursor-text' : ''
                          } ${isBlockBlurred ? 'blur-[5px] select-none' : ''}`}
                        >
                          {tokenizedLines.map((tokens, lineIdx) => (
                            <div key={lineIdx} className="flex px-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.03]">
                              <span className="w-8 pr-3 text-right select-none tabular-nums text-[11px] text-[#94A3B8] dark:text-slate-500 shrink-0">
                                {lineIdx + 1}
                              </span>
                              <span className="whitespace-pre flex-1">
                                {tokens.length === 1 && tokens[0].text === ''
                                  ? ' '
                                  : tokens.map((tok, tIdx) => (
                                      <span
                                        key={tIdx}
                                        className={getSyntaxTokenClass(tok.kind)}
                                      >
                                        {tok.text}
                                      </span>
                                    ))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Optional Expected Output Box */}
                      {(block.showExpectedOutput || block.expectedOutput?.trim()) && (
                        <div className="border-t border-[#CBD5E1] dark:border-[#334155] bg-[#ECFDF5]/80 dark:bg-[#052E16]/40 px-3 py-2 space-y-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#047857] dark:text-[#6EE7B7]">
                            <Terminal className="w-3 h-3" />
                            <span>Expected output</span>
                          </div>
                          <textarea
                            rows={Math.max(1, (block.expectedOutput ?? '').split('\n').length)}
                            readOnly={readOnly}
                            value={block.expectedOutput ?? ''}
                            onChange={(e) =>
                              updateBlock(block.id, {expectedOutput: e.target.value})
                            }
                            placeholder="Expected console output…"
                            className={`w-full bg-transparent font-mono text-xs text-[#064E3B] dark:text-[#A7F3D0] placeholder:text-[#047857]/50 focus:outline-none resize-none ${
                              isBlockBlurred ? 'blur-[5px] select-none' : ''
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* MATH EQUATION BLOCK (Offline KaTeX + graceful fallback) */}
                {block.type === 'math' && (
                  <div className="rounded-xl border border-[#DDD6FE] dark:border-[#5B21B6]/70 bg-[#F5F3FF]/85 dark:bg-[#2E1065]/35 p-3 space-y-1.5">
                    <div
                      className={`text-center text-base text-[#4C1D95] dark:text-[#DDD6FE] py-1 ${
                        isBlockBlurred ? 'blur-[5px] select-none' : ''
                      }`}
                    >
                      <MathExpression
                        tex={block.text || 'a^2 + b^2 = c^2'}
                        displayMode={true}
                      />
                    </div>
                    {!readOnly && (
                      <input
                        type="text"
                        value={block.text}
                        onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                        placeholder="LaTeX equation (e.g. \frac{1}{2}mv^2, \sqrt{b^2 - 4ac})"
                        className="w-full h-7 px-2 rounded-md border border-[#DDD6FE] dark:border-[#5B21B6]/60 bg-white/80 dark:bg-[#0F141E]/80 font-mono text-[11px] text-[#141B29] dark:text-slate-100 focus:outline-none"
                      />
                    )}
                  </div>
                )}

                {/* TABLE BLOCK (Reuses Run 3 Formula-Capable EditableTableBlock) */}
                {block.type === 'table' && block.tableData && (
                  <EditableTableBlock
                    table={block.tableData}
                    onChange={(nextTbl) => updateBlock(block.id, {tableData: nextTbl})}
                    readOnly={readOnly}
                    isDark={darkSurface}
                    compact={compact}
                  />
                )}

                {/* CHART BLOCK (Reuses Run 3 Offline SVG Chart Engine) */}
                {block.type === 'chart' && block.chartData && (() => {
                  const chart = block.chartData;
                  const svg = renderChartToSvg(chart, 460, 240, darkSurface);
                  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
                  const isEditingChart = Boolean(editingChartIds[block.id]);
                  return (
                    <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] p-2.5 space-y-2">
                      <img
                        src={src}
                        alt={chart.title || 'Chart'}
                        className="w-full h-auto block rounded-lg"
                      />
                      {!readOnly && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#E2E8F0] dark:border-[#243044] text-[11px]">
                          <div className="flex flex-wrap items-center gap-1">
                            <select
                              aria-label="Chart type"
                              value={chart.type}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  chartData: {
                                    ...chart,
                                    type: e.target.value as ChartType,
                                  },
                                })
                              }
                              className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
                            >
                              {CHART_TYPE_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Chart palette"
                              value={chart.palette}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  chartData: {
                                    ...chart,
                                    palette: e.target.value as typeof chart.palette,
                                  },
                                })
                              }
                              className="h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
                            >
                              {Object.entries(CHART_PALETTES).map(([pid, p]) => (
                                <option key={pid} value={pid}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingChartIds((prev) => ({
                                ...prev,
                                [block.id]: !prev[block.id],
                              }))
                            }
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-[#D93025] font-medium cursor-pointer"
                          >
                            {isEditingChart ? 'Done' : 'Edit data'}
                          </button>
                        </div>
                      )}
                      {isEditingChart && !readOnly && (
                        <div className="space-y-1.5 text-[11px] bg-[#F8FAFC] dark:bg-[#0F141E] p-2 rounded-lg">
                          <input
                            type="text"
                            value={chart.title}
                            onChange={(e) =>
                              updateBlock(block.id, {
                                chartData: {...chart, title: e.target.value},
                              })
                            }
                            placeholder="Chart title"
                            className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              value={chart.categories.join(', ')}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  chartData: {
                                    ...chart,
                                    categories: e.target.value
                                      .split(',')
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  },
                                })
                              }
                              placeholder="Labels (comma-separated)"
                              className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28]"
                            />
                            <input
                              type="text"
                              value={(chart.series[0]?.values ?? []).join(', ')}
                              onChange={(e) => {
                                const nums = e.target.value
                                  .split(',')
                                  .map((s) => Number(s.trim()))
                                  .filter((n) => Number.isFinite(n));
                                const nextSeries = [...chart.series];
                                if (nextSeries[0]) {
                                  nextSeries[0] = {...nextSeries[0], values: nums};
                                }
                                updateBlock(block.id, {
                                  chartData: {...chart, series: nextSeries},
                                });
                              }}
                              placeholder="Values (e.g. 75, 88, 92)"
                              className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] font-mono"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* DIAGRAM BLOCK (Run 5A Offline Vector Diagram Studio) */}
                {block.type === 'diagram' && block.diagramData && (() => {
                  const diag = block.diagramData;
                  const svg = renderDiagramToSvg(diag, 520, 290, darkSurface);
                  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
                  return (
                    <div
                      data-note-diagram-block="true"
                      className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white dark:bg-[#151C28] p-2.5 space-y-2"
                    >
                      <img
                        src={src}
                        alt={diag.title || 'Diagram'}
                        className="w-full h-auto block rounded-lg"
                        style={getInkOnPaperBlendStyle(darkSurface, true)}
                      />
                      {!readOnly && (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#243044] text-[11px]">
                          <span className="text-[#64748B] dark:text-slate-400 capitalize">
                            {diag.kind} · {diag.stemConfig ? 'Parametric STEM' : `${diag.nodes.length} nodes`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingDiagramBlockId(block.id)}
                            className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-[#D93025] font-medium cursor-pointer"
                          >
                            Edit Diagram
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* STUDY ASSET VAULT BLOCK (2-Layer Unlabeled Art + Editable Callout Pins) */}
                {block.type === 'vault-asset' && (
                  <div
                    data-note-vault-block="true"
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white/60 dark:bg-[#151C28]/60 p-2.5 space-y-2"
                  >
                    {block.vaultAssetData ? (
                      <>
                        <div className="h-[260px] w-full">
                          <VaultAssetViewer
                            asset={block.vaultAssetData}
                            isDarkPaper={darkSurface}
                            inkBlendMode
                            editable={!readOnly}
                            onChange={(nextAsset) =>
                              updateBlock(block.id, {vaultAssetData: nextAsset})
                            }
                          />
                        </div>
                        {!readOnly && (
                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-[#E2E8F0] dark:border-[#243044] text-[11px]">
                            <button
                              type="button"
                              onClick={() => {
                                setVaultTargetBlockId(block.id);
                                setVaultModalOpen(true);
                              }}
                              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:text-[#0F766E] font-medium cursor-pointer"
                            >
                              Replace from Vault
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setVaultTargetBlockId(block.id);
                          setVaultModalOpen(true);
                        }}
                        className="w-full py-6 rounded-lg border border-dashed border-[#0F766E]/50 text-[#0F766E] dark:text-teal-300 text-xs font-semibold hover:bg-[#F0FDFA] dark:hover:bg-teal-950/30 cursor-pointer flex items-center justify-center gap-2"
                      >
                        <Layers className="w-4 h-4" />
                        <span>Choose Diagram from Study Asset Vault</span>
                      </button>
                    )}
                  </div>
                )}

                {/* IMAGE BLOCK */}
                {block.type === 'image' && (
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-white/85 dark:bg-[#151C28]/85 p-2.5 space-y-2">
                    {block.imageDataUrl ? (
                      <img
                        src={block.imageDataUrl}
                        alt={block.caption || 'Embedded study image'}
                        className="max-h-72 mx-auto rounded-lg object-contain block"
                      />
                    ) : (
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => {
                          imageUploadBlockIdRef.current = block.id;
                          imageFileInputRef.current?.click();
                        }}
                        className="w-full py-6 rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#334155] flex flex-col items-center justify-center gap-1.5 text-xs text-[#64748B] dark:text-slate-400 hover:border-[#D93025] hover:text-[#D93025] cursor-pointer"
                      >
                        <ImagePlus className="w-5 h-5" />
                        <span>Choose image from device (100% offline)</span>
                      </button>
                    )}
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={block.caption ?? ''}
                      onChange={(e) => updateBlock(block.id, {caption: e.target.value})}
                      placeholder="Caption (optional)…"
                      className="w-full text-center bg-transparent text-[11px] italic text-[#64748B] dark:text-slate-400 focus:outline-none"
                    />
                  </div>
                )}

                {/* CHECKLIST BLOCK */}
                {block.type === 'checklist' && (
                  <div className="space-y-1.5 py-1">
                    {(block.checklistItems ?? []).map((item) => (
                      <div key={item.id} className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={item.checked}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              checklistItems: (block.checklistItems ?? []).map((it) =>
                                it.id === item.id
                                  ? {...it, checked: e.target.checked}
                                  : it
                              ),
                            })
                          }
                          className="mt-1 accent-[#D93025] cursor-pointer"
                        />
                        <input
                          type="text"
                          readOnly={readOnly}
                          value={item.text}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              checklistItems: (block.checklistItems ?? []).map((it) =>
                                it.id === item.id
                                  ? {...it, text: e.target.value}
                                  : it
                              ),
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !readOnly) {
                              e.preventDefault();
                              updateBlock(block.id, {
                                checklistItems: [
                                  ...(block.checklistItems ?? []),
                                  {
                                    id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                    text: '',
                                    checked: false,
                                  },
                                ],
                              });
                            }
                          }}
                          placeholder="Revision task…"
                          className={`min-w-0 flex-1 bg-transparent focus:outline-none ${
                            item.checked
                              ? 'line-through text-[#94A3B8]'
                              : 'text-[#141B29] dark:text-slate-100'
                          } ${isBlockBlurred ? 'blur-[5px] select-none' : ''}`}
                        />
                        {!readOnly && (block.checklistItems?.length ?? 0) > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, {
                                checklistItems: (block.checklistItems ?? []).filter(
                                  (it) => it.id !== item.id
                                ),
                              })
                            }
                            className="p-0.5 text-[#94A3B8] hover:text-[#D93025] cursor-pointer"
                            aria-label="Remove checklist item"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {
                            checklistItems: [
                              ...(block.checklistItems ?? []),
                              {
                                id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                text: '',
                                checked: false,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#D93025] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add item</span>
                      </button>
                    )}
                  </div>
                )}

                {/* QUOTE BLOCK (Clean hairline border + subtle tinted surface) */}
                {block.type === 'quote' && (
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC]/90 dark:bg-[#111723]/90 px-3.5 py-2.5 space-y-1">
                    <textarea
                      rows={Math.max(1, block.text.split('\n').length)}
                      readOnly={readOnly}
                      value={block.text}
                      onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                      placeholder="Quote or key textbook excerpt…"
                      className={`w-full bg-transparent italic resize-none text-[#334155] dark:text-slate-200 placeholder:text-[#94A3B8] focus:outline-none ${
                        isBlockBlurred ? 'blur-[5px] select-none' : ''
                      }`}
                    />
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={block.quoteAuthor ?? ''}
                      onChange={(e) =>
                        updateBlock(block.id, {quoteAuthor: e.target.value})
                      }
                      placeholder="— Source or author (optional)"
                      className="w-full bg-transparent text-[11px] text-[#64748B] dark:text-slate-400 focus:outline-none"
                    />
                  </div>
                )}

                {/* DIVIDER BLOCK */}
                {block.type === 'divider' && (
                  <hr className="my-2.5 border-t border-[#CBD5E1] dark:border-[#334155]" />
                )}

                {/* COLUMNS BLOCK (2 or 3 side-by-side columns) */}
                {block.type === 'columns' && (() => {
                  const colCount: 2 | 3 = block.columnCount === 3 ? 3 : 2;
                  const cols = block.columns ?? Array.from({length: colCount}, () => '');
                  return (
                    <div className="space-y-1.5">
                      {!readOnly && (
                        <div className="flex items-center justify-end gap-1 text-[10px]">
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, {
                                columnCount: 2,
                                columns: [cols[0] ?? '', cols[1] ?? ''],
                              })
                            }
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              colCount === 2
                                ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
                                : 'text-[#64748B]'
                            }`}
                          >
                            2 cols
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateBlock(block.id, {
                                columnCount: 3,
                                columns: [cols[0] ?? '', cols[1] ?? '', cols[2] ?? ''],
                              })
                            }
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              colCount === 3
                                ? 'bg-[#D93025]/10 text-[#D93025] font-semibold'
                                : 'text-[#64748B]'
                            }`}
                          >
                            3 cols
                          </button>
                        </div>
                      )}
                      <div
                        className={`grid gap-2 ${
                          colCount === 3
                            ? 'grid-cols-1 sm:grid-cols-3'
                            : 'grid-cols-1 sm:grid-cols-2'
                        }`}
                      >
                        {Array.from({length: colCount}, (_, cIdx) => (
                          <textarea
                            key={cIdx}
                            rows={3}
                            readOnly={readOnly}
                            value={cols[cIdx] ?? ''}
                            onChange={(e) => {
                              const nextCols = Array.from(
                                {length: colCount},
                                (_, i) => (i === cIdx ? e.target.value : cols[i] ?? '')
                              );
                              updateBlock(block.id, {columns: nextCols});
                            }}
                            placeholder={`Column ${cIdx + 1}…`}
                            className={`w-full p-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-white/80 dark:bg-[#151C28]/80 resize-y text-xs text-[#141B29] dark:text-slate-100 placeholder:text-[#94A3B8] focus:outline-none focus:border-[#D93025] ${
                              isBlockBlurred ? 'blur-[5px] select-none' : ''
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* PAGE LINK BLOCK ([[p.N]]) */}
                {block.type === 'page-link' && (
                  <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 rounded-xl border border-[#BFDBFE] dark:border-[#1E40AF]/60 bg-[#EFF6FF]/75 dark:bg-[#172554]/35">
                    <button
                      type="button"
                      onClick={() => onJumpToPage?.(block.pageNumber ?? 1)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1D4ED8] text-white font-mono text-[11px] font-semibold hover:bg-[#1E40AF] cursor-pointer shrink-0"
                      title={`Jump to PDF Page ${block.pageNumber ?? 1}`}
                    >
                      <Link2 className="w-3 h-3" />
                      <span>{`[[p.${block.pageNumber ?? 1}]]`}</span>
                    </button>
                    {!readOnly && (
                      <label className="inline-flex items-center gap-1 text-[11px] text-[#475569] dark:text-slate-300 shrink-0">
                        <span>p.</span>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, numPages)}
                          value={block.pageNumber ?? 1}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              pageNumber: Math.max(
                                1,
                                Math.min(Math.max(1, numPages), Number(e.target.value) || 1)
                              ),
                            })
                          }
                          className="w-12 h-6 px-1 rounded border border-[#BFDBFE] dark:border-[#1E40AF] bg-white dark:bg-[#0F141E] font-mono text-xs tabular-nums"
                        />
                      </label>
                    )}
                    <input
                      type="text"
                      readOnly={readOnly}
                      value={block.text}
                      onChange={(e) => updateBlock(block.id, {text: e.target.value})}
                      placeholder="Citation note…"
                      className="min-w-0 flex-1 bg-transparent text-xs text-[#141B29] dark:text-slate-100 placeholder:text-[#64748B] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* On-demand slash popover when triggered via Add block or '/' shortcut */}
      {!readOnly && renderSlashMenuPopover(null)}

      <DiagramStudioModal
        open={editingDiagramBlockId !== null}
        initialDiagram={
          blocks.find((b) => b.id === editingDiagramBlockId)?.diagramData ?? null
        }
        darkMode={darkSurface}
        onClose={() => setEditingDiagramBlockId(null)}
        onInsert={(updated: DiagramData) => {
          if (editingDiagramBlockId) {
            updateBlock(editingDiagramBlockId, {diagramData: updated});
          }
          setEditingDiagramBlockId(null);
        }}
      />

      <StudyAssetVaultModal
        open={vaultModalOpen}
        darkMode={darkSurface}
        defaultInkBlend
        onClose={() => {
          setVaultModalOpen(false);
          setVaultTargetBlockId(null);
        }}
        onInsert={(placed) => {
          if (vaultTargetBlockId) {
            updateBlock(vaultTargetBlockId, {vaultAssetData: placed});
          } else {
            const created = createNoteBlock('vault-asset', {pageNumber: currentPage});
            onChange([...blocks, {...created, vaultAssetData: placed}]);
          }
          setVaultModalOpen(false);
          setVaultTargetBlockId(null);
        }}
      />
    </div>
  );
};

export {SLASH_COMMANDS};
