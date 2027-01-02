import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  Copy,
  CornerDownLeft,
  Eraser,
  Loader2,
  PenTool,
  Trash2,
} from 'lucide-react';
import {FloatingPanel} from './FloatingPanel';
import {
  recognizeStrokes,
} from '../engines/handwritingRecognitionEngine';
import type {
  HandwritingLanguage,
  HandwritingRecognitionResult,
  StylusPoint,
  StylusStroke,
} from '../types/document';

export interface HandwritingWriteBoxProps {
  open: boolean;
  language: HandwritingLanguage;
  autoPauseMs: number;
  activeEngineLabel: string;
  targetFieldLabel?: string;
  onChangeLanguage: (lang: HandwritingLanguage) => void;
  onInsertText: (text: string) => boolean;
  onAddTextToPage?: (text: string) => boolean;
  onClose: () => void;
}

const PAD_WIDTH = 420;
const PAD_HEIGHT = 136;

export const HandwritingWriteBox: React.FC<HandwritingWriteBoxProps> = ({
  open,
  language,
  autoPauseMs,
  activeEngineLabel,
  targetFieldLabel,
  onChangeLanguage,
  onInsertText,
  onAddTextToPage,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StylusStroke[]>([]);
  const activeStrokeRef = useRef<StylusStroke | null>(null);
  const autoTimerRef = useRef<number | null>(null);
  const requestSeqRef = useRef(0);

  const [strokeCount, setStrokeCount] = useState(0);
  const [recognizing, setRecognizing] = useState(false);
  const [autoConvert, setAutoConvert] = useState(true);
  const [result, setResult] = useState<HandwritingRecognitionResult | null>(
    null
  );
  const [draftText, setDraftText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== PAD_WIDTH * dpr || canvas.height !== PAD_HEIGHT * dpr) {
      canvas.width = PAD_WIDTH * dpr;
      canvas.height = PAD_HEIGHT * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PAD_WIDTH, PAD_HEIGHT);

    // Subtle ruled baseline guide inside the write pad
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(16, PAD_HEIGHT * 0.72);
    ctx.lineTo(PAD_WIDTH - 16, PAD_HEIGHT * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);

    const all = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;

    ctx.strokeStyle = '#141B29';
    ctx.fillStyle = '#141B29';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const s of all) {
      if (s.points.length === 0) continue;
      ctx.lineWidth = Math.max(2.2, s.width);
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(
          s.points[0].x * PAD_WIDTH,
          s.points[0].y * PAD_HEIGHT,
          ctx.lineWidth * 0.5,
          0,
          Math.PI * 2
        );
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * PAD_WIDTH, s.points[0].y * PAD_HEIGHT);
      for (let i = 1; i < s.points.length - 1; i++) {
        const mx = ((s.points[i].x + s.points[i + 1].x) / 2) * PAD_WIDTH;
        const my = ((s.points[i].y + s.points[i + 1].y) / 2) * PAD_HEIGHT;
        ctx.quadraticCurveTo(
          s.points[i].x * PAD_WIDTH,
          s.points[i].y * PAD_HEIGHT,
          mx,
          my
        );
      }
      const last = s.points[s.points.length - 1];
      ctx.lineTo(last.x * PAD_WIDTH, last.y * PAD_HEIGHT);
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    if (open) redraw();
  }, [open, redraw]);

  useEffect(() => {
    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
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

  const runRecognize = useCallback(async () => {
    const strokes = strokesRef.current;
    if (strokes.length === 0) return;
    const mySeq = ++requestSeqRef.current;
    setRecognizing(true);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await recognizeStrokes(strokes, {
        language,
        surfaceWidth: PAD_WIDTH,
        surfaceHeight: PAD_HEIGHT,
      });
      if (mySeq !== requestSeqRef.current) return;
      setResult(res);
      setDraftText(res.text);
      if (!res.text.trim()) {
        setStatusNotice('Could not read clearly — try larger block letters.');
      }
    } catch (err) {
      if (mySeq !== requestSeqRef.current) return;
      setError(
        err instanceof Error ? err.message : 'Recognition failed offline.'
      );
    } finally {
      if (mySeq === requestSeqRef.current) {
        setRecognizing(false);
      }
    }
  }, [language]);

  const scheduleAutoRecognize = useCallback(() => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
    }
    if (!autoConvert) return;
    autoTimerRef.current = window.setTimeout(() => {
      void runRecognize();
    }, Math.max(550, autoPauseMs));
  }, [autoConvert, autoPauseMs, runRecognize]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>): StylusPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const p =
      e.pointerType === 'pen' && e.pressure > 0
        ? Math.max(0.1, Math.min(1, e.pressure))
        : 0.6;
    return {x, y, p, t: Math.round(performance.now())};
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
    }
    const inputType: 'stylus' | 'touch' | 'mouse' =
      e.pointerType === 'pen'
        ? 'stylus'
        : e.pointerType === 'touch'
          ? 'touch'
          : 'mouse';
    activeStrokeRef.current = {
      id: `wb-${Date.now()}-${strokesRef.current.length}`,
      pageNumber: 0,
      surface: 'pdf',
      tool: 'pen',
      color: '#141B29',
      width: 3.4,
      opacity: 1,
      inputType,
      points: [getNormPoint(e)],
      createdAt: Date.now(),
    };
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    e.stopPropagation();
    activeStrokeRef.current.points.push(getNormPoint(e));
    redraw();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    e.stopPropagation();
    strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    activeStrokeRef.current = null;
    setStrokeCount(strokesRef.current.length);
    redraw();
    scheduleAutoRecognize();
  };

  const handleClear = () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
    }
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokeCount(0);
    setResult(null);
    setDraftText('');
    setError(null);
    setStatusNotice(null);
    redraw();
  };

  const handleUndoStroke = () => {
    if (strokesRef.current.length === 0) return;
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
    }
    requestSeqRef.current += 1;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    setRecognizing(false);
    redraw();
    if (strokesRef.current.length === 0) {
      setResult(null);
      setDraftText('');
      setError(null);
      setStatusNotice(null);
    } else {
      scheduleAutoRecognize();
    }
  };

  const handleCopy = async () => {
    const clean = draftText.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setStatusNotice('Copied text to clipboard.');
    } catch {
      setStatusNotice('Could not copy — select and press Ctrl+C.');
    }
  };

  const handleInsert = () => {
    const clean = draftText.trim();
    if (!clean) return;
    const inserted = onInsertText(clean);
    if (inserted) {
      setStatusNotice(`Inserted "${clean.slice(0, 28)}"`);
      handleClear();
      return;
    }
    if (onAddTextToPage && onAddTextToPage(clean)) {
      setStatusNotice(`Added "${clean.slice(0, 28)}" onto page.`);
      handleClear();
      return;
    }
    setStatusNotice(
      'Click a text field first, or open a PDF page to add it directly.'
    );
  };

  if (!open) return null;

  return (
    <FloatingPanel
      panelId="handwriting-write-box"
      title="Write Box · Ink to Text"
      defaultWidth={456}
      minWidth={320}
      resizable={false}
      defaultPosition={{
        x: Math.max(16, Math.round((window.innerWidth - 456) / 2)),
        y: Math.max(88, window.innerHeight - 365),
      }}
      onClose={onClose}
    >
      <div
        data-handwriting-write-box="true"
        onPointerDown={(e) => e.stopPropagation()}
        className="p-2.5 flex flex-col gap-2 text-[#141B29] dark:text-slate-100 select-none"
      >
        {/* Top info bar */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <PenTool className="w-3.5 h-3.5 text-[#D93025] shrink-0" />
            <span className="text-[#5A6578] dark:text-slate-400 truncate">
              Target:{' '}
              <strong className="text-[#141B29] dark:text-slate-100">
                {targetFieldLabel || 'Click any input / note'}
              </strong>
            </span>
          </div>
          <select
            value={language}
            onChange={(e) =>
              onChangeLanguage(e.target.value as HandwritingLanguage)
            }
            className="h-6 px-1.5 rounded border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#101826] text-[10.5px] font-medium cursor-pointer"
            aria-label="Handwriting language"
          >
            <option value="eng">English</option>
            <option value="hin">Hindi (देवनागरी)</option>
            <option value="auto">Auto (EN / HI)</option>
          </select>
        </div>

        {/* Writing canvas */}
        <div className="relative rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFEFA] overflow-hidden touch-none">
          <canvas
            ref={canvasRef}
            style={{width: '100%', height: PAD_HEIGHT, display: 'block'}}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          {strokeCount === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11.5px] text-slate-400">
              Write neatly here with stylus, finger, or mouse
            </div>
          )}
          {recognizing && (
            <div className="pointer-events-none absolute top-1.5 right-2 inline-flex items-center gap-1 rounded bg-white/90 dark:bg-[#1E293B]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#D93025] shadow-sm">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Recognising…</span>
            </div>
          )}
        </div>

        {/* Editable recognized output + Insert */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && draftText.trim()) {
                e.preventDefault();
                handleInsert();
              }
            }}
            placeholder="Recognized text appears here…"
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#101826] text-[12.5px] focus:outline-none focus:ring-2 focus:ring-[#D93025]/40"
            aria-label="Recognized handwriting text"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!draftText.trim()}
            className="h-8 w-8 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] inline-flex items-center justify-center hover:border-[#D93025] disabled:opacity-40 cursor-pointer shrink-0"
            title="Copy recognized text"
            aria-label="Copy recognized text"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void runRecognize()}
            disabled={strokeCount === 0 || recognizing}
            className="h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-semibold hover:border-[#D93025] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            Recognise
          </button>
          <button
            type="button"
            onClick={handleInsert}
            disabled={!draftText.trim()}
            className="h-8 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-40 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title={
              targetFieldLabel
                ? `Insert into ${targetFieldLabel}`
                : 'Add text onto current page (or click a field first)'
            }
          >
            <CornerDownLeft className="w-3.5 h-3.5" />
            <span>{targetFieldLabel ? 'Insert' : 'Add'}</span>
          </button>
        </div>

        {/* Word alternatives pills when present */}
        {result && result.words.some((w) => w.alternatives.length > 1) && (
          <div className="flex flex-wrap gap-1">
            {result.words
              .map((w, wordIdx) => ({w, wordIdx}))
              .filter(({w}) => w.alternatives.length > 1)
              .slice(0, 6)
              .map(({w, wordIdx}) => (
                <div key={w.id} className="inline-flex items-center gap-0.5">
                  {w.alternatives.slice(0, 3).map((alt) => (
                    <button
                      key={alt.text}
                      type="button"
                      onClick={() =>
                        setDraftText((prev) => {
                          const parts = prev.trim().split(/\s+/);
                          if (wordIdx < parts.length) {
                            parts[wordIdx] = alt.text;
                            return parts.join(' ');
                          }
                          return prev.replace(w.text, alt.text);
                        })
                      }
                      className={`px-1.5 py-0.5 rounded text-[10.5px] border cursor-pointer ${
                        alt.text === w.text
                          ? 'bg-[#D93025]/10 border-[#D93025]/40 text-[#D93025]'
                          : 'border-[#DCE1EA] dark:border-[#2A364B] hover:border-[#D93025]'
                      }`}
                    >
                      {alt.text}
                    </button>
                  ))}
                </div>
              ))}
          </div>
        )}

        {error && (
          <div className="text-[11px] text-[#DC2626] flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {statusNotice && !error && (
          <div className="text-[11px] text-[#5A6578] dark:text-slate-400">
            {statusNotice}
          </div>
        )}

        {/* Footer controls */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECEFF4] dark:border-[#243044] text-[10.5px] text-[#5A6578] dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndoStroke}
              disabled={strokeCount === 0}
              className="px-1.5 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
              title="Undo last stroke"
            >
              <Eraser className="w-3 h-3" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokeCount === 0 && !draftText}
              className="px-1.5 py-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
              title="Clear write box"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
            <label className="inline-flex items-center gap-1 ml-1 cursor-pointer">
              <input
                type="checkbox"
                checked={autoConvert}
                onChange={(e) => setAutoConvert(e.target.checked)}
                className="accent-[#D93025]"
              />
              <span>Auto</span>
            </label>
          </div>
          <span className="truncate max-w-[200px]" title={activeEngineLabel}>
            {activeEngineLabel}
          </span>
        </div>
      </div>
    </FloatingPanel>
  );
};
