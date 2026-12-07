// The values of every viz's declared parameters. The host owns them: the form
// and the viz itself both change them here.
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { VizNode } from './graph.ts';
import { apply, defaults, same, type Values } from './params.ts';

export function createStore(vizzes: VizNode[]) {
  const byId = new Map(vizzes.map(viz => [viz.id, viz]));
  const values = new Map(vizzes.map(viz => [viz.id, defaults(viz.params)]));
  const listeners = new Map<string, Set<() => void>>();
  return {
    get: (id: string): Values => values.get(id) ?? {},
    /** Applies the valid entries of `patch`, from a form, a frame or a URL. */
    set(id: string, patch: Record<string, unknown>) {
      const viz = byId.get(id);
      const current = values.get(id);
      if (!viz || !current) return;
      const next = apply(viz.params, current, patch);
      if (same(next, current)) return;
      values.set(id, next);
      for (const listener of listeners.get(id) ?? []) listener();
    },
    subscribe(id: string, listener: () => void) {
      if (!listeners.has(id)) listeners.set(id, new Set());
      listeners.get(id)!.add(listener);
      return () => { listeners.get(id)!.delete(listener); };
    },
  };
}
export type Store = ReturnType<typeof createStore>;

export const StoreContext = createContext<Store | null>(null);

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore outside StoreContext');
  return store;
}

export function useValues(id: string) {
  const store = useStore();
  return useSyncExternalStore(listener => store.subscribe(id, listener), () => store.get(id));
}

/** False while the graph is laid out; frames wait for it before deciding what is on screen. */
export const PlacedContext = createContext(true);

/** True where every frame should load at once instead of when it scrolls into view. */
export const EagerContext = createContext(false);

/** On a question's page, the nodes the reader opened from the faint ones around the answers, and how to close one. */
export const OpenedContext = createContext<{ opened: ReadonlySet<string>; close: (id: string) => void }>({
  opened: new Set(), close: () => {},
});
