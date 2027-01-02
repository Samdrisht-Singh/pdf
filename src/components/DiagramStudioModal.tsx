import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';
import {
  Atom,
  Check,
  GitBranch,
  Grid3X3,
  Link2,
  Maximize2,
  PenLine,
  Plus,
  Redo2,
  RefreshCw,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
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
  resolveDiagramNodeCollisions,
  serializeDiagramToShorthand,
  tidyUpDiagramLayout,
  type FlowchartPresetId,
} from '../engines/diagramEngine';
import {MILDLINER_PALETTE} from '../engines/realNotebookEngine';
import {
  STEM_BUILDER_CATALOG,
  renderStemDiagramToSvg,
} from '../engines/stemDiagramEngine';
import {useContainedDiagramZoom} from '../hooks/useContainedDiagramZoom';
import {StemExtraControls} from './StemExtraControls';
import {useLicense} from '../context/LicenseContext';
import {ProFeatureGateCard} from './ProBadge';
import type {
  ChartPaletteId,
  DiagramData,
  DiagramEdge,
  DiagramKind,
  DiagramNode,
  DiagramNodeShape,
  DiagramVisualStyle,
  StemDiagramCategory,
  StemDiagramConfig,
} from '../types/document';

interface DiagramStudioModalProps {
  open: boolean;
  initialDiagram?: DiagramData | null;
  darkMode?: boolean;
  onClose: () => void;
  onInsert: (diagram: DiagramData) => void;
  hubTabBar?: React.ReactNode;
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
  {id: 'capsule', label: 'Capsule'},
  {id: 'diamond', label: 'Decision'},
  {id: 'ellipse', label: 'Oval'},
  {id: 'hexagon', label: 'Hexagon'},
  {id: 'state-circle', label: 'State Circle'},
  {id: 'uml-class', label: 'UML Class'},
  {id: 'er-entity', label: 'ER Table'},
  {id: 'trapezoid', label: 'Pyramid Layer'},
  {id: 'milestone', label: 'Milestone'},
  {id: 'venn-circle', label: 'Venn Set'},
];

