// The MCP tools: what a chat may read and write. They read the working tree
// (vizzes/, questions/, drafts/) on every call, so they always see the current
// state, uncommitted changes included. See doc/drafts.md.
import { randomBytes } from 'node:crypto';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { apply, defaults, toQuery } from '../../app/params.ts';
import { buildErrors, buildFrame } from '../build-vizzes.mjs';
import { idPattern, loadContent, readViz, root } from '../content.mjs';
import { runningServer } from '../dev-server.mjs';
import { drafts, filesOf, judge, recordAttempt, writeAttempt } from '../draft-check.mjs';
import { briefContext, fenced, files, mergeFiles, rankExamples, tiers } from '../draft.mjs';
import { activeDrafts, best, lines } from '../drafts-server.mjs';
import { catalogLines, find, resolve } from './resolve.mjs';

/** @typedef {import('../../app/graph.ts').GraphNode} GraphNode */
/** @typedef {import('../../app/graph.ts').VizNode} VizNode */
/** @typedef {import('../../app/params.ts').Values} Values */
/** @typedef {import('../draft.mjs').Files} Files */
/** @typedef {{ type: 'text', text: string } | { type: 'image', data: string, mimeType: string }} Content */
/** @typedef {{ content: Content[], structuredContent?: unknown, isError?: boolean }} ToolResult */
/**
 * What a tool needs from the server.
 * @typedef {{
 *   checker: ReturnType<typeof import('../draft-check.mjs').createChecker>,
 *   frameUrl: (name: string) => string, client: string,
 * }} Context
 */
/** A viz or a draft, ready to show: its node, the folder of its files and its built frame. @typedef {{
 *   kind: 'viz' | 'draft', id: string, key?: string, node: VizNode, folder: URL, frame: string, values: Values,
 *   tier?: string, attempt?: number, latest?: number, page: string,
 * }} Shown */

export const viewUri = 'ui://viz/show';
const live = new URL('.live/', drafts);
const maxItems = 6;

export const instructions = `viz.theadoc is a graph of questions and small interactive vizzes, each showing one insight.
This server runs on the user's machine, on their working copy.
- To find vizzes, call find with a name or topic, or catalog for everything. Tools take rough names too ("the MSE one"); when a name fits several, they list candidates: ask the user or pick one.
- To answer a question about a viz, call get_viz: you get its source and a picture at the given values. Pages the user pastes carry values (?a=4).
- To make a viz: new_draft (gives the contract and examples), then write_draft with the files; it checks the draft and shows you a picture. Repair until the tier is typed, look at the picture critically, then call show so the user can try it. The user promotes drafts in the drafts viewer; you cannot.
- To change an existing viz, call new_draft with from: it starts from that viz's files.
- To show vizzes or a question's vizzes in the chat, call show.`;

