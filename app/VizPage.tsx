// One viz on its own page: #/v/<id>.
import { useEffect, useRef } from 'react';
import type { VizNode } from './graph.ts';
import { Header } from './nodes/VizNode.tsx';
import { ParamForm } from './ParamForm.tsx';
import { toQuery } from './params.ts';
import { replaceRoute, type Route } from './route.ts';
import { useStore, useValues } from './store.ts';
import { VizFrame } from './VizFrame.tsx';

export function VizPage({ viz, route }: { viz: VizNode; route: Route }) {
  const store = useStore();
  const values = useValues(viz.id);
  const applied = useRef(false);
  if (!applied.current) {
    applied.current = true;
    store.set(viz.id, Object.fromEntries(new URLSearchParams(route.query)));
  }
  useEffect(() => replaceRoute({ view: 'viz', id: viz.id, query: toQuery(viz.params, values) }), [viz, values]);
  const set = (patch: Record<string, unknown>) => store.set(viz.id, patch);
  return (
    <main className="viz-overlay">
      <div className="flex items-start gap-3">
        <a href={`#/n/${viz.id}`} className="rounded border border-line px-2 py-1 text-sm no-underline text-ink hover:bg-tint">← Graph</a>
        <div className="flex-1"><Header viz={viz} full={false} /></div>
      </div>
      <VizFrame viz={viz} values={values} onSet={set} />
      <ParamForm viz={viz} values={values} onChange={set} />
    </main>
  );
}
