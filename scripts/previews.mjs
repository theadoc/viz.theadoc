// Takes a picture of every question's graph for the index page and link
// previews: public/previews/q/<id>.jpg, copied into dist/. Run after
// `astro build`. A picture is taken again only when the question's page or one
// of its frames changed; the hashes are kept in .cache/previews.json.
// `node scripts/previews.mjs --all` takes every picture again.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { launch, serve } from './serve.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const pictures = new URL('public/previews/q/', root);
const cacheFile = new URL('.cache/previews.json', root);
const size = { width: 1200, height: 630 };
const parallel = 4;

/** @type {import('../app/graph.ts').Graph} */
const graph = JSON.parse(await readFile(new URL('graph.json', dist), 'utf8'));
const { questionScene, subgraph } = await import('../app/graph.ts');
/** @type {Record<string, string>} */
const known = !process.argv.includes('--all') && existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile, 'utf8')) : {};
const vizIds = new Set(graph.nodes.filter(node => node.kind === 'viz').map(node => node.id));
const questions = graph.nodes.filter(node => node.kind === 'question').map(node => node.id);

/**
 * What the picture shows: the page, which holds the code that draws the graph,
 * the part of the graph it shows, and the frames of its vizzes.
 * @param {string} id
 */
async function hashOf(id) {
  const hash = createHash('sha256').update(await readFile(new URL(`q/${id}/index.html`, dist)));
  const { full, near } = questionScene(graph, id);
  const shown = [...full, ...near].sort();
  hash.update(JSON.stringify({ full: [...full].sort(), graph: subgraph(graph, shown) }));
  for (const node of shown) {
    if (vizIds.has(node)) hash.update(await readFile(new URL(`frames/${node}.html`, dist)));
  }
  return hash.digest('hex');
}

await mkdir(pictures, { recursive: true });
/** @type {Record<string, string>} */
const hashes = {};
const todo = [];
for (const id of questions) {
  hashes[id] = await hashOf(id);
  if (hashes[id] !== known[id] || !existsSync(new URL(`${id}.jpg`, pictures))) todo.push(id);
}
for (const file of await readdir(pictures)) {
  if (!questions.includes(file.replace(/\.jpg$/, ''))) await rm(new URL(file, pictures));
}

/** @type {string[]} */
const failures = [];
if (todo.length) {
  const { origin, close } = await serve();
  const browser = await launch();
  try {
    const queue = [...todo];
    await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => {
      const page = await browser.newPage({ viewport: size });
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          await page.goto(`${origin}/q/${id}/?preview`);
          await page.locator('[data-ready]').waitFor({ timeout: 30000 });
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${pictures.pathname}${id}.jpg`, type: 'jpeg', quality: 80 });
          console.log(`✓ ${id}`);
        } catch (error) {
          delete hashes[id];
          failures.push(`${id}: ${/** @type {Error} */ (error).message.split('\n')[0]}`);
          console.log(`✗ ${id}`);
        }
      }
      await page.close();
    }));
  } finally {
    await browser.close();
    close();
  }
}

await mkdir(new URL('.cache/', root), { recursive: true });
await writeFile(cacheFile, JSON.stringify(hashes, null, 2));
await mkdir(new URL('previews/q/', dist), { recursive: true });
for (const id of questions) {
  if (existsSync(new URL(`${id}.jpg`, pictures))) await copyFile(new URL(`${id}.jpg`, pictures), new URL(`previews/q/${id}.jpg`, dist));
}
console.log(`Pictures of ${questions.length} questions' graphs, ${todo.length - failures.length} taken anew.`);
if (failures.length) {
  console.error(`\nCould not take:\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
