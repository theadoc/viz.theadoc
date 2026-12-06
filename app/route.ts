// Hash routes, so the site works from any static host:
//   #/n/<id>?a=1   the graph, centred on a node, with that node's values
//   #/v/<id>?a=1   one viz on its own page
import { useEffect, useState } from 'react';

export type Route = { view: 'graph' | 'viz'; id?: string; query: string };

export function parseRoute(hash: string): Route {
  const match = /^#\/([nv])\/([a-z0-9-]+)(?:\?(.*))?$/.exec(hash);
  if (!match) return { view: 'graph', query: '' };
  return { view: match[1] === 'v' ? 'viz' : 'graph', id: match[2], query: match[3] ?? '' };
}

export function routeHash({ view, id, query }: Route) {
  if (!id) return '#/';
  return `#/${view === 'viz' ? 'v' : 'n'}/${id}${query ? `?${query}` : ''}`;
}

/** Changes the address without adding a history entry or a hashchange. */
export function replaceRoute(route: Route) {
  const hash = routeHash(route);
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const changed = () => setRoute(parseRoute(location.hash));
    addEventListener('hashchange', changed);
    return () => removeEventListener('hashchange', changed);
  }, []);
  return route;
}
