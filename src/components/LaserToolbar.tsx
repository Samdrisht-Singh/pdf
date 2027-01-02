import {
  AlignJustify,
  CircleDot,
  Power,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  LASER_COLOR_PRESETS,
  LASER_SIZE_PRESETS,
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
  icon: typeof CircleDot;
  title: string;
}> = [
  {
    id: 'trail',
    label: 'Laser',
    icon: Sparkles,
    title: 'NoteIn-style glowing neon trail that smoothly fades away',
  },
  {
    id: 'dot',
    label: 'Dot',
    icon: CircleDot,
    title: 'Precision glowing laser dot pointer',
  },
  {
    id: 'reading-line',
    label: 'Line',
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setCustomiseOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [customiseOpen]);

  return (
    <div
      ref={rootRef}
      data-laser-toolbar="true"
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed top-[88px] md:top-[100px] left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-16px)] flex flex-col items-center gap-2 select-none"
      role="region"
      aria-label="Laser Pointer Controls"
    >
      {/* NoteIn-style sleek horizontal laser strip */}
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#1E2025]/95 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-[0_8px_28px_rgba(0,0,0,0.22)] overflow-x-auto no-scrollbar max-w-full ff-popover-enter">
        {/* Mode toggles */}
        <div
          className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-black/35 shrink-0"
          role="group"
          aria-label="Laser pointer mode"
        >
          {MODE_OPTIONS.map(({id, label, icon: Icon, title}) => {
            const active = settings.mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onPatchSettings({mode: id})}
                title={title}
                aria-label={label}
                aria-pressed={active}
                className={`min-h-[34px] px-2 rounded-md inline-flex items-center gap-1 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-[#475569] dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* Inline NoteIn color swatch strip */}
        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Laser colours">
          {LASER_COLOR_PRESETS.slice(0, 7).map((preset) => {
            const selected =
              settings.color.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.hex}
                type="button"
                onClick={() => onPatchSettings({color: preset.hex})}
                title={preset.name}
                aria-label={`Laser colour ${preset.name}`}
                className={`w-6 h-6 rounded-sm inline-flex items-center justify-center transition-transform cursor-pointer shrink-0 ${
                  selected
                    ? 'ring-2 ring-offset-1 ring-[#3B82F6] dark:ring-offset-[#1E2025] scale-105'
                    : 'hover:scale-110'
                }`}
                style={{backgroundColor: preset.hex}}
              />
            );
          })}
          <label
            className="w-6 h-6 rounded-sm border border-dashed border-slate-400 dark:border-white/30 flex items-center justify-center cursor-pointer overflow-hidden shrink-0"
            title="Custom laser colour"
            aria-label="Custom laser colour"
          >
            <input
              type="color"
              value={settings.color}
              onChange={(e) => onPatchSettings({color: e.target.value})}
              className="w-8 h-8 -m-1 cursor-pointer border-0 bg-transparent"
            />
          </label>
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* 3 Quick Thickness Dots (NoteIn signature) */}
        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Laser thickness">
          {LASER_SIZE_PRESETS.map((preset) => {
            const isClosest =
              Math.abs(settings.radius - preset.radius) <= 1.5;
            const dotSize = preset.id === 'thin' ? 4 : preset.id === 'medium' ? 7 : 11;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onPatchSettings({radius: preset.radius})}
                title={`${preset.label} (${preset.radius}px)`}
                aria-label={`${preset.label} laser size`}
                aria-pressed={isClosest}
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                  isClosest
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15'
                    : 'border-[#CBD5E1] dark:border-white/20 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <span
                  className="rounded-full"
                  style={{
                    width: dotSize,
                    height: dotSize,
                    backgroundColor: settings.color,
                    boxShadow: `0 0 6px ${settings.color}`,
                  }}
                />
              </button>
            );
          })}
        </div>

        <div className="h-5 w-px bg-[#E2E8F0] dark:bg-white/12 shrink-0" />

        {/* Fine-tune settings toggle */}
        <button
          type="button"
          onClick={() => setCustomiseOpen((v) => !v)}
          aria-expanded={customiseOpen}
          aria-label="Adjust laser settings"
          title="Fine-tune glow, fade time, size & opacity"
          className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
            customiseOpen
              ? 'bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]'
              : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        {/* Turn off laser */}
        <button
          type="button"
          onClick={onTurnOffLaser ?? onClose}
          title="Turn off laser pointer (L)"
          aria-label="Turn off laser pointer"
          className="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-[11px] font-semibold text-[#DC2626] dark:text-[#F87171] hover:bg-red-500/10 cursor-pointer shrink-0 whitespace-nowrap"
        >
          {onTurnOffLaser ? <Power className="w-3.5 h-3.5" /> : <X className="w-4 h-4" />}
          <span className="hidden sm:inline">Off</span>
        </button>
      </div>

      {/* Expandable fine-tune popover */}
      {customiseOpen && (
        <div className="w-[300px] max-w-[calc(100vw-24px)] rounded-xl bg-white/98 dark:bg-[#1A1C22]/98 backdrop-blur-md border border-[#E2E8F0] dark:border-white/12 shadow-2xl p-3.5 space-y-3 text-xs text-[#141B29] dark:text-slate-100 ff-popover-enter">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[12.5px]">Laser Adjustments</span>
            <button
              type="button"
              onClick={onResetSettings}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#5A6578] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">
                  {settings.mode === 'reading-line' ? 'Bar thickness' : 'Beam thickness'}
                </span>
                <span className="font-mono tabular-nums font-medium">{settings.radius}px</span>
              </div>
              <input
                type="range"
                min={3}
                max={24}
                step={1}
                value={settings.radius}
                onChange={(e) => onPatchSettings({radius: Number(e.target.value)})}
                className="w-full accent-[#3B82F6] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">Neon glow</span>
                <span className="font-mono tabular-nums font-medium">{settings.glow}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={2}
                value={settings.glow}
                onChange={(e) => onPatchSettings({glow: Number(e.target.value)})}
                className="w-full accent-[#3B82F6] cursor-pointer"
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
                min={25}
                max={100}
                step={5}
                value={Math.round(settings.opacity * 100)}
                onChange={(e) => onPatchSettings({opacity: Number(e.target.value) / 100})}
                className="w-full accent-[#3B82F6] cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6578] dark:text-slate-400">Fade duration</span>
                <span className="font-mono tabular-nums font-medium">
                  {(settings.fadeTimeMs / 1000).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                min={350}
                max={3500}
                step={50}
                value={settings.fadeTimeMs}
                onChange={(e) => onPatchSettings({fadeTimeMs: Number(e.target.value)})}
                className="w-full accent-[#3B82F6] cursor-pointer"
              />
            </label>
          </div>

          <p className="text-[11px] text-[#64748B] dark:text-slate-400 pt-1 border-t border-[#E2E8F0] dark:border-white/10">
            Temporary glowing beam · never saved into your PDF. Press L to toggle.
          </p>
        </div>
      )}
    </div>
  );
};