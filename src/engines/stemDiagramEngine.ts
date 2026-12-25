/**
 * Parametric STEM Diagram Generator — 100% offline, mathematically accurate pure SVGs.
 *
 * Physics:
 *   - Pulley-Rope-Block Systems (fixed, atwood, incline) with live masses, angle & force vectors
 *   - Magnetic Moment / Compass in Uniform B-Field (angle α, torque τ = m × B)
 *   - B–H Hysteresis Loop (saturation, retentivity, coercivity, domain orientation insets)
 *   - Circuit & Wave Builder (RLC series, Wheatstone bridge, Oscilloscope block, RC source)
 *   - Ray Optics (concave/convex mirror & lens with computed image distance & principal rays)
 * Chemistry:
 *   - Organic Rings (benzene, cyclohexane, chair conformation, substituents R1–R6)
 *   - Reaction Energy Profile (exothermic/endothermic, Ea, ΔH, transition state ‡)
 *   - Lab Apparatus (titration burette + conical flask, distillation setup)
 * CS, Math & Data:
 *   - Data Structures (BST, Linked List, Stack, Queue from live comma-separated input)
 *   - Normal Distribution Bell Curve (shaded ±1σ, ±2σ, ±3σ regions)
 *   - Logic Gates (AND, OR, XOR, NAND, NOR, NOT with live truth table)
 */
import type {
  DiagramVisualStyle,
  StemDiagramCategory,
  StemDiagramConfig,
  StemDiagramKind,
} from '../types/document';
import {renderExtraStemSvg, STEM_EXTRA_CATALOG} from './stemDiagramExtras';

export interface StemBuilderMeta {
  kind: StemDiagramKind;
  category: StemDiagramCategory;
  label: string;
  shortHint: string;
  defaultConfig: StemDiagramConfig;
}

export const STEM_BUILDER_CATALOG: StemBuilderMeta[] = [
  {
    kind: 'pulley',
    category: 'physics',
    label: 'Pulley & Blocks',
    shortHint: 'Fixed, Atwood, or Incline with force vectors',
    defaultConfig: {
      kind: 'pulley',
      category: 'physics',
      title: 'Pulley-Rope-Block System',
      pulleyType: 'incline',
      mass1Kg: 4,
      mass2Kg: 6,
      inclineDeg: 30,
      showVectors: {
        tension: true,
        weight: true,
        components: true,
        normal: true,
        friction: true,
      },
    },
  },
  {
    kind: 'magnetic-compass',
    category: 'physics',
    label: 'Magnetic Dipole',
    shortHint: 'Compass needle in uniform B-field with torque',
    defaultConfig: {
      kind: 'magnetic-compass',
      category: 'physics',
      title: 'Magnetic Dipole in Uniform B-Field',
      compassAngleDeg: 38,
      showTorque: true,
    },
  },
  {
    kind: 'bh-hysteresis',
    category: 'physics',
    label: 'B–H Loop',
    shortHint: 'Hysteresis curve with Bs, Br, Hc & domains',
    defaultConfig: {
      kind: 'bh-hysteresis',
      category: 'physics',
      title: 'B–H Hysteresis Loop',
      bhRetentivity: 62,
      bhCoercivity: 42,
      showDomains: true,
    },
  },
  {
    kind: 'circuit',
    category: 'physics',
    label: 'Circuit Builder',
    shortHint: 'RLC series, Wheatstone bridge, RC, Oscilloscope',
    defaultConfig: {
      kind: 'circuit',
      category: 'physics',
      title: 'Series RLC Circuit',
      circuitPreset: 'rlc-series',
      circuitSourceType: 'ac',
    },
  },
  {
    kind: 'ray-optics',
    category: 'physics',
    label: 'Ray Optics',
    shortHint: 'Concave/convex lens & mirror principal rays',
    defaultConfig: {
      kind: 'ray-optics',
      category: 'physics',
      title: 'Convex Lens Ray Diagram',
      opticsElement: 'convex-lens',
      objectDistance: 150,
      focalLength: 65,
    },
  },
  {
    kind: 'organic-ring',
    category: 'chemistry',
    label: 'Organic Rings',
    shortHint: 'Benzene, cyclohexane & chair conformation',
    defaultConfig: {
      kind: 'organic-ring',
      category: 'chemistry',
      title: 'Substituted Benzene Ring',
      ringType: 'benzene',
      substituents: ['OH', '', 'NO2', '', 'CH3', ''],
    },
  },
  {
    kind: 'reaction-energy',
    category: 'chemistry',
    label: 'Energy Profile',
    shortHint: 'Exothermic / Endothermic with Ea & ΔH',
    defaultConfig: {
      kind: 'reaction-energy',
      category: 'chemistry',
      title: 'Reaction Energy Profile',
      reactionMode: 'exothermic',
      activationEnergy: 70,
      deltaH: 55,
    },
  },
  {
    kind: 'lab-apparatus',
    category: 'chemistry',
    label: 'Lab Apparatus',
    shortHint: 'Titration burette or distillation setup',
    defaultConfig: {
      kind: 'lab-apparatus',
      category: 'chemistry',
      title: 'Acid-Base Titration Setup',
      apparatusType: 'titration',
    },
  },
  {
    kind: 'data-structure',
    category: 'cs-math',
    label: 'Data Structures',
    shortHint: 'BST, Linked List, Stack & Queue from input',
    defaultConfig: {
      kind: 'data-structure',
      category: 'cs-math',
      title: 'Binary Search Tree',
      dsType: 'bst',
      dsInput: '50, 30, 70, 20, 40, 60, 80',
    },
  },
  {
    kind: 'normal-dist',
    category: 'cs-math',
    label: 'Normal Curve',
    shortHint: 'Gaussian bell curve with ±1σ, ±2σ, ±3σ',
    defaultConfig: {
      kind: 'normal-dist',
      category: 'cs-math',
      title: 'Normal Distribution (Empirical Rule)',
      distMean: 0,
      distSigma: 1,
      showSigmaRegions: true,
    },
  },
  {
    kind: 'logic-gates',
    category: 'cs-math',
    label: 'Logic Gates',
    shortHint: 'AND, OR, XOR, NAND, NOR, NOT + truth table',
    defaultConfig: {
      kind: 'logic-gates',
      category: 'cs-math',
      title: 'XOR Logic Gate & Truth Table',
      gateType: 'XOR',
      gateInputA: 'A',
      gateInputB: 'B',
    },
  },
  ...STEM_EXTRA_CATALOG,
];

function esc(s: string | number | undefined): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSketchFilterDef(filterId: string): string {
  return `<filter id="${filterId}" x="-6%" y="-6%" width="112%" height="112%"><feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="2" seed="7" result="noise"/><feDisplacementMap in="SourceGraphic" in2="noise" scale="1.65" xChannelSelector="R" yChannelSelector="G"/></filter>`;
}

function buildArrow(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  label: string,
  labelOffsetX = 0,
  labelOffsetY = -6,
  bg = '#FFFFFF'
): string {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const hl = 8;
  const wx1 = x2 - hl * Math.cos(ang - 0.42);
  const wy1 = y2 - hl * Math.sin(ang - 0.42);
  const wx2 = x2 - hl * Math.cos(ang + 0.42);
  const wy2 = y2 - hl * Math.sin(ang + 0.42);
  const lx = x2 + labelOffsetX;
  const ly = y2 + labelOffsetY;
  const pw = Math.max(22, label.length * 6.5 + 10);
  return [
    `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`,
    `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${wx1.toFixed(1)},${wy1.toFixed(1)} ${wx2.toFixed(1)},${wy2.toFixed(1)}" fill="${color}"/>`,
    label
      ? `<rect x="${(lx - pw / 2).toFixed(1)}" y="${(ly - 9).toFixed(1)}" width="${pw}" height="16" rx="8" fill="${bg}" fill-opacity="0.92" stroke="${color}" stroke-width="0.9"/><text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="${color}">${esc(label)}</text>`
      : '',
  ].join('');
}

