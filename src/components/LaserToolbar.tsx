import {FloatingPanel} from './FloatingPanel';
import {
  AlignJustify,
  CircleDot,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  DEFAULT_LASER_SETTINGS,
  LASER_COLOR_PRESETS,
} from '../engines/laserPointerEngine';
import type {LaserPointerMode, LaserPointerSettings} from '../types/document';

interface LaserToolbarProps {
  settings: LaserPointerSettings;
  onPatchSettings: (patch: Partial<LaserPointerSettings>) => void;
  onResetSettings: () => void;
  onClose: () => void;
  onTurnOffLaser?: () => void;
}

const MODE_OPTIONS: Array<{
  id: LaserPointerMode;
  label: string;
  shortLabel: string;
  icon: typeof CircleDot;
  title: string;
}> = [
  {
    id: 'dot',
    label: 'Dot',
    shortLabel: 'Dot',
    icon: CircleDot,
    title: 'Laser dot pointer (mouse, finger, or stylus)',
  },
  {
    id: 'trail',
    label: 'Fading trail',
    shortLabel: 'Trail',
    icon: Sparkles,
    title: 'Press & drag for a glowing fading trail',
  },
  {
    id: 'reading-line',
    label: 'Reading line',
    shortLabel: 'Line',
    icon: AlignJustify,
    title: 'Horizontal reading-line guide bar',
  },
];

export const LaserToolbar: React.FC<LaserToolbarProps> = ({
  settings,
  onPatchSettings,
  onResetSettings,
  onClose,
  onTurnOffLaser,
}) => {
  const [customiseOpen, setCustomiseOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!customiseOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setCustomiseOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [customiseOpen]);

  return (
    <FloatingPanel
      panelId="laser-settings"
      title="Laser Pointer"
      defaultWidth={340}
      defaultHeight={customiseOpen ? 390 : 108}
      defaultPosition={{x: 24, y: 128}}
      onClose={onClose}
      headerExtra={
        onTurnOffLaser ? (
          <button
            type="button"
            onClick={onTurnOffLaser}
            className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-[#D93025] hover:bg-[#D93025]/10 cursor-pointer"
            title="Turn off laser pointer"
          >
            Off
          </button>
        ) : undefined
      }
    >
    <div
      ref={rootRef}
      data-laser-toolbar="true"
      className="p-2 flex flex-col items-center gap-2 select-none"
      role="region"
      aria-label="Laser Pointer Controls"
    >
      {/* Compact Customise Popover */}
      {customiseOpen && (
        <div className="w-[310px] sm:w-[340px] rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-xl p-4 space-y-3.5 text-xs text-[#141B29] dark:text-slate-100">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[13px]">Laser pointer settings</span>
            <button
              type="button"
              onClick={onResetSettings}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#141B29] dark:hover:text-slate-100 transition-colors cursor-pointer"
              title="Reset laser settings to defaults"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Colour swatches + custom picker */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#5A6578] dark:text-slate-400">
              <span>Colour</span>
              <span className="font-mono uppercase">{settings.color}</span>
            </div>
            <div className="flex items-center gap-2">
              {LASER_COLOR_PRESETS.map((preset) => {
                const selected =
                  settings.color.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => onPatchSettings({color: preset.hex})}
                    title={preset.name}
                    aria-label={`Laser colour ${preset.name}`}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                      selected
                        ? 'ring-2 ring-offset-2 ring-[#D93025] dark:ring-offset-[#151C28] scale-105'
                        : 'hover:scale-105'
                    }`}
                    style={{backgroundColor: preset.hex}}
                  />
                );
              })}
              <label
                className="w-7 h-7 rounded-full border border-[#DDE2EA] dark:border-[#2C3A52] flex items-center justify-center cursor-pointer overflow-hidden shrink-0"
                title="Custom colour"
                aria-label="Custom laser colour"
              >
                <input
                  type="color"
                  value={settings.color}
                  onChange={(e) => onPatchSettings({color: e.target.value})}
                  className="w-9 h-9 -m-1 cursor-pointer border-0 bg-transparent"
                />
              </label>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-2.5">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">
                  {settings.mode === 'reading-line' ? 'Bar thickness' : 'Radius'}
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {settings.radius}px
                </span>
              </div>
              <input
                type="range"
                min={4}
                max={28}
                step={1}
                value={settings.radius}
                onChange={(e) =>
                  onPatchSettings({radius: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">Glow</span>
                <span className="font-mono tabular-nums font-medium">
                  {settings.glow}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={settings.glow}
                onChange={(e) =>
                  onPatchSettings({glow: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">Opacity</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={5}
                value={Math.round(settings.opacity * 100)}
                onChange={(e) =>
                  onPatchSettings({opacity: Number(e.target.value) / 100})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">
                  Trail fade time
                </span>
                <span className="font-mono tabular-nums font-medium">
                  {(settings.fadeTimeMs / 1000).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={250}
                max={3000}
                step={50}
                value={settings.fadeTimeMs}
                onChange={(e) =>
                  onPatchSettings({fadeTimeMs: Number(e.target.value)})
                }
                className="w-full accent-[#D93025] cursor-pointer"
              />
            </label>
          </div>

          <p className="text-[11px] text-[#5A6578] dark:text-slate-400 pt-1 border-t border-[#E2E8F0] dark:border-[#243044]">
            Visual guide only · never saved into your PDF. Press L to toggle.
          </p>
        </div>
      )}

      {/* Compact Main Floating Control Bar */}
      <div className="flex items-center gap-1 px-2 py-1.5 rounded-2xl bg-white/95 dark:bg-[#151C28]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-[#243044] shadow-lg">
        {/* Segmented Mode Selector */}
        <div
          className="flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80"
          role="group"
          aria-label="Laser pointer mode"
        >
          {MODE_OPTIONS.map(({id, label, shortLabel, icon: Icon, title}) => {
            const active = settings.mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onPatchSettings({mode: id})}
                title={title}
                aria-pressed={active}
                className={`min-h-[38px] px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#D93025] text-white shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#141B29] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-[#243044] mx-0.5 shrink-0" />

        {/* Colour swatch + Customise trigger */}
        <button
          type="button"
          onClick={() => setCustomiseOpen((v) => !v)}
          aria-expanded={customiseOpen}
          title="Customise laser colour, radius, glow, opacity & fade time"
          className={`min-h-[38px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            customiseOpen
              ? 'bg-[#D93025]/10 text-[#D93025]'
              : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span
            className="w-3.5 h-3.5 rounded-full border border-black/15 dark:border-white/25 shrink-0"
            style={{
              backgroundColor: settings.color || DEFAULT_LASER_SETTINGS.color,
            }}
          />
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Customise</span>
        </button>

        {/* Quiet shortcut cue (unboxed, zero-pill) */}
        <span className="hidden md:inline-block px-1.5 text-[11px] text-[#64748B] dark:text-slate-400 font-mono whitespace-nowrap">
          L
        </span>

        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          title="Turn off Laser Pointer (L or Esc)"
          aria-label="Turn off Laser Pointer"
          className="min-h-[38px] min-w-[38px] rounded-xl inline-flex items-center justify-center text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#141B29] dark:hover:text-white transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
    </FloatingPanel>
  );
};