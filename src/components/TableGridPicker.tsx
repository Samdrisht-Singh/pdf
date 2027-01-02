import {Grid3X3, X} from 'lucide-react';
import React, {useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

interface TableGridPickerModalProps {
  open: boolean;
  onSelect: (rows: number, cols: number, hasHeaderRow: boolean) => void;
  onClose: () => void;
}

export const TableGridPickerModal: React.FC<TableGridPickerModalProps> = ({
  open,
  onSelect,
  onClose,
}) => {
  const [hoverR, setHoverR] = useState(3);
  const [hoverC, setHoverC] = useState(4);
  const [hasHeader, setHasHeader] = useState(true);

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
    enterDurationMs: 170,
    exitDurationMs: 125,
  });

  if (!modalPresence.isMounted) return null;

  return (
    <div
      onClick={onClose}
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 bg-black/35 backdrop-blur-[1px] flex items-center justify-center p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
    >
      <div
        role="dialog"
        aria-label="Insert Table"
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xs rounded-2xl bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] shadow-2xl p-4 space-y-3 text-xs text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold">
            <Grid3X3 className="w-4 h-4 text-[#D93025]" />
            <span>Insert Table (up to 10×10)</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close table picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#5A6578] dark:text-slate-400">
          <span>
            Size:{' '}
            <strong className="font-mono text-[#141B29] dark:text-slate-100">
              {hoverR} × {hoverC}
            </strong>
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={hasHeader}
              onChange={(e) => setHasHeader(e.target.checked)}
              className="accent-[#D93025]"
            />
            <span>Header row</span>
          </label>
        </div>

        {/* 10x10 interactive cell picker */}
        <div
          className="grid grid-cols-10 gap-1 p-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0F141E] border border-[#DDE2EA] dark:border-[#283347]"
          onMouseLeave={() => {
            setHoverR(3);
            setHoverC(4);
          }}
        >
          {Array.from({length: 100}, (_, idx) => {
            const r = Math.floor(idx / 10) + 1;
            const c = (idx % 10) + 1;
            const active = r <= hoverR && c <= hoverC;
            return (
              <button
                key={idx}
                type="button"
                onMouseEnter={() => {
                  setHoverR(r);
                  setHoverC(c);
                }}
                onFocus={() => {
                  setHoverR(r);
                  setHoverC(c);
                }}
                onClick={() => {
                  onSelect(r, c, hasHeader);
                  onClose();
                }}
                aria-label={`Insert ${r} by ${c} table`}
                className={`w-5 h-5 rounded-[3px] border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#D93025]/25 border-[#D93025]'
                    : 'bg-white dark:bg-[#18202F] border-[#CBD5E1] dark:border-[#283347] hover:border-[#D93025]'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[10.5px] text-[#64748B] dark:text-slate-400">
            Supports offline formulas (=SUM, =AVERAGE, =IF…)
          </span>
          <button
            type="button"
            onClick={() => {
              onSelect(hoverR, hoverC, hasHeader);
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white font-semibold cursor-pointer"
          >
            Insert {hoverR}×{hoverC}
          </button>
        </div>
      </div>
    </div>
  );
};
