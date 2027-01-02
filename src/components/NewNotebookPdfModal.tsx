import {
  BookOpen,
  Check,
  FilePlus2,
  FolderOpen,
  Infinity as InfinityIcon,
  Keyboard,
  Minus,
  PenTool,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  getPaperThemeById,
  LINE_SPACING_PX,
  NOTEBOOK_TEMPLATE_OPTIONS,
  PAPER_THEMES,
  type DeviceModeBadge,
  type NotebookCoverStyle,
  type NotebookLineSpacing,
  type NotebookOrientation,
  type NotebookPageSize,
  type NotebookPaperTheme,
  type NotebookPaperThemeId,
  type NotebookPdfConfig,
  type NotebookPdfTemplateId,
} from '../engines/notebookPdfCreatorEngine';
import {BUILTIN_TEMPLATES} from '../engines/templatesEngine';
import {BINDING_OPTIONS, MILDLINER_PALETTE} from '../engines/realNotebookEngine';
import type {
  CanvasBackgroundStyle,
  NotebookBindingStyle,
  VaultFolder,
} from '../types/document';

interface PreviewProps {
  templateId: NotebookPdfTemplateId;
  paperTheme: NotebookPaperTheme;
  lineSpacing: NotebookLineSpacing;
  orientation?: NotebookOrientation;
  large?: boolean;
}