function renderPulleySvg(
  cfg: StemDiagramConfig,
  ink: string,
  muted: string,
  bg: string,
  accent: string
): string {
  const mode = cfg.pulleyType ?? 'incline';
  const m1 = cfg.mass1Kg ?? 4;
  const m2 = cfg.mass2Kg ?? 6;
  const thetaDeg = Math.max(12, Math.min(60, cfg.inclineDeg ?? 30));
  const vec = cfg.showVectors ?? {
    tension: true,
    weight: true,
    components: true,
    normal: true,
    friction: true,
  };
  const parts: string[] = [];

  if (mode === 'fixed' || mode === 'atwood') {
    const cx = 340;
    const ceilingY = 66;
    const py = 112;
    const pr = 30;
    parts.push(`<line x1="250" y1="${ceilingY}" x2="430" y2="${ceilingY}" stroke="${ink}" stroke-width="3"/>`);
    for (let x = 258; x <= 426; x += 14) {
      parts.push(`<line x1="${x}" y1="${ceilingY}" x2="${x - 8}" y2="${ceilingY - 10}" stroke="${muted}" stroke-width="1.3"/>`);
    }
    parts.push(`<line x1="${cx}" y1="${ceilingY}" x2="${cx}" y2="${py}" stroke="${ink}" stroke-width="3"/>`);
    parts.push(`<circle cx="${cx}" cy="${py}" r="${pr}" fill="#E2E8F0" stroke="${ink}" stroke-width="2.4"/>`);
    parts.push(`<circle cx="${cx}" cy="${py}" r="5" fill="${ink}"/>`);

    const leftX = cx - pr;
    const rightX = cx + pr;
    const y1 = mode === 'atwood' ? 232 : 246;
    const y2 = mode === 'atwood' ? 276 : 220;
    // Rope
    parts.push(`<line x1="${leftX}" y1="${py}" x2="${leftX}" y2="${y1}" stroke="#92400E" stroke-width="2.3"/>`);
    parts.push(`<line x1="${rightX}" y1="${py}" x2="${rightX}" y2="${y2}" stroke="#92400E" stroke-width="2.3"/>`);
    // Block m1
    parts.push(`<rect x="${leftX - 28}" y="${y1}" width="56" height="44" rx="5" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2"/>`);
    parts.push(`<text x="${leftX}" y="${y1 + 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#1E3A8A">m₁=${m1}kg</text>`);
    // Block m2
    parts.push(`<rect x="${rightX - 28}" y="${y2}" width="56" height="44" rx="5" fill="#FEE2E2" stroke="#B91C1C" stroke-width="2"/>`);
    parts.push(`<text x="${rightX}" y="${y2 + 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#7F1D1D">m₂=${m2}kg</text>`);

    if (vec.tension) {
      parts.push(buildArrow(leftX, y1, leftX, y1 - 52, '#0F766E', 'T', -22, 6, bg));
      parts.push(buildArrow(rightX, y2, rightX, y2 - 52, '#0F766E', 'T', 22, 6, bg));
    }
    if (vec.weight) {
      parts.push(buildArrow(leftX, y1 + 44, leftX, y1 + 98, '#DC2626', 'm₁g', -28, 0, bg));
      parts.push(buildArrow(rightX, y2 + 44, rightX, y2 + 98, '#DC2626', 'm₂g', 28, 0, bg));
    }

    const g = 9.8;
    const acc = (((m2 - m1) / Math.max(0.1, m1 + m2)) * g).toFixed(2);
    const tens = (((2 * m1 * m2) / Math.max(0.1, m1 + m2)) * g).toFixed(1);
    parts.push(`<rect x="44" y="330" width="228" height="48" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>`);
    parts.push(`<text x="58" y="350" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#1E293B">Net Acceleration a = ${acc} m/s²</text>`);
    parts.push(`<text x="58" y="367" font-family="system-ui, sans-serif" font-size="11" fill="#475569">Rope Tension T = ${tens} N (ideal)</text>`);
    return parts.join('');
  }

  // Inclined plane with pulley
  const rad = (thetaDeg * Math.PI) / 180;
  const baseX = 110;
  const baseY = 316;
  const rampLen = 340;
  const apexX = baseX + rampLen * Math.cos(rad);
  const apexY = baseY - rampLen * Math.sin(rad);

  // Ramp triangle
  parts.push(`<polygon points="${baseX},${baseY} ${apexX.toFixed(1)},${baseY} ${apexX.toFixed(1)},${apexY.toFixed(1)}" fill="#F1F5F9" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`);
  // Angle arc
  const arcR = 52;
  parts.push(`<path d="M ${baseX + arcR} ${baseY} A ${arcR} ${arcR} 0 0 0 ${(baseX + arcR * Math.cos(rad)).toFixed(1)} ${(baseY - arcR * Math.sin(rad)).toFixed(1)}" fill="none" stroke="${accent}" stroke-width="1.8"/>`);
  parts.push(`<text x="${baseX + arcR + 10}" y="${baseY - 12}" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${accent}">θ=${thetaDeg}°</text>`);

  // Pulley at apex
  const px = apexX + 16;
  const py = apexY - 18;
  const pr = 20;
  parts.push(`<line x1="${apexX}" y1="${apexY}" x2="${px}" y2="${py}" stroke="${ink}" stroke-width="3"/>`);
  parts.push(`<circle cx="${px}" cy="${py}" r="${pr}" fill="#E2E8F0" stroke="${ink}" stroke-width="2.2"/>`);
  parts.push(`<circle cx="${px}" cy="${py}" r="4" fill="${ink}"/>`);

  // Block m1 centered on ramp
  const distUp = 175;
  const bx = baseX + distUp * Math.cos(rad);
  const by = baseY - distUp * Math.sin(rad);
  const bw = 58;
  const bh = 38;
  parts.push(`<g transform="translate(${bx.toFixed(1)},${by.toFixed(1)}) rotate(${-thetaDeg})">`);
  parts.push(`<rect x="${-bw / 2}" y="${-bh}" width="${bw}" height="${bh}" rx="4" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2"/>`);
  parts.push(`<text x="0" y="${-bh / 2 + 5}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1E3A8A">m₁=${m1}kg</text>`);
  parts.push(`</g>`);

  const m1cx = bx - (bh / 2) * Math.sin(rad);
  const m1cy = by - (bh / 2) * Math.cos(rad);

  // Hanging mass m2
  const ropeDropX = px + pr;
  const m2y = Math.min(286, py + 112);
  parts.push(`<line x1="${(m1cx + (bw / 2) * Math.cos(rad)).toFixed(1)}" y1="${(m1cy - (bw / 2) * Math.sin(rad)).toFixed(1)}" x2="${(px - pr * Math.sin(rad)).toFixed(1)}" y2="${(py - pr * Math.cos(rad)).toFixed(1)}" stroke="#92400E" stroke-width="2.2"/>`);
  parts.push(`<line x1="${ropeDropX}" y1="${py}" x2="${ropeDropX}" y2="${m2y}" stroke="#92400E" stroke-width="2.2"/>`);
  parts.push(`<rect x="${ropeDropX - 24}" y="${m2y}" width="48" height="40" rx="4" fill="#FEE2E2" stroke="#B91C1C" stroke-width="2"/>`);
  parts.push(`<text x="${ropeDropX}" y="${m2y + 24}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#7F1D1D">m₂=${m2}kg</text>`);

  // Force vectors on m1
  if (vec.tension) {
    parts.push(
      buildArrow(
        m1cx + 22 * Math.cos(rad),
        m1cy - 22 * Math.sin(rad),
        m1cx + 76 * Math.cos(rad),
        m1cy - 76 * Math.sin(rad),
        '#0F766E',
        'T',
        0,
        -12,
        bg
      )
    );
  }
  if (vec.normal) {
    parts.push(
      buildArrow(
        m1cx - 16 * Math.sin(rad),
        m1cy - 16 * Math.cos(rad),
        m1cx - 72 * Math.sin(rad),
        m1cy - 72 * Math.cos(rad),
        '#7C3AED',
        'N',
        -14,
        -4,
        bg
      )
    );
  }
  if (vec.friction) {
    parts.push(
      buildArrow(
        m1cx - 24 * Math.cos(rad),
        m1cy + 24 * Math.sin(rad),
        m1cx - 72 * Math.cos(rad),
        m1cy + 72 * Math.sin(rad),
        '#EA580C',
        'f',
        -14,
        -2,
        bg
      )
    );
  }
  if (vec.weight) {
    parts.push(buildArrow(m1cx, m1cy, m1cx, m1cy + 86, '#DC2626', 'm₁g', 18, 8, bg));
    parts.push(buildArrow(ropeDropX, m2y + 40, ropeDropX, m2y + 84, '#DC2626', 'm₂g', 28, 0, bg));
  }
  if (vec.components) {
    const pxEnd = m1cx + 62 * Math.sin(rad);
    const pyEnd = m1cy + 62 * Math.cos(rad);
    parts.push(`<line x1="${m1cx}" y1="${m1cy}" x2="${pxEnd.toFixed(1)}" y2="${pyEnd.toFixed(1)}" stroke="#0284C7" stroke-width="1.6" stroke-dasharray="4 3"/>`);
    parts.push(`<text x="${(pxEnd + 28).toFixed(1)}" y="${(pyEnd + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="600" fill="#0284C7">mg cosθ</text>`);
    parts.push(`<text x="${(m1cx - 46 * Math.cos(rad) - 22).toFixed(1)}" y="${(m1cy + 46 * Math.sin(rad) + 28).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="600" fill="#0284C7">mg sinθ</text>`);
  }

  parts.push(`<rect x="26" y="340" width="320" height="36" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>`);
  parts.push(`<text x="40" y="362" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#1E293B">Along slope: T − m₁g sin(${thetaDeg}°) − f = m₁a  |  m₂g − T = m₂a</text>`);
  return parts.join('');
}

