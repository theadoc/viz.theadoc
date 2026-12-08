import assert from 'node:assert/strict';
import { test } from 'vitest';
import { edgesOf } from '../../app/graph.ts';
import { find, parseAddress, resolve } from './resolve.mjs';

/** @typedef {import('../../app/graph.ts').GraphNode} GraphNode */

/** @param {string} id @param {string} title @param {string[]} tags @param {object} [more] @returns {GraphNode} */
const viz = (id, title, tags, more = {}) => ({ kind: 'viz', id, title, insight: `${title}.`, tags, params: {}, presets: [], links: [], ...more });

/** @type {GraphNode[]} */
const nodes = [
  viz('mse', 'Mean squared error', ['statistics', 'squared error'], {
    params: { a: { type: 'number', label: 'A', min: 0, max: 10, step: 1, default: 8 } },
  }),
  viz('squared-errors', 'Squared errors', ['statistics', 'regression']),
  viz('cohens-kappa', "Cohen's kappa", ['statistics', 'agreement']),
  viz('roc-auc', 'Area under the ROC curve', ['statistics', 'classification']),
  viz('kspace-filling', 'Filling k-space', ['physics', 'MRI']),
  viz('kspace-centre-edge', 'Centre and edge of k-space', ['physics', 'MRI']),
  viz('averaging-scans', 'Averaging fMRI scans', ['physics', 'fMRI']),
  viz('imaginary-numbers', 'Imaginary numbers', ['mathematics']),
  { kind: 'question', id: 'what-are-imaginary-numbers', title: 'What are imaginary numbers?', tags: ['mathematics'], links: [{ to: 'imaginary-numbers' }] },
  { kind: 'question', id: 'how-does-fmri-work', title: 'How does fMRI work?', tags: ['physics', 'fMRI'],
    links: [{ to: 'averaging-scans' }, { to: 'kspace-filling' }] },
];

test('ids, addresses on any host with their values, and draft keys', () => {
  assert.equal(resolve('mse', { nodes }).node?.id, 'mse');
  const local = resolve('http://localhost:4321/v/mse/?a=4', { nodes });
  assert.equal(local.node?.id, 'mse');
  assert.deepEqual(local.values, { a: 4 });
  assert.deepEqual(resolve('https://viz.theadoc.de/map/#/n/mse?a=12', { nodes }).values, { a: 10 });
  assert.equal(resolve('localhost:4321/q/how-does-fmri-work/', { nodes }).node?.id, 'how-does-fmri-work');
  const key = '2026-12-08T15-18-39-98b9_new-thing';
  assert.equal(resolve(key, { nodes, drafts: [key] }).draft, key);
  assert.equal(resolve(`http://localhost:4321/drafts/#${key}`, { nodes, drafts: [key] }).draft, key);
  assert.equal(resolve('new-thing', { nodes, drafts: [key] }).draft, key);
  assert.deepEqual(parseAddress('mean squared error'), undefined);
});

test('rough names', () => {
  for (const [name, id] of [
    ['MSE', 'mse'], ['the mse one', 'mse'], ['mean squared', 'mse'], ['kspace fill', 'kspace-filling'],
    ['cohen kappa', 'cohens-kappa'], ['roc', 'roc-auc'], ['squared errors', 'squared-errors'],
    ['imaginery numbers', 'imaginary-numbers'],
  ]) assert.equal(resolve(name, { nodes, kind: 'viz' }).node?.id, id, name);
  assert.equal(resolve('imaginary numbers', { nodes, kind: 'question' }).node?.id, 'what-are-imaginary-numbers');
});

test('a name that fits several returns candidates, and none returns nothing', () => {
  const found = resolve('kspace', { nodes, kind: 'viz' });
  assert.equal(found.node, undefined);
  assert.deepEqual(found.candidates?.map(node => node.id).sort(), ['kspace-centre-edge', 'kspace-filling']);
  assert.deepEqual(resolve('quantum chromodynamics', { nodes }), {});
});

test('find puts a fitting question first, with its reading path', () => {
  const [first, ...rest] = find('fMRI', nodes, edgesOf(nodes));
  assert.equal(first.node.id, 'how-does-fmri-work');
  assert.deepEqual(first.leadsTo, ['averaging-scans', 'kspace-filling']);
  const scans = rest.find(entry => entry.node.id === 'averaging-scans');
  assert.deepEqual(scans && 'askedBy' in scans ? scans.askedBy : undefined, ['how-does-fmri-work']);
});