const MiniPagePreview: React.FC<PreviewProps> = ({
  templateId,
  paperTheme,
  lineSpacing,
  orientation = 'portrait',
  large = false,
}) => {
  const isLandscape = large && orientation === 'landscape';
  const vw = isLandscape ? 160 : 112;
  const vh = isLandscape ? 112 : 148;
  const bg = paperTheme.bgHex;
  const line = paperTheme.lineHex;
  const margin = paperTheme.marginHex;
  const accent = paperTheme.accentHex;
  const isDark = paperTheme.isDark;
  const lineOp = isDark ? 0.55 : 0.72;
  const spacingMult =
    lineSpacing === 'narrow' ? 0.78 : lineSpacing === 'wide' ? 1.28 : 1;

  const studyTpl = useMemo(
    () => BUILTIN_TEMPLATES.find((t) => t.id === templateId),
    [templateId]
  );

  const renderLines = (
    x1: number,
    x2: number,
    yStart: number,
    yEnd: number,
    baseGap: number,
    col = line,
    op = lineOp
  ) => {
    const gap = Math.max(4.5, baseGap * spacingMult);
    const out: React.ReactNode[] = [];
    for (let y = yStart, idx = 0; y <= yEnd; y += gap, idx++) {
      out.push(
        <line
          key={idx}
          x1={x1}
          y1={y}
          x2={x2}
          y2={y}
          stroke={col}
          strokeWidth={large ? 0.65 : 0.5}
          strokeOpacity={op}
        />
      );
    }
    return out;
  };

  const renderDots = (
    x1: number,
    x2: number,
    y1: number,
    y2: number,
    baseGap: number,
    r = large ? 0.85 : 0.65
  ) => {
    const gap = Math.max(6, baseGap * spacingMult);
    const out: React.ReactNode[] = [];
    let k = 0;
    for (let y = y1; y <= y2; y += gap) {
      for (let x = x1; x <= x2; x += gap) {
        out.push(
          <circle
            key={k++}
            cx={x}
            cy={y}
            r={r}
            fill={line}
            fillOpacity={isDark ? 0.65 : 0.78}
          />
        );
      }
    }
    return out;
  };

  const renderPaper = () => {
    const mX = Math.round(vw * 0.14);
    const hdrY = Math.round(vh * 0.1);
    const botY = vh - 6;

    if (templateId === 'blank') {
      return (
        <g>
          <rect
            x={8}
            y={8}
            width={vw - 16}
            height={vh - 16}
            rx={2}
            fill="none"
            stroke={line}
            strokeWidth={0.5}
            strokeDasharray="2.5 2.5"
            strokeOpacity={0.35}
          />
          {large && (
            <text
              x={vw / 2}
              y={vh / 2}
              textAnchor="middle"
              fill={paperTheme.textHex}
              fillOpacity={0.35}
              fontSize={7}
              fontFamily="sans-serif"
            >
              Unruled Canvas
            </text>
          )}
        </g>
      );
    }

    if (templateId === 'ruled' || templateId === 'lined-pastel-pink' || templateId === 'lined-dark-charcoal') {
      return (
        <g>
          <line x1={0} y1={hdrY} x2={vw} y2={hdrY} stroke={margin} strokeWidth={0.9} strokeOpacity={0.78} />
          <line x1={mX} y1={0} x2={mX} y2={vh} stroke={margin} strokeWidth={0.85} strokeOpacity={0.7} />
          {renderLines(0, vw, hdrY + 8, botY, large ? 9 : 8)}
        </g>
      );
    }

    if (templateId === 'school-copy') {
      const regBg = paperTheme.id === 'white' ? '#FDF8EC' : bg;
      return (
        <g>
          <rect x={0} y={0} width={vw} height={vh} fill={regBg} />
          <line x1={0} y1={hdrY} x2={vw} y2={hdrY} stroke={margin} strokeWidth={0.9} strokeOpacity={0.8} />
          <line x1={0} y1={hdrY + 2.5} x2={vw} y2={hdrY + 2.5} stroke={margin} strokeWidth={0.6} strokeOpacity={0.6} />
          <line x1={mX} y1={0} x2={mX} y2={vh} stroke={margin} strokeWidth={0.9} strokeOpacity={0.8} />
          <line x1={mX + 2.5} y1={0} x2={mX + 2.5} y2={vh} stroke={margin} strokeWidth={0.6} strokeOpacity={0.6} />
          <rect x={vw - 24} y={3} width={20} height={8} rx={1} fill="none" stroke={margin} strokeWidth={0.6} strokeOpacity={0.65} />
          {renderLines(0, vw, hdrY + 10, botY, large ? 9 : 8)}
        </g>
      );
    }

    if (templateId === 'double-line') {
      const gap = Math.max(8, (large ? 11 : 10) * spacingMult);
      const pairs: React.ReactNode[] = [];
      for (let y = hdrY + 6, i = 0; y < botY - 2; y += gap, i++) {
        pairs.push(
          <g key={i}>
            <line x1={0} y1={y} x2={vw} y2={y} stroke={line} strokeWidth={0.55} strokeOpacity={lineOp} />
            <line x1={0} y1={y + 3.2} x2={vw} y2={y + 3.2} stroke={line} strokeWidth={0.65} strokeOpacity={Math.min(0.95, lineOp + 0.12)} />
          </g>
        );
      }
      return (
        <g>
          <line x1={0} y1={hdrY} x2={vw} y2={hdrY} stroke={margin} strokeWidth={0.9} strokeOpacity={0.78} />
          <line x1={mX} y1={0} x2={mX} y2={vh} stroke={margin} strokeWidth={0.85} strokeOpacity={0.72} />
          {pairs}
        </g>
      );
    }

    if (templateId === 'four-line') {
      const gap = Math.max(11, (large ? 15 : 13) * spacingMult);
      const blue = isDark ? '#6BA3EA' : '#5E92D4';
      const rows: React.ReactNode[] = [];
      for (let y = hdrY + 5, i = 0; y < botY - 5; y += gap, i++) {
        rows.push(
          <g key={i}>
            <line x1={0} y1={y} x2={vw} y2={y} stroke={margin} strokeWidth={0.45} strokeOpacity={0.72} />
            <line x1={0} y1={y + 2.8} x2={vw} y2={y + 2.8} stroke={blue} strokeWidth={0.45} strokeOpacity={0.75} />
            <line x1={0} y1={y + 5.6} x2={vw} y2={y + 5.6} stroke={blue} strokeWidth={0.5} strokeOpacity={0.8} />
            <line x1={0} y1={y + 8.4} x2={vw} y2={y + 8.4} stroke={margin} strokeWidth={0.45} strokeOpacity={0.72} />
          </g>
        );
      }
      return (
        <g>
          <line x1={0} y1={hdrY} x2={vw} y2={hdrY} stroke={margin} strokeWidth={0.8} strokeOpacity={0.72} />
          <line x1={mX} y1={0} x2={mX} y2={vh} stroke={margin} strokeWidth={0.8} strokeOpacity={0.72} />
          {rows}
        </g>
      );
    }

    if (
      templateId === 'grid' ||
      templateId === 'grid-light-pastel' ||
      templateId === 'grid-pastel-pink' ||
      templateId === 'grid-neutral' ||
      templateId === 'grid-dark-charcoal' ||
      templateId === 'grid-dark-black'
    ) {
      const gap = Math.max(6, (large ? 9 : 8) * spacingMult);
      const els: React.ReactNode[] = [];
      for (let x = 6, i = 0; x <= vw - 6; x += gap, i++) {
        els.push(<line key={`v${i}`} x1={x} y1={6} x2={x} y2={vh - 6} stroke={line} strokeWidth={0.45} strokeOpacity={lineOp} />);
      }
      for (let y = 6, i = 0; y <= vh - 6; y += gap, i++) {
        els.push(<line key={`h${i}`} x1={6} y1={y} x2={vw - 6} y2={y} stroke={line} strokeWidth={0.45} strokeOpacity={lineOp} />);
      }
      return <g>{els}</g>;
    }

    if (templateId === 'graph') {
      const minor = Math.max(3.2, (large ? 4.4 : 4) * (0.85 + (spacingMult - 1) * 0.4));
      const gCol = paperTheme.id === 'white' || paperTheme.id === 'cream' ? '#43A36F' : isDark ? '#52B88A' : line;
      const els: React.ReactNode[] = [];
      let idx = 0;
      for (let x = 6; x <= vw - 6; x += minor, idx++) {
        const major = idx % 5 === 0;
        els.push(<line key={`gx${idx}`} x1={x} y1={6} x2={x} y2={vh - 6} stroke={gCol} strokeWidth={major ? 0.65 : 0.25} strokeOpacity={major ? 0.68 : 0.34} />);
      }
      let yIdx = 0;
      for (let y = 6; y <= vh - 6; y += minor, yIdx++) {
        const major = yIdx % 5 === 0;
        els.push(<line key={`gy${yIdx}`} x1={6} y1={y} x2={vw - 6} y2={y} stroke={gCol} strokeWidth={major ? 0.65 : 0.25} strokeOpacity={major ? 0.68 : 0.34} />);
      }
      return <g>{els}</g>;
    }

    if (
      templateId === 'dotted' ||
      templateId === 'dotted-pastel-sage' ||
      templateId === 'dotted-dark-charcoal'
    ) {
      return <g>{renderDots(8, vw - 8, 8, vh - 8, large ? 9 : 8.5)}</g>;
    }

    if (templateId === 'visual-cornell') {
      const pad = 6;
      const hY = Math.round(vh * 0.14);
      const sY = Math.round(vh * 0.78);
      const divX = Math.round(vw * 0.34);
      return (
        <g>
          <rect x={pad} y={pad} width={vw - pad * 2} height={vh - pad * 2} fill="none" stroke={line} strokeWidth={0.85} />
          <line x1={pad} y1={hY} x2={vw - pad} y2={hY} stroke={accent} strokeWidth={1.0} strokeOpacity={0.85} />
          <line x1={divX} y1={hY} x2={divX} y2={sY} stroke={accent} strokeWidth={0.9} strokeOpacity={0.8} />
          <line x1={pad} y1={sY} x2={vw - pad} y2={sY} stroke={accent} strokeWidth={1.0} strokeOpacity={0.85} />
          {renderLines(pad + 3, vw - pad - 3, hY + 8, sY - 3, 8)}
          {renderLines(pad + 3, vw - pad - 3, sY + 7, vh - pad - 3, 7)}
        </g>
      );
    }

    if (templateId === 'visual-sketch') {
      const pad = 6;
      return (
        <g>
          <rect x={pad} y={pad} width={vw - pad * 2} height={vh - pad * 2} rx={3} fill="none" stroke={line} strokeWidth={0.9} strokeOpacity={0.8} />
          {renderDots(pad + 7, vw - pad - 7, pad + 12, vh - pad - 7, 10, large ? 0.75 : 0.55)}
        </g>
      );
    }

    // Study Templates (built-in + 6 new visual-first templates)
    if (studyTpl) {
      return (
        <g>
          {studyTpl.connectors?.map((c, idx) => (
            <line
              key={`c${idx}`}
              x1={c.x1 * vw}
              y1={c.y1 * vh}
              x2={c.x2 * vw}
              y2={c.y2 * vh}
              stroke={accent}
              strokeWidth={large ? 1.1 : 0.85}
              strokeOpacity={0.78}
            />
          ))}
          {studyTpl.zones.map((z) => {
            const x = z.x * vw;
            const y = z.y * vh;
            const w = z.w * vw;
            const h = z.h * vh;
            const pillH = Math.min(large ? 9 : 6, h * 0.42);
            return (
              <g key={z.id}>
                {z.shape === 'underline' ? (
                  <line
                    x1={x}
                    y1={y + h}
                    x2={x + w}
                    y2={y + h}
                    stroke={z.accent ? accent : line}
                    strokeWidth={z.accent ? 1.15 : 0.7}
                    strokeOpacity={0.85}
                  />
                ) : (
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={z.shape === 'rounded' ? 2.2 : 0.8}
                    fill={
                      z.bgMode === 'shaded'
                        ? isDark
                          ? '#2A3342'
                          : '#F3F6FA'
                        : 'none'
                    }
                    fillOpacity={isDark ? 0.72 : 0.85}
                    stroke={z.accent ? accent : line}
                    strokeWidth={large ? 0.85 : 0.65}
                    strokeOpacity={0.75}
                  />
                )}
                {z.pillColor && z.shape !== 'underline' && (
                  <rect
                    x={x + 0.4}
                    y={y + 0.4}
                    width={Math.max(1, w - 0.8)}
                    height={pillH}
                    rx={1}
                    fill={z.pillColor}
                    fillOpacity={isDark ? 0.32 : 0.9}
                  />
                )}
                {z.bgMode === 'dot-grid' && h > 12 &&
                  renderDots(x + 4, x + w - 4, y + pillH + 5, y + h - 4, large ? 8 : 7, large ? 0.65 : 0.45)}
                {z.bgMode === 'grid' && h > 12 && (
                  <g>
                    {renderLines(x + 1, x + w - 1, y + pillH + 5, y + h - 2, large ? 7 : 6, line, lineOp * 0.65)}
                    {Array.from({length: Math.max(1, Math.floor((w - 6) / (large ? 7 : 6)))}).map((_, vi) => (
                      <line
                        key={vi}
                        x1={x + (vi + 1) * (large ? 7 : 6)}
                        y1={y + pillH + 1}
                        x2={x + (vi + 1) * (large ? 7 : 6)}
                        y2={y + h - 1}
                        stroke={line}
                        strokeWidth={0.4}
                        strokeOpacity={lineOp * 0.55}
                      />
                    ))}
                  </g>
                )}
                {(!z.bgMode || z.bgMode === 'ruled') &&
                  z.shape !== 'underline' &&
                  studyTpl.id !== 'mindmap' &&
                  h > 14 &&
                  renderLines(x + 2, x + w - 2, y + pillH + 6, y + h - 3, large ? 7.5 : 7, line, lineOp * 0.68)}
                {z.checkboxStrip && large && (
                  <g>
                    {z.checkboxStrip.map((lbl, ci) => {
                      const cx = x + w - 22 - (z.checkboxStrip!.length - 1 - ci) * 26;
                      return (
                        <g key={lbl}>
                          <rect x={cx} y={y + 2.5} width={4.2} height={4.2} rx={0.6} fill="none" stroke={accent} strokeWidth={0.6} />
                          <text x={cx + 5.8} y={y + 6.1} fontSize={3.6} fill={paperTheme.textHex} fontFamily="sans-serif">
                            {lbl}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}
                {z.tagOptions && large && (
                  <g>
                    {z.tagOptions.map((tg, ti) => {
                      const tx = x + w - 18 - (z.tagOptions!.length - 1 - ti) * 22;
                      return (
                        <rect
                          key={tg}
                          x={tx}
                          y={y + 1.5}
                          width={19}
                          height={5.2}
                          rx={1.5}
                          fill={isDark ? '#334155' : '#EEF2F7'}
                          stroke={line}
                          strokeWidth={0.4}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}
        </g>
      );
    }

    return null;
  };

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className={
        large
          ? 'w-full h-full block rounded-lg shadow-lg border border-black/15 dark:border-white/15'
          : 'w-9 h-12 shrink-0 rounded-[4px] border border-black/12 dark:border-white/15 shadow-xs bg-white'
      }
      aria-hidden="true"
    >
      <rect x={0} y={0} width={vw} height={vh} fill={bg} />
      {renderPaper()}
    </svg>
  );
};

const CoverLivePreview: React.FC<{
  title: string;
  subject: string;
  ownerName: string;
  dateStamp: string;
  coverStyle: NotebookCoverStyle;
  templateName: string;
  orientation: NotebookOrientation;
}> = ({
  title,
  subject,
  ownerName,
  dateStamp,
  coverStyle,
  templateName,
  orientation,
}) => {
  const isLandscape = orientation === 'landscape';
  const styleMap: Record<
    NotebookCoverStyle,
    {bg: string; spine: string; card: string; accent: string; text: string; muted: string; border: string; showSpine: boolean}
  > = {
    minimal: {
      bg: '#FBFBFD',
      spine: '#FBFBFD',
      card: '#FFFFFF',
      accent: '#263A59',
      text: '#111827',
      muted: '#64748B',
      border: '#CBD5E1',
      showSpine: false,
    },
    academic: {
      bg: '#FCF9F1',
      spine: '#D93025',
      card: '#FFFFFF',
      accent: '#D93025',
      text: '#141B29',
      muted: '#64748B',
      border: '#D93025',
      showSpine: true,
    },
    pastel: {
      bg: '#FBF0F5',
      spine: '#BF8CB8',
      card: '#FFFDFF',
      accent: '#9E5794',
      text: '#3D2640',
      muted: '#8C6687',
      border: '#C794BD',
      showSpine: true,
    },
    dark: {
      bg: '#191D25',
      spine: '#11141A',
      card: '#232934',
      accent: '#60A5FA',
      text: '#F1F5F9',
      muted: '#94A3B8',
      border: '#4C739E',
      showSpine: true,
    },
  };
  const s = styleMap[coverStyle];

  return (
    <div
      style={{backgroundColor: s.bg}}
      className={`relative w-full h-full rounded-lg shadow-lg border border-black/15 dark:border-white/15 overflow-hidden flex items-center justify-center ${
        isLandscape ? 'aspect-[160/112]' : 'aspect-[112/148]'
      }`}
    >
      {s.showSpine && (
        <div
          style={{backgroundColor: s.spine}}
          className="absolute inset-y-0 left-0 w-3.5"
        />
      )}
      <div
        style={{borderColor: s.border}}
        className="w-[72%] rounded border p-3 shadow-sm flex flex-col gap-1.5"
        aria-label="Cover preview"
      >
        <div style={{backgroundColor: s.accent}} className="h-1.5 w-full rounded-sm mb-1" />
        <div
          style={{color: s.text, backgroundColor: s.card}}
          className="text-center font-bold text-[12px] leading-tight line-clamp-2 py-0.5 rounded-sm"
        >
          {title.trim() || 'Study Notebook'}
        </div>
        <div style={{borderColor: s.border}} className="border-t pt-1.5 mt-1 space-y-1 text-[8px]">
          <div>
            <div style={{color: s.muted}} className="font-bold uppercase tracking-wider">Subject</div>
            <div style={{color: s.text}} className="truncate">{subject.trim() || 'General Study'}</div>
          </div>
          {ownerName.trim() && (
            <div>
              <div style={{color: s.muted}} className="font-bold uppercase tracking-wider">Name</div>
              <div style={{color: s.text}} className="truncate">{ownerName.trim()}</div>
            </div>
          )}
          {dateStamp.trim() && (
            <div>
              <div style={{color: s.muted}} className="font-bold uppercase tracking-wider">Date / Term</div>
              <div style={{color: s.text}} className="truncate">{dateStamp.trim()}</div>
            </div>
          )}
        </div>
      </div>
      <div
        style={{color: s.muted}}
        className="absolute bottom-2 inset-x-0 text-center text-[8px] font-medium"
      >
        Layout: {templateName}
      </div>
    </div>
  );
};

const DeviceBadge: React.FC<{mode: DeviceModeBadge}> = ({mode}) => {
  if (mode === 'typing') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/20">
        <Keyboard className="w-2.5 h-2.5" />
        <span>Typing</span>
      </span>
    );
  }
  if (mode === 'stylus') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/20">
        <PenTool className="w-2.5 h-2.5" />
        <span>Stylus</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
      <Sparkles className="w-2.5 h-2.5" />
      <span>Hybrid</span>
    </span>
  );
};

interface NewNotebookPdfModalProps {
  open: boolean;
  mode: 'create' | 'append';
  defaultPageSize?: NotebookPageSize;
  currentPage?: number;
  totalPages?: number;
  folders?: VaultFolder[];
  onClose: () => void;
  onCreateNotebookPdf: (config: NotebookPdfConfig) => Promise<void>;
  onCreateInfiniteCanvas?: (config: {
    title: string;
    folderId?: string | null;
    paperTheme: NotebookPaperThemeId;
    background: CanvasBackgroundStyle;
    bindingStyle?: NotebookBindingStyle;
    paperGrain?: boolean;
    inkBlendMode?: boolean;
    highlighterColor?: string;
  }) => Promise<void> | void;
  onAppendPages?: (options: {
    templateId: NotebookPdfTemplateId;
    pageSize?: NotebookPageSize;
    orientation: NotebookOrientation;
    count: number;
    insertPosition: 'after-current' | 'end';
    paperTheme?: NotebookPaperThemeId;
    lineSpacing?: NotebookLineSpacing;
  }) => Promise<void>;
}

const CANVAS_BG_OPTIONS: Array<{id: CanvasBackgroundStyle; label: string}> = [
  {id: 'blank', label: 'Blank'},
  {id: 'dots', label: 'Dots'},
  {id: 'grid', label: 'Square Grid'},
  {id: 'isometric', label: 'Isometric'},
  {id: 'lined', label: 'Lined'},
];

const InfiniteCanvasLivePreview: React.FC<{
  paperTheme: NotebookPaperTheme;
  background: CanvasBackgroundStyle;
}> = ({paperTheme, background}) => {
  const isDark = paperTheme.isDark;
  const lineCol = paperTheme.lineHex;
  const accent = paperTheme.accentHex;
  return (
    <svg
      viewBox="0 0 220 148"
      className="w-full h-full block rounded-lg shadow-lg border border-black/15 dark:border-white/15"
      aria-hidden="true"
    >
      <defs>
        <pattern id="nc-dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="7" cy="7" r="0.9" fill={lineCol} fillOpacity={isDark ? 0.65 : 0.72} />
        </pattern>
        <pattern id="nc-grid" width="14" height="14" patternUnits="userSpaceOnUse">
          <path d="M 14 0 L 0 0 0 14" fill="none" stroke={lineCol} strokeWidth="0.6" strokeOpacity={isDark ? 0.45 : 0.55} />
        </pattern>
        <pattern id="nc-lined" width="14" height="14" patternUnits="userSpaceOnUse">
          <line x1="0" y1="13.5" x2="14" y2="13.5" stroke={lineCol} strokeWidth="0.65" strokeOpacity={isDark ? 0.45 : 0.55} />
        </pattern>
        <pattern id="nc-iso" width="16" height="27.7" patternUnits="userSpaceOnUse">
          <path d="M 0 0 L 16 27.7 M 16 0 L 0 27.7 M 0 13.85 L 16 13.85" fill="none" stroke={lineCol} strokeWidth="0.5" strokeOpacity={isDark ? 0.45 : 0.55} />
        </pattern>
      </defs>
      <rect width="220" height="148" fill={paperTheme.bgHex} />
      {background !== 'blank' && (
        <rect
          width="220"
          height="148"
          fill={
            background === 'dots'
              ? 'url(#nc-dots)'
              : background === 'grid'
                ? 'url(#nc-grid)'
                : background === 'lined'
                  ? 'url(#nc-lined)'
                  : 'url(#nc-iso)'
          }
        />
      )}
      {/* Sample A4 Export Frame */}
      <rect
        x="18"
        y="16"
        width="184"
        height="116"
        rx="4"
        fill="none"
        stroke="#059669"
        strokeWidth="1"
        strokeDasharray="4 3"
        strokeOpacity="0.65"
      />
      <rect x="18" y="8" width="44" height="9" rx="2" fill="#059669" />
      <text x="23" y="14.5" fontSize="5" fill="#fff" fontWeight="700" fontFamily="sans-serif">
        Frame 1 · A4
      </text>
      {/* Floating sticky + note cards + connector */}
      <rect x="30" y="34" width="60" height="44" rx="3" fill="#FEF08A" stroke="#CA8A04" strokeWidth="0.6" />
      <line x1="36" y1="45" x2="78" y2="45" stroke="#854D0E" strokeWidth="1" strokeOpacity="0.5" />
      <line x1="36" y1="53" x2="72" y2="53" stroke="#854D0E" strokeWidth="0.8" strokeOpacity="0.4" />
      <rect x="122" y="28" width="68" height="42" rx="3" fill={isDark ? '#1E293B' : '#FFFFFF'} stroke={lineCol} strokeWidth="0.7" />
      <line x1="128" y1="39" x2="178" y2="39" stroke={paperTheme.textHex} strokeWidth="1" strokeOpacity="0.45" />
      <line x1="128" y1="47" x2="168" y2="47" stroke={paperTheme.textHex} strokeWidth="0.8" strokeOpacity="0.3" />
      <line x1="90" y1="56" x2="122" y2="49" stroke={accent} strokeWidth="1.2" />
      <path d="M 48 98 Q 92 78 134 102 T 182 94" fill="none" stroke={accent} strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.8" />
    </svg>
  );
};

const COVER_STYLES: Array<{id: NotebookCoverStyle; label: string; dot: string}> = [
  {id: 'minimal', label: 'Minimal', dot: '#263A59'},
  {id: 'academic', label: 'Academic', dot: '#D93025'},
  {id: 'pastel', label: 'Pastel', dot: '#BF8CB8'},
  {id: 'dark', label: 'Dark', dot: '#1E2128'},
];

export const NewNotebookPdfModal: React.FC<NewNotebookPdfModalProps> = ({
  open,
  mode,
  defaultPageSize = 'A4',
  currentPage = 1,
  totalPages = 1,
  folders = [],
  onClose,
  onCreateNotebookPdf,
  onCreateInfiniteCanvas,
  onAppendPages,
}) => {
  const [notebookKind, setNotebookKind] = useState<'pdf' | 'infinite-canvas'>('pdf');
  const [canvasBackground, setCanvasBackground] = useState<CanvasBackgroundStyle>('dots');
  const [bindingStyle, setBindingStyle] = useState<NotebookBindingStyle>('none');
  const [paperGrain, setPaperGrain] = useState(false);
  const [inkBlendMode, setInkBlendMode] = useState(true);
  const [highlighterColor, setHighlighterColor] = useState(MILDLINER_PALETTE[0].hex);
  const [group, setGroup] = useState<'paper' | 'templates'>('paper');
  const [templateId, setTemplateId] = useState<NotebookPdfTemplateId>('ruled');
  const [paperThemeId, setPaperThemeId] = useState<NotebookPaperThemeId>('white');
  const [lineSpacing, setLineSpacing] = useState<NotebookLineSpacing>('medium');
  const [searchQuery, setSearchQuery] = useState('');
  const [title, setTitle] = useState('Study Notebook');
  const [folderId, setFolderId] = useState<string>('');
  const [includeCoverPage, setIncludeCoverPage] = useState(false);
  const [coverStyle, setCoverStyle] = useState<NotebookCoverStyle>('academic');
  const [subject, setSubject] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [coverDateStamp, setCoverDateStamp] = useState('');
  const [previewTarget, setPreviewTarget] = useState<'page' | 'cover'>('page');
  const [firstPageDifferent, setFirstPageDifferent] = useState(false);
  const [firstPageTemplateId, setFirstPageTemplateId] =
    useState<NotebookPdfTemplateId>('revisionplanner');
  const [pageSize, setPageSize] = useState<NotebookPageSize>(defaultPageSize);
  const [orientation, setOrientation] = useState<NotebookOrientation>('portrait');
  const [pageCount, setPageCount] = useState<number>(mode === 'append' ? 1 : 5);
  const [insertPosition, setInsertPosition] = useState<'after-current' | 'end'>(
    'after-current'
  );
  const [busy, setBusy] = useState(false);

  const visibleOptions = useMemo(
    () => NOTEBOOK_TEMPLATE_OPTIONS.filter((o) => !o.hidden),
    []
  );

  const paperOptions = useMemo(
    () => visibleOptions.filter((o) => o.group === 'paper'),
    [visibleOptions]
  );
  const studyOptions = useMemo(
    () => visibleOptions.filter((o) => o.group === 'templates'),
    [visibleOptions]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = group === 'paper' ? paperOptions : studyOptions;
    if (!q) return base;
    return base.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.tagline.toLowerCase().includes(q) ||
        o.deviceMode.toLowerCase().includes(q)
    );
  }, [group, paperOptions, studyOptions, searchQuery]);

  const selectedMeta = useMemo(
    () =>
      visibleOptions.find((o) => o.id === templateId) ??
      NOTEBOOK_TEMPLATE_OPTIONS.find((o) => o.id === templateId) ??
      paperOptions[0],
    [visibleOptions, paperOptions, templateId]
  );

  const activeTheme = useMemo(
    () => getPaperThemeById(paperThemeId),
    [paperThemeId]
  );

  useEffect(() => {
    if (!open) return;
    setPageSize(defaultPageSize);
    setPageCount(mode === 'append' ? 1 : 5);
    setPreviewTarget('page');
    setSearchQuery('');
  }, [open, mode, defaultPageSize]);

  useEffect(() => {
    if (!includeCoverPage && previewTarget === 'cover') {
      setPreviewTarget('page');
    }
  }, [includeCoverPage, previewTarget]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const isAppend = mode === 'append';
  const maxPages = isAppend ? 20 : 50;
  const clampedCount = Math.max(1, Math.min(maxPages, Number(pageCount) || 1));
  const selectedFolderName = folderId
    ? folders.find((f) => f.id === folderId)?.name ?? 'Folder'
    : 'All Files';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (!isAppend && notebookKind === 'infinite-canvas' && onCreateInfiniteCanvas) {
        await onCreateInfiniteCanvas({
          title: title.trim() || 'Infinite Canvas',
          folderId: folderId || null,
          paperTheme: paperThemeId,
          background: canvasBackground,
          bindingStyle,
          paperGrain,
          inkBlendMode,
          highlighterColor,
        });
      } else if (isAppend && onAppendPages) {
        await onAppendPages({
          templateId,
          pageSize,
          orientation,
          count: clampedCount,
          insertPosition,
          paperTheme: paperThemeId,
          lineSpacing,
        });
      } else {
        await onCreateNotebookPdf({
          title: title.trim() || 'Study Notebook',
          templateId,
          pageSize,
          orientation,
          pageCount: clampedCount,
          paperTheme: paperThemeId,
          lineSpacing,
          includeCoverPage,
          coverStyle,
          subject: subject.trim(),
          ownerName: ownerName.trim(),
          coverDateStamp: coverDateStamp.trim(),
          firstPageDifferent,
          firstPageTemplateId: firstPageDifferent ? firstPageTemplateId : undefined,
          folderId: folderId || null,
        });
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSelectCard = (id: NotebookPdfTemplateId) => {
    setTemplateId(id);
    if (previewTarget === 'cover') setPreviewTarget('page');
  };

  return (
    <div
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={onClose}
      data-notebook-pdf-modal="true"
      role="dialog"
      aria-modal="true"
      aria-label="New Notebook PDF"
    >
      <div
        className={`w-full max-w-5xl max-h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-[#151C28] border border-[#DDE2EA] dark:border-[#283347] shadow-2xl overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-[#E5E9F0] dark:border-[#242F42] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              {isAppend ? (
                <FilePlus2 className="w-4.5 h-4.5" />
              ) : (
                <BookOpen className="w-4.5 h-4.5" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#141B29] dark:text-slate-100 truncate">
                {isAppend
                  ? 'Insert Template / Paper Pages'
                  : 'Create New Notebook'}
              </h2>
              <p className="text-[11px] text-[#5A6578] dark:text-slate-400 truncate">
                {isAppend
                  ? 'Mix study templates, dot grids, or dark paper into the open PDF — offline'
                  : 'Visual-first templates & themed paper built for typing, stylus, or both'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5A6578] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3.5 space-y-3.5">
            {/* Notebook Type Switcher (Create mode only) */}
            {!isAppend && onCreateInfiniteCanvas && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-notebook-mode="pdf"
                  onClick={() => setNotebookKind('pdf')}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    notebookKind === 'pdf'
                      ? 'border-emerald-600 bg-emerald-500/[0.09] text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-500/30'
                      : 'border-[#E2E8F0] dark:border-[#263245] text-[#475569] dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Multi-Page Notebook</span>
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    PDF + Templates
                  </span>
                </button>
                <button
                  type="button"
                  data-notebook-mode="infinite-canvas"
                  onClick={() => setNotebookKind('infinite-canvas')}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    notebookKind === 'infinite-canvas'
                      ? 'border-emerald-600 bg-emerald-500/[0.09] text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-500/30'
                      : 'border-[#E2E8F0] dark:border-[#263245] text-[#475569] dark:text-slate-300 hover:border-slate-300'
                  }`}
                >
                  <InfinityIcon className="w-4 h-4" />
                  <span>Infinite Canvas</span>
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    Tablet + Laptop
                  </span>
                </button>
              </div>
            )}

            {/* Top Row: Title + Save to Folder (create mode) */}
            {!isAppend && (
              <div className="grid grid-cols-1 sm:grid-cols-[1.45fr_0.55fr] gap-2.5">
                <label className="block">
                  <span className="block text-[11px] font-semibold text-[#334155] dark:text-slate-300 mb-1">
                    {notebookKind === 'infinite-canvas' ? 'Canvas Title' : 'Notebook Title'}
                  </span>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      notebookKind === 'infinite-canvas'
                        ? 'e.g. System Architecture Board, Exam Mindmap...'
                        : 'e.g. Anatomy Lectures, Physics Notes...'
                    }
                    data-notebook-title-input="true"
                    className="w-full h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-3 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/35"
                  />
                </label>

                <label className="block">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-[#334155] dark:text-slate-300 mb-1">
                    <FolderOpen className="w-3 h-3 text-emerald-600" />
                    <span>Save to Folder</span>
                  </span>
                  <select
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    data-notebook-folder-select="true"
                    className="w-full h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/35"
                  >
                    <option value="">All Files (Root)</option>
                    {folders.map((fld) => (
                      <option key={fld.id} value={fld.id}>
                        {fld.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* Infinite Canvas Configuration View */}
            {!isAppend && notebookKind === 'infinite-canvas' ? (
              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-4 items-start">
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-50/75 dark:bg-[#0F1520] p-3 space-y-2.5">
                    <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                      Canvas Background Pattern
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {CANVAS_BG_OPTIONS.map((bg) => (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => setCanvasBackground(bg.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            canvasBackground === bg.id
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#151C28] text-[#334155] dark:text-slate-200'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-50/75 dark:bg-[#0F1520] p-3 space-y-2">
                    <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                      Paper Theme ·{' '}
                      <span className="normal-case font-semibold text-emerald-700 dark:text-emerald-300">
                        {activeTheme.label}
                      </span>
                    </span>
                    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Canvas theme">
                      {PAPER_THEMES.map((th) => {
                        const selected = th.id === paperThemeId;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            title={th.label}
                            onClick={() => setPaperThemeId(th.id)}
                            style={{backgroundColor: th.bgHex}}
                            className={`w-7 h-7 rounded-full border cursor-pointer flex items-center justify-center transition-transform ${
                              selected
                                ? 'border-emerald-600 ring-2 ring-emerald-500/40 scale-110'
                                : 'border-slate-300 dark:border-slate-600 hover:scale-105'
                            }`}
                          >
                            {selected && (
                              <Check className={`w-3.5 h-3.5 stroke-[3] ${th.isDark ? 'text-white' : 'text-emerald-700'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-50/75 dark:bg-[#0F1520] p-3 space-y-2.5">
                    <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                      Real Notebook Look
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {BINDING_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBindingStyle(opt.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                            bindingStyle === opt.id
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#151C28] text-[#334155] dark:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#334155] dark:text-slate-200">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={paperGrain}
                          onChange={(e) => setPaperGrain(e.target.checked)}
                          className="accent-emerald-600"
                        />
                        <span>Paper grain</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inkBlendMode}
                          onChange={(e) => setInkBlendMode(e.target.checked)}
                          className="accent-emerald-600"
                        />
                        <span>Ink-on-paper blend</span>
                      </label>
                      <div className="flex items-center gap-1 ml-auto">
                        {MILDLINER_PALETTE.map((sw) => (
                          <button
                            key={sw.id}
                            type="button"
                            title={`Mildliner ${sw.label}`}
                            onClick={() => setHighlighterColor(sw.hex)}
                            style={{backgroundColor: sw.hex}}
                            className={`w-4 h-4 rounded-full border cursor-pointer ${
                              highlighterColor === sw.hex
                                ? 'border-[#0F172A] ring-2 ring-emerald-500/40 scale-110'
                                : 'border-black/15'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263245] bg-white dark:bg-[#111722] p-3 space-y-1.5 text-[11px] text-[#475569] dark:text-slate-300">
                    <div className="font-bold text-[#141B29] dark:text-slate-100">
                      Included in your Infinite Canvas:
                    </div>
                    <p>
                      • Smooth pan/zoom (Space+Drag, mouse wheel, two-finger pinch) + corner Minimap
                    </p>
                    <p>
                      • Freehand stylus ink with palm rejection &amp; smoothing, lasso multi-select, text, sticky notes, Ctrl+V screenshots, diagrams &amp; arrows
                    </p>
                    <p>
                      • Real Notebook Mode (spiral/stitched binding, grain, ink-on-paper blending) + Study Asset Vault
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-100/75 dark:bg-[#0D121B] p-3.5 flex flex-col items-center gap-3">
                  <div className="w-full flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                      Canvas Preview
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Unbounded · Offline
                    </span>
                  </div>
                  <div className="w-full max-w-[290px]">
                    <InfiniteCanvasLivePreview
                      paperTheme={activeTheme}
                      background={canvasBackground}
                    />
                  </div>
                  <div className="w-full rounded-xl bg-white dark:bg-[#151C28] border border-slate-200/80 dark:border-[#242F42] p-2.5 text-[10.5px] text-[#5A6578] dark:text-slate-400">
                    Saves continuously to IndexedDB in <strong className="text-[#141B29] dark:text-slate-200">{selectedFolderName}</strong>. Customize background, spacing, opacity &amp; stylus settings anytime while working.
                  </div>
                </div>
              </div>
            ) : (
            /* 2-Column Split: Left Controls & Grid | Right Live Preview */
            <div className="grid grid-cols-1 lg:grid-cols-[1.24fr_0.76fr] gap-4 items-start">
              {/* LEFT PANE */}
              <div className="space-y-3 min-w-0">
                {/* Search + 2 Clean Tabs */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-[#0E141E] p-1 rounded-xl border border-slate-200/70 dark:border-[#242F42] self-start">
                    <button
                      type="button"
                      data-notebook-tab="paper"
                      onClick={() => setGroup('paper')}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        group === 'paper'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-[#475569] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      Paper Styles ({paperOptions.length})
                    </button>
                    <button
                      type="button"
                      data-notebook-tab="templates"
                      onClick={() => setGroup('templates')}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        group === 'templates'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-[#475569] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      Study Templates ({studyOptions.length})
                    </button>
                  </div>

                  <div className="relative flex-1 sm:max-w-[205px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter templates..."
                      data-notebook-search-input="true"
                      className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] text-[11px] text-[#141B29] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  </div>
                </div>

                {/* Compact Even-Count Card Grid (single unambiguous green active state) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[250px] sm:max-h-[275px] overflow-y-auto pr-0.5">
                  {filteredItems.map((item) => {
                    const active = item.id === templateId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-notebook-template-card={item.id}
                        aria-pressed={active}
                        onClick={() => handleSelectCard(item.id)}
                        className={`text-left rounded-xl p-2 border transition-all cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? 'border-emerald-600 bg-emerald-500/[0.08] ring-2 ring-emerald-500/25 shadow-xs'
                            : 'border-[#E2E8F0] dark:border-[#263245] hover:border-slate-300 dark:hover:border-slate-600 bg-white dark:bg-[#111722]'
                        }`}
                      >
                        <MiniPagePreview
                          templateId={item.id}
                          paperTheme={activeTheme}
                          lineSpacing={lineSpacing}
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-[11.5px] font-semibold text-[#141B29] dark:text-slate-100 leading-tight line-clamp-1">
                              {item.name}
                            </span>
                            {active && (
                              <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] leading-snug text-[#5A6578] dark:text-slate-400 line-clamp-2">
                            {item.tagline}
                          </p>
                          <DeviceBadge mode={item.deviceMode} />
                        </div>
                      </button>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <div className="col-span-2 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      No templates match "{searchQuery}".
                    </div>
                  )}
                </div>

                {/* Paper Theme Swatch Bar + Line Spacing */}
                <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-50/75 dark:bg-[#0F1520] p-2.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                      Paper Theme · <span className="normal-case font-semibold text-emerald-700 dark:text-emerald-300">{activeTheme.label}</span>
                    </span>
                    <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Paper theme">
                      {PAPER_THEMES.map((th) => {
                        const selected = th.id === paperThemeId;
                        return (
                          <button
                            key={th.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            title={th.label}
                            data-paper-theme-swatch={th.id}
                            onClick={() => setPaperThemeId(th.id)}
                            style={{backgroundColor: th.bgHex}}
                            className={`w-6 h-6 rounded-full border transition-transform cursor-pointer flex items-center justify-center ${
                              selected
                                ? 'border-emerald-600 ring-2 ring-emerald-500/40 scale-110'
                                : 'border-slate-300 dark:border-slate-600 hover:scale-105'
                            }`}
                          >
                            {selected && (
                              <Check
                                className={`w-3 h-3 stroke-[3] ${
                                  th.isDark ? 'text-white' : 'text-emerald-700'
                                }`}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/75 dark:border-[#242F42]">
                    <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                      Line Spacing
                    </span>
                    <div className="inline-flex items-center gap-1 bg-white dark:bg-[#151C28] p-0.5 rounded-lg border border-slate-200 dark:border-[#2C3950]">
                      {(['narrow', 'medium', 'wide'] as NotebookLineSpacing[]).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          data-line-spacing={sp}
                          onClick={() => setLineSpacing(sp)}
                          className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold capitalize cursor-pointer transition-colors ${
                            lineSpacing === sp
                              ? 'bg-emerald-600 text-white'
                              : 'text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {sp} ({LINE_SPACING_PX[sp]}px)
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Page Size, Orientation, Starting Pages with -/+ steppers */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <label className="block">
                    <span className="block text-[10.5px] font-semibold text-[#334155] dark:text-slate-300 mb-1">
                      Page Size
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(e.target.value as NotebookPageSize)}
                      className="w-full h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2 text-xs text-[#141B29] dark:text-slate-100"
                    >
                      <option value="A4">A4</option>
                      <option value="Letter">Letter</option>
                      <option value="Legal">Legal</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="block text-[10.5px] font-semibold text-[#334155] dark:text-slate-300 mb-1">
                      Orientation
                    </span>
                    <select
                      value={orientation}
                      onChange={(e) =>
                        setOrientation(e.target.value as NotebookOrientation)
                      }
                      className="w-full h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2 text-xs text-[#141B29] dark:text-slate-100"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>

                  <div>
                    <span className="block text-[10.5px] font-semibold text-[#334155] dark:text-slate-300 mb-1">
                      {isAppend ? 'Pages (1–20)' : 'Starting Pages (1–50)'}
                    </span>
                    <div className="flex items-center h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] overflow-hidden">
                      <button
                        type="button"
                        aria-label="Decrease pages"
                        data-pages-decrement="true"
                        onClick={() => setPageCount((c) => Math.max(1, c - 1))}
                        className="w-8 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={maxPages}
                        value={pageCount}
                        onChange={(e) =>
                          setPageCount(
                            Math.max(1, Math.min(maxPages, Number(e.target.value) || 1))
                          )
                        }
                        className="w-full h-full bg-transparent text-center text-xs font-semibold text-[#141B29] dark:text-slate-100 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        aria-label="Increase pages"
                        data-pages-increment="true"
                        onClick={() =>
                          setPageCount((c) => Math.min(maxPages, c + 1))
                        }
                        className="w-8 h-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isAppend ? (
                    <label className="block">
                      <span className="block text-[10.5px] font-semibold text-[#334155] dark:text-slate-300 mb-1">
                        Insert At
                      </span>
                      <select
                        value={insertPosition}
                        onChange={(e) =>
                          setInsertPosition(e.target.value as 'after-current' | 'end')
                        }
                        className="w-full h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2 text-xs text-[#141B29] dark:text-slate-100"
                      >
                        <option value="after-current">After p.{currentPage}</option>
                        <option value="end">End (p.{totalPages})</option>
                      </select>
                    </label>
                  ) : (
                    <div className="flex items-end">
                      <label className="w-full h-9 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2.5 flex items-center gap-2 text-[11px] font-semibold text-[#334155] dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={firstPageDifferent}
                          onChange={(e) => setFirstPageDifferent(e.target.checked)}
                          className="accent-emerald-600"
                        />
                        <span className="truncate">1st Page Diff</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Optional First Page Different Selector */}
                {!isAppend && firstPageDifferent && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                      Page 1 Layout (pages 2–{clampedCount} use {selectedMeta.name})
                    </span>
                    <select
                      value={firstPageTemplateId}
                      onChange={(e) =>
                        setFirstPageTemplateId(e.target.value as NotebookPdfTemplateId)
                      }
                      data-first-page-template-select="true"
                      className="h-8 rounded-lg border border-emerald-500/35 bg-white dark:bg-[#0E141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100"
                    >
                      {visibleOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Upgradeable Cover Page Mini-Panel */}
                {!isAppend && (
                  <div className="rounded-xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-50/75 dark:bg-[#0F1520] p-2.5 space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeCoverPage}
                        onChange={(e) => {
                          setIncludeCoverPage(e.target.checked);
                          if (e.target.checked) setPreviewTarget('cover');
                        }}
                        className="accent-emerald-600"
                      />
                      <span>Include decorated cover page</span>
                    </label>
                    {includeCoverPage && (
                      <div className="space-y-2 pt-1.5 border-t border-slate-200/75 dark:border-[#242F42]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                            Cover Style
                          </span>
                          <div className="inline-flex items-center gap-1">
                            {COVER_STYLES.map((cs) => (
                              <button
                                key={cs.id}
                                type="button"
                                onClick={() => {
                                  setCoverStyle(cs.id);
                                  setPreviewTarget('cover');
                                }}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold border cursor-pointer transition-colors ${
                                  coverStyle === cs.id
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 dark:border-[#2C3950] bg-white dark:bg-[#151C28] text-[#475569] dark:text-slate-300'
                                }`}
                              >
                                <span
                                  style={{backgroundColor: cs.dot}}
                                  className="w-2.5 h-2.5 rounded-full border border-white/40"
                                />
                                <span>{cs.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="Subject / Subtitle"
                            className="h-8 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={coverDateStamp}
                            onChange={(e) => setCoverDateStamp(e.target.value)}
                            placeholder="Date / Semester"
                            className="h-8 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100"
                          />
                          <input
                            type="text"
                            value={ownerName}
                            onChange={(e) => setOwnerName(e.target.value)}
                            placeholder="Your Name"
                            className="h-8 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] bg-white dark:bg-[#0E141E] px-2.5 text-xs text-[#141B29] dark:text-slate-100"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* RIGHT PANE: Real-Time Live Preview */}
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#263245] bg-slate-100/75 dark:bg-[#0D121B] p-3.5 flex flex-col items-center gap-3">
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-slate-300">
                    Live Preview
                  </span>
                  {includeCoverPage && !isAppend ? (
                    <div className="inline-flex items-center gap-0.5 rounded-lg bg-white dark:bg-[#151C28] p-0.5 border border-slate-200 dark:border-[#2C3950]">
                      <button
                        type="button"
                        onClick={() => setPreviewTarget('page')}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          previewTarget === 'page'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-500 dark:text-slate-300'
                        }`}
                      >
                        Page
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTarget('cover')}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          previewTarget === 'cover'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-500 dark:text-slate-300'
                        }`}
                      >
                        Cover
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {pageSize} · {orientation}
                    </span>
                  )}
                </div>

                <div
                  className={`w-full flex items-center justify-center ${
                    orientation === 'landscape' ? 'max-w-[290px]' : 'max-w-[218px]'
                  }`}
                >
                  {previewTarget === 'cover' && includeCoverPage && !isAppend ? (
                    <CoverLivePreview
                      title={title}
                      subject={subject}
                      ownerName={ownerName}
                      dateStamp={coverDateStamp}
                      coverStyle={coverStyle}
                      templateName={selectedMeta.name}
                      orientation={orientation}
                    />
                  ) : (
                    <MiniPagePreview
                      templateId={templateId}
                      paperTheme={activeTheme}
                      lineSpacing={lineSpacing}
                      orientation={orientation}
                      large
                    />
                  )}
                </div>

                <div className="w-full rounded-xl bg-white dark:bg-[#151C28] border border-slate-200/80 dark:border-[#242F42] p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#141B29] dark:text-slate-100 truncate">
                      {selectedMeta.name}
                    </span>
                    <DeviceBadge mode={selectedMeta.deviceMode} />
                  </div>
                  <p className="text-[10.5px] leading-snug text-[#5A6578] dark:text-slate-400">
                    {selectedMeta.tagline}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    <span>Theme: {activeTheme.label}</span>
                    <span>•</span>
                    <span className="capitalize">{lineSpacing} spacing</span>
                    {!isAppend && firstPageDifferent && (
                      <>
                        <span>•</span>
                        <span className="text-emerald-700 dark:text-emerald-300">
                          Custom p.1
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>

          {/* Bottom Summary Bar & Actions */}
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-[#E5E9F0] dark:border-[#242F42] bg-[#F8FAFC] dark:bg-[#111722] flex flex-wrap items-center justify-between gap-2">
            <span
              data-notebook-selected-summary="true"
              className="text-[11px] text-[#475569] dark:text-slate-300"
            >
              Selected:{' '}
              {!isAppend && notebookKind === 'infinite-canvas' ? (
                <>
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    Infinite Canvas
                  </strong>{' '}
                  · {CANVAS_BG_OPTIONS.find((b) => b.id === canvasBackground)?.label ?? canvasBackground} ·{' '}
                  {activeTheme.label} · {selectedFolderName}
                </>
              ) : (
                <>
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    {selectedMeta.name}
                  </strong>{' '}
                  · {activeTheme.label} · {pageSize} {orientation} · {clampedCount}{' '}
                  page{clampedCount === 1 ? '' : 's'}
                  {!isAppend && includeCoverPage ? ' + cover' : ''}
                  {!isAppend ? ` · ${selectedFolderName}` : ''}
                </>
              )}
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-lg border border-[#D4DCE8] dark:border-[#2C3950] text-xs font-medium text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                data-notebook-create-submit="true"
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm cursor-pointer"
              >
                {busy
                  ? 'Building…'
                  : isAppend
                    ? `Insert ${clampedCount} Page${clampedCount === 1 ? '' : 's'}`
                    : notebookKind === 'infinite-canvas'
                      ? 'Create Infinite Canvas'
                      : 'Create Notebook'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
