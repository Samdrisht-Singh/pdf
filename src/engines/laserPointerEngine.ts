import type {LaserPointerMode, LaserPointerSettings} from '../types/document';
import {sanitizeHexColor} from '../utils/notebookTheme';

const LASER_SETTINGS_KEY = 'folioforge_laser_settings_v4';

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
  {id: 'thin', label: 'Fine', radius: 4},
  {id: 'medium', label: 'Medium', radius: 7},
  {id: 'thick', label: 'Bold', radius: 11},
];

export const DEFAULT_LASER_SETTINGS: LaserPointerSettings = {
  mode: 'trail',
  color: '#2997FF',
  radius: 7,
  glow: 14,
  opacity: 0.98,
  fadeTimeMs: 900,
};

/** Single-tap laser dot smoothly shrinks to radius 0 over this duration. */
export const LASER_SINGLE_TAP_MS = 350;

/** Max pixel spacing between consecutive ribbon points before linear interpolation. */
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
  t: number;
  strokeId: number;
}

export interface LaserStroke {
  id: number;
  points: LaserTrailPoint[];
  ended: boolean;
  /** Timestamp of first point, used for single-tap shrink animation */
  startedAt: number;
}

export interface LaserRenderState {
  settings: LaserPointerSettings;
  cursor: {x: number; y: number; active: boolean} | null;
  trail: LaserTrailPoint[];
  strokes?: LaserStroke[];
  nowMs: number;
  /** True when the active page surface is dark (adapts inner core color & width) */
  isDarkSurface?: boolean;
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
      clampNum(src.fadeTimeMs, 500, 2500, DEFAULT_LASER_SETTINGS.fadeTimeMs)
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

/** Mixes `whiteWeight` (0..1) of pure white with `(1 - whiteWeight)` of `hex`. */
export function mixHexWithWhite(hex: string, whiteWeight: number): string {
  const {r, g, b} = hexToRgbTuple(hex);
  const w = Math.max(0, Math.min(1, whiteWeight));
  const mr = Math.round(255 * w + r * (1 - w));
  const mg = Math.round(255 * w + g * (1 - w));
  const mb = Math.round(255 * w + b * (1 - w));
  return `rgb(${mr}, ${mg}, ${mb})`;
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
      t: prev.t + (next.t - prev.t) * f,
      strokeId: next.strokeId,
    });
  }
  return out;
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
 * Prunes expired points across all active strokes every frame (even while still drawing)
 * so the comet tail continuously chases the stylus tip and vanishes cleanly behind it.
 * Single-tap strokes expire cleanly after `LASER_SINGLE_TAP_MS` (350ms).
 */
export function pruneLaserStrokes(
  strokes: LaserStroke[],
  nowMs: number,
  fadeTimeMs: number
): LaserStroke[] {
  const safeFade = Math.max(500, Math.min(2500, fadeTimeMs));
  const cutoff = nowMs - safeFade;
  const tapCutoff = nowMs - LASER_SINGLE_TAP_MS;
  const next: LaserStroke[] = [];

  for (let i = 0; i < strokes.length; i++) {
    const s = strokes[i];
    if (s.points.length === 0) continue;

    // Single-tap stroke shrinks to 0 and expires strictly in 350ms
    if (s.ended && s.points.length === 1) {
      if (s.points[0].t > tapCutoff) {
        next.push(s);
      }
      continue;
    }

    let firstValid = 0;
    while (firstValid < s.points.length && s.points[firstValid].t < cutoff) {
      firstValid++;
    }
    if (firstValid > 0) {
      s.points.splice(0, firstValid);
    }

    if (s.points.length > 0) {
      next.push(s);
    }
  }
  return next;
}

/**
 * Computes smooth quadratic fade-out alpha for a trail point of age `ageMs`.
 */
