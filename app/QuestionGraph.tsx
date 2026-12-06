// A question's page: its graph fills the window, with one button back to the index.
// With ?preview it is a still picture for the index page, without the button.
import { Panel, ReactFlowProvider } from '@xyflow/react';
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
        <Graph graph={graph} focus={focus} onFocus={setFocus} preview={preview} bare>
          {!preview && (
            <Panel position="top-left">
              <a
                href="/" aria-label="Back to the questions" title="Back to the questions"
                className="grid size-12 place-items-center rounded-full bg-accent text-xl text-white no-underline shadow-lg hover:brightness-110"
              >
                ←
              </a>
            </Panel>
          )}
        </Graph>
      </ReactFlowProvider>
    </StoreContext>
  );
}
