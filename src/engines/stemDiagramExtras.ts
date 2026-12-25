/**
 * Extended Parametric STEM Diagram Builders (+13 live-adjustable offline SVG builders).
 *
 * Adds:
 *  Physics (5): projectile-motion, wave-interference, bohr-atom, pv-diagram, pendulum-shm
 *  Chemistry (3): titration-curve, lewis-vsepr, phase-diagram
 *  Biology & Medicine (2): enzyme-kinetics, ecg-wave
 *  CS, Math & Data (3): function-plotter, unit-circle, confusion-matrix
 */
import type {StemDiagramCategory, StemDiagramConfig, StemDiagramKind} from '../types/document';

export interface StemExtraMeta {
  kind: StemDiagramKind;
  category: StemDiagramCategory;
  label: string;
  shortHint: string;
  defaultConfig: StemDiagramConfig;
}

export const STEM_EXTRA_CATALOG: StemExtraMeta[] = [
  // Physics (+5)
  {
    kind: 'projectile-motion',
    category: 'physics',
    label: 'Projectile Motion',
    shortHint: 'Parabolic trajectory with range, apex & velocity vectors',
    defaultConfig: {
      kind: 'projectile-motion',
      category: 'physics',
      title: 'Projectile Motion Trajectory',
      projSpeed: 28,
      projAngleDeg: 45,
      projGravity: 9.8,
      showProjVectors: true,
    },
  },
  {
    kind: 'wave-interference',
    category: 'physics',
    label: 'Wave Interference',
    shortHint: 'Superposition of two waves with phase & beat sum',
    defaultConfig: {
      kind: 'wave-interference',
      category: 'physics',
      title: 'Wave Superposition & Interference',
      waveFreq1: 2,
      waveFreq2: 3,
      wavePhaseDeg: 0,
      showWaveSum: true,
    },
  },
  {
    kind: 'bohr-atom',
    category: 'physics',
    label: 'Bohr Atom Model',
    shortHint: 'Electron shells (Z = 1..20) & quantum transition arrow',
    defaultConfig: {
      kind: 'bohr-atom',
      category: 'physics',
      title: 'Bohr Atomic Shell Model',
      atomicNumber: 6,
      showTransition: true,
      transitionFrom: 3,
      transitionTo: 2,
    },
  },
  {
    kind: 'pv-diagram',
    category: 'physics',
    label: 'P–V Thermo Diagram',
    shortHint: 'Isothermal, Adiabatic, Isobaric, Isochoric & Carnot cycle',
    defaultConfig: {
      kind: 'pv-diagram',
      category: 'physics',
      title: 'Thermodynamic P–V Diagram',
      pvProcess: 'carnot',
      pvRatio: 3,
      pvGamma: 1.4,
    },
  },
  {
    kind: 'pendulum-shm',
    category: 'physics',
    label: 'Pendulum & SHM',
    shortHint: 'Simple pendulum with live period T = 2π√(L/g) & sine trace',
    defaultConfig: {
      kind: 'pendulum-shm',
      category: 'physics',
      title: 'Simple Pendulum & SHM',
      pendulumLengthM: 1.0,
      pendulumAngleDeg: 28,
      showShmWave: true,
    },
  },

  // Chemistry (+3)
  {
    kind: 'titration-curve',
    category: 'chemistry',
    label: 'Titration Curve',
    shortHint: 'Strong/weak acid-base & diprotic pH curves with Eq point',
    defaultConfig: {
      kind: 'titration-curve',
      category: 'chemistry',
      title: 'Acid–Base Titration Curve',
      titrationType: 'weak-acid',
      titrationPka: 4.76,
      titrationEqVol: 25,
    },
  },
  {
    kind: 'lewis-vsepr',
    category: 'chemistry',
    label: 'VSEPR Geometry',
    shortHint: '3D molecular shape, bond angles, lone pairs & hybridization',
    defaultConfig: {
      kind: 'lewis-vsepr',
      category: 'chemistry',
      title: 'VSEPR Molecular Geometry',
      vseprShape: 'tetrahedral',
      showLonePairs: true,
    },
  },
  {
    kind: 'phase-diagram',
    category: 'chemistry',
    label: 'P–T Phase Diagram',
    shortHint: 'Solid/Liquid/Gas regions, triple & critical points',
    defaultConfig: {
      kind: 'phase-diagram',
      category: 'chemistry',
      title: 'P–T Phase Diagram',
      phaseSubstance: 'water',
      phaseProbeT: 58,
      phaseProbeP: 55,
    },
  },

  // Biology & Medicine (+2)
  {
    kind: 'enzyme-kinetics',
    category: 'biology',
    label: 'Enzyme Kinetics',
    shortHint: 'Michaelis–Menten & Lineweaver–Burk with inhibitors',
    defaultConfig: {
      kind: 'enzyme-kinetics',
      category: 'biology',
      title: 'Enzyme Kinetics (Michaelis–Menten)',
      kineticsView: 'michaelis',
      enzymeVmax: 100,
      enzymeKm: 25,
      inhibitor: 'competitive',
    },
  },
  {
    kind: 'ecg-wave',
    category: 'biology',
    label: 'ECG Waveform',
    shortHint: 'P–QRS–T cardiac trace with rhythm presets & mm grid',
    defaultConfig: {
      kind: 'ecg-wave',
      category: 'biology',
      title: 'Normal Sinus ECG (Lead II)',
      ecgRhythm: 'normal',
      ecgBpm: 75,
      showEcgLabels: true,
    },
  },

  // CS, Math & Data (+3)
  {
    kind: 'function-plotter',
    category: 'cs-math',
    label: 'Function Plotter',
    shortHint: 'Live curve, tangent slope line & shaded definite integral',
    defaultConfig: {
      kind: 'function-plotter',
      category: 'cs-math',
      title: 'Function Plot, Tangent & Integral',
      plotFn: 'quadratic',
      plotA: 0.4,
      plotB: 0,
      plotC: -1,
      showTangent: true,
      tangentX: 1.5,
      showIntegral: true,
    },
  },
  {
    kind: 'unit-circle',
    category: 'cs-math',
    label: 'Unit Circle (Trig)',
    shortHint: 'Angle θ, cos/sin projections, tan line & radians',
    defaultConfig: {
      kind: 'unit-circle',
      category: 'cs-math',
      title: 'Trigonometry Unit Circle',
      unitAngleDeg: 35,
      showTanLine: true,
    },
  },
  {
    kind: 'confusion-matrix',
    category: 'cs-math',
    label: 'Confusion Matrix',
    shortHint: 'ML 2×2 matrix computing Accuracy, Precision, Recall & F1',
    defaultConfig: {
      kind: 'confusion-matrix',
      category: 'cs-math',
      title: 'ML Confusion Matrix & Metrics',
      cmTP: 82,
      cmFP: 12,
      cmFN: 9,
      cmTN: 97,
    },
  },
];

function esc(s: string | number | undefined): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ELEMENTS = [
  '', 'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne',
  'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca',
];

