// The whole graph on one canvas, at /map/. The address keeps the selected node
// and its values: #/n/<id>?a=1.
import { ReactFlowProvider } from '@xyflow/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Graph } from './Graph.tsx';
import type { Graph as GraphData, VizNode } from './graph.ts';
import { toQuery } from './params.ts';
import { replaceRoute, useRoute } from './route.ts';
import { createStore, StoreContext } from './store.ts';

export function MapApp() {
  const [graph, setGraph] = useState<GraphData>();
  useEffect(() => {
    void fetch('/graph.json').then(response => response.json()).then(setGraph);
  }, []);
  return graph ? <Map graph={graph} /> : null;
}

function Map({ graph }: { graph: GraphData }) {
  const route = useRoute();
  const store = useMemo(() => createStore(graph.nodes.filter((node): node is VizNode => node.kind === 'viz')), [graph]);
  const focus = graph.nodes.some(node => node.id === route.id) ? route.id : undefined;
  const applied = useRef<string>(undefined);

  // Old addresses of one viz's page now go to that page.
  useEffect(() => {
    if (route.view === 'viz' && route.id) location.replace(`/v/${route.id}/${route.query ? `?${route.query}` : ''}`);
  }, [route]);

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
    <StoreContext value={store}>
      <ReactFlowProvider>
        <div className="h-full"><Graph graph={graph} focus={focus} onFocus={select} /></div>
      </ReactFlowProvider>
    </StoreContext>
  );
}
