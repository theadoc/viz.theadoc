import { expect, test } from 'vitest';
import { edgesOf, filterEdges, neighbourhood, problems, reachable, subgraph, type GraphNode } from './graph.ts';

const question = (id: string, links: GraphNode['links'] = []): GraphNode => ({ kind: 'question', id, title: `${id}?`, tags: [], links });

test('an arrow points forward by default, and back turns it around', () => {
  expect(edgesOf([question('a', [{ to: 'b' }]), question('b')]))
    .toEqual([{ id: 'a->b', source: 'a', target: 'b', weight: 1, arrows: 'forward' }]);
  expect(edgesOf([question('a', [{ to: 'b', direction: 'back', weight: 0.4 }]), question('b')]))
    .toEqual([{ id: 'b->a', source: 'b', target: 'a', weight: 0.4, arrows: 'forward' }]);
});

test('links between the same pair merge into one edge', () => {
  const opposite = edgesOf([question('a', [{ to: 'b', weight: 0.3 }]), question('b', [{ to: 'a', weight: 0.8 }])]);
  expect(opposite).toEqual([{ id: 'a--b', source: 'a', target: 'b', weight: 0.8, arrows: 'both' }]);
  const same = edgesOf([question('a', [{ to: 'b' }]), question('b', [{ to: 'a', direction: 'back', weight: 0.5 }])]);
  expect(same).toEqual([{ id: 'a->b', source: 'a', target: 'b', weight: 1, arrows: 'forward' }]);
  const line = edgesOf([question('a', [{ to: 'b', direction: 'none' }]), question('b', [{ to: 'a', weight: 0.2 }])]);
  expect(line).toEqual([{ id: 'b->a', source: 'b', target: 'a', weight: 1, arrows: 'forward' }]);
});

test('problems finds unknown targets, self links and duplicates, and allows cycles', () => {
  expect(problems([question('a', [{ to: 'x' }])])).toEqual(['a: links to unknown node x.']);
  expect(problems([question('a', [{ to: 'a' }])])).toContain('a: links to itself.');
  expect(problems([question('a', [{ to: 'b' }, { to: 'b', direction: 'none' }]), question('b')]))
    .toEqual(['a: links to b twice.']);
  expect(problems([question('a', [{ to: 'b' }]), question('b', [{ to: 'c' }]), question('c', [{ to: 'a' }])])).toEqual([]);
});

test('filters and neighbourhoods', () => {
  const edges = edgesOf([
    question('a', [{ to: 'b', weight: 0.9 }, { to: 'c', direction: 'none', weight: 0.2 }]),
    question('b'), question('c'), question('d'),
  ]);
  expect(filterEdges(edges, { minWeight: 0.5, plainLines: true })).toHaveLength(1);
  expect(filterEdges(edges, { minWeight: 0, plainLines: false })).toHaveLength(1);
  expect([...neighbourhood(edges, 'a')].sort()).toEqual(['a', 'b', 'c']);
});

test('reachable follows arrows, both ways along two-way ones, not along plain lines', () => {
  const nodes = [
    question('q', [{ to: 'a' }, { to: 'x', direction: 'none' }]),
    question('a', [{ to: 'b' }, { to: 'c', direction: 'both' }]),
    question('b', [{ to: 'q' }]),
    question('c'), question('x'), question('up', [{ to: 'q' }]),
  ];
  const edges = edgesOf(nodes);
  expect([...reachable(edges, 'q')]).toEqual([['q', 0], ['a', 1], ['b', 2], ['c', 2]]);
  expect([...reachable(edges, 'c')].map(([id]) => id)).toEqual(['c', 'a', 'b', 'q']);
  const sub = subgraph({ nodes, edges }, reachable(edges, 'q').keys());
  expect(sub.nodes.map(node => node.id)).toEqual(['q', 'a', 'b', 'c']);
  expect(sub.edges.map(edge => edge.id).sort()).toEqual(['a--c', 'a->b', 'b->q', 'q->a']);
});
