import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {createPortal} from 'react-dom';
import {
  CheckCircle2,
  Eraser,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeCharacterErrorRate,
  computeWordErrorRate,
  detectHandwritingEngines,
  recognizeStrokes,
  type HandwritingEngineReport,
} from '../engines/handwritingRecognitionEngine';
import {
  clearHandwritingTestSamples,
  deleteHandwritingTestSample,
  listHandwritingTestSamples,
  saveHandwritingTestSample,
  type HandwritingEngineRunRecord,
  type HandwritingTestSample,
} from '../engines/handwritingTestStore';
import type {
  HandwritingCaseMode,
  HandwritingEngineId,
  StylusPoint,
  StylusStroke,
} from '../types/document';

interface PromptDef {
  prompt: string;
  category: HandwritingTestSample['category'];
}

const TEST_PROMPTS: PromptDef[] = [
  {prompt: 'Plants', category: 'print'},
  {prompt: 'Photosynthesis', category: 'cursive'},
  {prompt: 'hello world', category: 'lowercase'},
  {prompt: 'Plants take sunlight', category: 'sentence'},
  {prompt: '2026', category: 'digits'},
  {prompt: 'Revision Notes', category: 'cursive'},
];

const PAD_W = 560;
const PAD_H = 150;

export interface HandwritingTestPageProps {
  open: boolean;
  caseMode?: HandwritingCaseMode;
  onClose: () => void;
}

