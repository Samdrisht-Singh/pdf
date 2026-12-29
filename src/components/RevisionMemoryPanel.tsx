import {
  AlertCircle,
  BrainCircuit,
  CalendarClock,
  Check,
  Clock,
  Layers,
  Mic,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  MISTAKE_REASONS,
  SPACED_INTERVAL_DAYS,
  addManualFlashcard,
  addMistakeEntry,
  computeExamDailyTarget,
  generateFlashcardsFromHighlightsAndCues,
  getDueReminders,
  rateFlashcard,
  removeExamCountdown,
  removeFlashcard,
  removeMistakeEntry,
  removeSpacedReminder,
  reviewSpacedReminder,
  saveRecallSession,
  scheduleSpacedReminder,
  toggleMistakeResolved,
  upsertExamCountdown,
  type FlashcardKind,
  type MistakeReason,
  type RevisionMemoryStore,
} from '../engines/revisionMemoryEngine';
import type {PdfAnnotation} from '../types/document';
import {FloatingPanel} from './FloatingPanel';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

interface RevisionMemoryPanelProps {
  open: boolean;
  docKey: string;
  docName: string;
  currentPage: number;
  numPages: number;
  annotations: PdfAnnotation[];
  cornellCues: {pageNumber: number; cue: string; answer: string}[];
  store: RevisionMemoryStore;
  onUpdateStore: (next: RevisionMemoryStore) => void;
  onJumpToPage: (pageNumber: number) => void;
  onClose: () => void;
  onNotify?: (tone: 'success' | 'info' | 'error', title: string, detail?: string) => void;
}

