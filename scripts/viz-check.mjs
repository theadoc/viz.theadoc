// Checks one built viz frame in headless Chrome, for the smoke test and for
// generated drafts:
// - it starts and reports no failure or console error;
// - it is still until touched: nothing moves in the first second;
// - it stays within the text budget;
// - each parameter changes the picture;
// - it survives every parameter extreme, choice and preset.
// The page must be served with /harness.html (scripts/serve.mjs).

export const textBudget = 40;

/** @typedef {import('../app/graph.ts').VizNode} VizNode */
/** @typedef {import('../app/params.ts').Param} Param */
/** @typedef {import('../app/params.ts').Value} Value */

/** Values that stress a parameter. @param {Param} param @returns {Value[]} */
function extremes(param) {
  if (param.type === 'number') return [param.min, param.max, param.default];
  if (param.type === 'choice') return [...param.options.map(option => option.value), param.default];
  return [!param.default, param.default];
}

/** One value other than the default, for the probe. @param {Param} param @returns {Value | undefined} */
function other(param) {
  if (param.type === 'number') return param.default === param.max ? param.min : param.max;
  if (param.type === 'choice') return param.options.find(option => option.value !== param.default)?.value;
  return !param.default;
}

/** @param {VizNode} viz */
const defaults = viz => Object.fromEntries(Object.entries(viz.params).map(([key, param]) => [key, param.default]));

/**
 * Opens a page in `browser` that checks vizzes one after another.
 * @param {import('playwright-core').Browser} browser
 * @param {string} origin where scripts/serve.mjs serves the frames
 */
export async function vizChecker(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  /** @type {string[]} */
  let errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  const send = (/** @type {Record<string, Value>} */ values) =>
    page.evaluate(values => /** @type {any} */ (window).send({ type: 'viz:state', values }), values);

  /**
   * @param {VizNode} viz
   * @param {string} src the frame's path on the server, such as `frames/mse.html`
   * @returns {Promise<{ problems: string[], started: boolean, picture: Buffer }>}
   */
  async function check(viz, src) {
    errors = [];
    /** @type {string[]} */
    const problems = [];
    await page.goto(`${origin}/harness.html`);
    await page.evaluate(src => { /** @type {HTMLIFrameElement} */ (document.getElementById('frame')).src = src; }, src);
    let started = true;
    try {
      await page.waitForFunction(() => /** @type {any} */ (window).messages.some((/** @type {any} */ m) => m.type === 'viz:ready'), null, { timeout: 5000 });
    } catch {
      started = false;
      problems.push('never sent viz:ready');
    }
    const frame = page.frames().find(candidate => candidate.url().endsWith(src));
    const element = page.locator('#frame');
    // Let fonts and layout settle, then compare one second.
    await page.waitForTimeout(300);
    const before = await element.screenshot();
    await page.waitForTimeout(1000);
    const still = await element.screenshot();
    if (!before.equals(still)) problems.push('moves before it is touched');
    const words = (await frame?.locator('body').innerText() ?? '').split(/\s+/).filter(word => /\p{L}/u.test(word));
    if (words.length > textBudget) problems.push(`shows ${words.length} words, more than ${textBudget}`);

    if (started) {
      for (const [key, param] of Object.entries(viz.params)) {
        const value = other(param);
        if (value === undefined) continue;
        await send({ ...defaults(viz), [key]: value });
        await page.waitForTimeout(150);
        if ((await element.screenshot()).equals(still)) problems.push(`parameter ${key} = ${value} changes nothing`);
        await send(defaults(viz));
        await page.waitForTimeout(50);
      }
    }

    for (const [key, param] of Object.entries(viz.params)) {
      for (const value of extremes(param)) {
        await send({ ...defaults(viz), [key]: value });
        await page.waitForTimeout(30);
      }
    }
    for (const preset of viz.presets) {
      await send({ ...defaults(viz), ...preset.values });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(100);
    const messages = await page.evaluate(() => /** @type {any} */ (window).messages);
    const failed = messages.find((/** @type {any} */ m) => m.type === 'viz:failed');
    if (failed) problems.push(`failed: ${failed.message}`);
    if (errors.length) problems.push(`console errors: ${[...new Set(errors)].join(' | ')}`);
    return { problems, started: started && !failed && !errors.length, picture: still };
  }

  /**
   * A picture of a viz at `values`, with the errors it reported on the way.
   * @param {VizNode} viz
   * @param {string} src the frame's path on the server
   * @param {Record<string, Value>} values
   * @param {{ width?: number, height?: number }} [size] the frame's size, 420 × 270 by default
   * @returns {Promise<{ picture: Buffer, problems: string[] }>}
   */
  async function shoot(viz, src, values, { width = 420, height = 270 } = {}) {
    errors = [];
    /** @type {string[]} */
    const problems = [];
    await page.setViewportSize({ width: Math.max(900, width + 20), height: Math.max(700, height + 20) });
    await page.goto(`${origin}/harness.html`);
    await page.evaluate(({ src, width, height }) => {
      const frame = /** @type {HTMLIFrameElement} */ (document.getElementById('frame'));
      frame.style.width = `${width}px`;
      frame.style.height = `${height}px`;
      frame.src = src;
    }, { src, width, height });
    try {
      await page.waitForFunction(() => /** @type {any} */ (window).messages.some((/** @type {any} */ m) => m.type === 'viz:ready'), null, { timeout: 5000 });
    } catch {
      problems.push('never sent viz:ready');
    }
    await send({ ...defaults(viz), ...values });
    await page.waitForTimeout(400);
    const picture = await page.locator('#frame').screenshot();
    const messages = await page.evaluate(() => /** @type {any} */ (window).messages);
    const failed = messages.find((/** @type {any} */ m) => m.type === 'viz:failed');
    if (failed) problems.push(`failed: ${failed.message}`);
    if (errors.length) problems.push(`console errors: ${[...new Set(errors)].join(' | ')}`);
    await page.setViewportSize({ width: 900, height: 700 });
    return { picture, problems };
  }

  return { page, check, shoot };
}
