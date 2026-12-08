// The pure parts of generating a viz with a model: the prompt, the retrieval
// of examples, and reading the files out of a reply. scripts/generate.mjs
// calls the model and checks the drafts.

/** The files of a viz, in the order a reply should give them. */
export const files = /** @type {const} */ (['viz.yml', 'viz.html', 'viz.css', 'viz.js']);
/** @typedef {typeof files[number]} FileName */
/** @typedef {Partial<Record<FileName, string>>} Files */

/** @type {Record<string, FileName>} */
const byLanguage = { yaml: 'viz.yml', yml: 'viz.yml', html: 'viz.html', css: 'viz.css', js: 'viz.js', javascript: 'viz.js', mjs: 'viz.js' };

/**
 * The viz files in a reply of fenced blocks. The info string names the file
 * (```viz.js), or a language, or both (```js viz.js). Later blocks for the same
 * file win. Thinking and text between blocks are ignored.
 * @param {string} reply
 * @returns {Files}
 */
export function parseFiles(reply) {
  const text = reply.replace(/<think>[\s\S]*?<\/think>/g, '')
    // Small models glue a fence onto the previous line: "}```" closes a block, "}```css" also opens the next.
    .replace(/([^\s`])[ \t]*```([\w.+-]+)?/g, (_, last, info) => `${last}\n\`\`\`` + (info ? `\n\`\`\`${info}` : ''));
  /** @type {Files} */
  const found = {};
  for (const [, info, body] of text.matchAll(/^```[ \t]*([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm)) {
    const words = info.trim().toLowerCase().split(/[\s:]+/).map(word => word.replace(/^.*\//, ''));
    const name = /** @type {FileName | undefined} */ (words.find(word => files.includes(/** @type {FileName} */ (word))))
      ?? words.map(word => byLanguage[word]).find(Boolean);
    if (name) found[name] = body.replace(/\n$/, '') + '\n';
  }
  return found;
}

/** The files of a repair over the files they fix. @param {Files} current @param {Files} changed @returns {Files} */
export const mergeFiles = (current, changed) => ({ ...current, ...changed });

/** Files as fenced blocks, in the reply format. @param {Files} draft */
export const fenced = draft => files.filter(name => draft[name] !== undefined)
  .map(name => `\`\`\`${name}\n${draft[name]?.replace(/\n$/, '')}\n\`\`\``).join('\n');

const stopwords = new Set(('the and for with that this from into when then than its their them how what which where while ' +
  'also are one two each more less does show shows only same every all any not but can its own').split(' '));

/** Content words of a text, lower-case and without accents. @param {string} text */
export const words = text => (text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter(word => word.length > 2 && !stopwords.has(word));

/**
 * Vizzes to show as examples, best first: by the brief's words that a viz's
 * title, insight and tags share, prefix matches included.
 * @param {string} brief
 * @param {{ id: string, text: string }[]} candidates
 * @param {{ count?: number, exclude?: string[], fallback?: string }} [options]
 * @returns {string[]} ids
 */
export function rankExamples(brief, candidates, { count = 2, exclude = [], fallback = 'mse' } = {}) {
  const query = new Set(words(brief));
  const ranked = candidates.filter(candidate => !exclude.includes(candidate.id)).map(candidate => {
    const vocabulary = words(candidate.text);
    const score = [...query].filter(term => vocabulary.some(word => word.startsWith(term) || term.startsWith(word))).length;
    return { id: candidate.id, score };
  }).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).map(({ id }) => id);
  const chosen = ranked.slice(0, count);
  if (!chosen.length && !exclude.includes(fallback) && candidates.some(candidate => candidate.id === fallback)) chosen.push(fallback);
  return chosen;
}

/**
 * @typedef {{ id: string, title: string, insight: string, notes?: string }} Brief
 */

/** @param {Brief} brief */
export const briefText = brief => [
  `id: ${brief.id}`, `title: ${brief.title}`, `insight: ${brief.insight}`, ...(brief.notes ? [`notes: ${brief.notes}`] : []),
].join('\n');

/**
 * What a model needs to write a viz, as one text: the contract, the vizzes a
 * draft may link to, the lib/ table and the examples. The system prompt of
 * scripts/generate.mjs, and what new_draft gives a chat over MCP.
 * @param {{ contract: string, examples: { id: string, files: Files }[], vizzes: { id: string, title: string }[], lib?: string }} input
 *   vizzes: the ones a draft may link to; lib: the lib/ table of vizzes/INDEX.md
 */
export const briefContext = ({ contract, examples, vizzes, lib }) => [
  contract.trim(),
  '# Vizzes you may link to',
  vizzes.map(viz => `- ${viz.id}: ${viz.title}`).join('\n'),
  ...(lib ? [lib.trim()] : []),
  ...examples.map(example => `# Example: vizzes/${example.id}/\n\n${fenced(example.files)}`),
].join('\n\n');

/**
 * The messages that ask for a new viz.
 * @param {{ contract: string, brief: Brief, examples: { id: string, files: Files }[], vizzes: { id: string, title: string }[], lib?: string }} input
 *   vizzes: the ones a draft may link to; lib: the lib/ table of vizzes/INDEX.md
 */
export function buildMessages({ brief, ...context }) {
  const user = `Write this viz. Reply with the four files as fenced blocks, as the contract says.\n\n${briefText(brief)}`;
  return [{ role: 'system', content: briefContext(context) }, { role: 'user', content: user }];
}

/**
 * The message that asks to fix a draft.
 * @param {string[]} problems
 * @param {Files} draft
 */
export const repairMessage = (problems, draft) => ({
  role: 'user',
  content: [
    'The draft failed these checks:',
    problems.slice(0, 12).map(problem => `- ${problem.slice(0, 600)}`).join('\n'),
    'The current files:',
    fenced(draft),
    'Fix the first problem first and keep what works. Reply with only the files you change, as fenced blocks.',
  ].join('\n\n'),
});

/** Draft tiers, worst first. */
export const tiers = /** @type {const} */ (['broken', 'starts', 'passes', 'typed']);
/** @typedef {typeof tiers[number]} Tier */

/**
 * @param {{ built: boolean, started: boolean, problems: number, typeErrors: number }} result
 *   problems: from viz.yml, the links and the browser checks; typeErrors: from tsc
 * @returns {Tier}
 */
export function tierOf({ built, started, problems, typeErrors }) {
  if (!built || !started) return 'broken';
  if (problems) return 'starts';
  return typeErrors ? 'passes' : 'typed';
}
