// The graph of questions and vizzes, and the weighted links between them.
// Shared by the host and the build, so it stays free of DOM and Node APIs.
// See doc/graph.md.

import type { Params, Preset } from './params.ts';

export const directions = ['forward', 'back', 'both', 'none'] as const;
export type Direction = typeof directions[number];

/**
 * As written in a node's file. An arrow A → B reads "A builds on B".
 * `forward`: this node → `to`; `back`: `to` → this node; `both`; `none`: a plain line.
 */
export type Link = { to: string; weight?: number; direction?: Direction };

export type VizNode = {
  kind: 'viz'; id: string; title: string; insight: string; tags: string[];
  params: Params; presets: Preset[]; links: Link[];
};
export type QuestionNode = { kind: 'question'; id: string; title: string; tags: string[]; links: Link[] };
export type GraphNode = VizNode | QuestionNode;

/**
 * One line between two nodes: an arrow from `source` to `target` (`forward`),
 * arrows at both ends (`both`), or none (`none`).
 */
export type GraphEdge = {
  id: string; source: string; target: string; weight: number;
  arrows: 'forward' | 'both' | 'none';
};
export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

/** The edge a link declares, with `back` turned into a forward arrow from the other side. */
function edgeOf(from: string, { to, weight = 1, direction = 'forward' }: Link): GraphEdge {
  if (direction === 'forward' || direction === 'back') {
    const [source, target] = direction === 'forward' ? [from, to] : [to, from];
    return { id: `${source}->${target}`, source, target, weight, arrows: 'forward' };
  }
  const [source, target] = [from, to].sort();
  return { id: `${source}--${target}`, source, target, weight, arrows: direction };
}

/**
 * One edge per pair of nodes. Two links between the same pair, from either
 * file, merge: opposite arrows make `both`, an arrow beats a plain line, and
 * the larger weight wins.
 */
export function edgesOf(nodes: GraphNode[]): GraphEdge[] {
  const edges = new Map<string, GraphEdge>();
  for (const node of nodes) {
    for (const link of node.links) {
      const edge = edgeOf(node.id, link);
      const pair = [edge.source, edge.target].sort().join('|');
      const known = edges.get(pair);
      if (!known) {
        edges.set(pair, edge);
        continue;
      }
      const weight = Math.max(known.weight, edge.weight);
      if (known.arrows === 'forward' && edge.arrows === 'forward' && known.source !== edge.source) {
        edges.set(pair, { ...edgeOf(known.source, { to: known.target, direction: 'both' }), weight });
      } else if (known.arrows === 'none' && edge.arrows !== 'none') {
        edges.set(pair, { ...edge, weight });
      } else if (known.arrows === 'forward' && edge.arrows === 'both') {
        edges.set(pair, { ...edge, weight });
      } else {
        edges.set(pair, { ...known, weight });
      }
    }
  }
  return [...edges.values()];
}

/** What is wrong with the links, as readable sentences. */
export function problems(nodes: GraphNode[]): string[] {
  const found: string[] = [];
  const ids = new Set<string>();
  for (const node of nodes) {
    if (ids.has(node.id)) found.push(`${node.id}: two nodes have this id.`);
    ids.add(node.id);
  }
  for (const node of nodes) {
    const seen = new Set<string>();
    for (const link of node.links) {
      if (!ids.has(link.to)) found.push(`${node.id}: links to unknown node ${link.to}.`);
      if (link.to === node.id) found.push(`${node.id}: links to itself.`);
      if (seen.has(link.to)) found.push(`${node.id}: links to ${link.to} twice.`);
      seen.add(link.to);
    }
  }
  return found;
}

export type EdgeFilter = { minWeight: number; plainLines: boolean };

export function filterEdges(edges: GraphEdge[], { minWeight, plainLines }: EdgeFilter) {
  return edges.filter(edge => edge.weight >= minWeight && (plainLines || edge.arrows !== 'none'));
}

/** A node and the nodes one edge away from it. */
export function neighbourhood(edges: GraphEdge[], id: string) {
  const near = new Set([id]);
  for (const edge of edges) {
    if (edge.source === id) near.add(edge.target);
    if (edge.target === id) near.add(edge.source);
  }
  return near;
}

/**
 * The nodes reachable from `id` by following arrows: along one-way arrows and
 * either way along two-way ones, not along plain lines. From a question, these
 * are its answers and everything they build on. Each node comes with its
 * distance from `id`, nearest first; `id` itself is at 0.
 */
export function reachable(edges: GraphEdge[], id: string): Map<string, number> {
  const next = new Map<string, string[]>();
  const add = (from: string, to: string) => next.set(from, [...next.get(from) ?? [], to]);
  for (const edge of edges) {
    if (edge.arrows === 'none') continue;
    add(edge.source, edge.target);
    if (edge.arrows === 'both') add(edge.target, edge.source);
  }
  const found = new Map([[id, 0]]);
  const queue = [id];
  for (const current of queue) {
    for (const target of next.get(current) ?? []) {
      if (found.has(target)) continue;
      found.set(target, found.get(current)! + 1);
      queue.push(target);
    }
  }
  return found;
}

/** The given nodes and the edges between them. */
export function subgraph(graph: Graph, ids: Iterable<string>): Graph {
  const keep = new Set(ids);
  return {
    nodes: graph.nodes.filter(node => keep.has(node.id)),
    edges: graph.edges.filter(edge => keep.has(edge.source) && keep.has(edge.target)),
  };
}
