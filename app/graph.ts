// The graph of questions and vizzes, and the edges declared between them.
// Shared by the host and the build, so it stays free of DOM and Node APIs.
// See doc/graph.md.

import type { Params, Preset } from './params.ts';

export const linkTypes = ['prerequisite', 'see-also'] as const;
export type LinkType = typeof linkTypes[number];

/** As written in a node's file. For `prerequisite`, `to` is a prerequisite of the node. */
export type Link = { to: string; type: LinkType; weight?: number };

export type VizNode = {
  kind: 'viz'; id: string; title: string; insight: string; tags: string[];
  params: Params; presets: Preset[]; links: Link[];
};
export type QuestionNode = { kind: 'question'; id: string; title: string; tags: string[]; links: Link[] };
export type GraphNode = VizNode | QuestionNode;

/** For `prerequisite`, `source` is the prerequisite and `target` builds on it. */
export type GraphEdge = { id: string; source: string; target: string; type: LinkType; weight: number };
export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

/**
 * One edge per declared link. A see-also pair is one edge whichever side
 * declares it; declared from both sides, it keeps the larger weight.
 */
export function edgesOf(nodes: GraphNode[]): GraphEdge[] {
  const edges = new Map<string, GraphEdge>();
  for (const node of nodes) {
    for (const { to, type, weight = 1 } of node.links) {
      const [source, target] = type === 'prerequisite' ? [to, node.id] : [node.id, to].sort();
      const id = `${type}:${source}:${target}`;
      const known = edges.get(id);
      if (!known || known.weight < weight) edges.set(id, { id, source, target, type, weight });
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
      const key = `${link.type}:${link.to}`;
      if (seen.has(key)) found.push(`${node.id}: declares the ${link.type} link to ${link.to} twice.`);
      seen.add(key);
    }
  }
  const cycle = prerequisiteCycle(edgesOf(nodes.map(node => ({
    ...node, links: node.links.filter(link => ids.has(link.to)),
  }))));
  if (cycle) found.push(`Prerequisites form a cycle: ${cycle.join(' → ')}.`);
  return found;
}

/** One cycle among the prerequisite edges, as node ids from first to first again. */
export function prerequisiteCycle(edges: GraphEdge[]): string[] | undefined {
  const next = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.type === 'prerequisite') next.set(edge.source, [...next.get(edge.source) ?? [], edge.target]);
  }
  const state = new Map<string, 'open' | 'done'>();
  const path: string[] = [];
  const visit = (id: string): string[] | undefined => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'open') return [...path.slice(path.indexOf(id)), id];
    state.set(id, 'open');
    path.push(id);
    for (const target of next.get(id) ?? []) {
      const cycle = visit(target);
      if (cycle) return cycle;
    }
    path.pop();
    state.set(id, 'done');
  };
  for (const id of next.keys()) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
}

export type EdgeFilter = { types: ReadonlySet<LinkType>; minWeight: number };

export function filterEdges(edges: GraphEdge[], { types, minWeight }: EdgeFilter) {
  return edges.filter(edge => types.has(edge.type) && edge.weight >= minWeight);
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
