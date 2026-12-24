import {BookPlus, Check, FilePlus2, Layers, Sparkles, X} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  NOTEBOOK_TEMPLATE_OPTIONS,
  type NotebookOrientation,
  type NotebookPageSize,
  type NotebookPdfConfig,
  type NotebookPdfTemplateId,
} from '../engines/notebookPdfCreatorEngine';
import {BUILTIN_TEMPLATES} from '../engines/templatesEngine';

function TemplateMiniPreview({
  id,
  group,
}: {
  id: NotebookPdfTemplateId;
  group: 'paper' | 'featured' | 'templates';
}) {
  const w = 36;
  const h = 48;

  // Color + pattern config for all Paper Styles & Featured pages
  let bg = '#FFFFFF';
  let border = '#CBD5E1';
  let lineCol = '#94A3B8';
  let marginCol = '#EF4444';
  let mode:
    | 'blank'
    | 'ruled'
    | 'school-copy'
    | 'double-line'
    | 'four-line'
    | 'grid'
    | 'graph'
    | 'dots'
    | 'cornell'
    | 'sketch'
    | 'zones' = 'ruled';

  switch (id) {
    case 'blank':
      mode = 'blank';
      break;
    case 'ruled':
      lineCol = '#8FB0D9';
      mode = 'ruled';
      break;
    case 'school-copy':
      bg = '#FDF9EC';
      lineCol = '#6B9ED6';
      marginCol = '#DC2626';
      mode = 'school-copy';
      break;
    case 'double-line':
      bg = '#FEFDF6';
      lineCol = '#6B9ED6';
      marginCol = '#DC2626';
      mode = 'double-line';
      break;
    case 'four-line':
      bg = '#FFFDF9';
      lineCol = '#6093D6';
      marginCol = '#DC2626';
      mode = 'four-line';
      break;
    case 'grid':
      lineCol = '#94B4D4';
      mode = 'grid';
      break;
    case 'graph':
      bg = '#FDFFFD';
      lineCol = '#47A370';
      mode = 'graph';
      break;
    case 'dotted':
      lineCol = '#8899AE';
      mode = 'dots';
      break;
    case 'grid-light-pastel':
      bg = '#F8F7F3';
      lineCol = '#A8B2BF';
      mode = 'grid';
      break;
    case 'grid-pastel-pink':
      bg = '#FDF1F4';
      lineCol = '#E38FAC';
      border = '#E9B9C8';
      mode = 'grid';
      break;
    case 'grid-neutral':
      bg = '#EDEBE8';
      lineCol = '#949CA6';
      border = '#CFCAC3';
      mode = 'grid';
      break;
    case 'grid-dark-charcoal':
      bg = '#1E2128';
      lineCol = '#64748B';
      border = '#334155';
      mode = 'grid';
      break;
    case 'grid-dark-black':
      bg = '#0E0F13';
      lineCol = '#525E70';
      border = '#272E3B';
      mode = 'grid';
      break;
    case 'lined-pastel-pink':
      bg = '#FDF1F4';
      lineCol = '#E38AA8';
      marginCol = '#D13D70';
      border = '#E9B9C8';
      mode = 'ruled';
      break;
    case 'lined-dark-charcoal':
      bg = '#1E2128';
      lineCol = '#64748B';
      marginCol = '#F4728A';
      border = '#334155';
      mode = 'ruled';
      break;
    case 'dotted-pastel-sage':
      bg = '#EDF7F0';
      lineCol = '#479473';
      border = '#B8DEC6';
      mode = 'dots';
      break;
    case 'dotted-dark-charcoal':
      bg = '#1E2128';
      lineCol = '#7B8A9E';
      border = '#334155';
      mode = 'dots';
      break;
    case 'visual-cornell':
      bg = '#FEFDF8';
      border = '#CBD5E1';
      mode = 'cornell';
      break;
    case 'visual-sketch':
      bg = '#FFFFFF';
      border = '#94A3B8';
      mode = 'sketch';
      break;
    default:
      if (group === 'templates') mode = 'zones';
      break;
  }

  const builtin =
    mode === 'zones' ? BUILTIN_TEMPLATES.find((t) => t.id === id) : undefined;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      data-template-preview={id}
      className="rounded-[5px] shadow-xs shrink-0 block"
      style={{border: `1px solid ${border}`}}
    >
      <rect x={0} y={0} width={w} height={h} fill={bg} />

      {mode === 'ruled' && (
        <>
          <line x1={6} y1={0} x2={6} y2={h} stroke={marginCol} strokeWidth={0.8} strokeOpacity={0.75} />
          {[9, 15, 21, 27, 33, 39, 44].map((y) => (
            <line key={y} x1={0} y1={y} x2={w} y2={y} stroke={lineCol} strokeWidth={0.65} strokeOpacity={0.72} />
          ))}
        </>
      )}

      {mode === 'school-copy' && (
        <>
          <line x1={0} y1={6} x2={w} y2={6} stroke={marginCol} strokeWidth={0.75} />
          <line x1={0} y1={7.8} x2={w} y2={7.8} stroke={marginCol} strokeWidth={0.55} />
          <line x1={6.5} y1={0} x2={6.5} y2={h} stroke={marginCol} strokeWidth={0.75} />
          <line x1={8.3} y1={0} x2={8.3} y2={h} stroke={marginCol} strokeWidth={0.55} />
          {[13, 18.5, 24, 29.5, 35, 40.5, 45.5].map((y) => (
            <line key={y} x1={0} y1={y} x2={w} y2={y} stroke={lineCol} strokeWidth={0.65} strokeOpacity={0.78} />
          ))}
        </>
      )}

      {mode === 'double-line' && (
        <>
          <line x1={6} y1={0} x2={6} y2={h} stroke={marginCol} strokeWidth={0.75} strokeOpacity={0.7} />
          <line x1={0} y1={6} x2={w} y2={6} stroke={marginCol} strokeWidth={0.75} strokeOpacity={0.7} />
          {[11, 19, 27, 35, 43].map((y) => (
            <g key={y}>
              <line x1={0} y1={y} x2={w} y2={y} stroke={lineCol} strokeWidth={0.6} strokeOpacity={0.75} />
              <line x1={0} y1={y + 2.4} x2={w} y2={y + 2.4} stroke={lineCol} strokeWidth={0.6} strokeOpacity={0.75} />
            </g>
          ))}
        </>
      )}

      {mode === 'four-line' && (
        <>
          <line x1={6} y1={0} x2={6} y2={h} stroke={marginCol} strokeWidth={0.75} strokeOpacity={0.7} />
          {[10, 21, 32, 42].map((y) => (
            <g key={y}>
              <line x1={0} y1={y} x2={w} y2={y} stroke={marginCol} strokeWidth={0.5} strokeOpacity={0.65} />
              <line x1={0} y1={y + 2.2} x2={w} y2={y + 2.2} stroke={lineCol} strokeWidth={0.5} strokeOpacity={0.78} />
              <line x1={0} y1={y + 4.4} x2={w} y2={y + 4.4} stroke={lineCol} strokeWidth={0.5} strokeOpacity={0.78} />
              <line x1={0} y1={y + 6.6} x2={w} y2={y + 6.6} stroke={marginCol} strokeWidth={0.5} strokeOpacity={0.65} />
            </g>
          ))}
        </>
      )}

      {mode === 'grid' && (
        <>
          {[6, 12, 18, 24, 30].map((x) => (
            <line key={`v-${x}`} x1={x} y1={3} x2={x} y2={h - 3} stroke={lineCol} strokeWidth={0.55} strokeOpacity={0.68} />
          ))}
          {[6, 12, 18, 24, 30, 36, 42].map((y) => (
            <line key={`h-${y}`} x1={3} y1={y} x2={w - 3} y2={y} stroke={lineCol} strokeWidth={0.55} strokeOpacity={0.68} />
          ))}
        </>
      )}

      {mode === 'graph' && (
        <>
          {[3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33].map((x, idx) => (
            <line
              key={`gv-${x}`}
              x1={x}
              y1={3}
              x2={x}
              y2={h - 3}
              stroke={lineCol}
              strokeWidth={idx % 3 === 0 ? 0.65 : 0.25}
              strokeOpacity={idx % 3 === 0 ? 0.72 : 0.36}
            />
          ))}
          {[3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45].map((y, idx) => (
            <line
              key={`gh-${y}`}
              x1={3}
              y1={y}
              x2={w - 3}
              y2={y}
              stroke={lineCol}
              strokeWidth={idx % 3 === 0 ? 0.65 : 0.25}
              strokeOpacity={idx % 3 === 0 ? 0.72 : 0.36}
            />
          ))}
        </>
      )}

      {mode === 'dots' && (
        <>
          {[7, 13, 19, 25, 31, 37, 43].map((y) =>
            [6, 12, 18, 24, 30].map((x) => (
              <circle
                key={`${x}-${y}`}
                cx={x}
                cy={y}
                r={0.85}
                fill={lineCol}
                fillOpacity={0.82}
              />
            ))
          )}
        </>
      )}

      {mode === 'cornell' && (
        <>
          <rect x={3} y={3} width={w - 6} height={5} rx={0.8} fill="#FDE68A" fillOpacity={0.55} stroke="#D97706" strokeWidth={0.45} />
          <line x1={12} y1={9.5} x2={12} y2={37} stroke="#DC2626" strokeWidth={0.75} strokeOpacity={0.72} />
          <line x1={3} y1={37} x2={w - 3} y2={37} stroke="#DC2626" strokeWidth={0.75} strokeOpacity={0.72} />
          {[14, 19, 24, 29, 34].map((y) => (
            <line key={y} x1={14} y1={y} x2={w - 4} y2={y} stroke="#94A3B8" strokeWidth={0.55} strokeOpacity={0.65} />
          ))}
        </>
      )}

      {mode === 'sketch' && (
        <>
          <rect x={3.5} y={3.5} width={w - 7} height={h - 7} rx={1.5} fill="none" stroke="#94A3B8" strokeWidth={0.7} strokeDasharray="2 1.5" />
          <circle cx={14} cy={22} r={5} fill="none" stroke="#64748B" strokeWidth={0.7} />
          <path d="M18 28 L27 17 L29 29 Z" fill="none" stroke="#D93025" strokeWidth={0.7} strokeOpacity={0.8} />
        </>
      )}

      {mode === 'zones' && builtin && (
        <>
          {builtin.zones.map((z) => (
            <rect
              key={z.id}
              x={z.x * w}
              y={z.y * h}
              width={Math.max(2, z.w * w)}
              height={Math.max(2, z.h * h)}
              rx={0.6}
              fill={z.accent ? '#FEE2E2' : '#F1F5F9'}
              stroke={z.accent ? '#DC2626' : '#94A3B8'}
              strokeWidth={0.5}
              strokeOpacity={0.85}
            />
          ))}
        </>
      )}
    </svg>
  );
}