function drawAxes(
  x0: number,
  y0: number,
  w: number,
  h: number,
  xLabel: string,
  yLabel: string,
  ink: string,
  muted: string
): string {
  return [
    `<line x1="${x0}" y1="${y0 + h}" x2="${x0 + w}" y2="${y0 + h}" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`,
    `<line x1="${x0}" y1="${y0 + h}" x2="${x0}" y2="${y0}" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`,
    `<polygon points="${x0 + w + 2},${y0 + h} ${x0 + w - 7},${y0 + h - 4} ${x0 + w - 7},${y0 + h + 4}" fill="${ink}"/>`,
    `<polygon points="${x0},${y0 - 2} ${x0 - 4},${y0 + 7} ${x0 + 4},${y0 + 7}" fill="${ink}"/>`,
    `<text x="${x0 + w - 4}" y="${y0 + h + 22}" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600" fill="${muted}">${esc(xLabel)}</text>`,
    `<text x="${x0 - 10}" y="${y0 + 10}" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="600" fill="${muted}">${esc(yLabel)}</text>`,
  ].join('');
}

function renderProjectile(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const v0 = Math.max(8, Math.min(50, cfg.projSpeed ?? 28));
  const deg = Math.max(10, Math.min(82, cfg.projAngleDeg ?? 45));
  const g = Math.max(1.6, Math.min(20, cfg.projGravity ?? 9.8));
  const rad = (deg * Math.PI) / 180;
  const vx = v0 * Math.cos(rad);
  const vy = v0 * Math.sin(rad);
  const tFlight = (2 * vy) / g;
  const range = vx * tFlight;
  const hMax = (vy * vy) / (2 * g);

  const ox = 72;
  const oy = 335;
  const plotW = 540;
  const plotH = 250;
  const maxRefX = Math.max(range * 1.12, 60);
  const maxRefY = Math.max(hMax * 1.25, 25);
  const sx = (x: number) => ox + (x / maxRefX) * plotW;
  const sy = (y: number) => oy - (y / maxRefY) * plotH;

  const pts: string[] = [];
  for (let i = 0; i <= 50; i++) {
    const t = (i / 50) * tFlight;
    const x = vx * t;
    const y = vy * t - 0.5 * g * t * t;
    pts.push(`${sx(x).toFixed(1)},${sy(Math.max(0, y)).toFixed(1)}`);
  }

  const apexX = sx(range / 2);
  const apexY = sy(hMax);
  const landX = sx(range);
  const showVec = cfg.showProjVectors !== false;
  const vecAngle = Math.atan2(sy(vy * 0.1) - oy, sx(vx * 0.1) - ox);

  return [
    drawAxes(ox, oy - plotH, plotW, plotH, 'Horizontal Distance x (m)', 'y (m)', ink, muted),
    `<polyline points="${pts.join(' ')}" fill="none" stroke="${accent}" stroke-width="2.8" stroke-dasharray="6,3"/>`,
    `<line x1="${apexX.toFixed(1)}" y1="${apexY.toFixed(1)}" x2="${apexX.toFixed(1)}" y2="${oy}" stroke="#0284C7" stroke-width="1.4" stroke-dasharray="4,4"/>`,
    `<circle cx="${apexX.toFixed(1)}" cy="${apexY.toFixed(1)}" r="4.5" fill="#0284C7"/>`,
    `<text x="${apexX.toFixed(1)}" y="${(apexY - 12).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0284C7">H = ${hMax.toFixed(1)} m</text>`,
    `<circle cx="${landX.toFixed(1)}" cy="${oy}" r="4.5" fill="${accent}"/>`,
    `<text x="${landX.toFixed(1)}" y="${oy + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="${accent}">R = ${range.toFixed(1)} m</text>`,
    showVec
      ? `<line x1="${ox}" y1="${oy}" x2="${(ox + 68 * Math.cos(vecAngle)).toFixed(1)}" y2="${(oy + 68 * Math.sin(vecAngle)).toFixed(1)}" stroke="#0F766E" stroke-width="2.4"/><circle cx="${ox}" cy="${oy}" r="4" fill="#0F766E"/><text x="${(ox + 72 * Math.cos(vecAngle) + 6).toFixed(1)}" y="${(oy + 72 * Math.sin(vecAngle)).toFixed(1)}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0F766E">v₀=${v0} m/s (${deg}°)</text>`
      : '',
    showVec
      ? `<line x1="${apexX.toFixed(1)}" y1="${apexY.toFixed(1)}" x2="${(apexX + 46).toFixed(1)}" y2="${apexY.toFixed(1)}" stroke="#16A34A" stroke-width="2"/><text x="${(apexX + 50).toFixed(1)}" y="${(apexY + 4).toFixed(1)}" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#16A34A">vₓ=${vx.toFixed(1)}</text>`
      : '',
    `<rect x="445" y="42" width="212" height="58" rx="8" fill="${bg}" stroke="${muted}" stroke-width="1"/>`,
    `<text x="458" y="61" font-family="monospace" font-size="11" fill="${ink}">Time T = ${tFlight.toFixed(2)} s</text>`,
    `<text x="458" y="77" font-family="monospace" font-size="11" fill="${ink}">g = ${g.toFixed(1)} m/s² | θ = ${deg}°</text>`,
    `<text x="458" y="93" font-family="monospace" font-size="11" fill="${ink}">vₓ=${vx.toFixed(1)}  vᵧ₀=${vy.toFixed(1)} m/s</text>`,
  ].join('');
}

function renderWaveInterference(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const f1 = Math.max(1, Math.min(8, cfg.waveFreq1 ?? 2));
  const f2 = Math.max(1, Math.min(8, cfg.waveFreq2 ?? 3));
  const phi = ((cfg.wavePhaseDeg ?? 0) * Math.PI) / 180;
  const showSum = cfg.showWaveSum !== false;

  const x0 = 56;
  const w = 590;
  const mid1 = 128;
  const mid2 = 278;
  const p1: string[] = [];
  const p2: string[] = [];
  const ps: string[] = [];

  for (let i = 0; i <= 140; i++) {
    const t = i / 140;
    const x = x0 + t * w;
    const y1 = Math.sin(2 * Math.PI * f1 * t);
    const y2 = Math.sin(2 * Math.PI * f2 * t + phi);
    p1.push(`${x.toFixed(1)},${(mid1 - y1 * 42).toFixed(1)}`);
    p2.push(`${x.toFixed(1)},${(mid1 - y2 * 42).toFixed(1)}`);
    ps.push(`${x.toFixed(1)},${(mid2 - (y1 + y2) * 32).toFixed(1)}`);
  }

  return [
    `<line x1="${x0}" y1="${mid1}" x2="${x0 + w}" y2="${mid1}" stroke="${muted}" stroke-width="1" stroke-dasharray="4,4"/>`,
    `<line x1="${x0}" y1="${mid2}" x2="${x0 + w}" y2="${mid2}" stroke="${muted}" stroke-width="1" stroke-dasharray="4,4"/>`,
    `<text x="${x0}" y="66" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#0284C7">y₁ (f₁=${f1} Hz)</text>`,
    `<text x="${x0 + 130}" y="66" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#D97706">y₂ (f₂=${f2} Hz, φ=${cfg.wavePhaseDeg ?? 0}°)</text>`,
    `<polyline points="${p1.join(' ')}" fill="none" stroke="#0284C7" stroke-width="2.1" stroke-opacity="0.9"/>`,
    `<polyline points="${p2.join(' ')}" fill="none" stroke="#D97706" stroke-width="2.1" stroke-opacity="0.9"/>`,
    showSum
      ? `<text x="${x0}" y="206" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${accent}">Resultant Superposition: y₁ + y₂ (Beat |f₁−f₂| = ${Math.abs(f1 - f2)} Hz)</text><polyline points="${ps.join(' ')}" fill="none" stroke="${accent}" stroke-width="2.6"/>`
      : `<text x="${x0}" y="278" font-family="system-ui, sans-serif" font-size="11.5" fill="${muted}">Enable Sum Wave to inspect interference</text>`,
    `<rect x="470" y="346" width="176" height="32" rx="6" fill="${bg}" stroke="${muted}" stroke-width="0.9"/>`,
    `<text x="558" y="366" text-anchor="middle" font-family="monospace" font-size="10.5" fill="${ink}">${f1 === f2 ? (Math.abs((cfg.wavePhaseDeg ?? 0) % 360) === 180 ? 'Destructive!' : 'Constructive!') : `Beat = ${Math.abs(f1 - f2)} Hz`}</text>`,
  ].join('');
}

