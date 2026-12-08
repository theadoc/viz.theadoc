// Checking and saving viz drafts, shared by scripts/generate.mjs (a model behind
// Ollama or an API) and scripts/mcp/ (a model in a web chat). A draft is checked
// as npm run check and npm run smoke check a viz: viz.yml and its links, the
// build, the browser checks, tsc. Each attempt is a folder under drafts/ and one
// line in drafts/runs.jsonl, which the drafts viewer reads (doc/drafts.md).
import { execFile } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { problems as graphProblems } from '../app/graph.ts';
import { buildErrors, buildFrame } from './build-vizzes.mjs';
import { readViz, root, rootPath } from './content.mjs';
import { files, tierOf } from './draft.mjs';
import { launch, serve } from './serve.mjs';
import { vizChecker } from './viz-check.mjs';

/** @typedef {import('./draft.mjs').Files} Files */
/** @typedef {import('./draft.mjs').Tier} Tier */
/** @typedef {import('../app/graph.ts').VizNode} VizNode */
/** @typedef {import('../app/graph.ts').GraphNode} GraphNode */
/** @typedef {import('../app/params.ts').Values} Values */
/** @typedef {{ tier: Tier, problems: string[], typeErrors: string[], picture?: Buffer }} Judgement */

export const drafts = new URL('drafts/', root);
const tsc = new URL('node_modules/typescript/bin/tsc', root);
const run = promisify(execFile);

/** A path below the repo, for messages. @param {URL} url */
const below = url => url.pathname.slice(new URL(root).pathname.length);

/** The viz files in a folder. @param {URL} folder ending in a slash @returns {Promise<Files>} */
export async function filesOf(folder) {
  /** @type {Files} */
  const found = {};
  for (const name of files) {
    const text = await readFile(new URL(name, folder), 'utf8').catch(() => undefined);
    if (text !== undefined) found[name] = text;
  }
  return found;
}

/** Type errors in a draft, from tsc with a config next to it. @param {URL} folder */
export async function typeErrors(folder) {
  await writeFile(new URL('tsconfig.json', folder), JSON.stringify({
    extends: '../../tsconfig.json', include: ['viz.js'], compilerOptions: { types: [] },
  }));
  const shown = below(folder);
  try {
    await run(process.execPath, [tsc.pathname, '--noEmit', '-p', `${shown}tsconfig.json`], { cwd: rootPath });
    return [];
  } catch (error) {
    const output = /** @type {{ stdout?: string }} */ (error).stdout ?? String(error);
    return output.split('\n').filter(line => line.includes('error TS')).map(line => line.replaceAll(shown, '').trim());
  }
}

/**
 * Checks one draft whose files are in `folder`: viz.yml and its links, the build,
 * the browser checks, tsc. Writes the built frame.html next to them.
 * @param {{
 *   folder: URL, id: string, draft: Files, nodes: GraphNode[],
 *   check: (viz: VizNode, src: string) => Promise<{ problems: string[], started: boolean, picture?: Buffer }>,
 *   progress?: (message: string) => void,
 * }} input nodes: the graph a draft may link to, itself left out
 * @returns {Promise<Judgement>}
 */