export const DiagramStudioModal: React.FC<DiagramStudioModalProps> = ({
  open,
  initialDiagram,
  darkMode = false,
  onClose,
  onInsert,
  hubTabBar,
}) => {
  const {isFeatureLocked} = useLicense();
  const [diagram, setDiagram] = useState<DiagramData>(() =>
    initialDiagram ? JSON.parse(JSON.stringify(initialDiagram)) : createDefaultDiagram('flowchart')
  );
  const [historyPast, setHistoryPast] = useState<DiagramData[]>([]);
  const [historyFuture, setHistoryFuture] = useState<DiagramData[]>([]);
  const [shorthand, setShorthand] = useState<string>(() =>
    initialDiagram?.shorthand || serializeDiagramToShorthand(initialDiagram || createDefaultDiagram('flowchart'))
  );
  const [activeTab, setActiveTab] = useState<'visual' | 'shorthand' | 'stem'>(() =>
    initialDiagram?.stemConfig ? 'stem' : 'visual'
  );
  const [stemCategory, setStemCategory] = useState<StemDiagramCategory>('physics');
  const [stemConfig, setStemConfig] = useState<StemDiagramConfig>(
    () => initialDiagram?.stemConfig ?? {...STEM_BUILDER_CATALOG[0].defaultConfig}
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState('');
  const [snapToGrid, setSnapToGrid] = useState(false);

  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const visualZoom = useContainedDiagramZoom({enabled: open && activeTab !== 'stem', minZoom: 0.6, maxZoom: 3});
  const stemZoom = useContainedDiagramZoom({enabled: open && activeTab === 'stem', minZoom: 0.75, maxZoom: 4});
  const activeZoom = activeTab === 'stem' ? stemZoom : visualZoom;
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = modalRootRef.current;
    if (!el) return;
    const guardWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    const guardGesture = (e: Event) => {
      e.preventDefault();
    };
    el.addEventListener('wheel', guardWheel, {passive: false});
    el.addEventListener('gesturestart', guardGesture, {passive: false});
    el.addEventListener('gesturechange', guardGesture, {passive: false});
    return () => {
      el.removeEventListener('wheel', guardWheel);
      el.removeEventListener('gesturestart', guardGesture);
      el.removeEventListener('gesturechange', guardGesture);
    };
  }, [open]);
  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    scaleX: number;
    scaleY: number;
  } | null>(null);

  const commitDiagram = useCallback((updater: DiagramData | ((prev: DiagramData) => DiagramData)) => {
    setDiagram((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setHistoryPast((p) => [...p.slice(-24), prev]);
      setHistoryFuture([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((fut) => [diagram, ...fut.slice(0, 24)]);
      setDiagram(previous);
      setShorthand(previous.shorthand || serializeDiagramToShorthand(previous));
      return past.slice(0, -1);
    });
  }, [diagram]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setHistoryPast((past) => [...past.slice(-24), diagram]);
      setDiagram(next);
      setShorthand(next.shorthand || serializeDiagramToShorthand(next));
      return fut.slice(1);
    });
  }, [diagram]);

  useEffect(() => {
    if (!open) return;
    const base = initialDiagram
      ? (JSON.parse(JSON.stringify(initialDiagram)) as DiagramData)
      : createDefaultDiagram('flowchart');
    setDiagram(base);
    setHistoryPast([]);
    setHistoryFuture([]);
    setShorthand(base.shorthand || serializeDiagramToShorthand(base));
    setSelectedNodeId(base.nodes[0]?.id ?? null);
    setConnectFromId(null);
    visualZoom.resetView();
    stemZoom.resetView();
    if (base.stemConfig) {
      setStemConfig({...base.stemConfig});
      setStemCategory(base.stemConfig.category);
      setActiveTab('stem');
    } else {
      setActiveTab('visual');
    }
  }, [open, initialDiagram]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, handleUndo, handleRedo]);

  const selectedNode = useMemo(
    () => diagram.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [diagram.nodes, selectedNodeId]
  );

  const nodeMap = useMemo(
    () => new Map(diagram.nodes.map((n) => [n.id, n])),
    [diagram.nodes]
  );

  const handleKindChange = useCallback(
    (nextKind: DiagramKind) => {
      const fresh = createDefaultDiagram(nextKind, diagram.palette);
      fresh.style = diagram.style ?? 'clean';
      fresh.pillTint = diagram.pillTint;
      commitDiagram(fresh);
      setShorthand(fresh.shorthand || serializeDiagramToShorthand(fresh));
      setSelectedNodeId(fresh.nodes[0]?.id ?? null);
      setConnectFromId(null);
      if (activeTab === 'stem') setActiveTab('visual');
    },
    [activeTab, commitDiagram, diagram.palette, diagram.pillTint, diagram.style]
  );

  const handleFlowchartPreset = useCallback(
    (preset: FlowchartPresetId) => {
      const fresh = createFlowchartPreset(preset, diagram.palette);
      fresh.style = diagram.style ?? 'clean';
      fresh.pillTint = diagram.pillTint;
      commitDiagram(fresh);
      setShorthand(fresh.shorthand || serializeDiagramToShorthand(fresh));
      setSelectedNodeId(fresh.nodes[0]?.id ?? null);
      setConnectFromId(null);
    },
    [commitDiagram, diagram.palette, diagram.pillTint, diagram.style]
  );

  const handlePaletteChange = useCallback(
    (palette: ChartPaletteId) => {
      const cols = (CHART_PALETTES[palette] ?? CHART_PALETTES.academic).colors;
      commitDiagram((prev) => ({
        ...prev,
        palette,
        nodes: prev.nodes.map((n, i) => ({...n, stroke: cols[i % cols.length]})),
      }));
    },
    [commitDiagram]
  );

  const handleStyleToggle = useCallback(
    (nextStyle: DiagramVisualStyle) => {
      commitDiagram((prev) => ({...prev, style: nextStyle}));
    },
    [commitDiagram]
  );

  const handleTidyUp = useCallback(() => {
    commitDiagram((prev) => {
      const tidied = tidyUpDiagramLayout(prev);
      setShorthand(tidied.shorthand || serializeDiagramToShorthand(tidied));
      return tidied;
    });
  }, [commitDiagram]);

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
        style: prev.style,
        pillTint: prev.pillTint,
        nodes: resolveDiagramNodeCollisions(parsed.nodes, 32, parsed.width, parsed.height),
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
        : diagram.kind === 'er'
          ? 'er-entity'
          : diagram.kind === 'state'
            ? 'state-circle'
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
          : diagram.kind === 'uml' || diagram.kind === 'er'
            ? `Entity${diagram.nodes.length + 1}`
            : `Step ${diagram.nodes.length + 1}`,
      subtitle: diagram.kind === 'timeline' ? 'Milestone' : undefined,
      attributes:
        diagram.kind === 'uml' || diagram.kind === 'er' ? ['PK id'] : undefined,
      methods: diagram.kind === 'uml' ? ['+run()'] : undefined,
      x: 80 + ((diagram.nodes.length * 56) % 360),
      y: 72 + ((diagram.nodes.length * 44) % 210),
      w:
        defaultShape === 'venn-circle'
          ? 170
          : defaultShape === 'state-circle'
            ? 88
            : defaultShape === 'uml-class' || defaultShape === 'er-entity'
              ? 162
              : 132,
      h:
        defaultShape === 'venn-circle'
          ? 170
          : defaultShape === 'state-circle'
            ? 88
            : defaultShape === 'uml-class' || defaultShape === 'er-entity'
              ? 110
              : 48,
      shape: defaultShape,
      fill: '#EFF6FF',
      stroke: col,
    };
    commitDiagram((prev) => {
      const nextNodes = resolveDiagramNodeCollisions(
        [...prev.nodes, nextNode],
        32,
        prev.width || 680,
        prev.height || 400
      );
      const updated = {...prev, nodes: nextNodes};
      setShorthand(serializeDiagramToShorthand(updated));
      return updated;
    });
    setSelectedNodeId(id);
  }, [commitDiagram, diagram.kind, diagram.nodes.length, diagram.palette]);

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      commitDiagram((prev) => {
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
    },
    [commitDiagram]
  );

  const handleUpdateSelectedNode = useCallback(
    (patch: Partial<DiagramNode>) => {
      if (!selectedNodeId) return;
      setDiagram((prev) => {
        const nextNodes = prev.nodes.map((n) =>
          n.id === selectedNodeId ? {...n, ...patch} : n
        );
        const updated: DiagramData = {...prev, nodes: nextNodes};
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
        curved: diagram.kind === 'cycle' || diagram.kind === 'state' || diagram.kind === 'concept-map',
      };
      commitDiagram((prev) => {
        const updated: DiagramData = {...prev, edges: [...prev.edges, nextEdge]};
        setShorthand(serializeDiagramToShorthand(updated));
        return updated;
      });
      setConnectFromId(null);
      setEdgeLabelDraft('');
    },
    [commitDiagram, connectFromId, diagram.kind, edgeLabelDraft]
  );

  const handleUpdateEdgeLabel = useCallback((edgeId: string, label: string) => {
    setDiagram((prev) => {
      const updated = {
        ...prev,
        edges: prev.edges.map((e) =>
          e.id === edgeId ? {...e, label: label || undefined} : e
        ),
      };
      setShorthand(serializeDiagramToShorthand(updated));
      return updated;
    });
  }, []);

  const handleRemoveEdge = useCallback(
    (edgeId: string) => {
      commitDiagram((prev) => {
        const updated = {...prev, edges: prev.edges.filter((e) => e.id !== edgeId)};
        setShorthand(serializeDiagramToShorthand(updated));
        return updated;
      });
    },
    [commitDiagram]
  );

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
        let nx = d.origX + (ev.clientX - d.startClientX) * d.scaleX;
        let ny = d.origY + (ev.clientY - d.startClientY) * d.scaleY;
        if (snapToGrid) {
          nx = Math.round(nx / 16) * 16;
          ny = Math.round(ny / 16) * 16;
        }
        nx = Math.max(10, Math.min((diagram.width || 680) - node.w - 10, nx));
        ny = Math.max(36, Math.min((diagram.height || 400) - node.h - 10, ny));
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
        setDiagram((prev) => ({
          ...prev,
          nodes: resolveDiagramNodeCollisions(
            prev.nodes,
            32,
            prev.width || 680,
            prev.height || 400
          ),
        }));
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [connectFromId, diagram.height, diagram.width, handleConnectClick, snapToGrid]
  );

  const stemPreviewDataUri = useMemo(() => {
    const svg = renderStemDiagramToSvg(stemConfig, 680, 400, darkMode, diagram.style ?? 'clean');
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [stemConfig, darkMode, diagram.style]);

  const modalPresence = useAnimatedPresence(open, {
    enterDurationMs: 200,
    exitDurationMs: 145,
  });

  if (!modalPresence.isMounted) return null;

  const currentKindMeta =
    DIAGRAM_KINDS.find((k) => k.id === diagram.kind) ?? DIAGRAM_KINDS[0];
  const vw = diagram.width || 680;
  const vh = diagram.height || 400;
  const edgeCol = darkMode ? '#94A3B8' : '#475569';
  const bgCanvas = darkMode ? '#111723' : '#FFFFFF';
  const titleCol = darkMode ? '#F1F5F9' : '#141B29';
  const pillBg = diagram.pillTint || bgCanvas;
  const pillText = diagram.pillTint ? '#1E293B' : titleCol;
  const isSketch = (diagram.style ?? 'clean') === 'sketch';
  const filteredStemCatalog = STEM_BUILDER_CATALOG.filter((s) => s.category === stemCategory);

  const handleConfirmInsert = () => {
    if (activeTab === 'stem') {
      const payload: DiagramData = {
        id: initialDiagram?.id || `stem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'flowchart',
        title: stemConfig.title || 'STEM Diagram',
        palette: diagram.palette,
        nodes: [],
        edges: [],
        width: 680,
        height: 400,
        style: diagram.style ?? 'clean',
        stemConfig: {...stemConfig},
      };
      onInsert(payload);
      return;
    }
    onInsert({
      ...diagram,
      stemConfig: undefined,
      shorthand: serializeDiagramToShorthand(diagram),
    });
  };

  return (
    <div
      ref={modalRootRef}
      onAnimationEnd={modalPresence.handleAnimationEnd}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-3 backdrop-blur-xs overscroll-contain ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Diagram Studio"
      data-diagram-studio-modal="true"
    >
      <div
        className={`flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#DCE1EA] bg-white text-[#141B29] shadow-2xl dark:border-[#2C3548] dark:bg-[#161B26] dark:text-[#EDF1F7] ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
      >
        {hubTabBar && (
          <div className="flex items-center justify-between gap-2 border-b border-[#E5E9F0] bg-[#F8FAFC] px-4 py-2 dark:border-[#252D3D] dark:bg-[#101622]">
            {hubTabBar}
          </div>
        )}
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9F0] px-4 py-2.5 dark:border-[#252D3D]">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#D93025]" />
            <h2 className="text-sm font-semibold">Diagram Studio (Offline Vector)</h2>
            <input
              type="text"
              value={activeTab === 'stem' ? (stemConfig.title ?? '') : diagram.title}
              onChange={(e) =>
                activeTab === 'stem'
                  ? setStemConfig((p) => ({...p, title: e.target.value}))
                  : setDiagram((prev) => ({...prev, title: e.target.value}))
              }
              placeholder="Diagram title"
              className="ml-1 w-44 rounded-md border border-[#DCE1EA] bg-[#F7F9FC] px-2 py-1 text-xs font-medium text-[#141B29] focus:border-[#D93025] focus:outline-none dark:border-[#2F394D] dark:bg-[#1E2534] dark:text-[#EDF1F7]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('visual')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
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
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                activeTab === 'shorthand'
                  ? 'bg-[#D93025] text-white'
                  : 'bg-[#F1F4F9] text-[#4A5568] hover:bg-[#E5EBF4] dark:bg-[#232B3B] dark:text-[#CBD5E1]'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              Shorthand
            </button>
            <button
              type="button"
              data-testid="diagram-stem-tab-btn"
              onClick={() => setActiveTab('stem')}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                activeTab === 'stem'
                  ? 'bg-[#0F766E] text-white'
                  : 'bg-[#F0FDFA] text-[#0F766E] ring-1 ring-[#99F6E4] hover:bg-[#CCFBF1] dark:bg-[#132A27] dark:text-teal-300 dark:ring-teal-800'
              }`}
            >
              <Atom className="h-3.5 w-3.5" />
              STEM Builder
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Diagram Studio"
              className="ml-1 rounded-md p-1.5 text-[#5A6577] hover:bg-[#F1F4F9] cursor-pointer dark:text-[#9AA5B4] dark:hover:bg-[#232B3B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {isFeatureLocked('exam-os') ? (
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4">
            <ProFeatureGateCard featureKey="exam-os" />
          </div>
        ) : (
        <>
        {/* Style & Utility Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E9F0] bg-[#F8FAFC] px-4 py-1.5 text-[11px] dark:border-[#252D3D] dark:bg-[#131822]">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Clean Vector vs Notebook Sketch */}
            <div className="flex items-center overflow-hidden rounded-md border border-[#DCE1EA] bg-white dark:border-[#2C3548] dark:bg-[#1B2230]">
              <button
                type="button"
                onClick={() => handleStyleToggle('clean')}
                className={`px-2 py-1 font-medium cursor-pointer ${
                  !isSketch
                    ? 'bg-[#141B29] text-white dark:bg-slate-100 dark:text-[#141B29]'
                    : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                Clean Vector
              </button>
              <button
                type="button"
                onClick={() => handleStyleToggle('sketch')}
                className={`flex items-center gap-1 px-2 py-1 font-medium cursor-pointer ${
                  isSketch
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                <PenLine className="h-3 w-3" />
                Notebook Sketch
              </button>
            </div>

            {activeTab !== 'stem' && (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyPast.length === 0}
                  title="Undo (Ctrl+Z)"
                  className="rounded border border-[#DCE1EA] bg-white p-1 text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-slate-200"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyFuture.length === 0}
                  title="Redo (Ctrl+Y)"
                  className="rounded border border-[#DCE1EA] bg-white p-1 text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-slate-200"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleTidyUp}
                  title="Auto-layout and enforce 32px node clearance"
                  className="flex items-center gap-1 rounded border border-[#DCE1EA] bg-white px-2 py-1 font-medium text-[#334155] hover:border-[#0F766E] hover:text-[#0F766E] cursor-pointer dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-slate-200"
                >
                  <Sparkles className="h-3 w-3" />
                  Tidy Up
                </button>
                <label className="flex cursor-pointer items-center gap-1 rounded border border-[#DCE1EA] bg-white px-2 py-1 font-medium text-[#334155] dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={snapToGrid}
                    onChange={(e) => setSnapToGrid(e.target.checked)}
                    className="accent-[#D93025]"
                  />
                  <Grid3X3 className="h-3 w-3" />
                  <span>Snap</span>
                </label>
              </>
            )}

            {/* Shared Contained Zoom Controls (works in Drag & Drop, Shorthand, and STEM Builder) */}
            <div className="flex items-center gap-0.5 rounded border border-[#DCE1EA] bg-white px-1 py-0.5 dark:border-[#2C3548] dark:bg-[#1B2230]">
              <button
                type="button"
                onClick={activeZoom.zoomOut}
                title="Zoom out diagram"
                className="p-0.5 hover:bg-[#F1F5F9] rounded cursor-pointer dark:hover:bg-[#2A3346]"
              >
                <ZoomOut className="h-3 w-3" />
              </button>
              <span className="w-10 text-center tabular-nums font-medium">{Math.round(activeZoom.zoom * 100)}%</span>
              <button
                type="button"
                onClick={activeZoom.zoomIn}
                title="Zoom in diagram"
                className="p-0.5 hover:bg-[#F1F5F9] rounded cursor-pointer dark:hover:bg-[#2A3346]"
              >
                <ZoomIn className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Fit to view"
                onClick={activeZoom.resetView}
                className="p-0.5 hover:bg-[#F1F5F9] rounded cursor-pointer dark:hover:bg-[#2A3346]"
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {activeTab !== 'stem' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Pill:</span>
                <button
                  type="button"
                  title="Theme default pill"
                  onClick={() => commitDiagram((p) => ({...p, pillTint: undefined}))}
                  className={`h-4 w-4 rounded-full border border-slate-300 bg-white cursor-pointer ${!diagram.pillTint ? 'ring-2 ring-[#D93025]/50' : ''}`}
                />
                {MILDLINER_PALETTE.slice(0, 5).map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    title={`${sw.label} label pills`}
                    onClick={() => commitDiagram((p) => ({...p, pillTint: sw.hex}))}
                    className={`h-4 w-4 rounded-full border border-black/15 cursor-pointer ${diagram.pillTint === sw.hex ? 'ring-2 ring-[#141B29]' : ''}`}
                    style={{backgroundColor: sw.hex}}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1">
                {PALETTE_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePaletteChange(p.id)}
                    className={`rounded px-1.5 py-0.5 font-medium cursor-pointer ${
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
          )}
        </div>

        {/* Diagram Type Selector Strip (14 types) OR STEM Category Strip */}
        {activeTab === 'stem' ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E5E9F0] bg-[#F0FDFA] px-4 py-2 dark:border-[#252D3D] dark:bg-[#0F1E1C]">
            {([
              {id: 'physics', label: 'Physics (10)'},
              {id: 'chemistry', label: 'Chemistry (6)'},
              {id: 'biology', label: 'Biology & Med (2)'},
              {id: 'cs-math', label: 'CS, Math & Data (6)'},
            ] as Array<{id: StemDiagramCategory; label: string}>).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setStemCategory(cat.id);
                  const first = STEM_BUILDER_CATALOG.find((s) => s.category === cat.id);
                  if (first) setStemConfig({...first.defaultConfig});
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  stemCategory === cat.id
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-white text-[#0F766E] border border-[#99F6E4] dark:bg-[#162C2A] dark:text-teal-200 dark:border-teal-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
            <div className="h-4 w-px bg-[#99F6E4] dark:bg-teal-800" />
            <div className="flex flex-wrap items-center gap-1">
              {filteredStemCatalog.map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  title={item.shortHint}
                  onClick={() => setStemConfig({...item.defaultConfig})}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    stemConfig.kind === item.kind
                      ? 'bg-[#141B29] text-white dark:bg-white dark:text-[#141B29]'
                      : 'bg-white/90 text-[#334155] border border-[#DCE1EA] hover:bg-white dark:bg-[#1B2230] dark:text-slate-200 dark:border-[#2C3548]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E5E9F0] bg-white px-4 py-1.5 dark:border-[#252D3D] dark:bg-[#151B26]">
            {DIAGRAM_KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => handleKindChange(k.id)}
                title={k.shortHint}
                className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  diagram.kind === k.id
                    ? 'bg-[#141B29] text-white dark:bg-[#EDF1F7] dark:text-[#141B29]'
                    : 'border border-[#DCE1EA] bg-white text-[#334155] hover:bg-[#F1F5F9] dark:border-[#2C3548] dark:bg-[#1B2230] dark:text-[#CBD5E1]'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}

        {/* MAIN WORKSPACE BODY */}
        {activeTab === 'stem' ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[1fr_290px]">
            <div
              ref={stemZoom.viewportRef}
              onPointerDown={(e) => stemZoom.onPointerDownZoom(e, true)}
              onPointerMove={stemZoom.onPointerMoveZoom}
              onPointerUp={stemZoom.onPointerUpZoom}
              onPointerCancel={stemZoom.onPointerUpZoom}
              className={`relative flex min-h-[280px] items-center justify-center overflow-hidden bg-[#F8FAFC] p-4 touch-none select-none dark:bg-[#0E131D] ${
                stemZoom.zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <img
                src={stemPreviewDataUri}
                alt={stemConfig.title || 'STEM Diagram Preview'}
                draggable={false}
                style={{
                  transform:
                    stemZoom.zoom !== 1 || stemZoom.pan.x !== 0 || stemZoom.pan.y !== 0
                      ? `translate(${stemZoom.pan.x}px, ${stemZoom.pan.y}px) scale(${stemZoom.zoom})`
                      : undefined,
                  transformOrigin: 'center center',
                  willChange: stemZoom.zoom !== 1 ? 'transform' : undefined,
                }}
                className="max-h-[400px] w-full max-w-[680px] rounded-lg border border-[#DCE1EA] bg-white shadow-sm dark:border-[#2C3548]"
              />
            </div>

            {/* Live Parametric Controls */}
            <div className="min-h-0 overflow-y-auto overscroll-contain space-y-3 border-t border-[#E5E9F0] p-3 text-xs md:border-t-0 md:border-l dark:border-[#252D3D]">
              <h3 className="font-semibold text-[#0F766E] dark:text-teal-300">
                Live Parameters
              </h3>

              {stemConfig.kind === 'pulley' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1">
                    {(['fixed', 'atwood', 'incline'] as const).map((pt) => (
                      <button
                        key={pt}
                        type="button"
                        onClick={() => setStemConfig((p) => ({...p, pulleyType: pt}))}
                        className={`rounded border px-2 py-1 capitalize cursor-pointer ${
                          (stemConfig.pulleyType ?? 'incline') === pt
                            ? 'border-[#0F766E] bg-[#0F766E] text-white'
                            : 'border-[#DCE1EA] dark:border-[#2C3548]'
                        }`}
                      >
                        {pt}
                      </button>
                    ))}
                  </div>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]">
                      <span>Mass m₁</span><strong>{stemConfig.mass1Kg ?? 4} kg</strong>
                    </span>
                    <input type="range" min={1} max={20} value={stemConfig.mass1Kg ?? 4} onChange={(e) => setStemConfig((p) => ({...p, mass1Kg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]">
                      <span>Mass m₂</span><strong>{stemConfig.mass2Kg ?? 6} kg</strong>
                    </span>
                    <input type="range" min={1} max={20} value={stemConfig.mass2Kg ?? 6} onChange={(e) => setStemConfig((p) => ({...p, mass2Kg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  {(stemConfig.pulleyType ?? 'incline') === 'incline' && (
                    <label className="block">
                      <span className="flex justify-between text-[11px] text-[#64748B]">
                        <span>Incline Angle θ</span><strong>{stemConfig.inclineDeg ?? 30}°</strong>
                      </span>
                      <input type="range" min={12} max={60} value={stemConfig.inclineDeg ?? 30} onChange={(e) => setStemConfig((p) => ({...p, inclineDeg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                    </label>
                  )}
                  <div className="space-y-1 pt-1">
                    <span className="text-[11px] font-medium text-[#64748B]">Force Vectors</span>
                    {([
                      ['tension', 'Tension (T)'],
                      ['weight', 'Weight (mg)'],
                      ['components', 'Components (mg sinθ / cosθ)'],
                      ['normal', 'Normal (N)'],
                      ['friction', 'Friction (f)'],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between cursor-pointer">
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={stemConfig.showVectors?.[key] !== false}
                          onChange={(e) =>
                            setStemConfig((p) => ({
                              ...p,
                              showVectors: {...(p.showVectors ?? {}), [key]: e.target.checked},
                            }))
                          }
                          className="accent-[#0F766E]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {stemConfig.kind === 'magnetic-compass' && (
                <div className="space-y-2.5">
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]">
                      <span>Needle Angle α</span><strong>{stemConfig.compassAngleDeg ?? 38}°</strong>
                    </span>
                    <input type="range" min={-80} max={80} value={stemConfig.compassAngleDeg ?? 38} onChange={(e) => setStemConfig((p) => ({...p, compassAngleDeg: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Show torque arrows (τ = m × B)</span>
                    <input type="checkbox" checked={stemConfig.showTorque !== false} onChange={(e) => setStemConfig((p) => ({...p, showTorque: e.target.checked}))} className="accent-[#0F766E]" />
                  </label>
                </div>
              )}

              {stemConfig.kind === 'bh-hysteresis' && (
                <div className="space-y-2.5">
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]">
                      <span>Retentivity (Br)</span><strong>{stemConfig.bhRetentivity ?? 62}%</strong>
                    </span>
                    <input type="range" min={25} max={85} value={stemConfig.bhRetentivity ?? 62} onChange={(e) => setStemConfig((p) => ({...p, bhRetentivity: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]">
                      <span>Coercivity (Hc)</span><strong>{stemConfig.bhCoercivity ?? 42}%</strong>
                    </span>
                    <input type="range" min={20} max={78} value={stemConfig.bhCoercivity ?? 42} onChange={(e) => setStemConfig((p) => ({...p, bhCoercivity: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Show domain orientation glyphs</span>
                    <input type="checkbox" checked={stemConfig.showDomains !== false} onChange={(e) => setStemConfig((p) => ({...p, showDomains: e.target.checked}))} className="accent-[#0F766E]" />
                  </label>
                </div>
              )}

              {stemConfig.kind === 'circuit' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      ['rlc-series', 'RLC Series'],
                      ['rc-source', 'RC Circuit'],
                      ['wheatstone', 'Wheatstone'],
                      ['oscilloscope', 'Oscilloscope'],
                    ] as const).map(([id, lbl]) => (
                      <button key={id} type="button" onClick={() => setStemConfig((p) => ({...p, circuitPreset: id}))} className={`rounded border px-2 py-1 cursor-pointer ${(stemConfig.circuitPreset ?? 'rlc-series') === id ? 'border-[#0F766E] bg-[#0F766E] text-white' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{lbl}</button>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    {(['ac', 'dc'] as const).map((src) => (
                      <button key={src} type="button" onClick={() => setStemConfig((p) => ({...p, circuitSourceType: src}))} className={`flex-1 rounded border py-1 uppercase cursor-pointer ${(stemConfig.circuitSourceType ?? 'ac') === src ? 'border-[#141B29] bg-[#141B29] text-white dark:bg-white dark:text-[#141B29]' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{src} Source</button>
                    ))}
                  </div>
                </div>
              )}

              {stemConfig.kind === 'ray-optics' && (
                <div className="space-y-2.5">
                  <select value={stemConfig.opticsElement ?? 'convex-lens'} onChange={(e) => setStemConfig((p) => ({...p, opticsElement: e.target.value as StemDiagramConfig['opticsElement']}))} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1.5 dark:border-[#2C3548] dark:bg-[#1E2534]">
                    <option value="convex-lens">Convex Lens</option>
                    <option value="concave-lens">Concave Lens</option>
                    <option value="concave-mirror">Concave Mirror</option>
                    <option value="convex-mirror">Convex Mirror</option>
                  </select>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]"><span>Object Distance u</span><strong>{stemConfig.objectDistance ?? 150} px</strong></span>
                    <input type="range" min={50} max={220} value={stemConfig.objectDistance ?? 150} onChange={(e) => setStemConfig((p) => ({...p, objectDistance: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]"><span>Focal Length f</span><strong>{stemConfig.focalLength ?? 65} px</strong></span>
                    <input type="range" min={40} max={105} value={stemConfig.focalLength ?? 65} onChange={(e) => setStemConfig((p) => ({...p, focalLength: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                </div>
              )}

              {stemConfig.kind === 'organic-ring' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1">
                    {(['benzene', 'cyclohexane', 'chair'] as const).map((r) => (
                      <button key={r} type="button" onClick={() => setStemConfig((p) => ({...p, ringType: r}))} className={`rounded border px-2 py-1 capitalize cursor-pointer ${(stemConfig.ringType ?? 'benzene') === r ? 'border-[#0F766E] bg-[#0F766E] text-white' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{r}</button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <label key={i} className="block">
                        <span className="text-[10px] text-[#64748B]">Pos R{i + 1}</span>
                        <input
                          type="text"
                          value={(stemConfig.substituents ?? [])[i] ?? ''}
                          placeholder="H"
                          onChange={(e) => {
                            const next = [...(stemConfig.substituents ?? ['', '', '', '', '', ''])];
                            next[i] = e.target.value;
                            setStemConfig((p) => ({...p, substituents: next}));
                          }}
                          className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-1 text-[11px] dark:border-[#2C3548] dark:bg-[#1E2534]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {stemConfig.kind === 'reaction-energy' && (
                <div className="space-y-2.5">
                  <div className="flex gap-1.5">
                    {(['exothermic', 'endothermic'] as const).map((m) => (
                      <button key={m} type="button" onClick={() => setStemConfig((p) => ({...p, reactionMode: m}))} className={`flex-1 rounded border py-1 capitalize cursor-pointer ${(stemConfig.reactionMode ?? 'exothermic') === m ? 'border-[#0F766E] bg-[#0F766E] text-white' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{m}</button>
                    ))}
                  </div>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]"><span>Activation Energy (Ea)</span><strong>{stemConfig.activationEnergy ?? 70}</strong></span>
                    <input type="range" min={30} max={110} value={stemConfig.activationEnergy ?? 70} onChange={(e) => setStemConfig((p) => ({...p, activationEnergy: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                  <label className="block">
                    <span className="flex justify-between text-[11px] text-[#64748B]"><span>Enthalpy |ΔH|</span><strong>{stemConfig.deltaH ?? 55}</strong></span>
                    <input type="range" min={25} max={90} value={stemConfig.deltaH ?? 55} onChange={(e) => setStemConfig((p) => ({...p, deltaH: Number(e.target.value)}))} className="w-full accent-[#0F766E]" />
                  </label>
                </div>
              )}

              {stemConfig.kind === 'lab-apparatus' && (
                <div className="flex gap-1.5">
                  {(['titration', 'distillation'] as const).map((a) => (
                    <button key={a} type="button" onClick={() => setStemConfig((p) => ({...p, apparatusType: a}))} className={`flex-1 rounded border py-1.5 capitalize cursor-pointer ${(stemConfig.apparatusType ?? 'titration') === a ? 'border-[#0F766E] bg-[#0F766E] text-white' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{a}</button>
                  ))}
                </div>
              )}

              {stemConfig.kind === 'data-structure' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {([['bst', 'BST Tree'], ['linked-list', 'Linked List'], ['stack', 'Stack'], ['queue', 'Queue']] as const).map(([id, lbl]) => (
                      <button key={id} type="button" onClick={() => setStemConfig((p) => ({...p, dsType: id}))} className={`rounded border py-1 cursor-pointer ${(stemConfig.dsType ?? 'bst') === id ? 'border-[#0F766E] bg-[#0F766E] text-white' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{lbl}</button>
                    ))}
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-[#64748B]">Comma-separated values</span>
                    <input type="text" value={stemConfig.dsInput ?? ''} onChange={(e) => setStemConfig((p) => ({...p, dsInput: e.target.value}))} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1.5 font-mono text-xs dark:border-[#2C3548] dark:bg-[#1E2534]" />
                  </label>
                </div>
              )}

              {stemConfig.kind === 'normal-dist' && (
                <div className="space-y-2.5">
                  <label className="block">
                    <span className="text-[11px] text-[#64748B]">Mean (μ)</span>
                    <input type="number" value={stemConfig.distMean ?? 0} onChange={(e) => setStemConfig((p) => ({...p, distMean: Number(e.target.value)}))} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]" />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-[#64748B]">Std Dev (σ)</span>
                    <input type="number" min={0.1} step={0.5} value={stemConfig.distSigma ?? 1} onChange={(e) => setStemConfig((p) => ({...p, distSigma: Math.max(0.1, Number(e.target.value))}))} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 dark:border-[#2C3548] dark:bg-[#1E2534]" />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Shade ±1σ / ±2σ / ±3σ bands</span>
                    <input type="checkbox" checked={stemConfig.showSigmaRegions !== false} onChange={(e) => setStemConfig((p) => ({...p, showSigmaRegions: e.target.checked}))} className="accent-[#0F766E]" />
                  </label>
                </div>
              )}

              {stemConfig.kind === 'logic-gates' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['AND', 'OR', 'XOR', 'NAND', 'NOR', 'NOT'] as const).map((g) => (
                      <button key={g} type="button" onClick={() => setStemConfig((p) => ({...p, gateType: g}))} className={`rounded border py-1 font-mono font-bold cursor-pointer ${(stemConfig.gateType ?? 'XOR') === g ? 'border-[#0F766E] bg-[#0F766E] text-white' : 'border-[#DCE1EA] dark:border-[#2C3548]'}`}>{g}</button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input type="text" value={stemConfig.gateInputA ?? 'A'} onChange={(e) => setStemConfig((p) => ({...p, gateInputA: e.target.value}))} placeholder="In A" className="rounded border border-[#DCE1EA] bg-white px-2 py-1 font-mono dark:border-[#2C3548] dark:bg-[#1E2534]" />
                    <input type="text" value={stemConfig.gateInputB ?? 'B'} onChange={(e) => setStemConfig((p) => ({...p, gateInputB: e.target.value}))} placeholder="In B" className="rounded border border-[#DCE1EA] bg-white px-2 py-1 font-mono dark:border-[#2C3548] dark:bg-[#1E2534]" />
                  </div>
                </div>
              )}

              <StemExtraControls config={stemConfig} setConfig={setStemConfig} />
            </div>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto md:grid-cols-[1fr_286px]">
            {/* Left: Interactive SVG Canvas OR Shorthand */}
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
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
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
                      className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[#D93025] hover:bg-[#FEE2E2]/50 cursor-pointer"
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
                </div>
              )}

              <div
                ref={visualZoom.viewportRef}
                onPointerDown={(e) => visualZoom.onPointerDownZoom(e, e.target === e.currentTarget)}
                onPointerMove={visualZoom.onPointerMoveZoom}
                onPointerUp={visualZoom.onPointerUpZoom}
                onPointerCancel={visualZoom.onPointerUpZoom}
                className={`relative flex flex-1 items-center justify-center overflow-hidden rounded-lg border border-[#DCE1EA] bg-[#F8FAFC] p-2 touch-none dark:border-[#2C3548] dark:bg-[#0E131D] ${
                  visualZoom.zoom > 1.02 ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                {connectFromId && (
                  <div className="absolute top-2 left-2 z-10 rounded-md bg-[#D93025] px-2.5 py-1 text-xs font-medium text-white shadow">
                    Click any target node to connect arrow (or click same node to cancel)
                  </div>
                )}
                <div
                  style={{
                    transform:
                      visualZoom.zoom !== 1 || visualZoom.pan.x !== 0 || visualZoom.pan.y !== 0
                        ? `translate(${visualZoom.pan.x}px, ${visualZoom.pan.y}px) scale(${visualZoom.zoom})`
                        : undefined,
                    transformOrigin: 'center center',
                    width: '100%',
                    maxWidth: 680,
                    willChange: visualZoom.zoom !== 1 ? 'transform' : undefined,
                  }}
                >
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${vw} ${vh}`}
                    className="h-full max-h-[390px] w-full select-none touch-none rounded-md shadow-sm"
                    style={{backgroundColor: bgCanvas}}
                    onPointerDown={() => {
                      setSelectedNodeId(null);
                      setConnectFromId(null);
                    }}
                  >
                    <defs>
                      {isSketch && (
                        <filter id="ds-sketch" x="-6%" y="-6%" width="112%" height="112%">
                          <feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="2" seed="5" result="n" />
                          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G" />
                        </filter>
                      )}
                      <marker id="ds-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 10 5 L 0 9 z" fill={edgeCol} />
                      </marker>
                      <marker id="ds-inh" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                        <path d="M 1 1 L 11 6 L 1 11 z" fill={bgCanvas} stroke={edgeCol} strokeWidth="1.5" />
                      </marker>
                    </defs>

                    {diagram.title && (
                      <text x="16" y="26" fontFamily="system-ui, -apple-system, sans-serif" fontSize="14" fontWeight="700" fill={titleCol}>
                        {diagram.title}
                      </text>
                    )}

                    <g filter={isSketch ? 'url(#ds-sketch)' : undefined}>
                      {diagram.kind === 'timeline' && (
                        <line x1={28} y1={vh / 2 + 12} x2={vw - 28} y2={vh / 2 + 12} stroke={edgeCol} strokeWidth={2.5} strokeLinecap="round" />
                      )}
                      {diagram.kind === 'fishbone' && (
                        <line x1={36} y1={202} x2={520} y2={202} stroke={edgeCol} strokeWidth={3} strokeLinecap="round" markerEnd="url(#ds-arrow)" />
                      )}
                      {diagram.kind === 'quadrant' && (
                        <>
                          <line x1={340} y1={42} x2={340} y2={vh - 20} stroke={edgeCol} strokeWidth={1.6} strokeDasharray="5 4" />
                          <line x1={36} y1={200} x2={vw - 36} y2={200} stroke={edgeCol} strokeWidth={1.6} strokeDasharray="5 4" />
                        </>
                      )}

                      {/* Edges */}
                      {diagram.kind !== 'timeline' &&
                        diagram.kind !== 'pyramid' &&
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
                                    fill={pillBg}
                                    stroke={darkMode ? '#334155' : '#CBD5E1'}
                                    strokeWidth={1}
                                  />
                                  <text x={route.labelX} y={route.labelY + 3.5} textAnchor="middle" fontSize="10" fontWeight="600" fill={pillText}>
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
                                <circle cx={cx} cy={cy} r={Math.min(node.w, node.h) / 2} fill={node.fill} fillOpacity={0.48} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={node.y + 34} textAnchor="middle" fontSize="12" fontWeight="700" fill={titleCol}>{node.label}</text>
                                {node.subtitle && <text x={cx} y={node.y + 52} textAnchor="middle" fontSize="10" fill={edgeCol}>{node.subtitle}</text>}
                              </>
                            ) : node.shape === 'state-circle' ? (
                              <>
                                <circle cx={cx} cy={cy} r={Math.min(node.w, node.h) / 2} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <circle cx={cx} cy={cy} r={Math.max(6, Math.min(node.w, node.h) / 2 - 5)} fill="none" stroke={outlineStroke} strokeOpacity={0.45} />
                                <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#141B29">{node.label}</text>
                              </>
                            ) : node.shape === 'diamond' ? (
                              <>
                                <polygon points={`${cx},${node.y} ${node.x + node.w},${cy} ${cx},${node.y + node.h} ${node.x},${cy}`} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#141B29">{node.label}</text>
                              </>
                            ) : node.shape === 'hexagon' ? (
                              <>
                                <polygon points={`${node.x + 18},${node.y} ${node.x + node.w - 18},${node.y} ${node.x + node.w},${cy} ${node.x + node.w - 18},${node.y + node.h} ${node.x + 18},${node.y + node.h} ${node.x},${cy}`} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#141B29">{node.label}</text>
                              </>
                            ) : node.shape === 'trapezoid' ? (
                              <>
                                <polygon points={`${node.x + Math.min(20, node.w * 0.08)},${node.y} ${node.x + node.w - Math.min(20, node.w * 0.08)},${node.y} ${node.x + node.w},${node.y + node.h} ${node.x},${node.y + node.h}`} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={node.subtitle ? cy - 2 : cy + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#141B29">{node.label}</text>
                                {node.subtitle && <text x={cx} y={cy + 13} textAnchor="middle" fontSize="9.5" fill={edgeCol}>{node.subtitle}</text>}
                              </>
                            ) : node.shape === 'ellipse' ? (
                              <>
                                <ellipse cx={cx} cy={cy} rx={node.w / 2} ry={node.h / 2} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#141B29">{node.label}</text>
                              </>
                            ) : node.shape === 'uml-class' || node.shape === 'er-entity' ? (
                              <>
                                <rect x={node.x} y={node.y} width={node.w} height={node.h} rx={6} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <rect x={node.x} y={node.y} width={node.w} height={26} rx={6} fill={node.stroke} />
                                <text x={cx} y={node.y + 17} textAnchor="middle" fontSize="11" fontWeight="700" fill="#FFFFFF">{node.label}</text>
                                {(node.attributes ?? []).map((a, idx) => (
                                  <text key={`a-${idx}`} x={node.x + 8} y={node.y + 42 + idx * 15} fontFamily="monospace" fontSize="9.5" fill="#141B29">{a}</text>
                                ))}
                                {(node.methods ?? []).map((m, idx) => (
                                  <text key={`m-${idx}`} x={node.x + 8} y={node.y + 48 + ((node.attributes?.length ?? 0) + idx) * 15} fontFamily="monospace" fontSize="9.5" fill="#141B29">{m}</text>
                                ))}
                              </>
                            ) : node.shape === 'milestone' ? (
                              <>
                                <line x1={cx} y1={cy < vh / 2 + 12 ? node.y + node.h : node.y} x2={cx} y2={vh / 2 + 12} stroke={node.stroke} strokeWidth={1.5} />
                                <circle cx={cx} cy={vh / 2 + 12} r={5.5} fill={node.stroke} stroke={bgCanvas} strokeWidth={2} />
                                <rect x={node.x} y={node.y} width={node.w} height={node.h} rx={8} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={node.y + 22} textAnchor="middle" fontSize="11" fontWeight="700" fill={node.stroke}>{node.label}</text>
                                {node.subtitle && <text x={cx} y={node.y + 40} textAnchor="middle" fontSize="10" fill="#141B29">{node.subtitle.slice(0, 26)}</text>}
                              </>
                            ) : (
                              <>
                                <rect x={node.x} y={node.y} width={node.w} height={node.h} rx={node.shape === 'capsule' ? node.h / 2 : node.shape === 'rounded' ? 9 : 2} fill={node.fill} stroke={outlineStroke} strokeWidth={strokeW} />
                                <text x={cx} y={node.subtitle ? cy - 3 : cy + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#141B29">{node.label}</text>
                                {node.subtitle && <text x={cx} y={cy + 13} textAnchor="middle" fontSize="9.5" fill={edgeCol}>{node.subtitle.slice(0, 32)}</text>}
                              </>
                            )}
                            {isSel && (
                              <rect x={node.x - 4} y={node.y - 4} width={node.w + 8} height={node.h + 8} rx={6} fill="none" stroke="#D93025" strokeWidth={1.4} strokeDasharray="4 3" />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  </svg>
                </div>
              </div>
            </div>

            {/* Right Inspector */}
            <div className="flex flex-col gap-3 p-3 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAddNode}
                  className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#141B29] px-2.5 py-1.5 font-medium text-white hover:bg-[#1E293B] cursor-pointer dark:bg-[#EDF1F7] dark:text-[#141B29]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Node
                </button>
                <button
                  type="button"
                  disabled={!selectedNode}
                  onClick={() => setConnectFromId((cur) => (cur ? null : selectedNode?.id ?? null))}
                  className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 font-medium cursor-pointer ${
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
                    placeholder="e.g. Yes / No / 1:N"
                    className="w-full rounded-md border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]"
                  />
                </div>
              )}

              {selectedNode ? (
                <div className="space-y-2 rounded-lg border border-[#E5E9F0] bg-[#F8FAFC] p-2.5 dark:border-[#252D3D] dark:bg-[#131822]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Selected Node</span>
                    <button type="button" onClick={() => handleDeleteNode(selectedNode.id)} className="rounded p-1 text-[#D93025] hover:bg-[#FEE2E2] cursor-pointer" title="Delete node">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input type="text" value={selectedNode.label} onChange={(e) => handleUpdateSelectedNode({label: e.target.value})} placeholder="Label" className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]" />
                  <input type="text" value={selectedNode.subtitle ?? ''} onChange={(e) => handleUpdateSelectedNode({subtitle: e.target.value})} placeholder="Subtitle / detail (optional)" className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]" />
                  <select value={selectedNode.shape} onChange={(e) => handleUpdateSelectedNode({shape: e.target.value as DiagramNodeShape})} className="w-full rounded border border-[#DCE1EA] bg-white px-2 py-1 text-xs dark:border-[#2C3548] dark:bg-[#1E2534]">
                    {SHAPE_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block text-[10.5px] text-[#64748B]">Fill
                      <input type="color" value={selectedNode.fill} onChange={(e) => handleUpdateSelectedNode({fill: e.target.value})} className="mt-0.5 h-6 w-full cursor-pointer rounded border border-[#DCE1EA] bg-white p-0.5 dark:border-[#2C3548]" />
                    </label>
                    <label className="block text-[10.5px] text-[#64748B]">Stroke
                      <input type="color" value={selectedNode.stroke} onChange={(e) => handleUpdateSelectedNode({stroke: e.target.value})} className="mt-0.5 h-6 w-full cursor-pointer rounded border border-[#DCE1EA] bg-white p-0.5 dark:border-[#2C3548]" />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[#CBD5E1] p-2.5 text-center text-[11px] text-[#64748B] dark:border-[#2C3548]">
                  Click any node to drag, rename, or connect it.
                </div>
              )}

              {/* Inline-Editable Connections List */}
              {diagram.edges.length > 0 && (
                <div className="flex-1 overflow-auto rounded-lg border border-[#E5E9F0] p-2 dark:border-[#252D3D]">
                  <div className="mb-1.5 text-[11px] font-semibold text-[#64748B]">
                    Connections ({diagram.edges.length}) — edit labels inline
                  </div>
                  <div className="space-y-1.5">
                    {diagram.edges.map((ed) => {
                      const a = nodeMap.get(ed.from)?.label ?? ed.from;
                      const b = nodeMap.get(ed.to)?.label ?? ed.to;
                      return (
                        <div key={ed.id} className="space-y-1 rounded bg-[#F8FAFC] p-1.5 text-[11px] dark:bg-[#1B2230]">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-medium">{a} → {b}</span>
                            <button type="button" onClick={() => handleRemoveEdge(ed.id)} className="text-[#94A3B8] hover:text-[#D93025] cursor-pointer" title="Remove connection">
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={ed.label ?? ''}
                            onChange={(e) => handleUpdateEdgeLabel(ed.id, e.target.value)}
                            placeholder="Label (e.g. Yes, 1:N)"
                            className="w-full rounded border border-[#DCE1EA] bg-white px-1.5 py-0.5 text-[10.5px] dark:border-[#2C3548] dark:bg-[#111723]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E5E9F0] bg-[#F8FAFC] px-4 py-2.5 dark:border-[#252D3D] dark:bg-[#131822]">
          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {activeTab === 'stem'
              ? 'Parametric SVG · Live editable parameters · 100% offline'
              : '14 diagram types · ≥32px node clearance · 100% offline'}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="rounded-md border border-[#DCE1EA] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] cursor-pointer dark:border-[#2C3548] dark:bg-[#1E2534] dark:text-[#CBD5E1]">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmInsert}
              className="flex items-center gap-1.5 rounded-md bg-[#D93025] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {initialDiagram ? 'Update Diagram' : 'Insert Diagram'}
            </button>
          </div>
        </div>
        </>
        )}
      </div>
    </div>
  );
};
