/**
 * Offline Vector Diagram Studio Engine (Run 5A — ₹0, pure SVG + @cantoo/pdf-lib).
 *
 * Supports 7 academic diagram types:
 *   - flowchart, mindmap, tree, uml, cycle, timeline, venn
 *
 * Provides:
 *   - Curated starter diagrams & palettes
 *   - Simple text shorthand parser & serializer (two-way with drag-and-drop editor)
 *   - Crisp pure SVG renderer (light & dark themes)
 *   - True vector `@cantoo/pdf-lib` renderer (`drawVectorDiagramOnPdfPage`)
 */
import {rgb, type PDFFont, type PDFPage} from '@cantoo/pdf-lib';
import {CHART_PALETTES} from './chartEngine';
import {renderStemDiagramToSvg} from './stemDiagramEngine';
import {evaluateTableCell} from './tableFormulaEngine';
import type {
  ChartPaletteId,
  DiagramData,
  DiagramEdge,
  DiagramKind,
  DiagramNode,
  StructuredTableData,
} from '../types/document';

export const DIAGRAM_KINDS: Array<{
  id: DiagramKind;
  label: string;
  shortHint: string;
  shorthandExample: string;
}> = [
  {
    id: 'flowchart',
    label: 'Flowchart',
    shortHint: 'Steps, branches & decisions',
    shorthandExample: 'Start -> Valid Input? -[Yes]-> Process Data -> Complete\nValid Input? -[No]-> Show Error -> Review & Fix',
  },
  {
    id: 'mindmap',
    label: 'Mind Map',
    shortHint: 'Central topic & radial branches',
    shorthandExample: 'Cell Biology\n  Nucleus\n    DNA\n    RNA\n  Mitochondria\n    ATP Synthesis\n  Membrane\n    Osmosis',
  },
  {
    id: 'tree',
    label: 'Hierarchy Tree',
    shortHint: 'Top-down taxonomy or call tree',
    shorthandExample: 'Data Structures\n  Linear\n    Array\n    Linked List\n  Non-Linear\n    Tree\n    Graph',
  },
  {
    id: 'uml',
    label: 'UML Class',
    shortHint: 'Classes, fields, methods & inheritance',
    shorthandExample: 'Animal | +name: string; +age: int | +eat(); +sleep()\nDog | +breed: string | +bark()\nCat | +indoor: bool | +meow()\nDog --|> Animal\nCat --|> Animal',
  },
  {
    id: 'cycle',
    label: 'Cycle / Process',
    shortHint: 'Closed feedback or biological loop',
    shorthandExample: 'Evaporation -> Condensation -> Precipitation -> Collection',
  },
  {
    id: 'timeline',
    label: 'Timeline',
    shortHint: 'Chronological events & dates',
    shorthandExample: '1947: Independence\n1950: Constitution Adopted\n1969: ISRO Founded\n2023: Chandrayaan-3',
  },
  {
    id: 'venn',
    label: 'Venn Diagram',
    shortHint: '2 or 3 overlapping sets',
    shorthandExample: 'Set A: Mitosis | 2 diploid cells\nSet B: Meiosis | 4 haploid cells\nOverlap: DNA replication',
  },
  {
    id: 'fishbone',
    label: 'Fishbone',
    shortHint: 'Ishikawa cause & effect branches',
    shorthandExample: 'Effect: Exam Stress\nPeople: Lack of sleep\nMethod: Poor schedule\nMaterial: Scattered notes\nTime: Late start',
  },
  {
    id: 'quadrant',
    label: '2×2 Matrix',
    shortHint: 'Axis-labeled priority quadrant grid',
    shorthandExample: 'Do First: Urgent + Important\nSchedule: Important, Not Urgent\nDelegate: Urgent, Not Important\nDrop: Low Priority',
  },
  {
    id: 'swot',
    label: 'SWOT Grid',
    shortHint: '4-box structured analysis card grid',
    shorthandExample: 'Strengths: Consistent daily study\nWeaknesses: Weak revision spacing\nOpportunities: Practice papers\nThreats: Distractions',
  },
  {
    id: 'er',
    label: 'ER / System',
    shortHint: 'Tables or services with cardinality',
    shorthandExample: 'User | PK id; name; email | 1:N -> Notebook\nNotebook | PK id; FK user_id; title | 1:N -> Page\nPage | PK id; FK notebook_id; body',
  },
  {
    id: 'concept-map',
    label: 'Concept Map',
    shortHint: 'Cross-linked web with labeled relations',
    shorthandExample: 'Photosynthesis -[uses]-> Sunlight\nPhotosynthesis -[produces]-> Glucose\nGlucose -[fuels]-> Respiration\nRespiration -[releases]-> CO2',
  },
  {
    id: 'pyramid',
    label: 'Pyramid',
    shortHint: 'Layered hierarchy or funnel stages',
    shorthandExample: 'Create | Design new ideas\nEvaluate | Critique & justify\nAnalyze | Break into parts\nApply | Solve problems\nUnderstand | Explain concepts',
  },
  {
    id: 'state',
    label: 'State Machine',
    shortHint: 'Circular states with curved loops',
    shorthandExample: 'Idle -[start]-> Active\nActive -[pause]-> Paused\nPaused -[resume]-> Active\nActive -[finish]-> Done',
  },
];

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '#2563EB').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [0.15, 0.39, 0.92];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function tintHex(hex: string, mixWhite = 0.84): string {
  const [r, g, b] = hexToRgbTuple(hex);
  const nr = Math.round((r + (1 - r) * mixWhite) * 255);
  const ng = Math.round((g + (1 - g) * mixWhite) * 255);
  const nb = Math.round((b + (1 - b) * mixWhite) * 255);
  return `#${[nr, ng, nb].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

function escapeXml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizePdfText(s: string): string {
  return String(s ?? '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, ' ');
}

function makeDiagId(prefix = 'diag'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Parse simple text shorthand into positioned DiagramNodes & DiagramEdges. */
export function parseDiagramShorthand(
  kind: DiagramKind,
  shorthand: string,
  palette: ChartPaletteId = 'academic',
  title?: string
): DiagramData {
  const colors = (CHART_PALETTES[palette] ?? CHART_PALETTES.academic).colors;
  const lines = shorthand
    .split('\n')
    .map((l) => l.replace(/\r/g, ''))
    .filter((l) => l.trim().length > 0);
  const width = 680;
  const height = 400;
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];

  const getPaletteColor = (idx: number) => colors[idx % colors.length];

  if (kind === 'flowchart') {
    const labelToNode = new Map<string, DiagramNode>();
    let seq = 0;

    const ensureNode = (rawLabel: string): DiagramNode => {
      const label = rawLabel.trim();
      const existing = labelToNode.get(label.toLowerCase());
      if (existing) return existing;
      const isDecision = label.endsWith('?');
      const isTerminal =
        /^(start|begin|end|stop|done)$/i.test(label);
      const col = getPaletteColor(seq);
      const node: DiagramNode = {
        id: `n-${seq + 1}`,
        label,
        x: 60,
        y: 60,
        w: isDecision ? 132 : 128,
        h: isDecision ? 62 : 46,
        shape: isDecision ? 'diamond' : isTerminal ? 'ellipse' : 'rounded',
        fill: tintHex(col, 0.85),
        stroke: col,
      };
      seq += 1;
      labelToNode.set(label.toLowerCase(), node);
      nodes.push(node);
      return node;
    };

    for (const rawLine of lines) {
      // Support labeled arrows: `A -[Yes]-> B -> C`
      const parts = rawLine.split(/\s*-\[([^\]]+)\]->\s*|\s*->\s*/);
      // Extract tokens & edge labels manually
      const tokens: Array<{label: string; edgeLabel?: string}> = [];
      const re = /\s*(?:-\[([^\]]+)\]->|->)\s*/g;
      let lastIdx = 0;
      let pendingEdgeLabel: string | undefined;
      let m: RegExpExecArray | null;
      while ((m = re.exec(rawLine)) !== null) {
        const seg = rawLine.slice(lastIdx, m.index).trim();
        if (seg) {
          tokens.push({label: seg, edgeLabel: pendingEdgeLabel});
        }
        pendingEdgeLabel = m[1]?.trim();
        lastIdx = re.lastIndex;
      }
      const tail = rawLine.slice(lastIdx).trim();
      if (tail) tokens.push({label: tail, edgeLabel: pendingEdgeLabel});
      void parts;

      for (let i = 0; i < tokens.length; i++) {
        const cur = ensureNode(tokens[i].label);
        if (i > 0) {
          const prev = ensureNode(tokens[i - 1].label);
          edges.push({
            id: `e-${edges.length + 1}`,
            from: prev.id,
            to: cur.id,
            label: tokens[i].edgeLabel,
            style: 'solid',
          });
        }
      }
    }

    // Layered BFS auto-layout (top-to-bottom when decision branches exist, else left-to-right)
    const outMap = new Map<string, string[]>();
    const inDeg = new Map<string, number>();
    for (const n of nodes) {
      outMap.set(n.id, []);
      inDeg.set(n.id, 0);
    }
    for (const e of edges) {
      if (e.from === e.to) continue;
      const list = outMap.get(e.from) ?? [];
      if (!list.includes(e.to)) {
        list.push(e.to);
        outMap.set(e.from, list);
        inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
      }
    }

    const roots = nodes.filter((n) => (inDeg.get(n.id) ?? 0) === 0);
    const queue: string[] = (roots.length > 0 ? roots : nodes.slice(0, 1)).map((n) => n.id);
    const layerOf = new Map<string, number>();
    for (const id of queue) layerOf.set(id, 0);
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const curLayer = layerOf.get(cur) ?? 0;
      for (const nxt of outMap.get(cur) ?? []) {
        if (!layerOf.has(nxt)) {
          layerOf.set(nxt, curLayer + 1);
          queue.push(nxt);
        }
      }
    }
    for (const n of nodes) {
      if (!layerOf.has(n.id)) layerOf.set(n.id, 0);
    }

    const layers: DiagramNode[][] = [];
    for (const n of nodes) {
      const l = layerOf.get(n.id) ?? 0;
      if (!layers[l]) layers[l] = [];
      layers[l].push(n);
    }
    const compactLayers = layers.filter((arr) => arr && arr.length > 0);
    const hasBranchDecision = nodes.some(
      (n) => n.shape === 'diamond' && (outMap.get(n.id)?.length ?? 0) >= 2
    );

    if (hasBranchDecision) {
      // Top-to-bottom decision flow layout with wide horizontal separation between branches
      const layerCount = Math.max(1, compactLayers.length);
      const availH = height - 86;
      const stepY = layerCount > 1 ? Math.min(98, availH / layerCount) : 0;
      const totalH = (layerCount - 1) * stepY + 54;
      const startY = Math.max(44, Math.round((height - totalH) / 2 + 10));
      compactLayers.forEach((rowNodes, rIdx) => {
        const count = rowNodes.length;
        const spanW = width - 84;
        const gap = count > 1 ? Math.min(260, spanW / count) : 0;
        rowNodes.forEach((n, cIdx) => {
          const offset = (cIdx - (count - 1) / 2) * gap;
          n.x = Math.round(Math.max(24, Math.min(width - n.w - 24, width / 2 + offset - n.w / 2)));
          n.y = Math.round(Math.max(40, Math.min(height - n.h - 24, startY + rIdx * stepY)));
        });
      });
    } else {
      // Clean left-to-right column flow layout
      const colCount = Math.max(1, compactLayers.length);
      const availW = width - 72;
      const colW = availW / colCount;
      compactLayers.forEach((colNodes, cIdx) => {
        const count = colNodes.length;
        const availH = height - 90;
        const rowH = Math.min(110, availH / Math.max(1, count));
        const totalH = (count - 1) * rowH;
        const centerBaseY = height / 2 + 12 - totalH / 2;
        colNodes.forEach((n, rIdx) => {
          n.w = Math.min(n.w, Math.max(96, Math.round(colW - 36)));
          n.x = Math.round(36 + cIdx * colW + (colW - n.w) / 2);
          n.y = Math.round(Math.max(46, Math.min(height - n.h - 28, centerBaseY + rIdx * rowH - n.h / 2)));
        });
      });
    }
  } else if (kind === 'mindmap') {
    // Indented outline -> radial mind map
    const parsed: Array<{depth: number; label: string; id: string; parentId?: string}> = [];
    const stack: Array<{depth: number; id: string}> = [];
    for (const line of lines) {
      const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
      const depth = Math.floor(indent / 2);
      const label = line.trim().replace(/^[-*•]\s*/, '');
      if (!label) continue;
      while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
        stack.pop();
      }
      const id = `n-${parsed.length + 1}`;
      const parentId = stack[stack.length - 1]?.id;
      parsed.push({depth, label, id, parentId});
      stack.push({depth, id});
    }
    if (parsed.length > 0) {
      const root = parsed[0];
      const cx = width / 2;
      const cy = height / 2 + 12;
      const rootCol = getPaletteColor(0);
      nodes.push({
        id: root.id,
        label: root.label,
        x: Math.round(cx - 72),
        y: Math.round(cy - 26),
        w: 144,
        h: 52,
        shape: 'ellipse',
        fill: tintHex(rootCol, 0.78),
        stroke: rootCol,
      });

      const branches = parsed.filter((p) => p.parentId === root.id);
      const bCount = Math.max(1, branches.length);
      branches.forEach((br, bIdx) => {
        const angle = (bIdx / bCount) * Math.PI * 2 - Math.PI / 2;
        const rx = 185;
        const ry = 122;
        const bx = cx + Math.cos(angle) * rx;
        const by = cy + Math.sin(angle) * ry;
        const col = getPaletteColor(bIdx + 1);
        nodes.push({
          id: br.id,
          label: br.label,
          x: Math.round(Math.max(16, Math.min(width - 134, bx - 58))),
          y: Math.round(Math.max(44, Math.min(height - 54, by - 20))),
          w: 116,
          h: 40,
          shape: 'rounded',
          fill: tintHex(col, 0.85),
          stroke: col,
        });
        edges.push({
          id: `e-${edges.length + 1}`,
          from: root.id,
          to: br.id,
          curved: true,
        });

        const leaves = parsed.filter((p) => p.parentId === br.id);
        leaves.forEach((lf, lIdx) => {
          const spread = (lIdx - (leaves.length - 1) / 2) * 0.42;
          const la = angle + spread;
          const lx = cx + Math.cos(la) * (rx + 96);
          const ly = cy + Math.sin(la) * (ry + 58);
          nodes.push({
            id: lf.id,
            label: lf.label,
            x: Math.round(Math.max(12, Math.min(width - 112, lx - 50))),
            y: Math.round(Math.max(40, Math.min(height - 40, ly - 16))),
            w: 100,
            h: 32,
            shape: 'rounded',
            fill: tintHex(col, 0.92),
            stroke: col,
          });
          edges.push({
            id: `e-${edges.length + 1}`,
            from: br.id,
            to: lf.id,
            curved: true,
          });
        });
      });
    }
  } else if (kind === 'tree') {
    const parsed: Array<{depth: number; label: string; id: string; parentId?: string}> = [];
    const stack: Array<{depth: number; id: string}> = [];
    for (const line of lines) {
      const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
      const depth = Math.floor(indent / 2);
      const label = line.trim().replace(/^[-*•]\s*/, '');
      if (!label) continue;
      while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
        stack.pop();
      }
      const id = `n-${parsed.length + 1}`;
      const parentId = stack[stack.length - 1]?.id;
      parsed.push({depth, label, id, parentId});
      stack.push({depth, id});
    }
    const levels = new Map<number, typeof parsed>();
    for (const p of parsed) {
      const arr = levels.get(p.depth) ?? [];
      arr.push(p);
      levels.set(p.depth, arr);
    }
    const maxDepth = Math.max(0, ...Array.from(levels.keys()));
    const levelGap = Math.min(110, (height - 90) / Math.max(1, maxDepth + 1));

    for (const [depth, items] of levels.entries()) {
      const slotW = (width - 40) / Math.max(1, items.length);
      items.forEach((item, idx) => {
        const col = getPaletteColor(depth);
        const desiredW = Math.min(340, Math.max(96, Math.round(item.label.length * 7.2 + 28)));
        const w = Math.min(desiredW, Math.max(88, slotW - 16));
        nodes.push({
          id: item.id,
          label: item.label,
          x: Math.round(20 + idx * slotW + (slotW - w) / 2),
          y: Math.round(56 + depth * levelGap),
          w,
          h: 40,
          shape: 'rounded',
          fill: tintHex(col, 0.85),
          stroke: col,
        });
        if (item.parentId) {
          edges.push({
            id: `e-${edges.length + 1}`,
            from: item.parentId,
            to: item.id,
            style: 'solid',
          });
        }
      });
    }
  } else if (kind === 'uml') {
    const classMap = new Map<string, DiagramNode>();
    const rawEdges: Array<{from: string; to: string; style: 'solid' | 'dashed' | 'inheritance'}> = [];

    for (const line of lines) {
      const inh = line.match(/^(.+?)\s*--\|>\s*(.+)$/);
      if (inh) {
        rawEdges.push({from: inh[1].trim(), to: inh[2].trim(), style: 'inheritance'});
        continue;
      }
      const assoc = line.match(/^(.+?)\s*(?:-->|->)\s*(.+)$/);
      if (assoc) {
        rawEdges.push({from: assoc[1].trim(), to: assoc[2].trim(), style: 'solid'});
        continue;
      }
      const segs = line.split('|').map((s) => s.trim());
      const className = segs[0];
      if (!className) continue;
      const attrs = segs[1]
        ? segs[1].split(';').map((s) => s.trim()).filter(Boolean)
        : [];
      const methods = segs[2]
        ? segs[2].split(';').map((s) => s.trim()).filter(Boolean)
        : [];
      const col = getPaletteColor(nodes.length);
      const boxH = Math.max(76, 36 + (attrs.length + methods.length) * 16 + 14);
      const node: DiagramNode = {
        id: `n-${nodes.length + 1}`,
        label: className,
        x: 40,
        y: 60,
        w: 176,
        h: boxH,
        shape: 'uml-class',
        fill: tintHex(col, 0.9),
        stroke: col,
        attributes: attrs,
        methods,
      };
      classMap.set(className.toLowerCase(), node);
      nodes.push(node);
    }

    // Layout UML classes cleanly
    const cols = Math.min(3, Math.max(1, nodes.length));
    const slotW = (width - 40) / cols;
    nodes.forEach((n, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      n.x = Math.round(20 + c * slotW + (slotW - n.w) / 2);
      n.y = Math.round(58 + r * 155);
    });

    for (const re of rawEdges) {
      const a = classMap.get(re.from.toLowerCase());
      const b = classMap.get(re.to.toLowerCase());
      if (a && b) {
        edges.push({
          id: `e-${edges.length + 1}`,
          from: a.id,
          to: b.id,
          style: re.style,
        });
      }
    }
  } else if (kind === 'cycle') {
    const rawSteps = lines
      .join(' -> ')
      .split(/\s*->\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    const count = Math.max(1, rawSteps.length);
    const cx = width / 2;
    const cy = height / 2 + 12;
    const rx = 200;
    const ry = 122;

    rawSteps.forEach((label, idx) => {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const col = getPaletteColor(idx);
      const w = 132;
      const h = 46;
      nodes.push({
        id: `n-${idx + 1}`,
        label,
        x: Math.round(cx + Math.cos(angle) * rx - w / 2),
        y: Math.round(cy + Math.sin(angle) * ry - h / 2),
        w,
        h,
        shape: 'rounded',
        fill: tintHex(col, 0.84),
        stroke: col,
      });
    });

    for (let i = 0; i < nodes.length; i++) {
      const next = nodes[(i + 1) % nodes.length];
      if (nodes.length > 1) {
        edges.push({
          id: `e-${i + 1}`,
          from: nodes[i].id,
          to: next.id,
          curved: true,
        });
      }
    }
  } else if (kind === 'timeline') {
    const entries = lines
      .flatMap((l) => l.split('|'))
      .map((s) => s.trim())
      .filter(Boolean);
    const count = Math.max(1, entries.length);
    const spanW = width - 90;
    const stepX = count > 1 ? spanW / (count - 1) : 0;
    const axisY = height / 2 + 12;

    entries.forEach((entry, idx) => {
      const colonIdx = entry.indexOf(':');
      const dateStr = colonIdx > 0 ? entry.slice(0, colonIdx).trim() : `Step ${idx + 1}`;
      const desc = colonIdx > 0 ? entry.slice(colonIdx + 1).trim() : entry;
      const col = getPaletteColor(idx);
      const xCenter = count === 1 ? width / 2 : 45 + idx * stepX;
      const isTop = idx % 2 === 0;
      const w = Math.min(148, Math.max(104, spanW / Math.max(2, count) + 12));
      nodes.push({
        id: `n-${idx + 1}`,
        label: dateStr,
        subtitle: desc,
        x: Math.round(Math.max(12, Math.min(width - w - 12, xCenter - w / 2))),
        y: Math.round(isTop ? axisY - 94 : axisY + 26),
        w,
        h: 64,
        shape: 'milestone',
        fill: tintHex(col, 0.86),
        stroke: col,
      });
      if (idx > 0) {
        edges.push({
          id: `e-${idx}`,
          from: `n-${idx}`,
          to: `n-${idx + 1}`,
          style: 'solid',
        });
      }
    });
  } else if (kind === 'venn') {
    // Expect up to 3 sets + optional Overlap line
    const sets: Array<{label: string; subtitle: string}> = [];
    let overlapText = '';
    for (const line of lines) {
      if (/^overlap\s*:/i.test(line)) {
        overlapText = line.replace(/^overlap\s*:/i, '').trim();
        continue;
      }
      const clean = line.replace(/^set\s*[abc123]?\s*:\s*/i, '');
      const parts = clean.split('|').map((s) => s.trim());
      sets.push({
        label: parts[0] || `Set ${sets.length + 1}`,
        subtitle: parts[1] || '',
      });
    }
    const usedSets = sets.slice(0, 3);
    if (usedSets.length === 0) {
      usedSets.push({label: 'Set A', subtitle: ''}, {label: 'Set B', subtitle: ''});
    }
    const r = usedSets.length === 3 ? 102 : 114;
    const cx = width / 2;
    const cy = height / 2 + (usedSets.length === 3 ? 18 : 10);
    const positions =
      usedSets.length === 3
        ? [
            {x: cx - 68, y: cy - 42},
            {x: cx + 68, y: cy - 42},
            {x: cx, y: cy + 56},
          ]
        : [
            {x: cx - 78, y: cy},
            {x: cx + 78, y: cy},
          ];

    usedSets.forEach((st, idx) => {
      const col = getPaletteColor(idx);
      const pos = positions[idx];
      nodes.push({
        id: `n-${idx + 1}`,
        label: st.label,
        subtitle: st.subtitle,
        x: Math.round(pos.x - r),
        y: Math.round(pos.y - r),
        w: r * 2,
        h: r * 2,
        shape: 'venn-circle',
        fill: tintHex(col, 0.72),
        stroke: col,
      });
    });

    if (overlapText) {
      nodes.push({
        id: `n-overlap`,
        label: overlapText,
        x: Math.round(cx - 56),
        y: Math.round(cy - 18),
        w: 112,
        h: 36,
        shape: 'rounded',
        fill: '#FFFFFF',
        stroke: '#475569',
      });
    }
  } else if (kind === 'fishbone') {
    let effectLabel = 'Core Problem';
    const causes: Array<{cat: string; detail: string}> = [];
    for (const line of lines) {
      const [lhs, ...rest] = line.split(':');
      const rhs = rest.join(':').trim();
      if (/^effect/i.test(lhs.trim()) && rhs) {
        effectLabel = rhs;
      } else {
        causes.push({
          cat: lhs.trim() || `Cause ${causes.length + 1}`,
          detail: rhs,
        });
      }
    }
    const effectNode: DiagramNode = {
      id: 'n-effect',
      label: effectLabel,
      x: 520,
      y: 176,
      w: 132,
      h: 52,
      shape: 'capsule',
      fill: tintHex(getPaletteColor(0), 0.78),
      stroke: getPaletteColor(0),
    };
    nodes.push(effectNode);

    const topCauses = causes.filter((_, i) => i % 2 === 0);
    const botCauses = causes.filter((_, i) => i % 2 === 1);
    const placeRow = (arr: typeof causes, isTop: boolean) => {
      const span = 420;
      const step = arr.length > 0 ? span / arr.length : span;
      arr.forEach((c, idx) => {
        const col = getPaletteColor(idx + (isTop ? 1 : 3));
        const nid = `n-${nodes.length + 1}`;
        const nx = Math.round(36 + idx * step + (step - 144) / 2);
        nodes.push({
          id: nid,
          label: c.cat,
          subtitle: c.detail || undefined,
          x: Math.max(24, Math.min(370, nx)),
          y: isTop ? 58 : 292,
          w: 146,
          h: c.detail ? 58 : 46,
          shape: 'rounded',
          fill: tintHex(col, 0.85),
          stroke: col,
        });
        edges.push({
          id: `e-${edges.length + 1}`,
          from: nid,
          to: effectNode.id,
          style: 'solid',
        });
      });
    };
    placeRow(topCauses, true);
    placeRow(botCauses, false);
  } else if (kind === 'quadrant' || kind === 'swot') {
    const defaults =
      kind === 'swot'
        ? [
            {lbl: 'Strengths', sub: 'Internal advantages'},
            {lbl: 'Weaknesses', sub: 'Areas to improve'},
            {lbl: 'Opportunities', sub: 'External growth'},
            {lbl: 'Threats', sub: 'Risks to watch'},
          ]
        : [
            {lbl: 'Do First', sub: 'Urgent + Important'},
            {lbl: 'Schedule', sub: 'Important, Later'},
            {lbl: 'Delegate', sub: 'Urgent, Low Impact'},
            {lbl: 'Drop', sub: 'Low Priority'},
          ];
    const items = lines.slice(0, 4).map((l) => {
      const [a, ...r] = l.split(':');
      return {lbl: a.trim(), sub: r.join(':').trim()};
    });
    while (items.length < 4) items.push(defaults[items.length]);
    const coords = [
      {x: 64, y: 58},
      {x: 364, y: 58},
      {x: 64, y: 218},
      {x: 364, y: 218},
    ];
    items.slice(0, 4).forEach((it, idx) => {
      const col = getPaletteColor(idx);
      nodes.push({
        id: `n-${idx + 1}`,
        label: it.lbl,
        subtitle: it.sub || undefined,
        x: coords[idx].x,
        y: coords[idx].y,
        w: 252,
        h: 124,
        shape: 'rounded',
        fill: tintHex(col, 0.88),
        stroke: col,
      });
    });
  } else if (kind === 'er') {
    const rawEntities: Array<{name: string; attrs: string[]; rel?: {card: string; target: string}}> = [];
    for (const line of lines) {
      const segs = line.split('|').map((s) => s.trim()).filter(Boolean);
      if (segs.length === 0) continue;
      const name = segs[0];
      const attrs = (segs[1] ?? '').split(';').map((a) => a.trim()).filter(Boolean);
      let rel: {card: string; target: string} | undefined;
      const relSeg = segs.find((s) => s.includes('->'));
      if (relSeg) {
        const [card, tgt] = relSeg.split('->').map((x) => x.trim());
        if (tgt) rel = {card: card || '1:N', target: tgt};
      }
      rawEntities.push({name, attrs, rel});
    }
    const count = Math.max(1, rawEntities.length);
    const gap = 36;
    const nw = Math.min(182, Math.floor((width - 64 - gap * (count - 1)) / count));
    rawEntities.forEach((ent, idx) => {
      const col = getPaletteColor(idx);
      const nh = Math.max(112, 48 + ent.attrs.length * 18);
      nodes.push({
        id: `n-${idx + 1}`,
        label: ent.name,
        attributes: ent.attrs.length > 0 ? ent.attrs : ['PK id'],
        x: Math.round(32 + idx * (nw + gap)),
        y: Math.round((height - nh) / 2 + 12),
        w: nw,
        h: nh,
        shape: 'er-entity',
        fill: '#FFFFFF',
        stroke: col,
      });
    });
    const byName = new Map(nodes.map((n) => [n.label.toLowerCase(), n.id]));
    rawEntities.forEach((ent, idx) => {
      if (!ent.rel) return;
      const tgtId = byName.get(ent.rel.target.toLowerCase());
      if (tgtId) {
        edges.push({
          id: `e-${edges.length + 1}`,
          from: `n-${idx + 1}`,
          to: tgtId,
          label: ent.rel.card,
          cardinality: ent.rel.card,
          style: 'solid',
        });
      }
    });
  } else if (kind === 'concept-map') {
    const labelMap = new Map<string, DiagramNode>();
    let seq = 0;
    const ensure = (raw: string): DiagramNode => {
      const lbl = raw.trim();
      const ex = labelMap.get(lbl.toLowerCase());
      if (ex) return ex;
      const col = getPaletteColor(seq);
      const n: DiagramNode = {
        id: `n-${seq + 1}`,
        label: lbl,
        x: 100,
        y: 100,
        w: 138,
        h: 48,
        shape: seq === 0 ? 'hexagon' : 'capsule',
        fill: tintHex(col, 0.85),
        stroke: col,
      };
      seq += 1;
      labelMap.set(lbl.toLowerCase(), n);
      nodes.push(n);
      return n;
    };
    for (const line of lines) {
      const m = line.match(/^(.+?)\s*-\[([^\]]+)\]->\s*(.+)$/);
      if (m) {
        const a = ensure(m[1]);
        const b = ensure(m[3]);
        edges.push({
          id: `e-${edges.length + 1}`,
          from: a.id,
          to: b.id,
          label: m[2].trim(),
          style: 'solid',
          curved: true,
        });
      } else if (line.includes('->')) {
        const parts = line.split('->').map((x) => x.trim()).filter(Boolean);
        for (let i = 1; i < parts.length; i++) {
          const a = ensure(parts[i - 1]);
          const b = ensure(parts[i]);
          edges.push({id: `e-${edges.length + 1}`, from: a.id, to: b.id, style: 'solid', curved: true});
        }
      }
    }
    // Position hub at top-center, others in clean lower ellipse ring
    const cx = width / 2;
    const cy = height / 2 + 12;
    nodes.forEach((n, idx) => {
      if (idx === 0) {
        n.x = Math.round(cx - n.w / 2);
        n.y = Math.round(cy - n.h / 2);
      } else {
        const ang = -Math.PI / 2 + ((idx - 1) / Math.max(1, nodes.length - 1)) * Math.PI * 2;
        n.x = Math.round(cx + Math.cos(ang) * 215 - n.w / 2);
        n.y = Math.round(cy + Math.sin(ang) * 130 - n.h / 2);
      }
    });
  } else if (kind === 'pyramid') {
    const layers = lines.slice(0, 6);
    const count = Math.max(1, layers.length);
    const layerH = Math.min(54, Math.floor((height - 86) / count) - 6);
    const startY = Math.round((height - count * (layerH + 8)) / 2 + 14);
    layers.forEach((line, idx) => {
      const [lbl, ...rest] = line.split('|');
      const col = getPaletteColor(idx);
      const frac = 0.28 + (idx / Math.max(1, count - 1 || 1)) * 0.62;
      const w = Math.round((width - 120) * frac);
      nodes.push({
        id: `n-${idx + 1}`,
        label: lbl.trim(),
        subtitle: rest.join('|').trim() || undefined,
        x: Math.round((width - w) / 2),
        y: startY + idx * (layerH + 8),
        w,
        h: layerH,
        shape: 'trapezoid',
        fill: tintHex(col, 0.8),
        stroke: col,
      });
    });
  } else if (kind === 'state') {
    const labelMap = new Map<string, DiagramNode>();
    let seq = 0;
    const ensure = (raw: string): DiagramNode => {
      const lbl = raw.trim();
      const ex = labelMap.get(lbl.toLowerCase());
      if (ex) return ex;
      const col = getPaletteColor(seq);
      const n: DiagramNode = {
        id: `n-${seq + 1}`,
        label: lbl,
        x: 100,
        y: 150,
        w: 92,
        h: 92,
        shape: 'state-circle',
        fill: tintHex(col, 0.84),
        stroke: col,
      };
      seq += 1;
      labelMap.set(lbl.toLowerCase(), n);
      nodes.push(n);
      return n;
    };
    for (const line of lines) {
      const m = line.match(/^(.+?)\s*-\[([^\]]+)\]->\s*(.+)$/);
      if (m) {
        const a = ensure(m[1]);
        const b = ensure(m[3]);
        edges.push({
          id: `e-${edges.length + 1}`,
          from: a.id,
          to: b.id,
          label: m[2].trim(),
          style: 'solid',
          curved: true,
        });
      }
    }
    const cx = width / 2;
    const cy = height / 2 + 12;
    const rX = Math.min(220, width * 0.34);
    const rY = Math.min(115, height * 0.28);
    nodes.forEach((n, idx) => {
      if (nodes.length <= 4) {
        const spacing = (width - 120) / Math.max(1, nodes.length);
        n.x = Math.round(60 + idx * spacing + (spacing - n.w) / 2);
        n.y = Math.round(cy - n.h / 2 + (idx % 2 === 1 ? -28 : 28));
      } else {
        const ang = -Math.PI / 2 + (idx / nodes.length) * Math.PI * 2;
        n.x = Math.round(cx + Math.cos(ang) * rX - n.w / 2);
        n.y = Math.round(cy + Math.sin(ang) * rY - n.h / 2);
      }
    });
  }

  return {
    id: makeDiagId('diag'),
    kind,
    title:
      title ??
      DIAGRAM_KINDS.find((k) => k.id === kind)?.label ??
      'Diagram',
    palette,
    nodes,
    edges,
    shorthand,
    width,
    height,
    style: 'clean',
  };
}

/**
 * Deterministic collision-avoidance pass enforcing minimum `minGap` px clearance
 * between every pair of movable nodes (skips intentionally overlapping Venn circles).
 */
export function resolveDiagramNodeCollisions(
  nodes: DiagramNode[],
  minGap = 32,
  canvasWidth = 680,
  canvasHeight = 400
): DiagramNode[] {
  const out = nodes.map((n) => ({...n}));
  const isVenn = out.some((n) => n.shape === 'venn-circle');
  const isPyramid = out.some((n) => n.shape === 'trapezoid');
  if (isVenn || isPyramid || out.length <= 1) return out;

  for (let iter = 0; iter < 18; iter++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i];
        const b = out[j];
        const ax1 = a.x;
        const ay1 = a.y;
        const ax2 = a.x + a.w;
        const ay2 = a.y + a.h;
        const bx1 = b.x;
        const by1 = b.y;
        const bx2 = b.x + b.w;
        const by2 = b.y + b.h;

        const overlapX = Math.min(ax2, bx2) - Math.max(ax1, bx1) + minGap;
        const overlapY = Math.min(ay2, by2) - Math.max(ay1, by1) + minGap;

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          const acx = (ax1 + ax2) / 2;
          const acy = (ay1 + ay2) / 2;
          const bcx = (bx1 + bx2) / 2;
          const bcy = (by1 + by2) / 2;

          if (overlapX < overlapY) {
            const dir = bcx >= acx ? 1 : -1;
            const shift = overlapX / 2 + 1;
            a.x -= dir * shift;
            b.x += dir * shift;
          } else {
            const dir = bcy >= acy ? 1 : -1;
            const shift = overlapY / 2 + 1;
            a.y -= dir * shift;
            b.y += dir * shift;
          }

          a.x = Math.round(Math.max(12, Math.min(canvasWidth - a.w - 12, a.x)));
          a.y = Math.round(Math.max(38, Math.min(canvasHeight - a.h - 12, a.y)));
          b.x = Math.round(Math.max(12, Math.min(canvasWidth - b.w - 12, b.x)));
          b.y = Math.round(Math.max(38, Math.min(canvasHeight - b.h - 12, b.y)));
        }
      }
    }
    if (!moved) break;
  }
  return out;
}

/** One-click Auto-Layout ("Tidy Up") re-running optimal geometry + 32px clearance pass. */
export function tidyUpDiagramLayout(diagram: DiagramData): DiagramData {
  if (diagram.stemConfig) return diagram;
  const text = diagram.shorthand?.trim() || serializeDiagramToShorthand(diagram);
  const relaid = parseDiagramShorthand(
    diagram.kind,
    text,
    diagram.palette,
    diagram.title
  );
  return {
    ...diagram,
    nodes: resolveDiagramNodeCollisions(
      relaid.nodes,
      32,
      diagram.width || 680,
      diagram.height || 400
    ),
    edges: relaid.edges,
    shorthand: text,
  };
}

export type FlowchartPresetId = 'decision' | 'process' | 'system';

export const FLOWCHART_STARTER_PRESETS: Array<{
  id: FlowchartPresetId;
  label: string;
  description: string;
}> = [
  {
    id: 'decision',
    label: 'Decision Tree',
    description: 'Clean Yes / No branch with zero crossings',
  },
  {
    id: 'process',
    label: 'Simple Process',
    description: 'Linear 4-step workflow left to right',
  },
  {
    id: 'system',
    label: 'System Map',
    description: 'Architecture & concept flow in two rows',
  },
];

/** Build one of the 3 clean, well-spaced, non-crossing flowchart starter layouts. */
export function createFlowchartPreset(
  preset: FlowchartPresetId = 'decision',
  palette: ChartPaletteId = 'academic'
): DiagramData {
  const colors = (CHART_PALETTES[palette] ?? CHART_PALETTES.academic).colors;
  const col = (idx: number) => colors[idx % colors.length];
  const width = 680;
  const height = 400;

  if (preset === 'process') {
    const nodes: DiagramNode[] = [
      {
        id: 'n-1',
        label: 'Start',
        x: 28,
        y: 176,
        w: 100,
        h: 48,
        shape: 'ellipse',
        fill: tintHex(col(0), 0.85),
        stroke: col(0),
      },
      {
        id: 'n-2',
        label: 'Gather Input',
        x: 190,
        y: 176,
        w: 120,
        h: 48,
        shape: 'rounded',
        fill: tintHex(col(1), 0.85),
        stroke: col(1),
      },
      {
        id: 'n-3',
        label: 'Process',
        x: 372,
        y: 176,
        w: 116,
        h: 48,
        shape: 'rounded',
        fill: tintHex(col(2), 0.85),
        stroke: col(2),
      },
      {
        id: 'n-4',
        label: 'Output',
        x: 550,
        y: 176,
        w: 102,
        h: 48,
        shape: 'ellipse',
        fill: tintHex(col(3), 0.85),
        stroke: col(3),
      },
    ];
    const edges: DiagramEdge[] = [
      {id: 'e-1', from: 'n-1', to: 'n-2', style: 'solid'},
      {id: 'e-2', from: 'n-2', to: 'n-3', label: 'valid', style: 'solid'},
      {id: 'e-3', from: 'n-3', to: 'n-4', label: 'final', style: 'solid'},
    ];
    const d: DiagramData = {
      id: makeDiagId('diag'),
      kind: 'flowchart',
      title: 'Simple Process Flow',
      palette,
      nodes,
      edges,
      shorthand: '',
      width,
      height,
    };
    d.shorthand = serializeDiagramToShorthand(d);
    return d;
  }

  if (preset === 'system') {
    const nodes: DiagramNode[] = [
      {
        id: 'n-1',
        label: 'User Interface',
        x: 34,
        y: 112,
        w: 142,
        h: 52,
        shape: 'rounded',
        fill: tintHex(col(0), 0.85),
        stroke: col(0),
      },
      {
        id: 'n-2',
        label: 'Core Engine',
        x: 268,
        y: 112,
        w: 144,
        h: 52,
        shape: 'rounded',
        fill: tintHex(col(1), 0.85),
        stroke: col(1),
      },
      {
        id: 'n-3',
        label: 'Local Storage',
        x: 504,
        y: 112,
        w: 142,
        h: 52,
        shape: 'rounded',
        fill: tintHex(col(2), 0.85),
        stroke: col(2),
      },
      {
        id: 'n-4',
        label: 'Canvas Layer',
        x: 34,
        y: 268,
        w: 142,
        h: 52,
        shape: 'rounded',
        fill: tintHex(col(3), 0.85),
        stroke: col(3),
      },
      {
        id: 'n-5',
        label: 'PDF Exporter',
        x: 268,
        y: 268,
        w: 144,
        h: 52,
        shape: 'rounded',
        fill: tintHex(col(4), 0.85),
        stroke: col(4),
      },
      {
        id: 'n-6',
        label: 'Offline Cache',
        x: 504,
        y: 268,
        w: 142,
        h: 52,
        shape: 'rounded',
        fill: tintHex(col(5), 0.85),
        stroke: col(5),
      },
    ];
    const edges: DiagramEdge[] = [
      {id: 'e-1', from: 'n-1', to: 'n-2', label: 'action', style: 'solid'},
      {id: 'e-2', from: 'n-2', to: 'n-3', label: 'save', style: 'solid'},
      {id: 'e-3', from: 'n-1', to: 'n-4', label: 'draw', style: 'solid'},
      {id: 'e-4', from: 'n-2', to: 'n-5', label: 'render', style: 'solid'},
      {id: 'e-5', from: 'n-3', to: 'n-6', label: 'sync', style: 'solid'},
    ];
    const d: DiagramData = {
      id: makeDiagId('diag'),
      kind: 'flowchart',
      title: 'System / Concept Map',
      palette,
      nodes,
      edges,
      shorthand: '',
      width,
      height,
    };
    d.shorthand = serializeDiagramToShorthand(d);
    return d;
  }

  // Default: Clean symmetric Decision Tree (zero crossing arrows, crisp Yes/No pills)
  const nodes: DiagramNode[] = [
    {
      id: 'n-1',
      label: 'Start',
      x: 280,
      y: 44,
      w: 120,
      h: 44,
      shape: 'ellipse',
      fill: tintHex(col(0), 0.85),
      stroke: col(0),
    },
    {
      id: 'n-2',
      label: 'Valid Input?',
      x: 266,
      y: 126,
      w: 148,
      h: 68,
      shape: 'diamond',
      fill: tintHex(col(1), 0.85),
      stroke: col(1),
    },
    {
      id: 'n-3',
      label: 'Process Data',
      x: 92,
      y: 230,
      w: 138,
      h: 48,
      shape: 'rounded',
      fill: tintHex(col(2), 0.85),
      stroke: col(2),
    },
    {
      id: 'n-4',
      label: 'Complete',
      x: 101,
      y: 318,
      w: 120,
      h: 44,
      shape: 'ellipse',
      fill: tintHex(col(3), 0.85),
      stroke: col(3),
    },
    {
      id: 'n-5',
      label: 'Show Error',
      x: 450,
      y: 230,
      w: 138,
      h: 48,
      shape: 'rounded',
      fill: tintHex(col(4), 0.85),
      stroke: col(4),
    },
    {
      id: 'n-6',
      label: 'Review & Fix',
      x: 450,
      y: 318,
      w: 138,
      h: 48,
      shape: 'rounded',
      fill: tintHex(col(5), 0.85),
      stroke: col(5),
    },
  ];
  const edges: DiagramEdge[] = [
    {id: 'e-1', from: 'n-1', to: 'n-2', style: 'solid'},
    {id: 'e-2', from: 'n-2', to: 'n-3', label: 'Yes', style: 'solid'},
    {id: 'e-3', from: 'n-3', to: 'n-4', style: 'solid'},
    {id: 'e-4', from: 'n-2', to: 'n-5', label: 'No', style: 'solid'},
    {id: 'e-5', from: 'n-5', to: 'n-6', style: 'solid'},
  ];
  const d: DiagramData = {
    id: makeDiagId('diag'),
    kind: 'flowchart',
    title: 'Decision Tree',
    palette,
    nodes,
    edges,
    shorthand: '',
    width,
    height,
  };
  d.shorthand = serializeDiagramToShorthand(d);
  return d;
}

/** Create a starter diagram for any of the 7 supported kinds. */
export function createDefaultDiagram(
  kind: DiagramKind = 'flowchart',
  palette: ChartPaletteId = 'academic'
): DiagramData {
  if (kind === 'flowchart') {
    return createFlowchartPreset('decision', palette);
  }
  const meta = DIAGRAM_KINDS.find((k) => k.id === kind) ?? DIAGRAM_KINDS[0];
  return parseDiagramShorthand(kind, meta.shorthandExample, palette, meta.label);
}

/** Serialize edited DiagramData nodes/edges back into readable shorthand. */
export function serializeDiagramToShorthand(diagram: DiagramData): string {
  if (diagram.kind === 'timeline') {
    return diagram.nodes
      .map((n) => (n.subtitle ? `${n.label}: ${n.subtitle}` : n.label))
      .join('\n');
  }
  if (diagram.kind === 'uml') {
    const classLines = diagram.nodes.map((n) => {
      const a = (n.attributes ?? []).join('; ');
      const m = (n.methods ?? []).join('; ');
      return [n.label, a, m].filter(Boolean).join(' | ');
    });
    const byId = new Map(diagram.nodes.map((n) => [n.id, n.label]));
    const edgeLines = diagram.edges.map((e) => {
      const arrow = e.style === 'inheritance' ? '--|>' : '->';
      return `${byId.get(e.from) ?? e.from} ${arrow} ${byId.get(e.to) ?? e.to}`;
    });
    return [...classLines, ...edgeLines].join('\n');
  }
  if (diagram.kind === 'venn') {
    const lines: string[] = [];
    let setIdx = 0;
    for (const n of diagram.nodes) {
      if (n.shape === 'venn-circle') {
        const letter = String.fromCharCode(65 + setIdx);
        setIdx += 1;
        lines.push(
          `Set ${letter}: ${n.label}${n.subtitle ? ` | ${n.subtitle}` : ''}`
        );
      } else {
        lines.push(`Overlap: ${n.label}`);
      }
    }
    return lines.join('\n');
  }
  if (diagram.kind === 'mindmap' || diagram.kind === 'tree') {
    const childrenMap = new Map<string, string[]>();
    const hasParent = new Set<string>();
    for (const e of diagram.edges) {
      const list = childrenMap.get(e.from) ?? [];
      list.push(e.to);
      childrenMap.set(e.from, list);
      hasParent.add(e.to);
    }
    const nodeById = new Map(diagram.nodes.map((n) => [n.id, n]));
    const roots = diagram.nodes.filter((n) => !hasParent.has(n.id));
    const visited = new Set<string>();
    const out: string[] = [];
    const visit = (id: string, depth: number) => {
      if (visited.has(id)) return;
      visited.add(id);
      const n = nodeById.get(id);
      if (!n) return;
      out.push(`${'  '.repeat(depth)}${n.label}`);
      for (const childId of childrenMap.get(id) ?? []) {
        visit(childId, depth + 1);
      }
    };
    for (const r of roots.length > 0 ? roots : diagram.nodes.slice(0, 1)) {
      visit(r.id, 0);
    }
    for (const n of diagram.nodes) {
      if (!visited.has(n.id)) visit(n.id, 0);
    }
    return out.join('\n');
  }
  if (diagram.kind === 'cycle') {
    return diagram.nodes.map((n) => n.label).join(' -> ');
  }
  const byId = new Map(diagram.nodes.map((n) => [n.id, n.label]));
  if (diagram.edges.length > 0) {
    return diagram.edges
      .map((e) => {
        const a = byId.get(e.from) ?? e.from;
        const b = byId.get(e.to) ?? e.to;
        return e.label ? `${a} -[${e.label}]-> ${b}` : `${a} -> ${b}`;
      })
      .join('\n');
  }
  return diagram.nodes.map((n) => n.label).join('\n');
}

export type DiagramPort = 'top' | 'right' | 'bottom' | 'left';

export interface DiagramEdgeRoute {
  pathD: string;
  points: Array<{x: number; y: number}>;
  labelX: number;
  labelY: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  fromPort: DiagramPort;
  toPort: DiagramPort;
}

function getPortPoint(node: DiagramNode, port: DiagramPort): {x: number; y: number} {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  switch (port) {
    case 'top':
      return {x: cx, y: node.y};
    case 'bottom':
      return {x: cx, y: node.y + node.h};
    case 'left':
      return {x: node.x, y: cy};
    case 'right':
      return {x: node.x + node.w, y: cy};
  }
}

function getPortNormal(port: DiagramPort): {nx: number; ny: number} {
  switch (port) {
    case 'top':
      return {nx: 0, ny: -1};
    case 'bottom':
      return {nx: 0, ny: 1};
    case 'left':
      return {nx: -1, ny: 0};
    case 'right':
      return {nx: 1, ny: 0};
  }
}

function buildRoundedOrthoPath(pts: Array<{x: number; y: number}>, radius = 10): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  }
  const segs: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1x = curr.x - prev.x;
    const d1y = curr.y - prev.y;
    const d2x = next.x - curr.x;
    const d2y = next.y - curr.y;
    const len1 = Math.hypot(d1x, d1y);
    const len2 = Math.hypot(d2x, d2y);
    const r = Math.min(radius, len1 * 0.45, len2 * 0.45);
    if (r < 1) {
      segs.push(`L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`);
      continue;
    }
    const pStartX = curr.x - (d1x / len1) * r;
    const pStartY = curr.y - (d1y / len1) * r;
    const pEndX = curr.x + (d2x / len2) * r;
    const pEndY = curr.y + (d2y / len2) * r;
    segs.push(
      `L ${pStartX.toFixed(1)} ${pStartY.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${pEndX.toFixed(1)} ${pEndY.toFixed(1)}`
    );
  }
  const last = pts[pts.length - 1];
  segs.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return segs.join(' ');
}

function sampleCubicBezier(
  p0: {x: number; y: number},
  c1: {x: number; y: number},
  c2: {x: number; y: number},
  p3: {x: number; y: number},
  steps = 16
): Array<{x: number; y: number}> {
  const out: Array<{x: number; y: number}> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y,
    });
  }
  return out;
}

/**
 * Shared port-anchored orthogonal / smooth cubic Bezier edge router.
 * Used identically across SVG preview, interactive Diagram Studio, and PDF vector export
 * so arrows never cross diagonally over edges or slice through node labels.
 */
export function computeDiagramEdgeRoute(
  a: DiagramNode,
  b: DiagramNode,
  edge: Pick<DiagramEdge, 'curved' | 'label'>,
  opts?: {allNodes?: DiagramNode[]; canvasHeight?: number; kind?: DiagramKind}
): DiagramEdgeRoute {
  const acx = a.x + a.w / 2;
  const acy = a.y + a.h / 2;
  const bcx = b.x + b.w / 2;
  const bcy = b.y + b.h / 2;
  const dx = bcx - acx;
  const dy = bcy - acy;

  const rowsOverlap = b.y < a.y + a.h - 6 && a.y < b.y + b.h - 6;
  const isSameRowBackEdge =
    opts?.kind === 'flowchart' &&
    a.x > b.x + 24 &&
    rowsOverlap;

  // 1. Return / loop edges in flowcharts route neatly underneath via bottom ports
  if (isSameRowBackEdge) {
    const p1 = getPortPoint(a, 'bottom');
    const p2 = getPortPoint(b, 'bottom');
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x + a.w, b.x + b.w);
    const blockers = (opts?.allNodes ?? [a, b]).filter(
      (n) => n.x + n.w >= minX && n.x <= maxX
    );
    const lowest = blockers.reduce((m, n) => Math.max(m, n.y + n.h), Math.max(p1.y, p2.y));
    const maxY = (opts?.canvasHeight ?? 400) - 18;
    const laneY = Math.min(maxY, lowest + 28);
    const pts = [
      p1,
      {x: p1.x, y: laneY},
      {x: p2.x, y: laneY},
      p2,
    ];
    return {
      pathD: buildRoundedOrthoPath(pts, 10),
      points: pts,
      labelX: (p1.x + p2.x) / 2,
      labelY: laneY,
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      fromPort: 'bottom',
      toPort: 'bottom',
    };
  }

  let fromPort: DiagramPort;
  let toPort: DiagramPort;
  let isDiamondBranchElbow = false;

  // 2. Diamond decision node side-branching cleanly into lower nodes (L-shaped orthogonal)
  if (
    a.shape === 'diamond' &&
    b.y >= a.y + a.h - 4 &&
    (bcx < a.x - 4 || bcx > a.x + a.w + 4)
  ) {
    fromPort = bcx < acx ? 'left' : 'right';
    toPort = 'top';
    isDiamondBranchElbow = true;
  } else if (Math.abs(dy) >= Math.abs(dx) * 0.72 && (b.y >= a.y + a.h - 8 || a.y >= b.y + b.h - 8)) {
    if (dy >= 0) {
      fromPort = 'bottom';
      toPort = 'top';
    } else {
      fromPort = 'top';
      toPort = 'bottom';
    }
  } else if (dx >= 0) {
    fromPort = 'right';
    toPort = 'left';
  } else {
    fromPort = 'left';
    toPort = 'right';
  }

  const p1 = getPortPoint(a, fromPort);
  const p2 = getPortPoint(b, toPort);

  // 3. Smooth cubic Bezier path for curved diagram styles (mindmap / cycle)
  if (edge.curved) {
    const n1 = getPortNormal(fromPort);
    const n2 = getPortNormal(toPort);
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const handle = Math.max(24, Math.min(86, dist * 0.42));
    const c1 = {x: p1.x + n1.nx * handle, y: p1.y + n1.ny * handle};
    const c2 = {x: p2.x + n2.nx * handle, y: p2.y + n2.ny * handle};
    const midPt = {
      x: 0.125 * p1.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * p2.x,
      y: 0.125 * p1.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * p2.y,
    };
    return {
      pathD: `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
      points: sampleCubicBezier(p1, c1, c2, p2, 16),
      labelX: midPt.x,
      labelY: midPt.y,
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      fromPort,
      toPort,
    };
  }

  // 4. Clean rounded orthogonal elbow path
  let pts: Array<{x: number; y: number}>;
  let labelX: number;
  let labelY: number;

  if (isDiamondBranchElbow) {
    const corner = {x: p2.x, y: p1.y};
    pts = [p1, corner, p2];
    labelX = (p1.x + corner.x) / 2;
    labelY = p1.y;
  } else if (fromPort === 'bottom' || fromPort === 'top') {
    if (Math.abs(p1.x - p2.x) <= 6) {
      pts = [p1, p2];
      labelX = (p1.x + p2.x) / 2;
      labelY = (p1.y + p2.y) / 2;
    } else {
      const midY = (p1.y + p2.y) / 2;
      pts = [p1, {x: p1.x, y: midY}, {x: p2.x, y: midY}, p2];
      labelX = (p1.x + p2.x) / 2;
      labelY = midY;
    }
  } else {
    if (Math.abs(p1.y - p2.y) <= 6) {
      pts = [p1, p2];
      labelX = (p1.x + p2.x) / 2;
      labelY = (p1.y + p2.y) / 2;
    } else {
      const midX = (p1.x + p2.x) / 2;
      pts = [p1, {x: midX, y: p1.y}, {x: midX, y: p2.y}, p2];
      labelX = midX;
      labelY = (p1.y + p2.y) / 2;
    }
  }

  return {
    pathD: buildRoundedOrthoPath(pts, 10),
    points: pts,
    labelX,
    labelY,
    x1: p1.x,
    y1: p1.y,
    x2: p2.x,
    y2: p2.y,
    fromPort,
    toPort,
  };
}

