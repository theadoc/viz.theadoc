// Loads the built site in headless Chromium and checks every viz:
// - it starts, survives every parameter extreme, choice and preset, and reports no failure;
// - it is still until touched: nothing moves in the first second;
// - it stays within the text budget.
// Then checks the host: form → frame, frame → form, and enlarging in place.
// Run `npm run build` first. `npm run smoke -- mse bezier` checks only those vizzes.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const dist = new URL('../dist/', import.meta.url);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const textBudget = 40;

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  if (path === '/harness.html') {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(`<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><iframe id="frame" sandbox="allow-scripts" style="width:420px;height:270px;border:0"></iframe>
<script>window.messages=[];addEventListener('message',e=>{if(e.source===frame.contentWindow)messages.push(e.data)});
window.send=m=>frame.contentWindow.postMessage(m,'*');</script>`);
    return;
  }
  try {
    const body = await readFile(new URL(`.${path.endsWith('/') ? `${path}index.html` : path}`, dist));
    response.writeHead(200, { 'content-type': types[/** @type {keyof typeof types} */ (extname(path) || '.html')] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(undefined)));
const address = server.address();
const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

/** @type {import('../app/graph.ts').Graph} */
const graph = JSON.parse(await readFile(new URL('graph.json', dist), 'utf8'));
const only = process.argv.slice(2);
const vizzes = graph.nodes.filter(node => node.kind === 'viz' && (!only.length || only.includes(node.id)));

/** @param {import('../app/params.ts').Param} param */
function extremes(param) {
  if (param.type === 'number') return [param.min, param.max, param.default];
  if (param.type === 'choice') return [...param.options.map(option => option.value), param.default];
  return [!param.default, param.default];
}

// Software WebGL, so three.js vizzes run headless. CHROME_PATH picks a browser; otherwise the installed Chrome.
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH, args }
  : { channel: 'chrome', args });
/** @type {string[]} */
const failures = [];
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  /** @type {string[]} */
  let errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));

  for (const viz of vizzes) {
    if (viz.kind !== 'viz') continue;
    errors = [];
    const problems = [];
    await page.goto(`${origin}/harness.html`);
    await page.evaluate(id => { /** @type {HTMLIFrameElement} */ (document.getElementById('frame')).src = `v/${id}.html`; }, viz.id);
    try {
      await page.waitForFunction(() => /** @type {any} */ (window).messages.some((/** @type {any} */ m) => m.type === 'viz:ready'), null, { timeout: 5000 });
    } catch {
      problems.push('never sent viz:ready');
    }
    const frame = page.frames().find(candidate => candidate.url().includes(`/v/${viz.id}.html`));
    const element = page.locator('#frame');
    // Let fonts and layout settle, then compare one second.
    await page.waitForTimeout(300);
    const before = await element.screenshot();
    await page.waitForTimeout(1000);
    const after = await element.screenshot();
    if (!before.equals(after)) problems.push('moves before it is touched');
    const words = (await frame?.locator('body').innerText() ?? '').split(/\s+/).filter(word => /\p{L}/u.test(word));
    if (words.length > textBudget) problems.push(`shows ${words.length} words, more than ${textBudget}`);

    for (const [key, param] of Object.entries(viz.params)) {
      for (const value of extremes(param)) {
        await page.evaluate(values => /** @type {any} */ (window).send({ type: 'viz:state', values }), { ...frameDefaults(viz), [key]: value });
        await page.waitForTimeout(30);
      }
    }
    for (const preset of viz.presets) {
      await page.evaluate(values => /** @type {any} */ (window).send({ type: 'viz:state', values }), { ...frameDefaults(viz), ...preset.values });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(100);
    const messages = await page.evaluate(() => /** @type {any} */ (window).messages);
    const failed = messages.find((/** @type {any} */ m) => m.type === 'viz:failed');
    if (failed) problems.push(`failed: ${failed.message}`);
    if (errors.length) problems.push(`console errors: ${errors.join(' | ')}`);
    if (problems.length) failures.push(`${viz.id}: ${problems.join('; ')}`);
    console.log(`${problems.length ? '✗' : '✓'} ${viz.id}`);
  }

  if (!only.length || only.includes('host')) {
    const problems = await checkHost(page);
    if (problems.length) failures.push(`host: ${problems.join('; ')}`);
    console.log(`${problems.length ? '✗' : '✓'} host`);
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} failed:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}

/** @param {import('../app/graph.ts').VizNode} viz */
function frameDefaults(viz) {
  return Object.fromEntries(Object.entries(viz.params).map(([key, param]) => [key, param.default]));
}

/**
 * The host passes form changes to the frame, frame changes to the form, and
 * enlarges a node without reloading its frame. Uses the mse viz.
 * @param {import('playwright-core').Page} page
 */
async function checkHost(page) {
  const problems = [];
  await page.goto(`${origin}/#/n/mse?a=4`);
  const node = page.locator('.react-flow__node[data-id="mse"]');
  await node.waitFor();
  const iframe = node.locator('iframe');
  await iframe.waitFor();
  const frame = page.frameLocator('.react-flow__node[data-id="mse"] iframe');
  const handleA = frame.locator('.handle text').first();
  await page.waitForTimeout(500);
  if (await handleA.textContent() !== '4') problems.push('the route did not set a = 4');

  await node.locator('input[name="mse-a"]').fill('9');
  await page.waitForTimeout(200);
  if (await handleA.textContent() !== '9') problems.push('a form change did not reach the frame');
  if (!page.url().includes('a=9')) problems.push('a form change did not reach the address');

  await frame.locator('body').evaluate(() => /** @type {any} */ (window).viz.set({ a: 2 }));
  await page.waitForTimeout(200);
  if (await node.locator('input[name="mse-a"]').inputValue() !== '2') problems.push('a frame change did not reach the form');

  await iframe.evaluate(element => { /** @type {any} */ (element).marked = true; });
  await node.getByRole('button', { name: 'Enlarge' }).click();
  await page.waitForTimeout(300);
  const full = await page.evaluate(() => document.fullscreenElement?.closest('.react-flow__node')?.getAttribute('data-id'));
  if (full !== 'mse') problems.push('enlarging did not put the node in fullscreen');
  if (!await iframe.evaluate(element => /** @type {any} */ (element).marked === true)) problems.push('enlarging replaced the frame');
  return problems;
}
