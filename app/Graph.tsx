import {
  Background, Controls, MarkerType, MiniMap, Panel, ReactFlow, useNodesState, useReactFlow,
  type Edge,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { filterEdges, neighbourhood, type Graph as GraphData, type GraphEdge } from './graph.ts';
import { layout } from './layout.ts';
import { QuestionNode, type QuestionFlowNode } from './nodes/QuestionNode.tsx';
import { VizNode, type VizFlowNode } from './nodes/VizNode.tsx';
import { EagerContext, PlacedContext } from './store.ts';

const nodeTypes = { viz: VizNode, question: QuestionNode };
type FlowNode = VizFlowNode | QuestionFlowNode;

function flowNode(node: GraphData['nodes'][number]): FlowNode {
  return node.kind === 'viz'
    ? { id: node.id, type: 'viz', position: { x: 0, y: 0 }, data: { viz: node }, dragHandle: '.drag-handle' }
    : { id: node.id, type: 'question', position: { x: 0, y: 0 }, data: { question: node }, dragHandle: '.drag-handle' };
}

const arrow = { type: MarkerType.ArrowClosed, color: '#5a6155' };

function flowEdge(edge: GraphEdge, dimmed: boolean): Edge {
  return {
    id: edge.id, source: edge.source, target: edge.target,
    className: dimmed ? 'dimmed' : undefined,
    focusable: false,
    markerEnd: edge.arrows !== 'none' ? arrow : undefined,
    markerStart: edge.arrows === 'both' ? arrow : undefined,
    style: { stroke: '#5a6155', strokeWidth: 2, strokeDasharray: edge.arrows === 'none' ? '6 5' : undefined },
  };
}

type Props = {
  graph: GraphData;
  /** The selected node: centred, with everything outside its neighbourhood dimmed. */
  focus?: string;
  onFocus?: (id?: string) => void;
  /** Nodes drawn at half size and faint, for context. A click on one calls `onOpen`. */
  near?: ReadonlySet<string>;
  onOpen?: (id: string) => void;
  /** Nodes to fit in view after each layout; all of them if unset. A new value lays the graph out again. */
  fit?: { ids?: string[] };
  /** A still picture for a preview: every frame loads, no controls, and `data-ready` once all have drawn. */
  preview?: boolean;
  /** No controls, minimap or settings: only the graph and `children`. */
  bare?: boolean;
  children?: ReactNode;
};

export function Graph({ graph, focus: wanted, onFocus, near, onOpen, fit, preview = false, bare = preview, children }: Props) {
  const flow = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [laidOut, setLaidOut] = useState(0);
  const [plainLines, setPlainLines] = useState(true);
  const focus = graph.nodes.some(node => node.id === wanted) ? wanted : undefined;
  const drawn = useDrawnFrames(preview);
  const vizCount = graph.nodes.filter(node => node.kind === 'viz').length;

  // Keep the nodes in step with the graph; nodes already placed keep their place.
  useEffect(() => {
    setNodes(current => {
      const known = new Map(current.map(node => [node.id, node]));
      return graph.nodes.map(node => known.get(node.id) ?? flowNode(node));
    });
  }, [graph, setNodes]);

  // Lay the nodes out again whenever the nodes, their sizes or `fit` change,
  // once React Flow has measured them.
  const shape = useMemo(
    () => graph.nodes.map(node => `${node.id}${near?.has(node.id) ? '-' : '+'}`).join(' '),
    [graph, near],
  );
  const done = useRef<{ shape: string; fit?: Props['fit'] }>(undefined);
  const measured = nodes.length === graph.nodes.length && nodes.every(node => node.measured?.width);
  useEffect(() => {
    if (!measured || (done.current?.shape === shape && done.current.fit === fit)) return;
    let cancelled = false;
    // Two frames, so a node that changed size has been measured again.
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => {
      const boxes = flow.getNodes().map(node => ({ id: node.id, width: node.measured?.width ?? 300, height: node.measured?.height ?? 100 }));
      void layout(boxes, graph.edges).then(positions => {
        if (cancelled) return;
        done.current = { shape, fit };
        setNodes(current => current.map(node => ({ ...node, position: positions.get(node.id) ?? node.position })));
        setLaidOut(count => count + 1);
      });
    }));
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [measured, shape, fit, flow, graph, setNodes]);

  useEffect(() => {
    if (!laidOut) return;
    const node = focus ? flow.getNode(focus) : undefined;
    const duration = laidOut > 1 ? 300 : 0;
    if (node?.type === 'question') {
      // A question is small; show it with its neighbours.
      const nodes = [...neighbourhood(filterEdges(graph.edges, { plainLines }), node.id)].map(id => ({ id }));
      void flow.fitView({ nodes, padding: 0.2, maxZoom: 1, duration });
    } else if (node) {
      const { width = 0, height = 0 } = node.measured ?? {};
      void flow.setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: 1, duration });
    } else {
      void flow.fitView({ nodes: fit?.ids?.map(id => ({ id })), padding: preview ? 0.04 : 0.1, maxZoom: 1, duration });
    }
    // Centre after a layout and when the focus changes, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laidOut, focus]);

  const visibleEdges = filterEdges(graph.edges, { plainLines });
  const close = focus ? neighbourhood(visibleEdges, focus) : undefined;
  const faint = (id: string) => !!near?.has(id) || (!!close && !close.has(id));
  const edges = visibleEdges.map(edge => flowEdge(
    edge,
    !!near?.has(edge.source) || !!near?.has(edge.target) || (!!focus && edge.source !== focus && edge.target !== focus),
  ));
  const shown = nodes.map(node => {
    const className = near?.has(node.id) ? 'near' : faint(node.id) ? 'dimmed' : undefined;
    return node.className === className ? node : { ...node, className, zIndex: className === 'near' ? -1 : 0 };
  });

  return (
    <PlacedContext value={laidOut > 0}>
    <EagerContext value={preview}>
    <ReactFlow
      nodes={shown}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onNodeClick={(_, node) => {
        if (near?.has(node.id)) onOpen?.(node.id);
        else if (node.id !== focus) onFocus?.(node.id);
      }}
      onPaneClick={() => { if (focus) onFocus?.(); }}
      nodesConnectable={false}
      elementsSelectable={false}
      minZoom={0.1}
      style={{ visibility: laidOut ? 'visible' : 'hidden' }}
      data-ready={preview && laidOut && drawn >= vizCount ? '' : undefined}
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