export const HandwritingTestPage: React.FC<HandwritingTestPageProps> = ({
  open,
  caseMode = 'preserve',
  onClose,
}) => {
  const [promptIdx, setPromptIdx] = useState(0);
  const [customPrompt, setCustomPrompt] = useState('');
  const [report, setReport] = useState<HandwritingEngineReport | null>(null);
  const [samples, setSamples] = useState<HandwritingTestSample[]>([]);
  const [strokeCount, setStrokeCount] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInputType, setLastInputType] = useState<'stylus' | 'touch' | 'mouse'>('mouse');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StylusStroke[]>([]);
  const activeStrokeRef = useRef<StylusStroke | null>(null);

  const activePrompt = customPrompt.trim() || TEST_PROMPTS[promptIdx].prompt;
  const activeCategory: HandwritingTestSample['category'] = customPrompt.trim()
    ? 'sentence'
    : TEST_PROMPTS[promptIdx].category;

  const refreshData = useCallback(async () => {
    const [r, s] = await Promise.all([
      detectHandwritingEngines(),
      listHandwritingTestSamples(),
    ]);
    setReport(r);
    setSamples(s);
  }, []);

  useEffect(() => {
    if (!open) return;
    void refreshData();
  }, [open, refreshData]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== PAD_W * dpr || canvas.height !== PAD_H * dpr) {
      canvas.width = PAD_W * dpr;
      canvas.height = PAD_H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PAD_W, PAD_H);

    // Subtle ruled baseline
    ctx.strokeStyle = 'rgba(100,116,139,0.28)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, PAD_H * 0.72);
    ctx.lineTo(PAD_W - 20, PAD_H * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);

    const all = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;
    ctx.strokeStyle = '#141B29';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of all) {
      if (!s.points.length) continue;
      ctx.lineWidth = s.width || 3.4;
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x * PAD_W, s.points[0].y * PAD_H, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = '#141B29';
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * PAD_W, s.points[0].y * PAD_H);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * PAD_W, s.points[i].y * PAD_H);
      }
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    if (open) redraw();
  }, [open, redraw]);

  const toPoint = (e: React.PointerEvent<HTMLCanvasElement>): StylusPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.65,
      t: Math.round(performance.now()),
    };
  };

  const runAllAvailableEngines = useCallback(
    async (strokes: StylusStroke[], promptText: string, w: number, h: number) => {
      const engReport = await detectHandwritingEngines();
      const targetEngines: Array<{id: HandwritingEngineId; label: string}> =
        engReport.engines
          .filter((e) => e.available)
          .map((e) => ({id: e.id, label: e.label}));
      if (targetEngines.length === 0) {
        targetEngines.push({
          id: 'tesseract-fallback',
          label: 'Local Tesseract Block-Print Fallback',
        });
      }

      const runs: HandwritingEngineRunRecord[] = [];
      for (const eng of targetEngines) {
        try {
          const res = await recognizeStrokes(strokes, {
            language: 'eng',
            preferredEngine: eng.id,
            caseMode,
            surfaceWidth: w,
            surfaceHeight: h,
            skipLexiconCleanup: true, // Measure raw engine accuracy honestly
          });
          const actual = res.text.trim();
          const cer = Math.min(1, computeCharacterErrorRate(promptText, actual));
          const wer = Math.min(1, computeWordErrorRate(promptText, actual));
          runs.push({
            engineId: eng.id,
            engineLabel: res.engineLabel,
            text: actual,
            wordAccuracyPct: Math.round((1 - wer) * 100),
            charAccuracyPct: Math.round((1 - cer) * 100),
            latencyMs: res.latencyMs,
            confidencePct: Math.round(res.overallConfidence * 100),
            ranAt: Date.now(),
          });
        } catch (err) {
          runs.push({
            engineId: eng.id,
            engineLabel: eng.label,
            text: `(error: ${err instanceof Error ? err.message : String(err)})`,
            wordAccuracyPct: 0,
            charAccuracyPct: 0,
            latencyMs: 0,
            confidencePct: 0,
            ranAt: Date.now(),
          });
        }
      }
      return runs;
    },
    [caseMode]
  );

  const handleSaveAndRun = async () => {
    if (strokesRef.current.length === 0 || running) return;
    setRunning(true);
    setError(null);
    try {
      const strokesCopy = strokesRef.current.map((s) => ({
        ...s,
        points: s.points.map((p) => ({...p})),
      }));
      const runs = await runAllAvailableEngines(
        strokesCopy,
        activePrompt,
        PAD_W,
        PAD_H
      );
      const sample: HandwritingTestSample = {
        id: `hw-sample-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        prompt: activePrompt,
        category: activeCategory,
        strokes: strokesCopy,
        surfaceWidth: PAD_W,
        surfaceHeight: PAD_H,
        inputType: lastInputType,
        createdAt: Date.now(),
        runs,
      };
      await saveHandwritingTestSample(sample);
      const updated = await listHandwritingTestSamples();
      setSamples(updated);
      strokesRef.current = [];
      activeStrokeRef.current = null;
      setStrokeCount(0);
      redraw();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const handleRerunSample = async (sample: HandwritingTestSample) => {
    if (running) return;
    setRunning(true);
    setError(null);
    try {
      const runs = await runAllAvailableEngines(
        sample.strokes,
        sample.prompt,
        sample.surfaceWidth,
        sample.surfaceHeight
      );
      await saveHandwritingTestSample({...sample, runs});
      setSamples(await listHandwritingTestSamples());
    } finally {
      setRunning(false);
    }
  };

  const aggregateByEngine = useMemo(() => {
    const map = new Map<
      string,
      {label: string; count: number; wordSum: number; charSum: number; latencySum: number}
    >();
    for (const sample of samples) {
      for (const r of sample.runs) {
        const entry = map.get(r.engineId) ?? {
          label: r.engineLabel,
          count: 0,
          wordSum: 0,
          charSum: 0,
          latencySum: 0,
        };
        entry.count++;
        entry.wordSum += r.wordAccuracyPct;
        entry.charSum += r.charAccuracyPct;
        entry.latencySum += r.latencyMs;
        map.set(r.engineId, entry);
      }
    }
    return Array.from(map.entries()).map(([id, v]) => ({
      id,
      label: v.label,
      count: v.count,
      avgWordAcc: Math.round(v.wordSum / Math.max(1, v.count)),
      avgCharAcc: Math.round(v.charSum / Math.max(1, v.count)),
      avgLatencyMs: Math.round(v.latencySum / Math.max(1, v.count)),
    }));
  }, [samples]);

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

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const modal = (
    <div
      data-testid="handwriting-test-page-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Handwriting Test Page"
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-[9995] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#141B29] border border-[#DCE1EA] dark:border-[#2A364B] shadow-2xl overflow-hidden text-[#141B29] dark:text-slate-100 ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-[#243044] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">
              Handwriting Test Page (Your Real Samples)
            </h2>
            <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
              Write with your stylus, finger, or mouse. Strokes stay strictly in local IndexedDB — zero synthetic samples counted.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close Handwriting Test Page"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Prompt picker */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {TEST_PROMPTS.map((p, idx) => (
                <button
                  key={p.prompt}
                  type="button"
                  onClick={() => {
                    setCustomPrompt('');
                    setPromptIdx(idx);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    !customPrompt.trim() && promptIdx === idx
                      ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29] border-transparent'
                      : 'border-[#DCE1EA] dark:border-[#2A364B] text-[#5A6578] dark:text-slate-300'
                  }`}
                >
                  {p.prompt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#5A6578] dark:text-slate-400 shrink-0">
                Or custom prompt:
              </span>
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Type any word or sentence to test…"
                className="flex-1 h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#0F172A] text-xs"
              />
            </div>
          </div>

          {/* Drawing canvas */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span>
                Write: <strong className="font-mono text-[#D93025]">{activePrompt}</strong>
              </span>
              <span className="text-[11px] text-[#5A6578] dark:text-slate-400">
                Available engines:{' '}
                {report
                  ? report.engines
                      .filter((e) => e.available)
                      .map((e) => e.label.split(' ')[0])
                      .join(', ')
                  : 'Detecting…'}
              </span>
            </div>

            <div className="rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFEFA] overflow-hidden touch-none">
              <canvas
                ref={canvasRef}
                data-testid="hw-test-page-canvas"
                style={{width: '100%', height: PAD_H, display: 'block'}}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const inp =
                    e.pointerType === 'pen'
                      ? 'stylus'
                      : e.pointerType === 'touch'
                        ? 'touch'
                        : 'mouse';
                  setLastInputType(inp);
                  activeStrokeRef.current = {
                    id: `tp-${Date.now()}-${strokesRef.current.length}`,
                    pageNumber: 0,
                    surface: 'pdf',
                    tool: 'pen',
                    color: '#141B29',
                    width: 3.4,
                    opacity: 1,
                    inputType: inp,
                    points: [toPoint(e)],
                    createdAt: Date.now(),
                  };
                  redraw();
                }}
                onPointerMove={(e) => {
                  if (!activeStrokeRef.current) return;
                  e.stopPropagation();
                  activeStrokeRef.current.points.push(toPoint(e));
                  redraw();
                }}
                onPointerUp={(e) => {
                  if (!activeStrokeRef.current) return;
                  e.stopPropagation();
                  strokesRef.current = [
                    ...strokesRef.current,
                    activeStrokeRef.current,
                  ];
                  activeStrokeRef.current = null;
                  setStrokeCount(strokesRef.current.length);
                  redraw();
                }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="hw-test-save-run-btn"
                disabled={strokeCount === 0 || running}
                onClick={() => void handleSaveAndRun()}
                className="h-8 px-3 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {running ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span>Save sample &amp; run all engines</span>
              </button>
              <button
                type="button"
                disabled={strokeCount === 0}
                onClick={() => {
                  strokesRef.current = [];
                  activeStrokeRef.current = null;
                  setStrokeCount(0);
                  redraw();
                }}
                className="h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-xs inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setPromptIdx((i) => (i + 1) % TEST_PROMPTS.length)
                }
                className="h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-xs cursor-pointer"
              >
                Next prompt
              </button>
              {samples.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void clearHandwritingTestSamples().then(() => setSamples([]));
                  }}
                  className="ml-auto h-8 px-2.5 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] hover:border-[#DC2626] text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear history</span>
                </button>
              )}
            </div>
            {error && <div className="text-xs text-[#DC2626]">{error}</div>}
          </div>

          {/* Aggregate accuracy table */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold">
                Per-engine accuracy over time ({samples.length} real sample{samples.length === 1 ? '' : 's'})
              </h3>
            </div>
            {aggregateByEngine.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#334155] p-4 text-center text-xs text-[#5A6578] dark:text-slate-400">
                0 real samples recorded yet. Write a prompt above and click <strong>Save sample &amp; run all engines</strong> to measure real accuracy on your device.
              </div>
            ) : (
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[#F8FAFC] dark:bg-[#101826] text-[#5A6578] dark:text-slate-400">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Engine</th>
                      <th className="text-right px-2 py-2 font-medium">Samples</th>
                      <th className="text-right px-2 py-2 font-medium">Word acc</th>
                      <th className="text-right px-2 py-2 font-medium">Char acc</th>
                      <th className="text-right px-3 py-2 font-medium">Avg speed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF4] dark:divide-[#243044]">
                    {aggregateByEngine.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-medium">{row.label}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{row.count}</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{row.avgWordAcc}%</td>
                        <td className="px-2 py-2 text-right font-mono tabular-nums">{row.avgCharAcc}%</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">{row.avgLatencyMs}ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Saved samples list */}
          {samples.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#5A6578] dark:text-slate-400">
                Saved samples
              </h3>
              <div className="space-y-2">
                {samples.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="font-mono font-semibold truncate">
                          {s.prompt}
                        </span>
                        <span className="text-[10px] text-[#5A6578] dark:text-slate-400">
                          {s.inputType} · {s.strokes.length} strokes ·{' '}
                          {new Date(s.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={running}
                          onClick={() => void handleRerunSample(s)}
                          className="h-6 px-2 rounded border border-[#DCE1EA] dark:border-[#2A364B] text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                          title="Re-run all currently available engines on this saved sample"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Re-run</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteHandwritingTestSample(s.id).then(async () =>
                              setSamples(await listHandwritingTestSamples())
                            );
                          }}
                          className="p-1 rounded hover:text-[#DC2626] cursor-pointer"
                          aria-label="Delete sample"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid gap-1">
                      {s.runs.map((r) => (
                        <div
                          key={`${s.id}-${r.engineId}`}
                          className="flex items-center justify-between gap-2 text-[11px] rounded bg-[#F8FAFC] dark:bg-[#101826] px-2 py-1"
                        >
                          <span className="truncate">
                            <span className="font-medium">{r.engineLabel}:</span>{' '}
                            <span className="font-mono">&quot;{r.text || '(empty)'}&quot;</span>
                          </span>
                          <span className="font-mono text-[10px] text-[#5A6578] dark:text-slate-400 whitespace-nowrap">
                            W:{r.wordAccuracyPct}% C:{r.charAccuracyPct}% · {r.latencyMs}ms
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modal;
  return createPortal(modal, document.body);
};
