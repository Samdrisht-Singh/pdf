import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  GitBranch,
  Link2,
  Plus,
  RefreshCw,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {CHART_PALETTES} from '../engines/chartEngine';
import {
  DIAGRAM_KINDS,
  FLOWCHART_STARTER_PRESETS,
  computeDiagramEdgeRoute,
  createDefaultDiagram,
  createFlowchartPreset,
  getEdgeLabelPillBox,
  parseDiagramShorthand,
  serializeDiagramToShorthand,
  type FlowchartPresetId,
} from '../engines/diagramEngine';
import type {
  ChartPaletteId,
  DiagramData,
  DiagramEdge,
  DiagramKind,
  DiagramNode,
  DiagramNodeShape,
} from '../types/document';

interface DiagramStudioModalProps {
  open: boolean;
  initialDiagram?: DiagramData | null;
  darkMode?: boolean;
  onClose: () => void;
  onInsert: (diagram: DiagramData) => void;
}

const PALETTE_OPTIONS: Array<{id: ChartPaletteId; label: string}> = [
  {id: 'academic', label: 'Academic'},
  {id: 'earth', label: 'Earth'},
  {id: 'pastel', label: 'Pastel'},
  {id: 'slate', label: 'Slate'},
];

const SHAPE_OPTIONS: Array<{id: DiagramNodeShape; label: string}> = [
  {id: 'rounded', label: 'Rounded'},
  {id: 'rect', label: 'Box'},
  {id: 'diamond', label: 'Decision'},
  {id: 'ellipse', label: 'Oval'},
  {id: 'uml-class', label: 'UML Class'},
  {id: 'milestone', label: 'Milestone'},
  {id: 'venn-circle', label: 'Venn Set'},
];

