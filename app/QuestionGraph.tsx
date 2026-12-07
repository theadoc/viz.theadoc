// The graph on a question's page: the question's answers at full size, and the
// nodes one edge from them small and faint. A click on a faint node opens it,
// with its own neighbours faint around it. With ?preview it is a still picture
// for the index page, without the toolbar.
import { Panel, ReactFlowProvider } from '@xyflow/react';
import { useEffect, useMemo, useState } from 'react';
import { Graph } from './Graph.tsx';
import { questionScene, subgraph, type Graph as GraphData, type VizNode } from './graph.ts';
import { createStore, OpenedContext, StoreContext } from './store.ts';

export function QuestionGraph({ id }: { id: string }) {
  const [graph, setGraph] = useState<GraphData>();
  useEffect(() => {
    void fetch('/graph.json').then(response => response.json()).then(setGraph);
  }, []);
  return graph ? <Scene graph={graph} id={id} /> : null;
}

function Scene({ graph, id }: { graph: GraphData; id: string }) {
  const store = useMemo(() => createStore(graph.nodes.filter((node): node is VizNode => node.kind === 'viz')), [graph]);
  const preview = useMemo(() => new URLSearchParams(location.search).has('preview'), []);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [showNear, setShowNear] = useState(true);
  const { full, near } = useMemo(() => questionScene(graph, id, opened), [graph, id, opened]);
  const shown = useMemo(() => subgraph(graph, showNear ? [...full, ...near] : full), [graph, full, near, showNear]);
  const [fit, setFit] = useState<{ ids?: string[] }>(() => ({ ids: [...full] }));

  const toggle = (node: string, open: boolean) => {
    const next = new Set(opened);
    if (open) next.add(node); else next.delete(node);
    setOpened(next);
    setFit({ ids: open ? [node] : [...questionScene(graph, id, next).full] });
  };
  const reset = () => {
    const answers = questionScene(graph, id).full;
    setOpened(new Set());
    setShowNear(true);
    setFit({ ids: [...answers] });
  };
  const opening = useMemo(() => ({ opened, close: (node: string) => toggle(node, false) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opened]);

  return (
    <StoreContext value={store}>
      <OpenedContext value={opening}>
        <ReactFlowProvider>
          <div className="absolute inset-0">
          <Graph graph={shown} near={showNear ? near : undefined} onOpen={node => toggle(node, true)} fit={fit} preview={preview} bare>
            {!preview && (
              <Panel position="top-right" className="flex items-center gap-3 rounded-lg border border-line bg-surface/95 px-3 py-2 text-xs shadow-sm">
                <label className="flex items-center gap-1.5" title="Show the nodes one link away, small and faint; click one to open it">
                  <input type="checkbox" checked={showNear} className="accent-accent" onChange={event => setShowNear(event.target.checked)} />
                  Nearby
                </label>
                <button type="button" onClick={reset} className="rounded border border-line px-2 py-1 hover:bg-tint">
                  Reset view
                </button>
              </Panel>
            )}
          </Graph>
          </div>
        </ReactFlowProvider>
      </OpenedContext>
    </StoreContext>
  );
}
