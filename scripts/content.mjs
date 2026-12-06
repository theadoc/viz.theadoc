// Reads every viz and question, validates them, and builds the graph.
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { edgesOf, problems as graphProblems } from '../app/graph.ts';
import { problems as paramProblems } from '../app/params.ts';

/** @typedef {import('../app/graph.ts').GraphNode} GraphNode */
/** @typedef {import('../app/graph.ts').VizNode} VizNode */

export const root = new URL('../', import.meta.url);
export const idPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const readJSON = async (/** @type {string} */ path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const ajv = new Ajv({ allErrors: true, allowUnionTypes: true, discriminator: true });
ajv.addSchema(await readJSON('schema/viz.schema.json'));
ajv.addSchema(await readJSON('schema/question.schema.json'));
const validators = {
  viz: /** @type {import('ajv').ValidateFunction} */ (ajv.getSchema('https://viz.theadoc.de/schema/viz.schema.json')),
  question: /** @type {import('ajv').ValidateFunction} */ (ajv.getSchema('https://viz.theadoc.de/schema/question.schema.json')),
};

/**
 * @param {'viz' | 'question'} kind
 * @param {string} file relative to the repo
 * @param {string[]} found collects problems
 */
async function readNode(kind, file, found) {
  /** @type {any} */
  let data;
  try {
    data = parse(await readFile(new URL(file, root), 'utf8'));
  } catch (error) {
    found.push(`${file}: ${/** @type {Error} */ (error).message}`);
    return;
  }
  if (!validators[kind](data)) {
    for (const error of validators[kind].errors ?? []) {
      found.push(`${file}: ${error.instancePath || '/'} ${error.message}`);
    }
    return;
  }
  return data;
}

/** Vizzes by id, each with its folder. */
export async function vizIds() {
  const entries = await readdir(new URL('vizzes/', root), { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
}

/**
 * Every node and edge, and what is wrong with them.
 * @returns {Promise<{
 *   nodes: GraphNode[], edges: import('../app/graph.ts').GraphEdge[],
 *   libraries: Record<string, string[]>, problems: string[],
 * }>}
 */
export async function loadContent() {
  /** @type {string[]} */
  const found = [];
  /** @type {GraphNode[]} */
  const nodes = [];
  /** @type {Record<string, string[]>} */
  const libraries = {};
  for (const id of await vizIds()) {
    const folder = `vizzes/${id}/`;
    if (!idPattern.test(id)) found.push(`${folder}: name the folder in lower-case words joined by hyphens.`);
    for (const file of ['viz.yml', 'viz.js']) {
      if (!existsSync(new URL(folder + file, root))) found.push(`${folder}${file} is missing.`);
    }
    const data = await readNode('viz', `${folder}viz.yml`, found);
    if (!data) continue;
    if (!/^[^.!?]+[.!?]$/.test(data.insight.trim())) {
      found.push(`${folder}viz.yml: insight must be one sentence ending in a full stop.`);
    }
    for (const problem of paramProblems(data.params ?? {}, data.presets ?? [])) found.push(`${folder}viz.yml: ${problem}`);
    nodes.push({
      kind: 'viz', id, title: data.title, insight: data.insight.trim(), tags: data.tags ?? [],
      params: data.params ?? {}, presets: data.presets ?? [], links: data.links ?? [],
    });
    libraries[id] = data.libraries ?? [];
  }
  const questionFiles = (await readdir(new URL('questions/', root))).filter(file => file.endsWith('.yml')).sort();
  for (const file of questionFiles) {
    const id = file.slice(0, -'.yml'.length);
    if (!idPattern.test(id)) found.push(`questions/${file}: name the file in lower-case words joined by hyphens.`);
    const data = await readNode('question', `questions/${file}`, found);
    if (data) nodes.push({ kind: 'question', id, title: data.title, tags: data.tags ?? [], links: data.links ?? [] });
  }
  found.push(...graphProblems(nodes));
  return { nodes, edges: edgesOf(nodes), libraries, problems: found };
}

export const rootPath = fileURLToPath(root);