interface NewNotebookPdfModalProps {
  open: boolean;
  mode: 'create' | 'append';
  defaultPageSize?: NotebookPageSize;
  currentPage?: number;
  totalPages?: number;
  onClose: () => void;
  onCreateNotebookPdf: (config: NotebookPdfConfig) => Promise<void>;
  onAppendPages?: (options: {
    templateId: NotebookPdfTemplateId;
    pageSize?: NotebookPageSize;
    orientation: NotebookOrientation;
    count: number;
    insertPosition: 'after-current' | 'end';
  }) => Promise<void>;
}

export const NewNotebookPdfModal: React.FC<NewNotebookPdfModalProps> = ({
  open,
  mode,
  defaultPageSize = 'A4',
  currentPage = 1,
  totalPages = 1,
  onClose,
  onCreateNotebookPdf,
  onAppendPages,
}) => {
  const [group, setGroup] = useState<'paper' | 'featured' | 'templates'>('paper');
  const [templateId, setTemplateId] = useState<NotebookPdfTemplateId>('ruled');
  const [title, setTitle] = useState('Study Notebook');
  const [includeCoverPage, setIncludeCoverPage] = useState(false);
  const [subject, setSubject] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [pageSize, setPageSize] = useState<NotebookPageSize>(defaultPageSize);
  const [orientation, setOrientation] = useState<NotebookOrientation>('portrait');
  const [pageCount, setPageCount] = useState<number>(mode === 'append' ? 1 : 5);
  const [insertPosition, setInsertPosition] = useState<'after-current' | 'end'>(
    'after-current'
  );
  const [submitting, setSubmitting] = useState(false);

  const visibleTemplates = useMemo(
    () => NOTEBOOK_TEMPLATE_OPTIONS.filter((o) => o.group === group),
    [group]
  );

  const selectedMeta = useMemo(
    () =>
      NOTEBOOK_TEMPLATE_OPTIONS.find((o) => o.id === templateId) ??
      NOTEBOOK_TEMPLATE_OPTIONS[0],
    [templateId]
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (mode === 'create') {
        await onCreateNotebookPdf({
          title: title.trim() || 'Study Notebook',
          templateId,
          pageSize,
          orientation,
          pageCount: Math.max(1, Math.min(50, pageCount || 5)),
          includeCoverPage,
          subject: subject.trim(),
          ownerName: ownerName.trim(),
        });
      } else if (onAppendPages) {
        await onAppendPages({
          templateId,
          pageSize,
          orientation,
          count: Math.max(1, Math.min(20, pageCount || 1)),
          insertPosition,
        });
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'create' ? 'Create New Notebook PDF' : 'Add Page to PDF'}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden text-[#141B29] dark:text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#D93025]/10 text-[#D93025] flex items-center justify-center shrink-0">
              {mode === 'create' ? (
                <BookPlus className="w-4 h-4" />
              ) : (
                <FilePlus2 className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm font-bold truncate"
                style={{fontFamily: 'var(--font-display)'}}
              >
                {mode === 'create'
                  ? 'Create New Notebook PDF'
                  : 'Add Styled / Template Page'}
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                {mode === 'create'
                  ? 'Generate a crisp vector multi-page PDF locally — ready for stylus, text, stickies & export'
                  : `Mix any paper style or study template into your document (currently ${totalPages} pages)`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto p-5 space-y-4"
        >
          {mode === 'create' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                    Notebook Title
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Physics Class Notes"
                    className="w-full h-9 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-3 text-xs focus:outline-none focus:border-[#D93025]"
                  />
                </label>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeCoverPage}
                      onChange={(e) => setIncludeCoverPage(e.target.checked)}
                      className="accent-[#D93025] w-4 h-4"
                    />
                    <span>Include decorated cover page</span>
                  </label>
                </div>
              </div>

              {includeCoverPage && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                      Subject (Cover)
                    </span>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Thermodynamics · Sem 4"
                      className="w-full h-8 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] px-2.5 text-xs"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                      Your Name (Cover)
                    </span>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-8 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#151C28] px-2.5 text-xs"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* Template / Paper Picker */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Page Template / Paper Style
              </span>
              <div className="inline-flex rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-[#F8FAFC] dark:bg-[#0F141E] p-0.5 text-[11px]">
                {(
                  [
                    {
                      id: 'paper',
                      label: `Paper Styles (${NOTEBOOK_TEMPLATE_OPTIONS.filter((o) => o.group === 'paper').length})`,
                    },
                    {
                      id: 'featured',
                      label: `Cornell & Sketch (${NOTEBOOK_TEMPLATE_OPTIONS.filter((o) => o.group === 'featured').length})`,
                    },
                    {
                      id: 'templates',
                      label: `Study Templates (${NOTEBOOK_TEMPLATE_OPTIONS.filter((o) => o.group === 'templates').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGroup(tab.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      group === tab.id
                        ? 'bg-[#D93025] text-white'
                        : 'text-[#475569] dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {visibleTemplates.map((opt) => {
                const active = templateId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-template-option={opt.id}
                    onClick={() => setTemplateId(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-2.5 ${
                      active
                        ? 'border-[#D93025] bg-[#D93025]/8'
                        : 'border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500 bg-white dark:bg-[#111723]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        {opt.group === 'featured' && (
                          <Sparkles className="w-3 h-3 text-[#D93025] shrink-0" />
                        )}
                        {opt.group === 'templates' && (
                          <Layers className="w-3 h-3 text-[#64748B] shrink-0" />
                        )}
                        <span className="truncate">{opt.name}</span>
                      </div>
                      <p className="text-[10.5px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                        {opt.tagline}
                      </p>
                    </div>
                    <div className="relative shrink-0">
                      <TemplateMiniPreview id={opt.id} group={opt.group} />
                      {active && (
                        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#D93025] text-white flex items-center justify-center shadow-sm">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Page Size, Orientation & Count */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#243044]">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Page Size
              </span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as NotebookPageSize)}
                className="w-full h-9 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="Letter">US Letter</option>
                <option value="Legal">US Legal</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Orientation
              </span>
              <select
                value={orientation}
                onChange={(e) =>
                  setOrientation(e.target.value as NotebookOrientation)
                }
                className="w-full h-9 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-2.5 text-xs"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>

            <label className="block space-y-1 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                {mode === 'create' ? 'Starting Pages (1–50)' : 'Pages to Add (1–20)'}
              </span>
              <input
                type="number"
                min={1}
                max={mode === 'create' ? 50 : 20}
                value={pageCount}
                onChange={(e) =>
                  setPageCount(
                    Math.max(
                      1,
                      Math.min(
                        mode === 'create' ? 50 : 20,
                        Number(e.target.value) || 1
                      )
                    )
                  )
                }
                className="w-full h-9 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] px-3 text-xs font-mono tabular-nums"
              />
            </label>
          </div>

          {mode === 'append' && (
            <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
              <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Insert location:
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="insertPos"
                  checked={insertPosition === 'after-current'}
                  onChange={() => setInsertPosition('after-current')}
                  className="accent-[#D93025]"
                />
                <span>After current page (p.{currentPage})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="insertPos"
                  checked={insertPosition === 'end'}
                  onChange={() => setInsertPosition('end')}
                  className="accent-[#D93025]"
                />
                <span>At end of document</span>
              </label>
            </div>
          )}

          {/* Footer Summary & Submit */}
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#243044] flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-[#64748B] dark:text-slate-400">
              Selected:{' '}
              <strong className="text-[#141B29] dark:text-slate-200">
                {selectedMeta.name}
              </strong>{' '}
              · {pageSize} {orientation} · {pageCount}{' '}
              {pageCount === 1 ? 'page' : 'pages'}
              {mode === 'create' && includeCoverPage ? ' + Cover' : ''}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 px-4 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <BookPlus className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? 'Generating PDF…'
                    : mode === 'create'
                      ? 'Create & Open Notebook PDF'
                      : `Insert ${pageCount} ${pageCount === 1 ? 'Page' : 'Pages'}`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
