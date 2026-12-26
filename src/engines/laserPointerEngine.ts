import type {LaserPointerMode, LaserPointerSettings} from '../types/document';
import {sanitizeHexColor} from '../utils/notebookTheme';

const LASER_SETTINGS_KEY = 'folioforge_laser_settings_v5';

export const LASER_COLOR_PRESETS: Array<{name: string; hex: string}> = [
  {name: 'Electric Blue', hex: '#2997FF'},
  {name: 'Cyan', hex: '#06B6D4'},
  {name: 'Crimson', hex: '#EF4444'},
  {name: 'Rose', hex: '#F43F5E'},
  {name: 'Violet', hex: '#8B5CF6'},
  {name: 'Emerald', hex: '#10B981'},
  {name: 'Amber', hex: '#F59E0B'},
  {name: 'White', hex: '#FFFFFF'},
];

export const LASER_SIZE_PRESETS: Array<{
  id: 'thin' | 'medium' | 'thick';
  label: string;
  radius: number;
}> = [
  {id: 'thin', label: 'Fine', radius: 5},
  {id: 'medium', label: 'Medium', radius: 8},
  {id: 'thick', label: 'Bold', radius: 12},
];

export const DEFAULT_LASER_SETTINGS: LaserPointerSettings = {
  mode: 'trail',
  color: '#2997FF',
  radius: 8,
  glow: 14,
  opacity: 1,
  fadeTimeMs: 700,
};

/** Duration the laser stays completely solid after the last pen lift before CSS fading. */
export const LASER_HOLD_BEFORE_FADE_MS = 500;

/** Duration of the whole-canvas CSS opacity fade (1 -> 0) before clearing. */
export const LASER_CSS_FADE_MS = 700;

/** Max pixel spacing between consecutive points before linear interpolation. */
export const LASER_INTERP_STEP_PX = 3;

/**
 * Upward offset (CSS px) applied ONLY for finger touch (`pointerType === 'touch'`)
 * in dot/reading-line modes so the pointer stays visible above the fingertip.
 * Strictly 0 for mouse, stylus (`pen`), and trail drawing.
 */
export const TOUCH_LASER_OFFSET_Y_PX = 36;

export function resolveLaserPointerPosition(
  rawX: number,
  rawY: number,
  pointerType: string | null | undefined,
  viewportHeight: number,
  mode?: LaserPointerMode
): {x: number; y: number} {
  const safeH = Math.max(1, viewportHeight);
  if (pointerType === 'touch' && mode !== 'trail') {
    const offsetY = Math.max(6, Math.min(safeH - 4, rawY - TOUCH_LASER_OFFSET_Y_PX));
    return {x: rawX, y: offsetY};
  }
  return {
    x: rawX,
    y: Math.max(0, Math.min(safeH, rawY)),
  };
}

export interface LaserTrailPoint {
  x: number;
  y: number;
  strokeId: number;
}

export interface LaserStroke {
  id: number;
  points: LaserTrailPoint[];
}

export interface LaserRenderState {
  settings: LaserPointerSettings;
  cursor: {x: number; y: number; active: boolean} | null;
  strokes: LaserStroke[];
  dpr: number;
}

const VALID_MODES: LaserPointerMode[] = ['dot', 'trail', 'reading-line'];

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function sanitizeLaserSettings(
  raw?: Partial<LaserPointerSettings> | null
): LaserPointerSettings {
  const src = raw ?? {};
  const mode: LaserPointerMode = VALID_MODES.includes(
    src.mode as LaserPointerMode
  )
    ? (src.mode as LaserPointerMode)
    : DEFAULT_LASER_SETTINGS.mode;

  return {
    mode,
    color: sanitizeHexColor(src.color, DEFAULT_LASER_SETTINGS.color),
    radius: Math.round(clampNum(src.radius, 3, 28, DEFAULT_LASER_SETTINGS.radius)),
    glow: Math.round(clampNum(src.glow, 0, 40, DEFAULT_LASER_SETTINGS.glow)),
    opacity: Number(
      clampNum(src.opacity, 0.2, 1, DEFAULT_LASER_SETTINGS.opacity).toFixed(2)
    ),
    fadeTimeMs: Math.round(
      clampNum(src.fadeTimeMs, 300, 2500, DEFAULT_LASER_SETTINGS.fadeTimeMs)
    ),
  };
}