export function computeTrailPointAlpha(
  ageMs: number,
  fadeTimeMs: number,
  baseOpacity: number
): number {
  if (ageMs <= 0) return Math.max(0, Math.min(1, baseOpacity));
  if (ageMs >= fadeTimeMs) return 0;
  const remaining = 1 - ageMs / fadeTimeMs;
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

interface RibbonSample {
  x: number;
  y: number;
  life: number;
  nx: number;
  ny: number;
}

/**
 * Smooths point positions via midpoint averaging and computes stable unit normals
 * so tapered polygon ribbons never twist or spike on sharp bends.
 */
function buildRibbonSamples(
  rawPts: LaserTrailPoint[],
  nowMs: number,
  fadeTimeMs: number
): RibbonSample[] {
  const count = rawPts.length;
  if (count < 2) return [];

  // Light 1-pass midpoint smoothing to eliminate stylus digitization jitter
  const smoothed: Array<{x: number; y: number; life: number}> = new Array(count);
  for (let i = 0; i < count; i++) {
    const p = rawPts[i];
    const life = Math.max(0, Math.min(1, 1 - (nowMs - p.t) / fadeTimeMs));
    if (i === 0 || i === count - 1) {
      smoothed[i] = {x: p.x, y: p.y, life};
    } else {
      const prev = rawPts[i - 1];
      const next = rawPts[i + 1];
      smoothed[i] = {
        x: prev.x * 0.25 + p.x * 0.5 + next.x * 0.25,
        y: prev.y * 0.25 + p.y * 0.5 + next.y * 0.25,
        life,
      };
    }
  }

  const samples: RibbonSample[] = [];
  let lastNx = 0;
  let lastNy = -1;

  for (let i = 0; i < count; i++) {
    const prev = smoothed[Math.max(0, i - 1)];
    const next = smoothed[Math.min(count - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.001) {
      lastNx = -dy / len;
      lastNy = dx / len;
    }
    samples.push({
      x: smoothed[i].x,
      y: smoothed[i].y,
      life: smoothed[i].life,
      nx: lastNx,
      ny: lastNy,
    });
  }

  return samples;
}

/**
 * Traces a continuous closed tapered ribbon polygon whose half-width smoothly
 * tapers from `0` at the dying tail to `fullHalfWidth * ease` at the live tip,
 * capped with a clean semicircular rounded head.
 */
function traceTaperedRibbonPath(
  ctx: CanvasRenderingContext2D,
  samples: RibbonSample[],
  fullHalfWidth: number
): void {
  const n = samples.length;
  if (n < 2) return;

  ctx.beginPath();

  // Left edge from tail (index 0) -> head (index n - 1)
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    // Smooth easing: ease = life * life; tail pinches sharply to 0
    const tailRamp = n > 2 ? Math.min(1, i / Math.min(4, n - 1)) : 1;
    const hw = fullHalfWidth * (s.life * s.life) * (i === 0 ? 0 : tailRamp);
    const lx = s.x + s.nx * hw;
    const ly = s.y + s.ny * hw;
    if (i === 0) ctx.moveTo(lx, ly);
    else ctx.lineTo(lx, ly);
  }

  // Smooth rounded glowing cap at the live tip
  const head = samples[n - 1];
  const headHw = Math.max(0.25, fullHalfWidth * (head.life * head.life));
  const leftAngle = Math.atan2(head.ny, head.nx);
  ctx.arc(head.x, head.y, headHw, leftAngle, leftAngle - Math.PI, true);

  // Right edge from head (index n - 1) -> tail (index 0)
  for (let i = n - 2; i >= 0; i--) {
    const s = samples[i];
    const tailRamp = n > 2 ? Math.min(1, i / Math.min(4, n - 1)) : 1;
    const hw = fullHalfWidth * (s.life * s.life) * (i === 0 ? 0 : tailRamp);
    const rx = s.x - s.nx * hw;
    const ry = s.y - s.ny * hw;
    ctx.lineTo(rx, ry);
  }

  ctx.closePath();
}

/**
 * Renders one ephemeral laser pointer frame onto a 2D Canvas.
 * Uses continuous tapered polygon ribbons with 3 solid glow passes adapting cleanly
 * to both dark and light/white pages. Never leaves stray dots or hollow outlines.
 */
export function renderLaserFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: LaserRenderState
): void {
  ctx.clearRect(0, 0, width, height);
  const {settings, cursor, trail, strokes: strokeList, nowMs} = state;
  const isDark = Boolean(state.isDarkSurface);
  const {mode, color, radius, glow, opacity, fadeTimeMs} = settings;
  const safeFade = Math.max(500, Math.min(2500, fadeTimeMs));
  const {r, g, b} = hexToRgbTuple(color);
  const rgba = (a: number) =>
    `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  // Adaptive inner core: pure white on dark pages; 65% white + 35% laserColor on light/white pages
  const coreColor = isDark ? '#FFFFFF' : mixHexWithWhite(color, 0.65);
  const coreWidthFactor = isDark ? 0.42 : 0.30;
  const coreAlpha = (isDark ? 0.96 : 0.90) * opacity;

  if (mode === 'reading-line') {
    if (!cursor) return;
    const band = computeReadingLineBand(cursor.y, height, radius);

    ctx.save();
    if (glow > 0) {
      const spread = Math.max(4, Math.round(glow * 0.75));
      ctx.fillStyle = rgba(opacity * 0.08);
      ctx.fillRect(0, Math.max(0, band.top - spread), width, band.height + spread * 2);
      const innerSpread = Math.max(2, Math.round(spread * 0.45));
      ctx.fillStyle = rgba(opacity * 0.14);
      ctx.fillRect(
        0,
        Math.max(0, band.top - innerSpread),
        width,
        band.height + innerSpread * 2
      );
    }

    const barAlpha = Math.min(0.42, opacity * 0.28);
    ctx.fillStyle = rgba(barAlpha);
    ctx.fillRect(0, band.top, width, band.height);

    const edgeAlpha = Math.min(0.85, opacity * 0.68);
    ctx.fillStyle = rgba(edgeAlpha);
    ctx.fillRect(0, band.top, width, 1.5);
    ctx.fillRect(0, band.top + band.height - 1.5, width, 1.5);

    const indicatorR = Math.max(3, Math.min(7, radius * 0.42));
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, indicatorR, 0, Math.PI * 2);
    ctx.fillStyle = rgba(opacity);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, indicatorR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = coreColor;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Group strokes from either structured `state.strokes` or flat `state.trail`
  const renderStrokes: LaserStroke[] =
    strokeList && strokeList.length > 0
      ? strokeList
      : (() => {
          if (trail.length === 0) return [];
          const byId = new Map<number, LaserStroke>();
          for (let i = 0; i < trail.length; i++) {
            const p = trail[i];
            if (nowMs - p.t >= safeFade) continue;
            let st = byId.get(p.strokeId);
            if (!st) {
              st = {id: p.strokeId, points: [], ended: true, startedAt: p.t};
              byId.set(p.strokeId, st);
            }
            st.points.push(p);
          }
          return Array.from(byId.values());
        })();

  if (mode === 'trail' && renderStrokes.length > 0) {
    const baseHalfWidth = Math.max(2.2, radius * 0.85);
    const outerBlur = glow > 0 ? Math.min(18, Math.max(8, glow)) : 0;
    const midBlur = glow > 0 ? Math.min(6, Math.max(2, glow * 0.3)) : 0;

    ctx.save();
    for (let sIdx = 0; sIdx < renderStrokes.length; sIdx++) {
      const st = renderStrokes[sIdx];
      const pts = st.points;
      if (pts.length === 0) continue;

      // Single-tap dot smoothly shrinks to radius 0 over 350ms
      if (pts.length === 1) {
        const p0 = pts[0];
        const age = nowMs - p0.t;
        if (age >= LASER_SINGLE_TAP_MS) continue;
        const tapLife = Math.max(0, 1 - age / LASER_SINGLE_TAP_MS);
        const tapEase = tapLife * tapLife;
        const rBase = Math.max(0, baseHalfWidth * tapEase);
        if (rBase <= 0.15) continue;

        // Layer 1: Outer halo
        ctx.shadowColor = color;
        ctx.shadowBlur = outerBlur;
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.35 * opacity * tapEase;
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, rBase * 1.85, 0, Math.PI * 2);
        ctx.fill();

        // Layer 2: Main vibrant beam
        ctx.shadowBlur = midBlur;
        ctx.globalAlpha = 0.95 * opacity * tapEase;
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, rBase, 0, Math.PI * 2);
        ctx.fill();

        // Layer 3: Inner luminous core (solid highlight on light pages, crisp white on dark)
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = coreColor;
        ctx.globalAlpha = coreAlpha * tapEase;
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, rBase * coreWidthFactor, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      const samples = buildRibbonSamples(pts, nowMs, safeFade);
      if (samples.length < 2) continue;

      // Layer 1: Outer halo (width 1.85x, shadowBlur = 14, globalAlpha = 0.35)
      traceTaperedRibbonPath(ctx, samples, baseHalfWidth * 1.85);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = outerBlur;
      ctx.globalAlpha = 0.35 * opacity;
      ctx.fill();

      // Layer 2: Main vibrant beam (width 1.0x, shadowBlur = 4, globalAlpha = 0.95)
      traceTaperedRibbonPath(ctx, samples, baseHalfWidth);
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = midBlur;
      ctx.globalAlpha = 0.95 * opacity;
      ctx.fill();

      // Layer 3: Inner luminous core (0.42x #FFFFFF on dark; 0.30x 65% white mix on light)
      traceTaperedRibbonPath(ctx, samples, baseHalfWidth * coreWidthFactor);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = coreAlpha;
      ctx.fill();
    }
    ctx.restore();
  }

  // In dot mode (or while actively hovering in trail mode), draw crisp live optical head
  if (cursor && (mode === 'dot' || cursor.active)) {
    const coreR = Math.max(2.5, radius * 0.72);
    const outerBlur = glow > 0 ? Math.min(18, Math.max(8, glow)) : 0;

    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = outerBlur;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.35 * opacity;
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR * 1.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = glow > 0 ? 4 : 0;
    ctx.globalAlpha = 0.95 * opacity;
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = coreColor;
    ctx.globalAlpha = coreAlpha;
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR * coreWidthFactor, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