export const RevisionMemoryPanel: React.FC<RevisionMemoryPanelProps> = ({
  open,
  docKey,
  docName,
  currentPage,
  numPages,
  annotations,
  cornellCues,
  store,
  onUpdateStore,
  onJumpToPage,
  onClose,
  onNotify,
}) => {
  const {isFeatureLocked} = useLicense();
  const [tab, setTab] = useState<'spaced' | 'cards' | 'recall' | 'mistakes'>('spaced');

  // Spaced reminder draft
  const [remSnippet, setRemSnippet] = useState('');

  // Flashcards state
  const [cardFilter, setCardFilter] = useState<'all' | 'weak' | FlashcardKind>('all');
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [newCardKind, setNewCardKind] = useState<FlashcardKind>('definition');
  const [newCardFront, setNewCardFront] = useState('');
  const [newCardBack, setNewCardBack] = useState('');

  // Draw-to-Recall & Teach-Back state
  const [recallMode, setRecallMode] = useState<'draw' | 'teach-back'>('draw');
  const [recallPrompt, setRecallPrompt] = useState('');
  const [recallSec, setRecallSec] = useState(180);
  const [recallRunning, setRecallRunning] = useState(false);
  const [teachNotes, setTeachNotes] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  // Mistake notebook draft
  const [mkTopic, setMkTopic] = useState('');
  const [mkWrong, setMkWrong] = useState('');
  const [mkReason, setMkReason] = useState<MistakeReason>('concept-gap');
  const [mkFix, setMkFix] = useState('');

  // Exam countdown draft
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState(() => {
    const dt = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);
    return dt.toISOString().slice(0, 10);
  });
  const [examPages, setExamPages] = useState(Math.max(20, numPages || 100));

  useEffect(() => {
    if (!recallRunning) return;
    const id = window.setInterval(() => {
      setRecallSec((s) => {
        if (s <= 1) {
          setRecallRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [recallRunning]);

  const docReminders = useMemo(
    () => store.reminders.filter((r) => !docKey || r.docKey === docKey),
    [store.reminders, docKey]
  );
  const dueReminders = useMemo(() => getDueReminders(docReminders), [docReminders]);

  const filteredCards = useMemo(() => {
    return store.flashcards.filter((c) => {
      if (docKey && c.docKey !== docKey) return false;
      if (cardFilter === 'weak') return c.streakWeak;
      if (cardFilter !== 'all') return c.kind === cardFilter;
      return true;
    });
  }, [store.flashcards, docKey, cardFilter]);

  const activeCard = filteredCards[cardIdx % Math.max(1, filteredCards.length)] ?? null;

  const docMistakes = useMemo(
    () => store.mistakes.filter((m) => !docKey || m.docKey === docKey),
    [store.mistakes, docKey]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = '#141B29';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(
      ((e.clientX - rect.left) / rect.width) * canvas.width,
      ((e.clientY - rect.top) / rect.height) * canvas.height
    );
    ctx.stroke();
  };

  const handleCanvasPointerUp = () => {
    drawingRef.current = false;
  };

  const clearRecallCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecRef.current?.stop();
      setRecording(false);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onNotify?.('info', 'Microphone unavailable', 'Use typed Teach-Back notes instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setRecordedAudioUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      onNotify?.('info', 'Microphone permission denied', 'You can still type your teach-back explanation.');
    }
  };

  if (!open) return null;

  return (
    <FloatingPanel
      panelId="revision-memory"
      title="Revision & Memory"
      headerExtra={<BrainCircuit className="w-3.5 h-3.5 text-[#D93025]" />}
      defaultPosition={{x: 56, y: 120}}
      defaultWidth={400}
      minWidth={320}
      maxWidth={540}
      onClose={onClose}
    >
      {isFeatureLocked('exam-os') ? (
        <ProFeatureGateCard featureKey="exam-os" className="!p-4" />
      ) : (
      <div className="p-2.5 space-y-2.5 text-xs">
        {/* Sub-tabs */}
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0F141E]">
          {(
            [
              {id: 'spaced', label: `Spaced (${dueReminders.length})`, icon: Clock},
              {id: 'cards', label: `Cards (${filteredCards.length})`, icon: Layers},
              {id: 'recall', label: 'Recall', icon: Pencil},
              {id: 'mistakes', label: 'Mistakes', icon: AlertCircle},
            ] as const
          ).map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-7 px-1 rounded-md inline-flex items-center justify-center gap-1 text-[10.5px] font-medium cursor-pointer truncate ${
                tab === id
                  ? 'bg-white dark:bg-[#1E293B] text-[#D93025] shadow-xs'
                  : 'text-[#5A6578] dark:text-slate-400'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: SPACED REMINDERS (1, 3, 7, 21 DAYS) */}
        {tab === 'spaced' && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={remSnippet}
                onChange={(e) => setRemSnippet(e.target.value)}
                placeholder={`Topic on p.${currentPage} (1→3→7→21d)`}
                className="flex-1 min-w-0 h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
              />
              <button
                type="button"
                onClick={() => {
                  onUpdateStore(
                    scheduleSpacedReminder(store, {
                      docKey,
                      docName,
                      pageNumber: currentPage,
                      snippet: remSnippet.trim() || `Page ${currentPage} key concepts`,
                    })
                  );
                  setRemSnippet('');
                  onNotify?.('success', `Scheduled p.${currentPage}`, 'Next reminder in 1 day (1 → 3 → 7 → 21d)');
                }}
                className="h-7 px-2.5 rounded-md bg-[#D93025] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3 h-3" />
                <span>Add p.{currentPage}</span>
              </button>
            </div>

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
              {docReminders.length === 0 ? (
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400 py-4 text-center">
                  Schedule important pages or highlights on a calm 1, 3, 7, and 21-day revision schedule.
                </p>
              ) : (
                docReminders.map((rem) => {
                  const isDue = rem.nextDueAt <= Date.now();
                  const stageDay =
                    SPACED_INTERVAL_DAYS[
                      Math.min(rem.stageIndex, SPACED_INTERVAL_DAYS.length - 1)
                    ];
                  return (
                    <div
                      key={rem.id}
                      className={`rounded-lg border p-2 space-y-1.5 ${
                        isDue
                          ? 'border-[#D93025]/50 bg-red-50/40 dark:bg-red-950/20'
                          : 'border-[#E2E8F0] dark:border-[#243044]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onJumpToPage(rem.pageNumber)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-[11px] font-semibold text-[#141B29] dark:text-slate-100 truncate">
                            p.{rem.pageNumber} · {rem.snippet}
                          </div>
                          <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                            {isDue
                              ? 'Due now'
                              : `Next: ${new Date(rem.nextDueAt).toLocaleDateString()}`}{' '}
                            · Interval {stageDay}d
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStore(removeSpacedReminder(store, rem.id))
                          }
                          className="p-1 text-slate-400 hover:text-[#DC2626] cursor-pointer"
                          aria-label="Delete reminder"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStore(reviewSpacedReminder(store, rem.id, true))
                          }
                          className="h-6 px-2 rounded bg-emerald-600 text-white text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Reviewed (next step)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStore(reviewSpacedReminder(store, rem.id, false))
                          }
                          className="h-6 px-2 rounded border border-[#E2E8F0] dark:border-[#243044] text-[10px] text-[#5A6578] dark:text-slate-300 cursor-pointer"
                        >
                          Again (1d)
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: FLASHCARDS (HIGHLIGHTS, CORNELL, FORMULAS, DEFINITIONS, WEAK SPOTS) */}
        {tab === 'cards' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const res = generateFlashcardsFromHighlightsAndCues(
                    store,
                    docKey,
                    annotations,
                    cornellCues
                  );
                  onUpdateStore(res.nextStore);
                  onNotify?.(
                    'info',
                    res.addedCount > 0
                      ? `Added ${res.addedCount} flashcard${res.addedCount === 1 ? '' : 's'}`
                      : 'All highlights & cues already have cards'
                  );
                }}
                className="h-7 px-2.5 rounded-lg bg-[#D93025] text-white text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Build from Highlights &amp; Cues</span>
              </button>

              <div className="flex items-center gap-1">
                {(['all', 'weak', 'formula', 'definition'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      setCardFilter(f);
                      setCardIdx(0);
                      setFlipped(false);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer capitalize ${
                      cardFilter === f
                        ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                        : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-400'
                    }`}
                  >
                    {f === 'weak' ? 'Weak spots' : f}
                  </button>
                ))}
              </div>
            </div>

            {activeCard ? (
              <div className="rounded-xl border border-[#DDE2EA] dark:border-[#283347] bg-slate-50/80 dark:bg-[#0F141E] p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                  <span className="uppercase font-semibold">
                    {activeCard.kind} · p.{activeCard.pageNumber}
                    {activeCard.streakWeak ? ' · Weak spot' : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>
                      {(cardIdx % filteredCards.length) + 1}/{filteredCards.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateStore(removeFlashcard(store, activeCard.id));
                        setFlipped(false);
                      }}
                      className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                      aria-label="Delete flashcard"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFlipped((v) => !v)}
                  className="w-full min-h-[74px] text-left rounded-lg bg-white dark:bg-[#151C28] border border-[#E2E8F0] dark:border-[#243044] p-2.5 cursor-pointer"
                >
                  <div className="text-[10px] uppercase tracking-wide text-[#64748B] mb-1">
                    {flipped ? 'Answer' : 'Prompt (tap to flip)'}
                  </div>
                  <div className="text-xs font-medium text-[#141B29] dark:text-slate-100 whitespace-pre-wrap">
                    {flipped ? activeCard.back : activeCard.front}
                  </div>
                </button>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateStore(rateFlashcard(store, activeCard.id, 'missed'));
                      setCardIdx((i) => i + 1);
                      setFlipped(false);
                    }}
                    className="h-7 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/50 text-[10.5px] font-medium cursor-pointer"
                  >
                    Missed
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateStore(rateFlashcard(store, activeCard.id, 'shaky'));
                      setCardIdx((i) => i + 1);
                      setFlipped(false);
                    }}
                    className="h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/50 text-[10.5px] font-medium cursor-pointer"
                  >
                    Shaky
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateStore(rateFlashcard(store, activeCard.id, 'got-it'));
                      setCardIdx((i) => i + 1);
                      setFlipped(false);
                    }}
                    className="h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50 text-[10.5px] font-medium cursor-pointer"
                  >
                    Got it
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#5A6578] dark:text-slate-400 text-center py-3">
                No cards in this filter yet. Click “Build from Highlights &amp; Cues” or add one below.
              </p>
            )}

            {/* Quick Manual Formula / Definition Card Creator */}
            <div className="pt-1.5 border-t border-[#E2E8F0] dark:border-[#243044] space-y-1.5">
              <div className="flex items-center gap-1.5">
                <select
                  value={newCardKind}
                  onChange={(e) => setNewCardKind(e.target.value as FlashcardKind)}
                  className="h-7 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                >
                  <option value="formula">Formula</option>
                  <option value="definition">Definition</option>
                  <option value="basic">Concept</option>
                </select>
                <input
                  type="text"
                  value={newCardFront}
                  onChange={(e) => setNewCardFront(e.target.value)}
                  placeholder="Front / prompt..."
                  className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newCardBack}
                  onChange={(e) => setNewCardBack(e.target.value)}
                  placeholder="Answer / formula..."
                  className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
                />
                <button
                  type="button"
                  disabled={!newCardFront.trim() || !newCardBack.trim()}
                  onClick={() => {
                    onUpdateStore(
                      addManualFlashcard(store, {
                        docKey,
                        pageNumber: currentPage,
                        kind: newCardKind,
                        front: newCardFront,
                        back: newCardBack,
                      })
                    );
                    setNewCardFront('');
                    setNewCardBack('');
                  }}
                  className="h-7 px-2.5 rounded bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[10.5px] font-medium disabled:opacity-40 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DRAW-TO-RECALL & TEACH-BACK */}
        {tab === 'recall' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setRecallMode('draw')}
                  className={`px-2 py-1 rounded text-[10.5px] font-medium border cursor-pointer ${
                    recallMode === 'draw'
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                      : 'border-[#E2E8F0] dark:border-[#243044]'
                  }`}
                >
                  Draw-to-Recall
                </button>
                <button
                  type="button"
                  onClick={() => setRecallMode('teach-back')}
                  className={`px-2 py-1 rounded text-[10.5px] font-medium border cursor-pointer ${
                    recallMode === 'teach-back'
                      ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                      : 'border-[#E2E8F0] dark:border-[#243044]'
                  }`}
                >
                  Teach-Back
                </button>
              </div>
              <div className="flex items-center gap-1 font-mono text-[11px]">
                <span>
                  {String(Math.floor(recallSec / 60)).padStart(2, '0')}:
                  {String(recallSec % 60).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setRecallRunning((v) => !v)}
                  className="px-2 py-0.5 rounded bg-[#D93025] text-white text-[10px] cursor-pointer"
                >
                  {recallRunning ? 'Pause' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecallRunning(false);
                    setRecallSec(180);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Reset timer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>

            <input
              type="text"
              value={recallPrompt}
              onChange={(e) => setRecallPrompt(e.target.value)}
              placeholder={`Prompt: Explain / sketch page ${currentPage} from memory...`}
              className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
            />

            {recallMode === 'draw' ? (
              <div className="space-y-1.5">
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={160}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  className="w-full h-36 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white touch-none cursor-crosshair"
                />
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={clearRecallCanvas}
                    className="text-[10.5px] text-[#5A6578] hover:text-[#D93025] cursor-pointer"
                  >
                    Clear sketch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const dataUrl = canvasRef.current?.toDataURL('image/png');
                      onUpdateStore(
                        saveRecallSession(store, {
                          docKey,
                          pageNumber: currentPage,
                          mode: 'draw',
                          prompt: recallPrompt.trim() || `Page ${currentPage} diagram recall`,
                          durationSec: 180 - recallSec,
                          sketchDataUrl: dataUrl,
                        })
                      );
                      onNotify?.('success', 'Saved draw-to-recall snapshot locally');
                    }}
                    className="h-7 px-2.5 rounded bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[10.5px] font-medium cursor-pointer"
                  >
                    Save recall
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <textarea
                  rows={3}
                  value={teachNotes}
                  onChange={(e) => setTeachNotes(e.target.value)}
                  placeholder="Teach the concept aloud or type how you would explain it simply to a friend..."
                  className="w-full p-2 rounded-lg border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px]"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleVoiceRecording()}
                    className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1 text-[10.5px] font-medium cursor-pointer ${
                      recording
                        ? 'bg-[#D93025] text-white'
                        : 'border border-[#DDE2EA] dark:border-[#283347] text-[#141B29] dark:text-slate-200'
                    }`}
                  >
                    {recording ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                    <span>{recording ? 'Stop recording' : 'Record locally'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateStore(
                        saveRecallSession(store, {
                          docKey,
                          pageNumber: currentPage,
                          mode: 'teach-back',
                          prompt: recallPrompt.trim() || `Teach-back p.${currentPage}`,
                          durationSec: 180 - recallSec,
                          notes: teachNotes.trim() || undefined,
                          audioDataUrl: recordedAudioUrl ?? undefined,
                        })
                      );
                      setTeachNotes('');
                      onNotify?.('success', 'Teach-back session saved locally');
                    }}
                    className="h-7 px-2.5 rounded bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[10.5px] font-medium cursor-pointer"
                  >
                    Save teach-back
                  </button>
                </div>
                {recordedAudioUrl && (
                  <audio controls src={recordedAudioUrl} className="w-full h-8" />
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MISTAKE NOTEBOOK & EXAM COUNTDOWN */}
        {tab === 'mistakes' && (
          <div className="space-y-3 max-h-80 overflow-y-auto pr-0.5">
            {/* Exam Countdown with Calm Daily Page Target */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-[#141B29] dark:text-slate-100">
                <CalendarClock className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Exam Countdown &amp; Daily Page Target</span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <input
                  type="text"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  placeholder="Exam name"
                  className="h-7 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="h-7 px-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10px]"
                />
                <div className="flex gap-1">
                  <input
                    type="number"
                    min={1}
                    value={examPages}
                    onChange={(e) => setExamPages(Number(e.target.value) || 1)}
                    className="w-12 h-7 px-1 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px] font-mono"
                    title="Total syllabus pages"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!examName.trim()) return;
                      onUpdateStore(
                        upsertExamCountdown(store, {
                          examName,
                          examDateIso: examDate,
                          totalPages: examPages,
                          completedPages: 0,
                        })
                      );
                      setExamName('');
                    }}
                    className="flex-1 h-7 rounded bg-[#D93025] text-white text-[10.5px] font-medium cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
              {store.exams.map((ex) => {
                const target = computeExamDailyTarget(ex);
                return (
                  <div
                    key={ex.id}
                    className="rounded bg-slate-50 dark:bg-[#0F141E] px-2 py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[11px] truncate">
                        {ex.examName} · {target.daysLeft}d left
                      </div>
                      <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                        Target: ~{target.pagesPerDay} pages/day ({ex.completedPages}/{ex.totalPages} done)
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStore(
                            upsertExamCountdown(store, {
                              ...ex,
                              completedPages: Math.min(ex.totalPages, ex.completedPages + 5),
                            })
                          )
                        }
                        className="px-1.5 py-0.5 rounded border border-[#DDE2EA] dark:border-[#283347] text-[10px] cursor-pointer"
                        title="Mark +5 pages done"
                      >
                        +5p
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateStore(removeExamCountdown(store, ex.id))}
                        className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                        aria-label="Remove exam"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mistake Notebook */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="font-semibold text-[#141B29] dark:text-slate-100">
                Mistake Notebook (with reason)
              </div>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="text"
                  value={mkTopic}
                  onChange={(e) => setMkTopic(e.target.value)}
                  placeholder={`Topic / Q on p.${currentPage}`}
                  className="h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <select
                  value={mkReason}
                  onChange={(e) => setMkReason(e.target.value as MistakeReason)}
                  className="h-7 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                >
                  {MISTAKE_REASONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={mkWrong}
                onChange={(e) => setMkWrong(e.target.value)}
                placeholder="What went wrong?"
                className="w-full h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
              />
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={mkFix}
                  onChange={(e) => setMkFix(e.target.value)}
                  placeholder="Correct rule / fix to remember..."
                  className="flex-1 min-w-0 h-7 px-2 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px]"
                />
                <button
                  type="button"
                  disabled={!mkTopic.trim() || !mkWrong.trim()}
                  onClick={() => {
                    onUpdateStore(
                      addMistakeEntry(store, {
                        docKey,
                        pageNumber: currentPage,
                        topic: mkTopic.trim(),
                        whatWentWrong: mkWrong.trim(),
                        reason: mkReason,
                        correction: mkFix.trim() || 'Review concept carefully',
                      })
                    );
                    setMkTopic('');
                    setMkWrong('');
                    setMkFix('');
                  }}
                  className="h-7 px-2.5 rounded bg-[#141B29] dark:bg-slate-200 text-white dark:text-slate-900 text-[10.5px] font-medium disabled:opacity-40 cursor-pointer"
                >
                  Log
                </button>
              </div>

              <div className="space-y-1 pt-1">
                {docMistakes.map((mk) => (
                  <div
                    key={mk.id}
                    className={`rounded border p-1.5 text-[10.5px] space-y-0.5 ${
                      mk.resolved
                        ? 'opacity-60 border-emerald-200 dark:border-emerald-900/50'
                        : 'border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(mk.pageNumber)}
                        className="font-semibold text-left truncate cursor-pointer hover:text-[#D93025]"
                      >
                        p.{mk.pageNumber} · {mk.topic} ({MISTAKE_REASONS.find((r) => r.id === mk.reason)?.label})
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStore(toggleMistakeResolved(store, mk.id))
                          }
                          className="text-emerald-600 cursor-pointer"
                          title="Mark fixed"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStore(removeMistakeEntry(store, mk.id))
                          }
                          className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                          aria-label="Delete mistake"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[#5A6578] dark:text-slate-400">
                      Slip: {mk.whatWentWrong} → <strong>{mk.correction}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      )}
    </FloatingPanel>
  );
};
