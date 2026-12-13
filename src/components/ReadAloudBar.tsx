import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  DEFAULT_READ_ALOUD_SETTINGS,
  READ_ALOUD_SPEED_PRESETS,
  computeEffectiveSpeechPitch,
  detectTextLanguage,
  formatReadAloudRemaining,
  getAvailableLocalVoices,
  isSpeechSynthesisSupported,
  loadReadAloudSettings,
  pickBestVoice,
  saveReadAloudSettings,
  splitTextIntoSentences,
  type LocalVoiceOption,
  type ReadAloudSettings,
  type ReadAloudSleepTimer,
} from '../engines/readAloudEngine';
import {FloatingPanel} from './FloatingPanel';

interface ReadAloudBarProps {
  open: boolean;
  currentPage: number;
  numPages: number;
  /** Optional selected snippet to read immediately instead of the whole page */
  selectedTextQueue?: {text: string; nonce: number} | null;
  onClearSelectedTextQueue?: () => void;
  getPagePlainText: (pageNumber: number) => Promise<string>;
  onJumpToPage: (pageNumber: number) => void;
  onClose: () => void;
  onNotify?: (
    tone: 'success' | 'info' | 'error',
    title: string,
    detail?: string
  ) => void;
}

export const ReadAloudBar: React.FC<ReadAloudBarProps> = ({
  open,
  currentPage,
  numPages,
  selectedTextQueue,
  onClearSelectedTextQueue,
  getPagePlainText,
  onJumpToPage,
  onClose,
  onNotify,
}) => {
  const supported = isSpeechSynthesisSupported();
  const [settings, setSettings] = useState<ReadAloudSettings>(() =>
    loadReadAloudSettings()
  );
  const [voices, setVoices] = useState<LocalVoiceOption[]>(() =>
    getAvailableLocalVoices()
  );
  const [showOptions, setShowOptions] = useState(false);

  const [sourceMode, setSourceMode] = useState<'page' | 'selection'>('page');
  const [activePage, setActivePage] = useState(currentPage);
  const [rawSourceText, setRawSourceText] = useState('');
  const [sentences, setSentences] = useState<string[]>([]);
  const [sentenceIdx, setSentenceIdx] = useState(0);
  const [spokenCharRange, setSpokenCharRange] = useState<{
    start: number;
    length: number;
  } | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'paused'>(
    'idle'
  );
  const [sleepDeadlineMs, setSleepDeadlineMs] = useState<number | null>(null);

  const runTokenRef = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
  const sourceModeRef = useRef(sourceMode);
  sourceModeRef.current = sourceMode;
  const sleepDeadlineRef = useRef(sleepDeadlineMs);
  sleepDeadlineRef.current = sleepDeadlineMs;

  // Populate browser speech synthesis voices (some browsers emit voiceschanged asynchronously)
  useEffect(() => {
    if (!supported) return;
    const refresh = () => setVoices(getAvailableLocalVoices());
    refresh();
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
    };
  }, [supported]);

  const stopSpeech = useCallback(() => {
    runTokenRef.current += 1;
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setStatus('idle');
    setSpokenCharRange(null);
  }, [supported]);

  // Cancel speech on unmount or when closed
  useEffect(() => {
    if (!open) {
      stopSpeech();
    }
    return () => {
      if (isSpeechSynthesisSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [open, stopSpeech]);

  const updateSettings = useCallback((patch: Partial<ReadAloudSettings>) => {
    setSettings((prev) => {
      const next = saveReadAloudSettings({...prev, ...patch});
      settingsRef.current = next;
      if (patch.sleepTimer !== undefined) {
        if (
          patch.sleepTimer === '10' ||
          patch.sleepTimer === '20' ||
          patch.sleepTimer === '30'
        ) {
          setSleepDeadlineMs(Date.now() + Number(patch.sleepTimer) * 60_000);
        } else {
          setSleepDeadlineMs(null);
        }
      }
      return next;
    });
  }, []);

  const speakSentenceAt = useCallback(
    (
      list: string[],
      index: number,
      pageForList: number,
      modeForList: 'page' | 'selection'
    ) => {
      if (!supported) {
        onNotify?.(
          'error',
          'Read Aloud unavailable',
          'This browser does not expose local Speech Synthesis.'
        );
        return;
      }

      if (sleepDeadlineRef.current && Date.now() >= sleepDeadlineRef.current) {
        stopSpeech();
        setSleepDeadlineMs(null);
        onNotify?.('info', 'Read Aloud sleep timer finished');
        return;
      }

      if (index < 0 || index >= list.length) {
        const curSettings = settingsRef.current;
        if (
          modeForList === 'page' &&
          curSettings.autoAdvancePage &&
          curSettings.sleepTimer !== 'page' &&
          pageForList < numPages
        ) {
          const nextPage = pageForList + 1;
          onJumpToPage(nextPage);
          void loadAndPlayPage(nextPage, true);
        } else {
          stopSpeech();
        }
        return;
      }

      const token = ++runTokenRef.current;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }

      const text = list[index];
      setSentenceIdx(index);
      setSpokenCharRange(null);
      setStatus('playing');

      const utter = new window.SpeechSynthesisUtterance(text);
      const curSettings = settingsRef.current;
      utter.rate = curSettings.rate;
      utter.pitch = computeEffectiveSpeechPitch(
        curSettings.pitch,
        curSettings.frequencyHz
      );
      utter.volume = curSettings.volume;
      utter.lang = detectTextLanguage(text) === 'hi-IN' ? 'hi-IN' : 'en-US';

      const allRawVoices = window.speechSynthesis.getVoices() || [];
      const bestMeta = pickBestVoice(
        getAvailableLocalVoices(),
        curSettings.voiceURI,
        text
      );
      if (bestMeta) {
        const matched = allRawVoices.find(
          (v) => v.voiceURI === bestMeta.voiceURI
        );
        if (matched) {
          utter.voice = matched;
          utter.lang = matched.lang;
        }
      }

      utter.onboundary = (ev) => {
        if (runTokenRef.current !== token) return;
        if (typeof ev.charIndex === 'number') {
          const len =
            typeof ev.charLength === 'number' && ev.charLength > 0
              ? ev.charLength
              : Math.max(
                  1,
                  (text.slice(ev.charIndex).match(/^\S+/)?.[0] ?? '').length
                );
          setSpokenCharRange({start: ev.charIndex, length: len});
        }
      };

      utter.onend = () => {
        if (runTokenRef.current !== token) return;
        speakSentenceAt(list, index + 1, pageForList, modeForList);
      };

      utter.onerror = (ev) => {
        if (runTokenRef.current !== token) return;
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        setStatus('idle');
        onNotify?.(
          'info',
          'Speech stopped',
          'Check that your device has an offline voice installed.'
        );
      };

      window.speechSynthesis.speak(utter);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [numPages, onJumpToPage, onNotify, stopSpeech, supported]
  );

  const loadAndPlayPage = useCallback(
    async (pageNum: number, autoStart: boolean) => {
      const clamped = Math.max(1, Math.min(numPages, pageNum));
      setSourceMode('page');
      setActivePage(clamped);
      setStatus('loading');
      try {
        const plain = await getPagePlainText(clamped);
        setRawSourceText(plain);
        const parts = splitTextIntoSentences(plain, {
          cleanReading: settingsRef.current.cleanReading,
        });
        setSentences(parts);
        setSentenceIdx(0);
        setSpokenCharRange(null);
        if (parts.length === 0) {
          setStatus('idle');
          onNotify?.(
            'info',
            `No selectable text on page ${clamped}`,
            'Run Offline OCR first if this is a scanned page.'
          );
          return;
        }
        if (autoStart) {
          speakSentenceAt(parts, 0, clamped, 'page');
        } else {
          setStatus('idle');
        }
      } catch {
        setStatus('idle');
        onNotify?.('error', `Could not read text on page ${clamped}`);
      }
    },
    [getPagePlainText, numPages, onNotify, speakSentenceAt]
  );

  // Triggered when user selects text & clicks "Read aloud" in TextSelectionPopup
  useEffect(() => {
    if (!open || !selectedTextQueue || !selectedTextQueue.text.trim()) return;
    setRawSourceText(selectedTextQueue.text);
    const parts = splitTextIntoSentences(selectedTextQueue.text, {
      cleanReading: settingsRef.current.cleanReading,
    });
    onClearSelectedTextQueue?.();
    if (parts.length === 0) return;
    setSourceMode('selection');
    setActivePage(currentPage);
    setSentences(parts);
    setSentenceIdx(0);
    speakSentenceAt(parts, 0, currentPage, 'selection');
  }, [
    open,
    selectedTextQueue,
    currentPage,
    onClearSelectedTextQueue,
    speakSentenceAt,
  ]);

  // Keep synced with current page when idle
  useEffect(() => {
    if (open && status === 'idle' && sourceMode === 'page') {
      setActivePage(currentPage);
    }
  }, [open, currentPage, status, sourceMode]);

  const restartCurrentIfPlaying = useCallback(() => {
    if (status === 'playing' && sentencesRef.current.length > 0) {
      speakSentenceAt(
        sentencesRef.current,
        sentenceIdx,
        activePageRef.current,
        sourceModeRef.current
      );
    }
  }, [sentenceIdx, speakSentenceAt, status]);

  const handlePlayPause = () => {
    if (!supported) {
      onNotify?.('error', 'Browser Speech Synthesis not supported');
      return;
    }
    if (status === 'playing') {
      try {
        window.speechSynthesis.pause();
      } catch {
        // ignore
      }
      setStatus('paused');
      return;
    }
    if (status === 'paused') {
      try {
        window.speechSynthesis.resume();
      } catch {
        speakSentenceAt(
          sentencesRef.current,
          sentenceIdx,
          activePageRef.current,
          sourceModeRef.current
        );
      }
      setStatus('playing');
      return;
    }
    if (sentences.length > 0 && activePage === currentPage && sourceMode === 'page') {
      const idx = sentenceIdx < sentences.length ? sentenceIdx : 0;
      speakSentenceAt(sentences, idx, activePage, 'page');
    } else {
      void loadAndPlayPage(currentPage, true);
    }
  };

  const currentSentence = sentences[sentenceIdx] ?? '';
  const remainingLabel = useMemo(
    () =>
      sentences.length > 0
        ? formatReadAloudRemaining(sentenceIdx, sentences.length, settings.rate)
        : '',
    [sentenceIdx, sentences.length, settings.rate]
  );

  const isVoiceCustomized =
    Math.abs(settings.rate - DEFAULT_READ_ALOUD_SETTINGS.rate) > 0.01 ||
    Math.abs(settings.pitch - DEFAULT_READ_ALOUD_SETTINGS.pitch) > 0.01 ||
    settings.frequencyHz !== DEFAULT_READ_ALOUD_SETTINGS.frequencyHz;

  if (!open) return null;

  return (
    <FloatingPanel
      panelId="read-aloud"
      title={`Read Aloud · p.${activePage}`}
      headerExtra={<Volume2 className="w-3.5 h-3.5 text-[#D93025]" />}
      defaultPosition={{x: 24, y: 120}}
      defaultWidth={352}
      minWidth={290}
      maxWidth={480}
      onClose={() => {
        stopSpeech();
        onClose();
      }}
    >
      <div className="p-2.5 space-y-2.5 text-xs">
        {!supported ? (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <VolumeX className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Your browser does not expose local offline Speech Synthesis. Try Chrome, Edge, Safari, or Firefox on desktop/mobile.
            </span>
          </div>
        ) : (
          <>
            {/* Live Spoken Sentence Teleprompter */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-slate-50/90 dark:bg-[#0F141E] p-2 min-h-[52px] max-h-[84px] overflow-y-auto">
              {status === 'loading' ? (
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                  Extracting text from page {activePage}…
                </p>
              ) : currentSentence ? (
                <p className="text-[11.5px] leading-relaxed text-[#141B29] dark:text-slate-100">
                  {spokenCharRange ? (
                    <>
                      {currentSentence.slice(0, spokenCharRange.start)}
                      <mark className="rounded px-0.5 bg-[#FDE047] text-[#141B29]">
                        {currentSentence.slice(
                          spokenCharRange.start,
                          spokenCharRange.start + spokenCharRange.length
                        )}
                      </mark>
                      {currentSentence.slice(
                        spokenCharRange.start + spokenCharRange.length
                      )}
                    </>
                  ) : (
                    currentSentence
                  )}
                </p>
              ) : (
                <p className="text-[11px] text-[#5A6578] dark:text-slate-400">
                  Press Play to read page {currentPage} aloud offline using your device’s built-in voices.
                </p>
              )}
            </div>

            {/* Progress & Status Row */}
            {sentences.length > 0 && (
              <div className="space-y-1">
                <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-[#D93025] transition-all duration-200"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(((sentenceIdx + 1) / sentences.length) * 100)
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#5A6578] dark:text-slate-400 font-mono">
                  <span>
                    {sourceMode === 'selection'
                      ? 'Selected text'
                      : `Page ${activePage} of ${numPages}`}{' '}
                    · {sentenceIdx + 1}/{sentences.length}
                  </span>
                  <span>{remainingLabel}</span>
                </div>
              </div>
            )}

            {/* Main Transport Controls */}
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const prevP = Math.max(1, activePage - 1);
                    onJumpToPage(prevP);
                    void loadAndPlayPage(prevP, status === 'playing');
                  }}
                  disabled={activePage <= 1}
                  className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#243044] inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Previous page"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sentences.length > 0) {
                      speakSentenceAt(
                        sentences,
                        Math.max(0, sentenceIdx - 1),
                        activePage,
                        sourceMode
                      );
                    }
                  }}
                  disabled={sentences.length === 0 || sentenceIdx <= 0}
                  className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#243044] inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Previous sentence"
                  aria-label="Previous sentence"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handlePlayPause}
                  className="h-8 px-3 rounded-lg bg-[#D93025] hover:bg-[#B9261C] text-white inline-flex items-center gap-1.5 font-medium cursor-pointer"
                  title={status === 'playing' ? 'Pause' : 'Play'}
                  aria-label={status === 'playing' ? 'Pause Read Aloud' : 'Play Read Aloud'}
                >
                  {status === 'playing' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>{status === 'paused' ? 'Resume' : 'Play'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (sentences.length > 0) {
                      speakSentenceAt(
                        sentences,
                        sentenceIdx + 1,
                        activePage,
                        sourceMode
                      );
                    }
                  }}
                  disabled={sentences.length === 0}
                  className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#243044] inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Next sentence"
                  aria-label="Next sentence"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextP = Math.min(numPages, activePage + 1);
                    onJumpToPage(nextP);
                    void loadAndPlayPage(nextP, status === 'playing');
                  }}
                  disabled={activePage >= numPages}
                  className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#243044] inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                  title="Next page"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={stopSpeech}
                  disabled={status === 'idle'}
                  className="w-7 h-7 rounded-lg border border-[#E2E8F0] dark:border-[#243044] inline-flex items-center justify-center text-[#5A6578] dark:text-slate-300 hover:text-[#DC2626] disabled:opacity-40 cursor-pointer"
                  title="Stop"
                  aria-label="Stop Read Aloud"
                >
                  <Square className="w-3 h-3" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowOptions((v) => !v)}
                className={`h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                  showOptions
                    ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025]'
                    : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Voice picker, clean reading & sleep timer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Voice</span>
              </button>
            </div>

            {/* Direct Speed, Pitch & Frequency (Hz) Voice Tuning Sliders */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-slate-50/70 dark:bg-[#0F141E]/80 p-2 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 flex-wrap">
                  {READ_ALOUD_SPEED_PRESETS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        updateSettings({rate: spd});
                        if (status === 'playing') {
                          speakSentenceAt(sentences, sentenceIdx, activePage, sourceMode);
                        }
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer border ${
                        Math.abs(settings.rate - spd) < 0.02
                          ? 'border-[#D93025] bg-[#D93025]/10 text-[#D93025] font-semibold'
                          : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
                {isVoiceCustomized && (
                  <button
                    type="button"
                    onClick={() => {
                      updateSettings({
                        rate: DEFAULT_READ_ALOUD_SETTINGS.rate,
                        pitch: DEFAULT_READ_ALOUD_SETTINGS.pitch,
                        frequencyHz: DEFAULT_READ_ALOUD_SETTINGS.frequencyHz,
                      });
                      if (status === 'playing') {
                        speakSentenceAt(sentences, sentenceIdx, activePage, sourceMode);
                      }
                    }}
                    className="inline-flex items-center gap-0.5 text-[10px] text-[#5A6578] hover:text-[#D93025] cursor-pointer shrink-0"
                    title="Reset Speed, Pitch & Frequency to defaults"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {/* Speed */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                    <span>Speed</span>
                    <span className="font-mono text-[#141B29] dark:text-slate-200">
                      {settings.rate.toFixed(2).replace(/0$/, '')}x
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Speech speed"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={settings.rate}
                    onChange={(e) => updateSettings({rate: Number(e.target.value)})}
                    onPointerUp={restartCurrentIfPlaying}
                    onKeyUp={restartCurrentIfPlaying}
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </div>

                {/* Pitch */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                    <span>Pitch</span>
                    <span className="font-mono text-[#141B29] dark:text-slate-200">
                      {settings.pitch.toFixed(2).replace(/0$/, '')}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Voice pitch"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={settings.pitch}
                    onChange={(e) => updateSettings({pitch: Number(e.target.value)})}
                    onPointerUp={restartCurrentIfPlaying}
                    onKeyUp={restartCurrentIfPlaying}
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </div>

                {/* Frequency (Hz) */}
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                    <span>Freq</span>
                    <span className="font-mono text-[#141B29] dark:text-slate-200">
                      {settings.frequencyHz}Hz
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Voice frequency in Hz"
                    min={90}
                    max={210}
                    step={5}
                    value={settings.frequencyHz}
                    onChange={(e) =>
                      updateSettings({frequencyHz: Number(e.target.value)})
                    }
                    onPointerUp={restartCurrentIfPlaying}
                    onKeyUp={restartCurrentIfPlaying}
                    className="w-full accent-[#D93025] cursor-pointer"
                  />
                </div>
              </div>

              {sourceMode === 'selection' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void loadAndPlayPage(currentPage, true)}
                    className="px-2 py-0.5 rounded text-[10.5px] bg-slate-200/80 dark:bg-slate-800 text-[#141B29] dark:text-slate-200 hover:text-[#D93025] cursor-pointer"
                  >
                    Read full p.{currentPage}
                  </button>
                </div>
              )}
            </div>

            {/* Expandable Voice, Clean Reading, Volume, Sleep Timer & Auto-Advance */}
            {showOptions && (
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#243044] space-y-2">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-medium text-[#5A6578] dark:text-slate-400 block">
                    Local Device Voice ({voices.length} available)
                  </label>
                  <select
                    value={settings.voiceURI}
                    onChange={(e) => {
                      updateSettings({voiceURI: e.target.value});
                      if (status === 'playing') {
                        speakSentenceAt(sentences, sentenceIdx, activePage, sourceMode);
                      }
                    }}
                    className="w-full h-7 px-2 rounded-md border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px] text-[#141B29] dark:text-slate-100 outline-none"
                  >
                    <option value="">Auto (Best local English / Hindi)</option>
                    {voices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang}){v.localService ? ' · Offline' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10.5px] text-[#5A6578] dark:text-slate-400">
                      <span>Volume</span>
                      <span className="font-mono">
                        {Math.round(settings.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Voice volume"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={settings.volume}
                      onChange={(e) =>
                        updateSettings({volume: Number(e.target.value)})
                      }
                      onPointerUp={restartCurrentIfPlaying}
                      className="w-full accent-[#D93025] cursor-pointer"
                    />
                  </div>
                  <div className="space-y-0.5">
                    <label className="text-[10.5px] text-[#5A6578] dark:text-slate-400 flex items-center gap-1">
                      <Timer className="w-3 h-3" />
                      <span>Sleep timer</span>
                    </label>
                    <select
                      value={settings.sleepTimer}
                      onChange={(e) =>
                        updateSettings({
                          sleepTimer: e.target.value as ReadAloudSleepTimer,
                        })
                      }
                      className="w-full h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[10.5px] text-[#141B29] dark:text-slate-100"
                    >
                      <option value="off">Off</option>
                      <option value="page">End of page</option>
                      <option value="10">10 minutes</option>
                      <option value="20">20 minutes</option>
                      <option value="30">30 minutes</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-[#141B29] dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.cleanReading}
                    onChange={(e) => {
                      const nextClean = e.target.checked;
                      updateSettings({cleanReading: nextClean});
                      if (rawSourceText) {
                        const rebuilt = splitTextIntoSentences(rawSourceText, {
                          cleanReading: nextClean,
                        });
                        setSentences(rebuilt);
                        setSentenceIdx(0);
                        if (status === 'playing' && rebuilt.length > 0) {
                          speakSentenceAt(rebuilt, 0, activePage, sourceMode);
                        }
                      }
                    }}
                    className="accent-[#D93025]"
                  />
                  <span>Skip page numbers (&ldquo;page #1&rdquo;), section IDs (&ldquo;1.1&rdquo;) &amp; symbols</span>
                </label>

                <label className="flex items-center gap-2 text-[11px] text-[#141B29] dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoAdvancePage}
                    onChange={(e) =>
                      updateSettings({autoAdvancePage: e.target.checked})
                    }
                    className="accent-[#D93025]"
                  />
                  <span>Auto-advance to next page when finished</span>
                </label>
              </div>
            )}
          </>
        )}
      </div>
    </FloatingPanel>
  );
};
