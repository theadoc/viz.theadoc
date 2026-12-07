// Generates a viz with a local model through Ollama, checks each draft as
// npm run check and npm run smoke check a viz, and repairs it from the
// problems found. Drafts go to drafts/ (not committed); a person promotes one
// in the drafts viewer (doc/drafts.md), or by copying its viz.* into vizzes/<id>/.
//
//   mise run draft "Sine wave" "Raising the frequency squeezes more cycles into the same span."
//   npm run generate -- --title "Sine wave" --insight "Raising the frequency squeezes more cycles into the same span."
//   npm run bench -- [ids…]   each existing viz's title and insight as the brief, the viz itself left out of the examples
//
// Options: --model (VIZ_MODEL, default qwen4-q3), --id, --notes, --examples 2,
// --repairs 2, --temperature 0.7, --timeout 900 (seconds per call; with --cloud, seconds without data).
// Ollama runs at VIZ_OLLAMA_URL, by default http://localhost:11434. With --cloud the
// drafts come from an OpenAI-compatible API instead: VIZ_CLOUD_URL (its base, ending
// in /v1), VIZ_CLOUD_KEY and VIZ_CLOUD_MODEL, kept in .env (see .env.example).
// Every attempt adds one line to drafts/runs.jsonl. See doc/roadmap.md.
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { parseArgs } from 'node:util';
import { parse as parseYaml } from 'yaml';
import { problems as graphProblems } from '../app/graph.ts';
import { buildErrors, buildFrame } from './build-vizzes.mjs';
import { idPattern, loadContent, readViz, root, rootPath } from './content.mjs';
import { buildMessages, files, mergeFiles, parseFiles, rankExamples, repairMessage, tierOf, tiers } from './draft.mjs';
import { draftsViewer } from './dev-server.mjs';
import { launch, serve } from './serve.mjs';
import { vizChecker } from './viz-check.mjs';

/** @typedef {import('./draft.mjs').Files} Files */
/** @typedef {import('./draft.mjs').Brief} Brief */
/** @typedef {import('./draft.mjs').Tier} Tier */
/** @typedef {import('../app/graph.ts').VizNode} VizNode */

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    bench: { type: 'boolean' }, cloud: { type: 'boolean' },
    reply: { type: 'string' },
    model: { type: 'string' },
    title: { type: 'string' }, insight: { type: 'string' }, notes: { type: 'string' }, id: { type: 'string' },
    examples: { type: 'string', default: '2' }, repairs: { type: 'string', default: '2' },
    temperature: { type: 'string', default: '0.7' }, timeout: { type: 'string', default: '900' },
  },
});
if (options.reply !== undefined && options.bench) throw new Error('--reply cannot be used with --bench.');
const importedReply = options.reply === undefined ? undefined : await readFile(options.reply, 'utf8');
const importedFiles = importedReply === undefined ? undefined : parseFiles(importedReply.replace(/\r\n/g, '\n'));
const cloud = options.cloud ?? false;
const modelName = options.model ?? (cloud ? process.env.VIZ_CLOUD_MODEL : process.env.VIZ_MODEL ?? 'qwen4-q3');
const endpoint = cloud ? process.env.VIZ_CLOUD_URL : process.env.VIZ_OLLAMA_URL ?? 'http://localhost:11434';
const service = cloud && endpoint ? new URL(endpoint).host : 'Ollama';
if (cloud && options.reply === undefined) {
  const missing = ['VIZ_CLOUD_URL', 'VIZ_CLOUD_KEY'].filter(name => !process.env[name]);
  if (!modelName) missing.push('VIZ_CLOUD_MODEL (or --model)');
  if (missing.length) throw new Error(`--cloud needs ${missing.join(', ')}: set them in .env (see .env.example).`);
}
const model = options.reply === undefined ? /** @type {string} */ (modelName) : 'imported';
// The viewer is the dev server's: run `mise run dev` alongside to watch the drafts come in.
const viewer = draftsViewer();
const viewerHint = viewer ?? 'the drafts viewer (start it with: mise run dev)';
// Ollama reloads a model whenever num_ctx changes, so it stays at this floor unless a prompt needs more.
const numCtx = 16384, numPredict = 6144;
const drafts = new URL('drafts/', root);
const tsc = new URL('node_modules/typescript/bin/tsc', root);
const run = promisify(execFile);