export const DiagramStudioModal: React.FC<DiagramStudioModalProps> = ({
  open,
  initialDiagram,
  darkMode = false,
  onClose,
  onInsert,
}) => {
  const [diagram, setDiagram] = useState<DiagramData>(() =>
    initialDiagram ? JSON.parse(JSON.stringify(initialDiagram)) : createDefaultDiagram('flowchart')
  );
  const [shorthand, setShorthand] = useState<string>(() =>
    initialDiagram?.shorthand || serializeDiagramToShorthand(initialDiagram || createDefaultDiagram('flowchart'))
  );
  const [activeTab, setActiveTab] = useState<'visual' | 'shorthand'>('visual');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState('');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    const base = initialDiagram
      ? (JSON.parse(JSON.stringify(initialDiagram)) as DiagramData)
      : createDefaultDiagram('flowchart');
    setDiagram(base);
    setShorthand(base.shorthand || serializeDiagramToShorthand(base));
    setSelectedNodeId(base.nodes[0]?.id ?? null);
    setConnectFromId(null);
    setActiveTab('visual');
  }, [open, initialDiagram]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const selectedNode = useMemo(
    () => diagram.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [diagram.nodes, selectedNodeId]
  );

  const nodeMap = useMemo(
    () => new Map(diagram.nodes.map((n) => [n.id, n])),
    [diagram.nodes]
  );

  const handleKindChange = useCallback((nextKind: DiagramKind) => {
    const fresh = createDefaultDiagram(nextKind, diagram.palette);
    setDiagram(fresh);
    setShorthand(fresh.shorthand || serializeDiagramToShorthand(fresh));
    setSelectedNodeId(fresh.nodes[0]?.id ?? null);
    setConnectFromId(null);
  }, [diagram.palette]);

  const handleFlowchartPreset = useCallback((preset: FlowchartPresetId) => {
    const fresh = createFlowchartPreset(preset, diagram.palette);
    setDiagram(fresh);
    setShorthand(fresh.shorthand || serializeDiagramToShorthand(fresh));
    setSelectedNodeId(fresh.nodes[0]?.id ?? null);
    setConnectFromId(null);
  }, [diagram.palette]);

  const handlePaletteChange = useCallback((palette: ChartPaletteId) => {
    const cols = (CHART_PALETTES[palette] ?? CHART_PALETTES.academic).colors;
    setDiagram((prev) => ({
      ...prev,
      palette,
      nodes: prev.nodes.map((n, i) => {
        const stroke = cols[i % cols.length];
        return {...n, stroke};
      }),
    }));
  }, []);

  const handleApplyShorthand = useCallback(
    (rawText: string) => {
      setShorthand(rawText);
      const parsed = parseDiagramShorthand(
        diagram.kind,
        rawText,
        diagram.palette,
        diagram.title
      );
      setDiagram((prev) => ({
        ...parsed,
        id: prev.id,
        title: prev.title,
      }));
    },
    [diagram.kind, diagram.palette, diagram.title]
  );

  const handleAddNode = useCallback(() => {
    const cols = (CHART_PALETTES[diagram.palette] ?? CHART_PALETTES.academic).colors;
    const col = cols[diagram.nodes.length % cols.length];
    const id = `n-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const defaultShape: DiagramNodeShape =
      diagram.kind === 'uml'
        ? 'uml-class'
        : diagram.kind === 'venn'
          ? 'venn-circle'
          : diagram.kind === 'timeline'
            ? 'milestone'
            : 'rounded';
    const nextNode: DiagramNode = {
      id,
      label:
        diagram.kind === 'timeline'
          ? '2026'
          : diagram.kind === 'uml'
            ? `Class${diagram.nodes.length + 1}`
            : `Step ${diagram.nodes.length + 1}`,
      subtitle: diagram.kind === 'timeline' ? 'Milestone' : undefined,
      attributes: diagram.kind === 'uml' ? ['+id: string'] : undefined,
      methods: diagram.kind === 'uml' ? ['+run()'] : undefined,
      x: 80 + ((diagram.nodes.length * 46) % 360),
      y: 70 + ((diagram.nodes.length * 36) % 210),
      w: defaultShape === 'venn-circle' ? 170 : defaultShape === 'uml-class' ? 165 : 132,
      h: defaultShape === 'venn-circle' ? 170 : defaultShape === 'uml-class' ? 110 : 48,
      shape: defaultShape,
      fill: '#EFF6FF',
      stroke: col,
    };
    setDiagram((prev) => {
      const updated = {...prev, nodes: [...prev.nodes, nextNode]};
      setShorthand(serializeDiagramToShorthand(updated));
      return updated;
    });
    setSelectedNodeId(id);
  }, [diagram.kind, diagram.nodes.length, diagram.palette]);

  const handleDeleteNode = useCallback((nodeId: string) => {
    setDiagram((prev) => {
      const updated: DiagramData = {
        ...prev,
        nodes: prev.nodes.filter((n) => n.id !== nodeId),
        edges: prev.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
      };
      setShorthand(serializeDiagramToShorthand(updated));
      return updated;
    });
    setSelectedNodeId((cur) => (cur === nodeId ? null : cur));
    setConnectFromId((cur) => (cur === nodeId ? null : cur));
  }, []);

  const handleUpdateSelectedNode = useCallback(
    (patch: Partial<DiagramNode>) => {
      if (!selectedNodeId) return;
      setDiagram((prev) => {
        const updated: DiagramData = {
          ...prev,
          nodes: prev.nodes.map((n) => (n.id === selectedNodeId ? {...n, ...patch} : n)),
        };
        setShorthand(serializeDiagramToShorthand(updated));
        return updated;
      });
    },
    [selectedNodeId]
  );

  const handleConnectClick = useCallback(
    (targetNodeId: string) => {
      if (!connectFromId) return;
      if (connectFromId === targetNodeId) {
        setConnectFromId(null);
        return;
      }
      const nextEdge: DiagramEdge = {
        id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        from: connectFromId,
        to: targetNodeId,
        label: edgeLabelDraft.trim() || undefined,
        style: diagram.kind === 'uml' ? 'inheritance' : 'solid',
        curved: diagram.kind === 'cycle',
      };
      setDiagram((prev) => {
        const updated: DiagramData = {...prev, edges: [...prev.edges, nextEdge]};
        setShorthand(serializeDiagramToShorthand(updated));
        return updated;
      });
      setConnectFromId(null);
      setEdgeLabelDraft('');
    },
    [connectFromId, diagram.kind, edgeLabelDraft]
  );

  const handleRemoveEdge = useCallback((edgeId: string) => {
    setDiagram((prev) => {
      const updated = {...prev, edges: prev.edges.filter((e) => e.id !== edgeId)};
      setShorthand(serializeDiagramToShorthand(updated));
      return updated;
    });
  }, []);

  const handleNodePointerDown = useCallback(
    (e: React.PointerEvent, node: DiagramNode) => {
      e.stopPropagation();
      if (connectFromId) {
        handleConnectClick(node.id);
        return;
      }
      setSelectedNodeId(node.id);
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = (diagram.width || 680) / Math.max(1, rect.width);
      const scaleY = (diagram.height || 400) / Math.max(1, rect.height);
      dragRef.current = {
        nodeId: node.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: node.x,
        origY: node.y,
        scaleX,
        scaleY,
      };
      const onMove = (ev: PointerEvent) => {
        const d = dragRef.current;
        if (!d) return;
        const nx = Math.max(
          8,
          Math.min((diagram.width || 680) - node.w - 8, d.origX + (ev.clientX - d.startClientX) * d.scaleX)
        );
        const ny = Math.max(
          34,
          Math.min((diagram.height || 400) - node.h - 8, d.origY + (ev.clientY - d.startClientY) * d.scaleY)
        );
        setDiagram((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === d.nodeId ? {...n, x: Math.round(nx), y: Math.round(ny)} : n
          ),
        }));
      };
      const onUp = () => {
        dragRef.current = null;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [connectFromId, diagram.height, diagram.width, handleConnectClick]
  );

  if (!open) return null;

  const currentKindMeta =
    DIAGRAM_KINDS.find((k) => k.id === diagram.kind) ?? DIAGRAM_KINDS[0];
  const vw = diagram.width || 680;
  const vh = diagram.height || 400;
  const edgeCol = darkMode ? '#94A3B8' : '#475569';
  const bgCanvas = darkMode ? '#111723' : '#FFFFFF';
  const titleCol = darkMode ? '#F1F5F9' : '#141B29';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Diagram Studio"
      data-diagram-studio-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#DCE1EA] bg-white text-[#141B29] shadow-2xl dark:border-[#2C3548] dark:bg-[#161B26] dark:text-[#EDF1F7]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9F0] px-4 py-2.5 dark:border-[#252D3D]">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#D93025]" />
            <h2 className="text-sm font-semibold">Diagram Studio (Offline Vector)</h2>
            <input
              type="text"
              value={diagram.title}
              onChange={(e) =>
                setDiagram((prev) => ({...prev, title: e.target.value}))
              }
              placeholder="Diagram title"
              className="ml-2 w-44 rounded-md border border-[#DCE1EA] bg-[#F7F9FC] px-2 py-1 text-xs font-medium text-[#141B29] focus:border-[#D93025] focus:outline-none dark:border-[#2F394D] dark:bg-[#1E2534] dark:text-[#EDF1F7]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('visual')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                activeTab === 'visual'
                  ? 'bg-[#D93025] text-white'
                  : 'bg-[#F1F4F9] text-[#4A5568] hover:bg-[#E5EBF4] dark:bg-[#232B3B] dark:text-[#CBD5E1]'
              }`}
            >
              Drag &amp; Drop
            </button>
            <button
              type="button"
              onClick={() => {
                setShorthand(serializeDiagramToShorthand(diagram));
                setActiveTab('shorthand');
              }}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                activeTab === 'shorthand'
                  ? 'bg-[#D93025] text-white'
                  : 'bg-[#F1F4F9] text-[#4A5568] hover:bg-[#E5EBF4] dark:bg-[#232B3B] dark:text-[#CBD5E1]'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Text Shorthand
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Diagram Studio"
              className="ml-1 rounded-md p-1.5 text-[#5A6577] hover:bg-[#F1F4F9] dark:text-[#9AA5B4] dark:hover:bg-[#232B3B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Diagram Type Selector Strip (7 types) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9F0] bg-[#F8FAFC] px-4 py-2 dark:border-[#252D3D] dark:bg-[#131822]">
          <div className="flex flex-wrap items-center gap-1">
            {DIAGRAM_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => handleKindChange(k.id)}
                title={k.shortHint}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  diagram.kind === k.id
                    ? 'bg-[#141B29] text-white dark:bg-[#EDF1F7] dark:text-[#141B29]'
                    : 'border border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-[#CBD5E1]'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Palette:</span>
            {PALETTE_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePaletteChange(p.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                  diagram.palette === p.id
                    ? 'bg-[#D93025]/15 text-[#D93025] ring-1 ring-[#D93025]/40'
                    : 'text-[#64748B] hover:bg-[#E2E8F0] dark:text-[#94A3B8] dark:hover:bg-[#252E40]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Workspace Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto md:grid-cols-[1fr_270px]">
          {/* Left: Interactive SVG Canvas OR Shorthand Split */}
          <div className="flex flex-col gap-2 border-b border-[#E5E9F0] p-3 md:border-r md:border-b-0 dark:border-[#252D3D]">
            {diagram.kind === 'flowchart' && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#DCE1EA] bg-[#F8FAFC] px-2.5 py-1.5 dark:border-[#2C3548] dark:bg-[#111723]">
                <span className="mr-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Clean Layouts:
                </span>
                {FLOWCHART_STARTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.description}
                    onClick={() => handleFlowchartPreset(preset.id)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      diagram.title.toLowerCase().includes(preset.label.toLowerCase().split(' ')[0])
                        ? 'border-[#141B29] bg-[#141B29] text-white dark:border-[#EDF1F7] dark:bg-[#EDF1F7] dark:text-[#141B29]'
                        : 'border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-[#CBD5E1]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            {activeTab === 'shorthand' && (
              <div className="rounded-lg border border-[#DCE1EA] bg-[#F8FAFC] p-2.5 dark:border-[#2C3548] dark:bg-[#111723]">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    {currentKindMeta.label} Shorthand
                  </span>
                  <button
                    type="button"
                    onClick={() => handleApplyShorthand(currentKindMeta.shorthandExample)}
                    className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[#D93025] hover:bg-[#FEE2E2]/50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reset Example
                  </button>
                </div>
                <textarea
                  value={shorthand}
                  onChange={(e) => handleApplyShorthand(e.target.value)}
                  rows={4}
                  spellCheck={false}
                  className="w-full rounded-md border border-[#DCE1EA] bg-white p-2 font-mono text-xs text-[#141B29] focus:border-[#D93025] focus:outline-none dark:border-[#2C3548] dark:bg-[#192130] dark:text-[#EDF1F7]"
                  placeholder={currentKindMeta.shorthandExample}
                />
                <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  Edits update the vector diagram live. Switch back to Drag &amp; Drop to fine-tune positions.
                </p>
              </div>
            )}

            {/* Interactive Drag-and-Drop SVG Stage */}
            <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-lg border border-[#DCE1EA] bg-[#F8FAFC] p-2 dark:border-[#2C3548] dark:bg-[#0E131D]">
              {connectFromId && (
                <div className="absolute top-2 left-2 z-10 rounded-md bg-[#D93025] px-2.5 py-1 text-xs font-medium text-white shadow">
                  Click any target node to connect arrow (or click same node to cancel)
                </div>
              )}
              <svg
                ref={svgRef}
                viewBox={`0 0 ${vw} ${vh}`}
                className="h-full max-h-[380px] w-full select-none touch-none rounded-md shadow-sm"
                style={{backgroundColor: bgCanvas}}
                onPointerDown={() => {
                  setSelectedNodeId(null);
                  setConnectFromId(null);
                }}
              >
                <defs>
                  <marker
                    id="ds-arrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill={edgeCol} />
                  </marker>
                  <marker
                    id="ds-inh"
                    viewBox="0 0 12 12"
                    refX="10"
                    refY="6"
                    markerWidth="8"
                    markerHeight="8"
                    orient="auto-start-reverse"
                  >
                    <path d="M 1 1 L 11 6 L 1 11 z" fill={bgCanvas} stroke={edgeCol} strokeWidth="1.5" />
                  </marker>
                </defs>

                {diagram.title && (
                  <text
                    x="16"
                    y="26"
                    fontFamily="system-ui, -apple-system, sans-serif"
                    fontSize="14"
                    fontWeight="700"
                    fill={titleCol}
                  >
                    {diagram.title}
                  </text>
                )}

                {diagram.kind === 'timeline' && (
                  <line
                    x1={28}
                    y1={vh / 2 + 12}
                    x2={vw - 28}
                    y2={vh / 2 + 12}
                    stroke={edgeCol}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                )}

                {/* Shared Port-Anchored Orthogonal / Bezier Edges */}
                {diagram.kind !== 'timeline' &&
                  diagram.edges.map((edge) => {
                    const a = nodeMap.get(edge.from);
                    const b = nodeMap.get(edge.to);
                    if (!a || !b) return null;
                    const route = computeDiagramEdgeRoute(a, b, edge, {
                      allNodes: diagram.nodes,
                      canvasHeight: vh,
                      kind: diagram.kind,
                    });
                    const marker = edge.style === 'inheritance' ? 'url(#ds-inh)' : 'url(#ds-arrow)';
                    const pill = edge.label ? getEdgeLabelPillBox(edge.label) : null;
                    return (
                      <g key={edge.id}>
                        <path
                          d={route.pathD}
                          fill="none"
                          stroke={edgeCol}
                          strokeWidth={1.8}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          strokeDasharray={edge.style === 'dashed' ? '5 4' : undefined}
                          markerEnd={marker}
                        />
                        {edge.label && pill && (
                          <g>
                            <rect
                              x={route.labelX - pill.w / 2}
                              y={route.labelY - pill.h / 2}
                              width={pill.w}
                              height={pill.h}
                              rx={pill.rx}
                              fill={bgCanvas}
                              stroke={darkMode ? '#334155' : '#CBD5E1'}
                              strokeWidth={1}
                            />
                            <text
                              x={route.labelX}
                              y={route.labelY + 3.5}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="600"
                              fill={titleCol}
                            >
                              {edge.label}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                {/* Draggable Nodes */}
                {diagram.nodes.map((node) => {
                  const isSel = node.id === selectedNodeId;
                  const isConnSrc = node.id === connectFromId;
                  const cx = node.x + node.w / 2;
                  const cy = node.y + node.h / 2;
                  const strokeW = isSel || isConnSrc ? 2.8 : 1.8;
                  const outlineStroke = isConnSrc ? '#D93025' : node.stroke;

                  return (
                    <g
                      key={node.id}
                      onPointerDown={(e) => handleNodePointerDown(e, node)}
                      style={{cursor: connectFromId ? 'crosshair' : 'grab'}}
                    >
                      {node.shape === 'venn-circle' ? (
                        <>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={Math.min(node.w, node.h) / 2}
                            fill={node.fill}
                            fillOpacity={0.48}
                            stroke={outlineStroke}
                            strokeWidth={strokeW}
                          />
                          <text
                            x={cx}
                            y={node.y + 34}
                            textAnchor="middle"
                            fontSize="12"
                            fontWeight="700"
                            fill={titleCol}
                          >
                            {node.label}
                          </text>
                          {node.subtitle && (
                            <text
                              x={cx}
                              y={node.y + 52}
                              textAnchor="middle"
                              fontSize="10"
                              fill={edgeCol}
                            >
                              {node.subtitle}
                            </text>
                          )}
                        </>
                      ) : node.shape === 'diamond' ? (
                        <>
                          <polygon
                            points={`${cx},${node.y} ${node.x + node.w},${cy} ${cx},${node.y + node.h} ${node.x},${cy}`}
                            fill={node.fill}
                            stroke={outlineStroke}
                            strokeWidth={strokeW}
                          />
                          <text
                            x={cx}
                            y={cy + 4}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="600"
                            fill="#141B29"
                          >
                            {node.label}
                          </text>
                        </>
                      ) : node.shape === 'ellipse' ? (
                        <>
                          <ellipse
                            cx={cx}
                            cy={cy}
                            rx={node.w / 2}
                            ry={node.h / 2}
                            fill={node.fill}
                            stroke={outlineStroke}
                            strokeWidth={strokeW}
                          />
                          <text
                            x={cx}
                            y={cy + 4}
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight="700"
                            fill="#141B29"
                          >
                            {node.label}
                          </text>
                        </>
                      ) : node.shape === 'uml-class' ? (
                        <>
                          <rect
                            x={node.x}
                            y={node.y}
                            width={node.w}
                            height={node.h}
                            rx={6}
                            fill={node.fill}
                            stroke={outlineStroke}
                            strokeWidth={strokeW}
                          />
                          <rect
                            x={node.x}
                            y={node.y}
                            width={node.w}
                            height={26}
                            rx={6}
                            fill={node.stroke}
                          />
                          <text
                            x={cx}
                            y={node.y + 17}
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight="700"
                            fill="#FFFFFF"
                          >
                            {node.label}
                          </text>
                          {(node.attributes ?? []).map((a, idx) => (
                            <text
                              key={`a-${idx}`}
                              x={node.x + 8}
                              y={node.y + 42 + idx * 14}
                              fontFamily="monospace"
                              fontSize="9.5"
                              fill="#141B29"
                            >
                              {a}
                            </text>
                          ))}
                          {(node.methods ?? []).map((m, idx) => (
                            <text
                              key={`m-${idx}`}
                              x={node.x + 8}
                              y={node.y + 48 + ((node.attributes?.length ?? 0) + idx) * 14}
                              fontFamily="monospace"
                              fontSize="9.5"
                              fill="#141B29"
                            >
                              {m}
                            </text>
                          ))}
                        </>
                      ) : node.shape === 'milestone' ? (
                        <>
                          <line
                            x1={cx}
                            y1={cy < vh / 2 + 12 ? node.y + node.h : node.y}
                            x2={cx}
                            y2={vh / 2 + 12}
                            stroke={node.stroke}
                            strokeWidth={1.5}
                          />
                          <circle
                            cx={cx}
                            cy={vh / 2 + 12}
                            r={5.5}
                            fill={node.stroke}
                            stroke={bgCanvas}
                            strokeWidth={2}
                          />
                          <rect
                            x={node.x}
                            y={node.y}
                            width={node.w}
                            height={node.h}
                            rx={8}
                            fill={node.fill}
                            stroke={outlineStroke}
                            strokeWidth={strokeW}
                          />
                          <text
                            x={cx}
                            y={node.y + 22}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="700"
                            fill={node.stroke}
                          >
                            {node.label}
                          </text>
                          {node.subtitle && (
                            <text
                              x={cx}
                              y={node.y + 40}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#141B29"
                            >
                              {node.subtitle.slice(0, 26)}
                            </text>
                          )}
                        </>
                      ) : (
                        <>
                          <rect
                            x={node.x}
                            y={node.y}
                            width={node.w}
                            height={node.h}
                            rx={node.shape === 'rounded' ? 9 : 2}
                            fill={node.fill}
                            stroke={outlineStroke}
                            strokeWidth={strokeW}
                          />
                          <text
                            x={cx}
                            y={cy + 4}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="600"
                            fill="#141B29"
                          >
                            {node.label}
                          </text>
                        </>
                      )}

                      {isSel && (
                        <rect
                          x={node.x - 4}
                          y={node.y - 4}
                          width={node.w + 8}
                          height={node.h + 8}
                          rx={6}
                          fill="none"
                          stroke="#D93025"
                          strokeWidth={1.4}
                          strokeDasharray="4 3"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Right Inspector: Add Nodes, Connect Arrows, Edit Properties */}
          <div className="flex flex-col gap-3 p-3 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAddNode}
                className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#141B29] px-2.5 py-1.5 font-medium text-white hover:bg-[#1E293B] dark:bg-[#EDF1F7] dark:text-[#141B29]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Node
              </button>
              <button
                type="button"
                disabled={!selectedNode}
                onClick={() =>
                  setConnectFromId((cur) =>
                    cur ? null : selectedNode?.id ?? null
                  )
                }
                className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 font-medium ${
                  connectFromId
                    ? 'border-[#D93025] bg-[#D93025] text-white'
                    : 'border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Connect
              </button>
            </div>

            {connectFromId && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                  Arrow Label (optional)
                </label>
                <input
                  type="text"
                  value={edgeLabelDraft}
                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                  placeholder="e.g. Yes / No / extends"
                  className="w-full rounded-md border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]"
                />
              </div>
            )}

            {selectedNode ? (
              <div className="space-y-2.5 rounded-lg border border-[#E5E9F0] bg-[#F8FAFC] p-2.5 dark:border-[#252D3D] dark:bg-[#131822]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Selected Node</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteNode(selectedNode.id)}
                    className="rounded p-1 text-[#D93025] hover:bg-[#FEE2E2]"
                    title="Delete node"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div>
                  <label className="mb-0.5 block text-[11px] text-[#64748B]">Label</label>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) => handleUpdateSelectedNode({label: e.target.value})}
                    className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]"
                  />
                </div>

                <div>
                  <label className="mb-0.5 block text-[11px] text-[#64748B]">
                    Subtitle / Detail
                  </label>
                  <input
                    type="text"
                    value={selectedNode.subtitle ?? ''}
                    onChange={(e) => handleUpdateSelectedNode({subtitle: e.target.value})}
                    placeholder="Optional note or event"
                    className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]"
                  />
                </div>

                <div>
                  <label className="mb-0.5 block text-[11px] text-[#64748B]">Shape</label>
                  <select
                    value={selectedNode.shape}
                    onChange={(e) =>
                      handleUpdateSelectedNode({shape: e.target.value as DiagramNodeShape})
                    }
                    className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]"
                  >
                    {SHAPE_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[11px] text-[#64748B]">Fill</label>
                    <input
                      type="color"
                      value={selectedNode.fill}
                      onChange={(e) => handleUpdateSelectedNode({fill: e.target.value})}
                      className="h-7 w-full cursor-pointer rounded border border-[#DCE1EA] bg-white p-0.5 dark:border-[#2C3548]"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] text-[#64748B]">Stroke</label>
                    <input
                      type="color"
                      value={selectedNode.stroke}
                      onChange={(e) => handleUpdateSelectedNode({stroke: e.target.value})}
                      className="h-7 w-full cursor-pointer rounded border border-[#DCE1EA] bg-white p-0.5 dark:border-[#2C3548]"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#CBD5E1] p-3 text-center text-[#64748B] dark:border-[#2C3548]">
                Click any node on the diagram to drag, rename, or connect it.
              </div>
            )}

            {/* Connections List */}
            {diagram.edges.length > 0 && (
              <div className="flex-1 overflow-auto rounded-lg border border-[#E5E9F0] p-2 dark:border-[#252D3D]">
                <div className="mb-1 text-[11px] font-semibold text-[#64748B]">
                  Connections ({diagram.edges.length})
                </div>
                <div className="space-y-1">
                  {diagram.edges.map((ed) => {
                    const a = nodeMap.get(ed.from)?.label ?? ed.from;
                    const b = nodeMap.get(ed.to)?.label ?? ed.to;
                    return (
                      <div
                        key={ed.id}
                        className="flex items-center justify-between gap-1 rounded bg-[#F8FAFC] px-1.5 py-1 text-[11px] dark:bg-[#1B2230]"
                      >
                        <span className="truncate">
                          {a} → {b}
                          {ed.label ? ` (${ed.label})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveEdge(ed.id)}
                          className="text-[#94A3B8] hover:text-[#D93025]"
                          title="Remove connection"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E5E9F0] bg-[#F8FAFC] px-4 py-2.5 dark:border-[#252D3D] dark:bg-[#131822]">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            Exports as crisp native PDF vectors · 100% offline
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#DCE1EA] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() =>
                onInsert({
                  ...diagram,
                  shorthand: serializeDiagramToShorthand(diagram),
                })
              }
              className="flex items-center gap-1.5 rounded-md bg-[#D93025] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C]"
            >
              <Check className="h-3.5 w-3.5" />
              {initialDiagram ? 'Update Diagram' : 'Insert Diagram'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
