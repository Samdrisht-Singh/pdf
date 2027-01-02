import {
  Link2,
  Omega,
  Sigma,
  Sparkles,
  X,
} from 'lucide-react';
import React, {useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  EQUATION_TEMPLATES,
  LOCAL_ICON_CATALOG,
  SYMBOL_CATALOG,
  formatEquationExpression,
  rasterizeSvgDataUrlToPng,
  renderLocalIconToSvgDataUrl,
} from '../engines/insertExtrasEngine';
import {sanitizeSafeUrl} from '../utils/safeUrl';

export type InsertExtrasTab = 'icons' | 'equation' | 'symbols' | 'hyperlink';

interface InsertExtrasModalProps {
  open: boolean;
  initialTab: InsertExtrasTab;
  numPages: number;
  onInsertIconPng: (pngDataUrl: string, label: string) => void;
  onInsertEquation: (formattedText: string, latex: string) => void;
  onInsertSymbol: (symbol: string) => void;
  onInsertHyperlink: (payload: {
    label: string;
    url?: string;
    pageNumber?: number;
  }) => void;
  onClose: () => void;
}

const ICON_COLORS = ['#D93025', '#2563EB', '#16A34A', '#D97706', '#7C3AED', '#141B29'];

export const InsertExtrasModal: React.FC<InsertExtrasModalProps> = ({
  open,
  initialTab,
  numPages,
  onInsertIconPng,
  onInsertEquation,
  onInsertSymbol,
  onInsertHyperlink,
  onClose,
}) => {
  const [tab, setTab] = useState<InsertExtrasTab>(initialTab);
  const [iconColor, setIconColor] = useState('#D93025');
  const [eqInput, setEqInput] = useState('x = (-b \\pm \\sqrt{b^2 - 4ac}) / (2a)');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkMode, setLinkMode] = useState<'page' | 'url'>('page');
  const [linkPage, setLinkPage] = useState(1);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 190,
    exitDurationMs: 140,
  });

  if (!modalPresence.isMounted) return null;

  const formattedEq = formatEquationExpression(eqInput);

  return (
    <div
      onClick={onClose}
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
    >
      <div
        role="dialog"
        aria-label="Insert Studio"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl overflow-hidden text-xs text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {(
              [
                {id: 'icons', label: 'Icons', icon: Sparkles},
                {id: 'equation', label: 'Equation', icon: Sigma},
                {id: 'symbols', label: 'Symbols', icon: Omega},
                {id: 'hyperlink', label: 'Hyperlink', icon: Link2},
              ] as const
            ).map(({id, label, icon: Icon}) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 font-medium cursor-pointer ${
                  tab === id
                    ? 'bg-[#D93025] text-white'
                    : 'text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Insert Studio"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'icons' && (
            <>
              <div className="flex items-center justify-between">
                <span className="font-semibold">Local Study &amp; Office Icons</span>
                <div className="flex items-center gap-1.5">
                  {ICON_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setIconColor(hex)}
                      style={{backgroundColor: hex}}
                      className={`w-4 h-4 rounded-full cursor-pointer ${
                        iconColor === hex ? 'ring-2 ring-offset-1 ring-[#D93025]' : ''
                      }`}
                      aria-label={`Icon color ${hex}`}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {LOCAL_ICON_CATALOG.map((ic) => {
                  const svgUrl = renderLocalIconToSvgDataUrl(ic, iconColor, 48);
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={async () => {
                        const png = await rasterizeSvgDataUrlToPng(
                          renderLocalIconToSvgDataUrl(ic, iconColor, 160),
                          160
                        );
                        onInsertIconPng(png, ic.label);
                        onClose();
                      }}
                      className="p-2 rounded-xl border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#0F141E] flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <img src={svgUrl} alt={ic.label} className="w-7 h-7" />
                      <span className="text-[10px] truncate w-full text-center">
                        {ic.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'equation' && (
            <>
              <div className="space-y-1.5">
                <div className="font-semibold">Quick Formula Templates</div>
                <div className="flex flex-wrap gap-1.5">
                  {EQUATION_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setEqInput(tpl.latex)}
                      className="px-2 py-1 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] bg-[#F8FAFC] dark:bg-[#0F141E] text-[11px] cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold">Expression (LaTeX-lite or plain math)</span>
                <textarea
                  rows={2}
                  value={eqInput}
                  onChange={(e) => setEqInput(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] font-mono text-xs"
                />
              </label>

              <div className="p-3 rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] text-center">
                <div className="text-[10px] uppercase tracking-wider text-[#64748B] mb-1">
                  Live Preview
                </div>
                <div className="text-base font-serif italic text-[#141B29] dark:text-slate-100">
                  {formattedEq || '—'}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!formattedEq}
                  onClick={() => {
                    onInsertEquation(formattedEq, eqInput);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Insert Equation
                </button>
              </div>
            </>
          )}

          {tab === 'symbols' && (
            <div className="space-y-3">
              {SYMBOL_CATALOG.map((group) => (
                <div key={group.category} className="space-y-1.5">
                  <div className="font-semibold text-[11px] text-[#5A6578] dark:text-slate-400">
                    {group.category}
                  </div>
                  <div className="grid grid-cols-8 sm:grid-cols-12 gap-1">
                    {group.symbols.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => {
                          onInsertSymbol(sym);
                          onClose();
                        }}
                        className="h-8 rounded-md border border-[#DDE2EA] dark:border-[#283347] hover:border-[#D93025] hover:bg-[#D93025]/10 text-sm font-medium cursor-pointer"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'hyperlink' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (linkMode === 'page') {
                  const p = Math.max(1, Math.min(numPages, linkPage));
                  onInsertHyperlink({
                    label: linkLabel.trim() || `Go to Page ${p}`,
                    pageNumber: p,
                  });
                } else {
                  const safeUrl = sanitizeSafeUrl(linkUrl, {autoHttps: true});
                  if (!safeUrl) {
                    setLinkError(
                      'Please enter a valid http://, https://, or mailto: address.'
                    );
                    return;
                  }
                  setLinkError(null);
                  onInsertHyperlink({
                    label: linkLabel.trim() || linkUrl.trim(),
                    url: safeUrl,
                  });
                }
                onClose();
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLinkMode('page')}
                  className={`py-2 rounded-lg border font-medium cursor-pointer ${
                    linkMode === 'page'
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  Jump to Page in PDF
                </button>
                <button
                  type="button"
                  onClick={() => setLinkMode('url')}
                  className={`py-2 rounded-lg border font-medium cursor-pointer ${
                    linkMode === 'url'
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                      : 'border-[#DDE2EA] dark:border-[#283347]'
                  }`}
                >
                  External Web Link
                </button>
              </div>

              <label className="block space-y-1">
                <span className="font-medium">Display Text</span>
                <input
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder={
                    linkMode === 'page' ? 'See Theorem on Page 5' : 'Reference article'
                  }
                  className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
                />
              </label>

              {linkMode === 'page' ? (
                <label className="block space-y-1">
                  <span className="font-medium">Target Page (1 – {numPages})</span>
                  <input
                    type="number"
                    min={1}
                    max={numPages}
                    value={linkPage}
                    onChange={(e) => setLinkPage(Number(e.target.value) || 1)}
                    className="w-32 h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E] font-mono"
                  />
                </label>
              ) : (
                <label className="block space-y-1">
                  <span className="font-medium">URL</span>
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      if (linkError) setLinkError(null);
                    }}
                    placeholder="Enter web address (e.g. ncert.nic.in)"
                    className="w-full h-8 px-2.5 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]"
                  />
                  {linkError && (
                    <span className="block text-[10.5px] text-red-600 dark:text-red-400">
                      {linkError}
                    </span>
                  )}
                </label>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold cursor-pointer"
                >
                  Insert Hyperlink
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