const contract = await readFile(new URL('doc/contract.md', root), 'utf8');
const index = await readFile(new URL('vizzes/INDEX.md', root), 'utf8');
const lib = index.slice(index.indexOf('## lib/')).replace('## lib/', '# lib/ modules');
const content = await loadContent();
if (content.problems.length) throw new Error(`Fix the content first (npm run check):\n- ${content.problems.join('\n- ')}`);
const vizzes = /** @type {VizNode[]} */ (content.nodes.filter(node => node.kind === 'viz'));
const runId = `${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}-${randomBytes(2).toString('hex')}`;

/** @param {string} id @returns {Promise<Files>} */
async function filesOf(id) {
  /** @type {Files} */
  const found = {};
  for (const name of files) {
    const text = await readFile(new URL(`vizzes/${id}/${name}`, root), 'utf8').catch(() => undefined);
    if (text !== undefined) found[name] = text;
  }
  return found;
}

/**
 * @param {Array<{ role: string, content: string }>} messages
 * @returns {Promise<{ reply: string, stats: Record<string, number> }>}
 */
async function chat(messages) {
  return cloud ? chatCloud(messages) : chatOllama(messages);
}

/**
 * @param {Array<{ role: string, content: string }>} messages
 * @returns {Promise<{ reply: string, stats: Record<string, number> }>}
 */
async function chatOllama(messages) {
  const characters = messages.reduce((total, message) => total + message.content.length, 0);
  const num_ctx = Math.max(numCtx, Math.ceil((characters / 3 + numPredict) / 4096) * 4096);
  const response = await fetch(new URL('/api/chat', endpoint), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model, messages, stream: false, think: false,
      options: { num_ctx, num_predict: numPredict, temperature: Number(options.temperature) },
    }),
    signal: AbortSignal.timeout(Number(options.timeout) * 1000),
  }).catch(error => {
    throw new Error(`Ollama at ${endpoint}: ${error.cause?.code ?? error.name}. Is it running (ollama serve)?`);
  });
  if (!response.ok) throw new Error(`Ollama: HTTP ${response.status} ${await response.text()}`);
  const data = await response.json();
  return {
    reply: data.message?.content ?? '',
    stats: {
      num_ctx, promptTokens: data.prompt_eval_count ?? 0, outputTokens: data.eval_count ?? 0,
      tokensPerSecond: data.eval_duration ? Math.round(data.eval_count / (data.eval_duration / 1e9) * 10) / 10 : 0,
    },
  };
}

/** Reply tokens streamed so far by the cloud API, for the waiting line. */
let streamedTokens = 0;

/**
 * An OpenAI-compatible chat completion at VIZ_CLOUD_URL. It streams, so the
 * headers arrive at once: fetch gives up on headers after 300 s, whatever --timeout says.
 * --timeout is the longest wait with nothing received, so a slow but steady reply finishes.
 * @param {Array<{ role: string, content: string }>} messages
 * @returns {Promise<{ reply: string, stats: Record<string, number> }>}
 */
