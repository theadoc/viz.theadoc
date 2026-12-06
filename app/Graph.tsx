import {
  Background, Controls, MarkerType, MiniMap, Panel, ReactFlow, useNodesInitialized, useNodesState, useReactFlow,
  type Edge,
} from '@xyflow/react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { filterEdges, neighbourhood, type Graph as GraphData, type GraphEdge } from './graph.ts';
import { layout } from './layout.ts';
import { QuestionNode, type QuestionFlowNode } from './nodes/QuestionNode.tsx';
import { VizNode, type VizFlowNode } from './nodes/VizNode.tsx';
import { EagerContext, PlacedContext } from './store.ts';

const nodeTypes = { viz: VizNode, question: QuestionNode };
type FlowNode = VizFlowNode | QuestionFlowNode;

function flowNodes(graph: GraphData): FlowNode[] {
  return graph.nodes.map(node => node.kind === 'viz'
    ? { id: node.id, type: 'viz', position: { x: 0, y: 0 }, data: { viz: node }, dragHandle: '.drag-handle' }
    : { id: node.id, type: 'question', position: { x: 0, y: 0 }, data: { question: node }, dragHandle: '.drag-handle' });
}

const arrow = { type: MarkerType.ArrowClosed, color: '#5a6155' };

function flowEdge(edge: GraphEdge, dimmed: boolean): Edge {
  return {
    id: edge.id, source: edge.source, target: edge.target,
    className: dimmed ? 'dimmed' : undefined,
    focusable: false,
    markerEnd: edge.arrows !== 'none' ? arrow : undefined,
    markerStart: edge.arrows === 'both' ? arrow : undefined,
    style: {
      stroke: '#5a6155',
      strokeWidth: 1 + 2.5 * edge.weight,
      strokeDasharray: edge.arrows === 'none' ? '6 5' : undefined,
      opacity: 0.35 + 0.65 * edge.weight,
    },
  };
}

type Props = {
  graph: GraphData;
  /** The selected node: centred, with everything outside its neighbourhood dimmed. */
  focus?: string;
  onFocus: (id?: string) => void;
  /** A still picture for a preview: every frame loads, no controls, and `data-ready` once all have drawn. */
  preview?: boolean;
  /** No controls, minimap or settings: only the graph and `children`. */
  bare?: boolean;
  children?: ReactNode;
};

export function Graph({ graph, focus: wanted, onFocus, preview = false, bare = preview, children }: Props) {
  const flow = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(useMemo(() => flowNodes(graph), [graph]));
  const initialized = useNodesInitialized();
  const [placed, setPlaced] = useState(false);
  const [plainLines, setPlainLines] = useState(true);
  const [minWeight, setMinWeight] = useState(0);
  const focus = graph.nodes.some(node => node.id === wanted) ? wanted : undefined;
  const drawn = useDrawnFrames(preview);
  const vizCount = graph.nodes.filter(node => node.kind === 'viz').length;

  // Lay the nodes out once React Flow has measured them.
  useEffect(() => {
    if (!initialized || placed) return;
    const boxes = flow.getNodes().map(node => ({ id: node.id, width: node.measured?.width ?? 300, height: node.measured?.height ?? 100 }));
    void layout(boxes, graph.edges).then(positions => {
      setNodes(current => current.map(node => ({ ...node, position: positions.get(node.id) ?? node.position })));
      setPlaced(true);
    });
  }, [initialized, placed, flow, graph, setNodes]);

  useEffect(() => {
    if (!placed) return;
    const node = focus ? flow.getNode(focus) : undefined;
    if (node?.type === 'question') {
      // A question is small; show it with the nodes that answer it.
      const nodes = [...neighbourhood(filterEdges(graph.edges, { minWeight, plainLines }), node.id)].map(id => ({ id }));
      void flow.fitView({ nodes, padding: 0.2, maxZoom: 1, duration: 300 });
    } else if (node) {
      const { width = 0, height = 0 } = node.measured ?? {};
      void flow.setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: 1, duration: 300 });
    } else {
      void flow.fitView({ padding: preview ? 0.04 : 0.1 });
    }
    // Centre when the focus changes, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, focus]);

  const visibleEdges = filterEdges(graph.edges, { minWeight, plainLines });
  const near = focus ? neighbourhood(visibleEdges, focus) : undefined;
  const edges = visibleEdges.map(edge => flowEdge(edge, !!near && !(edge.source === focus || edge.target === focus)));
  const shown = nodes.map(node => {
    const className = near && !near.has(node.id) ? 'dimmed' : undefined;
    return node.className === className ? node : { ...node, className };
  });

  return (
    <PlacedContext value={placed}>
    <EagerContext value={preview}>
    <ReactFlow
      nodes={shown}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onNodeClick={(_, node) => { if (node.id !== focus) onFocus(node.id); }}
      onPaneClick={() => { if (focus) onFocus(); }}
      nodesConnectable={false}
      elementsSelectable={false}
      minZoom={0.1}
      style={{ visibility: placed ? 'visible' : 'hidden' }}
      data-ready={preview && placed && drawn >= vizCount ? '' : undefined}
      proOptions={{ hideAttribution: false }}
    >
      <Background color="#e2e3da" gap={24} />
      {!bare && <>
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeColor={node => node.type === 'question' ? '#2a5c47' : '#cfd3c7'} />
      <Panel position="top-right" className="grid gap-1 rounded-lg border border-line bg-surface/95 p-2 text-xs shadow-sm">
        <strong className="text-sm">viz.theadoc</strong>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={plainLines} className="accent-accent" onChange={event => setPlainLines(event.target.checked)} />
          Lines without arrows
        </label>
        <label className="grid gap-0.5">
          <span>Links of weight {minWeight.toFixed(1)} or more</span>
          <input type="range" min={0} max={1} step={0.1} value={minWeight} onChange={event => setMinWeight(event.target.valueAsNumber)} />
        </label>
      </Panel>
      </>}
      {children}
    </ReactFlow>
    </EagerContext>
    </PlacedContext>
  );
}

/** How many frames have drawn their first picture or failed; counted only for a preview. */
function useDrawnFrames(enabled: boolean) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const seen = new Set<MessageEventSource>();
    const receive = (event: MessageEvent) => {
      if (!event.source || seen.has(event.source)) return;
      if (event.data?.type !== 'viz:ready' && event.data?.type !== 'viz:failed') return;
      seen.add(event.source);
      setCount(seen.size);
    };
    addEventListener('message', receive);
    return () => removeEventListener('message', receive);
  }, [enabled]);
  return count;
}
