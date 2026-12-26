import type {LaserPointerMode, LaserPointerSettings} from '../types/document';
import {sanitizeHexColor} from '../utils/notebookTheme';

const LASER_SETTINGS_KEY = 'folioforge_laser_settings_v2';

export const LASER_COLOR_PRESETS: Array<{name: string; hex: string}> = [
  {name: 'Electric Blue', hex: '#3b82f6'},
  {name: 'Cyan', hex: '#06b6d4'},
  {name: 'Crimson', hex: '#ef4444'},
  {name: 'Rose', hex: '#f43f5e'},
  {name: 'Violet', hex: '#8b5cf6'},
  {name: 'Emerald', hex: '#10b981'},
  {name: 'Amber', hex: '#f59e0b'},
  {name: 'White', hex: '#f8fafc'},
];

export const LASER_SIZE_PRESETS: Array<{id: 'thin' | 'medium' | 'thick'; label: string; radius: number}> = [
  {id: 'thin', label: 'Fine', radius: 4},
  {id: 'medium', label: 'Medium', radius: 7},
  {id: 'thick', label: 'Bold', radius: 12},
];

export const DEFAULT_LASER_SETTINGS: LaserPointerSettings = {
  mode: 'trail',
  color: '#3b82f6',
  radius: 7,
  glow: 22,
  opacity: 0.96,
  fadeTimeMs: 1200,
};

