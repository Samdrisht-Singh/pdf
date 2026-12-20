import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eraser,
  Loader2,
  PenTool,
  Trash2,
} from 'lucide-react';
import {
  cacheHandwritingPackOffline,
  getCachedPackTotalBytes,
  getHandwritingPackStatuses,
  removeHandwritingPack,
  SELF_HOSTED_HANDWRITING_PACKS,
  type HandwritingPackStatus,
} from '../engines/handwritingPackEngine';
import {
  detectHandwritingEngines,
  hasStrongRecognizer,
  recognizeStrokes,
  TESSERACT_BENCHMARK_ROWS,
  type HandwritingEngineReport,
} from '../engines/handwritingRecognitionEngine';
import {neatenStrokes} from '../engines/handwritingNeatenEngine';
import type {
  HandwritingLanguage,
  HandwritingMode,
  HandwritingRecognitionResult,
  HandwritingSettings,
  StylusPoint,
  StylusStroke,
} from '../types/document';

export interface HandwritingSettingsPanelProps {
  settings: HandwritingSettings;
  onUpdateSettings: (patch: Partial<HandwritingSettings>) => void;
  onOpenWriteBox?: () => void;
}

const TEST_W = 360;
const TEST_H = 110;

export const HandwritingSettingsPanel: React.FC<
  HandwritingSettingsPanelProps
