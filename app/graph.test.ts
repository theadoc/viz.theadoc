import { expect, test } from 'vitest';
import { around, edgesOf, filterEdges, neighbourhood, problems, questionScene, questionSteps, questionView, subgraph, type GraphNode } from './graph.ts';

const question = (id: string, links: GraphNode['links'] = []): GraphNode => ({ kind: 'question', id, title: `${id}?`, tags: [], links });
const viz = (id: string, links: GraphNode['links'] = []): GraphNode => ({
  kind: 'viz', id, title: id, insight: `${id}.`, tags: [], params: {}, presets: [], links,
});

test('an arrow points forward by default, and back turns it around', () => {
  expect(edgesOf([question('a', [{ to: 'b' }]), question('b')]))
    .toEqual([{ id: 'a->b', source: 'a', target: 'b', arrows: 'forward' }]);
  expect(edgesOf([question('a', [{ to: 'b', direction: 'back' }]), question('b')]))
    .toEqual([{ id: 'b->a', source: 'b', target: 'a', arrows: 'forward' }]);
});

test('links between the same pair merge into one edge', () => {
  const opposite = edgesOf([question('a', [{ to: 'b' }]), question('b', [{ to: 'a' }])]);
  expect(opposite).toEqual([{ id: 'a--b', source: 'a', target: 'b', arrows: 'both' }]);
  const same = edgesOf([question('a', [{ to: 'b' }]), question('b', [{ to: 'a', direction: 'back' }])]);
  expect(same).toEqual([{ id: 'a->b', source: 'a', target: 'b', arrows: 'forward' }]);
  const line = edgesOf([question('a', [{ to: 'b', direction: 'none' }]), question('b', [{ to: 'a' }])]);
  expect(line).toEqual([{ id: 'b->a', source: 'b', target: 'a', arrows: 'forward' }]);
});

test('problems finds unknown targets, self links and duplicates, and allows cycles', () => {
  expect(problems([question('a', [{ to: 'x' }])])).toEqual(['a: links to unknown node x.']);
  expect(problems([question('a', [{ to: 'a' }])])).toContain('a: links to itself.');
  expect(problems([question('a', [{ to: 'b' }, { to: 'b', direction: 'none' }]), question('b')]))
    .toEqual(['a: links to b twice.']);
  expect(problems([question('a', [{ to: 'b' }]), question('b', [{ to: 'c' }]), question('c', [{ to: 'a' }])])).toEqual([]);
});

test('filters and neighbourhoods', () => {
  const edges = edgesOf([question('a', [{ to: 'b' }, { to: 'c', direction: 'none' }]), question('b'), question('c'), question('d', [{ to: 'b' }])]);
  expect(filterEdges(edges, { plainLines: false })).toHaveLength(2);
  expect([...neighbourhood(edges, 'a')].sort()).toEqual(['a', 'b', 'c']);
  expect([...around(edges, ['c', 'd'])].sort()).toEqual(['a', 'b', 'c', 'd']);
});

test('a question leads to its answers and follow-ups, and is led to by its prerequisites', () => {
  const nodes = [
    question('q', [{ to: 'a' }, { to: 'r', direction: 'none' }, { to: 'next' }]),
    question('before', [{ to: 'q' }]),
    viz('basis', [{ to: 'q' }, { to: 'a' }]),
    viz('a', [{ to: 'deeper' }]), viz('r'), viz('deeper'), viz('far', [{ to: 'deeper' }]), question('next'),
  ];
  const graph = { nodes, edges: edgesOf(nodes) };
  const view = questionView(graph, 'q');
  expect(view.answers.map(node => node.id)).toEqual(['a', 'r']);
  expect(view.prerequisites.map(node => node.id)).toEqual(['before', 'basis']);
  expect(view.followUps.map(node => node.id)).toEqual(['next']);

  const scene = questionScene(graph, 'q');
  expect([...scene.full].sort()).toEqual(['a', 'r']);
  expect([...scene.near].sort()).toEqual(['basis', 'deeper']);
  const opened = questionScene(graph, 'q', ['deeper']);
  expect([...opened.near].sort()).toEqual(['basis', 'far']);

  const sub = subgraph(graph, ['q', 'a', 'basis']);
  expect(sub.edges.map(edge => edge.id).sort()).toEqual(['basis->a', 'basis->q', 'q->a']);
});

const told = (id: string, steps: { viz: string; params?: Record<string, unknown> }[], links: GraphNode['links'] = []): GraphNode =>
  ({ kind: 'question', id, title: `${id}?`, tags: [], links, steps });
const knob = (id: string): GraphNode => ({
  kind: 'viz', id, title: id, insight: `${id}.`, tags: [], presets: [], links: [],
  params: { t: { type: 'number', label: 't', min: 0, max: 1, step: 0.5, default: 0.5 } },
});

test('steps are links from the question, and their order makes no edges', () => {
  const nodes = [told('q', [{ viz: 'a' }, { viz: 'b' }, { viz: 'a' }]), viz('a'), viz('b')];
  expect(edgesOf(nodes).map(edge => edge.id)).toEqual(['q->a', 'q->b']);
  expect(problems(nodes)).toEqual([]);
});

test('problems finds steps to unknown nodes or questions, redundant links and bad values', () => {
  expect(problems([told('q', [{ viz: 'x' }, { viz: 'p' }]), question('p')]))
    .toEqual(['q: step 1 shows unknown viz x.', 'q: step 2 shows p, which is not a viz.']);
  expect(problems([told('q', [{ viz: 'a' }, { viz: 'b' }], [{ to: 'a' }]), viz('a'), viz('b')]))
    .toEqual(['q: step 1 shows a, which links already name; drop the link.']);
  expect(problems([told('q', [{ viz: 'k', params: { t: 1, u: 1 } }, { viz: 'k', params: { t: 0.3 } }]), knob('k')]))
    .toEqual(['q: step 1: k has no parameter u.', "q: step 2: 0.3 is not a valid value of k's t."]);
});

test('questionSteps gives each step its viz and starting values', () => {
  const nodes = [told('q', [{ viz: 'k', params: { t: 1 } }, { viz: 'k' }]), knob('k')];
  const steps = questionSteps({ nodes, edges: edgesOf(nodes) }, 'q');
  expect(steps.map(step => [step.viz.id, step.values])).toEqual([['k', { t: 1 }], ['k', { t: 0.5 }]]);
});
