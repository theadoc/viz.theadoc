// What the pages need from the graph, read at build time from public/graph.json,
// which scripts/build-vizzes.mjs writes before the pages are built.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Graph, type GraphNode, type QuestionNode, type VizNode } from '../app/graph.ts';

export function loadGraph(): Graph {
  return JSON.parse(readFileSync(join(process.cwd(), 'public/graph.json'), 'utf8'));
}

export const isViz = (node: GraphNode): node is VizNode => node.kind === 'viz';
export const isQuestion = (node: GraphNode): node is QuestionNode => node.kind === 'question';

/** Questions, alphabetically. */
export const questionsOf = (graph: Graph) =>
  graph.nodes.filter(isQuestion).sort((a, b) => a.title.localeCompare(b.title));

/**
 * The nodes one edge away from a viz, by how they connect: what leads to it,
 * what it leads to, plain lines, and the questions it answers.
 */
export function vizLinks(graph: Graph, id: string) {
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const buildsOn: GraphNode[] = [], leadsTo: GraphNode[] = [], related: GraphNode[] = [];
  for (const edge of graph.edges) {
    if (edge.source !== id && edge.target !== id) continue;
    const other = byId.get(edge.source === id ? edge.target : edge.source)!;
    if (edge.arrows === 'none') related.push(other);
    else if (edge.arrows === 'both') { buildsOn.push(other); leadsTo.push(other); }
    else (edge.target === id ? buildsOn : leadsTo).push(other);
  }
  const answers = [...buildsOn, ...related].filter(isQuestion);
  return { buildsOn: buildsOn.filter(isViz), leadsTo: leadsTo.filter(isViz), related: related.filter(isViz), answers };
}
