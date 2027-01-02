import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileText,
  Maximize2,
  Minimize2,
  Presentation,
  X,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {CALLOUT_PRESETS, parseInlineRecallTokens} from '../engines/noteBlocksEngine';
import {
  buildRevisionSlidesFromNotebook,
  type RevisionSlide,
} from '../engines/revisionSlidesEngine';
import {formatEquationExpression} from '../engines/insertExtrasEngine';
import type {StudyNotebook} from '../types/document';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';

interface RevisionSlidesModalProps {
  open: boolean;
  notebook: StudyNotebook | null;
  onJumpToPage?: (pageNumber: number) => void;
  onClose: () => void;
}

interface LaserTrailPoint {
  x: number;
  y: number;
  t: number;
}

export const RevisionSlidesModal: React.FC<RevisionSlidesModalProps> = ({
  open,
  notebook,
  onJumpToPage,
  onClose,
}) => {
  const {isFeatureLocked} = useLicense();
  const slides = useMemo<RevisionSlide[]>(
    () => (notebook ? buildRevisionSlidesFromNotebook(notebook) : []),
    [notebook]
  );

  const [currentIdx, setCurrentIdx] = useState(0);
  const [laserOn, setLaserOn] = useState(false);
  const [laserColor, setLaserColor] = useState('#ef4444');
  const [darkTheme, setDarkTheme] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailRef = useRef<LaserTrailPoint[]>([]);
  const cursorRef = useRef<{x: number; y: number; visible: boolean}>({
    x: 0,
    y: 0,
    visible: false,
  });

  useEffect(() => {
    if (open) setCurrentIdx(0);
  }, [open, notebook?.id]);

  const safeIdx = Math.max(0, Math.min(slides.length - 1, currentIdx));
  const slide = slides[safeIdx] ?? null;

  const goPrev = useCallback(() => {
    setCurrentIdx((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIdx((i) => Math.min(slides.length - 1, i + 1));
  }, [slides.length]);

  // Keyboard navigation: Left/Right arrows, Space, Home/End, L for Laser, Esc to close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        goNext();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goPrev();
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        setCurrentIdx(0);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        setCurrentIdx(Math.max(0, slides.length - 1));
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setLaserOn((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, goNext, goPrev, onClose, slides.length]);

  // Ephemeral Laser Pointer animation loop on dedicated slide overlay canvas
  useEffect(() => {
    if (!open || !laserOn) return;
    let rafId = 0;
    const fadeMs = 680;

    const tick = () => {
      const canvas = laserCanvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, rect.width, rect.height);

          const now = performance.now();
          trailRef.current = trailRef.current.filter((pt) => now - pt.t < fadeMs);
          const pts = trailRef.current;

          // Fading luminous trail
          if (pts.length >= 2) {
            for (let i = 1; i < pts.length; i++) {
              const p0 = pts[i - 1];
              const p1 = pts[i];
              const age = (now - p1.t) / fadeMs;
              const alpha = Math.max(0, 1 - age);
              ctx.save();
              ctx.strokeStyle = laserColor;
              ctx.globalAlpha = alpha * 0.78;
              ctx.lineWidth = Math.max(2, 7 * alpha);
              ctx.lineCap = 'round';
              ctx.shadowColor = laserColor;
              ctx.shadowBlur = 12;
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.stroke();
              ctx.restore();
            }
          }

          // Glowing laser dot at pointer
          if (cursorRef.current.visible) {
            const {x, y} = cursorRef.current;
            ctx.save();
            ctx.shadowColor = laserColor;
            ctx.shadowBlur = 18;
            ctx.fillStyle = laserColor;
            ctx.beginPath();
            ctx.arc(x, y, 6.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(x, y, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, laserOn, laserColor]);

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // ignore if iframe restricts fullscreen
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!open || !notebook || !slide) return null;

  if (isFeatureLocked('exam-os')) {
    return (
      <div
        className="fixed inset-0 z-50 flex flex-col bg-[#F8FAFC] dark:bg-[#0F172A] ff-view-fade"
        role="dialog"
        aria-modal="true"
        aria-label="Revision Slides (Pro)"
      >
        <div className="h-12 px-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
          <span className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Revision Slides
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Revision Slides"
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <ProFeatureGateCard featureKey="exam-os" title="One-Click Revision Slides" />
      </div>
    );
  }

  const progressPct =
    slides.length > 1 ? ((safeIdx + 1) / slides.length) * 100 : 100;

  return (
    <div
      ref={containerRef}
      data-revision-slides-modal="true"
      className={`fixed inset-0 z-50 flex flex-col select-none ff-view-fade ${
        darkTheme
          ? 'bg-[#0C111C] text-slate-100'
          : 'bg-[#F8FAFC] text-[#141B29]'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`Revision Slides: ${notebook.title}`}
    >
      {/* Top Distraction-Free Controls Bar */}
      <header
        className={`h-12 px-4 sm:px-6 border-b flex items-center justify-between gap-3 shrink-0 ${
          darkTheme
            ? 'border-slate-800/90 bg-[#101725]/95'
            : 'border-[#E2E8F0] bg-white/95'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Presentation className="w-4 h-4 text-[#D93025] shrink-0" />
          <span
            className="text-sm font-bold tracking-tight truncate"
            style={{fontFamily: 'var(--font-display)'}}
          >
            {notebook.title || 'Revision Slides'}
          </span>
          <span className="hidden sm:inline text-xs opacity-60 font-mono tabular-nums">
            · Slide {safeIdx + 1} / {slides.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Laser Pointer Toggle + Color Dots */}
          <button
            type="button"
            data-slides-laser-toggle="true"
            onClick={() => setLaserOn((v) => !v)}
            className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              laserOn
                ? 'bg-[#D93025] text-white'
                : darkTheme
                  ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                  : 'bg-slate-100 text-[#141B29] hover:bg-slate-200'
            }`}
            title="Toggle Laser Pointer (L)"
            aria-pressed={laserOn}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Laser{laserOn ? ' On' : ''}</span>
          </button>

          {laserOn && (
            <div className="hidden sm:flex items-center gap-1 px-1.5">
              {['#ef4444', '#22c55e', '#38bdf8', '#f59e0b'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setLaserColor(hex)}
                  style={{backgroundColor: hex}}
                  className={`w-4 h-4 rounded-full cursor-pointer border border-white/40 ${
                    laserColor === hex ? 'ring-2 ring-offset-1 ring-white' : ''
                  }`}
                  aria-label={`Laser color ${hex}`}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setDarkTheme((d) => !d)}
            className={`h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              darkTheme
                ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-100 text-[#141B29] hover:bg-slate-200'
            }`}
          >
            {darkTheme ? 'Light' : 'Dark'}
          </button>

          <button
            type="button"
            onClick={() => void toggleBrowserFullscreen()}
            className={`h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              darkTheme
                ? 'hover:bg-slate-800 text-slate-300'
                : 'hover:bg-slate-100 text-slate-600'
            }`}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              darkTheme
                ? 'hover:bg-slate-800 text-slate-300'
                : 'hover:bg-slate-100 text-slate-600'
            }`}
            title="Close slides (Esc)"
            aria-label="Close revision slides"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Slide Stage */}
      <div
        className={`relative flex-1 min-h-0 flex items-center justify-center px-6 sm:px-14 py-8 overflow-y-auto ${
          laserOn ? 'cursor-none' : ''
        }`}
        onPointerMove={(e) => {
          if (!laserOn || !laserCanvasRef.current) return;
          const rect = laserCanvasRef.current.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          cursorRef.current = {x, y, visible: true};
          trailRef.current.push({x, y, t: performance.now()});
          if (trailRef.current.length > 90) {
            trailRef.current.splice(0, trailRef.current.length - 90);
          }
        }}
        onPointerLeave={() => {
          cursorRef.current.visible = false;
        }}
      >
        <article
          data-revision-slide-index={safeIdx}
          className={`w-full max-w-4xl rounded-2xl border p-8 sm:p-12 space-y-6 shadow-xl transition-colors ${
            darkTheme
              ? 'bg-[#141D2E] border-slate-800 text-slate-100'
              : 'bg-white border-[#DCE1EA] text-[#141B29]'
          }`}
        >
          {/* Slide Header */}
          <div className="space-y-2 border-b pb-5 border-current/10">
            {slide.sectionTag && (
              <div className="text-xs font-semibold uppercase tracking-widest text-[#D93025]">
                {slide.sectionTag}
              </div>
            )}
            <h1
              className="text-2xl sm:text-4xl font-bold tracking-tight leading-tight"
              style={{fontFamily: 'var(--font-display)'}}
            >
              {slide.title}
            </h1>
          </div>

          {/* Bullets */}
          {slide.bullets.length > 0 && (
            <ul className="space-y-3 text-base sm:text-xl leading-relaxed">
              {slide.bullets.map((line, i) => {
                const tokens = parseInlineRecallTokens(line);
                return (
                  <li key={i} className="flex items-start gap-3">
                    <span className="mt-2.5 w-2 h-2 rounded-full bg-[#D93025] shrink-0" />
                    <span className="min-w-0 flex-1">
                      {tokens.map((tok, tIdx) => {
                        if (tok.kind === 'bold') {
                          return (
                            <strong key={tIdx} className="font-bold">
                              {tok.text}
                            </strong>
                          );
                        }
                        if (tok.kind === 'highlight') {
                          return (
                            <mark
                              key={tIdx}
                              className="rounded px-1 bg-amber-300/40 text-inherit"
                            >
                              {tok.text}
                            </mark>
                          );
                        }
                        if (tok.kind === 'code') {
                          return (
                            <code
                              key={tIdx}
                              className="font-mono text-[0.88em] px-1.5 py-0.5 rounded bg-black/15"
                            >
                              {tok.text}
                            </code>
                          );
                        }
                        if (tok.kind === 'page-link') {
                          return (
                            <button
                              key={tIdx}
                              type="button"
                              onClick={() => {
                                onJumpToPage?.(tok.pageNumber);
                                onClose();
                              }}
                              className="mx-1 font-mono text-[0.82em] font-semibold text-[#38BDF8] hover:underline cursor-pointer"
                            >
                              {tok.raw}
                            </button>
                          );
                        }
                        if (tok.kind === 'cloze') {
                          return (
                            <span
                              key={tIdx}
                              className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold"
                            >
                              {tok.text}
                            </span>
                          );
                        }
                        if (tok.kind === 'pdf-page-link') {
                          return (
                            <span
                              key={tIdx}
                              className="mx-1 font-mono text-[0.82em] font-semibold text-[#38BDF8]"
                            >
                              {tok.raw}
                            </span>
                          );
                        }
                        if (tok.kind === 'note-link') {
                          return (
                            <span
                              key={tIdx}
                              className="mx-1 font-medium text-[#A78BFA]"
                            >
                              {tok.raw}
                            </span>
                          );
                        }
                        return <React.Fragment key={tIdx}>{tok.text}</React.Fragment>;
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Callouts */}
          {slide.callouts.length > 0 && (
            <div className="space-y-3">
              {slide.callouts.map((c, idx) => {
                const preset = CALLOUT_PRESETS[c.kind];
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-4 space-y-1 ${
                      darkTheme
                        ? 'bg-slate-900/70 border-slate-700'
                        : `${preset.surfaceClass} ${preset.borderClass}`
                    }`}
                  >
                    <div className="text-xs font-bold uppercase tracking-wider text-[#D93025]">
                      {c.title}
                    </div>
                    <p className="text-base sm:text-lg leading-relaxed whitespace-pre-wrap">
                      {c.text}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Equations */}
          {slide.equations.length > 0 && (
            <div className="space-y-2">
              {slide.equations.map((eq, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border px-5 py-4 text-center font-serif italic text-xl sm:text-2xl ${
                    darkTheme
                      ? 'bg-slate-900/80 border-slate-700 text-sky-200'
                      : 'bg-[#F8FAFC] border-[#DCE1EA] text-[#141B29]'
                  }`}
                >
                  {formatEquationExpression(eq)}
                </div>
              ))}
            </div>
          )}

          {/* Code Snippets */}
          {slide.codeSnippets.length > 0 && (
            <div className="space-y-3">
              {slide.codeSnippets.map((snippet, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-700 bg-[#0B1120] text-slate-100 overflow-hidden"
                >
                  <div className="px-3.5 py-1.5 border-b border-slate-800 text-[11px] font-mono text-slate-400 flex items-center justify-between">
                    <span>{snippet.filename || snippet.language}</span>
                    <span>{snippet.language}</span>
                  </div>
                  <pre className="p-4 text-sm font-mono overflow-x-auto leading-relaxed">
                    {snippet.code}
                  </pre>
                </div>
              ))}
            </div>
          )}

          {/* Images */}
          {slide.images.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {slide.images.map((im, idx) => (
                <figure key={idx} className="space-y-1.5 text-center">
                  <img
                    src={im.dataUrl}
                    alt={im.caption || 'Slide figure'}
                    className="max-h-64 mx-auto rounded-lg object-contain border border-current/10"
                  />
                  {im.caption && (
                    <figcaption className="text-xs opacity-70 italic">
                      {im.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}

          {/* Source PDF Page Jump Links */}
          {slide.pageRefs.length > 0 && onJumpToPage && (
            <div className="pt-4 border-t border-current/10 flex flex-wrap items-center gap-2 text-xs opacity-80">
              <FileText className="w-3.5 h-3.5 text-[#D93025]" />
              <span>Jump to PDF:</span>
              {slide.pageRefs.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    onJumpToPage(p);
                    onClose();
                  }}
                  className="font-mono font-semibold text-[#D93025] hover:underline cursor-pointer"
                >
                  p.{p}
                </button>
              ))}
            </div>
          )}
        </article>

        {/* Ephemeral Laser Pointer Canvas Overlay */}
        {laserOn && (
          <canvas
            ref={laserCanvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full z-30"
          />
        )}
      </div>

      {/* Bottom Slide Progress & Navigation Footer */}
      <footer
        className={`shrink-0 border-t px-4 sm:px-6 py-2.5 space-y-2 ${
          darkTheme
            ? 'border-slate-800/90 bg-[#101725]/95'
            : 'border-[#E2E8F0] bg-white/95'
        }`}
      >
        <div className="h-1 w-full rounded-full bg-current/10 overflow-hidden">
          <div
            className="h-full bg-[#D93025] transition-all duration-200"
            style={{width: `${progressPct}%`}}
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="opacity-65 hidden sm:block">
            Arrow keys or Space to navigate · L for Laser Pointer · Esc to exit
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={goPrev}
              className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer ${
                darkTheme
                  ? 'border-slate-700 hover:bg-slate-800'
                  : 'border-[#DCE1EA] hover:bg-slate-100'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>
            <span className="font-mono tabular-nums px-2 font-semibold">
              {safeIdx + 1} / {slides.length}
            </span>
            <button
              type="button"
              disabled={safeIdx >= slides.length - 1}
              onClick={goNext}
              className="h-8 px-3 rounded-lg bg-[#D93025] hover:bg-[#B9261C] disabled:opacity-35 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
