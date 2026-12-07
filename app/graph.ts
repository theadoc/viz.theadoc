// The graph of questions and vizzes, and the links between them.
// Shared by the host and the build, so it stays free of DOM and Node APIs.
// See doc/graph.md.

import type { Params, Preset } from './params.ts';

export const directions = ['forward', 'back', 'both', 'none'] as const;
export type Direction = typeof directions[number];

/**
 * As written in a node's file. An arrow A → B reads "A leads to B": a question
 * to the vizzes that answer it and to its follow-up questions, a viz to what
 * builds on it. `forward`: this node → `to`; `back`: `to` → this node; `both`;
 * `none`: a plain line.
 */
export type Link = { to: string; direction?: Direction };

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
  id: string; source: string; target: string;
  arrows: 'forward' | 'both' | 'none';
};
export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

/** The edge a link declares, with `back` turned into a forward arrow from the other side. */
function edgeOf(from: string, { to, direction = 'forward' }: Link): GraphEdge {
  if (direction === 'forward' || direction === 'back') {
    const [source, target] = direction === 'forward' ? [from, to] : [to, from];
    return { id: `${source}->${target}`, source, target, arrows: 'forward' };
  }
  const [source, target] = [from, to].sort();
  return { id: `${source}--${target}`, source, target, arrows: direction };
}

/**
 * One edge per pair of nodes. Two links between the same pair, from either
 * file, merge: opposite arrows make `both`, and an arrow beats a plain line.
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
      if (known.arrows === 'forward' && edge.arrows === 'forward' && known.source !== edge.source) {
        edges.set(pair, edgeOf(known.source, { to: known.target, direction: 'both' }));
      } else if ((known.arrows === 'none' && edge.arrows !== 'none') || (known.arrows === 'forward' && edge.arrows === 'both')) {
        edges.set(pair, edge);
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

/** Hides plain lines unless `plainLines`. */
export function filterEdges(edges: GraphEdge[], { plainLines }: { plainLines: boolean }) {
  return plainLines ? edges : edges.filter(edge => edge.arrows !== 'none');
}

/** A node and the nodes one edge away from it. */
export function neighbourhood(edges: GraphEdge[], id: string) {
  return around(edges, [id]);
}

/** The given nodes and every node one edge away from any of them. */
export function around(edges: GraphEdge[], ids: Iterable<string>) {
  const near = new Set(ids);
  const from = new Set(near);
  for (const edge of edges) {
    if (from.has(edge.source)) near.add(edge.target);
    if (from.has(edge.target)) near.add(edge.source);
  }
  return near;
}

const leadsFrom = (edge: GraphEdge, id: string) =>
  edge.source === id ? edge.arrows !== 'none' : edge.target === id && edge.arrows === 'both';
const leadsTo = (edge: GraphEdge, id: string) =>
  edge.target === id ? edge.arrows !== 'none' : edge.source === id && edge.arrows === 'both';

/**
 * How a question's page shows the nodes around it. Its answers are the vizzes
 * it points to, or is joined to by a plain line; its prerequisites, the
 * questions and vizzes that point to it; its follow-ups, the questions it
 * points to. Each in the order the edges come.
 */
export function questionView(graph: Graph, id: string) {
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const answers: VizNode[] = [], prerequisites: GraphNode[] = [], followUps: QuestionNode[] = [];
  for (const edge of graph.edges) {
    if (edge.source !== id && edge.target !== id) continue;
    const other = byId.get(edge.source === id ? edge.target : edge.source);
    if (!other) continue;
    if (other.kind === 'viz' && (leadsFrom(edge, id) || edge.arrows === 'none')) answers.push(other);
    else if (other.kind === 'question' && leadsFrom(edge, id)) followUps.push(other);
    if (leadsTo(edge, id) && !answers.includes(other as VizNode)) prerequisites.push(other);
  }
  return { answers, prerequisites, followUps };
}

/**
 * What a question's graph shows: its answers and the nodes the reader opened,
 * in `full`, and the nodes one edge from any of those, in `near`. The question
 * itself is not in the graph; its page shows it above.
 */
export function questionScene(graph: Graph, id: string, opened: Iterable<string> = []) {
  const full = new Set([...questionView(graph, id).answers.map(node => node.id), ...opened]);
  full.delete(id);
  const near = around(graph.edges, full);
  near.delete(id);
  for (const node of full) near.delete(node);
  return { full, near };
}

/** The given nodes and the edges between them. */
export function subgraph(graph: Graph, ids: Iterable<string>): Graph {
  const keep = new Set(ids);
  return {
    nodes: graph.nodes.filter(node => keep.has(node.id)),
    edges: graph.edges.filter(edge => keep.has(edge.source) && keep.has(edge.target)),
  };
}