/**
 * Upward offset (CSS px) applied ONLY for finger touch (`pointerType === 'touch'`)
 * in dot/reading-line modes so the pointer stays visible above the fingertip.
 * Strictly 0 for mouse, stylus (`pen`), and natural fingertip trail drawing.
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
  // In trail mode, draw directly under the fingertip/nib like NoteIn's glowing laser pen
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
 * Uses zero-blur glow layers and bucketed trail paths so 60–120fps frames stay <1ms.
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
  const {r, g, b} = hexToRgbTuple(color);
  const rgba = (a: number) =>
    `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  if (mode === 'reading-line') {
    if (!cursor) return;
    const band = computeReadingLineBand(cursor.y, height, radius);

    ctx.save();
    // Fast layered glow bands above & below reading bar (no expensive ctx.shadowBlur)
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

    // Translucent reading highlight bar spanning the reading viewport
    const barAlpha = Math.min(0.42, opacity * 0.28);
    ctx.fillStyle = rgba(barAlpha);
    ctx.fillRect(0, band.top, width, band.height);

    // Crisp top & bottom guide hairlines
    const edgeAlpha = Math.min(0.85, opacity * 0.68);
    ctx.fillStyle = rgba(edgeAlpha);
    ctx.fillRect(0, band.top, width, 1.5);
    ctx.fillRect(0, band.top + band.height - 1.5, width, 1.5);

    // Subtle word-tracking dot along the reading bar with zero-blur radial halo
    const indicatorR = Math.max(3, Math.min(7, radius * 0.42));
    if (glow > 0) {
      const haloR = indicatorR + Math.max(4, glow * 0.65);
      const grad = ctx.createRadialGradient(
        cursor.x,
        band.centerY,
        indicatorR * 0.2,
        cursor.x,
        band.centerY,
        haloR
      );
      grad.addColorStop(0, rgba(opacity * 0.8));
      grad.addColorStop(1, rgba(0));
      ctx.beginPath();
      ctx.arc(cursor.x, band.centerY, haloR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, indicatorR, 0, Math.PI * 2);
    ctx.fillStyle = rgba(Math.min(1, opacity));
    ctx.fill();

    // Hot white center pinpoint
    ctx.beginPath();
    ctx.arc(cursor.x, band.centerY, indicatorR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(opacity * 0.85).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
    return;
  }

  // NoteIn-style glowing fading neon ribbon: smooth quadratic Bezier curves per stroke,
  // feathered outer bloom + saturated neon tube + crisp incandescent pure-white inner core.
  if (mode === 'trail' && trail.length >= 2) {
    // Group valid points by strokeId for smooth continuous quadratic paths
    const strokes = new Map<number, LaserTrailPoint[]>();
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      if (nowMs - p.t >= fadeTimeMs) continue;
      let arr = strokes.get(p.strokeId);
      if (!arr) {
        arr = [];
        strokes.set(p.strokeId, arr);
      }
      arr.push(p);
    }

    const BUCKETS = 10;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceSmoothRun = (run: LaserTrailPoint[]) => {
      ctx.beginPath();
      if (run.length === 1) {
        ctx.moveTo(run[0].x, run[0].y);
        ctx.lineTo(run[0].x + 0.01, run[0].y + 0.01);
        return;
      }
      ctx.moveTo(run[0].x, run[0].y);
      if (run.length === 2) {
        ctx.lineTo(run[1].x, run[1].y);
        return;
      }
      for (let i = 1; i < run.length - 1; i++) {
        const midX = (run[i].x + run[i + 1].x) * 0.5;
        const midY = (run[i].y + run[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(run[i].x, run[i].y, midX, midY);
      }
      const last = run[run.length - 1];
      ctx.lineTo(last.x, last.y);
    };

    for (const pts of strokes.values()) {
      if (pts.length === 0) continue;
      if (pts.length === 1) {
        const life = Math.max(0, Math.min(1, 1 - (nowMs - pts[0].t) / fadeTimeMs));
        const a = Math.min(1, opacity * Math.pow(life, 0.75));
        const w = Math.max(3, radius * 1.45);
        if (glow > 0) {
          traceSmoothRun(pts);
          ctx.strokeStyle = rgba(a * 0.24);
          ctx.lineWidth = w + glow * 1.2;
          ctx.stroke();
          traceSmoothRun(pts);
          ctx.strokeStyle = rgba(a * 0.5);
          ctx.lineWidth = w + glow * 0.5;
          ctx.stroke();
        }
        traceSmoothRun(pts);
        ctx.strokeStyle = rgba(a);
        ctx.lineWidth = w;
        ctx.stroke();
        if (life > 0.28) {
          traceSmoothRun(pts);
          ctx.strokeStyle = `rgba(255, 255, 255, ${(a * Math.min(1, life * 1.25)).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.5, w * 0.5);
          ctx.stroke();
        }
        continue;
      }

      // Partition stroke into age-bucket runs with 1-point overlap so joins stay seamless
      const runs: Array<{bIdx: number; pts: LaserTrailPoint[]}> = [];
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const life = Math.max(0, Math.min(0.9999, 1 - (nowMs - p1.t) / fadeTimeMs));
        const bIdx = Math.min(BUCKETS - 1, (life * BUCKETS) | 0);
        const cur = runs[runs.length - 1];
        if (cur && cur.bIdx === bIdx) {
          cur.pts.push(p1);
        } else {
          runs.push({bIdx, pts: [p0, p1]});
        }
      }

      // Pass 1 & 2: Wide feathered outer neon bloom + mid aura
      if (glow > 0) {
        for (const run of runs) {
          const life = (run.bIdx + 0.5) / BUCKETS;
          // Hold bright longer, then dissolve gracefully (NoteIn curve)
          const fade = Math.min(1, Math.pow(life, 0.78));
          const a = Math.max(0, Math.min(1, opacity * fade));
          if (a <= 0.01) continue;
          const tubeW = Math.max(2.6, radius * 1.5 * (0.72 + 0.28 * life));
          traceSmoothRun(run.pts);
          ctx.strokeStyle = rgba(a * 0.22);
          ctx.lineWidth = tubeW + glow * 1.22;
          ctx.stroke();
        }
        for (const run of runs) {
          const life = (run.bIdx + 0.5) / BUCKETS;
          const fade = Math.min(1, Math.pow(life, 0.78));
          const a = Math.max(0, Math.min(1, opacity * fade));
          if (a <= 0.01) continue;
          const tubeW = Math.max(2.6, radius * 1.5 * (0.72 + 0.28 * life));
          traceSmoothRun(run.pts);
          ctx.strokeStyle = rgba(a * 0.52);
          ctx.lineWidth = tubeW + glow * 0.5;
          ctx.stroke();
        }
      }

      // Pass 3: Saturated neon laser ribbon body
      for (const run of runs) {
        const life = (run.bIdx + 0.5) / BUCKETS;
        const fade = Math.min(1, Math.pow(life, 0.72));
        const a = Math.max(0, Math.min(1, opacity * fade));
        if (a <= 0.01) continue;
        const tubeW = Math.max(2.4, radius * 1.48 * (0.7 + 0.3 * life));
        traceSmoothRun(run.pts);
        ctx.strokeStyle = rgba(a);
        ctx.lineWidth = tubeW;
        ctx.stroke();
      }

      // Pass 4: Incandescent crisp pure-white inner core (vivid when fresh, softens while fading)
      for (const run of runs) {
        const life = (run.bIdx + 0.5) / BUCKETS;
        if (life < 0.28) continue;
        const coreStrength = Math.max(0, Math.min(1, (life - 0.28) / 0.52));
        const coreAlpha = Math.max(0, Math.min(1, opacity * coreStrength * 0.98));
        if (coreAlpha <= 0.02) continue;
        const tubeW = Math.max(2.4, radius * 1.48 * (0.7 + 0.3 * life));
        traceSmoothRun(run.pts);
        ctx.strokeStyle = `rgba(255, 255, 255, ${coreAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, tubeW * 0.52);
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
      grad.addColorStop(0, rgba(Math.min(1, dotOpacity * 0.92)));
      grad.addColorStop(0.38, rgba(dotOpacity * 0.42));
      grad.addColorStop(1, rgba(0));

      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, haloR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Crisp laser body
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR, 0, Math.PI * 2);
    ctx.fillStyle = rgba(dotOpacity);
    ctx.fill();

    // Hot white optical core
    ctx.beginPath();
    ctx.arc(cursor.x, cursor.y, coreR * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${(dotOpacity * 0.92).toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }
}