function renderMagneticCompassSvg(
  cfg: StemDiagramConfig,
  ink: string,
  _muted: string,
  bg: string,
  accent: string
): string {
  const alpha = Math.max(-85, Math.min(85, cfg.compassAngleDeg ?? 38));
  const cx = 340;
  const cy = 205;
  const parts: string[] = [];

  // Uniform horizontal B-field lines
  for (let y = 92; y <= 318; y += 45) {
    parts.push(`<line x1="90" y1="${y}" x2="590" y2="${y}" stroke="#2563EB" stroke-width="1.6" stroke-opacity="0.55"/>`);
    parts.push(`<polygon points="590,${y} 578,${y - 5} 578,${y + 5}" fill="#2563EB" fill-opacity="0.75"/>`);
  }
  parts.push(`<text x="598" y="96" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#1D4ED8">B⃗ (Uniform)</text>`);

  // Horizontal reference dashed line
  parts.push(`<line x1="${cx - 125}" y1="${cy}" x2="${cx + 125}" y2="${cy}" stroke="${ink}" stroke-width="1.1" stroke-dasharray="4 4"/>`);

  // Rotated magnetic dipole needle
  const rad = (alpha * Math.PI) / 180;
  const halfLen = 104;
  const nx = cx + halfLen * Math.cos(rad);
  const ny = cy - halfLen * Math.sin(rad);
  const sx = cx - halfLen * Math.cos(rad);
  const sy = cy + halfLen * Math.sin(rad);

  parts.push(`<g transform="translate(${cx},${cy}) rotate(${-alpha})">`);
  parts.push(`<polygon points="${halfLen},0 0,-16 0,16" fill="#EF4444" stroke="${ink}" stroke-width="1.6"/>`);
  parts.push(`<polygon points="${-halfLen},0 0,-16 0,16" fill="#3B82F6" stroke="${ink}" stroke-width="1.6"/>`);
  parts.push(`<circle cx="0" cy="0" r="6" fill="#FFFFFF" stroke="${ink}" stroke-width="2"/>`);
  parts.push(`<text x="${halfLen * 0.45}" y="4" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#FFFFFF">N</text>`);
  parts.push(`<text x="${-halfLen * 0.45}" y="4" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#FFFFFF">S</text>`);
  parts.push(`</g>`);

  // Angle arc alpha
  const ar = 54;
  const endAx = cx + ar * Math.cos(rad);
  const endAy = cy - ar * Math.sin(rad);
  const sweep = alpha >= 0 ? 0 : 1;
  parts.push(`<path d="M ${cx + ar} ${cy} A ${ar} ${ar} 0 0 ${sweep} ${endAx.toFixed(1)} ${endAy.toFixed(1)}" fill="none" stroke="${accent}" stroke-width="2"/>`);
  parts.push(`<text x="${cx + ar + 14}" y="${cy - (alpha >= 0 ? 12 : -18)}" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${accent}">α=${alpha}°</text>`);

  // Forces + torque arrows
  if (cfg.showTorque !== false) {
    parts.push(buildArrow(nx, ny, nx + 54, ny, '#0F766E', '+mB', 22, -4, bg));
    parts.push(buildArrow(sx, sy, sx - 54, sy, '#0F766E', '-mB', -22, 18, bg));
    parts.push(`<path d="M ${cx + 28} ${cy - 44} A 50 50 0 0 1 ${cx + 46} ${cy - 10}" fill="none" stroke="#B45309" stroke-width="2"/>`);
    parts.push(`<polygon points="${cx + 46},${cy - 8} ${cx + 40},${cy - 17} ${cx + 52},${cy - 16}" fill="#B45309"/>`);
    parts.push(`<text x="${cx + 68}" y="${cy - 48}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B45309">τ = mB sin(α)</text>`);
  }

  parts.push(`<rect x="176" y="338" width="328" height="38" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>`);
  parts.push(`<text x="340" y="361" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600" fill="#1E293B">τ⃗ = m⃗ × B⃗   |   U = −mB cos(${alpha}°)   (sin α = ${Math.sin(rad).toFixed(2)})</text>`);
  return parts.join('');
}

function renderBhHysteresisSvg(
  cfg: StemDiagramConfig,
  ink: string,
  muted: string,
  bg: string,
  accent: string
): string {
  const cx = 340;
  const cy = 205;
  const ret = Math.max(25, Math.min(85, cfg.bhRetentivity ?? 62));
  const coe = Math.max(20, Math.min(78, cfg.bhCoercivity ?? 42));
  const sx = 185;
  const sy = 122;
  const rx = (coe / 100) * sx * 0.85;
  const ry = (ret / 100) * sy;

  const parts: string[] = [];
  // Axes
  parts.push(buildArrow(cx - 235, cy, cx + 235, cy, ink, 'H', 16, 4, bg));
  parts.push(buildArrow(cx, cy + 152, cx, cy - 152, ink, 'B', 14, -2, bg));

  // Hysteresis closed loop path (smooth cubic bezier)
  const path = [
    `M ${cx + sx} ${cy - sy}`,
    `C ${cx + sx * 0.45} ${cy - sy * 1.05}, ${cx + rx * 0.35} ${cy - ry}, ${cx} ${cy - ry}`,
    `C ${cx - rx * 0.5} ${cy - ry * 0.85}, ${cx - rx} ${cy - ry * 0.35}, ${cx - rx} ${cy}`,
    `C ${cx - rx} ${cy + ry * 0.45}, ${cx - sx * 0.6} ${cy + sy * 0.95}, ${cx - sx} ${cy + sy}`,
    `C ${cx - sx * 0.45} ${cy + sy * 1.05}, ${cx - rx * 0.35} ${cy + ry}, ${cx} ${cy + ry}`,
    `C ${cx + rx * 0.5} ${cy + ry * 0.85}, ${cx + rx} ${cy + ry * 0.35}, ${cx + rx} ${cy}`,
    `C ${cx + rx} ${cy - ry * 0.45}, ${cx + sx * 0.6} ${cy - sy * 0.95}, ${cx + sx} ${cy - sy}`,
    'Z',
  ].join(' ');
  parts.push(`<path d="${path}" fill="${accent}" fill-opacity="0.10" stroke="#2563EB" stroke-width="2.6"/>`);

  // Initial virgin magnetization curve
  parts.push(`<path d="M ${cx} ${cy} Q ${cx + sx * 0.42} ${cy - sy * 0.38} ${cx + sx} ${cy - sy}" fill="none" stroke="${muted}" stroke-width="1.5" stroke-dasharray="5 4"/>`);

  // Key markers: +Bs, -Bs, +Br, -Br, +Hc, -Hc
  const pts: Array<[number, number, string, number, number, string]> = [
    [cx + sx, cy - sy, '+Bₛ (Saturation)', -54, -14, '#1D4ED8'],
    [cx - sx, cy + sy, '−Bₛ', 24, 18, '#1D4ED8'],
    [cx, cy - ry, '+Bᵣ (Retentivity)', 62, -10, '#0F766E'],
    [cx, cy + ry, '−Bᵣ', -26, 16, '#0F766E'],
    [cx - rx, cy, '−H꜀ (Coercivity)', -54, -14, '#D97706'],
    [cx + rx, cy, '+H꜀', 24, 18, '#D97706'],
  ];
  for (const [px, py, label, ox, oy, col] of pts) {
    parts.push(`<circle cx="${px}" cy="${py}" r="4.5" fill="${col}" stroke="${bg}" stroke-width="1.5"/>`);
    parts.push(`<text x="${px + ox}" y="${py + oy}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="${col}">${esc(label)}</text>`);
  }

  // Optional domain orientation boxes
  if (cfg.showDomains !== false) {
    // Saturated aligned domains
    parts.push(`<rect x="526" y="74" width="66" height="44" rx="6" fill="#EFF6FF" stroke="#3B82F6" stroke-width="1.2"/>`);
    parts.push(`<text x="559" y="88" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.5" font-weight="700" fill="#1E3A8A">Aligned</text>`);
    parts.push(`<text x="559" y="106" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#2563EB">→ → →</text>`);
    // Random domains
    parts.push(`<rect x="82" y="256" width="68" height="44" rx="6" fill="#FEF3C7" stroke="#D97706" stroke-width="1.2"/>`);
    parts.push(`<text x="116" y="270" text-anchor="middle" font-family="system-ui, sans-serif" font-size="8.5" font-weight="700" fill="#78350F">Random</text>`);
    parts.push(`<text x="116" y="288" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" fill="#B45309">↗ ← ↓</text>`);
  }
  return parts.join('');
}

