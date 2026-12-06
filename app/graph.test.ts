import { expect, test } from 'vitest';
import { edgesOf, filterEdges, neighbourhood, problems, type GraphNode } from './graph.ts';

const question = (id: string, links: GraphNode['links'] = []): GraphNode => ({ kind: 'question', id, title: `${id}?`, tags: [], links });

test('a prerequisite points from the prerequisite to what builds on it', () => {
  expect(edgesOf([question('a', [{ to: 'b', type: 'prerequisite' }]), question('b')]))
    .toEqual([{ id: 'prerequisite:b:a', source: 'b', target: 'a', type: 'prerequisite', weight: 1 }]);
});

test('a see-also pair is one edge with the larger weight', () => {
  const edges = edgesOf([
    question('a', [{ to: 'b', type: 'see-also', weight: 0.3 }]),
    question('b', [{ to: 'a', type: 'see-also', weight: 0.8 }]),
  ]);
  expect(edges).toEqual([{ id: 'see-also:a:b', source: 'a', target: 'b', type: 'see-also', weight: 0.8 }]);
});

test('problems finds unknown targets, self links, duplicates and cycles', () => {
  expect(problems([question('a', [{ to: 'x', type: 'see-also' }])])).toEqual(['a: links to unknown node x.']);
  expect(problems([question('a', [{ to: 'a', type: 'see-also' }])])).toContain('a: links to itself.');
  expect(problems([question('a', [{ to: 'b', type: 'see-also' }, { to: 'b', type: 'see-also' }]), question('b')]))
    .toEqual(['a: declares the see-also link to b twice.']);
  const cyclic = problems([
    question('a', [{ to: 'b', type: 'prerequisite' }]),
    question('b', [{ to: 'c', type: 'prerequisite' }]),
    question('c', [{ to: 'a', type: 'prerequisite' }]),
  ]);
  expect(cyclic).toHaveLength(1);
  expect(cyclic[0]).toMatch(/cycle/);
});

test('filters and neighbourhoods', () => {
  const edges = edgesOf([
    question('a', [{ to: 'b', type: 'prerequisite', weight: 0.9 }, { to: 'c', type: 'see-also', weight: 0.2 }]),
    question('b'), question('c'), question('d'),
  ]);
  expect(filterEdges(edges, { types: new Set(['prerequisite', 'see-also']), minWeight: 0.5 })).toHaveLength(1);
  expect(filterEdges(edges, { types: new Set(['see-also']), minWeight: 0 })).toHaveLength(1);
  expect([...neighbourhood(edges, 'a')].sort()).toEqual(['a', 'b', 'c']);
});