/** Measure a clean pill badge box behind edge labels so lines never slice through text. */
export function getEdgeLabelPillBox(label: string): {w: number; h: number; rx: number} {
  const w = Math.max(32, Math.round(label.length * 6.4 + 14));
  return {w, h: 18, rx: 9};
}

/** Render a DiagramData to a self-contained pure offline SVG string. */
export function renderDiagramToSvg(
  diagram: DiagramData,
  width = diagram.width || 680,
  height = diagram.height || 400,
  darkMode = false
): string {
  // Parametric STEM Builder diagrams delegate directly to mathematically exact renderer
  if (diagram.stemConfig) {
    return renderStemDiagramToSvg(
      diagram.stemConfig,
      width,
      height,
      darkMode,
      diagram.style ?? 'clean'
    );
  }

  const isSketch = diagram.style === 'sketch';
  const bg = darkMode ? '#111723' : '#FFFFFF';
  const titleCol = darkMode ? '#F1F5F9' : '#141B29';
  const edgeCol = darkMode ? '#94A3B8' : '#475569';
  const pillBorder = darkMode ? '#334155' : '#CBD5E1';
  const pillBg = diagram.pillTint || bg;
  const pillText = diagram.pillTint ? '#1E293B' : titleCol;
  const nodeMap = new Map(diagram.nodes.map((n) => [n.id, n]));
  const vw = diagram.width || 680;
  const vh = diagram.height || 400;
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${width}" height="${height}">`
  );
  parts.push(
    `<defs>${
      isSketch
        ? `<filter id="ff-sketch" x="-6%" y="-6%" width="112%" height="112%"><feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="2" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/></filter>`
        : ''
    }<marker id="ff-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${edgeCol}"/></marker><marker id="ff-inh" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 1 1 L 11 6 L 1 11 z" fill="${bg}" stroke="${edgeCol}" stroke-width="1.5"/></marker></defs>`
  );
  parts.push(`<rect x="0" y="0" width="100%" height="100%" rx="8" fill="${bg}"/>`);

  if (diagram.title) {
    parts.push(
      `<text x="16" y="26" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700" fill="${titleCol}">${escapeXml(diagram.title)}</text>`
    );
  }

  parts.push(`<g${isSketch ? ' filter="url(#ff-sketch)"' : ''}>`);

  // Structural backdrops for Timeline, Fishbone, and 2×2 Quadrant Matrix
  if (diagram.kind === 'timeline') {
    const axisY = vh / 2 + 12;
    parts.push(
      `<line x1="28" y1="${axisY}" x2="${vw - 28}" y2="${axisY}" stroke="${edgeCol}" stroke-width="2.5" stroke-linecap="round"/>`
    );
  } else if (diagram.kind === 'fishbone') {
    const spineY = 202;
    parts.push(
      `<line x1="36" y1="${spineY}" x2="520" y2="${spineY}" stroke="${edgeCol}" stroke-width="3" stroke-linecap="round" marker-end="url(#ff-arr)"/>`
    );
  } else if (diagram.kind === 'quadrant') {
    parts.push(`<line x1="340" y1="42" x2="340" y2="${vh - 20}" stroke="${edgeCol}" stroke-width="1.6" stroke-dasharray="5 4"/>`);
    parts.push(`<line x1="36" y1="200" x2="${vw - 36}" y2="200" stroke="${edgeCol}" stroke-width="1.6" stroke-dasharray="5 4"/>`);
    parts.push(`<text x="340" y="38" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${edgeCol}">HIGH IMPACT ▲</text>`);
    parts.push(`<text x="${vw - 34}" y="194" text-anchor="end" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="${edgeCol}">EFFORT / URGENCY ►</text>`);
  }

  // Draw port-anchored edges behind nodes (labels drawn in a crisp pass above edges)
  const labelDraws: string[] = [];
  for (const edge of diagram.edges) {
    if (diagram.kind === 'timeline' || diagram.kind === 'pyramid') continue;
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;
    const route = computeDiagramEdgeRoute(a, b, edge, {
      allNodes: diagram.nodes,
      canvasHeight: vh,
      kind: diagram.kind,
    });
    const dash = edge.style === 'dashed' ? ' stroke-dasharray="5 4"' : '';
    const marker = edge.style === 'inheritance' ? 'url(#ff-inh)' : 'url(#ff-arr)';
    parts.push(
      `<path d="${route.pathD}" fill="none" stroke="${edgeCol}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"${dash} marker-end="${marker}"/>`
    );
    if (edge.label) {
      const pill = getEdgeLabelPillBox(edge.label);
      labelDraws.push(
        `<rect x="${(route.labelX - pill.w / 2).toFixed(1)}" y="${(route.labelY - pill.h / 2).toFixed(1)}" width="${pill.w}" height="${pill.h}" rx="${pill.rx}" fill="${pillBg}" stroke="${pillBorder}" stroke-width="1"/>`
      );
      labelDraws.push(
        `<text x="${route.labelX.toFixed(1)}" y="${(route.labelY + 3.5).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${pillText}">${escapeXml(edge.label)}</text>`
      );
    }
  }
  for (const draw of labelDraws) {
    parts.push(draw);
  }

  // Draw nodes
  for (const node of diagram.nodes) {
    const cx = node.x + node.w / 2;
    const cy = node.y + node.h / 2;
    const textFill = node.textColor || '#141B29';

    if (node.shape === 'venn-circle') {
      const r = Math.min(node.w, node.h) / 2;
      parts.push(
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${node.fill}" fill-opacity="0.48" stroke="${node.stroke}" stroke-width="2"/>`
      );
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(node.y + 34).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${titleCol}">${escapeXml(node.label)}</text>`
      );
      if (node.subtitle) {
        parts.push(
          `<text x="${cx.toFixed(1)}" y="${(node.y + 52).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="${edgeCol}">${escapeXml(node.subtitle)}</text>`
        );
      }
      continue;
    }

    if (node.shape === 'diamond') {
      const pts = `${cx},${node.y} ${node.x + node.w},${cy} ${cx},${node.y + node.h} ${node.x},${cy}`;
      parts.push(
        `<polygon points="${pts}" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.8"/>`
      );
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="${textFill}">${escapeXml(node.label)}</text>`
      );
      continue;
    }

    if (node.shape === 'ellipse') {
      parts.push(
        `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(node.w / 2).toFixed(1)}" ry="${(node.h / 2).toFixed(1)}" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.8"/>`
      );
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${textFill}">${escapeXml(node.label)}</text>`
      );
      continue;
    }

    if (node.shape === 'uml-class') {
      const headerH = 28;
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="6" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.8"/>`
      );
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${headerH}" rx="6" fill="${node.stroke}"/>`
      );
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(node.y + 18).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#FFFFFF">${escapeXml(node.label)}</text>`
      );
      let curY = node.y + headerH + 15;
      for (const attr of node.attributes ?? []) {
        parts.push(
          `<text x="${node.x + 8}" y="${curY}" font-family="monospace" font-size="9.5" fill="${textFill}">${escapeXml(attr)}</text>`
        );
        curY += 15;
      }
      if ((node.methods?.length ?? 0) > 0) {
        parts.push(
          `<line x1="${node.x}" y1="${curY - 9}" x2="${node.x + node.w}" y2="${curY - 9}" stroke="${node.stroke}" stroke-width="1"/>`
        );
        curY += 3;
        for (const meth of node.methods ?? []) {
          parts.push(
            `<text x="${node.x + 8}" y="${curY}" font-family="monospace" font-size="9.5" fill="${textFill}">${escapeXml(meth)}</text>`
          );
          curY += 15;
        }
      }
      continue;
    }

    if (node.shape === 'milestone') {
      const axisY = (diagram.height || 400) / 2 + 12;
      const isTop = cy < axisY;
      parts.push(
        `<line x1="${cx.toFixed(1)}" y1="${isTop ? node.y + node.h : node.y}" x2="${cx.toFixed(1)}" y2="${axisY}" stroke="${node.stroke}" stroke-width="1.5"/>`
      );
      parts.push(
        `<circle cx="${cx.toFixed(1)}" cy="${axisY}" r="5.5" fill="${node.stroke}" stroke="${bg}" stroke-width="2"/>`
      );
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="8" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.6"/>`
      );
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(node.y + 22).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${node.stroke}">${escapeXml(node.label)}</text>`
      );
      if (node.subtitle) {
        parts.push(
          `<text x="${cx.toFixed(1)}" y="${(node.y + 42).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="${textFill}">${escapeXml(node.subtitle.slice(0, 26))}</text>`
        );
      }
      continue;
    }

    if (node.shape === 'state-circle') {
      const r = Math.min(node.w, node.h) / 2;
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${node.fill}" stroke="${node.stroke}" stroke-width="2.2"/>`);
      parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${Math.max(4, r - 5).toFixed(1)}" fill="none" stroke="${node.stroke}" stroke-width="1" stroke-opacity="0.45"/>`);
      parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${textFill}">${escapeXml(node.label)}</text>`);
      continue;
    }

    if (node.shape === 'er-entity') {
      const headerH = 26;
      parts.push(`<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="6" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.8"/>`);
      parts.push(`<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${headerH}" rx="6" fill="${node.stroke}"/>`);
      parts.push(`<text x="${cx.toFixed(1)}" y="${(node.y + 17).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#FFFFFF">${escapeXml(node.label)}</text>`);
      let curY = node.y + headerH + 16;
      for (const attr of node.attributes ?? []) {
        parts.push(`<text x="${node.x + 8}" y="${curY}" font-family="monospace" font-size="9.5" fill="${textFill}">${escapeXml(attr)}</text>`);
        curY += 16;
      }
      continue;
    }

    if (node.shape === 'hexagon') {
      const inset = 18;
      const pts = `${node.x + inset},${node.y} ${node.x + node.w - inset},${node.y} ${node.x + node.w},${cy} ${node.x + node.w - inset},${node.y + node.h} ${node.x + inset},${node.y + node.h} ${node.x},${cy}`;
      parts.push(`<polygon points="${pts}" fill="${node.fill}" stroke="${node.stroke}" stroke-width="2"/>`);
      parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${textFill}">${escapeXml(node.label)}</text>`);
      continue;
    }

    if (node.shape === 'trapezoid') {
      const inset = Math.min(20, node.w * 0.08);
      const pts = `${node.x + inset},${node.y} ${node.x + node.w - inset},${node.y} ${node.x + node.w},${node.y + node.h} ${node.x},${node.y + node.h}`;
      parts.push(`<polygon points="${pts}" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.8" stroke-linejoin="round"/>`);
      parts.push(`<text x="${cx.toFixed(1)}" y="${(node.subtitle ? cy - 2 : cy + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="${textFill}">${escapeXml(node.label)}</text>`);
      if (node.subtitle) {
        parts.push(`<text x="${cx.toFixed(1)}" y="${(cy + 13).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" fill="${edgeCol}">${escapeXml(node.subtitle)}</text>`);
      }
      continue;
    }

    // Default rect / rounded / capsule
    const rx =
      node.shape === 'capsule'
        ? node.h / 2
        : node.shape === 'rounded'
          ? 9
          : 2;
    parts.push(
      `<rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="${rx}" fill="${node.fill}" stroke="${node.stroke}" stroke-width="1.8"/>`
    );
    parts.push(
      `<text x="${cx.toFixed(1)}" y="${(node.subtitle ? cy - 3 : cy + 4).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="${textFill}">${escapeXml(node.label)}</text>`
    );
    if (node.subtitle) {
      parts.push(
        `<text x="${cx.toFixed(1)}" y="${(cy + 13).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" fill="${edgeCol}">${escapeXml(node.subtitle.slice(0, 32))}</text>`
      );
    }
  }

  parts.push('</g></svg>');
  return parts.join('');
}