function drawResistorH(cx: number, cy: number, ink: string, label: string): string {
  return `<path d="M ${cx - 32} ${cy} L ${cx - 22} ${cy} L ${cx - 17} ${cy - 10} L ${cx - 9} ${cy + 10} L ${cx - 1} ${cy - 10} L ${cx + 7} ${cy + 10} L ${cx + 15} ${cy - 10} L ${cx + 21} ${cy} L ${cx + 32} ${cy}" fill="none" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><text x="${cx}" y="${cy - 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#B45309">${esc(label)}</text>`;
}

function drawInductorH(cx: number, cy: number, ink: string, label: string): string {
  return `<path d="M ${cx - 32} ${cy} L ${cx - 24} ${cy} A 8 10 0 0 1 ${cx - 8} ${cy} A 8 10 0 0 1 ${cx + 8} ${cy} A 8 10 0 0 1 ${cx + 24} ${cy} L ${cx + 32} ${cy}" fill="none" stroke="${ink}" stroke-width="2"/><text x="${cx}" y="${cy - 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#0F766E">${esc(label)}</text>`;
}

function drawCapacitorH(cx: number, cy: number, ink: string, label: string): string {
  return `<line x1="${cx - 32}" y1="${cy}" x2="${cx - 5}" y2="${cy}" stroke="${ink}" stroke-width="2"/><line x1="${cx - 5}" y1="${cy - 15}" x2="${cx - 5}" y2="${cy + 15}" stroke="${ink}" stroke-width="2.6"/><line x1="${cx + 5}" y1="${cy - 15}" x2="${cx + 5}" y2="${cy + 15}" stroke="${ink}" stroke-width="2.6"/><line x1="${cx + 5}" y1="${cy}" x2="${cx + 32}" y2="${cy}" stroke="${ink}" stroke-width="2"/><text x="${cx}" y="${cy - 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#2563EB">${esc(label)}</text>`;
}