function renderBohrAtom(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const z = Math.max(1, Math.min(20, Math.round(cfg.atomicNumber ?? 6)));
  const sym = ELEMENTS[z] || `Z${z}`;
  const caps = [2, 8, 8, 2];
  let rem = z;
  const shells: number[] = [];
  for (const cap of caps) {
    if (rem <= 0) break;
    const take = Math.min(cap, rem);
    shells.push(take);
    rem -= take;
  }

  const cx = 250;
  const cy = 205;
  const radii = [46, 84, 120, 152];
  const out: string[] = [];

  // Orbit rings
  shells.forEach((count, si) => {
    const r = radii[si];
    out.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${muted}" stroke-width="1.5" stroke-dasharray="4,3"/>`);
    out.push(`<text x="${cx + r + 5}" y="${cy + 4}" font-family="monospace" font-size="9.5" fill="${muted}">n=${si + 1}</text>`);
    for (let ei = 0; ei < count; ei++) {
      const ang = (ei / count) * Math.PI * 2 - Math.PI / 2;
      const ex = cx + r * Math.cos(ang);
      const ey = cy + r * Math.sin(ang);
      out.push(`<circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="6" fill="${si === shells.length - 1 ? '#0F766E' : '#0284C7'}" stroke="${bg}" stroke-width="1.5"/>`);
    }
  });

  // Optional transition arrow
  if (cfg.showTransition !== false) {
    const fromN = Math.max(2, Math.min(4, cfg.transitionFrom ?? 3));
    const toN = Math.max(1, Math.min(fromN - 1, cfg.transitionTo ?? 2));
    const rFrom = radii[fromN - 1];
    const rTo = radii[toN - 1];
    const ang = -Math.PI / 4;
    const x1 = cx + rFrom * Math.cos(ang);
    const y1 = cy + rFrom * Math.sin(ang);
    const x2 = cx + rTo * Math.cos(ang);
    const y2 = cy + rTo * Math.sin(ang);
    out.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${accent}" stroke-width="2.5"/>`);
    out.push(`<circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="4" fill="${accent}"/>`);
    out.push(`<text x="${(x1 + 14).toFixed(1)}" y="${(y1 - 6).toFixed(1)}" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="${accent}">Photon (n=${fromN}→${toN})</text>`);
  }

  // Nucleus
  out.push(`<circle cx="${cx}" cy="${cy}" r="24" fill="#FEF08A" stroke="${ink}" stroke-width="2"/>`);
  out.push(`<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">${esc(sym)}</text>`);
  out.push(`<text x="${cx}" y="${cy + 16}" text-anchor="middle" font-family="monospace" font-size="8.5" fill="#475569">Z=${z}</text>`);

  // Info card
  out.push(`<rect x="442" y="72" width="212" height="162" rx="10" fill="${bg}" stroke="${muted}" stroke-width="1.2"/>`);
  out.push(`<text x="458" y="98" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="${ink}">${esc(sym)} (Atomic #${z})</text>`);
  out.push(`<text x="458" y="122" font-family="monospace" font-size="11.5" fill="#0284C7">Protons / Electrons: ${z}</text>`);
  out.push(`<text x="458" y="144" font-family="monospace" font-size="11.5" fill="#0F766E">Shells: ${shells.join(', ')}</text>`);
  out.push(`<text x="458" y="166" font-family="monospace" font-size="11.5" fill="${ink}">Valence e⁻: ${shells[shells.length - 1] ?? 0}</text>`);
  out.push(`<text x="458" y="196" font-family="system-ui, sans-serif" font-size="10.5" fill="${muted}">Teal = valence shell electrons</text>`);
  out.push(`<text x="458" y="214" font-family="system-ui, sans-serif" font-size="10.5" fill="${muted}">Eₙ = −13.6·Z²/n² eV</text>`);

  return out.join('');
}

function renderPvDiagram(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const proc = cfg.pvProcess ?? 'carnot';
  const ratio = Math.max(1.6, Math.min(5, cfg.pvRatio ?? 3));
  const gamma = Math.max(1.15, Math.min(1.8, cfg.pvGamma ?? 1.4));

  const x0 = 84;
  const y0 = 60;
  const w = 520;
  const h = 275;
  const sx = (v: number) => x0 + ((v - 0.5) / 5.2) * w;
  const sy = (p: number) => y0 + h - (p / 10.5) * h;

  const curvePts = (fn: (v: number) => number, vStart: number, vEnd: number, steps = 36) => {
    const arr: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const v = vStart + (i / steps) * (vEnd - vStart);
      arr.push(`${sx(v).toFixed(1)},${sy(Math.min(10, Math.max(0.2, fn(v)))).toFixed(1)}`);
    }
    return arr;
  };

  let body = drawAxes(x0, y0, w, h, 'Volume V', 'Pressure P', ink, muted);

  if (proc === 'carnot') {
    const v1 = 1.0, p1 = 9.0;
    const v2 = v1 * 2.1, p2 = (p1 * v1) / v2;
    const v3 = v2 * 1.65, p3 = p2 * Math.pow(v2 / v3, gamma);
    const v4 = v1 * (v3 / v2), p4 = (p3 * v3) / v4;
    const c1 = curvePts((v) => (p1 * v1) / v, v1, v2);
    const c2 = curvePts((v) => p2 * Math.pow(v2 / v, gamma), v2, v3);
    const c3 = curvePts((v) => (p3 * v3) / v, v3, v4);
    const c4 = curvePts((v) => p4 * Math.pow(v4 / v, gamma), v4, v1);
    const loop = [...c1, ...c2, ...c3, ...c4].join(' ');
    body += `<polygon points="${loop}" fill="#BAE6FD" fill-opacity="0.45" stroke="none"/>`;
    body += `<polyline points="${c1.join(' ')}" fill="none" stroke="#DC2626" stroke-width="2.6"/>`;
    body += `<polyline points="${c2.join(' ')}" fill="none" stroke="#0284C7" stroke-width="2.6"/>`;
    body += `<polyline points="${c3.join(' ')}" fill="none" stroke="#0F766E" stroke-width="2.6"/>`;
    body += `<polyline points="${c4.join(' ')}" fill="none" stroke="#7C3AED" stroke-width="2.6"/>`;
    body += `<text x="${sx(v1) - 10}" y="${sy(p1) - 8}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">1 (T_H)</text>`;
    body += `<text x="${sx(v2) + 8}" y="${sy(p2) - 4}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">2</text>`;
    body += `<text x="${sx(v3) + 8}" y="${sy(p3) + 4}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">3 (T_C)</text>`;
    body += `<text x="${sx(v4) - 18}" y="${sy(p4) + 12}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">4</text>`;
    body += `<text x="${sx(2.4)}" y="${sy(3.8)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#0369A1">Work W_net</text>`;
  } else if (proc === 'isobaric') {
    const x1 = sx(1.0), x2 = sx(1 + ratio), yy = sy(6.0);
    body += `<rect x="${x1}" y="${yy}" width="${x2 - x1}" height="${sy(0) - yy}" fill="#BBF7D0" fill-opacity="0.45"/>`;
    body += `<line x1="${x1}" y1="${yy}" x2="${x2}" y2="${yy}" stroke="${accent}" stroke-width="3"/>`;
    body += `<text x="${(x1 + x2) / 2}" y="${yy - 12}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${accent}">Isobaric (ΔP = 0) · W = PΔV</text>`;
  } else if (proc === 'isochoric') {
    const xx = sx(2.6), y1 = sy(8.2), y2 = sy(2.2);
    body += `<line x1="${xx}" y1="${y2}" x2="${xx}" y2="${y1}" stroke="${accent}" stroke-width="3"/>`;
    body += `<text x="${xx + 14}" y="${(y1 + y2) / 2}" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${accent}">Isochoric (ΔV = 0) · W = 0</text>`;
  } else {
    const isAd = proc === 'adiabatic';
    const c = curvePts((v) => (isAd ? 8.5 * Math.pow(1 / v, gamma) : 8.5 / v), 1.0, 1.0 + ratio);
    const poly = `${sx(1.0)},${sy(0)} ${c.join(' ')} ${sx(1.0 + ratio)},${sy(0)}`;
    body += `<polygon points="${poly}" fill="#FED7AA" fill-opacity="0.42"/>`;
    body += `<polyline points="${c.join(' ')}" fill="none" stroke="${accent}" stroke-width="3"/>`;
    body += `<text x="${sx(2.4)}" y="${sy(5.8)}" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${accent}">${isAd ? `Adiabatic: PV^γ = const (γ=${gamma})` : 'Isothermal: PV = const'}</text>`;
  }

  body += `<rect x="442" y="42" width="212" height="44" rx="7" fill="${bg}" stroke="${muted}" stroke-width="1"/>`;
  body += `<text x="454" y="61" font-family="monospace" font-size="10.5" fill="${ink}">Process: ${esc(proc.toUpperCase())}</text>`;
  body += `<text x="454" y="76" font-family="monospace" font-size="10.5" fill="${muted}">γ=${gamma.toFixed(2)} | V₂/V₁=${ratio.toFixed(1)}</text>`;
  return body;
}