export async function judge({ folder, id, draft, nodes, check, progress = () => {} }) {
  /** @type {string[]} */
  const problems = [];
  progress('Checking viz.yml and links');
  for (const name of /** @type {const} */ (['viz.yml', 'viz.js'])) if (!draft[name]) problems.push(`${name} is missing.`);
  const read = draft['viz.yml'] && draft['viz.js'] ? await readViz(folder, id, problems) : undefined;
  const local = (/** @type {string} */ problem) => problem.replace(below(folder), '');
  if (!read) return { tier: tierOf({ built: false, started: false, problems: 1, typeErrors: 0 }), problems: problems.map(local), typeErrors: [] };
  problems.push(...graphProblems([...nodes.filter(node => node.id !== id), read.node]).filter(problem => problem.startsWith(`${id}:`)));
  let built = false;
  progress('Building the frame');
  try {
    await writeFile(new URL('frame.html', folder), await buildFrame({ folder, viz: read.node, libraries: read.libraries }));
    built = true;
  } catch (error) {
    problems.push(`build: ${buildErrors(error)}`);
  }
  let started = false;
  /** @type {Buffer | undefined} */
  let picture;
  if (built) {
    progress('Running browser checks');
    const result = await check(read.node, `${folder.pathname.slice(drafts.pathname.length)}frame.html`);
    problems.push(...result.problems);
    started = result.started;
    picture = result.picture;
  }
  if (built) progress('Checking TypeScript');
  const types = built ? await typeErrors(folder) : [];
  return {
    tier: tierOf({ built, started, problems: problems.length, typeErrors: types.length }),
    problems: problems.map(local), typeErrors: types, picture,
  };
}

/**
 * Writes an attempt's files and the reply they came from, before judging it.
 * @param {URL} folder @param {Files} draft @param {string} reply
 */
export async function writeAttempt(folder, draft, reply) {
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('reply.md', folder), reply);
  for (const [name, text] of Object.entries(draft)) await writeFile(new URL(name, folder), text);
}

/**
 * Records a judged attempt: result.json in its folder and one line in drafts/runs.jsonl.
 * @param {URL} folder
 * @param {Judgement} result
 * @param {Record<string, unknown> & { runId: string, id: string, attempt: number, model: string }} record
 *   the brief, model and statistics for runs.jsonl
 */
export async function recordAttempt(folder, result, record) {
  const { picture, ...judged } = result;
  await writeFile(new URL('result.json', folder), JSON.stringify({ ...judged, ...record }, null, 2));
  await appendFile(new URL('runs.jsonl', drafts), JSON.stringify({
    at: new Date().toISOString(), ...record, folder: folder.pathname.slice(drafts.pathname.length, -1),
    tier: result.tier, problems: result.problems, typeErrors: result.typeErrors.slice(0, 12),
  }) + '\n');
}

/**
 * Headless Chrome on a server for drafts/, started on first use. For a long-running
 * process, the browser closes after `idle` ms without use and starts again when needed.
 * Calls run one after another, since they share one page.
 * @param {{ idle?: number }} [options]
 */
export function createChecker({ idle = 5 * 60_000 } = {}) {
  /** @type {Promise<{ checker: Awaited<ReturnType<typeof vizChecker>>, stop: () => Promise<void> }> | undefined} */
  let running;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let queue = Promise.resolve();

  const start = async () => {
    await mkdir(drafts, { recursive: true });
    const { origin, close } = await serve(drafts);
    const browser = await launch();
    return { checker: await vizChecker(browser, origin), stop: async () => { await browser.close(); close(); } };
  };
  const close = async () => {
    clearTimeout(timer);
    const current = running;
    running = undefined;
    if (current) await (await current).stop();
  };
  /**
   * @template T
   * @param {(checker: Awaited<ReturnType<typeof vizChecker>>) => Promise<T>} work
   * @returns {Promise<T>}
   */
  const use = work => {
    const result = queue.then(async () => {
      clearTimeout(timer);
      running ??= start().catch(error => { running = undefined; throw error; });
      try {
        return await work((await running).checker);
      } finally {
        if (idle !== Infinity) timer = setTimeout(close, idle);
      }
    });
    queue = result.then(() => {}, () => {});
    return result;
  };

  return {
    /** @param {VizNode} viz @param {string} src a frame's path below drafts/ */
    check: (viz, src) => use(checker => checker.check(viz, src)),
    /**
     * @param {VizNode} viz @param {string} src a frame's path below drafts/
     * @param {Values} values @param {{ width: number, height: number }} [size]
     */
    shoot: (viz, src, values, size) => use(checker => checker.shoot(viz, src, values, size)),
    close,
  };
}
