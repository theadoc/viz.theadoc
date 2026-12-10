// The live part of one viz's page, /v/<id>/: the frame and its form. The
// address keeps the values: /v/<id>/?a=1. The drafts viewer shows drafts with it
// too, from their own frame and without the address.
import { useEffect, useMemo, useRef } from 'react';
import type { VizNode } from './graph.ts';
import { ParamForm } from './ParamForm.tsx';
import { toQuery, type Values } from './params.ts';
import { createStore, StoreContext, useStore, useValues } from './store.ts';
import { VizFrame } from './VizFrame.tsx';

type Props = {
  viz: VizNode;
  /** The built frame, for a draft; `/frames/<id>.html` by default. */
  frameSrc?: string;
  /** Keep the values in the address. Off when a page shows more than one viz. */
  syncAddress?: boolean;
  /** Values to start from in place of the defaults. */
  initial?: Values;
  /** Show a link to the viz's own page with the current values. */
  openAlone?: boolean;
};

export function VizPage({ viz, frameSrc, syncAddress = true, initial, openAlone = false }: Props) {
  const store = useMemo(() => {
    const created = createStore([viz]);
    if (initial) created.set(viz.id, initial);
    return created;
  }, [viz, initial]);
  return (
    <StoreContext value={store}>
      <Live viz={viz} frameSrc={frameSrc} syncAddress={syncAddress} openAlone={openAlone} />
    </StoreContext>
  );
}

function Live({ viz, frameSrc, syncAddress, openAlone }: Required<Pick<Props, 'viz' | 'syncAddress' | 'openAlone'>> & Pick<Props, 'frameSrc'>) {
  const store = useStore();
  const values = useValues(viz.id);
  const applied = useRef(false);
  if (!applied.current && syncAddress) {
    applied.current = true;
    store.set(viz.id, Object.fromEntries(new URLSearchParams(location.search)));
  }
  useEffect(() => {
    if (!syncAddress) return;
    const query = toQuery(viz.params, values);
    const address = `${location.pathname}${query ? `?${query}` : ''}`;
    if (address !== location.pathname + location.search) history.replaceState(null, '', address);
  }, [viz, values, syncAddress]);
  const set = (patch: Record<string, unknown>) => store.set(viz.id, patch);
  return (
    <div className="viz-page">
      <VizFrame viz={viz} values={values} onSet={set} frameSrc={frameSrc} />
      <ParamForm viz={viz} values={values} onChange={set} />
      {openAlone && (
        <a className="text-sm text-accent" href={`/v/${viz.id}/${toQuery(viz.params, values) ? `?${toQuery(viz.params, values)}` : ''}`}>
          Open alone
        </a>
      )}
    </div>
  );
}