> = ({settings, onUpdateSettings, onOpenWriteBox}) => {
  const [report, setReport] = useState<HandwritingEngineReport | null>(null);
  const [packStatuses, setPackStatuses] = useState<
    Record<string, HandwritingPackStatus>
  >({});
  const [busyPackId, setBusyPackId] = useState<string | null>(null);
  const [packFeedback, setPackFeedback] = useState<string | null>(null);

  // Embedded Handwriting Test Canvas state
  const testCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const testStrokesRef = useRef<StylusStroke[]>([]);
  const activeStrokeRef = useRef<StylusStroke | null>(null);
  const [testStrokeCount, setTestStrokeCount] = useState(0);
  const [testRunning, setTestRunning] = useState(false);
  const [testPreviewMode, setTestPreviewMode] = useState<'raw' | 'neat'>('raw');
  const [testResult, setTestResult] =
    useState<HandwritingRecognitionResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void detectHandwritingEngines().then((r) => {
      if (alive) setReport(r);
    });
    void getHandwritingPackStatuses().then((s) => {
      if (alive) setPackStatuses(s);
    });
    return () => {
      alive = false;
    };
  }, []);

  const redrawTestCanvas = useCallback(() => {
    const canvas = testCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== TEST_W * dpr || canvas.height !== TEST_H * dpr) {
      canvas.width = TEST_W * dpr;
      canvas.height = TEST_H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, TEST_W, TEST_H);

    // Baseline guide
    ctx.strokeStyle = 'rgba(100,116,139,0.28)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(12, TEST_H * 0.72);
    ctx.lineTo(TEST_W - 12, TEST_H * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);

    const all = activeStrokeRef.current
      ? [...testStrokesRef.current, activeStrokeRef.current]
      : testStrokesRef.current;
    const neatMap =
      testPreviewMode === 'neat'
        ? neatenStrokes(testStrokesRef.current, {
            surfaceWidth: TEST_W,
            surfaceHeight: TEST_H,
            ruledLineHeightPx: TEST_H * 0.45,
            baselineOffsetPx: TEST_H * 0.72,
            snapToGrid: true,
          }).pointsById
        : null;
    ctx.strokeStyle = '#141B29';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of all) {
      const pts = neatMap?.get(s.id) ?? s.points;
      if (pts.length < 2) continue;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x * TEST_W, pts[0].y * TEST_H);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x * TEST_W, pts[i].y * TEST_H);
      }
      ctx.stroke();
    }
  }, [testPreviewMode]);

  useEffect(() => {
    redrawTestCanvas();
  }, [redrawTestCanvas]);

  const handleInstallPack = async (id: string) => {
    setBusyPackId(id);
    setPackFeedback(null);
    try {
      const next = await cacheHandwritingPackOffline(id);
      setPackStatuses((prev) => ({...prev, [id]: next}));
      if (next.error) {
        setPackFeedback(next.error);
      } else {
        setPackFeedback('Pack cached locally for offline use.');
      }
    } finally {
      setBusyPackId(null);
    }
  };

  const handleRemovePack = async (id: string) => {
    setBusyPackId(id);
    setPackFeedback(null);
    try {
      await removeHandwritingPack(id);
      const refreshed = await getHandwritingPackStatuses();
      setPackStatuses(refreshed);
      setPackFeedback('Cached pack copy removed.');
    } finally {
      setBusyPackId(null);
    }
  };

  const toTestPoint = (e: React.PointerEvent<HTMLCanvasElement>): StylusPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.65,
      t: Math.round(performance.now()),
    };
  };

  const handleTestRecognise = async () => {
    if (testStrokesRef.current.length === 0) return;
    setTestRunning(true);
    setTestError(null);
    try {
      const res = await recognizeStrokes(testStrokesRef.current, {
        language: settings.language,
        preferredEngine: settings.preferredEngine,
        surfaceWidth: TEST_W,
        surfaceHeight: TEST_H,
      });
      setTestResult(res);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : String(err));
    } finally {
      setTestRunning(false);
    }
  };

  const handleClearTest = () => {
    testStrokesRef.current = [];
    activeStrokeRef.current = null;
    setTestStrokeCount(0);
    setTestResult(null);
    setTestError(null);
    redrawTestCanvas();
  };

  const cachedMb = (getCachedPackTotalBytes(packStatuses) / (1024 * 1024)).toFixed(1);

  return (
    <div
      id="settings-handwriting-section"
      data-settings-handwriting="true"
      className="pt-2 border-t border-[#DDE2EA] dark:border-[#283347] space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#5A6578] dark:text-slate-400">
          Handwriting — Ink to text (100% offline, ₹0)
        </span>
        {onOpenWriteBox && (
          <button
            type="button"
            onClick={onOpenWriteBox}
            className="h-6 px-2 rounded-md border border-[#DCE1EA] dark:border-[#2A364B] text-[10.5px] font-semibold text-[#D93025] hover:bg-[#D93025]/10 inline-flex items-center gap-1 cursor-pointer"
          >
            <PenTool className="w-3 h-3" />
            <span>Open Write box</span>
          </button>
        )}
      </div>

      {/* Active Engine Detection Card */}
      <div className="rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] bg-[#F8FAFC] dark:bg-[#101826] p-2.5 space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[#141B29] dark:text-slate-100">
            Active engine
          </span>
          <span className="px-1.5 py-0.5 rounded bg-[#D93025]/10 text-[#D93025] font-semibold text-[10px]">
            {report ? report.activeEngineLabel : 'Detecting…'}
          </span>
        </div>

        {report &&
          report.engines.map((eng) => (
            <div
              key={eng.id}
              className="flex items-start gap-1.5 text-[10.5px] text-[#5A6578] dark:text-slate-400"
            >
              {eng.available ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <span className="font-medium text-[#141B29] dark:text-slate-200">
                  {eng.label}:{' '}
                </span>
                <span>{eng.statusMessage}</span>
              </div>
            </div>
          ))}

        {report && !hasStrongRecognizer(report) && (
          <div className="pt-1 border-t border-[#E2E8F0] dark:border-[#243044] text-[10px] text-amber-700 dark:text-amber-300 leading-snug">
            No cursive recogniser is active on this device. Auto mode stays paused to avoid repeated fallback guesses — use <strong>Manual (lasso → Convert)</strong>, <strong>Write box</strong>, or <strong>Neat</strong> ink mode anytime.
          </div>
        )}
      </div>

      {/* Core controls */}
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <label className="space-y-1">
          <span className="text-[#5A6578] dark:text-slate-400 block">
            Default mode
          </span>
          <select
            value={settings.mode}
            onChange={(e) =>
              onUpdateSettings({mode: e.target.value as HandwritingMode})
            }
            className="w-full h-7 px-2 rounded-md border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#101826] cursor-pointer"
          >
            <option value="manual">Manual (lasso → Convert)</option>
            <option value="auto">Auto (~{(settings.autoPauseMs / 1000).toFixed(1)}s pause)</option>
            <option value="write-box">Write box (into focused field)</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[#5A6578] dark:text-slate-400 block">
            Language
          </span>
          <select
            value={settings.language}
            onChange={(e) =>
              onUpdateSettings({
                language: e.target.value as HandwritingLanguage,
              })
            }
            className="w-full h-7 px-2 rounded-md border border-[#DCE1EA] dark:border-[#2A364B] bg-white dark:bg-[#101826] cursor-pointer"
          >
            <option value="eng">English (bundled)</option>
            <option value="hin">Hindi / Devanagari (bundled)</option>
            <option value="pan">Punjabi (not bundled offline)</option>
            <option value="auto">Auto-detect (EN + HI)</option>
          </select>
        </label>
      </div>

      {/* Auto pause slider + switches */}
      <div className="space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-[#5A6578] dark:text-slate-400">
            Auto-convert pause
          </span>
          <span className="font-mono tabular-nums font-semibold">
            {(settings.autoPauseMs / 1000).toFixed(1)} s
          </span>
        </div>
        <input
          type="range"
          min={600}
          max={2200}
          step={100}
          value={settings.autoPauseMs}
          onChange={(e) =>
            onUpdateSettings({autoPauseMs: Number(e.target.value)})
          }
          className="w-full accent-[#D93025] cursor-pointer"
          aria-label="Auto-convert pause duration"
        />

        <label className="flex items-center justify-between gap-2 pt-0.5 cursor-pointer">
          <span className="text-[#141B29] dark:text-slate-200">
            Keep original ink visible after convert
          </span>
          <input
            type="checkbox"
            checked={settings.keepOriginalInkVisible}
            onChange={(e) =>
              onUpdateSettings({keepOriginalInkVisible: e.target.checked})
            }
            className="accent-[#D93025]"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-[#141B29] dark:text-slate-200">
            Scribble over text to erase
          </span>
          <input
            type="checkbox"
            checked={settings.autoDetectScribbleErase}
            onChange={(e) =>
              onUpdateSettings({autoDetectScribbleErase: e.target.checked})
            }
            className="accent-[#D93025]"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-[#141B29] dark:text-slate-200">
            Slash / bridge to split or join words
          </span>
          <input
            type="checkbox"
            checked={settings.splitJoinEnabled}
            onChange={(e) =>
              onUpdateSettings({splitJoinEnabled: e.target.checked})
            }
            className="accent-[#D93025]"
          />
        </label>
      </div>

      {/* Optional Self-Hosted Offline Handwriting Packs */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-[#5A6578] dark:text-slate-400">
            Optional offline packs (same-origin only)
          </span>
          <span className="font-mono text-[10px] text-[#5A6578] dark:text-slate-400">
            Cached: {cachedMb} MB
          </span>
        </div>

        <div className="space-y-1.5">
          {SELF_HOSTED_HANDWRITING_PACKS.map((pack) => {
            const status = packStatuses[pack.id];
            const isCached = Boolean(status?.cached);
            const busy = busyPackId === pack.id;
            return (
              <div
                key={pack.id}
                className="rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] p-2 text-[10.5px] space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#141B29] dark:text-slate-100">
                      {pack.name}
                    </div>
                    <div className="text-[#5A6578] dark:text-slate-400">
                      {pack.sizeLabel} · {pack.licence}
                    </div>
                  </div>
                  {pack.bundledInBuild ? (
                    isCached ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemovePack(pack.id)}
                        className="h-6 px-2 rounded border border-[#DCE1EA] dark:border-[#2A364B] hover:border-[#DC2626] text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleInstallPack(pack.id)}
                        className="h-6 px-2 rounded bg-[#141B29] dark:bg-slate-200 text-white dark:text-[#141B29] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {busy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>Cache</span>
                      </button>
                    )
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9.5px] text-[#5A6578] dark:text-slate-400 shrink-0">
                      Unavailable
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-[#5A6578] dark:text-slate-400 leading-snug">
                  {pack.accuracyNote}
                </div>
              </div>
            );
          })}
        </div>
        {packFeedback && (
          <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
            {packFeedback}
          </div>
        )}
      </div>

      {/* Live Handwriting Test Page */}
      <div
        data-handwriting-test-pad="true"
        className="rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] p-2.5 space-y-2 bg-white dark:bg-[#131B2B]"
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[#141B29] dark:text-slate-100">
            Handwriting test pad
          </span>
          <div className="flex items-center gap-0.5 rounded border border-[#DCE1EA] dark:border-[#2A364B] p-0.5 text-[10px]">
            {(['raw', 'neat'] as const).map((dm) => (
              <button
                key={dm}
                type="button"
                onClick={() => setTestPreviewMode(dm)}
                className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                  testPreviewMode === dm
                    ? 'bg-[#141B29] dark:bg-slate-100 text-white dark:text-[#141B29]'
                    : 'text-[#5A6578] dark:text-slate-400'
                }`}
              >
                {dm === 'raw' ? 'Raw' : 'Neat'}
              </button>
            ))}
          </div>
        </div>

        <div className="relative rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFEFA] overflow-hidden touch-none">
          <canvas
            ref={testCanvasRef}
            style={{width: '100%', height: TEST_H, display: 'block'}}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              activeStrokeRef.current = {
                id: `test-${Date.now()}-${testStrokesRef.current.length}`,
                pageNumber: 0,
                surface: 'pdf',
                tool: 'pen',
                color: '#141B29',
                width: 3.4,
                opacity: 1,
                inputType:
                  e.pointerType === 'pen'
                    ? 'stylus'
                    : e.pointerType === 'touch'
                      ? 'touch'
                      : 'mouse',
                points: [toTestPoint(e)],
                createdAt: Date.now(),
              };
              redrawTestCanvas();
            }}
            onPointerMove={(e) => {
              if (!activeStrokeRef.current) return;
              e.stopPropagation();
              activeStrokeRef.current.points.push(toTestPoint(e));
              redrawTestCanvas();
            }}
            onPointerUp={(e) => {
              if (!activeStrokeRef.current) return;
              e.stopPropagation();
              testStrokesRef.current = [
                ...testStrokesRef.current,
                activeStrokeRef.current,
              ];
              activeStrokeRef.current = null;
              setTestStrokeCount(testStrokesRef.current.length);
              redrawTestCanvas();
            }}
          />
          {testStrokeCount === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
              Try block capitals like &quot;HELLO&quot; or digits &quot;2026&quot;
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={testStrokeCount === 0 || testRunning}
            onClick={() => void handleTestRecognise()}
            className="h-7 px-2.5 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-40 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            {testRunning && <Loader2 className="w-3 h-3 animate-spin" />}
            <span>Recognise</span>
          </button>
          <button
            type="button"
            disabled={testStrokeCount === 0 && !testResult}
            onClick={handleClearTest}
            className="h-7 px-2 rounded-lg border border-[#DCE1EA] dark:border-[#2A364B] text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <Eraser className="w-3 h-3" />
            <span>Clear</span>
          </button>
        </div>

        {testError && (
          <div className="text-[11px] text-[#DC2626]">{testError}</div>
        )}

        {testResult && (
          <div className="rounded bg-[#F8FAFC] dark:bg-[#101826] border border-[#E2E8F0] dark:border-[#283347] p-2 text-[11px] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#141B29] dark:text-slate-100">
                Result: {testResult.text || '(nothing detected)'}
              </span>
              <span className="font-mono text-[10px] text-[#5A6578] dark:text-slate-400">
                {Math.round(testResult.overallConfidence * 100)}% ·{' '}
                {testResult.latencyMs}ms
              </span>
            </div>
            <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
              Engine: {testResult.engineLabel} ({testResult.languageUsed})
            </div>
            {testResult.words.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {testResult.words.map((w) => (
                  <span
                    key={w.id}
                    className={`px-1.5 py-0.5 rounded text-[10px] border ${
                      w.lowConfidence
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                        : 'border-[#DCE1EA] dark:border-[#2A364B]'
                    }`}
                  >
                    {w.text} ({Math.round(w.confidence * 100)}%)
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Measured 20-sample accuracy summary */}
        <div
          data-handwriting-benchmark="true"
          className="pt-2 border-t border-[#E2E8F0] dark:border-[#243044] space-y-1"
        >
          <div className="text-[10.5px] font-semibold text-[#141B29] dark:text-slate-200">
            Measured offline accuracy (20 stroke samples · Tesseract fallback)
          </div>
          <div className="rounded border border-[#E2E8F0] dark:border-[#283347] overflow-hidden">
            <table className="w-full text-[9.5px] leading-tight">
              <thead className="bg-[#F8FAFC] dark:bg-[#101826] text-[#5A6578] dark:text-slate-400">
                <tr>
                  <th className="text-left px-1.5 py-1 font-medium">Category</th>
                  <th className="text-right px-1.5 py-1 font-medium">Exact</th>
                  <th className="text-right px-1.5 py-1 font-medium">CER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF4] dark:divide-[#243044] text-[#141B29] dark:text-slate-200">
                {TESSERACT_BENCHMARK_ROWS.map((row) => (
                  <tr key={row.category}>
                    <td className="px-1.5 py-1">
                      <div>{row.category}</div>
                      <div className="text-[8.5px] text-[#5A6578] dark:text-slate-400">
                        n={row.sampleCount} · {row.note}
                      </div>
                    </td>
                    <td className="px-1.5 py-1 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.exactMatchPct}%
                    </td>
                    <td className="px-1.5 py-1 text-right font-mono tabular-nums whitespace-nowrap">
                      {row.avgCerPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-[9.5px] text-[#5A6578] dark:text-slate-400 leading-snug">
            Browser Handwriting API: unavailable in headless test browser. ONNX cursive pack: not bundled in this build (0 MB).
          </div>
        </div>
      </div>
    </div>
  );
};
