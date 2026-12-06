// The live part of one viz's page, /v/<id>/: the frame and its form. The
// address keeps the values: /v/<id>/?a=1. The drafts viewer shows drafts with it
// too, from their own frame and without the address.
import { useEffect, useMemo, useRef } from 'react';
import type { VizNode } from './graph.ts';
import { ParamForm } from './ParamForm.tsx';
import { toQuery } from './params.ts';
import { createStore, StoreContext, useStore, useValues } from './store.ts';
import { VizFrame } from './VizFrame.tsx';

type Props = {
  viz: VizNode;
  /** The built frame, for a draft; `/frames/<id>.html` by default. */
  frameSrc?: string;
  /** Keep the values in the address. Off when a page shows more than one viz. */
  syncAddress?: boolean;
};

export function VizPage({ viz, frameSrc, syncAddress = true }: Props) {
  const store = useMemo(() => createStore([viz]), [viz]);
  return <StoreContext value={store}><Live viz={viz} frameSrc={frameSrc} syncAddress={syncAddress} /></StoreContext>;
}

function Live({ viz, frameSrc, syncAddress }: Required<Pick<Props, 'viz' | 'syncAddress'>> & Pick<Props, 'frameSrc'>) {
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
    </div>
  );
}
