import {
  AudioLines,
  Brain,
  CloudRain,
  Coffee,
  Eye,
  Flame,
  Focus,
  Headphones,
  LampDesk,
  Play,
  RotateCcw,
  Square,
  Timer,
  Trees,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AMBIENT_CHANNELS,
  AMBIENT_PRESETS,
  extractPreReadOutline,
  getSharedAmbientMixer,
  getTodayPagesReadCount,
  logMindWander,
  playGentleCompletionChime,
  saveFocusToolsSettings,
  summarizeWeeklyMindWanders,
  type AmbientChannelId,
  type FocusOverlayMode,
  type FocusRulerTint,
  type FocusToolsSettings,
} from '../engines/focusToolsEngine';
import {FloatingPanel} from './FloatingPanel';

const CHANNEL_ICONS: Record<AmbientChannelId, React.ComponentType<{className?: string}>> = {
  rain: CloudRain,
  cafe: Coffee,
  white: AudioLines,
  brown: Waves,
  fireplace: Flame,
  forest: Trees,
  library: LampDesk,
};

interface FocusToolsPanelProps {
  open: boolean;
  currentPage: number;
  settings: FocusToolsSettings;
  onUpdateSettings: (next: FocusToolsSettings) => void;
  getPagePlainText?: (pageNumber: number) => Promise<string>;
  onClose: () => void;
}