function getStorage(): Storage | undefined {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined') {
      return (globalThis as {localStorage?: Storage}).localStorage;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function loadLaserSettings(): LaserPointerSettings {
  try {
    const raw = getStorage()?.getItem(LASER_SETTINGS_KEY);
    if (!raw) return {...DEFAULT_LASER_SETTINGS};
    return sanitizeLaserSettings(JSON.parse(raw) as Partial<LaserPointerSettings>);
  } catch {
    return {...DEFAULT_LASER_SETTINGS};
  }
}

export function saveLaserSettings(settings: LaserPointerSettings): void {
  try {
    getStorage()?.setItem(
      LASER_SETTINGS_KEY,
      JSON.stringify(sanitizeLaserSettings(settings))
    );
  } catch {
    // Ignore private-browsing / quota errors
  }
}

export function hexToRgbTuple(hex: string): {r: number; g: number; b: number} {
  const clean = sanitizeHexColor(hex, '#2997FF').replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const {r, g, b} = hexToRgbTuple(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

/**
 * Interpolates intermediate points between `prev` and `next` whenever spacing
 * exceeds `stepPx` (default `3px`) so fast stylus sweeps never break into dots.
 */
export function interpolateLaserSegment(
  prev: LaserTrailPoint,
  next: LaserTrailPoint,
  stepPx = LASER_INTERP_STEP_PX
): LaserTrailPoint[] {
  const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
  if (dist <= stepPx || !Number.isFinite(dist)) {
    return [next];
  }
  const steps = Math.min(48, Math.ceil(dist / stepPx));
  const out: LaserTrailPoint[] = [];
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    out.push({
      x: prev.x + (next.x - prev.x) * f,
      y: prev.y + (next.y - prev.y) * f,
      strokeId: next.strokeId,
    });
  }
  return out;
}

/**
 * Computes the vertical reading-line bar geometry centered at `cursorY`.
 */
export function computeReadingLineBand(
  cursorY: number,
  viewportHeight: number,
  radius: number
): {top: number; height: number; centerY: number} {
  const height = Math.max(16, Math.min(72, Math.round(radius * 2.6)));
  const clampedCenter = Math.max(0, Math.min(viewportHeight, cursorY));
  const top = Math.max(0, Math.min(viewportHeight - height, clampedCenter - height / 2));
  return {
    top,
    height,
    centerY: top + height / 2,
  };
}

/**
 * Traces ONE smooth continuous path through midpoints using `quadraticCurveTo`,
 * ready to be painted with a single `ctx.stroke()` call.
 */
function traceSmoothStrokePath(
  ctx: CanvasRenderingContext2D,
  pts: LaserTrailPoint[]
): void {
  const n = pts.length;
  if (n === 0) return;

  ctx.beginPath();
  if (n === 1) {
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[0].x + 0.01, pts[0].y);
    return;
  }

  ctx.moveTo(pts[0].x, pts[0].y);
  if (n === 2) {
    ctx.lineTo(pts[1].x, pts[1].y);
    return;
  }

  for (let i = 1; i < n - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
}

/**
 * NoteIn-style laser renderer:
 * - Constant width `W = selected thickness`
 * - One smooth `quadraticCurveTo` path per stroke (`stroke()` called once per pass)
 * - Round caps & round joins
 * - Pass 1 (ALL strokes): `strokeStyle = laserColor`, `lineWidth = W`,
 *   `shadowColor = laserColor`, `shadowBlur = 0.8 * W * dpr`
 * - Pass 2 (ALL strokes): `strokeStyle = '#EBF6FF'`, `lineWidth = 0.8 * W`,
 *   `shadowBlur = 0`
 * - Full opacity (no `globalAlpha`). Fading is handled cleanly on the whole canvas via CSS opacity.
 */
export function renderLaserFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: LaserRenderState
): void {
  ctx.clearRect(0, 0, width, height);
  const {settings, cursor, strokes, dpr} = state;
  const {mode, color, radius} = settings;
  const W = Math.max(2, radius);
  const safeDpr = Math.max(0.5, dpr || 1);

  if (mode === 'reading-line') {
    if (!cursor) return;
    const band = computeReadingLineBand(cursor.y, height, W);
    ctx.save();
    ctx.fillStyle = hexToRgba(color, 0.24);
    ctx.fillRect(0, band.top, width, band.height);
    ctx.fillStyle = color;
    ctx.fillRect(0, band.top, width, 2);
    ctx.fillRect(0, band.top + band.height - 2, width, 2);
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, Math.max(3, W * 0.5), 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, Math.max(2, W * 0.32), 0, Math.PI * 2);
    ctx.fillStyle = '#EBF6FF';
    ctx.fill();
    ctx.restore();
    return;
  }

  if (mode === 'trail' && strokes.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pass 1: Colored glowing layer for ALL strokes (single stroke() call per stroke)
    ctx.strokeStyle = color;
    ctx.lineWidth = W;
    ctx.shadowColor = color;
    ctx.shadowBlur = 0.8 * W * safeDpr;
    for (let i = 0; i < strokes.length; i++) {
      const pts = strokes[i].points;
      if (pts.length === 0) continue;
      traceSmoothStrokePath(ctx, pts);
      ctx.stroke();
    }

    // Pass 2: Bright luminous core for ALL strokes (no shadow)
    ctx.strokeStyle = '#EBF6FF';
    ctx.lineWidth = 0.8 * W;
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    for (let i = 0; i < strokes.length; i++) {
      const pts = strokes[i].points;
      if (pts.length === 0) continue;
      traceSmoothStrokePath(ctx, pts);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Live optical dot when hovering/pointing in dot mode or actively drawing
  if (cursor && (mode === 'dot' || cursor.active)) {
    const dotR = W * 0.5;
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 0.8 * W * safeDpr;
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, dotR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#EBF6FF';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, dotR * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
