import {BookPlus, Check, FilePlus2, Layers, Sparkles, X} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  NOTEBOOK_TEMPLATE_OPTIONS,
  type NotebookOrientation,
  type NotebookPageSize,
  type NotebookPdfConfig,
  type NotebookPdfTemplateId,
} from '../engines/notebookPdfCreatorEngine';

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
                    onClick={() => setTemplateId(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      active
                        ? 'border-[#D93025] bg-[#D93025]/8'
                        : 'border-[#E2E8F0] dark:border-[#243044] hover:border-[#94A3B8] dark:hover:border-slate-500 bg-white dark:bg-[#111723]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        {opt.group === 'featured' && (
                          <Sparkles className="w-3 h-3 text-[#D93025] shrink-0" />
                        )}
                        {opt.group === 'templates' && (
                          <Layers className="w-3 h-3 text-[#64748B] shrink-0" />
                        )}
                        <span className="truncate">{opt.name}</span>
                      </div>
                      <p className="text-[10.5px] text-[#64748B] dark:text-slate-400 mt-0.5 leading-snug">
                        {opt.tagline}
                      </p>
                    </div>
                    {active && (
                      <Check className="w-4 h-4 text-[#D93025] shrink-0 mt-0.5" />
                    )}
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
