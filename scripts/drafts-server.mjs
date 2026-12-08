// The data behind the drafts viewer at /drafts/, served by `astro dev` only
// (astro.config.mjs). It reads what scripts/generate.mjs left in drafts/:
//   GET  /__drafts/api/list                  active drafts (one brief in one run), newest first
//   GET  /__drafts/api/draft?key=<run>_<id>  one draft's attempts, files and checks, and the viz it may replace
//   GET  /__drafts/frames/<folder>/frame.html an attempt's built frame
//   POST /__drafts/api/review {key, folder, verdict, note}  appends to drafts/reviews.jsonl
//   POST /__drafts/api/archive {key}         hides a draft via drafts/archives.jsonl
//   POST /__drafts/api/promote {folder, replace?}  copies an attempt's viz.* into vizzes/<id>/, then writes the catalog;
//                                            replace: a revision (a draft with a base) replaces the viz it revises
import { existsSync } from 'node:fs';
import { appendFile, copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { catalog } from './catalog.mjs';
import { idPattern, loadContent, readViz, root } from './content.mjs';
import { files } from './draft.mjs';

const drafts = new URL('drafts/', root);
const folderPattern = /^([\w-]+?)_([a-z0-9-]+)_(\d+)$/;
const verdicts = ['yes', 'partly', 'no'];

/** @typedef {{ runId: string, id: string, attempt: number, folder?: string, at: string, model: string, bench?: boolean, base?: string,
 *   title?: string, insight?: string, notes?: string, examples?: string[], tier: string, problems: string[], typeErrors: string[],
 *   seconds: number, promptTokens?: number, outputTokens?: number, tokensPerSecond?: number }} Attempt */

/** @param {string} name @returns {Promise<any[]>} */
export async function lines(name) {
  const text = await readFile(new URL(name, drafts), 'utf8').catch(() => '');
  return text.split('\n').filter(Boolean).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
}

/** Active attempts grouped by draft, oldest attempt first. */
export async function activeDrafts() {
  const archived = new Set((await lines('archives.jsonl')).map(entry => entry.key));
  /** @type {Map<string, Attempt[]>} */
  const byKey = new Map();
  for (const attempt of /** @type {Attempt[]} */ (await lines('runs.jsonl'))) {
    attempt.folder ??= `${attempt.runId}_${attempt.id}_${attempt.attempt}`;
    const key = `${attempt.runId}_${attempt.id}`;
    if (archived.has(key)) continue;
    byKey.set(key, [...byKey.get(key) ?? [], attempt]);
  }
  // Runs from before the brief was logged: take it from the draft's viz.yml.
  for (const attempts of byKey.values()) {
    const first = attempts[0];
    if (first.title) continue;
    const yml = await readFile(new URL(`${first.folder}/viz.yml`, drafts), 'utf8').catch(() => '');
    try {
      const data = parse(yml);
      first.title = typeof data?.title === 'string' ? data.title : undefined;
      first.insight = typeof data?.insight === 'string' ? data.insight : undefined;
    } catch { /* an unreadable viz.yml leaves the id as the title */ }
  }
  return byKey;
}

/** The latest review of each draft. */
async function reviews() {
  return new Map((await lines('reviews.jsonl')).map(review => [review.key, review]));
}

const tiers = ['broken', 'starts', 'passes', 'typed'];
/** The attempt with the best tier; the latest of equals, since a repair usually comes closer. @param {Attempt[]} attempts */
export const best = attempts => attempts.reduce((a, b) => tiers.indexOf(b.tier) >= tiers.indexOf(a.tier) ? b : a);

async function list() {
  const reviewed = await reviews();
  const byKey = await activeDrafts();
  return [...byKey].map(([key, attempts]) => {
    const first = attempts[0];
    return {
      key, runId: first.runId, id: first.id, at: first.at, model: first.model, bench: !!first.bench,
      title: first.title ?? first.id, insight: first.insight ?? '',
      best: best(attempts).folder, tier: best(attempts).tier,
      built: existsSync(new URL(`${best(attempts).folder}/frame.html`, drafts)),
      seconds: attempts.reduce((sum, attempt) => sum + attempt.seconds, 0),
      attempts: attempts.map(attempt => ({ folder: attempt.folder, tier: attempt.tier, seconds: attempt.seconds })),
      review: reviewed.get(key) ?? null,
    };
  }).sort((a, b) => b.at.localeCompare(a.at));
}

/** @param {string} key */
async function draft(key) {
  const attempts = (await activeDrafts()).get(key);
  if (!attempts) return;
  const { nodes } = await loadContent();
  const first = attempts[0];
  /** @type {Record<string, string>} */
  let previous = {};
  const detailed = [];
  for (const attempt of attempts) {
    const folder = new URL(`${attempt.folder}/`, drafts);
    /** @type {Record<string, string>} */
    const texts = {};
    for (const name of files) {
      const text = await readFile(new URL(name, folder), 'utf8').catch(() => undefined);
      if (text !== undefined) texts[name] = text;
    }
    const viz = existsSync(new URL('viz.yml', folder)) ? await readViz(folder, attempt.id, []) : undefined;
    detailed.push({
      folder: attempt.folder, attempt: attempt.attempt, tier: attempt.tier, problems: attempt.problems, typeErrors: attempt.typeErrors,
      seconds: attempt.seconds, promptTokens: attempt.promptTokens, outputTokens: attempt.outputTokens, tokensPerSecond: attempt.tokensPerSecond,
      viz: viz?.node ?? null, built: existsSync(new URL('frame.html', folder)),
      files: texts, changed: files.filter(name => texts[name] !== undefined && texts[name] !== previous[name]),
      reply: await readFile(new URL('reply.md', folder), 'utf8').catch(() => ''),
    });
    previous = texts;
  }
  return {
    key, runId: first.runId, id: first.id, at: first.at, model: first.model, bench: !!first.bench, base: first.base ?? null,
    title: first.title ?? first.id, insight: first.insight ?? '', notes: first.notes ?? '', examples: first.examples ?? [],
    attempts: detailed, best: best(attempts).folder,
    original: nodes.find(node => node.kind === 'viz' && node.id === first.id) ?? null,
    review: (await reviews()).get(key) ?? null,
  };
}

/**
 * @param {string} folderName
 * @param {boolean} replace replace the viz a revision revises; refused for other drafts
 */
async function promote(folderName, replace = false) {
  const match = folderPattern.exec(folderName);
  if (!match) throw Object.assign(new Error('Not a draft folder.'), { status: 400 });
  const id = match[2];
  if (!idPattern.test(id)) throw Object.assign(new Error(`"${id}" is not an id.`), { status: 400 });
  const target = new URL(`vizzes/${id}/`, root);
  if (existsSync(target)) {
    const revision = (await activeDrafts()).get(`${match[1]}_${id}`)?.[0]?.base === id;
    if (!replace || !revision) throw Object.assign(new Error(`vizzes/${id}/ exists already.`), { status: 409 });
    // Only the viz files: anything else in the folder, such as a module of its own, stays.
    for (const name of files) await rm(new URL(name, target), { force: true });
  }
  const folder = new URL(`${folderName}/`, drafts);
  await mkdir(target, { recursive: true });
  for (const name of files) {
    if (existsSync(new URL(name, folder))) await copyFile(new URL(name, folder), new URL(name, target));
  }
  try {
    await writeFile(new URL('vizzes/INDEX.md', root), await catalog());
  } catch (error) {
    return { path: `vizzes/${id}/`, warning: `Copied, but the catalog was not written: ${/** @type {Error} */ (error).message}` };
  }
  return { path: `vizzes/${id}/` };
}

/** @param {import('node:http').IncomingMessage} request */
async function body(request) {
  let text = '';
  for await (const chunk of request) text += chunk;
  return JSON.parse(text || '{}');
}

/**
 * Connect middleware for Vite's dev server.
 * @returns {(request: import('node:http').IncomingMessage, response: import('node:http').ServerResponse, next: () => void) => void}
 */
export function draftsMiddleware() {
  return (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (!url.pathname.startsWith('/__drafts/')) return next();
    const json = (/** @type {number} */ status, /** @type {unknown} */ data) => {
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    };
    (async () => {
      const frame = /^\/__drafts\/frames\/([^/]+)\/frame\.html$/.exec(url.pathname);
      if (frame && folderPattern.test(frame[1])) {
        const html = await readFile(new URL(`${frame[1]}/frame.html`, drafts)).catch(() => undefined);
        if (!html) return json(404, { error: 'No frame: the draft did not build.' });
        response.writeHead(200, { 'content-type': 'text/html' }).end(html);
      } else if (url.pathname === '/__drafts/api/list' && request.method === 'GET') {
        json(200, { drafts: await list() });
      } else if (url.pathname === '/__drafts/api/draft' && request.method === 'GET') {
        const found = await draft(url.searchParams.get('key') ?? '');
        found ? json(200, found) : json(404, { error: 'No such draft.' });
      } else if (url.pathname === '/__drafts/api/review' && request.method === 'POST') {
        const { key, folder, verdict, note } = await body(request);
        if (typeof key !== 'string' || !verdicts.includes(verdict)) return json(400, { error: `verdict must be ${verdicts.join(', ')}` });
        const review = { key, folder: String(folder ?? ''), verdict, note: String(note ?? '').slice(0, 2000), at: new Date().toISOString() };
        await appendFile(new URL('reviews.jsonl', drafts), JSON.stringify(review) + '\n');
        json(200, review);
      } else if (url.pathname === '/__drafts/api/archive' && request.method === 'POST') {
        const { key } = await body(request);
        if (typeof key !== 'string' || !key) return json(400, { error: 'A draft key is required.' });
        if (!(await activeDrafts()).has(key)) {
          const archived = (await lines('archives.jsonl')).some(entry => entry.key === key);
          return archived ? json(200, { key }) : json(404, { error: 'No such draft.' });
        }
        await appendFile(new URL('archives.jsonl', drafts), JSON.stringify({ key, at: new Date().toISOString() }) + '\n');
        json(200, { key });
      } else if (url.pathname === '/__drafts/api/promote' && request.method === 'POST') {
        const { folder, replace } = await body(request);
        json(200, await promote(String(folder ?? ''), replace === true));
      } else {
        json(404, { error: 'Not found.' });
      }
    })().catch(error => json(error.status ?? 500, { error: error.message }));
  };
}
