// End-to-end check of the MCP server without a model: starts it on a spare port,
// then finds, reads, previews and shows vizzes, and writes vizzes/mse's files as a
// new draft, which must come out typed. The draft is archived afterwards.
//   node scripts/mcp/smoke.mjs
import { spawn } from 'node:child_process';
import { appendFile, readFile } from 'node:fs/promises';
import { rootPath } from '../content.mjs';
import { drafts } from '../draft-check.mjs';
import { token } from './server.mjs';

const port = 4400 + Math.floor(Math.random() * 500);
const url = `http://127.0.0.1:${port}/mcp/${token()}`;
// Its own pidfile would replace the dev server's; it is put back afterwards.
const pidFile = new URL('.mcp.json', drafts);
const pid = await readFile(pidFile, 'utf8').catch(() => undefined);
const server = spawn(process.execPath, ['scripts/mcp/server.mjs'], { cwd: rootPath, env: { ...process.env, VIZ_MCP_PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  server.stdout?.on('data', chunk => { if (String(chunk).includes('MCP server at')) resolve(undefined); });
  server.on('exit', code => reject(new Error(`The server exited (${code}).`)));
});

/** @type {string[]} */
const failures = [];
let id = 0;
/** @param {string} method @param {object} [params] */
async function rpc(method, params) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) });
  return (await response.json()).result;
}
/** @param {string} name @param {object} args */
const tool = (name, args) => rpc('tools/call', { name, arguments: args });
/** @param {string} what @param {boolean} ok @param {unknown} [detail] */
function expect(what, ok, detail) {
  console.log(`${ok ? '✓' : '✗'} ${what}`);
  if (!ok) failures.push(`${what}: ${JSON.stringify(detail).slice(0, 600)}`);
}
const texts = (/** @type {any} */ result) => result.content.filter((/** @type {any} */ c) => c.type === 'text').map((/** @type {any} */ c) => c.text).join('\n');
const images = (/** @type {any} */ result) => result.content.filter((/** @type {any} */ c) => c.type === 'image').length;

let key = '';
try {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'smoke' } });
  expect('initialize', init?.serverInfo?.name === 'viz.theadoc', init);
  const listed = await rpc('tools/list');
  expect('tools/list', listed.tools.length === 7, listed.tools.map((/** @type {any} */ t) => t.name));

  const found = await tool('find', { query: 'k-space' });
  expect('find a topic', !found.isError && texts(found).includes('kspace-filling'), texts(found));
  const read = await tool('get_viz', { vizzes: [{ viz: '/v/mse/?a=4' }, { viz: 'roc auc' }] });
  expect('get_viz by address and rough name', !read.isError && images(read) === 2 && texts(read).includes('"a": 4'), texts(read));
  const ambiguous = await tool('get_viz', { vizzes: [{ viz: 'kspace' }] });
  expect('an ambiguous name lists candidates', ambiguous.isError && texts(ambiguous).includes('kspace-filling'), texts(ambiguous));
  const preview = await tool('preview', { vizzes: [{ viz: 'bezier', values: { t: 0.9 } }], size: 'large' });
  expect('preview', !preview.isError && images(preview) === 1, texts(preview));

  const started = await tool('new_draft', { title: 'Smoke copy of MSE', insight: 'Mean squared error averages the squared misses, so one big miss outweighs several small ones.', model: 'smoke' });
  key = /Draft key: (\S+)/.exec(texts(started))?.[1] ?? '';
  expect('new_draft gives a key and the contract', !!key && texts(started).includes('# Writing a viz'), texts(started).slice(0, 300));
  /** @type {Record<string, string>} */
  const files = {};
  for (const name of ['viz.yml', 'viz.html', 'viz.css', 'viz.js']) {
    const text = await readFile(new URL(`../../vizzes/mse/${name}`, import.meta.url), 'utf8').catch(() => undefined);
    if (text !== undefined) files[name] = text;
  }
  const written = await tool('write_draft', { draft: key, files });
  expect('write_draft with mse\'s files is typed', !written.isError && texts(written).includes('"tier": "typed"') && images(written) === 1, texts(written));
  const shown = await tool('show', { vizzes: [{ viz: key }, { viz: 'cohen kappa' }] });
  const frames = shown.structuredContent?.items?.map((/** @type {any} */ item) => item.frame) ?? [];
  expect('show a draft beside a viz', frames.length === 2, shown);
  for (const frame of frames) {
    const response = await fetch(frame);
    expect(`serves ${frame.split('/frames/')[1]}`, response.ok, response.status);
  }
  const question = await tool('show', { question: 'classifier' });
  expect('show a question\'s vizzes', question.structuredContent?.items?.length === 3, texts(question));
  const view = await rpc('resources/read', { uri: 'ui://viz/show' });
  expect('the view resource', view.contents[0].text.includes('ui/initialize'), view.contents[0].mimeType);
} finally {
  if (key) await appendFile(new URL('archives.jsonl', drafts), JSON.stringify({ key, at: new Date().toISOString() }) + '\n');
  server.kill();
  await new Promise(resolve => server.on('exit', resolve));
  if (pid) await import('node:fs/promises').then(fs => fs.writeFile(pidFile, pid));
}

if (failures.length) {
  console.error(`\n${failures.length} failed:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
