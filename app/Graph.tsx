import {
  Background, Controls, MarkerType, MiniMap, Panel, ReactFlow, useNodesInitialized, useNodesState, useReactFlow,
  type Edge, type Node,
} from '@xyflow/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { filterEdges, linkTypes, neighbourhood, type Graph as GraphData, type GraphEdge, type LinkType } from './graph.ts';
import { layout } from './layout.ts';
import { QuestionNode, type QuestionFlowNode } from './nodes/QuestionNode.tsx';
import { VizNode, type VizFlowNode } from './nodes/VizNode.tsx';
import { toQuery } from './params.ts';
import { replaceRoute, type Route } from './route.ts';
import { PlacedContext, useStore } from './store.ts';

const nodeTypes = { viz: VizNode, question: QuestionNode };
type FlowNode = VizFlowNode | QuestionFlowNode;

const typeLabels: Record<LinkType, string> = { prerequisite: 'Prerequisite', 'see-also': 'See also' };

function flowNodes(graph: GraphData): FlowNode[] {
  return graph.nodes.map(node => node.kind === 'viz'
    ? { id: node.id, type: 'viz', position: { x: 0, y: 0 }, data: { viz: node }, dragHandle: '.drag-handle' }
    : { id: node.id, type: 'question', position: { x: 0, y: 0 }, data: { question: node }, dragHandle: '.drag-handle' });
}

function flowEdge(edge: GraphEdge, dimmed: boolean): Edge {
  const prerequisite = edge.type === 'prerequisite';
  return {
    id: edge.id, source: edge.source, target: edge.target,
    className: dimmed ? 'dimmed' : undefined,
    focusable: false,
    markerEnd: prerequisite ? { type: MarkerType.ArrowClosed, color: '#5a6155' } : undefined,
    style: {
      stroke: prerequisite ? '#5a6155' : '#2a5c47',
      strokeWidth: 1 + 2.5 * edge.weight,
      strokeDasharray: prerequisite ? undefined : '6 5',
      opacity: 0.35 + 0.65 * edge.weight,
    },
  };
}

export function Graph({ graph, route }: { graph: GraphData; route: Route }) {
  const store = useStore();
  const flow = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(useMemo(() => flowNodes(graph), [graph]));
  const initialized = useNodesInitialized();
  const [placed, setPlaced] = useState(false);
  const [types, setTypes] = useState<ReadonlySet<LinkType>>(() => new Set(linkTypes));
  const [minWeight, setMinWeight] = useState(0);
  const focus = route.view === 'graph' && graph.nodes.some(node => node.id === route.id) ? route.id : undefined;
  const applied = useRef<string>(undefined);

  // A route sets the focused node's values once; later edits update the route.
  useEffect(() => {
    if (!focus || !route.query || applied.current === location.hash) return;
    applied.current = location.hash;
    store.set(focus, Object.fromEntries(new URLSearchParams(route.query)));
  }, [focus, route.query, store]);

  useEffect(() => {
    const node = graph.nodes.find(node => node.id === focus);
    if (node?.kind !== 'viz') return;
    return store.subscribe(node.id, () => replaceRoute({ view: 'graph', id: node.id, query: toQuery(node.params, store.get(node.id)) }));
  }, [focus, graph, store]);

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
    const node = focus && flow.getNode(focus);
    if (node) {
      const { width = 0, height = 0 } = node.measured ?? {};
      void flow.setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom: 1, duration: 300 });
    } else {
      void flow.fitView({ padding: 0.1 });
    }
    // Centre when the focus changes, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placed, focus]);

  const visibleEdges = filterEdges(graph.edges, { types, minWeight });
  const near = focus ? neighbourhood(visibleEdges, focus) : undefined;
  const edges = visibleEdges.map(edge => flowEdge(edge, !!near && !(edge.source === focus || edge.target === focus)));
  const shown = nodes.map(node => {
    const className = near && !near.has(node.id) ? 'dimmed' : undefined;
    return node.className === className ? node : { ...node, className };
  });

  const select = (id?: string) => {
    if (!id) {
      location.hash = '#/';
      return;
    }
    const node = graph.nodes.find(node => node.id === id);
    const query = node?.kind === 'viz' ? toQuery(node.params, store.get(id)) : '';
    location.hash = `#/n/${id}${query ? `?${query}` : ''}`;
  };

  return (
    <PlacedContext value={placed}>
    <ReactFlow
      nodes={shown}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onNodeClick={(_, node) => { if (node.id !== focus) select(node.id); }}
      onPaneClick={() => { if (focus) select(); }}
      nodesConnectable={false}
      elementsSelectable={false}
      minZoom={0.1}
      style={{ visibility: placed ? 'visible' : 'hidden' }}
      proOptions={{ hideAttribution: false }}
    >
      <Background color="#e2e3da" gap={24} />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeColor={node => node.type === 'question' ? '#2a5c47' : '#cfd3c7'} />
      <Panel position="top-left" className="grid gap-1 rounded-lg border border-line bg-surface/95 p-2 text-xs shadow-sm">
        <strong className="text-sm">viz.theadoc</strong>
        {linkTypes.map(type => (
          <label key={type} className="flex items-center gap-1.5">
            <input
              type="checkbox" checked={types.has(type)} className="accent-accent"
              onChange={event => setTypes(current => {
                const next = new Set(current);
                if (event.target.checked) next.add(type); else next.delete(type);
                return next;
              })}
            />
            {typeLabels[type]}
          </label>
        ))}
        <label className="grid gap-0.5">
          <span>Links of weight {minWeight.toFixed(1)} or more</span>
          <input type="range" min={0} max={1} step={0.1} value={minWeight} onChange={event => setMinWeight(event.target.valueAsNumber)} />
        </label>
      </Panel>
    </ReactFlow>
    </PlacedContext>
  );
}