function renderPendulum(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const L = Math.max(0.25, Math.min(4, cfg.pendulumLengthM ?? 1.0));
  const angDeg = Math.max(8, Math.min(60, cfg.pendulumAngleDeg ?? 28));
  const g = 9.81;
  const T = 2 * Math.PI * Math.sqrt(L / g);
  const rad = (angDeg * Math.PI) / 180;

  const px = 190, py = 74;
  const lenPx = Math.min(200, 95 + L * 28);
  const bx = px + lenPx * Math.sin(rad);
  const by = py + lenPx * Math.cos(rad);

  const out: string[] = [
    `<line x1="${px - 75}" y1="${py}" x2="${px + 75}" y2="${py}" stroke="${ink}" stroke-width="4"/>`,
    `<line x1="${px}" y1="${py}" x2="${px}" y2="${py + lenPx + 18}" stroke="${muted}" stroke-width="1.3" stroke-dasharray="5,4"/>`,
    `<path d="M ${px} ${py + 52} A 52 52 0 0 0 ${(px + 52 * Math.sin(rad)).toFixed(1)} ${(py + 52 * Math.cos(rad)).toFixed(1)}" fill="none" stroke="#0F766E" stroke-width="1.8"/>`,
    `<text x="${px + 18}" y="${py + 68}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0F766E">θ=${angDeg}°</text>`,
    `<line x1="${px}" y1="${py}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${ink}" stroke-width="2.4"/>`,
    `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="16" fill="#BAE6FD" stroke="#0369A1" stroke-width="2.4"/>`,
    `<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${(by + 58).toFixed(1)}" stroke="${accent}" stroke-width="2.2"/>`,
    `<text x="${(bx + 10).toFixed(1)}" y="${(by + 48).toFixed(1)}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${accent}">mg</text>`,
    `<rect x="380" y="64" width="268" height="72" rx="9" fill="${bg}" stroke="${muted}" stroke-width="1.1"/>`,
    `<text x="394" y="88" font-family="monospace" font-size="12" font-weight="700" fill="${ink}">Period T = ${T.toFixed(2)} s</text>`,
    `<text x="394" y="108" font-family="monospace" font-size="11" fill="#0F766E">T = 2π√(L/g)  ·  L = ${L.toFixed(2)} m</text>`,
    `<text x="394" y="126" font-family="monospace" font-size="10.5" fill="${muted}">Frequency f = ${(1 / T).toFixed(2)} Hz</text>`,
  ];

  if (cfg.showShmWave !== false) {
    const pts: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const x = 382 + t * 260;
      const y = 262 - Math.cos(t * Math.PI * 4) * (32 + angDeg * 0.65);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    out.push(`<line x1="382" y1="262" x2="646" y2="262" stroke="${muted}" stroke-width="1.1" stroke-dasharray="4,3"/>`);
    out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="#0284C7" stroke-width="2.5"/>`);
    out.push(`<text x="382" y="196" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0284C7">Displacement x(t) = A cos(ωt)</text>`);
  }
  return out.join('');
}