function renderCircuitSvg(
  cfg: StemDiagramConfig,
  ink: string,
  _muted: string,
  bg: string
): string {
  const preset = cfg.circuitPreset ?? 'rlc-series';
  const isAc = (cfg.circuitSourceType ?? 'ac') === 'ac';
  const parts: string[] = [];

  if (preset === 'wheatstone') {
    const t = {x: 340, y: 78};
    const l = {x: 190, y: 198};
    const r = {x: 490, y: 198};
    const b = {x: 340, y: 318};
    const arms: Array<[number, number, number, number, string]> = [
      [l.x, l.y, t.x, t.y, 'R₁'],
      [t.x, t.y, r.x, r.y, 'R₂'],
      [l.x, l.y, b.x, b.y, 'R₃'],
      [b.x, b.y, r.x, r.y, 'R₄'],
    ];
    for (const [x1, y1, x2, y2, lbl] of arms) {
      parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ink}" stroke-width="2.2"/>`);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      parts.push(`<rect x="${mx - 20}" y="${my - 11}" width="40" height="22" rx="5" fill="#FEF3C7" stroke="#B45309" stroke-width="1.8"/>`);
      parts.push(`<text x="${mx}" y="${my + 4}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#78350F">${lbl}</text>`);
    }
    // Galvanometer between top & bottom
    parts.push(`<line x1="${t.x}" y1="${t.y}" x2="${b.x}" y2="${b.y}" stroke="${ink}" stroke-width="1.8"/>`);
    parts.push(`<circle cx="340" cy="198" r="22" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2"/>`);
    parts.push(`<text x="340" y="203" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#1D4ED8">G</text>`);
    // Battery terminals
    parts.push(`<line x1="110" y1="${l.y}" x2="${l.x}" y2="${l.y}" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(`<line x1="${r.x}" y1="${r.y}" x2="570" y2="${r.y}" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(`<text x="100" y="${l.y + 4}" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#16A34A">+V</text>`);
    parts.push(`<text x="580" y="${r.y + 4}" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#DC2626">GND</text>`);
    parts.push(`<text x="340" y="362" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600" fill="#475569">Balanced when R₁ / R₂ = R₃ / R₄  (I_G = 0)</text>`);
    return parts.join('');
  }

  if (preset === 'oscilloscope') {
    parts.push(`<rect x="120" y="96" width="440" height="218" rx="14" fill="#0F172A" stroke="${ink}" stroke-width="2.5"/>`);
    parts.push(`<rect x="144" y="120" width="290" height="170" rx="8" fill="#022C22" stroke="#10B981" stroke-width="1.5"/>`);
    // Grid inside scope
    for (let x = 180; x < 434; x += 36) {
      parts.push(`<line x1="${x}" y1="120" x2="${x}" y2="290" stroke="#10B981" stroke-opacity="0.22" stroke-width="1"/>`);
    }
    for (let y = 148; y < 290; y += 34) {
      parts.push(`<line x1="144" y1="${y}" x2="434" y2="${y}" stroke="#10B981" stroke-opacity="0.22" stroke-width="1"/>`);
    }
    // Sine wave trace
    let d = '';
    for (let i = 0; i <= 80; i++) {
      const x = 148 + (i / 80) * 282;
      const y = 205 - Math.sin((i / 80) * Math.PI * 4) * 58;
      d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    parts.push(`<path d="${d}" fill="none" stroke="#34D399" stroke-width="2.8" stroke-linecap="round"/>`);
    // Knobs
    parts.push(`<circle cx="496" cy="156" r="20" fill="#334155" stroke="#94A3B8" stroke-width="1.8"/><text x="496" y="192" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" fill="#CBD5E1">VOLTS/DIV</text>`);
    parts.push(`<circle cx="496" cy="236" r="20" fill="#334155" stroke="#94A3B8" stroke-width="1.8"/><text x="496" y="272" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" fill="#CBD5E1">TIME/DIV</text>`);
    parts.push(`<text x="340" y="346" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600" fill="#475569">v(t) = V₀ sin(ωt)   |   f = 1 / T</text>`);
    return parts.join('');
  }

  // Series RLC or RC circuit loop
  const leftX = 138;
  const rightX = 542;
  const topY = 128;
  const botY = 290;
  parts.push(`<line x1="${leftX}" y1="${topY}" x2="210" y2="${topY}" stroke="${ink}" stroke-width="2.2"/>`);
  parts.push(drawResistorH(242, topY, ink, 'R'));
  if (preset === 'rlc-series') {
    parts.push(`<line x1="274" y1="${topY}" x2="318" y2="${topY}" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(drawInductorH(350, topY, ink, 'L'));
    parts.push(`<line x1="382" y1="${topY}" x2="426" y2="${topY}" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(drawCapacitorH(458, topY, ink, 'C'));
    parts.push(`<line x1="490" y1="${topY}" x2="${rightX}" y2="${topY}" stroke="${ink}" stroke-width="2.2"/>`);
  } else {
    parts.push(`<line x1="274" y1="${topY}" x2="408" y2="${topY}" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(drawCapacitorH(440, topY, ink, 'C'));
    parts.push(`<line x1="472" y1="${topY}" x2="${rightX}" y2="${topY}" stroke="${ink}" stroke-width="2.2"/>`);
  }
  parts.push(`<line x1="${rightX}" y1="${topY}" x2="${rightX}" y2="${botY}" stroke="${ink}" stroke-width="2.2"/>`);
  parts.push(`<line x1="${leftX}" y1="${botY}" x2="${rightX}" y2="${botY}" stroke="${ink}" stroke-width="2.2"/>`);
  parts.push(`<line x1="${leftX}" y1="${topY}" x2="${leftX}" y2="184" stroke="${ink}" stroke-width="2.2"/>`);
  parts.push(`<line x1="${leftX}" y1="234" x2="${leftX}" y2="${botY}" stroke="${ink}" stroke-width="2.2"/>`);

  // AC/DC source symbol
  parts.push(`<circle cx="${leftX}" cy="209" r="24" fill="${bg}" stroke="#D93025" stroke-width="2.2"/>`);
  if (isAc) {
    parts.push(`<path d="M ${leftX - 12} 209 Q ${leftX - 6} 197 ${leftX} 209 T ${leftX + 12} 209" fill="none" stroke="#D93025" stroke-width="2.2"/>`);
  } else {
    parts.push(`<line x1="${leftX - 10}" y1="203" x2="${leftX + 10}" y2="203" stroke="#D93025" stroke-width="2.4"/>`);
    parts.push(`<line x1="${leftX - 6}" y1="215" x2="${leftX + 6}" y2="215" stroke="#D93025" stroke-width="2.4"/>`);
  }
  parts.push(`<text x="${leftX - 36}" y="213" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#D93025">${isAc ? 'V(t)' : 'V₀'}</text>`);
  parts.push(`<text x="340" y="346" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600" fill="#475569">${preset === 'rlc-series' ? 'Z = √(R² + (X_L − X_C)²)' : 'τ = R · C  (Time Constant)'}</text>`);
  return parts.join('');
}

function renderRayOpticsSvg(
  cfg: StemDiagramConfig,
  ink: string,
  muted: string,
  _bg: string,
  accent: string
): string {
  const el = cfg.opticsElement ?? 'convex-lens';
  const ox = 340;
  const ay = 205;
  const f = Math.max(35, Math.min(110, cfg.focalLength ?? 65));
  const u = Math.max(45, Math.min(230, cfg.objectDistance ?? 150));
  const objH = 62;
  const objX = ox - u;
  const objTopY = ay - objH;
  const parts: string[] = [];

  // Principal axis
  parts.push(`<line x1="36" y1="${ay}" x2="644" y2="${ay}" stroke="${muted}" stroke-width="1.5" stroke-dasharray="6 4"/>`);

  // Optical element at x=ox
  if (el === 'convex-lens') {
    parts.push(`<path d="M ${ox} ${ay - 108} Q ${ox + 26} ${ay} ${ox} ${ay + 108} Q ${ox - 26} ${ay} ${ox} ${ay - 108}" fill="#DBEAFE" fill-opacity="0.55" stroke="#1D4ED8" stroke-width="2.2"/>`);
  } else if (el === 'concave-lens') {
    parts.push(`<path d="M ${ox - 16} ${ay - 108} L ${ox + 16} ${ay - 108} Q ${ox + 2} ${ay} ${ox + 16} ${ay + 108} L ${ox - 16} ${ay + 108} Q ${ox - 2} ${ay} ${ox - 16} ${ay - 108}" fill="#DBEAFE" fill-opacity="0.55" stroke="#1D4ED8" stroke-width="2.2"/>`);
  } else if (el === 'concave-mirror') {
    parts.push(`<path d="M ${ox - 14} ${ay - 108} Q ${ox + 20} ${ay} ${ox - 14} ${ay + 108}" fill="none" stroke="${ink}" stroke-width="3.2"/>`);
  } else {
    parts.push(`<path d="M ${ox + 14} ${ay - 108} Q ${ox - 20} ${ay} ${ox + 14} ${ay + 108}" fill="none" stroke="${ink}" stroke-width="3.2"/>`);
  }

  // Focal points
  const fPts = [
    [ox - f, 'F'],
    [ox + f, el.includes('lens') ? "F'" : ''],
    [ox - 2 * f, '2F'],
    [ox + 2 * f, el.includes('lens') ? "2F'" : ''],
  ];
  for (const [fx, lbl] of fPts) {
    if (!lbl || (fx as number) < 28 || (fx as number) > 652) continue;
    parts.push(`<circle cx="${fx}" cy="${ay}" r="3.6" fill="${ink}"/>`);
    parts.push(`<text x="${fx}" y="${ay + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">${lbl}</text>`);
  }

  // Object arrow
  parts.push(buildArrow(objX, ay, objX, objTopY, '#0F766E', 'Object', 0, -14));

  // Thin lens / mirror equation image calculation
  const isConverging = el === 'convex-lens' || el === 'concave-mirror';
  const fSigned = isConverging ? f : -f;
  const invV = 1 / fSigned - 1 / u;
  const isAtFocus = Math.abs(invV) < 0.0008;
  const v = isAtFocus ? 280 : 1 / invV;
  const m = -v / u;
  const imgX = el.includes('lens') ? ox + v : ox - v;
  const imgH = Math.max(-108, Math.min(108, objH * m));
  const imgTopY = ay + imgH;

  // Principal Ray 1: Parallel to axis -> through F (or diverging from F)
  parts.push(`<line x1="${objX}" y1="${objTopY}" x2="${ox}" y2="${objTopY}" stroke="#DC2626" stroke-width="1.8"/>`);
  if (el === 'convex-lens') {
    const slope = (ay - objTopY) / f;
    parts.push(`<line x1="${ox}" y1="${objTopY}" x2="${Math.min(640, ox + 260)}" y2="${(objTopY + slope * 260).toFixed(1)}" stroke="#DC2626" stroke-width="1.8"/>`);
    // Ray 2: straight through optical center
    const s2 = (ay - objTopY) / (ox - objX);
    parts.push(`<line x1="${objX}" y1="${objTopY}" x2="${Math.min(640, ox + 260)}" y2="${(objTopY + s2 * (260 + u)).toFixed(1)}" stroke="${accent}" stroke-width="1.8"/>`);
  } else {
    parts.push(`<line x1="${ox}" y1="${objTopY}" x2="${Math.min(640, Math.max(40, imgX))}" y2="${imgTopY.toFixed(1)}" stroke="#DC2626" stroke-width="1.8" stroke-dasharray="${v < 0 ? '5 4' : ''}"/>`);
    parts.push(`<line x1="${objX}" y1="${objTopY}" x2="${ox}" y2="${ay}" stroke="${accent}" stroke-width="1.8"/>`);
  }

  if (!isAtFocus && imgX >= 36 && imgX <= 644) {
    parts.push(buildArrow(imgX, ay, imgX, imgTopY, '#7C3AED', v > 0 ? 'Real Image' : 'Virtual', 0, imgH >= 0 ? 18 : -14));
  }

  const labelV = isAtFocus ? '∞' : `${Math.round(v)}px`;
  parts.push(`<rect x="176" y="338" width="328" height="36" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>`);
  parts.push(`<text x="340" y="360" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#1E293B">u = ${u}px  |  f = ${fSigned}px  |  v = ${labelV}  |  m = ${m.toFixed(2)}×</text>`);
  return parts.join('');
}

function renderOrganicRingSvg(
  cfg: StemDiagramConfig,
  ink: string,
  _muted: string,
  _bg: string,
  accent: string
): string {
  const mode = cfg.ringType ?? 'benzene';
  const subs = cfg.substituents ?? ['OH', '', 'NO2', '', 'CH3', ''];
  const cx = 340;
  const cy = 205;
  const r = 82;
  const parts: string[] = [];

  if (mode === 'chair') {
    const pts = [
      [cx - 110, cy + 16],
      [cx - 44, cy - 34],
      [cx + 38, cy - 8],
      [cx + 110, cy - 42],
      [cx + 48, cy + 36],
      [cx - 34, cy + 10],
    ];
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ') + ' Z';
    parts.push(`<path d="${d}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`);
    pts.forEach((p, idx) => {
      const sub = (subs[idx] || '').trim();
      if (sub) {
        parts.push(`<line x1="${p[0]}" y1="${p[1]}" x2="${p[0]}" y2="${p[1] + (idx < 3 ? -32 : 32)}" stroke="${accent}" stroke-width="2"/>`);
        parts.push(`<text x="${p[0]}" y="${p[1] + (idx < 3 ? -40 : 48)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${accent}">–${esc(sub)}</text>`);
      }
    });
    parts.push(`<text x="${cx}" y="330" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#475569">Cyclohexane Chair Conformation (Axial / Equatorial)</text>`);
    return parts.join('');
  }

  const verts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 3;
    verts.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  const poly = verts.map((v) => `${v[0].toFixed(1)},${v[1].toFixed(1)}`).join(' ');
  parts.push(`<polygon points="${poly}" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linejoin="round"/>`);

  if (mode === 'benzene') {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r * 0.58}" fill="none" stroke="${accent}" stroke-width="2.2" stroke-dasharray="6 4"/>`);
  }

  verts.forEach((v, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI) / 3;
    const sub = (subs[i] || '').trim();
    if (!sub) return;
    const ox = v[0] + 38 * Math.cos(ang);
    const oy = v[1] + 38 * Math.sin(ang);
    parts.push(`<line x1="${v[0].toFixed(1)}" y1="${v[1].toFixed(1)}" x2="${ox.toFixed(1)}" y2="${oy.toFixed(1)}" stroke="${ink}" stroke-width="2.2"/>`);
    const tx = v[0] + 58 * Math.cos(ang);
    const ty = v[1] + 58 * Math.sin(ang) + 5;
    parts.push(`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F766E">${esc(sub)}</text>`);
  });
  parts.push(`<text x="${cx}" y="352" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#475569">${mode === 'benzene' ? 'Aromatic Benzene (C₆H₆ — 6π Delocalized Electrons)' : 'Cyclohexane (C₆H₁₂)'}</text>`);
  return parts.join('');
}

function renderReactionEnergySvg(
  cfg: StemDiagramConfig,
  ink: string,
  _muted: string,
  bg: string,
  accent: string
): string {
  const exo = (cfg.reactionMode ?? 'exothermic') === 'exothermic';
  const ea = Math.max(30, Math.min(115, cfg.activationEnergy ?? 70));
  const dh = Math.max(25, Math.min(95, cfg.deltaH ?? 55));

  const reactY = exo ? 198 : 258;
  const prodY = exo ? Math.min(310, reactY + dh) : Math.max(150, reactY - dh);
  const peakY = Math.max(76, Math.min(reactY, prodY) - ea);

  const parts: string[] = [];
  parts.push(buildArrow(84, 336, 84, 62, ink, 'Energy', 0, -14, bg));
  parts.push(buildArrow(84, 336, 608, 336, ink, 'Reaction Coordinate', -52, 22, bg));

  const d = `M 110 ${reactY} L 188 ${reactY} C 240 ${reactY}, 256 ${peakY}, 316 ${peakY} C 378 ${peakY}, 402 ${prodY}, 472 ${prodY} L 570 ${prodY}`;
  parts.push(`<path d="${d}" fill="none" stroke="${exo ? '#0F766E' : '#2563EB'}" stroke-width="3" stroke-linecap="round"/>`);

  // Dashed reference lines
  parts.push(`<line x1="188" y1="${reactY}" x2="520" y2="${reactY}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4 4"/>`);
  parts.push(`<line x1="250" y1="${peakY}" x2="365" y2="${peakY}" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4 4"/>`);

  // Ea arrow
  parts.push(buildArrow(262, reactY, 262, peakY + 2, '#D97706', 'Eₐ', -24, 16, bg));
  // ΔH arrow
  parts.push(buildArrow(496, reactY, 496, prodY, accent, exo ? '−ΔH (Exo)' : '+ΔH (Endo)', 48, 0, bg));

  // Labels
  parts.push(`<text x="148" y="${reactY - 12}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${ink}">Reactants</text>`);
  parts.push(`<text x="316" y="${peakY - 14}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#B45309">Transition State (‡)</text>`);
  parts.push(`<text x="530" y="${prodY - 12}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${ink}">Products</text>`);
  return parts.join('');
}

function renderLabApparatusSvg(
  cfg: StemDiagramConfig,
  ink: string
): string {
  const mode = cfg.apparatusType ?? 'titration';
  const parts: string[] = [];

  if (mode === 'distillation') {
    // Burner + Round-bottom flask
    parts.push(`<rect x="142" y="294" width="60" height="22" rx="4" fill="#64748B" stroke="${ink}" stroke-width="1.6"/>`);
    parts.push(`<path d="M 164 294 Q 172 260 180 294 Z" fill="#F97316"/>`);
    parts.push(`<circle cx="172" cy="216" r="46" fill="#DBEAFE" fill-opacity="0.65" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(`<rect x="160" y="138" width="24" height="36" fill="#F8FAFC" stroke="${ink}" stroke-width="2.2"/>`);
    // Thermometer
    parts.push(`<line x1="172" y1="90" x2="172" y2="172" stroke="#DC2626" stroke-width="2.4"/>`);
    // Liebig condenser tube (angled)
    parts.push(`<line x1="184" y1="148" x2="438" y2="232" stroke="${ink}" stroke-width="8" stroke-linecap="round"/>`);
    parts.push(`<line x1="184" y1="148" x2="438" y2="232" stroke="#E0F2FE" stroke-width="4" stroke-linecap="round"/>`);
    parts.push(`<rect x="235" y="160" width="152" height="36" rx="8" transform="rotate(18 310 178)" fill="#BAE6FD" fill-opacity="0.45" stroke="#0284C7" stroke-width="1.8"/>`);
    // Receiving conical flask
    parts.push(`<polygon points="448,242 468,242 496,316 420,316" fill="#DCFCE7" fill-opacity="0.7" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>`);
    parts.push(`<text x="172" y="82" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#DC2626">Thermometer</text>`);
    parts.push(`<text x="316" y="148" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0369A1">Liebig Condenser</text>`);
    parts.push(`<text x="458" y="340" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#15803D">Distillate</text>`);
    return parts.join('');
  }

  // Titration burette + stand + conical flask
  parts.push(`<rect x="214" y="326" width="196" height="12" rx="3" fill="#475569"/>`);
  parts.push(`<line x1="252" y1="54" x2="252" y2="326" stroke="${ink}" stroke-width="4.5"/>`);
  parts.push(`<line x1="252" y1="138" x2="340" y2="138" stroke="${ink}" stroke-width="3.2"/>`);
  // Burette body
  parts.push(`<rect x="330" y="64" width="20" height="156" rx="3" fill="#E0F2FE" stroke="${ink}" stroke-width="2"/>`);
  for (let y = 80; y < 206; y += 14) {
    parts.push(`<line x1="330" y1="${y}" x2="340" y2="${y}" stroke="${ink}" stroke-width="1"/>`);
  }
  // Stopcock & tip
  parts.push(`<rect x="322" y="220" width="36" height="10" rx="3" fill="#D97706" stroke="${ink}" stroke-width="1.4"/>`);
  parts.push(`<polygon points="336,230 344,230 341,252 339,252" fill="#E0F2FE" stroke="${ink}" stroke-width="1.4"/>`);
  // Falling droplet
  parts.push(`<circle cx="340" cy="264" r="3" fill="#0284C7"/>`);
  // Conical flask
  parts.push(`<polygon points="326,274 354,274 394,326 286,326" fill="#FCE7F3" fill-opacity="0.72" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>`);
  parts.push(`<text x="414" y="138" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#0369A1">Burette (Titrant)</text>`);
  parts.push(`<text x="414" y="228" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#B45309">Stopcock</text>`);
  parts.push(`<text x="414" y="310" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#9D174D">Conical Flask (Analyte)</text>`);
  return parts.join('');
}

function renderDataStructureSvg(
  cfg: StemDiagramConfig,
  ink: string
): string {
  const dsType = cfg.dsType ?? 'bst';
  const raw = (cfg.dsInput ?? '50, 30, 70, 20, 40, 60, 80')
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 11);
  const parts: string[] = [];

  if (dsType === 'linked-list') {
    const items = raw.slice(0, 6);
    const w = 74;
    const gap = 28;
    const total = items.length * (w + gap) - gap;
    let x = Math.max(24, (680 - total) / 2);
    const y = 178;
    items.forEach((val, idx) => {
      parts.push(`<rect x="${x}" y="${y}" width="${w}" height="44" rx="6" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2"/>`);
      parts.push(`<line x1="${x + 48}" y1="${y}" x2="${x + 48}" y2="${y + 44}" stroke="#1D4ED8" stroke-width="1.6"/>`);
      parts.push(`<text x="${x + 24}" y="${y + 27}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#1E3A8A">${esc(val)}</text>`);
      parts.push(`<circle cx="${x + 61}" cy="${y + 22}" r="3.5" fill="#1D4ED8"/>`);
      if (idx < items.length - 1) {
        parts.push(buildArrow(x + 65, y + 22, x + w + gap - 2, y + 22, ink, ''));
      } else {
        parts.push(`<text x="${x + w + 18}" y="${y + 26}" font-family="monospace" font-size="11.5" font-weight="700" fill="#64748B">NULL</text>`);
      }
      x += w + gap;
    });
    return parts.join('');
  }

  if (dsType === 'stack') {
    const items = raw.slice(0, 6);
    const w = 136;
    const h = 38;
    const sx = 272;
    const baseY = 326;
    parts.push(`<path d="M ${sx - 6} ${baseY - h * items.length - 12} L ${sx - 6} ${baseY + 6} L ${sx + w + 6} ${baseY + 6} L ${sx + w + 6} ${baseY - h * items.length - 12}" fill="none" stroke="${ink}" stroke-width="2.6"/>`);
    items.forEach((val, idx) => {
      const y = baseY - (idx + 1) * h;
      const isTop = idx === items.length - 1;
      parts.push(`<rect x="${sx}" y="${y + 2}" width="${w}" height="${h - 4}" rx="5" fill="${isTop ? '#FEF3C7' : '#DBEAFE'}" stroke="${isTop ? '#D97706' : '#2563EB'}" stroke-width="1.8"/>`);
      parts.push(`<text x="${sx + w / 2}" y="${y + 24}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="${ink}">${esc(val)}</text>`);
      if (isTop) {
        parts.push(buildArrow(sx - 56, y + 19, sx - 12, y + 19, '#D97706', 'TOP', -52, 0));
      }
    });
    return parts.join('');
  }

  if (dsType === 'queue') {
    const items = raw.slice(0, 6);
    const w = 72;
    const gap = 8;
    const total = items.length * (w + gap) - gap;
    let x = Math.max(40, (680 - total) / 2);
    const y = 176;
    parts.push(`<line x1="${x - 8}" y1="${y - 8}" x2="${x + total + 8}" y2="${y - 8}" stroke="${ink}" stroke-width="2.2"/>`);
    parts.push(`<line x1="${x - 8}" y1="${y + 56}" x2="${x + total + 8}" y2="${y + 56}" stroke="${ink}" stroke-width="2.2"/>`);
    items.forEach((val, idx) => {
      parts.push(`<rect x="${x}" y="${y}" width="${w}" height="48" rx="6" fill="#DCFCE7" stroke="#15803D" stroke-width="1.8"/>`);
      parts.push(`<text x="${x + w / 2}" y="${y + 29}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" fill="#14532D">${esc(val)}</text>`);
      if (idx === 0) parts.push(`<text x="${x + w / 2}" y="${y - 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#15803D">FRONT</text>`);
      if (idx === items.length - 1) parts.push(`<text x="${x + w / 2}" y="${y + 76}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B45309">REAR</text>`);
      x += w + gap;
    });
    return parts.join('');
  }

  // Binary Search Tree built from numeric input
  interface BstNode {
    v: number;
    l?: BstNode;
    r?: BstNode;
    x: number;
    y: number;
  }
  const nums = raw.map((s) => Number(s)).filter((n) => Number.isFinite(n));
  if (nums.length === 0) nums.push(50, 30, 70, 20, 40, 60, 80);
  const insert = (root: BstNode | undefined, v: number): BstNode => {
    if (!root) return {v, x: 0, y: 0};
    if (v < root.v) root.l = insert(root.l, v);
    else if (v > root.v) root.r = insert(root.r, v);
    return root;
  };
  let root: BstNode | undefined;
  for (const n of nums.slice(0, 11)) root = insert(root, n);

  const layout = (node: BstNode | undefined, x: number, y: number, spread: number) => {
    if (!node) return;
    node.x = x;
    node.y = y;
    layout(node.l, x - spread, y + 72, spread * 0.52);
    layout(node.r, x + spread, y + 72, spread * 0.52);
  };
  layout(root, 340, 84, 152);

  const drawEdges = (n: BstNode | undefined) => {
    if (!n) return;
    if (n.l) {
      parts.push(`<line x1="${n.x}" y1="${n.y}" x2="${n.l.x}" y2="${n.l.y}" stroke="${ink}" stroke-width="2"/>`);
      drawEdges(n.l);
    }
    if (n.r) {
      parts.push(`<line x1="${n.x}" y1="${n.y}" x2="${n.r.x}" y2="${n.r.y}" stroke="${ink}" stroke-width="2"/>`);
      drawEdges(n.r);
    }
  };
  const drawNodes = (n: BstNode | undefined) => {
    if (!n) return;
    parts.push(`<circle cx="${n.x}" cy="${n.y}" r="22" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2.2"/>`);
    parts.push(`<text x="${n.x}" y="${n.y + 5}" text-anchor="middle" font-family="monospace" font-size="12.5" font-weight="700" fill="#1E3A8A">${n.v}</text>`);
    drawNodes(n.l);
    drawNodes(n.r);
  };
  drawEdges(root);
  drawNodes(root);
  return parts.join('');
}

function renderNormalDistSvg(
  cfg: StemDiagramConfig,
  ink: string
): string {
  const mean = cfg.distMean ?? 0;
  const sigma = Math.max(0.1, cfg.distSigma ?? 1);
  const cx = 340;
  const baseY = 304;
  const scaleX = 76;
  const scaleY = 200;
  const pdf = (z: number) => Math.exp(-0.5 * z * z);
  const parts: string[] = [];

  if (cfg.showSigmaRegions !== false) {
    const bands: Array<[number, number, string, string]> = [
      [-3, 3, '#DBEAFE', '99.7%'],
      [-2, 2, '#93C5FD', '95%'],
      [-1, 1, '#3B82F6', '68%'],
    ];
    for (const [z1, z2, fill] of bands) {
      let d = `M ${(cx + z1 * scaleX).toFixed(1)} ${baseY}`;
      for (let i = 0; i <= 40; i++) {
        const z = z1 + (i / 40) * (z2 - z1);
        d += ` L ${(cx + z * scaleX).toFixed(1)} ${(baseY - pdf(z) * scaleY).toFixed(1)}`;
      }
      d += ` L ${(cx + z2 * scaleX).toFixed(1)} ${baseY} Z`;
      parts.push(`<path d="${d}" fill="${fill}" fill-opacity="0.45"/>`);
    }
  }

  let curve = '';
  for (let i = 0; i <= 120; i++) {
    const z = -3.6 + (i / 120) * 7.2;
    const x = cx + z * scaleX;
    const y = baseY - pdf(z) * scaleY;
    curve += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  parts.push(`<path d="${curve}" fill="none" stroke="#1E3A8A" stroke-width="2.6"/>`);
  parts.push(`<line x1="48" y1="${baseY}" x2="632" y2="${baseY}" stroke="${ink}" stroke-width="2"/>`);

  for (let z = -3; z <= 3; z++) {
    const x = cx + z * scaleX;
    parts.push(`<line x1="${x}" y1="${baseY}" x2="${x}" y2="${baseY - (z === 0 ? scaleY : pdf(z) * scaleY)}" stroke="${ink}" stroke-width="1" stroke-dasharray="3 3" stroke-opacity="0.6"/>`);
    const label = z === 0 ? `μ (${mean})` : `${mean + z * sigma}`;
    parts.push(`<text x="${x}" y="${baseY + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">${esc(label)}</text>`);
  }
  parts.push(`<text x="${cx}" y="${baseY - 72}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#FFFFFF">68%</text>`);
  parts.push(`<text x="${cx - 114}" y="${baseY - 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#1E3A8A">13.5%</text>`);
  parts.push(`<text x="${cx + 114}" y="${baseY - 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#1E3A8A">13.5%</text>`);
  return parts.join('');
}

function renderLogicGateSvg(
  cfg: StemDiagramConfig,
  ink: string
): string {
  const g = cfg.gateType ?? 'XOR';
  const inA = cfg.gateInputA || 'A';
  const inB = cfg.gateInputB || 'B';
  const gx = 160;
  const gy = 148;
  const parts: string[] = [];

  if (g === 'NOT') {
    parts.push(`<line x1="88" y1="202" x2="${gx}" y2="202" stroke="${ink}" stroke-width="2.4"/>`);
    parts.push(`<text x="76" y="207" text-anchor="end" font-family="monospace" font-size="14" font-weight="700" fill="${ink}">${esc(inA)}</text>`);
    parts.push(`<polygon points="${gx},152 ${gx},252 ${gx + 92},202" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2.6"/>`);
    parts.push(`<circle cx="${gx + 100}" cy="202" r="8" fill="#FFFFFF" stroke="#1D4ED8" stroke-width="2.4"/>`);
    parts.push(`<line x1="${gx + 108}" y1="202" x2="328" y2="202" stroke="${ink}" stroke-width="2.4"/>`);
    parts.push(`<text x="338" y="207" font-family="monospace" font-size="14" font-weight="700" fill="#0F766E">¬${esc(inA)}</text>`);
  } else {
    parts.push(`<line x1="88" y1="176" x2="${gx + 10}" y2="176" stroke="${ink}" stroke-width="2.4"/>`);
    parts.push(`<line x1="88" y1="228" x2="${gx + 10}" y2="228" stroke="${ink}" stroke-width="2.4"/>`);
    parts.push(`<text x="76" y="181" text-anchor="end" font-family="monospace" font-size="14" font-weight="700" fill="${ink}">${esc(inA)}</text>`);
    parts.push(`<text x="76" y="233" text-anchor="end" font-family="monospace" font-size="14" font-weight="700" fill="${ink}">${esc(inB)}</text>`);

    if (g === 'AND' || g === 'NAND') {
      parts.push(`<path d="M ${gx} ${gy} L ${gx + 54} ${gy} A 54 54 0 0 1 ${gx + 54} ${gy + 108} L ${gx} ${gy + 108} Z" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2.6"/>`);
    } else {
      if (g === 'XOR') {
        parts.push(`<path d="M ${gx - 12} ${gy} Q ${gx + 16} ${gy + 54} ${gx - 12} ${gy + 108}" fill="none" stroke="#1D4ED8" stroke-width="2.6"/>`);
      }
      parts.push(`<path d="M ${gx} ${gy} Q ${gx + 26} ${gy + 54} ${gx} ${gy + 108} Q ${gx + 76} ${gy + 108} ${gx + 114} ${gy + 54} Q ${gx + 76} ${gy} ${gx} ${gy} Z" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2.6"/>`);
    }

    const inverted = g === 'NAND' || g === 'NOR';
    if (inverted) {
      parts.push(`<circle cx="${gx + 118}" cy="${gy + 54}" r="8" fill="#FFFFFF" stroke="#1D4ED8" stroke-width="2.4"/>`);
    }
    parts.push(`<line x1="${gx + (inverted ? 126 : 112)}" y1="${gy + 54}" x2="334" y2="${gy + 54}" stroke="${ink}" stroke-width="2.4"/>`);
    parts.push(`<text x="342" y="${gy + 59}" font-family="monospace" font-size="14" font-weight="700" fill="#0F766E">Y</text>`);
  }

  // Truth table
  const tx = 442;
  const ty = 122;
  parts.push(`<rect x="${tx}" y="${ty}" width="176" height="162" rx="8" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.4"/>`);
  parts.push(`<text x="${tx + 88}" y="${ty + 22}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#1E293B">${g} Truth Table</text>`);
  const evalGate = (a: number, b: number) => {
    switch (g) {
      case 'AND': return a & b;
      case 'OR': return a | b;
      case 'XOR': return a ^ b;
      case 'NAND': return 1 - (a & b);
      case 'NOR': return 1 - (a | b);
      case 'NOT': return 1 - a;
    }
  };
  const rows = g === 'NOT' ? [[0, 0], [1, 0]] : [[0, 0], [0, 1], [1, 0], [1, 1]];
  parts.push(`<text x="${tx + 36}" y="${ty + 46}" font-family="monospace" font-size="11.5" font-weight="700" fill="#475569">${esc(inA)}</text>`);
  if (g !== 'NOT') {
    parts.push(`<text x="${tx + 86}" y="${ty + 46}" font-family="monospace" font-size="11.5" font-weight="700" fill="#475569">${esc(inB)}</text>`);
  }
  parts.push(`<text x="${tx + 136}" y="${ty + 46}" font-family="monospace" font-size="11.5" font-weight="700" fill="#0F766E">Y</text>`);
  parts.push(`<line x1="${tx + 14}" y1="${ty + 54}" x2="${tx + 162}" y2="${ty + 54}" stroke="#CBD5E1"/>`);
  rows.forEach(([a, b], i) => {
    const ry = ty + 74 + i * 22;
    parts.push(`<text x="${tx + 36}" y="${ry}" font-family="monospace" font-size="12" fill="#1E293B">${a}</text>`);
    if (g !== 'NOT') {
      parts.push(`<text x="${tx + 86}" y="${ry}" font-family="monospace" font-size="12" fill="#1E293B">${b}</text>`);
    }
    const yVal = evalGate(a, b);
    parts.push(`<text x="${tx + 136}" y="${ry}" font-family="monospace" font-size="12" font-weight="800" fill="${yVal ? '#0F766E' : '#94A3B8'}">${yVal}</text>`);
  });
  return parts.join('');
}

/**
 * Render any parametric StemDiagramConfig to a self-contained crisp offline SVG string.
 */
export function renderStemDiagramToSvg(
  config: StemDiagramConfig,
  width = 680,
  height = 400,
  darkMode = false,
  visualStyle: DiagramVisualStyle = 'clean'
): string {
  const bg = darkMode ? '#111723' : '#FFFFFF';
  const ink = darkMode ? '#E2E8F0' : '#1E293B';
  const muted = darkMode ? '#64748B' : '#94A3B8';
  const accent = darkMode ? '#F472B6' : '#D93025';
  const filterId = 'ff-stem-sketch';

  let body = '';
  switch (config.kind) {
    case 'pulley':
      body = renderPulleySvg(config, ink, muted, bg, accent);
      break;
    case 'magnetic-compass':
      body = renderMagneticCompassSvg(config, ink, muted, bg, accent);
      break;
    case 'bh-hysteresis':
      body = renderBhHysteresisSvg(config, ink, muted, bg, accent);
      break;
    case 'circuit':
      body = renderCircuitSvg(config, ink, muted, bg);
      break;
    case 'ray-optics':
      body = renderRayOpticsSvg(config, ink, muted, bg, accent);
      break;
    case 'organic-ring':
      body = renderOrganicRingSvg(config, ink, muted, bg, accent);
      break;
    case 'reaction-energy':
      body = renderReactionEnergySvg(config, ink, muted, bg, accent);
      break;
    case 'lab-apparatus':
      body = renderLabApparatusSvg(config, ink);
      break;
    case 'data-structure':
      body = renderDataStructureSvg(config, ink);
      break;
    case 'normal-dist':
      body = renderNormalDistSvg(config, ink);
      break;
    case 'logic-gates':
      body = renderLogicGateSvg(config, ink);
      break;
    default:
      body = renderExtraStemSvg(config, ink, muted, bg, accent) ?? '';
      break;
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 400" width="${width}" height="${height}">`,
    visualStyle === 'sketch' ? `<defs>${getSketchFilterDef(filterId)}</defs>` : '',
    `<rect x="0" y="0" width="680" height="400" rx="8" fill="${bg}"/>`,
    config.title
      ? `<text x="18" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700" fill="${ink}">${esc(config.title)}</text>`
      : '',
    `<g${visualStyle === 'sketch' ? ` filter="url(#${filterId})"` : ''}>${body}</g>`,
    `</svg>`,
  ].join('');
}