/**
 * Draw a DiagramData as crisp native PDF vectors (`@cantoo/pdf-lib`) inside
 * the specified rectangle (`x`, `topY`, `width`, `height`).
 */
export function drawVectorDiagramOnPdfPage(
  page: PDFPage,
  diagram: DiagramData,
  box: {x: number; topY: number; width: number; height: number},
  fontRegular: PDFFont,
  fontBold: PDFFont
): void {
  const srcW = Math.max(200, diagram.width || 680);
  const srcH = Math.max(120, diagram.height || 400);
  const scale = Math.min(box.width / srcW, box.height / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const ox = box.x + (box.width - drawW) / 2;
  const topY = box.topY;

  const toPdfX = (vx: number) => ox + vx * scale;
  const toPdfY = (vy: number) => topY - vy * scale;

  // Frame background
  page.drawRectangle({
    x: ox,
    y: topY - drawH,
    width: drawW,
    height: drawH,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.84, 0.87, 0.91),
    borderWidth: 0.75,
  });

  if (diagram.title) {
    page.drawText(sanitizePdfText(diagram.title), {
      x: toPdfX(14),
      y: toPdfY(24),
      size: Math.max(8, Math.min(12, 12.5 * scale)),
      font: fontBold,
      color: rgb(0.08, 0.11, 0.16),
    });
  }

  const edgeColor = rgb(0.32, 0.38, 0.48);
  const nodeMap = new Map(diagram.nodes.map((n) => [n.id, n]));

  if (diagram.kind === 'timeline') {
    const axisY = toPdfY(srcH / 2 + 12);
    page.drawLine({
      start: {x: toPdfX(28), y: axisY},
      end: {x: toPdfX(srcW - 28), y: axisY},
      thickness: Math.max(1, 2 * scale),
      color: edgeColor,
    });
  } else if (diagram.kind === 'fishbone') {
    const spineY = toPdfY(202);
    page.drawLine({
      start: {x: toPdfX(36), y: spineY},
      end: {x: toPdfX(520), y: spineY},
      thickness: Math.max(1.2, 2.4 * scale),
      color: edgeColor,
    });
  } else if (diagram.kind === 'quadrant') {
    page.drawLine({
      start: {x: toPdfX(340), y: toPdfY(42)},
      end: {x: toPdfX(340), y: toPdfY(srcH - 20)},
      thickness: Math.max(0.8, 1.2 * scale),
      color: edgeColor,
    });
    page.drawLine({
      start: {x: toPdfX(36), y: toPdfY(200)},
      end: {x: toPdfX(srcW - 36), y: toPdfY(200)},
      thickness: Math.max(0.8, 1.2 * scale),
      color: edgeColor,
    });
  }

  // Vector edges using shared port-anchored orthogonal/Bezier routing & opaque label pills
  for (const edge of diagram.edges) {
    if (diagram.kind === 'timeline' || diagram.kind === 'pyramid') continue;
    const a = nodeMap.get(edge.from);
    const b = nodeMap.get(edge.to);
    if (!a || !b) continue;
    const route = computeDiagramEdgeRoute(a, b, edge, {
      allNodes: diagram.nodes,
      canvasHeight: srcH,
      kind: diagram.kind,
    });
    const pts = route.points;
    for (let i = 0; i < pts.length - 1; i++) {
      page.drawLine({
        start: {x: toPdfX(pts[i].x), y: toPdfY(pts[i].y)},
        end: {x: toPdfX(pts[i + 1].x), y: toPdfY(pts[i + 1].y)},
        thickness: Math.max(0.8, 1.4 * scale),
        color: edgeColor,
      });
    }
    // Vector arrowhead wings oriented along the final segment
    const prevPt = pts[Math.max(0, pts.length - 2)];
    const lastPt = pts[pts.length - 1];
    const pxPrev = toPdfX(prevPt.x);
    const pyPrev = toPdfY(prevPt.y);
    const px2 = toPdfX(lastPt.x);
    const py2 = toPdfY(lastPt.y);
    const ang = Math.atan2(py2 - pyPrev, px2 - pxPrev);
    const headLen = Math.max(4, 7 * scale);
    page.drawLine({
      start: {x: px2, y: py2},
      end: {
        x: px2 - headLen * Math.cos(ang - 0.45),
        y: py2 - headLen * Math.sin(ang - 0.45),
      },
      thickness: Math.max(0.8, 1.3 * scale),
      color: edgeColor,
    });
    page.drawLine({
      start: {x: px2, y: py2},
      end: {
        x: px2 - headLen * Math.cos(ang + 0.45),
        y: py2 - headLen * Math.sin(ang + 0.45),
      },
      thickness: Math.max(0.8, 1.3 * scale),
      color: edgeColor,
    });

    if (edge.label) {
      const lbl = sanitizePdfText(edge.label);
      const fs = Math.max(6.5, 8.5 * scale);
      const tw = fontBold.widthOfTextAtSize(lbl, fs);
      const padX = Math.max(5, 7 * scale);
      const pillW = tw + padX * 2;
      const pillH = fs + Math.max(5, 7 * scale);
      const lx = toPdfX(route.labelX);
      const ly = toPdfY(route.labelY);
      page.drawRectangle({
        x: lx - pillW / 2,
        y: ly - pillH / 2,
        width: pillW,
        height: pillH,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.79, 0.83, 0.88),
        borderWidth: 0.6,
      });
      page.drawText(lbl, {
        x: lx - tw / 2,
        y: ly - fs / 3,
        size: fs,
        font: fontBold,
        color: rgb(0.12, 0.16, 0.24),
      });
    }
  }

  // Vector nodes
  for (const node of diagram.nodes) {
    const [fr, fg, fb] = hexToRgbTuple(node.fill);
    const [sr, sg, sb] = hexToRgbTuple(node.stroke);
    const fillRgb = rgb(fr, fg, fb);
    const strokeRgb = rgb(sr, sg, sb);
    const textRgb = rgb(0.08, 0.11, 0.16);
    const nx = toPdfX(node.x);
    const nyBottom = toPdfY(node.y + node.h);
    const nw = node.w * scale;
    const nh = node.h * scale;
    const cx = nx + nw / 2;
    const cy = nyBottom + nh / 2;
    const fs = Math.max(6.5, Math.min(10.5, 10 * scale));

    if (node.shape === 'venn-circle') {
      const r = Math.min(nw, nh) / 2;
      page.drawCircle({
        x: cx,
        y: cy,
        size: r,
        color: fillRgb,
        opacity: 0.45,
        borderColor: strokeRgb,
        borderWidth: 1.4,
      });
      const lbl = sanitizePdfText(node.label);
      const tw = fontBold.widthOfTextAtSize(lbl, fs);
      page.drawText(lbl, {
        x: cx - tw / 2,
        y: cy + r * 0.45,
        size: fs,
        font: fontBold,
        color: textRgb,
      });
      if (node.subtitle) {
        const sub = sanitizePdfText(node.subtitle);
        const sw = fontRegular.widthOfTextAtSize(sub, fs * 0.85);
        page.drawText(sub, {
          x: cx - sw / 2,
          y: cy + r * 0.2,
          size: fs * 0.85,
          font: fontRegular,
          color: edgeColor,
        });
      }
      continue;
    }

    if (node.shape === 'ellipse') {
      page.drawEllipse({
        x: cx,
        y: cy,
        xScale: nw / 2,
        yScale: nh / 2,
        color: fillRgb,
        borderColor: strokeRgb,
        borderWidth: 1.2,
      });
    } else if (node.shape === 'diamond') {
      const topPt = {x: cx, y: nyBottom + nh};
      const rightPt = {x: nx + nw, y: cy};
      const botPt = {x: cx, y: nyBottom};
      const leftPt = {x: nx, y: cy};
      page.drawRectangle({
        x: nx + nw * 0.15,
        y: nyBottom + nh * 0.15,
        width: nw * 0.7,
        height: nh * 0.7,
        color: fillRgb,
      });
      page.drawLine({start: topPt, end: rightPt, thickness: 1.2, color: strokeRgb});
      page.drawLine({start: rightPt, end: botPt, thickness: 1.2, color: strokeRgb});
      page.drawLine({start: botPt, end: leftPt, thickness: 1.2, color: strokeRgb});
      page.drawLine({start: leftPt, end: topPt, thickness: 1.2, color: strokeRgb});
    } else if (node.shape === 'state-circle') {
      const r = Math.min(nw, nh) / 2;
      page.drawCircle({
        x: cx,
        y: cy,
        size: r,
        color: fillRgb,
        borderColor: strokeRgb,
        borderWidth: 1.5,
      });
    } else if (node.shape === 'uml-class' || node.shape === 'er-entity') {
      const headerH = Math.min(nh * 0.4, 24 * scale);
      page.drawRectangle({
        x: nx,
        y: nyBottom,
        width: nw,
        height: nh,
        color: fillRgb,
        borderColor: strokeRgb,
        borderWidth: 1.2,
      });
      page.drawRectangle({
        x: nx,
        y: nyBottom + nh - headerH,
        width: nw,
        height: headerH,
        color: strokeRgb,
      });
      const lbl = sanitizePdfText(node.label);
      const tw = fontBold.widthOfTextAtSize(lbl, fs);
      page.drawText(lbl, {
        x: cx - tw / 2,
        y: nyBottom + nh - headerH + (headerH - fs) / 2 + 1,
        size: fs,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
      let textY = nyBottom + nh - headerH - fs - 3;
      const smallFs = Math.max(6, fs * 0.85);
      for (const attr of node.attributes ?? []) {
        if (textY < nyBottom + 4) break;
        page.drawText(sanitizePdfText(attr).slice(0, 26), {
          x: nx + 4,
          y: textY,
          size: smallFs,
          font: fontRegular,
          color: textRgb,
        });
        textY -= smallFs + 3;
      }
      for (const meth of node.methods ?? []) {
        if (textY < nyBottom + 4) break;
        page.drawText(sanitizePdfText(meth).slice(0, 26), {
          x: nx + 4,
          y: textY,
          size: smallFs,
          font: fontRegular,
          color: textRgb,
        });
        textY -= smallFs + 3;
      }
      continue;
    } else {
      page.drawRectangle({
        x: nx,
        y: nyBottom,
        width: nw,
        height: nh,
        color: fillRgb,
        borderColor: strokeRgb,
        borderWidth: 1.2,
      });
    }

    const lbl = sanitizePdfText(node.label);
    const tw = fontBold.widthOfTextAtSize(lbl, fs);
    page.drawText(lbl, {
      x: cx - tw / 2,
      y: node.subtitle ? cy + 2 : cy - fs / 3,
      size: fs,
      font: fontBold,
      color: node.shape === 'milestone' ? strokeRgb : textRgb,
    });
    if (node.subtitle) {
      const sub = sanitizePdfText(node.subtitle).slice(0, 24);
      const sw = fontRegular.widthOfTextAtSize(sub, fs * 0.85);
      page.drawText(sub, {
        x: cx - sw / 2,
        y: cy - fs - 1,
        size: fs * 0.85,
        font: fontRegular,
        color: textRgb,
      });
    }
  }
}

/** Split multi-line, numbered ("1. item"), bulleted ("• item"), or comma-separated table cells into clean labels. */
function extractTableCellItems(raw: string): string[] {
  const trimmed = (raw || '').trim();
  if (!trimmed) return [];
  const stripMarker = (line: string) =>
    line
      .trim()
      .replace(/^(?:\d+[.)]|[a-zA-Z][.)]|[-*•‣◦–])\s+/, '')
      .trim();
  const lines = trimmed
    .split(/\r?\n/)
    .map(stripMarker)
    .filter(Boolean);
  if (lines.length > 1) return lines;
  if (lines.length === 1) {
    const only = lines[0];
    // Split comma lists only when short & likely enumerations (not long prose sentences)
    if (only.includes(',') && only.length <= 120) {
      const parts = only
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      if (parts.length >= 2 && parts.every((p) => p.length <= 36)) {
        return parts;
      }
    }
    return [only];
  }
  return [];
}

