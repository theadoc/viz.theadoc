// A question's graph: the question, its answers and everything they build on.
// With ?preview it fills the window as a still picture for the index page.
import { ReactFlowProvider } from '@xyflow/react';
import { useMemo, useState } from 'react';
import { Graph } from './Graph.tsx';
import type { Graph as GraphData, VizNode } from './graph.ts';
import { createStore, StoreContext } from './store.ts';

export function QuestionGraph({ graph }: { graph: GraphData }) {
  const store = useMemo(() => createStore(graph.nodes.filter((node): node is VizNode => node.kind === 'viz')), [graph]);
  const preview = useMemo(() => new URLSearchParams(location.search).has('preview'), []);
  const [focus, setFocus] = useState<string>();
  return (
    <StoreContext value={store}>
      <ReactFlowProvider>
        <div className={preview ? 'fixed inset-0 z-50 bg-paper' : 'h-full'}>
          <Graph graph={graph} focus={focus} onFocus={setFocus} preview={preview} />
        </div>
      </ReactFlowProvider>
    </StoreContext>
  );
}