function renderTitrationCurve(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const type = cfg.titrationType ?? 'weak-acid';
  const pka = Math.max(2, Math.min(10, cfg.titrationPka ?? 4.76));
  const vEq = Math.max(15, Math.min(40, cfg.titrationEqVol ?? 25));

  const x0 = 76, y0 = 60, w = 530, h = 270;
  const maxV = vEq * 2;
  const sx = (v: number) => x0 + (v / maxV) * w;
  const sy = (ph: number) => y0 + h - (ph / 14) * h;

  const phAt = (v: number) => {
    const r = v / vEq;
    if (type === 'strong-strong') {
      if (r < 0.99) return 1.0 + 3.0 * Math.pow(r, 4);
      if (r <= 1.01) return 7.0;
      return 13.0 - 3.0 * Math.pow(2 - Math.min(2, r), 4);
    }
    if (type === 'weak-base') {
      if (r < 0.02) return 11.2;
      if (r < 0.95) return (14 - pka) + Math.log10((1 - r) / r) * 1.1;
      if (r < 1.05) return 5.2;
      return Math.max(1.2, 4.0 - Math.log10(1 + (r - 1) * 15) * 1.8);
    }
    if (type === 'diprotic') {
      if (r < 0.5) return 2.2 + r * 3.8;
      if (r < 0.55) return 6.2;
      if (r < 1.0) return 6.8 + (r - 0.55) * 3.5;
      if (r < 1.08) return 9.8;
      return 12.2 + Math.min(0.8, (r - 1.08) * 1.2);
    }
    // weak-acid
    if (r < 0.02) return Math.max(2.0, pka - 2.0);
    if (r < 0.96) return Math.max(1.5, Math.min(12.5, pka + Math.log10(r / (1 - r)) * 1.15));
    if (r < 1.04) return Math.min(10.5, 8.7);
    return Math.min(13.2, 10.6 + Math.log10(1 + (r - 1) * 18) * 1.7);
  };

  const pts: string[] = [];
  for (let i = 0; i <= 120; i++) {
    const v = (i / 120) * maxV;
    const ph = Math.max(0.4, Math.min(13.6, phAt(v)));
    pts.push(`${sx(v).toFixed(1)},${sy(ph).toFixed(1)}`);
  }

  const eqPh = type === 'strong-strong' ? 7 : type === 'weak-base' ? 5.2 : type === 'diprotic' ? 9.8 : 8.7;

  return [
    drawAxes(x0, y0, w, h, 'Volume of Titrant Added (mL)', 'pH', ink, muted),
    `<line x1="${x0}" y1="${sy(7).toFixed(1)}" x2="${x0 + w}" y2="${sy(7).toFixed(1)}" stroke="${muted}" stroke-width="1" stroke-dasharray="4,4"/>`,
    `<text x="${x0 - 8}" y="${sy(7) + 4}" text-anchor="end" font-family="monospace" font-size="10" fill="${muted}">7</text>`,
    `<text x="${x0 - 8}" y="${sy(14) + 4}" text-anchor="end" font-family="monospace" font-size="10" fill="${muted}">14</text>`,
    `<text x="${x0 - 8}" y="${sy(0) + 4}" text-anchor="end" font-family="monospace" font-size="10" fill="${muted}">0</text>`,
    `<line x1="${sx(vEq).toFixed(1)}" y1="${y0}" x2="${sx(vEq).toFixed(1)}" y2="${y0 + h}" stroke="#0F766E" stroke-width="1.4" stroke-dasharray="5,4"/>`,
    `<polyline points="${pts.join(' ')}" fill="none" stroke="${accent}" stroke-width="2.8"/>`,
    `<circle cx="${sx(vEq).toFixed(1)}" cy="${sy(eqPh).toFixed(1)}" r="5.5" fill="#0F766E" stroke="${bg}" stroke-width="1.5"/>`,
    `<text x="${(sx(vEq) + 10).toFixed(1)}" y="${(sy(eqPh) - 6).toFixed(1)}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0F766E">Eq Pt (${vEq} mL, pH≈${eqPh})</text>`,
    type === 'weak-acid'
      ? `<circle cx="${sx(vEq / 2).toFixed(1)}" cy="${sy(pka).toFixed(1)}" r="4.5" fill="#0284C7"/><text x="${(sx(vEq / 2)).toFixed(1)}" y="${(sy(pka) - 10).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#0284C7">Buffer: pH = pKa (${pka.toFixed(2)})</text>`
      : '',
  ].join('');
}

function renderVsepr(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const shape = cfg.vseprShape ?? 'tetrahedral';
  const showLP = cfg.showLonePairs !== false;
  const cx = 270, cy = 205;

  const meta: Record<string, {angle: string; hyb: string; ex: string; atoms: Array<[number, number, string]>; lp?: Array<[number, number]>}> = {
    linear: {angle: '180°', hyb: 'sp', ex: 'CO₂, BeCl₂', atoms: [[-110, 0, 'X'], [110, 0, 'X']]},
    bent: {angle: '104.5°', hyb: 'sp³', ex: 'H₂O, SO₂', atoms: [[-85, 62, 'X'], [85, 62, 'X']], lp: [[-38, -68], [38, -68]]},
    'trigonal-planar': {angle: '120°', hyb: 'sp²', ex: 'BF₃, NO₃⁻', atoms: [[0, -108, 'X'], [-96, 56, 'X'], [96, 56, 'X']]},
    'trigonal-pyramidal': {angle: '107°', hyb: 'sp³', ex: 'NH₃, PCl₃', atoms: [[0, 74, 'X'], [-96, 46, 'X'], [96, 46, 'X']], lp: [[0, -76]]},
    tetrahedral: {angle: '109.5°', hyb: 'sp³', ex: 'CH₄, CCl₄', atoms: [[0, -108, 'X'], [-98, 56, 'X'], [98, 56, 'X'], [34, 86, 'X']]},
    'trigonal-bipyramidal': {angle: '90° / 120°', hyb: 'sp³d', ex: 'PCl₅', atoms: [[0, -110, 'X'], [0, 110, 'X'], [-104, 0, 'X'], [86, -24, 'X'], [82, 34, 'X']]},
    octahedral: {angle: '90°', hyb: 'sp³d²', ex: 'SF₆', atoms: [[0, -110, 'X'], [0, 110, 'X'], [-110, 0, 'X'], [110, 0, 'X'], [-64, 48, 'X'], [64, -48, 'X']]},
  };
  const m = meta[shape] ?? meta.tetrahedral;

  const out: string[] = [];
  for (const [dx, dy] of m.atoms) {
    out.push(`<line x1="${cx}" y1="${cy}" x2="${cx + dx}" y2="${cy + dy}" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`);
  }
  if (showLP && m.lp) {
    for (const [dx, dy] of m.lp) {
      out.push(`<ellipse cx="${cx + dx}" cy="${cy + dy}" rx="20" ry="12" fill="#FEF08A" fill-opacity="0.85" stroke="#CA8A04" stroke-width="1.5"/>`);
      out.push(`<circle cx="${cx + dx - 6}" cy="${cy + dy}" r="3" fill="#0F172A"/>`);
      out.push(`<circle cx="${cx + dx + 6}" cy="${cy + dy}" r="3" fill="#0F172A"/>`);
    }
  }
  out.push(`<circle cx="${cx}" cy="${cy}" r="26" fill="${accent}" stroke="${bg}" stroke-width="2.5"/>`);
  out.push(`<text x="${cx}" y="${cy + 6}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="800" fill="#FFFFFF">A</text>`);
  for (const [dx, dy, lbl] of m.atoms) {
    out.push(`<circle cx="${cx + dx}" cy="${cy + dy}" r="20" fill="#BAE6FD" stroke="#0369A1" stroke-width="2"/>`);
    out.push(`<text x="${cx + dx}" y="${cy + dy + 5}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#0F172A">${lbl}</text>`);
  }

  out.push(`<rect x="444" y="84" width="210" height="145" rx="10" fill="${bg}" stroke="${muted}" stroke-width="1.2"/>`);
  out.push(`<text x="460" y="112" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="${ink}">${esc(shape.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))}</text>`);
  out.push(`<text x="460" y="138" font-family="monospace" font-size="12" fill="#0F766E">Bond Angle: ${m.angle}</text>`);
  out.push(`<text x="460" y="162" font-family="monospace" font-size="12" fill="#0284C7">Hybridization: ${m.hyb}</text>`);
  out.push(`<text x="460" y="186" font-family="system-ui, sans-serif" font-size="11.5" fill="${ink}">Examples: ${m.ex}</text>`);
  out.push(`<text x="460" y="210" font-family="system-ui, sans-serif" font-size="10.5" fill="${muted}">Lone pairs: ${m.lp?.length ?? 0}</text>`);
  return out.join('');
}