export const FocusToolsPanel: React.FC<FocusToolsPanelProps> = ({
  open,
  currentPage,
  settings,
  onUpdateSettings,
  getPagePlainText,
  onClose,
}) => {
  const [tab, setTab] = useState<'focus' | 'ambient' | 'mind'>('focus');
  const mixer = useMemo(() => getSharedAmbientMixer(), []);
  const [ambientPlaying, setAmbientPlaying] = useState<boolean>(() =>
    mixer.isPlaying()
  );

  // Two-minute gentle start state
  const [twoMinRunning, setTwoMinRunning] = useState(false);
  const [twoMinRemaining, setTwoMinRemaining] = useState(120);
  const [twoMinDone, setTwoMinDone] = useState(false);
  const twoMinEndAtRef = useRef<number | null>(null);

  // Pre-read headings/terms preview
  const [preReadOutline, setPreReadOutline] = useState<{
    headings: string[];
    keyTerms: string[];
  }>({headings: [], keyTerms: []});

  // Sync live playing status with shared singleton mixer (survives panel close/reopen)
  useEffect(() => {
    setAmbientPlaying(mixer.isPlaying());
    return mixer.subscribe((playing) => {
      setAmbientPlaying(playing);
    });
  }, [mixer]);

  useEffect(() => {
    if (!twoMinRunning) {
      twoMinEndAtRef.current = null;
      return;
    }
    if (twoMinEndAtRef.current === null) {
      twoMinEndAtRef.current = Date.now() + twoMinRemaining * 1000;
    }
    const id = window.setInterval(() => {
      const endAt = twoMinEndAtRef.current ?? Date.now();
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setTwoMinRemaining(left);
      if (left <= 0) {
        twoMinEndAtRef.current = null;
        setTwoMinRunning(false);
        setTwoMinDone(true);
        playGentleCompletionChime();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [twoMinRunning]);

  useEffect(() => {
    if (!open || !settings.preReadMode || !getPagePlainText) return;
    let cancelled = false;
    void getPagePlainText(currentPage)
      .then((txt) => {
        if (!cancelled) setPreReadOutline(extractPreReadOutline(txt));
      })
      .catch(() => {
        if (!cancelled) setPreReadOutline({headings: [], keyTerms: []});
      });
    return () => {
      cancelled = true;
    };
  }, [open, settings.preReadMode, currentPage, getPagePlainText]);

  const patchSettings = (patch: Partial<FocusToolsSettings>) => {
    onUpdateSettings(saveFocusToolsSettings({...settings, ...patch}));
  };

  const applyVolumes = async (
    nextVols: Record<AmbientChannelId, number>,
    autoStart = false
  ) => {
    patchSettings({ambientVolumes: nextVols});
    if (mixer.isPlaying()) {
      for (const ch of AMBIENT_CHANNELS) {
        mixer.setChannelVolume(ch.id, nextVols[ch.id] ?? 0);
      }
    } else if (autoStart) {
      const ok = await mixer.start(nextVols, settings.ambientMasterVolume);
      setAmbientPlaying(ok);
    }
  };

  const toggleAmbient = async () => {
    if (mixer.isPlaying()) {
      mixer.stop();
      setAmbientPlaying(false);
      return;
    }
    // If every slider is at 0%, load the Rainy Study preset so Play never plays silence!
    const hasAudible = AMBIENT_CHANNELS.some(
      (c) => (settings.ambientVolumes[c.id] ?? 0) > 0.01
    );
    const volsToPlay = hasAudible
      ? settings.ambientVolumes
      : {...AMBIENT_PRESETS[0].volumes};
    if (!hasAudible) {
      patchSettings({ambientVolumes: volsToPlay});
    }
    const masterToUse =
      settings.ambientMasterVolume > 0.02 ? settings.ambientMasterVolume : 0.75;
    if (masterToUse !== settings.ambientMasterVolume) {
      patchSettings({ambientMasterVolume: masterToUse});
    }
    const ok = await mixer.start(volsToPlay, masterToUse);
    setAmbientPlaying(ok);
  };

  const handleChannelVolume = (id: AmbientChannelId, val: number) => {
    const nextVols = {...settings.ambientVolumes, [id]: val};
    patchSettings({ambientVolumes: nextVols});
    mixer.setChannelVolume(id, val);
  };

  const handleMasterVolume = (val: number) => {
    patchSettings({ambientMasterVolume: val});
    mixer.setMasterVolume(val);
  };

  const todayPages = getTodayPagesReadCount(settings);
  const weeklyMind = useMemo(
    () => summarizeWeeklyMindWanders(settings.mindWanderLog),
    [settings.mindWanderLog]
  );

  if (!open) return null;

  const mins = String(Math.floor(twoMinRemaining / 60)).padStart(2, '0');
  const secs = String(twoMinRemaining % 60).padStart(2, '0');
  const activeChannelCount = AMBIENT_CHANNELS.filter(
    (c) => (settings.ambientVolumes[c.id] ?? 0) > 0.01
  ).length;

  return (
    <FloatingPanel
      panelId="focus-tools"
      title="Focus Tools"
      headerExtra={<Focus className="w-3.5 h-3.5 text-[#D93025]" />}
      defaultPosition={{x: 28, y: 120}}
      defaultWidth={392}
      minWidth={320}
      maxWidth={500}
      onClose={onClose}
    >
      <div className="p-2.5 space-y-2.5 text-xs">
        {/* Sub-tabs */}
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0F141E]">
          {(
            [
              {id: 'focus', label: 'Ruler & Read', icon: Eye},
              {id: 'ambient', label: ambientPlaying ? 'Ambient · On' : 'Ambient', icon: Headphones},
              {id: 'mind', label: '2-Min & Mind', icon: Brain},
            ] as const
          ).map(({id, label, icon: Icon}) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-7 rounded-md inline-flex items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors ${
                tab === id
                  ? 'bg-white dark:bg-[#1E293B] text-[#0F766E] dark:text-teal-400 shadow-xs'
                  : 'text-[#5A6578] dark:text-slate-400 hover:text-[#141B29] dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* TAB 1: READING RULER, SPOTLIGHT, PRE-READ, DAILY GOAL */}
        {tab === 'focus' && (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold text-[#5A6578] dark:text-slate-400">
                Line Focus Overlay
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    {id: 'off', label: 'Off'},
                    {id: 'ruler', label: 'Ruler'},
                    {id: 'spotlight', label: 'Spotlight'},
                  ] as {id: FocusOverlayMode; label: string}[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patchSettings({overlayMode: opt.id})}
                    className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                      settings.overlayMode === opt.id
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
                        : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {settings.overlayMode !== 'off' && (
              <div className="space-y-2 rounded-lg bg-slate-50 dark:bg-[#0F141E] p-2 border border-[#E2E8F0] dark:border-[#243044]">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5">
                    <div className="flex justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                      <span>Band height</span>
                      <span className="font-mono">{settings.bandHeightPx}px</span>
                    </div>
                    <input
                      type="range"
                      min={40}
                      max={180}
                      step={4}
                      value={settings.bandHeightPx}
                      onChange={(e) =>
                        patchSettings({bandHeightPx: Number(e.target.value)})
                      }
                      className="w-full accent-[#0F766E]"
                    />
                  </div>
                  {settings.overlayMode === 'spotlight' ? (
                    <div className="space-y-0.5">
                      <div className="flex justify-between text-[10px] text-[#5A6578] dark:text-slate-400">
                        <span>Dim strength</span>
                        <span className="font-mono">
                          {Math.round(settings.dimOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={0.8}
                        step={0.05}
                        value={settings.dimOpacity}
                        onChange={(e) =>
                          patchSettings({dimOpacity: Number(e.target.value)})
                        }
                        className="w-full accent-[#0F766E]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                        Ruler tint
                      </div>
                      <div className="flex items-center gap-1 pt-0.5">
                        {(
                          [
                            {id: 'amber', label: 'Warm', swatch: 'bg-amber-300'},
                            {id: 'teal', label: 'Teal', swatch: 'bg-teal-300'},
                            {id: 'slate', label: 'Soft', swatch: 'bg-slate-300'},
                          ] as {id: FocusRulerTint; label: string; swatch: string}[]
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => patchSettings({rulerTint: t.id})}
                            className={`flex-1 py-0.5 rounded border text-[9.5px] inline-flex items-center justify-center gap-1 cursor-pointer ${
                              settings.rulerTint === t.id
                                ? 'border-[#0F766E] bg-white dark:bg-[#1E293B] font-semibold'
                                : 'border-[#E2E8F0] dark:border-[#243044] text-[#5A6578]'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full ${t.swatch}`} />
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="text-[9.5px] text-[#64748B] dark:text-slate-400">
                  Tip: Use Alt + Up/Down to nudge line focus, or uncheck follow below to drag manually.
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-[11px] text-[#141B29] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.followLaserAndTouch}
                  onChange={(e) =>
                    patchSettings({followLaserAndTouch: e.target.checked})
                  }
                  className="accent-[#0F766E]"
                />
                <span>Follow mouse, tap, touch, or laser pointer</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[#141B29] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.sprintDimming}
                  onChange={(e) =>
                    patchSettings({sprintDimming: e.target.checked})
                  }
                  className="accent-[#0F766E]"
                />
                <span>Calm edge dimming during Study Sprints</span>
              </label>
              <label className="flex items-center gap-2 text-[11px] text-[#141B29] dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.preReadMode}
                  onChange={(e) =>
                    patchSettings({preReadMode: e.target.checked})
                  }
                  className="accent-[#0F766E]"
                />
                <span>Pre-read mode (headings &amp; bold terms first)</span>
              </label>
            </div>

            {settings.preReadMode && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-2 space-y-1.5 max-h-36 overflow-y-auto">
                <div className="text-[10.5px] font-semibold text-amber-900 dark:text-amber-200">
                  Page {currentPage} Pre-Read Skim
                </div>
                {preReadOutline.headings.length > 0 ? (
                  <ul className="space-y-0.5 text-[11px] text-[#141B29] dark:text-slate-100 list-disc pl-4">
                    {preReadOutline.headings.map((h, idx) => (
                      <li key={idx}>{h}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                    Headings highlighted in Notebook view; flip off Pre-read when ready for full text.
                  </p>
                )}
                {preReadOutline.keyTerms.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {preReadOutline.keyTerms.map((term) => (
                      <span
                        key={term}
                        className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-[#151C28] border border-amber-200 dark:border-amber-800/50 text-[10px] font-medium"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Quiet Daily Reading Goal Ink Bar */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold text-[#141B29] dark:text-slate-200">
                  Daily reading goal (quiet ink bar)
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={settings.dailyPageGoal}
                    onChange={(e) =>
                      patchSettings({
                        dailyPageGoal: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-12 h-6 px-1.5 rounded border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#0F141E] text-[11px] font-mono text-center"
                    aria-label="Daily page goal"
                  />
                  <span className="text-[10px] text-[#5A6578] dark:text-slate-400">
                    pages
                  </span>
                </div>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((todayPages / Math.max(1, settings.dailyPageGoal)) * 100)
                    )}%`,
                  }}
                  className="h-full bg-[#0F766E] dark:bg-teal-400 transition-all"
                />
              </div>
              <div className="text-[10px] text-[#5A6578] dark:text-slate-400">
                Today: {todayPages} of {settings.dailyPageGoal} pages visited
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: STUDIO STEREO AMBIENT SOUND MIXER (7 CHANNELS + PRESETS) */}
        {tab === 'ambient' && (
          <div className="space-y-2">
            {/* Play/Stop + Mute */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void toggleAmbient()}
                className={`h-8 px-3.5 rounded-lg inline-flex items-center gap-1.5 font-medium cursor-pointer transition-colors ${
                  ambientPlaying
                    ? 'bg-[#D93025] text-white hover:bg-[#b91c1c]'
                    : 'bg-[#0F766E] text-white hover:bg-[#0d625c]'
                }`}
              >
                {ambientPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop Mix{activeChannelCount > 0 ? ` (${activeChannelCount})` : ''}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play Ambient Mix</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  const zeroed = Object.fromEntries(
                    AMBIENT_CHANNELS.map((c) => [c.id, 0])
                  ) as Record<AmbientChannelId, number>;
                  void applyVolumes(zeroed, false);
                }}
                className="h-7 px-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-[10.5px] text-[#5A6578] dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Mute all channels"
              >
                <VolumeX className="w-3 h-3" />
                <span>Mute all</span>
              </button>
            </div>

            {/* One-click Soundscape Presets */}
            <div className="grid grid-cols-2 gap-1">
              {AMBIENT_PRESETS.map((preset) => {
                const isActive = AMBIENT_CHANNELS.every(
                  (c) => Math.abs((settings.ambientVolumes[c.id] ?? 0) - preset.volumes[c.id]) < 0.02
                );
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => void applyVolumes({...preset.volumes}, true)}
                    className={`h-7 px-2 rounded-md border text-[10.5px] font-medium cursor-pointer transition-colors ${
                      isActive
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
                        : 'border-[#E2E8F0] dark:border-[#243044] text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Master Volume */}
            <div className="flex items-center gap-2 rounded-lg bg-slate-50 dark:bg-[#0F141E] border border-[#E2E8F0] dark:border-[#243044] px-2.5 py-1.5">
              <Volume2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span className="text-[10.5px] font-semibold text-[#141B29] dark:text-slate-200 w-12 shrink-0">
                Master
              </span>
              <input
                type="range"
                aria-label="Master ambient volume"
                min={0}
                max={1}
                step={0.05}
                value={settings.ambientMasterVolume}
                onChange={(e) => handleMasterVolume(Number(e.target.value))}
                className="flex-1 accent-[#0F766E] cursor-pointer"
              />
              <span className="w-8 text-right font-mono text-[10px] text-[#5A6578] dark:text-slate-400">
                {Math.round(settings.ambientMasterVolume * 100)}%
              </span>
            </div>

            {/* Individual Channels with distinct icons & full descriptions */}
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {AMBIENT_CHANNELS.map((ch) => {
                const vol = settings.ambientVolumes[ch.id] ?? 0;
                const ChIcon = CHANNEL_ICONS[ch.id];
                const isLit = vol > 0.01 && ambientPlaying;
                return (
                  <div
                    key={ch.id}
                    className={`rounded-lg border px-2.5 py-2 transition-colors ${
                      isLit
                        ? 'border-[#0F766E]/45 bg-[#0F766E]/[0.04]'
                        : 'border-[#E2E8F0] dark:border-[#243044]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <ChIcon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isLit
                              ? 'text-[#0F766E] dark:text-teal-400'
                              : 'text-[#64748B] dark:text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#141B29] dark:text-slate-100 leading-tight">
                            {ch.label}
                          </div>
                          <div className="text-[9.5px] text-[#64748B] dark:text-slate-400 leading-tight">
                            {ch.description}
                          </div>
                        </div>
                      </div>
                      <span className="w-8 text-right font-mono text-[10px] text-[#5A6578] dark:text-slate-400 shrink-0">
                        {Math.round(vol * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label={`${ch.label} volume`}
                      min={0}
                      max={1}
                      step={0.05}
                      value={vol}
                      onChange={(e) =>
                        handleChannelVolume(ch.id, Number(e.target.value))
                      }
                      className="w-full accent-[#0F766E] cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>

            <div className="text-[9.5px] text-[#64748B] dark:text-slate-400 leading-snug">
              Sound keeps playing when you close this panel. Stereo offline audio synthesis — zero downloads or tracking.
            </div>
          </div>
        )}

        {/* TAB 3: TWO-MINUTE START & MIND-WANDER WEEKLY SUMMARY */}
        {tab === 'mind' && (
          <div className="space-y-2.5">
            {/* Two-Minute Start */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] bg-slate-50/80 dark:bg-[#0F141E] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-[#141B29] dark:text-slate-100">
                  <Timer className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Two-Minute Start</span>
                </div>
                <span className="font-mono text-sm font-bold text-[#141B29] dark:text-slate-100">
                  {mins}:{secs}
                </span>
              </div>
              <p className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                {twoMinDone
                  ? 'Two minutes complete. Keep going if it feels easy, or pause guilt-free.'
                  : 'Low-friction start: just read for 2 minutes with a gentle chime at the end.'}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (twoMinRemaining === 0) setTwoMinRemaining(120);
                    setTwoMinDone(false);
                    if (twoMinRunning) {
                      twoMinEndAtRef.current = null;
                      setTwoMinRunning(false);
                    } else {
                      twoMinEndAtRef.current = Date.now() + (twoMinRemaining === 0 ? 120 : twoMinRemaining) * 1000;
                      setTwoMinRunning(true);
                    }
                  }}
                  className="h-7 px-3 rounded-lg bg-[#0F766E] text-white text-[11px] font-medium cursor-pointer"
                >
                  {twoMinRunning ? 'Pause' : twoMinRemaining < 120 && twoMinRemaining > 0 ? 'Resume' : 'Start 2 minutes'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    twoMinEndAtRef.current = null;
                    setTwoMinRunning(false);
                    setTwoMinDone(false);
                    setTwoMinRemaining(120);
                  }}
                  className="h-7 px-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={playGentleCompletionChime}
                  className="h-7 px-2 rounded-lg border border-[#E2E8F0] dark:border-[#243044] text-[#5A6578] dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer ml-auto"
                  title="Preview completion chime"
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Test chime</span>
                </button>
              </div>
            </div>

            {/* Mind-Wander Button & Calm 7-Day Focus Drop Summary */}
            <div className="rounded-lg border border-[#E2E8F0] dark:border-[#243044] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#141B29] dark:text-slate-100">
                  Mind-Wander Check-In
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings(logMindWander(settings, currentPage))
                  }
                  className="h-7 px-2.5 rounded-lg bg-slate-900 dark:bg-slate-200 text-white dark:text-slate-900 text-[11px] font-medium cursor-pointer"
                >
                  Mind wandered — back
                </button>
              </div>

              <div className="text-[10.5px] text-[#5A6578] dark:text-slate-400">
                {weeklyMind.totalThisWeek === 0
                  ? 'Tap whenever you notice drifting off. After a few days you will see when focus naturally dips.'
                  : `${weeklyMind.totalThisWeek} gentle check-in${weeklyMind.totalThisWeek === 1 ? '' : 's'} this week${weeklyMind.peakWindowLabel ? ` · Focus dips most in ${weeklyMind.peakWindowLabel}` : ''}.`}
              </div>

              <div className="grid grid-cols-6 gap-1 pt-1 items-end h-14">
                {weeklyMind.buckets.map((b) => {
                  const pct =
                    weeklyMind.peakCount > 0
                      ? Math.max(8, Math.round((b.count / weeklyMind.peakCount) * 100))
                      : 8;
                  return (
                    <div
                      key={b.label}
                      className="flex flex-col items-center gap-0.5 h-full justify-end"
                      title={`${b.label}: ${b.count}`}
                    >
                      <div
                        style={{height: `${b.count > 0 ? pct : 8}%`}}
                        className={`w-full rounded-t ${
                          b.count > 0
                            ? 'bg-[#0F766E]/80'
                            : 'bg-slate-200 dark:bg-slate-800'
                        }`}
                      />
                      <span className="text-[8.5px] text-[#64748B] dark:text-slate-400 truncate max-w-full">
                        {b.label.split(' ')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
};
