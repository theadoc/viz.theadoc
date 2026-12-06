import { ReactFlowProvider } from '@xyflow/react';
import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { Graph } from './Graph.tsx';
import type { Graph as GraphData, VizNode } from './graph.ts';
import { useRoute } from './route.ts';
import { createStore, StoreContext } from './store.ts';
import { VizPage } from './VizPage.tsx';
import './styles.css';

function App({ graph }: { graph: GraphData }) {
  const route = useRoute();
  const store = useMemo(() => createStore(graph.nodes.filter((node): node is VizNode => node.kind === 'viz')), [graph]);
  const viz = route.view === 'viz' ? graph.nodes.find(node => node.id === route.id && node.kind === 'viz') as VizNode | undefined : undefined;
  return (
    <StoreContext value={store}>
      {viz
        ? <VizPage key={viz.id} viz={viz} route={route} />
        : <ReactFlowProvider><div className="h-full"><Graph graph={graph} route={route} /></div></ReactFlowProvider>}
    </StoreContext>
  );
}

const response = await fetch('graph.json');
const graph = await response.json() as GraphData;
createRoot(document.getElementById('root')!).render(<StrictMode><App graph={graph} /></StrictMode>);