/**
 * Convert any StructuredTableData into an editable DiagramData:
 *   - 'flowchart': sequential steps (per row, or per column chain for comparison lists)
 *   - 'tree': top-down hierarchical chart (Root -> Column/Category -> Items)
 *   - 'mindmap': radial mind map (Root -> Column/Category -> Items)
 *   - 'cycle': closed process loop
 *   - 'timeline': chronological events (Col 1 date/step -> Col 2 event)
 */
export function diagramFromTable(
  table: StructuredTableData,
  kind: DiagramKind,
  palette: ChartPaletteId = 'academic'
): DiagramData {
  const rowCount = table.rows.length;
  const colCount = table.rows[0]?.length ?? 0;
  const startRow = table.hasHeaderRow && rowCount > 1 ? 1 : 0;

  const headers: string[] = [];
  for (let c = 0; c < colCount; c++) {
    const h = table.hasHeaderRow
      ? evaluateTableCell(table, 0, c).displayValue.trim()
      : '';
    headers.push(h || `Column ${c + 1}`);
  }

  const colItems: string[][] = Array.from({length: colCount}, () => []);
  const rowSteps: Array<{lead: string; rest: string[]}> = [];

  for (let r = startRow; r < rowCount; r++) {
    const rowCells: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const raw = evaluateTableCell(table, r, c).displayValue.trim();
      const items = extractTableCellItems(raw);
      colItems[c].push(...items);
      rowCells.push(raw);
    }
    const leadItems = extractTableCellItems(rowCells[0] ?? '');
    const restItems = rowCells.slice(1).flatMap((v) => extractTableCellItems(v));
    if (leadItems.length > 0 || restItems.length > 0) {
      rowSteps.push({
        lead: leadItems[0] || restItems[0] || `Step ${r + 1}`,
        rest: leadItems.length > 0 ? [...leadItems.slice(1), ...restItems] : restItems.slice(1),
      });
    }
  }

  const nonEmptyHeaders = headers.filter(
    (h, idx) => (colItems[idx]?.length ?? 0) > 0 || !/^Column \d+$/.test(h)
  );
  const rootTitle =
    nonEmptyHeaders.length === 2
      ? `${nonEmptyHeaders[0]} vs ${nonEmptyHeaders[1]}`
      : nonEmptyHeaders.length === 1
        ? nonEmptyHeaders[0]
        : 'Table Overview';

  const truncate = (s: string, max = 30) =>
    s.length > max ? `${s.slice(0, max - 1).trim()}…` : s;

  let shorthand = '';
  let title = '';

  if (kind === 'tree' || kind === 'mindmap') {
    title = kind === 'tree' ? `${rootTitle} — Hierarchy` : `${rootTitle} — Mind Map`;
    const lines: string[] = [truncate(rootTitle, 36)];
    let addedBranch = false;
    for (let c = 0; c < colCount; c++) {
      const items = colItems[c] ?? [];
      const colHeader = headers[c];
      if (items.length === 0 && /^Column \d+$/.test(colHeader)) continue;
      addedBranch = true;
      lines.push(`  ${truncate(colHeader, 28)}`);
      for (const item of items.slice(0, 8)) {
        lines.push(`    ${truncate(item, 28)}`);
      }
    }
    if (!addedBranch) {
      lines.push('  Item 1', '  Item 2');
    }
    shorthand = lines.join('\n');
  } else if (kind === 'flowchart') {
    title = `${rootTitle} — Flow Diagram`;
    const flowLines: string[] = [];
    const dataRowCount = rowCount - startRow;
    if (dataRowCount <= 1 || colItems.some((arr) => arr.length >= 3 && dataRowCount <= 2)) {
      // Comparison / list table: chain each column left-to-right
      for (let c = 0; c < colCount; c++) {
        const items = colItems[c] ?? [];
        if (items.length === 0 && /^Column \d+$/.test(headers[c])) continue;
        const chain = [truncate(headers[c], 22), ...items.slice(0, 6).map((it) => truncate(it, 22))];
        flowLines.push(chain.join(' -> '));
      }
    } else {
      // Multi-row process table: connect rows sequentially, tagging with col 2 label if present
      const chainNodes: string[] = [];
      for (const st of rowSteps.slice(0, 10)) {
        const label =
          st.rest.length > 0 && st.rest[0].length <= 20
            ? `${truncate(st.lead, 18)}: ${truncate(st.rest[0], 18)}`
            : truncate(st.lead, 24);
        chainNodes.push(label);
      }
      if (chainNodes.length > 0) {
        flowLines.push(chainNodes.join(' -> '));
      }
    }
    shorthand = flowLines.length > 0 ? flowLines.join('\n') : 'Start -> Step 1 -> Step 2 -> End';
  } else if (kind === 'cycle') {
    title = `${rootTitle} — Cycle`;
    const allItems =
      rowSteps.length >= 2
        ? rowSteps.map((s) => truncate(s.lead, 22))
        : colItems.flat().map((s) => truncate(s, 22));
    const unique = Array.from(new Set(allItems)).slice(0, 8);
    shorthand = unique.length >= 2 ? unique.join(' -> ') : 'Step 1 -> Step 2 -> Step 3 -> Step 4';
  } else if (kind === 'timeline') {
    title = `${rootTitle} — Timeline`;
    const tLines: string[] = [];
    for (let i = 0; i < rowSteps.length && i < 8; i++) {
      const s = rowSteps[i];
      const detail = s.rest.length > 0 ? truncate(s.rest.join(', '), 32) : truncate(s.lead, 32);
      const marker = s.rest.length > 0 ? truncate(s.lead, 16) : `Step ${i + 1}`;
      tLines.push(`${marker}: ${detail}`);
    }
    shorthand = tLines.length > 0 ? tLines.join('\n') : 'Stage 1: Start\nStage 2: Next';
  } else {
    title = `${rootTitle} — Diagram`;
    shorthand = headers.join(' -> ');
  }

  return parseDiagramShorthand(kind, shorthand, palette, title);
}
