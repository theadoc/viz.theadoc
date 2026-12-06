// The live part of one viz's page, /v/<id>/: the frame and its form. The
// address keeps the values: /v/<id>/?a=1.
import { useEffect, useMemo, useRef } from 'react';
import type { VizNode } from './graph.ts';
import { ParamForm } from './ParamForm.tsx';
import { toQuery } from './params.ts';
import { createStore, StoreContext, useStore, useValues } from './store.ts';
import { VizFrame } from './VizFrame.tsx';

export function VizPage({ viz }: { viz: VizNode }) {
  const store = useMemo(() => createStore([viz]), [viz]);
  return <StoreContext value={store}><Live viz={viz} /></StoreContext>;
}

function Live({ viz }: { viz: VizNode }) {
  const store = useStore();
  const values = useValues(viz.id);
  const applied = useRef(false);
  if (!applied.current) {
    applied.current = true;
    store.set(viz.id, Object.fromEntries(new URLSearchParams(location.search)));
  }
  useEffect(() => {
    const query = toQuery(viz.params, values);
    const address = `${location.pathname}${query ? `?${query}` : ''}`;
    if (address !== location.pathname + location.search) history.replaceState(null, '', address);
  }, [viz, values]);
  const set = (patch: Record<string, unknown>) => store.set(viz.id, patch);
  return (
    <div className="viz-page">
      <VizFrame viz={viz} values={values} onSet={set} />
      <ParamForm viz={viz} values={values} onChange={set} />
    </div>
  );
}
