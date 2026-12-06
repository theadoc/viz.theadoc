// What the pages need from the graph, read at build time from public/graph.json,
// which scripts/build-vizzes.mjs writes before the pages are built.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reachable, subgraph, type Graph, type GraphNode, type QuestionNode, type VizNode } from '../app/graph.ts';

export function loadGraph(): Graph {
  return JSON.parse(readFileSync(join(process.cwd(), 'public/graph.json'), 'utf8'));
}

export const isViz = (node: GraphNode): node is VizNode => node.kind === 'viz';
export const isQuestion = (node: GraphNode): node is QuestionNode => node.kind === 'question';

/** Questions, alphabetically. */
export const questionsOf = (graph: Graph) =>
  graph.nodes.filter(isQuestion).sort((a, b) => a.title.localeCompare(b.title));

/** A question's graph, and its nodes nearest first. */
export function questionGraph(graph: Graph, id: string) {
  const distances = reachable(graph.edges, id);
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const nodes = [...distances.keys()].filter(other => other !== id).map(other => byId.get(other)!);
  return { graph: subgraph(graph, distances.keys()), vizzes: nodes.filter(isViz), questions: nodes.filter(isQuestion) };
}

/** The nodes one edge away from a viz, by how they connect, and the questions it helps answer. */
export function vizLinks(graph: Graph, id: string) {
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const buildsOn: GraphNode[] = [], neededBy: GraphNode[] = [], related: GraphNode[] = [];
  for (const edge of graph.edges) {
    if (edge.source !== id && edge.target !== id) continue;
    const other = byId.get(edge.source === id ? edge.target : edge.source)!;
    if (edge.arrows === 'none') related.push(other);
    else if (edge.arrows === 'both') { buildsOn.push(other); neededBy.push(other); }
    else (edge.source === id ? buildsOn : neededBy).push(other);
  }
  const answers = questionsOf(graph).filter(question => reachable(graph.edges, question.id).has(id));
  return { buildsOn: buildsOn.filter(isViz), neededBy: neededBy.filter(isViz), related: related.filter(isViz), answers };
}
