import React from 'react';
import type {StemDiagramConfig} from '../types/document';

interface StemExtraControlsProps {
  config: StemDiagramConfig;
  setConfig: React.Dispatch<React.SetStateAction<StemDiagramConfig>>;
}

/**
 * Live interactive parameter controls for the 13 extended parametric STEM builders.
 */
export const StemExtraControls: React.FC<StemExtraControlsProps> = ({config, setConfig}) => {
  const btnCls = (active: boolean) =>
    `rounded border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
      active
        ? 'border-[#0F766E] bg-[#0F766E] text-white'
        : 'border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-slate-200'
    }`;

  switch (config.kind) {
    case 'projectile-motion':
      return (
        <div className="space-y-2.5">
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Initial Speed v₀</span><strong>{config.projSpeed ?? 28} m/s</strong></span>
            <input type="range" min={8} max={50} value={config.projSpeed ?? 28} onChange={(e) => setConfig((p) => ({...p, projSpeed: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Launch Angle θ</span><strong>{config.projAngleDeg ?? 45}°</strong></span>
            <input type="range" min={10} max={82} value={config.projAngleDeg ?? 45} onChange={(e) => setConfig((p) => ({...p, projAngleDeg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Gravity g</span><strong>{(config.projGravity ?? 9.8).toFixed(1)} m/s²</strong></span>
            <input type="range" min={1.6} max={20} step={0.2} value={config.projGravity ?? 9.8} onChange={(e) => setConfig((p) => ({...p, projGravity: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show velocity vectors</span>
            <input type="checkbox" checked={config.showProjVectors !== false} onChange={(e) => setConfig((p) => ({...p, showProjVectors: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'wave-interference':
      return (
        <div className="space-y-2.5">
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Wave 1 Freq (f₁)</span><strong>{config.waveFreq1 ?? 2} Hz</strong></span>
            <input type="range" min={1} max={8} value={config.waveFreq1 ?? 2} onChange={(e) => setConfig((p) => ({...p, waveFreq1: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Wave 2 Freq (f₂)</span><strong>{config.waveFreq2 ?? 3} Hz</strong></span>
            <input type="range" min={1} max={8} value={config.waveFreq2 ?? 3} onChange={(e) => setConfig((p) => ({...p, waveFreq2: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Phase Shift (φ)</span><strong>{config.wavePhaseDeg ?? 0}°</strong></span>
            <input type="range" min={0} max={360} step={15} value={config.wavePhaseDeg ?? 0} onChange={(e) => setConfig((p) => ({...p, wavePhaseDeg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show resultant sum (y₁ + y₂)</span>
            <input type="checkbox" checked={config.showWaveSum !== false} onChange={(e) => setConfig((p) => ({...p, showWaveSum: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'bohr-atom':
      return (
        <div className="space-y-2.5">
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Atomic Number (Z)</span><strong>{config.atomicNumber ?? 6}</strong></span>
            <input type="range" min={1} max={20} value={config.atomicNumber ?? 6} onChange={(e) => setConfig((p) => ({...p, atomicNumber: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show photon transition</span>
            <input type="checkbox" checked={config.showTransition !== false} onChange={(e) => setConfig((p) => ({...p, showTransition: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
          {config.showTransition !== false && (
            <div className="grid grid-cols-2 gap-1.5">
              <label className="block">
                <span className="text-[10px] text-[#64748B]">From n</span>
                <select value={config.transitionFrom ?? 3} onChange={(e) => setConfig((p) => ({...p, transitionFrom: Number(e.target.value)}))} className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]">
                  {[2, 3, 4].map((n) => <option key={n} value={n}>n = {n}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[#64748B]">To n</span>
                <select value={config.transitionTo ?? 2} onChange={(e) => setConfig((p) => ({...p, transitionTo: Number(e.target.value)}))} className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]">
                  {[1, 2, 3].map((n) => <option key={n} value={n}>n = {n}</option>)}
                </select>
              </label>
            </div>
          )}
        </div>
      );

    case 'pv-diagram':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1">
            {(['carnot', 'isothermal', 'adiabatic', 'isobaric', 'isochoric'] as const).map((proc) => (
              <button key={proc} type="button" onClick={() => setConfig((p) => ({...p, pvProcess: proc}))} className={`${btnCls((config.pvProcess ?? 'carnot') === proc)} capitalize`}>
                {proc}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Volume Ratio</span><strong>{(config.pvRatio ?? 3).toFixed(1)}</strong></span>
            <input type="range" min={1.6} max={4.5} step={0.1} value={config.pvRatio ?? 3} onChange={(e) => setConfig((p) => ({...p, pvRatio: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Heat Capacity γ</span><strong>{(config.pvGamma ?? 1.4).toFixed(2)}</strong></span>
            <input type="range" min={1.15} max={1.75} step={0.05} value={config.pvGamma ?? 1.4} onChange={(e) => setConfig((p) => ({...p, pvGamma: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'pendulum-shm':
      return (
        <div className="space-y-2.5">
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>String Length L</span><strong>{(config.pendulumLengthM ?? 1).toFixed(2)} m</strong></span>
            <input type="range" min={0.25} max={4} step={0.05} value={config.pendulumLengthM ?? 1} onChange={(e) => setConfig((p) => ({...p, pendulumLengthM: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Release Angle θ₀</span><strong>{config.pendulumAngleDeg ?? 28}°</strong></span>
            <input type="range" min={8} max={60} value={config.pendulumAngleDeg ?? 28} onChange={(e) => setConfig((p) => ({...p, pendulumAngleDeg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show x(t) SHM sine wave</span>
            <input type="checkbox" checked={config.showShmWave !== false} onChange={(e) => setConfig((p) => ({...p, showShmWave: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'titration-curve':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1">
            {([
              ['strong-strong', 'Strong–Strong'],
              ['weak-acid', 'Weak Acid'],
              ['weak-base', 'Weak Base'],
              ['diprotic', 'Diprotic'],
            ] as const).map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => setConfig((p) => ({...p, titrationType: id}))} className={btnCls((config.titrationType ?? 'weak-acid') === id)}>
                {lbl}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>pKa</span><strong>{(config.titrationPka ?? 4.76).toFixed(2)}</strong></span>
            <input type="range" min={2} max={10} step={0.1} value={config.titrationPka ?? 4.76} onChange={(e) => setConfig((p) => ({...p, titrationPka: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Eq Volume</span><strong>{config.titrationEqVol ?? 25} mL</strong></span>
            <input type="range" min={15} max={40} value={config.titrationEqVol ?? 25} onChange={(e) => setConfig((p) => ({...p, titrationEqVol: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'lewis-vsepr':
      return (
        <div className="space-y-2.5">
          <select value={config.vseprShape ?? 'tetrahedral'} onChange={(e) => setConfig((p) => ({...p, vseprShape: e.target.value as StemDiagramConfig['vseprShape']}))} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1.5 dark:border-[#2C3548] dark:bg-[#1E2534]">
            <option value="linear">Linear (180°, sp)</option>
            <option value="bent">Bent (104.5°, sp³)</option>
            <option value="trigonal-planar">Trigonal Planar (120°, sp²)</option>
            <option value="trigonal-pyramidal">Trigonal Pyramidal (107°, sp³)</option>
            <option value="tetrahedral">Tetrahedral (109.5°, sp³)</option>
            <option value="trigonal-bipyramidal">Trigonal Bipyramidal (sp³d)</option>
            <option value="octahedral">Octahedral (90°, sp³d²)</option>
          </select>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show lone pair lobes</span>
            <input type="checkbox" checked={config.showLonePairs !== false} onChange={(e) => setConfig((p) => ({...p, showLonePairs: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'phase-diagram':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5">
            {(['water', 'normal'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setConfig((p) => ({...p, phaseSubstance: s}))} className={`${btnCls((config.phaseSubstance ?? 'water') === s)} capitalize`}>
                {s === 'water' ? 'Water (H₂O)' : 'Typical (CO₂)'}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Probe Temp T</span><strong>{config.phaseProbeT ?? 58}</strong></span>
            <input type="range" min={5} max={95} value={config.phaseProbeT ?? 58} onChange={(e) => setConfig((p) => ({...p, phaseProbeT: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Probe Pressure P</span><strong>{config.phaseProbeP ?? 55}</strong></span>
            <input type="range" min={5} max={95} value={config.phaseProbeP ?? 55} onChange={(e) => setConfig((p) => ({...p, phaseProbeP: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'enzyme-kinetics':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1">
            {([['michaelis', 'Michaelis–Menten'], ['lineweaver', 'Lineweaver–Burk']] as const).map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => setConfig((p) => ({...p, kineticsView: id}))} className={btnCls((config.kineticsView ?? 'michaelis') === id)}>
                {lbl}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['none', 'competitive', 'non-competitive'] as const).map((inh) => (
              <button key={inh} type="button" onClick={() => setConfig((p) => ({...p, inhibitor: inh}))} className={`${btnCls((config.inhibitor ?? 'competitive') === inh)} capitalize`}>
                {inh === 'non-competitive' ? 'Non-comp' : inh}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Vmax</span><strong>{config.enzymeVmax ?? 100}</strong></span>
            <input type="range" min={40} max={160} value={config.enzymeVmax ?? 100} onChange={(e) => setConfig((p) => ({...p, enzymeVmax: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Km</span><strong>{config.enzymeKm ?? 25}</strong></span>
            <input type="range" min={8} max={60} value={config.enzymeKm ?? 25} onChange={(e) => setConfig((p) => ({...p, enzymeKm: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'ecg-wave':
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-1">
            {([['normal', 'Normal Sinus'], ['tachy', 'Tachycardia'], ['brady', 'Bradycardia'], ['afib', 'AFib'], ['st-elev', 'ST-Elevation']] as const).map(([id, lbl]) => (
              <button key={id} type="button" onClick={() => setConfig((p) => ({...p, ecgRhythm: id}))} className={btnCls((config.ecgRhythm ?? 'normal') === id)}>
                {lbl}
              </button>
            ))}
          </div>
          {(config.ecgRhythm ?? 'normal') === 'normal' && (
            <label className="block">
              <span className="flex justify-between text-[11px] text-[#64748B]"><span>Heart Rate</span><strong>{config.ecgBpm ?? 75} BPM</strong></span>
              <input type="range" min={50} max={115} value={config.ecgBpm ?? 75} onChange={(e) => setConfig((p) => ({...p, ecgBpm: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
            </label>
          )}
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show P-Q-R-S-T labels</span>
            <input type="checkbox" checked={config.showEcgLabels !== false} onChange={(e) => setConfig((p) => ({...p, showEcgLabels: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'function-plotter':
      return (
        <div className="space-y-2.5">
          <select value={config.plotFn ?? 'quadratic'} onChange={(e) => setConfig((p) => ({...p, plotFn: e.target.value as StemDiagramConfig['plotFn']}))} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1.5 dark:border-[#2C3548] dark:bg-[#1E2534]">
            <option value="quadratic">Quadratic (ax² + bx + c)</option>
            <option value="cubic">Cubic (0.15ax³ + bx + c)</option>
            <option value="sin">Sine (3a·sin(bx) + c)</option>
            <option value="exp">Exponential (a·e^(0.45x) + c)</option>
            <option value="log">Logarithm (3a·ln(x+4) + c)</option>
            <option value="sigmoid">ML Sigmoid σ(x)</option>
            <option value="relu">ML ReLU(x)</option>
          </select>
          <div className="grid grid-cols-3 gap-1.5">
            <label className="block"><span className="text-[10px] text-[#64748B]">a</span><input type="number" step={0.1} value={config.plotA ?? 0.4} onChange={(e) => setConfig((p) => ({...p, plotA: Number(e.target.value)}))} className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]" /></label>
            <label className="block"><span className="text-[10px] text-[#64748B]">b</span><input type="number" step={0.2} value={config.plotB ?? 0} onChange={(e) => setConfig((p) => ({...p, plotB: Number(e.target.value)}))} className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]" /></label>
            <label className="block"><span className="text-[10px] text-[#64748B]">c</span><input type="number" step={0.5} value={config.plotC ?? -1} onChange={(e) => setConfig((p) => ({...p, plotC: Number(e.target.value)}))} className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]" /></label>
          </div>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show tangent slope at x₀</span>
            <input type="checkbox" checked={config.showTangent !== false} onChange={(e) => setConfig((p) => ({...p, showTangent: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
          {config.showTangent !== false && (
            <label className="block">
              <span className="flex justify-between text-[11px] text-[#64748B]"><span>Tangent x₀</span><strong>{(config.tangentX ?? 1.5).toFixed(1)}</strong></span>
              <input type="range" min={-4} max={4} step={0.25} value={config.tangentX ?? 1.5} onChange={(e) => setConfig((p) => ({...p, tangentX: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
            </label>
          )}
          <label className="flex items-center justify-between cursor-pointer">
            <span>Shade integral [0, 3]</span>
            <input type="checkbox" checked={config.showIntegral !== false} onChange={(e) => setConfig((p) => ({...p, showIntegral: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'unit-circle':
      return (
        <div className="space-y-2.5">
          <label className="block">
            <span className="flex justify-between text-[11px] text-[#64748B]"><span>Angle θ</span><strong>{config.unitAngleDeg ?? 35}°</strong></span>
            <input type="range" min={0} max={360} step={5} value={config.unitAngleDeg ?? 35} onChange={(e) => setConfig((p) => ({...p, unitAngleDeg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Show tan(θ) vertical line</span>
            <input type="checkbox" checked={config.showTanLine !== false} onChange={(e) => setConfig((p) => ({...p, showTanLine: e.target.checked}))} className="accent-[#0F766E]" />
          </label>
        </div>
      );

    case 'confusion-matrix':
      return (
        <div className="grid grid-cols-2 gap-2">
          {([
            ['cmTP', 'True Positive (TP)', 82],
            ['cmFN', 'False Negative (FN)', 9],
            ['cmFP', 'False Positive (FP)', 12],
            ['cmTN', 'True Negative (TN)', 97],
          ] as const).map(([key, lbl, def]) => (
            <label key={key} className="block">
              <span className="text-[10.5px] text-[#64748B]">{lbl}</span>
              <input
                type="number"
                min={0}
                value={config[key] ?? def}
                onChange={(e) => setConfig((p) => ({...p, [key]: Math.max(0, Number(e.target.value))}))}
                className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 font-mono dark:border-[#2C3548] dark:bg-[#1E2534]"
              />
            </label>
          ))}
        </div>
      );

    default:
      return null;
  }
};
