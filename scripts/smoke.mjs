// Loads the built site in headless Chromium and checks every viz:
// - it starts, survives every parameter extreme, choice and preset, and reports no failure;
// - it is still until touched: nothing moves in the first second;
// - it stays within the text budget.
// Then checks the host: on the map and on a viz's page, form → frame, frame → form
// and the address; enlarging in place; old addresses; the index and every
// question's page.
// Run `npm run build` first. `npm run smoke -- mse bezier` checks only those vizzes.
import { readFile } from 'node:fs/promises';
import { launch, serve } from './serve.mjs';

const dist = new URL('../dist/', import.meta.url);
const textBudget = 40;
const { origin, close } = await serve();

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

const browser = await launch();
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
    await page.evaluate(id => { /** @type {HTMLIFrameElement} */ (document.getElementById('frame')).src = `frames/${id}.html`; }, viz.id);
    try {
      await page.waitForFunction(() => /** @type {any} */ (window).messages.some((/** @type {any} */ m) => m.type === 'viz:ready'), null, { timeout: 5000 });
    } catch {
      problems.push('never sent viz:ready');
    }
    const frame = page.frames().find(candidate => candidate.url().includes(`/frames/${viz.id}.html`));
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
  close();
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
  await page.goto(`${origin}/map/#/n/mse?a=4`);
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
  if (await page.evaluate(() => !!document.fullscreenElement)) await page.evaluate(() => document.exitFullscreen());

  // One viz's page keeps its values in ?a=.
  await page.goto(`${origin}/v/mse/?a=4`);
  const pageFrame = page.frameLocator('.viz-page iframe');
  const pageHandle = pageFrame.locator('.handle text').first();
  await pageHandle.waitFor();
  await page.waitForTimeout(300);
  if (await pageHandle.textContent() !== '4') problems.push('/v/mse/?a=4 did not set a = 4');
  await page.locator('input[name="mse-a"]').fill('7');
  await page.waitForTimeout(200);
  if (await pageHandle.textContent() !== '7') problems.push('on the viz page, a form change did not reach the frame');
  if (new URL(page.url()).search !== '?a=7') problems.push('on the viz page, a form change did not reach the address');
  await pageFrame.locator('body').evaluate(() => /** @type {any} */ (window).viz.set({ a: 3 }));
  await page.waitForTimeout(200);
  if (await page.locator('input[name="mse-a"]').inputValue() !== '3') problems.push('on the viz page, a frame change did not reach the form');

  // Addresses from before the site had pages.
  await page.goto(`${origin}/#/v/mse?a=5`);
  await page.waitForURL(url => url.pathname === '/v/mse/');
  if (new URL(page.url()).search !== '?a=5') problems.push('#/v/mse?a=5 did not go to /v/mse/?a=5');
  await page.goto(`${origin}/#/n/mse`);
  await page.waitForURL(url => url.pathname === '/map/');

  // The index lists every question, and each question's page draws its graph.
  const questions = graph.nodes.filter(node => node.kind === 'question');
  await page.goto(`${origin}/`);
  for (const question of questions) {
    const card = page.locator(`a[href="/q/${question.id}/"]`);
    if (!await card.count()) {
      problems.push(`the index does not link ${question.id}`);
      continue;
    }
    const image = card.locator('img');
    await image.scrollIntoViewIfNeeded();
    if (!await image.evaluate(element => /** @type {HTMLImageElement} */ (element).decode().then(() => true, () => false))) {
      problems.push(`the index has no picture of ${question.id}'s graph`);
    }
  }
  for (const question of questions) {
    await page.goto(`${origin}/q/${question.id}/`);
    if (await page.locator('h1').textContent() !== question.title) problems.push(`/q/${question.id}/ has the wrong h1`);
    const node = page.locator(`.react-flow__node[data-id="${question.id}"]`);
    try {
      await node.waitFor({ timeout: 5000 });
    } catch {
      problems.push(`/q/${question.id}/ does not draw its graph`);
    }
  }
  return problems;
}
