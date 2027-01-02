import {X} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  addHeaderFooterToPdf,
  addPageNumbersToPdf,
  addWatermarkToPdf,
} from '../engines/pdfAnnotateEngine';
import {parsePageRange} from '../engines/pdfEngine';
import type {DocumentTab} from '../types/document';

export const WatermarkModal: React.FC<{
  tab: DocumentTab;
  onClose: () => void;
  onApplyBytes: (bytes: Uint8Array, summary: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({tab, onClose, onApplyBytes, onNotify}) => {
  const [text, setText] = useState('CONFIDENTIAL');
  const [fontSize, setFontSize] = useState(52);
  const [opacity, setOpacity] = useState(0.22);
  const [angle, setAngle] = useState(45);
  const [color, setColor] = useState('#D93025');
  const [scope, setScope] = useState<'all' | 'range'>('all');
  const [rangeStr, setRangeStr] = useState(`1-${tab.numPages}`);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      let pages1Based: number[] | undefined;
      if (scope === 'range') {
        const parsed = parsePageRange(rangeStr, tab.numPages);
        if (parsed.error) {
          onNotify('error', 'Invalid page range', parsed.error);
          setBusy(false);
          return;
        }
        pages1Based = parsed.pages;
      }
      const out = await addWatermarkToPdf(tab.bytes, {
        text,
        fontSize,
        opacity,
        angleDegrees: angle,
        colorHex: color,
        pages1Based,
      });
      onApplyBytes(out, `Added watermark "${text.trim()}"`);
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Watermark failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Watermark"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <h2
            className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Add Watermark
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="block font-semibold mb-1">Watermark Text</label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between mb-1">
                <span className="font-semibold">Font Size</span>
                <span className="font-mono tabular-nums">{fontSize}pt</span>
              </div>
              <input
                type="range"
                min={18}
                max={96}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-full accent-[#D93025]"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="font-semibold">Opacity</span>
                <span className="font-mono tabular-nums">
                  {Math.round(opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={8}
                max={80}
                value={Math.round(opacity * 100)}
                onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                className="w-full accent-[#D93025]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Angle</label>
              <select
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              >
                <option value={45}>45° Diagonal Up</option>
                <option value={-45}>-45° Diagonal Down</option>
                <option value={0}>0° Horizontal</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Color</label>
              <div className="flex items-center gap-2 pt-1">
                {['#D93025', '#162032', '#64748B', '#2563EB'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    style={{backgroundColor: c}}
                    className={`w-5 h-5 rounded-full cursor-pointer ${
                      color === c ? 'ring-2 ring-offset-1 ring-[#D93025]' : ''
                    }`}
                    aria-label={`Color ${c}`}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-6 h-6 rounded border border-[#DDE2EA] cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-semibold">Apply To</span>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={scope === 'all'}
                  onChange={() => setScope('all')}
                  className="accent-[#D93025]"
                />
                <span>All Pages ({tab.numPages})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={scope === 'range'}
                  onChange={() => setScope('range')}
                  className="accent-[#D93025]"
                />
                <span>Page Range</span>
              </label>
            </div>
            {scope === 'range' && (
              <input
                type="text"
                value={rangeStr}
                onChange={(e) => setRangeStr(e.target.value)}
                placeholder="e.g. 1, 3-4"
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2.5 py-1.5 font-mono"
              />
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!text.trim() || busy}
            onClick={() => void run()}
            className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
          >
            {busy ? 'Applying...' : 'Apply Watermark'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const PageNumbersModal: React.FC<{
  tab: DocumentTab;
  onClose: () => void;
  onApplyBytes: (bytes: Uint8Array, summary: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({tab, onClose, onApplyBytes, onNotify}) => {
  const [position, setPosition] = useState<
    'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right'
  >('bottom-center');
  const [format, setFormat] = useState<'number' | 'page-n' | 'n-of-total'>(
    'n-of-total'
  );
  const [startNumber, setStartNumber] = useState(1);
  const [fontSize, setFontSize] = useState(10);
  const [color, setColor] = useState('#475569');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const out = await addPageNumbersToPdf(tab.bytes, {
        position,
        format,
        startNumber,
        fontSize,
        colorHex: color,
      });
      onApplyBytes(out, `Added page numbers (${tab.numPages} pages)`);
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Page numbers failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Page Numbers"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <h2
            className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Add Page Numbers
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Position</label>
              <select
                value={position}
                onChange={(e) =>
                  setPosition(
                    e.target.value as
                      | 'bottom-center'
                      | 'bottom-right'
                      | 'bottom-left'
                      | 'top-right'
                  )
                }
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="top-right">Top Right</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Format</label>
              <select
                value={format}
                onChange={(e) =>
                  setFormat(e.target.value as 'number' | 'page-n' | 'n-of-total')
                }
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              >
                <option value="n-of-total">1 / {tab.numPages}</option>
                <option value="page-n">Page 1</option>
                <option value="number">1</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label>
              <span className="block font-semibold mb-1">Start At</span>
              <input
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) =>
                  setStartNumber(Math.max(1, Number(e.target.value) || 1))
                }
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label>
              <span className="block font-semibold mb-1">Size (pt)</span>
              <input
                type="number"
                min={7}
                max={24}
                value={fontSize}
                onChange={(e) =>
                  setFontSize(Math.max(7, Math.min(24, Number(e.target.value) || 10)))
                }
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label>
              <span className="block font-semibold mb-1">Color</span>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full h-8 rounded border border-[#DDE2EA] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run()}
            className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
          >
            {busy ? 'Applying...' : 'Add Page Numbers'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const HeaderFooterModal: React.FC<{
  tab: DocumentTab;
  onClose: () => void;
  onApplyBytes: (bytes: Uint8Array, summary: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}> = ({tab, onClose, onApplyBytes, onNotify}) => {
  const [headerLeft, setHeaderLeft] = useState('');
  const [headerCenter, setHeaderCenter] = useState('');
  const [headerRight, setHeaderRight] = useState('');
  const [footerLeft, setFooterLeft] = useState('');
  const [footerCenter, setFooterCenter] = useState('');
  const [footerRight, setFooterRight] = useState('Page {page} of {total}');
  const [fontSize, setFontSize] = useState(9.5);
  const [marginPt, setMarginPt] = useState(28);
  const [color, setColor] = useState('#475569');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const out = await addHeaderFooterToPdf(tab.bytes, {
        headerLeft,
        headerCenter,
        headerRight,
        footerLeft,
        footerCenter,
        footerRight,
        fontSize,
        marginPt,
        colorHex: color,
      });
      onApplyBytes(out, 'Added headers and footers');
      onClose();
    } catch (err) {
      onNotify(
        'error',
        'Header & Footer failed',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Header and Footer"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 ff-modal-backdrop-enter"
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-lg bg-white dark:bg-[#18202F] border border-[#DDE2EA] dark:border-[#283347] shadow-xl ff-modal-enter">
        <div className="px-5 py-3.5 border-b border-[#DDE2EA] dark:border-[#283347] flex items-center justify-between">
          <h2
            className="text-sm font-semibold text-[#141B29] dark:text-slate-100"
            style={{fontFamily: 'var(--font-display)'}}
          >
            Add Header &amp; Footer
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-[#5A6578] dark:text-slate-400">
            Use <code className="font-mono">{'{page}'}</code> and{' '}
            <code className="font-mono">{'{total}'}</code> to insert dynamic page numbers.
          </p>

          <div className="space-y-1.5">
            <span className="block font-semibold">Header</span>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={headerLeft}
                onChange={(e) => setHeaderLeft(e.target.value)}
                placeholder="Left"
                className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              />
              <input
                type="text"
                value={headerCenter}
                onChange={(e) => setHeaderCenter(e.target.value)}
                placeholder="Center"
                className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              />
              <input
                type="text"
                value={headerRight}
                onChange={(e) => setHeaderRight(e.target.value)}
                placeholder="Right"
                className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block font-semibold">Footer</span>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={footerLeft}
                onChange={(e) => setFooterLeft(e.target.value)}
                placeholder="Left"
                className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              />
              <input
                type="text"
                value={footerCenter}
                onChange={(e) => setFooterCenter(e.target.value)}
                placeholder="Center"
                className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              />
              <input
                type="text"
                value={footerRight}
                onChange={(e) => setFooterRight(e.target.value)}
                placeholder="Right"
                className="rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label>
              <span className="block font-semibold mb-1">Font Size</span>
              <input
                type="number"
                min={7}
                max={20}
                step={0.5}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value) || 9.5)}
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label>
              <span className="block font-semibold mb-1">Margin (pt)</span>
              <input
                type="number"
                min={16}
                max={72}
                value={marginPt}
                onChange={(e) => setMarginPt(Number(e.target.value) || 28)}
                className="w-full rounded border border-[#DDE2EA] dark:border-[#283347] bg-[#F7F8FA] dark:bg-[#0F141E] px-2 py-1.5 font-mono tabular-nums"
              />
            </label>
            <label>
              <span className="block font-semibold mb-1">Color</span>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full h-8 rounded border border-[#DDE2EA] cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[#DDE2EA] dark:border-[#283347] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#DDE2EA] dark:border-[#283347] px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run()}
            className="rounded-md bg-[#D93025] hover:bg-[#B9261C] px-3.5 py-1.5 text-xs font-medium text-white cursor-pointer"
          >
            {busy ? 'Applying...' : 'Apply Header & Footer'}
          </button>
        </div>
      </div>
    </div>
  );
};
