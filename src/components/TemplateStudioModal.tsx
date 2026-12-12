import {
  BookmarkPlus,
  Copy,
  FileDown,
  FilePlus2,
  Grid,
  LayoutTemplate,
  PenLine,
  Plus,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {
  BUILTIN_TEMPLATES,
  createTemplateInstanceFromDef,
  duplicateTemplateInstance,
  exportTemplateInstanceToPdf,
  getTemplateById,
  type TemplateCategory,
  type TemplateDefinition,
  type TemplatePageInstance,
} from '../engines/templatesEngine';
import type {
  NotebookCustomTheme,
  StylusSettings,
  StylusStroke,
} from '../types/document';
import {downloadPdfBytes} from '../utils/download';
import {isHexDark} from '../utils/notebookTheme';
import {StylusInkLayer} from './StylusInkLayer';

interface TemplateStudioModalProps {
  open: boolean;
  onClose: () => void;
  docKey: string;
  docName: string;
  currentPage: number;
  theme: NotebookCustomTheme;
  stylusSettings: StylusSettings;
  customTemplates: TemplateDefinition[];
  instances: TemplatePageInstance[];
  readOnlyOriginal?: boolean;
  onSaveInstance: (inst: TemplatePageInstance) => Promise<void>;
  onDeleteInstance: (id: string) => Promise<void>;
  onSaveCustomTemplate: (def: TemplateDefinition) => Promise<void>;
  onDeleteCustomTemplate: (id: string) => Promise<void>;
  onInsertIntoPdf: (
    inst: TemplatePageInstance,
    def: TemplateDefinition
  ) => Promise<void>;
  onNotify: (
    kind: 'success' | 'error' | 'info',
    title: string,
    detail?: string
  ) => void;
}

export const TemplateSvgPreview: React.FC<{
  template: TemplateDefinition;
  theme: NotebookCustomTheme;
  className?: string;
}> = ({template, theme, className = 'w-full h-36'}) => {
  const dark = isHexDark(theme.paperColor);
  const accentFill = dark ? 'rgba(255,255,255,0.06)' : 'rgba(217,48,37,0.06)';
  return (
    <svg
      viewBox="0 0 100 132"
      className={`${className} rounded-lg border border-black/10 dark:border-white/10`}
      style={{backgroundColor: theme.paperColor}}
      aria-hidden="true"
    >
      {/* Subtle paper rules hint */}
      {theme.paperStyle !== 'plain' &&
        Array.from({length: 14}, (_, i) => (
          <line
            key={i}
            x1={4}
            y1={10 + i * 8.5}
            x2={96}
            y2={10 + i * 8.5}
            stroke={theme.lineColor}
            strokeOpacity={0.28}
            strokeWidth={0.4}
          />
        ))}

      {/* Connectors */}
      {template.connectors?.map((c, idx) => (
        <line
          key={`c-${idx}`}
          x1={c.x1 * 100}
          y1={c.y1 * 132}
          x2={c.x2 * 100}
          y2={c.y2 * 132}
          stroke={theme.marginColor}
          strokeWidth={0.9}
          strokeOpacity={0.75}
        />
      ))}

      {/* Zones */}
      {template.zones.map((z) => {
        const x = z.x * 100;
        const y = z.y * 132;
        const w = z.w * 100;
        const h = z.h * 132;
        const strokeColor = z.accent ? theme.marginColor : theme.lineColor;
        return (
          <g key={z.id}>
            {z.shape === 'underline' ? (
              <line
                x1={x}
                y1={y + h}
                x2={x + w}
                y2={y + h}
                stroke={strokeColor}
                strokeWidth={z.accent ? 1.1 : 0.7}
              />
            ) : (
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={z.shape === 'rounded' ? 2.5 : 0.8}
                fill={z.accent ? accentFill : 'none'}
                stroke={strokeColor}
                strokeWidth={z.accent ? 0.95 : 0.7}
              />
            )}
            <text
              x={x + 2}
              y={y + Math.min(7, Math.max(4.5, h * 0.45))}
              fontSize={3.6}
              fontWeight={600}
              fill={z.accent ? theme.marginColor : theme.inkColor}
              opacity={0.82}
            >
              {z.label.slice(0, 18)}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const TemplateStudioModal: React.FC<TemplateStudioModalProps> = ({
  open,
  onClose,
  docKey,
  docName,
  currentPage,
  theme,
  stylusSettings,
  customTemplates,
  instances,
  readOnlyOriginal = false,
  onSaveInstance,
  onDeleteInstance,
  onSaveCustomTemplate,
  onDeleteCustomTemplate,
  onInsertIntoPdf,
  onNotify,
}) => {
  const [view, setView] = useState<'picker' | 'editor'>(() =>
    instances.length > 0 ? 'editor' : 'picker'
  );
  const [category, setCategory] = useState<'all' | TemplateCategory>('all');
  const [activeInstanceId, setActiveInstanceId] = useState<string | null>(
    instances[0]?.id ?? null
  );
  const [pageFilterOnlyCurrent, setPageFilterOnlyCurrent] = useState(false);
  const [sheetDrawMode, setSheetDrawMode] = useState(false);
  const [savingCustomName, setSavingCustomName] = useState(false);
  const [customNameInput, setCustomNameInput] = useState('');
  const [busyExport, setBusyExport] = useState(false);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const allTemplates = useMemo(
    () => [...BUILTIN_TEMPLATES, ...customTemplates],
    [customTemplates]
  );

  const filteredTemplates = useMemo(() => {
    if (category === 'all') return allTemplates;
    return allTemplates.filter((t) => t.category === category);
  }, [allTemplates, category]);

  const activeInstance = useMemo(() => {
    if (!activeInstanceId) return instances[0] ?? null;
    return (
      instances.find((i) => i.id === activeInstanceId) ?? instances[0] ?? null
    );
  }, [activeInstanceId, instances]);

  const activeDef = useMemo(() => {
    if (!activeInstance) return null;
    return (
      getTemplateById(activeInstance.templateId, customTemplates) ??
      BUILTIN_TEMPLATES[0]
    );
  }, [activeInstance, customTemplates]);

  if (!open) return null;

  const visibleInstances = pageFilterOnlyCurrent
    ? instances.filter((i) => i.pageNumber === currentPage)
    : instances;

  const handlePickTemplate = async (def: TemplateDefinition) => {
    if (readOnlyOriginal) {
      onNotify(
        'info',
        'Viewing read-only Original',
        'Switch to "My copy" to add templates.'
      );
      return;
    }
    const inst = createTemplateInstanceFromDef(def, docKey, currentPage);
    await onSaveInstance(inst);
    setActiveInstanceId(inst.id);
    setView('editor');
    setSheetDrawMode(false);
  };

  const handlePatchActiveInstance = (
    updater: (prev: TemplatePageInstance) => TemplatePageInstance
  ) => {
    if (!activeInstance || readOnlyOriginal) return;
    const next = updater(activeInstance);
    void onSaveInstance(next);
  };

  const handleDuplicate = async () => {
    if (!activeInstance || readOnlyOriginal) return;
    const copy = duplicateTemplateInstance(activeInstance, currentPage);
    await onSaveInstance(copy);
    setActiveInstanceId(copy.id);
    onNotify('success', 'Duplicated template sheet');
  };

  const handleSaveAsCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDef || !activeInstance) return;
    const name = customNameInput.trim();
    if (!name) return;
    const customDef: TemplateDefinition = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      category: 'custom',
      tagline: `Custom layout based on ${activeDef.name}`,
      zones: activeDef.zones.map((z) => ({
        ...z,
        placeholder:
          activeInstance.zoneValues[z.id]?.trim().slice(0, 60) || z.placeholder,
      })),
      connectors: activeDef.connectors ? [...activeDef.connectors] : undefined,
      isCustom: true,
      createdAt: Date.now(),
    };
    await onSaveCustomTemplate(customDef);
    setSavingCustomName(false);
    setCustomNameInput('');
    onNotify('success', `Saved "${name}" to Custom Templates`);
  };

  const handleExportPdf = async () => {
    if (!activeInstance || !activeDef || busyExport) return;
    setBusyExport(true);
    try {
      const bytes = await exportTemplateInstanceToPdf(
        activeInstance,
        activeDef,
        theme
      );
      const slug = activeInstance.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      downloadPdfBytes(bytes, `${slug || 'template'}.pdf`);
      onNotify('success', 'Exported template page as offline PDF');
    } catch (err) {
      onNotify(
        'error',
        'Template PDF export failed',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyExport(false);
    }
  };

  const handleInsertIntoCurrentPdf = async () => {
    if (!activeInstance || !activeDef || busyExport || readOnlyOriginal) return;
    setBusyExport(true);
    try {
      await onInsertIntoPdf(activeInstance, activeDef);
      onClose();
    } finally {
      setBusyExport(false);
    }
  };

  const paperPatternStyle: React.CSSProperties = (() => {
    const step = theme.lineHeight;
    if (theme.paperStyle === 'grid') {
      return {
        backgroundColor: theme.paperColor,
        backgroundImage: `linear-gradient(to right, ${theme.lineColor}33 1px, transparent 1px), linear-gradient(to bottom, ${theme.lineColor}33 1px, transparent 1px)`,
        backgroundSize: `${step}px ${step}px`,
      };
    }
    if (theme.paperStyle === 'dotted') {
      return {
        backgroundColor: theme.paperColor,
        backgroundImage: `radial-gradient(${theme.lineColor}55 1px, transparent 1px)`,
        backgroundSize: `${step}px ${step}px`,
      };
    }
    if (theme.paperStyle === 'plain') {
      return {backgroundColor: theme.paperColor};
    }
    return {
      backgroundColor: theme.paperColor,
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${step - 1}px, ${theme.lineColor}38 ${step - 1}px, ${theme.lineColor}38 ${step}px)`,
      backgroundSize: `100% ${step}px`,
    };
  })();

  const darkPaper = isHexDark(theme.paperColor);

  return (
    <div className="fixed inset-0 z-50 bg-[#0F141E]/55 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[92vh] rounded-2xl bg-white dark:bg-[#141B29] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Modal Header */}
        <div className="h-12 px-4 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <LayoutTemplate className="w-4 h-4 text-[#D93025] shrink-0" />
            <span className="text-sm font-semibold text-[#141B29] dark:text-slate-100 truncate">
              Templates Studio
            </span>
            <span className="hidden sm:inline text-xs text-[#5A6578] dark:text-slate-400 truncate">
              · {docName} (Page {currentPage})
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-lg border border-[#DDE2EA] dark:border-[#283347] overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setView('picker')}
                className={`px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer ${
                  view === 'picker'
                    ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-medium'
                    : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
                <span>Picker ({allTemplates.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setView('editor')}
                className={`px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer ${
                  view === 'editor'
                    ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-medium'
                    : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>My Sheets ({instances.length})</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5A6578] hover:text-[#141B29] hover:bg-slate-100 dark:hover:bg-slate-800 dark:text-slate-300 cursor-pointer"
              aria-label="Close Templates Studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* VIEW 1: 17+ TEMPLATE PICKER WITH LIVE SVG PREVIEWS */}
        {view === 'picker' && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    {id: 'all', label: `All (${allTemplates.length})`},
                    {id: 'structured', label: 'Structured'},
                    {id: 'visual', label: 'Visual & Maps'},
                    {id: 'exam', label: 'Exam & Lab'},
                    {id: 'custom', label: `Custom (${customTemplates.length})`},
                  ] as {id: 'all' | TemplateCategory; label: string}[]
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      category === cat.id
                        ? 'bg-[#D93025] text-white'
                        : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[#5A6578] dark:text-slate-400">
                Inherits your current paper style &amp; colours · Typing + Stylus
                ready
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {filteredTemplates.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#5A6578] dark:text-slate-400">
                  No custom templates saved yet. Open any template and click
                  &ldquo;Save Custom&rdquo; to store reusable layouts locally.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="group relative rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#101622] hover:border-[#D93025] transition-colors p-2.5 flex flex-col gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => void handlePickTemplate(tpl)}
                        className="text-left flex flex-col gap-2 cursor-pointer flex-1"
                      >
                        <TemplateSvgPreview
                          template={tpl}
                          theme={theme}
                          className="w-full h-36"
                        />
                        <div>
                          <div className="text-xs font-semibold text-[#141B29] dark:text-slate-100 group-hover:text-[#D93025] transition-colors">
                            {tpl.name}
                          </div>
                          <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400 line-clamp-2 leading-snug mt-0.5">
                            {tpl.tagline}
                          </div>
                        </div>
                      </button>
                      {tpl.isCustom && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void onDeleteCustomTemplate(tpl.id);
                          }}
                          className="absolute top-3.5 right-3.5 p-1 rounded bg-white/90 dark:bg-[#141B29]/90 text-[#5A6578] hover:text-[#D93025] shadow-xs cursor-pointer"
                          title="Delete custom template"
                          aria-label={`Delete custom template ${tpl.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW 2: INTERACTIVE TYPING + STYLUS TEMPLATE SHEET EDITOR */}
        {view === 'editor' && (
          <div className="flex-1 flex flex-col md:flex-row min-h-0">
            {/* Attached Sheets List */}
            <aside className="w-full md:w-60 border-b md:border-b-0 md:border-r border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#101622] flex flex-col shrink-0 max-h-40 md:max-h-none">
              <div className="p-2.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setView('picker')}
                  className="flex-1 h-7 px-2 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPageFilterOnlyCurrent((v) => !v)}
                  className={`h-7 px-2 rounded-lg border text-[10.5px] font-medium cursor-pointer ${
                    pageFilterOnlyCurrent
                      ? 'border-[#D93025] text-[#D93025] bg-[#D93025]/10'
                      : 'border-[#DDE2EA] dark:border-[#283347] text-[#5A6578] dark:text-slate-400'
                  }`}
                  title="Filter sheets attached to current PDF page"
                >
                  p.{currentPage}
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {visibleInstances.length === 0 ? (
                  <p className="text-[11px] text-[#5A6578] dark:text-slate-400 text-center py-6 px-2">
                    No template sheets attached yet. Click &ldquo;Add
                    Template&rdquo; to pick from 17 designs.
                  </p>
                ) : (
                  visibleInstances.map((inst) => (
                    <div
                      key={inst.id}
                      onClick={() => setActiveInstanceId(inst.id)}
                      className={`rounded-lg px-2.5 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        activeInstance?.id === inst.id
                          ? 'bg-white dark:bg-[#18202F] border border-[#D93025]/60 text-[#141B29] dark:text-white font-medium'
                          : 'hover:bg-white/70 dark:hover:bg-[#18202F]/60 text-[#475569] dark:text-slate-300 border border-transparent'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{inst.title}</div>
                        <div className="text-[10px] font-mono text-[#5A6578] dark:text-slate-400">
                          Page {inst.pageNumber} · {inst.stylusStrokes.length}{' '}
                          ink
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={readOnlyOriginal}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteInstance(inst.id);
                        }}
                        className="p-1 text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                        aria-label={`Delete ${inst.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </aside>

            {/* Main Live Sheet Editor */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#E9ECF1] dark:bg-[#0D1119]">
              {activeInstance && activeDef ? (
                <>
                  {/* Action Strip */}
                  <div className="px-3 py-2 bg-white dark:bg-[#151C28] border-b border-[#E2E8F0] dark:border-[#243044] flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <input
                      type="text"
                      disabled={readOnlyOriginal}
                      value={activeInstance.title}
                      onChange={(e) =>
                        handlePatchActiveInstance((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      className="h-7 w-44 sm:w-56 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2 text-xs font-semibold text-[#141B29] dark:text-slate-100 focus:outline-none focus:border-[#D93025]"
                      aria-label="Template sheet title"
                    />

                    <div className="flex flex-wrap items-center gap-1.5">
                      <div className="flex items-center rounded-lg border border-[#DDE2EA] dark:border-[#283347] overflow-hidden text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSheetDrawMode(false)}
                          className={`h-7 px-2 inline-flex items-center gap-1 cursor-pointer ${
                            !sheetDrawMode
                              ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] font-medium'
                              : 'text-[#5A6578] dark:text-slate-300'
                          }`}
                        >
                          <Type className="w-3 h-3" />
                          <span>Type</span>
                        </button>
                        <button
                          type="button"
                          disabled={readOnlyOriginal}
                          onClick={() => setSheetDrawMode(true)}
                          className={`h-7 px-2 inline-flex items-center gap-1 cursor-pointer ${
                            sheetDrawMode
                              ? 'bg-[#D93025] text-white font-medium'
                              : 'text-[#5A6578] dark:text-slate-300'
                          }`}
                        >
                          <PenLine className="w-3 h-3" />
                          <span>Stylus</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={readOnlyOriginal}
                        onClick={() => void handleDuplicate()}
                        className="h-7 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        title="Duplicate sheet"
                      >
                        <Copy className="w-3 h-3" />
                        <span className="hidden sm:inline">Duplicate</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCustomNameInput(`${activeDef.name} Custom`);
                          setSavingCustomName((v) => !v);
                        }}
                        className="h-7 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        title="Save layout as reusable Custom Template"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        <span className="hidden lg:inline">Save Custom</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyExport}
                        onClick={() => void handleExportPdf()}
                        className="h-7 px-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-[11px] font-medium text-[#141B29] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                        title="Download this template sheet as an offline PDF"
                      >
                        <FileDown className="w-3 h-3" />
                        <span>Export PDF</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyExport || readOnlyOriginal}
                        onClick={() => void handleInsertIntoCurrentPdf()}
                        className="h-7 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                        title={`Insert rendered template into PDF after Page ${currentPage}`}
                      >
                        <FilePlus2 className="w-3 h-3" />
                        <span>Insert after p.{currentPage}</span>
                      </button>
                    </div>
                  </div>

                  {/* Save as Custom Template inline strip */}
                  {savingCustomName && (
                    <form
                      onSubmit={(e) => void handleSaveAsCustom(e)}
                      className="px-3 py-2 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-300/60 dark:border-amber-800/60 flex items-center gap-2 text-xs"
                    >
                      <span className="font-medium text-amber-950 dark:text-amber-200">
                        Custom template name:
                      </span>
                      <input
                        type="text"
                        autoFocus
                        value={customNameInput}
                        onChange={(e) => setCustomNameInput(e.target.value)}
                        className="h-7 flex-1 max-w-xs rounded-md border border-amber-400/80 bg-white dark:bg-[#141B29] px-2 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="h-7 px-2.5 rounded-md bg-[#141B29] text-white text-xs font-medium cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setSavingCustomName(false)}
                        className="h-7 px-2 text-xs text-[#5A6578] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </form>
                  )}

                  {/* Interactive A4 Sheet Canvas (Paper/Color inherited + Typing + StylusInkLayer) */}
                  <div className="flex-1 overflow-auto p-3 sm:p-6 flex justify-center">
                    <div
                      ref={sheetRef}
                      style={{
                        ...paperPatternStyle,
                        width: 680,
                        height: 920,
                        color: theme.inkColor,
                      }}
                      className="relative shrink-0 rounded-sm shadow-xl ring-1 ring-black/15 overflow-hidden"
                    >
                      {/* Connectors SVG behind inputs */}
                      {activeDef.connectors && (
                        <svg
                          viewBox="0 0 680 920"
                          className="pointer-events-none absolute inset-0 w-full h-full"
                        >
                          {activeDef.connectors.map((c, idx) => (
                            <line
                              key={idx}
                              x1={c.x1 * 680}
                              y1={c.y1 * 920}
                              x2={c.x2 * 680}
                              y2={c.y2 * 920}
                              stroke={theme.marginColor}
                              strokeWidth={1.6}
                              strokeOpacity={0.75}
                            />
                          ))}
                        </svg>
                      )}

                      {/* Editable Zones */}
                      {activeDef.zones.map((z) => {
                        const borderCol = z.accent
                          ? theme.marginColor
                          : theme.lineColor;
                        return (
                          <div
                            key={z.id}
                            style={{
                              left: `${z.x * 100}%`,
                              top: `${z.y * 100}%`,
                              width: `${z.w * 100}%`,
                              height: `${z.h * 100}%`,
                              borderColor: borderCol,
                              backgroundColor: z.accent
                                ? darkPaper
                                  ? 'rgba(255,255,255,0.04)'
                                  : 'rgba(255,255,255,0.45)'
                                : 'transparent',
                            }}
                            className={`absolute flex flex-col p-1.5 ${
                              z.shape === 'underline'
                                ? 'border-b-2'
                                : z.shape === 'rounded'
                                  ? 'border rounded-lg'
                                  : 'border rounded-[2px]'
                            }`}
                          >
                            <div
                              style={{
                                color: z.accent
                                  ? theme.marginColor
                                  : theme.inkColor,
                              }}
                              className="text-[10.5px] font-bold uppercase tracking-wide opacity-85 mb-0.5 select-none"
                            >
                              {z.label}
                            </div>
                            <textarea
                              disabled={readOnlyOriginal || sheetDrawMode}
                              value={activeInstance.zoneValues[z.id] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                handlePatchActiveInstance((prev) => ({
                                  ...prev,
                                  zoneValues: {
                                    ...prev.zoneValues,
                                    [z.id]: val,
                                  },
                                }));
                              }}
                              placeholder={z.placeholder}
                              style={{
                                color: theme.inkColor,
                                lineHeight: `${Math.max(18, theme.lineHeight - 2)}px`,
                              }}
                              className="flex-1 w-full bg-transparent text-xs resize-none focus:outline-none placeholder:opacity-45"
                            />
                          </div>
                        );
                      })}

                      {/* Stylus Ink Layer directly over template sheet */}
                      <StylusInkLayer
                        pageNumber={activeInstance.pageNumber}
                        surface="notebook"
                        width={680}
                        height={920}
                        active={sheetDrawMode && !readOnlyOriginal}
                        hidden={false}
                        isDarkSurface={darkPaper}
                        settings={stylusSettings}
                        strokes={activeInstance.stylusStrokes}
                        layoutRevision={activeInstance.id}
                        onCommitPageStrokes={(nextStrokes: StylusStroke[]) => {
                          handlePatchActiveInstance((prev) => ({
                            ...prev,
                            stylusStrokes: nextStrokes,
                          }));
                        }}
                        onAutoActivateStylus={() => {
                          if (!readOnlyOriginal) setSheetDrawMode(true);
                        }}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
                  <LayoutTemplate className="w-8 h-8 text-[#5A6578] opacity-50" />
                  <p className="text-sm font-medium text-[#141B29] dark:text-slate-100">
                    Pick a template to attach to Page {currentPage}
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('picker')}
                    className="px-3.5 py-2 rounded-lg bg-[#D93025] text-white text-xs font-semibold cursor-pointer"
                  >
                    Browse 17 Templates
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