function renderPhaseDiagram(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const isWater = (cfg.phaseSubstance ?? 'water') === 'water';
  const probeT = Math.max(5, Math.min(95, cfg.phaseProbeT ?? 58));
  const probeP = Math.max(5, Math.min(95, cfg.phaseProbeP ?? 55));

  const x0 = 80, y0 = 60, w = 520, h = 275;
  const tx = 275, ty = 228;
  const mx = isWater ? 236 : 318;
  const cx = 472, cy = 112;

  const px = x0 + (probeT / 100) * w;
  const py = y0 + h - (probeP / 100) * h;

  return [
    // Tinted phase fills
    `<polygon points="${x0},${y0} ${mx},${y0} ${tx},${ty} ${x0},${y0 + h}" fill="#DBEAFE" fill-opacity="0.55"/>`,
    `<polygon points="${mx},${y0} ${x0 + w},${y0} ${cx},${cy} ${tx},${ty}" fill="#CCFBF1" fill-opacity="0.55"/>`,
    `<polygon points="${x0},${y0 + h} ${tx},${ty} ${cx},${cy} ${x0 + w},${y0} ${x0 + w},${y0 + h}" fill="#FEF3C7" fill-opacity="0.55"/>`,
    drawAxes(x0, y0, w, h, 'Temperature T', 'Pressure P', ink, muted),
    `<path d="M ${x0} ${y0 + h} Q 200 285 ${tx} ${ty}" fill="none" stroke="${ink}" stroke-width="2.5"/>`,
    `<line x1="${tx}" y1="${ty}" x2="${mx}" y2="${y0}" stroke="${ink}" stroke-width="2.5"/>`,
    `<path d="M ${tx} ${ty} Q 395 190 ${cx} ${cy}" fill="none" stroke="${ink}" stroke-width="2.5"/>`,
    `<circle cx="${tx}" cy="${ty}" r="5.5" fill="#0F766E" stroke="${bg}" stroke-width="1.5"/>`,
    `<text x="${tx + 10}" y="${ty + 16}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0F766E">Triple Point</text>`,
    `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${accent}" stroke="${bg}" stroke-width="1.5"/>`,
    `<text x="${cx + 10}" y="${cy + 4}" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${accent}">Critical Point</text>`,
    `<text x="155" y="155" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#1E3A8A">SOLID</text>`,
    `<text x="342" y="128" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#0F766E">LIQUID</text>`,
    `<text x="415" y="275" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#B45309">GAS</text>`,
    `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="#D93025" stroke="#FFFFFF" stroke-width="2"/>`,
    `<text x="${px.toFixed(1)}" y="${(py - 12).toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="#D93025">(${probeT}, ${probeP})</text>`,
    `<text x="490" y="38" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${muted}">${isWater ? 'Water (neg. melting slope)' : 'Typical Substance (pos. slope)'}</text>`,
  ].join('');
}

function renderEnzymeKinetics(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const view = cfg.kineticsView ?? 'michaelis';
  const vmax = Math.max(40, Math.min(160, cfg.enzymeVmax ?? 100));
  const km = Math.max(8, Math.min(60, cfg.enzymeKm ?? 25));
  const inhib = cfg.inhibitor ?? 'competitive';

  const x0 = 80, y0 = 60, w = 520, h = 270;

  if (view === 'lineweaver') {
    const linePts = (kmVal: number, vmVal: number) => {
      const slope = kmVal / vmVal;
      const intercept = 1 / vmVal;
      const xMin = -1 / kmVal;
      const xMax = 0.08;
      const sx = (x: number) => x0 + ((x + 0.08) / 0.16) * w;
      const sy = (y: number) => y0 + h - (y / 0.05) * h;
      return `${sx(Math.max(-0.078, xMin)).toFixed(1)},${sy(Math.max(0, slope * Math.max(-0.078, xMin) + intercept)).toFixed(1)} ${sx(xMax).toFixed(1)},${sy(Math.min(0.048, slope * xMax + intercept)).toFixed(1)}`;
    };
    const midX = x0 + w / 2;
    return [
      `<line x1="${x0}" y1="${y0 + h}" x2="${x0 + w}" y2="${y0 + h}" stroke="${ink}" stroke-width="2"/>`,
      `<line x1="${midX}" y1="${y0}" x2="${midX}" y2="${y0 + h}" stroke="${ink}" stroke-width="2"/>`,
      `<text x="${x0 + w}" y="${y0 + h + 20}" text-anchor="end" font-family="monospace" font-size="11" fill="${muted}">1 / [S]</text>`,
      `<text x="${midX - 8}" y="${y0 + 12}" text-anchor="end" font-family="monospace" font-size="11" fill="${muted}">1 / v</text>`,
      `<polyline points="${linePts(km, vmax)}" fill="none" stroke="#0F766E" stroke-width="2.8"/>`,
      inhib !== 'none'
        ? `<polyline points="${linePts(inhib === 'competitive' ? km * 1.9 : km, inhib === 'non-competitive' ? vmax * 0.62 : vmax)}" fill="none" stroke="${accent}" stroke-width="2.5" stroke-dasharray="6,4"/>`
        : '',
      `<text x="455" y="72" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0F766E">— Normal</text>`,
      inhib !== 'none'
        ? `<text x="455" y="92" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${accent}">-- ${esc(inhib)}</text>`
        : '',
    ].join('');
  }

  const maxS = 140;
  const maxV = Math.max(vmax * 1.18, 120);
  const sx = (s: number) => x0 + (s / maxS) * w;
  const sy = (v: number) => y0 + h - (v / maxV) * h;

  const makeCurve = (kmVal: number, vmVal: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= 70; i++) {
      const s = (i / 70) * maxS;
      const v = (vmVal * s) / (kmVal + s);
      pts.push(`${sx(s).toFixed(1)},${sy(v).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return [
    drawAxes(x0, y0, w, h, 'Substrate [S]', 'Velocity v', ink, muted),
    `<line x1="${x0}" y1="${sy(vmax).toFixed(1)}" x2="${x0 + w}" y2="${sy(vmax).toFixed(1)}" stroke="${muted}" stroke-width="1.2" stroke-dasharray="5,4"/>`,
    `<text x="${x0 + w - 4}" y="${(sy(vmax) - 6).toFixed(1)}" text-anchor="end" font-family="monospace" font-size="10.5" fill="${muted}">Vmax = ${vmax}</text>`,
    `<polyline points="${makeCurve(km, vmax)}" fill="none" stroke="#0F766E" stroke-width="2.8"/>`,
    inhib !== 'none'
      ? `<polyline points="${makeCurve(inhib === 'competitive' ? km * 2.1 : km, inhib === 'non-competitive' ? vmax * 0.62 : vmax)}" fill="none" stroke="${accent}" stroke-width="2.5" stroke-dasharray="6,4"/>`
      : '',
    `<line x1="${sx(km).toFixed(1)}" y1="${sy(vmax / 2).toFixed(1)}" x2="${sx(km).toFixed(1)}" y2="${y0 + h}" stroke="#0284C7" stroke-width="1.3" stroke-dasharray="3,3"/>`,
    `<circle cx="${sx(km).toFixed(1)}" cy="${sy(vmax / 2).toFixed(1)}" r="4.5" fill="#0284C7"/>`,
    `<text x="${sx(km).toFixed(1)}" y="${y0 + h + 16}" text-anchor="middle" font-family="monospace" font-size="10.5" font-weight="700" fill="#0284C7">Km=${km}</text>`,
    `<rect x="442" y="248" width="166" height="58" rx="8" fill="${bg}" stroke="${muted}" stroke-width="1"/>`,
    `<text x="454" y="270" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#0F766E">— Normal Enzyme</text>`,
    `<text x="454" y="290" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${accent}">${inhib === 'none' ? 'No Inhibitor' : `-- ${esc(inhib)}`}</text>`,
  ].join('');
}

function renderEcgWave(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const rhythm = cfg.ecgRhythm ?? 'normal';
  const bpm = rhythm === 'tachy' ? 128 : rhythm === 'brady' ? 48 : Math.max(40, Math.min(160, cfg.ecgBpm ?? 75));
  const showLbl = cfg.showEcgLabels !== false;

  const x0 = 36, y0 = 60, w = 608, h = 270, base = 218;
  const grid: string[] = [];
  for (let gx = x0; gx <= x0 + w; gx += 16) {
    grid.push(`<line x1="${gx}" y1="${y0}" x2="${gx}" y2="${y0 + h}" stroke="${(gx - x0) % 80 === 0 ? '#FCA5A5' : '#FEE2E2'}" stroke-width="${(gx - x0) % 80 === 0 ? 1.1 : 0.6}"/>`);
  }
  for (let gy = y0; gy <= y0 + h; gy += 16) {
    grid.push(`<line x1="${x0}" y1="${gy}" x2="${x0 + w}" y2="${gy}" stroke="${(gy - y0) % 80 === 0 ? '#FCA5A5' : '#FEE2E2'}" stroke-width="${(gy - y0) % 80 === 0 ? 1.1 : 0.6}"/>`);
  }

  const beats = rhythm === 'tachy' ? 3.5 : rhythm === 'brady' ? 1.6 : Math.max(1.5, Math.min(3.5, bpm / 32));
  const stShift = rhythm === 'st-elev' ? -28 : 0;
  const waveAt = (u: number) => {
    const p = rhythm === 'afib' ? Math.sin(u * 60) * 5 : Math.exp(-Math.pow((u - 0.16) / 0.04, 2)) * -18;
    const q = Math.exp(-Math.pow((u - 0.28) / 0.012, 2)) * 18;
    const r = Math.exp(-Math.pow((u - 0.31) / 0.014, 2)) * -118;
    const s = Math.exp(-Math.pow((u - 0.34) / 0.013, 2)) * 28;
    const st = u > 0.36 && u < 0.48 ? stShift : 0;
    const t = Math.exp(-Math.pow((u - 0.56) / 0.06, 2)) * -34;
    return p + q + r + s + st + t;
  };

  const pts: string[] = [];
  const totalSamples = 260;
  for (let i = 0; i <= totalSamples; i++) {
    const frac = i / totalSamples;
    const u = (frac * beats) % 1;
    pts.push(`${(x0 + frac * w).toFixed(1)},${(base + waveAt(u)).toFixed(1)}`);
  }

  const oneBeatW = w / beats;
  const bx = (u: number) => x0 + u * oneBeatW;

  return [
    `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" rx="8" fill="${bg === '#111723' ? '#1A151B' : '#FFFBFB'}" stroke="${muted}" stroke-width="1"/>`,
    grid.join(''),
    `<polyline points="${pts.join(' ')}" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
    showLbl
      ? [
          `<text x="${bx(0.16).toFixed(1)}" y="${base - 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${ink}">P</text>`,
          `<text x="${bx(0.28).toFixed(1)}" y="${base + 34}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="${ink}">Q</text>`,
          `<text x="${bx(0.31).toFixed(1)}" y="${base - 125}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="${accent}">R</text>`,
          `<text x="${bx(0.34).toFixed(1)}" y="${base + 44}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="${ink}">S</text>`,
          `<text x="${bx(0.56).toFixed(1)}" y="${base - 44}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${ink}">T</text>`,
        ].join('')
      : '',
    `<rect x="462" y="340" width="182" height="32" rx="6" fill="${bg}" stroke="${muted}" stroke-width="1"/>`,
    `<text x="553" y="360" text-anchor="middle" font-family="monospace" font-size="11" font-weight="700" fill="${accent}">${esc(rhythm.toUpperCase())} · ${Math.round(bpm)} BPM</text>`,
  ].join('');
}

