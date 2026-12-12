import type {LaserPointerMode, LaserPointerSettings} from '../types/document';
import {sanitizeHexColor} from '../utils/notebookTheme';

const LASER_SETTINGS_KEY = 'folioforge_laser_settings_v1';

export const LASER_COLOR_PRESETS: Array<{name: string; hex: string}> = [
  {name: 'Crimson', hex: '#d93025'},
  {name: 'Emerald', hex: '#10b981'},
  {name: 'Cobalt', hex: '#2563eb'},
  {name: 'Amber', hex: '#f59e0b'},
  {name: 'Violet', hex: '#8b5cf6'},
  {name: 'Cyan', hex: '#06b6d4'},
];

export const DEFAULT_LASER_SETTINGS: LaserPointerSettings = {
  mode: 'dot',
  color: '#d93025',
  radius: 10,
  glow: 16,
  opacity: 0.88,
  fadeTimeMs: 900,
};

export interface LaserTrailPoint {
  x: number;
  y: number;
  t: number;
  strokeId: number;
}

export interface LaserRenderState {
  settings: LaserPointerSettings;
  cursor: {x: number; y: number; active: boolean} | null;
  trail: LaserTrailPoint[];
  nowMs: number;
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
    radius: Math.round(clampNum(src.radius, 4, 28, DEFAULT_LASER_SETTINGS.radius)),
    glow: Math.round(clampNum(src.glow, 0, 40, DEFAULT_LASER_SETTINGS.glow)),
    opacity: Number(
      clampNum(src.opacity, 0.2, 1, DEFAULT_LASER_SETTINGS.opacity).toFixed(2)
    ),
    fadeTimeMs: Math.round(
      clampNum(src.fadeTimeMs, 250, 3000, DEFAULT_LASER_SETTINGS.fadeTimeMs)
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
  const clean = sanitizeHexColor(hex, '#d93025').replace('#', '');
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
 * Removes trail points older than `fadeTimeMs` so expired trails never linger.
 */
export function pruneLaserTrail(
  points: LaserTrailPoint[],
  nowMs: number,
  fadeTimeMs: number
): LaserTrailPoint[] {
  const safeFade = Math.max(100, fadeTimeMs);
  const cutoff = nowMs - safeFade;
  let firstValid = 0;
  while (firstValid < points.length && points[firstValid].t < cutoff) {
    firstValid++;
  }
  return firstValid === 0 ? points : points.slice(firstValid);
}

/**
 * Computes smooth cubic fade-out alpha for a trail point of age `ageMs`.
 */
export function computeTrailPointAlpha(
  ageMs: number,
  fadeTimeMs: number,
  baseOpacity: number
): number {
  if (ageMs <= 0) return Math.max(0, Math.min(1, baseOpacity));
  if (ageMs >= fadeTimeMs) return 0;
  const remaining = 1 - ageMs / fadeTimeMs;
  // Gentle quadratic-cubic ease so the tip stays vivid and the tail dissolves smoothly
  return Math.max(0, Math.min(1, baseOpacity * remaining * remaining));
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
 * Renders one ephemeral laser pointer frame onto a 2D Canvas.
 * Purely visual overlay — never touches or mutates any PDF/document data.
 */
export function renderLaserFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: LaserRenderState
): void {
  ctx.clearRect(0, 0, width, height);
  const {settings, cursor, trail, nowMs} = state;
  const {mode, color, radius, glow, opacity, fadeTimeMs} = settings;

  if (mode === 'reading-line') {
    if (!cursor) return;
    const band = computeReadingLineBand(cursor.y, height, radius);

    ctx.save();
    // Soft luminous halo above & below reading bar when glow > 0
    if (glow > 0) {
      ctx.shadowColor = hexToRgba(color, opacity * 0.65);
      ctx.shadowBlur = glow;
    }

    // Translucent reading highlight bar spanning the reading viewport
    const barAlpha = Math.min(0.42, opacity * 0.28);
    ctx.fillStyle = hexToRgba(color, barAlpha);
    ctx.fillRect(0, band.top, width, band.height);

    // Crisp top & bottom guide hairlines
    ctx.shadowBlur = 0;
    const edgeAlpha = Math.min(0.85, opacity * 0.68);
    ctx.fillStyle = hexToRgba(color, edgeAlpha);
    ctx.fillRect(0, band.top, width, 1.5);
    ctx.fillRect(0, band.top + band.height - 1.5, width, 1.5);

    // Subtle word-tracking dot along the reading bar
    const indicatorR = Math.max(3, Math.min(7, radius * 0.42));
    if (glow > 0) {
      ctx.shadowColor = hexToRgba(color, opacity * 0.85);
      ctx.shadowBlur = Math.max(4, glow * 0.55);
    }
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, indicatorR, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, Math.min(1, opacity));
    ctx.fill();

    // Hot white center pinpoint
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, indicatorR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(opacity * 0.85).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Fading trail mode: draw tapered glowing ribbon segments first
  if (mode === 'trail' && trail.length >= 2) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      if (p0.strokeId !== p1.strokeId) continue;

      const ageMs = nowMs - p1.t;
      const segAlpha = computeTrailPointAlpha(ageMs, fadeTimeMs, opacity);
      if (segAlpha <= 0.01) continue;

      const lifeRatio = Math.max(0, 1 - ageMs / fadeTimeMs);
      const segWidth = Math.max(1.2, radius * 1.15 * (0.28 + 0.72 * lifeRatio));

      // Soft outer glow pass
      if (glow > 0) {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = hexToRgba(color, segAlpha * 0.34);
        ctx.lineWidth = segWidth + glow * 0.75;
        ctx.stroke();
      }

      // Vivid laser core pass
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = hexToRgba(color, segAlpha);
      ctx.lineWidth = segWidth;
      ctx.stroke();

      // Luminous bright inner filament near the leading head
      if (lifeRatio > 0.35) {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(segAlpha * 0.65).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, segWidth * 0.36);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Draw luminous laser dot (in Dot mode, and as the live head/guide in Trail mode)
  if (cursor) {
    const dotScale = mode === 'trail' && !cursor.active ? 0.62 : 1;
    const dotOpacity = mode === 'trail' && !cursor.active ? opacity * 0.55 : opacity;
    const coreR = Math.max(2.5, radius * 0.75 * dotScale);
    const haloR = coreR + glow * 1.35 * dotScale;

    ctx.save();
    if (glow > 0) {
      const grad = ctx.createRadialGradient(
        cursor.x,
        cursor.y,
        coreR * 0.2,
        cursor.x,
        cursor.y,
        haloR
      );
      grad.addColorStop(0, hexToRgba(color, Math.min(1, dotOpacity * 0.92)));
      grad.addColorStop(0.38, hexToRgba(color, dotOpacity * 0.42));
      grad.addColorStop(1, hexToRgba(color, 0));

      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, haloR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Crisp laser body
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, dotOpacity);
    ctx.fill();

    // Hot white optical core
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(dotOpacity * 0.92).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }
}