const text = (/** @type {unknown} */ data) => /** @type {Content} */ ({ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 1) });
const image = (/** @type {Buffer} */ png) => /** @type {Content} */ ({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' });
/** A tool error the model can act on. @param {string} message */
const fail = message => Object.assign(new Error(message), { expected: true });

/** The dev server's address, where the user opens pages. */
const site = () => runningServer()?.url ?? 'http://localhost:4321';

// Schemas keep to what Gemini's function calling accepts: no additionalProperties,
// and no object without declared properties. So values travel as a query string.
const vizRef = { type: 'object', required: ['viz'], properties: {
  viz: { type: 'string', description: 'An id, a rough name ("the MSE one"), a page address (values in it count) or a draft key.' },
  values: { type: 'string', description: 'Parameter values as in a page address, such as "a=4&kind=dia". Missing ones keep their address value or default.' },
} };
const vizList = { type: 'array', minItems: 1, maxItems, items: vizRef };

/** The tools as tools/list gives them. */
export const tools = [
  {
    name: 'catalog', description: 'Every viz and question in one line each (id | title | insight | tags | → links), and the active drafts. Cheap: use it to resolve names and topics yourself.',
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['all', 'vizzes', 'questions', 'drafts'], description: 'What to list; all by default.' } } }, annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'find', description: 'Vizzes and questions on a topic or by a rough name, best first. A question comes with leadsTo, the vizzes and follow-up questions it points to in reading order; a viz with askedBy, the questions that lead to it.',
    inputSchema: { type: 'object', required: ['query'], properties: { query: { type: 'string', description: 'A name or topic, such as "fMRI" or "regression error".' } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_viz', description: `Read up to ${maxItems} vizzes or drafts: their files, declared parameters, the values in use, links with titles, the page address, and a picture at those values. Use source: false to compare several by their pictures only.`,
    inputSchema: { type: 'object', required: ['vizzes'], properties: {
      vizzes: vizList, source: { type: 'boolean', description: 'Include the files; true by default.' },
    } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'preview', description: `Pictures of up to ${maxItems} vizzes or drafts at given values, with any errors they report. size large is about a laptop screen.`,
    inputSchema: { type: 'object', required: ['vizzes'], properties: {
      vizzes: vizList, size: { type: 'string', enum: ['small', 'large'], description: 'small: 420 × 270, as in the graph (default); large: 960 × 600.' },
    } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'show', description: `Show the user up to ${maxItems} vizzes or drafts in the chat, each with its controls, or all vizzes of a question. Where the chat shows no apps, the result lists the pages to open.`,
    inputSchema: { type: 'object', properties: {
      vizzes: vizList, question: { type: 'string', description: 'A question by id or rough name: shows the vizzes it leads to.' },
    } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: viewUri }, 'openai/outputTemplate': viewUri },
  },
  {
    name: 'new_draft', description: 'Start a new viz draft. Returns its key, the contract every viz follows, the vizzes it may link to, the lib/ modules, and example vizzes to imitate. Then call write_draft.',
    inputSchema: { type: 'object', required: ['title', 'insight'], properties: {
      title: { type: 'string', description: 'At most 60 characters.' },
      insight: { type: 'string', description: 'The one sentence the viz shows, ending in a full stop.' },
      notes: { type: 'string', description: 'What to draw, from the conversation.' },
      from: { type: 'string', description: 'A viz to revise (id or rough name): the draft starts from its files and keeps its id.' },
      builds_on: { type: 'array', maxItems: 3, items: { type: 'string' }, description: 'Vizzes this one builds on: their files become the examples.' },
      id: { type: 'string', description: 'Lower-case words joined by hyphens; made from the title by default.' },
      model: { type: 'string', description: 'Your model name, recorded with the draft.' },
    } },
    annotations: { readOnlyHint: false, openWorldHint: false },
  },
  {
    name: 'write_draft', description: 'Write files of a draft and check it as the site checks a viz: viz.yml and links, build, browser checks (starts, still until touched, at most 40 words, every parameter changes the picture), TypeScript. Files you leave out keep their last content. Returns the tier (broken < starts < passes < typed), the problems and a picture.',
    inputSchema: { type: 'object', required: ['draft', 'files'], properties: {
      draft: { type: 'string', description: 'The key new_draft returned.' },
      files: { type: 'object', description: 'Complete file contents by name.', properties: Object.fromEntries(files.map(name => [name, { type: 'string' }])) },
    } },
    annotations: { readOnlyHint: false, openWorldHint: false },
  },
];

/** Content, active drafts and their keys, read fresh. */
async function state() {
  const content = await loadContent();
  const active = await activeDrafts();
  const briefs = await openBriefs(active);
  return { content, active, briefs, keys: [...active.keys(), ...briefs.keys()] };
}

/**
 * Drafts started with new_draft that have no attempt yet: drafts/briefs.jsonl.
 * @param {Awaited<ReturnType<typeof activeDrafts>>} active
 * @returns {Promise<Map<string, Brief>>}
 */
async function openBriefs(active) {
  /** @type {Brief[]} */
  const all = await lines('briefs.jsonl');
  return new Map(all.filter(brief => !active.has(brief.key)).map(brief => [brief.key, brief]));
}
/** @typedef {{ key: string, runId: string, id: string, title: string, insight: string, notes?: string, base?: string, examples: string[], model: string, at: string }} Brief */

/** The brief of any draft, open or with attempts. @param {Awaited<ReturnType<typeof state>>} known @param {string} key */
async function briefOf(known, key) {
  const attempts = known.active.get(key);
  /** @type {Brief[]} */
  const all = await lines('briefs.jsonl');
  const recorded = all.find(brief => brief.key === key);
  if (recorded) return recorded;
  if (!attempts) return;
  const first = attempts[0];
  return { key, runId: first.runId, id: first.id, title: first.title ?? first.id, insight: first.insight ?? '', notes: first.notes,
    base: first.base, examples: first.examples ?? [], model: first.model, at: first.at };
}

/** Builds an existing viz's frame into drafts/.live/, fresh each time. @param {VizNode} viz @param {string[]} libraries */
async function buildLive(viz, libraries) {
  await mkdir(live, { recursive: true });
  try {
    await writeFile(new URL(`${viz.id}.html`, live), await buildFrame({ folder: new URL(`vizzes/${viz.id}/`, root), viz, libraries }));
  } catch (error) {
    throw fail(`vizzes/${viz.id}/ does not build: ${buildErrors(error)}`);
  }
}

/**
 * Resolves references to vizzes or drafts that can be shown.
 * @param {Awaited<ReturnType<typeof state>>} known
 * @param {{ viz: string, values?: unknown }[]} refs
 * @returns {Promise<Shown[]>}
 */
async function shownOf(known, refs) {
  if (!Array.isArray(refs) || !refs.length) throw fail('Name at least one viz in vizzes: [{ "viz": "…" }].');
  if (refs.length > maxItems) throw fail(`At most ${maxItems} vizzes at a time.`);
  /** @type {Shown[]} */
  const out = [];
  for (const ref of refs) {
    const name = String(ref?.viz ?? '');
    const found = resolve(name, { nodes: known.content.nodes, drafts: known.keys, kind: 'viz' });
    if (found.candidates) {
      throw fail(`"${name}" fits several vizzes; pick one or ask the user:\n${found.candidates.map(node => `- ${node.id}: ${node.title}`).join('\n')}`);
    }
    if (found.draft) {
      const attempts = known.active.get(found.draft);
      if (!attempts) throw fail(`Draft ${found.draft} has no files yet: call write_draft first.`);
      // The latest attempt that runs: what the chat wrote last, unless that is broken.
      const chosen = attempts.findLast(attempt => attempt.tier !== 'broken');
      if (!chosen) throw fail(`Draft ${found.draft} does not run yet (every attempt is broken); fix it with write_draft.`);
      const folder = new URL(`${chosen.folder}/`, drafts);
      const read = await readViz(folder, chosen.id, []);
      if (!read || !existsSync(new URL('frame.html', folder))) throw fail(`Draft ${found.draft} attempt ${chosen.attempt} has no frame; write_draft again.`);
      const values = apply(read.node.params, defaults(read.node.params), valuesOf(ref.values));
      out.push({ kind: 'draft', id: chosen.id, key: found.draft, node: read.node, folder, frame: `${chosen.folder}/frame.html`,
        values, tier: chosen.tier, attempt: chosen.attempt, latest: attempts.at(-1)?.attempt, page: `${site()}/drafts/#${found.draft}` });
      continue;
    }
    if (!found.node || found.node.kind !== 'viz') throw fail(`No viz fits "${name}". Call find or catalog to see what exists.`);
    const viz = found.node;
    await buildLive(viz, known.content.libraries[viz.id] ?? []);
    const values = apply(viz.params, found.values ?? defaults(viz.params), valuesOf(ref.values));
    const query = toQuery(viz.params, values);
    out.push({ kind: 'viz', id: viz.id, node: viz, folder: new URL(`vizzes/${viz.id}/`, root), frame: `.live/${viz.id}.html`,
      values, page: `${site()}/v/${viz.id}/${query ? `?${query}` : ''}` });
  }
  return out;
}

/**
 * Values as a chat sends them: a query string ("a=4&b=2"), or an object from a
 * client that allows one.
 * @param {unknown} values @returns {Record<string, unknown>}
 */
const valuesOf = values => typeof values === 'string' ? Object.fromEntries(new URLSearchParams(values.replace(/^[?#]/, '')))
  : values && typeof values === 'object' ? /** @type {Record<string, unknown>} */ (values) : {};

/** The nodes around a viz, with titles. @param {Awaited<ReturnType<typeof state>>} known @param {string} id */
function neighbours(known, id) {
  const byId = new Map(known.content.nodes.map(node => [node.id, node]));
  const title = (/** @type {string} */ other) => `${other}: ${byId.get(other)?.title ?? '?'}`;
  /** @type {Record<string, string[]>} */
  const around = { leadsTo: [], comesFrom: [], related: [] };
  for (const edge of known.content.edges) {
    if (edge.source !== id && edge.target !== id) continue;
    const other = edge.source === id ? edge.target : edge.source;
    if (edge.arrows === 'none') around.related.push(title(other));
    else if (edge.arrows === 'both') around.related.push(title(other));
    else (edge.source === id ? around.leadsTo : around.comesFrom).push(title(other));
  }
  return around;
}

/** @param {Shown} item */
const describe = item => ({
  kind: item.kind, id: item.id, ...(item.key ? { draft: item.key, tier: item.tier, attempt: item.attempt,
    ...(item.latest !== item.attempt ? { note: `attempt ${item.latest} is broken, so this is attempt ${item.attempt}` } : {}) } : {}),
  title: item.node.title, insight: item.node.insight, page: item.page,
  params: item.node.params, presets: item.node.presets, values: item.values,
});

/** The slug of a title. @param {string} title */
const slug = title => title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');

/**
 * Runs one tool.
 * @param {string} name
 * @param {Record<string, any>} args
 * @param {Context} context
 * @returns {Promise<ToolResult>}
 */
export async function callTool(name, args, context) {
  try {
    return await run(name, args ?? {}, context);
  } catch (error) {
    const message = /** @type {Error & { expected?: boolean }} */ (error);
    if (!message.expected) console.error(`mcp ${name}:`, error);
    return { isError: true, content: [text(message.expected ? message.message : `${name} failed: ${message.message}`)] };
  }
}

/** @param {string} name @param {Record<string, any>} args @param {Context} context @returns {Promise<ToolResult>} */
async function run(name, args, context) {
  const known = await state();
  switch (name) {
    case 'catalog': {
      const kind = String(args.kind ?? 'all');
      const draftLines = [...known.active].map(([key, attempts]) => {
        const chosen = best(attempts);
        return `draft ${key} | ${attempts[0].title ?? chosen.id} | best tier ${chosen.tier} | ${attempts.length} attempts | ${attempts[0].model}`;
      });
      const nodes = known.content.nodes.filter(node => kind === 'all' || (kind === 'vizzes' && node.kind === 'viz') || (kind === 'questions' && node.kind === 'question'));
      const parts = [
        ...(kind === 'drafts' ? [] : [catalogLines(nodes)]),
        ...((kind === 'all' || kind === 'drafts') ? [draftLines.length ? `Active drafts:\n${draftLines.join('\n')}` : 'No active drafts.'] : []),
      ];
      return { content: [text(parts.join('\n\n'))] };
    }
    case 'find': {
      const query = String(args.query ?? '').trim();
      if (!query) throw fail('Give a query.');
      const found = find(query, known.content.nodes, known.content.edges);
      if (!found.length) return { content: [text(`Nothing fits "${query}". Call catalog to see everything.`)] };
      return { content: [text(found.map(entry => ({
        kind: entry.node.kind, id: entry.node.id, title: entry.node.title,
        ...(entry.node.kind === 'viz' ? { insight: entry.node.insight } : {}), score: entry.score,
        ...('askedBy' in entry && entry.askedBy?.length ? { askedBy: entry.askedBy } : {}),
        ...(entry.leadsTo.length ? { leadsTo: entry.leadsTo } : {}),
        page: `${site()}/${entry.node.kind === 'viz' ? 'v' : 'q'}/${entry.node.id}/`,
      })))] };
    }
    case 'get_viz':
    case 'preview': {
      const items = await shownOf(known, args.vizzes);
      const size = args.size === 'large' ? { width: 960, height: 600 } : { width: 420, height: 270 };
      /** @type {Content[]} */
      const content = [];
      for (const item of items) {
        const shot = await context.checker.shoot(item.node, item.frame, item.values, size);
        const about = name === 'preview'
          ? { id: item.id, ...(item.key ? { draft: item.key } : {}), values: item.values, page: item.page }
          : { ...describe(item), links: neighbours(known, item.id),
            ...(args.source === false ? {} : { files: Object.fromEntries(Object.entries(await filesOf(item.folder))) }) };
        content.push(text({ ...about, ...(shot.problems.length ? { problems: shot.problems } : {}) }), image(shot.picture));
      }
      return { content };
    }
    case 'show': {
      /** @type {{ viz: string, values?: unknown }[]} */
      let refs = args.vizzes ?? [];
      /** @type {GraphNode | undefined} */
      let question;
      if (args.question) {
        const found = resolve(String(args.question), { nodes: known.content.nodes, kind: 'question' });
        if (found.candidates) throw fail(`"${args.question}" fits several questions:\n${found.candidates.map(node => `- ${node.id}: ${node.title}`).join('\n')}`);
        if (!found.node) throw fail(`No question fits "${args.question}". Call find.`);
        question = found.node;
        const ids = find(question.id, known.content.nodes, known.content.edges).find(entry => entry.node.id === question?.id)?.leadsTo ?? [];
        const vizIds = ids.filter(id => known.content.nodes.some(node => node.id === id && node.kind === 'viz'));
        refs = [...vizIds.slice(0, maxItems).map(id => ({ viz: id })), ...refs].slice(0, maxItems);
      }
      const items = await shownOf(known, refs);
      const view = {
        ...(question ? { question: { id: question.id, title: question.title, page: `${site()}/q/${question.id}/` } } : {}),
        items: items.map(item => ({ ...describe(item), frame: context.frameUrl(item.frame) })),
      };
      const summary = {
        shown: items.map(item => {
          const { params, presets, ...about } = describe(item);
          return about;
        }),
        hint: 'The user sees these in the chat and can change their parameters; changes reach you as context where the chat supports it. If the chat shows no app, give the user the page addresses.',
      };
      return { content: [text(summary)], structuredContent: view };
    }
    case 'new_draft': {
      const title = String(args.title ?? '').trim(), insight = String(args.insight ?? '').trim();
      if (!title || !insight) throw fail('A draft needs a title and an insight.');
      const vizzes = /** @type {VizNode[]} */ (known.content.nodes.filter(node => node.kind === 'viz'));
      /** @type {VizNode | undefined} */
      let base;
      if (args.from) {
        const found = resolve(String(args.from), { nodes: known.content.nodes, kind: 'viz' });
        if (found.candidates) throw fail(`from: "${args.from}" fits several vizzes:\n${found.candidates.map(node => `- ${node.id}: ${node.title}`).join('\n')}`);
        if (!found.node) throw fail(`from: no viz fits "${args.from}".`);
        base = /** @type {VizNode} */ (found.node);
      }
      const id = base?.id ?? String(args.id ?? slug(title));
      if (!idPattern.test(id)) throw fail(`"${id}" is not an id: use lower-case words joined by hyphens.`);
      if (!base && vizzes.some(viz => viz.id === id)) throw fail(`vizzes/${id}/ exists already: pass another id, or from: "${id}" to revise it.`);
      /** @type {string[]} */
      const buildsOn = [];
      for (const ref of Array.isArray(args.builds_on) ? args.builds_on : []) {
        const found = resolve(String(ref), { nodes: known.content.nodes, kind: 'viz' });
        if (!found.node) throw fail(`builds_on: "${ref}" ${found.candidates ? `fits several: ${found.candidates.map(node => node.id).join(', ')}` : 'fits no viz'}.`);
        buildsOn.push(found.node.id);
      }
      const others = vizzes.filter(viz => viz.id !== id);
      const exampleIds = base ? [] : buildsOn.length ? buildsOn : rankExamples(`${title}\n${insight}\n${args.notes ?? ''}`,
        others.map(viz => ({ id: viz.id, text: [viz.title, viz.insight, ...viz.tags].join('\n') })), { count: 2 });
      const examples = await Promise.all(exampleIds.map(async example => ({ id: example, files: await filesOf(new URL(`vizzes/${example}/`, root)) })));
      const index = await readFile(new URL('vizzes/INDEX.md', root), 'utf8');
      const lib = index.slice(index.indexOf('## lib/')).replace('## lib/', '# lib/ modules');
      const contract = await readFile(new URL('doc/contract.md', root), 'utf8');
      const runId = `${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}-${randomBytes(2).toString('hex')}`;
      const key = `${runId}_${id}`;
      const model = args.model ? `${String(args.model).slice(0, 40)} (${context.client})` : context.client;
      /** @type {Brief} */
      const brief = { key, runId, id, title, insight, ...(args.notes ? { notes: String(args.notes) } : {}),
        ...(base ? { base: base.id } : {}), examples: exampleIds, model, at: new Date().toISOString() };
      await mkdir(drafts, { recursive: true });
      await appendFile(new URL('briefs.jsonl', drafts), JSON.stringify(brief) + '\n');
      const similar = base ? undefined : resolve(title, { nodes: known.content.nodes, kind: 'viz' }).node;
      const warning = similar ? `Note: vizzes/${similar.id}/ ("${similar.title}") has a similar name. If the user meant to change it, start again with from: "${similar.id}".\n\n` : '';
      const start = base
        ? `# Revising vizzes/${base.id}/\n\nThe draft starts from these files; write_draft takes only the files you change.\n\n${fenced(await filesOf(new URL(`vizzes/${base.id}/`, root)))}`
        : `Write all four files with write_draft (viz.css may be empty).${buildsOn.length ? ` It builds on ${buildsOn.join(', ')}: link each with { to: <id>, direction: back } in viz.yml.` : ''}`;
      return { content: [text(`Draft key: ${key}\nid: ${id}\ntitle: ${title}\ninsight: ${insight}\n\n${warning}${start}\n\n${briefContext({ contract, examples, vizzes: others, lib })}`)] };
    }
    case 'write_draft': {
      const key = String(args.draft ?? '');
      const brief = await briefOf(known, key);
      if (!brief) throw fail(`No draft ${key}: start one with new_draft.`);
      /** @type {Files} */
      const changed = {};
      for (const [file, content] of Object.entries(args.files ?? {})) {
        if (!files.includes(/** @type {any} */ (file))) throw fail(`${file} is not a viz file: use ${files.join(', ')}.`);
        if (typeof content !== 'string') throw fail(`${file} must be a string.`);
        changed[/** @type {import('../draft.mjs').FileName} */ (file)] = content.endsWith('\n') ? content : `${content}\n`;
      }
      if (!Object.keys(changed).length) throw fail('Give at least one file.');
      const attempts = known.active.get(key) ?? [];
      const last = attempts.at(-1);
      const previous = last ? await filesOf(new URL(`${last.folder}/`, drafts))
        : brief.base ? await filesOf(new URL(`vizzes/${brief.base}/`, root)) : {};
      const draft = mergeFiles(previous, changed);
      const attempt = (last?.attempt ?? 0) + 1;
      const folder = new URL(`${brief.runId}_${brief.id}_${attempt}/`, drafts);
      const started = Date.now();
      await writeAttempt(folder, draft, fenced(changed));
      const result = await judge({ folder, id: brief.id, draft, nodes: known.content.nodes, check: context.checker.check });
      await recordAttempt(folder, result, {
        runId: brief.runId, id: brief.id, attempt, model: brief.model, title: brief.title, insight: brief.insight,
        ...(brief.notes ? { notes: brief.notes } : {}), ...(brief.base ? { base: brief.base } : {}), examples: brief.examples,
        seconds: Math.round((Date.now() - started) / 1000),
      });
      const next = result.tier === 'typed'
        ? 'It passes every check. Look at the picture: does it show the insight at a glance? Then call show, so the user can try it and promote it in the drafts viewer.'
        : `Fix the first problem first and keep what works; write_draft again with only the files you change.`;
      return { content: [
        text({ draft: key, attempt, tier: result.tier, problems: result.problems, typeErrors: result.typeErrors.slice(0, 12),
          viewer: `${site()}/drafts/#${key}`, tiers: tiers.join(' < '), next }),
        ...(result.picture ? [image(result.picture)] : []),
      ] };
    }
    default:
      throw fail(`Unknown tool ${name}.`);
  }
}