function renderFunctionPlotter(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const fn = cfg.plotFn ?? 'quadratic';
  const a = cfg.plotA ?? 0.4;
  const b = cfg.plotB ?? 0;
  const c = cfg.plotC ?? -1;
  const showTan = cfg.showTangent !== false;
  const tanX = Math.max(-4, Math.min(4, cfg.tangentX ?? 1.5));
  const showInt = cfg.showIntegral !== false;

  const evalFn = (x: number): number => {
    switch (fn) {
      case 'sin': return a * 3 * Math.sin(x * (b || 1)) + c;
      case 'cubic': return a * 0.15 * x * x * x + b * x + c;
      case 'exp': return a * Math.exp(x * 0.45) + c;
      case 'log': return x > -3.5 ? a * 3 * Math.log(Math.max(0.15, x + 4)) + c : -5;
      case 'sigmoid': return (4 / (1 + Math.exp(-x * (a * 2 || 1)))) - 2 + c;
      case 'relu': return Math.max(0, a * 2 * x) + c;
      case 'quadratic':
      default: return a * x * x + b * x + c;
    }
  };

  const x0 = 64, y0 = 56, w = 550, h = 280;
  const sx = (x: number) => x0 + ((x + 5) / 10) * w;
  const sy = (y: number) => y0 + h - ((y + 5) / 10) * h;

  const pts: string[] = [];
  const shadePts: string[] = [];
  for (let i = 0; i <= 100; i++) {
    const x = -5 + (i / 100) * 10;
    const y = Math.max(-5, Math.min(5, evalFn(x)));
    pts.push(`${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
    if (showInt && x >= 0 && x <= 3) {
      shadePts.push(`${sx(x).toFixed(1)},${sy(y).toFixed(1)}`);
    }
  }

  const ty = evalFn(tanX);
  const slope = (evalFn(tanX + 0.01) - evalFn(tanX - 0.01)) / 0.02;
  const tx1 = tanX - 2, tx2 = tanX + 2;
  const ty1 = ty + slope * (tx1 - tanX);
  const ty2 = ty + slope * (tx2 - tanX);

  return [
    `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${bg}" stroke="${muted}" stroke-width="0.9"/>`,
    `<line x1="${x0}" y1="${sy(0)}" x2="${x0 + w}" y2="${sy(0)}" stroke="${ink}" stroke-width="1.6"/>`,
    `<line x1="${sx(0)}" y1="${y0}" x2="${sx(0)}" y2="${y0 + h}" stroke="${ink}" stroke-width="1.6"/>`,
    showInt && shadePts.length > 1
      ? `<polygon points="${sx(0)},${sy(0)} ${shadePts.join(' ')} ${sx(3)},${sy(0)}" fill="#BAE6FD" fill-opacity="0.55"/>`
      : '',
    `<polyline points="${pts.join(' ')}" fill="none" stroke="${accent}" stroke-width="2.8"/>`,
    showTan
      ? `<line x1="${sx(tx1).toFixed(1)}" y1="${sy(Math.max(-5, Math.min(5, ty1))).toFixed(1)}" x2="${sx(tx2).toFixed(1)}" y2="${sy(Math.max(-5, Math.min(5, ty2))).toFixed(1)}" stroke="#0F766E" stroke-width="2.2" stroke-dasharray="5,3"/><circle cx="${sx(tanX).toFixed(1)}" cy="${sy(Math.max(-5, Math.min(5, ty))).toFixed(1)}" r="4.5" fill="#0F766E"/><text x="430" y="78" font-family="monospace" font-size="11" font-weight="700" fill="#0F766E">f'(${tanX.toFixed(1)}) ≈ ${slope.toFixed(2)}</text>`
      : '',
    `<text x="76" y="78" font-family="monospace" font-size="11" font-weight="700" fill="${accent}">f(x) = ${esc(fn)} (a=${a}, b=${b}, c=${c})</text>`,
  ].join('');
}

function renderUnitCircle(cfg: StemDiagramConfig, ink: string, muted: string, bg: string, accent: string): string {
  const deg = ((cfg.unitAngleDeg ?? 35) % 360 + 360) % 360;
  const rad = (deg * Math.PI) / 180;
  const cx = 250, cy = 212, r = 122;
  const px = cx + r * Math.cos(rad);
  const py = cy - r * Math.sin(rad);
  const cosV = Math.cos(rad);
  const sinV = Math.sin(rad);
  const tanV = Math.abs(cosV) < 0.05 ? Infinity : sinV / cosV;
  const quad = deg <= 90 ? 'I' : deg <= 180 ? 'II' : deg <= 270 ? 'III' : 'IV';

  return [
    `<line x1="${cx - 155}" y1="${cy}" x2="${cx + 165}" y2="${cy}" stroke="${muted}" stroke-width="1.4"/>`,
    `<line x1="${cx}" y1="${cy - 150}" x2="${cx}" y2="${cy + 150}" stroke="${muted}" stroke-width="1.4"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ink}" stroke-width="2.2"/>`,
    // Right triangle
    `<polygon points="${cx},${cy} ${px.toFixed(1)},${cy} ${px.toFixed(1)},${py.toFixed(1)}" fill="#BAE6FD" fill-opacity="0.45"/>`,
    `<line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${cy}" stroke="#0284C7" stroke-width="3"/>`,
    `<line x1="${px.toFixed(1)}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#0F766E" stroke-width="3"/>`,
    `<line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${accent}" stroke-width="2.6"/>`,
    cfg.showTanLine !== false && Number.isFinite(tanV) && Math.abs(tanV) < 2.2
      ? `<line x1="${cx + r}" y1="${cy}" x2="${cx + r}" y2="${(cy - r * tanV).toFixed(1)}" stroke="#7C3AED" stroke-width="2.4" stroke-dasharray="4,3"/>`
      : '',
    `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="${accent}" stroke="${bg}" stroke-width="1.5"/>`,
    `<rect x="442" y="88" width="212" height="150" rx="10" fill="${bg}" stroke="${muted}" stroke-width="1.2"/>`,
    `<text x="458" y="114" font-family="monospace" font-size="13" font-weight="700" fill="${ink}">θ = ${deg}° (${(rad / Math.PI).toFixed(2)}π rad)</text>`,
    `<text x="458" y="140" font-family="monospace" font-size="12" fill="#0284C7">cos(θ) = ${cosV.toFixed(3)}</text>`,
    `<text x="458" y="164" font-family="monospace" font-size="12" fill="#0F766E">sin(θ) = ${sinV.toFixed(3)}</text>`,
    `<text x="458" y="188" font-family="monospace" font-size="12" fill="#7C3AED">tan(θ) = ${Number.isFinite(tanV) ? tanV.toFixed(3) : 'undef'}</text>`,
    `<text x="458" y="216" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${accent}">Quadrant ${quad}</text>`,
  ].join('');
}

function renderConfusionMatrix(cfg: StemDiagramConfig, ink: string, muted: string, bg: string): string {
  const tp = Math.max(0, Math.round(cfg.cmTP ?? 82));
  const fp = Math.max(0, Math.round(cfg.cmFP ?? 12));
  const fn = Math.max(0, Math.round(cfg.cmFN ?? 9));
  const tn = Math.max(0, Math.round(cfg.cmTN ?? 97));
  const total = Math.max(1, tp + fp + fn + tn);
  const acc = (tp + tn) / total;
  const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
  const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
  const spec = tn + fp > 0 ? tn / (tn + fp) : 0;
  const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;

  const cell = (x: number, y: number, val: number, label: string, fill: string, textCol: string) =>
    `<rect x="${x}" y="${y}" width="132" height="108" rx="10" fill="${fill}" stroke="${muted}" stroke-width="1.2"/>` +
    `<text x="${x + 66}" y="${y + 48}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="800" fill="${textCol}">${val}</text>` +
    `<text x="${x + 66}" y="${y + 74}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${textCol}">${label}</text>` +
    `<text x="${x + 66}" y="${y + 92}" text-anchor="middle" font-family="monospace" font-size="10" fill="${textCol}" fill-opacity="0.8">${((val / total) * 100).toFixed(1)}%</text>`;

  return [
    `<text x="242" y="74" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${muted}">PREDICTED CLASS</text>`,
    `<text x="176" y="96" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">Positive</text>`,
    `<text x="320" y="96" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">Negative</text>`,
    `<text x="88" y="164" text-anchor="end" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">Actual +</text>`,
    `<text x="88" y="284" text-anchor="end" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${ink}">Actual −</text>`,
    cell(110, 108, tp, 'True Positive (TP)', '#BBF7D0', '#065F46'),
    cell(254, 108, fn, 'False Negative (FN)', '#FEE2E2', '#991B1B'),
    cell(110, 228, fp, 'False Positive (FP)', '#FED7AA', '#9A3412'),
    cell(254, 228, tn, 'True Negative (TN)', '#BAE6FD', '#0C4A6E'),
    `<rect x="424" y="108" width="224" height="228" rx="12" fill="${bg}" stroke="${muted}" stroke-width="1.2"/>`,
    `<text x="442" y="138" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="${ink}">Computed Metrics (N=${total})</text>`,
    `<text x="442" y="172" font-family="monospace" font-size="12.5" font-weight="700" fill="#0F766E">Accuracy  : ${(acc * 100).toFixed(1)}%</text>`,
    `<text x="442" y="202" font-family="monospace" font-size="12.5" font-weight="700" fill="#0284C7">Precision : ${(prec * 100).toFixed(1)}%</text>`,
    `<text x="442" y="232" font-family="monospace" font-size="12.5" font-weight="700" fill="#7C3AED">Recall    : ${(rec * 100).toFixed(1)}%</text>`,
    `<text x="442" y="262" font-family="monospace" font-size="12.5" font-weight="700" fill="#D97706">Specific. : ${(spec * 100).toFixed(1)}%</text>`,
    `<text x="442" y="298" font-family="monospace" font-size="13.5" font-weight="800" fill="#D93025">F1 Score  : ${(f1 * 100).toFixed(1)}%</text>`,
  ].join('');
}

export function renderExtraStemSvg(
  config: StemDiagramConfig,
  ink: string,
  muted: string,
  bg: string,
  accent: string
): string | null {
  switch (config.kind) {
    case 'projectile-motion': return renderProjectile(config, ink, muted, bg, accent);
    case 'wave-interference': return renderWaveInterference(config, ink, muted, bg, accent);
    case 'bohr-atom': return renderBohrAtom(config, ink, muted, bg, accent);
    case 'pv-diagram': return renderPvDiagram(config, ink, muted, bg, accent);
    case 'pendulum-shm': return renderPendulum(config, ink, muted, bg, accent);
    case 'titration-curve': return renderTitrationCurve(config, ink, muted, bg, accent);
    case 'lewis-vsepr': return renderVsepr(config, ink, muted, bg, accent);
    case 'phase-diagram': return renderPhaseDiagram(config, ink, muted, bg, accent);
    case 'enzyme-kinetics': return renderEnzymeKinetics(config, ink, muted, bg, accent);
    case 'ecg-wave': return renderEcgWave(config, ink, muted, bg, accent);
    case 'function-plotter': return renderFunctionPlotter(config, ink, muted, bg, accent);
    case 'unit-circle': return renderUnitCircle(config, ink, muted, bg, accent);
    case 'confusion-matrix': return renderConfusionMatrix(config, ink, muted, bg);
    default: return null;
  }
}
