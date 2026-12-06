import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildMessages, fenced, mergeFiles, parseFiles, rankExamples, repairMessage, tierOf } from './draft.mjs';

test('parseFiles reads file names, languages and both', () => {
  const reply = [
    'Here it is.', '```viz.yml', 'title: A', '```',
    '```html viz.html', '<svg></svg>', '```',
    '```css', 'svg { }', '```',
    '```javascript', "import { viz } from 'viz';", '```',
  ].join('\n');
  assert.deepEqual(parseFiles(reply), {
    'viz.yml': 'title: A\n', 'viz.html': '<svg></svg>\n', 'viz.css': 'svg { }\n', 'viz.js': "import { viz } from 'viz';\n",
  });
});

test('parseFiles mends glued fences and skips thinking and other blocks', () => {
  const reply = '<think>```viz.js\nwrong\n```</think>```viz.js\nlet a = 1;```\n```json\n{}\n```\n```vizzes/x/viz.css\np { }\n```';
  assert.deepEqual(parseFiles(reply), { 'viz.js': 'let a = 1;\n', 'viz.css': 'p { }\n' });
});

test('a repair replaces only the files it returns', () => {
  const merged = mergeFiles({ 'viz.yml': 'a\n', 'viz.js': 'b\n' }, parseFiles('```viz.js\nc\n```'));
  assert.deepEqual(merged, { 'viz.yml': 'a\n', 'viz.js': 'c\n' });
  assert.equal(fenced(merged), '```viz.yml\na\n```\n```viz.js\nc\n```');
});

test('rankExamples prefers shared words, leaves out excluded vizzes and falls back to mse', () => {
  const candidates = [
    { id: 'mse', text: 'Mean squared error\nstatistics' },
    { id: 'squared-errors', text: 'Squared errors\nstatistics regression' },
    { id: 'bezier', text: 'Bézier curve\ngeometry curves' },
  ];
  assert.deepEqual(rankExamples('Squared errors of a regression line', candidates), ['squared-errors', 'mse']);
  assert.deepEqual(rankExamples('Bezier curves', candidates, { count: 1 }), ['bezier']);
  assert.deepEqual(rankExamples('Squared errors', candidates, { exclude: ['squared-errors'], count: 1 }), ['mse']);
  assert.deepEqual(rankExamples('Planets', candidates), ['mse']);
  assert.deepEqual(rankExamples('Planets', candidates, { exclude: ['mse'] }), []);
});

test('buildMessages puts the contract, link targets and examples first, and the brief last', () => {
  const [system, user] = buildMessages({
    contract: '# Writing a viz', brief: { id: 'sine', title: 'Sine', insight: 'Waves repeat.' },
    examples: [{ id: 'mse', files: { 'viz.yml': 'title: MSE\n' } }], vizzes: [{ id: 'mse', title: 'MSE' }],
    lib: '# lib/ modules\n\n| drag/index.mjs |',
  });
  assert.match(system.content, /^# Writing a viz[\s\S]*- mse: MSE\n\n# lib\/ modules[\s\S]*# Example: vizzes\/mse\/\n\n```viz.yml\ntitle: MSE\n```$/);
  assert.match(user.content, /id: sine\ntitle: Sine\ninsight: Waves repeat\.$/);
});

test('repairMessage lists the problems and the current files', () => {
  const { content } = repairMessage(['viz.yml: insight must be one sentence'], { 'viz.yml': 'x\n' });
  assert.match(content, /- viz.yml: insight must be one sentence[\s\S]*```viz.yml\nx\n```/);
});

test('tiers', () => {
  assert.equal(tierOf({ built: false, started: false, problems: 1, typeErrors: 0 }), 'broken');
  assert.equal(tierOf({ built: true, started: false, problems: 1, typeErrors: 0 }), 'broken');
  assert.equal(tierOf({ built: true, started: true, problems: 1, typeErrors: 0 }), 'starts');
  assert.equal(tierOf({ built: true, started: true, problems: 0, typeErrors: 2 }), 'passes');
  assert.equal(tierOf({ built: true, started: true, problems: 0, typeErrors: 0 }), 'typed');
});