async function chatCloud(messages) {
  const started = Date.now();
  const url = `${String(endpoint).replace(/\/+$/, '')}/chat/completions`;
  const idle = new AbortController();
  let silence = setTimeout(() => idle.abort(), Number(options.timeout) * 1000);
  const heard = () => { clearTimeout(silence); silence = setTimeout(() => idle.abort(), Number(options.timeout) * 1000); };
  const failed = (/** @type {any} */ error) => new Error(idle.signal.aborted
    ? `Cloud API at ${url}: nothing received for ${options.timeout} s (--timeout).`
    : `Cloud API at ${url}: ${error.cause?.code ?? error.name}.`);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.VIZ_CLOUD_KEY}` },
    // As think: false for Ollama; servers that run Qwen through vLLM or SGLang honour it.
    body: JSON.stringify({
      model, messages, stream: true, stream_options: { include_usage: true },
      max_tokens: numPredict, temperature: Number(options.temperature),
      chat_template_kwargs: { enable_thinking: false },
    }),
    signal: idle.signal,
  }).catch(error => { clearTimeout(silence); throw failed(error); });
  if (!response.ok || !response.body) throw new Error(`Cloud API: HTTP ${response.status} ${await response.text()}`);
  let reply = '', buffer = '', firstToken = 0;
  /** @type {{ prompt_tokens?: number, completion_tokens?: number } | undefined} */
  let usage;
  streamedTokens = 0;
  try {
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      heard();
      buffer += read.value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const payload = line.startsWith('data:') ? line.slice(5).trim() : '';
        if (!payload || payload === '[DONE]') continue;
        const data = JSON.parse(payload);
        if (data.error) throw new Error(`Cloud API: ${data.error.message ?? JSON.stringify(data.error)}`);
        const delta = data.choices?.[0]?.delta?.content;
        if (delta) { reply += delta; streamedTokens++; firstToken ||= Date.now(); }
        if (data.usage) usage = data.usage;
      }
    }
  } catch (error) {
    throw error instanceof Error && error.message.startsWith('Cloud API') ? error : failed(error);
  } finally {
    clearTimeout(silence);
  }
  const outputTokens = usage?.completion_tokens ?? streamedTokens;
  const seconds = (Date.now() - (firstToken || started)) / 1000;
  return {
    // A model that thinks anyway may put its reasoning before the reply.
    reply: reply.replace(/^\s*<think>[\s\S]*?<\/think>\s*/, ''),
    stats: {
      promptTokens: usage?.prompt_tokens ?? 0, outputTokens,
      tokensPerSecond: seconds ? Math.round(outputTokens / seconds * 10) / 10 : 0,
    },
  };
}

/** Type errors in a draft, from tsc with a config next to it. @param {URL} folder */
async function typeErrors(folder) {
  await writeFile(new URL('tsconfig.json', folder), JSON.stringify({
    extends: '../../tsconfig.json', include: ['viz.js'], compilerOptions: { types: [] },
  }));
  const shown = folder.pathname.slice(new URL(root).pathname.length);
  try {
    await run(process.execPath, [tsc.pathname, '--noEmit', '-p', `${shown}tsconfig.json`], { cwd: rootPath });
    return [];
  } catch (error) {
    const output = /** @type {{ stdout?: string }} */ (error).stdout ?? String(error);
    return output.split('\n').filter(line => line.includes('error TS')).map(line => line.replaceAll(shown, '').trim());
  }
}

/**
 * Checks one draft: viz.yml and its links, the build, the browser checks, tsc.
 * @param {URL} folder
 * @param {Brief} brief
 * @param {Files} draft
 * @param {(viz: VizNode, src: string) => Promise<{ problems: string[], started: boolean }>} check
 * @param {VizNode[]} others the vizzes a draft may link to
 * @param {(message: string) => void} progress
 */
async function judge(folder, brief, draft, check, others, progress) {
  /** @type {string[]} */
  const problems = [];
  progress('Checking viz.yml and links');
  for (const name of ['viz.yml', 'viz.js']) if (!draft[/** @type {'viz.yml'} */ (name)]) problems.push(`${name} is missing.`);
  const read = draft['viz.yml'] && draft['viz.js'] ? await readViz(folder, brief.id, problems) : undefined;
  const local = (/** @type {string} */ problem) => problem.replace(folder.pathname.slice(new URL(root).pathname.length), '');
  if (!read) return { tier: tierOf({ built: false, started: false, problems: 1, typeErrors: 0 }), problems: problems.map(local), typeErrors: [] };
  const questions = content.nodes.filter(node => node.kind === 'question');
  problems.push(...graphProblems([...others, ...questions, read.node]).filter(problem => problem.startsWith(`${brief.id}:`)));
  let built = false;
  progress('Building the frame');
  try {
    await writeFile(new URL('frame.html', folder), await buildFrame({ folder, viz: read.node, libraries: read.libraries }));
    built = true;
  } catch (error) {
    problems.push(`build: ${buildErrors(error)}`);
  }
  let started = false;
  if (built) {
    progress('Running browser checks');
    const result = await check(read.node, `${folder.pathname.slice(drafts.pathname.length)}frame.html`);
    problems.push(...result.problems);
    started = result.started;
  }
  if (built) progress('Checking TypeScript');
  const types = built ? await typeErrors(folder) : [];
  return {
    tier: tierOf({ built, started, problems: problems.length, typeErrors: types.length }),
    problems: problems.map(local), typeErrors: types,
  };
}

/**
 * Generates one viz, repairing it up to --repairs times. Returns the best attempt.
 * @param {Brief} brief
 * @param {Awaited<ReturnType<typeof vizChecker>>['check']} check
 * @param {{ bench?: boolean }} [mode]
 */
async function generate(brief, check, { bench = false } = {}) {
  const others = vizzes.filter(viz => viz.id !== brief.id);
  const candidates = others.map(viz => ({ id: viz.id, text: [viz.title, viz.insight, ...viz.tags].join('\n') }));
  const exampleIds = importedReply === undefined
    ? rankExamples(`${brief.title}\n${brief.insight}\n${brief.notes ?? ''}`, candidates, { count: Number(options.examples) })
    : [];
  const examples = await Promise.all(exampleIds.map(async id => ({ id, files: await filesOf(id) })));
  const messages = buildMessages({ contract, brief, examples, vizzes: others, lib });
  /** @type {Files} */
  let draft = {};
  /** @type {{ tier: Tier, folder: string, attempt: number } | undefined} */
  let best;
  const started = Date.now();
  const attempts = importedReply === undefined ? 1 + Number(options.repairs) : 1;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const progress = (/** @type {string} */ message) => console.log(`  ${brief.id} attempt ${attempt}/${attempts} | ${message}`);
    const folder = new URL(`${runId}_${brief.id}_${attempt}/`, drafts);
    await mkdir(folder, { recursive: true });
    const callStart = Date.now();
    if (importedReply === undefined) {
      const request = attempt === 1 ? 'Requesting the first draft' : 'Requesting a repair';
      if (attempt === 1 && exampleIds.length) progress(`Prompt examples: ${exampleIds.join(', ')}`);
      progress(`${request} from ${model}`);
    }
    const waiting = importedReply === undefined
      ? setInterval(() => progress(`Waiting for ${service} (${Math.round((Date.now() - callStart) / 1000)} s elapsed${
        cloud ? `, ${streamedTokens} tokens so far` : ''})`), 10_000)
      : undefined;
    /** @type {{ reply: string, stats: Record<string, number> }} */
    let answer;
    try {
      answer = importedReply === undefined
        ? await chat(messages).finally(() => clearInterval(waiting))
        : { reply: importedReply, stats: {} };
    } catch (error) {
      // A failed repair keeps the drafts so far; a failed first draft ends the run.
      if (!best) throw error;
      progress(`Gave up on this repair: ${/** @type {Error} */ (error).message}`);
      break;
    }
    const { reply, stats } = answer;
    const seconds = Math.round((Date.now() - callStart) / 1000);
    if (importedReply === undefined) progress(`${service} replied in ${seconds} s (${stats.outputTokens} tokens at ${stats.tokensPerSecond} tok/s)`);
    await writeFile(new URL('reply.md', folder), reply);
    const parsed = importedFiles ?? parseFiles(reply);
    progress(`Reply files: ${Object.keys(parsed).join(', ') || 'none found'}`);
    draft = attempt === 1 ? parsed : mergeFiles(draft, parsed);
    for (const [name, text] of Object.entries(draft)) await writeFile(new URL(name, folder), text);
    const result = await judge(folder, brief, draft, check, others, progress);
    const shown = `drafts/${folder.pathname.slice(drafts.pathname.length)}`;
    await writeFile(new URL('result.json', folder), JSON.stringify({ ...result, stats, seconds }, null, 2));
    await appendFile(new URL('runs.jsonl', drafts), JSON.stringify({
      runId, at: new Date().toISOString(), model, bench, id: brief.id, attempt, folder: folder.pathname.slice(drafts.pathname.length, -1),
      title: brief.title, insight: brief.insight, notes: brief.notes, examples: exampleIds,
      tier: result.tier, problems: result.problems, typeErrors: result.typeErrors.slice(0, 12), seconds, ...stats,
    }) + '\n');
    progress(`Saved ${result.tier} draft to ${shown} (${result.problems.length} check problems, ${result.typeErrors.length} type errors)`);
    const firstProblem = result.problems[0] ?? result.typeErrors[0];
    if (firstProblem) progress(firstProblem.slice(0, 160));
    if (!best || tiers.indexOf(result.tier) > tiers.indexOf(best.tier)) best = { tier: result.tier, folder: shown, attempt };
    if (result.tier === 'typed' || importedReply !== undefined) break;
    messages.push({ role: 'assistant', content: reply }, repairMessage([...result.problems, ...result.typeErrors], draft));
  }
  return { ...(/** @type {NonNullable<typeof best>} */ (best)), seconds: Math.round((Date.now() - started) / 1000) };
}

/** @type {Brief[]} */
let briefs;
if (options.bench) {
  const unknown = positionals.filter(id => !vizzes.some(viz => viz.id === id));
  if (unknown.length) throw new Error(`Unknown vizzes: ${unknown.join(', ')}`);
  briefs = vizzes.filter(viz => !positionals.length || positionals.includes(viz.id))
    .map(viz => ({ id: viz.id, title: viz.title, insight: viz.insight }));
} else {
  let { title, insight } = options;
  if (importedFiles) {
    const source = importedFiles['viz.yml'];
    if (!source) throw new Error('The reply needs a fenced viz.yml block.');
    const metadata = parseYaml(source);
    if (typeof metadata?.title !== 'string' || typeof metadata?.insight !== 'string') {
      throw new Error('The imported viz.yml needs a title and an insight.');
    }
    ({ title, insight } = metadata);
  }
  if (!title || !insight) {
    console.error('Usage: npm run generate -- --title "<Title>" --insight "<Insight sentence.>" [--id <id>] [--notes "<hints>"] [--model <model>]');
    process.exit(1);
  }
  const id = options.id ?? title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!idPattern.test(id)) throw new Error(`"${id}" is not an id: use lower-case words joined by hyphens.`);
  if (vizzes.some(viz => viz.id === id)) throw new Error(`vizzes/${id}/ exists already; pass another --id.`);
  briefs = [{ id, title, insight, notes: options.notes }];
}

await mkdir(drafts, { recursive: true });
console.log(`${model}, run ${runId}. Starting the browser for draft checks.`);
console.log(viewer ? `Watch the drafts come in at ${viewer}` : 'Run `mise run dev` in another terminal to watch the drafts come in.');
const { origin, close } = await serve(drafts);
const browser = await launch();
/** @type {Array<{ id: string, tier: Tier, folder: string, attempt: number, seconds: number }>} */
const results = [];
try {
  const { check } = await vizChecker(browser, origin);
  for (const brief of briefs) results.push({ id: brief.id, ...await generate(brief, check, { bench: options.bench }) });
} finally {
  await browser.close();
  close();
}

if (options.bench) {
  console.log(`\n| viz | tier | attempts | seconds |\n|---|---|---|---|`);
  for (const result of results) console.log(`| ${result.id} | ${result.tier} | ${result.attempt} | ${result.seconds} |`);
  console.log(`\n${tiers.map(tier => `${tier}: ${results.filter(result => result.tier === tier).length}/${results.length}`).join(', ')}`);
  console.log(`Compare each with its original: ${viewerHint}`);
} else {
  const [result] = results;
  console.log(`\nBest: ${result.tier}, ${result.folder}\nReview and promote it: ${viewer ? `${viewer}#${runId}_${result.id}` : viewerHint}`);
}
