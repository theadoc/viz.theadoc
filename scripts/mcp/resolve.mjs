// How a chat names a viz or a question: an id, a rough name ("the MSE one"),
// a page address with values, or a draft key. Pure, so it is tested alone
// (resolve.test.mjs); scripts/mcp/tools.mjs reads the content and the drafts.
import { linksOf } from '../../app/graph.ts';
import { fromQuery } from '../../app/params.ts';

/** @typedef {import('../../app/graph.ts').GraphNode} GraphNode */
/** @typedef {import('../../app/graph.ts').GraphEdge} GraphEdge */
/** @typedef {import('../../app/params.ts').Values} Values */

/**
 * What a reference resolved to. `values` come from an address; `candidates`
 * are offered instead when a name fits several nodes about equally.
 * @typedef {{ node?: GraphNode, draft?: string, values?: Values, candidates?: GraphNode[], via?: 'id' | 'address' | 'draft' | 'name' }} Resolved
 */

const filler = new Set(('the a an one ones of on for about in to and that this with viz vizzes vis visualisation ' +
  'visualization visualizations visualisations chart picture thing graph plot demo show shows how what does do is').split(' '));

/** Lower-case words without accents or punctuation. @param {string} text */
export const tokens = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Trigram similarity of two words, 0 to 1. @param {string} a @param {string} b */
export function similarity(a, b) {
  const grams = (/** @type {string} */ word) => {
    const padded = `  ${word} `;
    return new Set(Array.from({ length: padded.length - 2 }, (_, i) => padded.slice(i, i + 3)));
  };
  const x = grams(a), y = grams(b);
  let shared = 0;
  for (const gram of x) if (y.has(gram)) shared++;
  return (2 * shared) / (x.size + y.size);
}

/**
 * The words a node is known by: its id, title and tags, each word and each
 * pair of neighbours joined ("k space" also as "kspace"), and acronyms of the
 * title and of multi-word tags ("mean squared error" → "mse").
 * @param {GraphNode} node
 */
function vocabulary(node) {
  /** @type {Map<string, number>} word → weight: names count more than tags */
  const known = new Map();
  /** @param {string[]} words @param {number} weight */
  const add = (words, weight) => {
    words.forEach((word, i) => {
      known.set(word, Math.max(known.get(word) ?? 0, weight));
      if (i > 0) known.set(words[i - 1] + word, Math.max(known.get(words[i - 1] + word) ?? 0, weight));
    });
    const content = words.filter(word => !filler.has(word));
    if (content.length > 1) known.set(content.map(word => word[0]).join(''), Math.max(known.get(content.map(word => word[0]).join('')) ?? 0, weight));
  };
  add(node.id.split('-'), 1);
  add(tokens(node.title), 1);
  for (const tag of node.tags) add(tokens(tag), 0.8);
  return known;
}

/**
 * Neighbouring words that the node knows as one, joined: "eigen vectors" → "eigenvectors".
 * @param {string[]} words @param {Map<string, number>} known
 */
function joined(words, known) {
  /** @type {string[]} */
  const out = [];
  for (let i = 0; i < words.length; i++) {
    if (i + 1 < words.length && known.has(words[i] + words[i + 1])) out.push(words[i] + words[++i]);
    else out.push(words[i]);
  }
  return out;
}

/**
 * How well `query` names `node`, 0 to 1: the share of the query's words found
 * among the node's, exactly, as a prefix, or close enough for a typo.
 * @param {string} query @param {GraphNode} node
 */
export function score(query, node) {
  const known = vocabulary(node);
  const words = joined(tokens(query).filter(word => !filler.has(word)), known);
  if (!words.length) return 0;
  let total = 0;
  for (const word of words) {
    let best = 0;
    for (const [name, weight] of known) {
      let fit = 0;
      if (name === word) fit = 1;
      else if (word.length >= 3 && name.startsWith(word)) fit = 0.85;
      else if (name.length >= 4 && word.startsWith(name)) fit = 0.75;
      else if (word.length >= 4 && name.length >= 4) {
        const close = similarity(word, name);
        if (close >= 0.5) fit = close * 0.8;
      }
      best = Math.max(best, fit * weight);
    }
    total += best;
  }
  return total / words.length;
}

/**
 * The share of a node's id that `query` names, 0 to 1: "squared errors" names
 * all of squared-errors but only part of covariance-squared-errors.
 * @param {string} query @param {GraphNode} node
 */
export function cover(query, node) {
  const words = joined(tokens(query), vocabulary(node));
  const parts = node.id.split('-').filter(part => !filler.has(part));
  const named = parts.filter(part => words.some(word => word === part ||
    (word.length >= 3 && part.startsWith(word)) || (word.length >= 4 && part.length >= 4 && similarity(word, part) >= 0.6)));
  return parts.length ? named.length / parts.length : 0;
}

/**
 * Nodes ranked by how well `query` names them, best first: by `score`, then
 * by `cover`, so the node a name fits whole wins over ones it only touches.
 * @param {string} query @param {GraphNode[]} nodes @param {{ min?: number, kind?: GraphNode['kind'] }} [options]
 */
export function rank(query, nodes, { min = 0.3, kind } = {}) {
  return nodes.filter(node => !kind || node.kind === kind)
    .map(node => {
      const fit = score(query, node);
      return { node, score: fit, rank: fit + 0.2 * cover(query, node) };
    })
    .filter(entry => entry.score >= min)
    .sort((a, b) => b.rank - a.rank || a.node.id.localeCompare(b.node.id));
}

/**
 * Reads a page address of the site, on any host: `/v/<id>/?a=4`, `/q/<id>/`,
 * `/map/#/n/<id>?a=4`, `#/v/<id>?a=4`, or the drafts viewer's `/drafts/#<key>`.
 * @param {string} text
 * @returns {{ id: string, query: string } | { draft: string } | undefined}
 */
export function parseAddress(text) {
  const trimmed = text.trim();
  if (!/^(https?:\/\/|\/|#\/|localhost)/.test(trimmed)) return;
  let url;
  try {
    url = new URL(trimmed.startsWith('localhost') ? `http://${trimmed}` : trimmed, 'http://localhost');
  } catch {
    return;
  }
  if (/^\/drafts\/?$/.test(url.pathname) && url.hash.length > 1) return { draft: decodeURIComponent(url.hash.slice(1)) };
  const hash = /^#\/[nv]\/([a-z0-9-]+)(?:\?(.*))?$/.exec(url.hash);
  if (hash) return { id: hash[1], query: hash[2] ?? '' };
  const page = /^\/[vq]\/([a-z0-9-]+)\/?$/.exec(url.pathname);
  if (page) return { id: page[1], query: url.search.slice(1) };
}

/**
 * Resolves what a chat calls a viz, a question or a draft.
 * @param {string} reference
 * @param {{ nodes: GraphNode[], drafts?: string[], kind?: GraphNode['kind'] }} known
 *   drafts: the keys of active drafts; kind: only vizzes or only questions
 * @returns {Resolved}
 */
export function resolve(reference, { nodes, drafts = [], kind }) {
  const text = reference.trim();
  const fits = (/** @type {GraphNode} */ node) => !kind || node.kind === kind;
  if (drafts.includes(text)) return { draft: text, via: 'draft' };
  const exact = nodes.find(node => node.id === text && fits(node));
  if (exact) return { node: exact, via: 'id' };
  const address = parseAddress(text);
  if (address && 'draft' in address) return drafts.includes(address.draft) ? { draft: address.draft, via: 'draft' } : {};
  if (address) {
    const node = nodes.find(candidate => candidate.id === address.id && fits(candidate));
    if (!node) return {};
    return { node, via: 'address', ...(node.kind === 'viz' && address.query ? { values: fromQuery(node.params, address.query) } : {}) };
  }
  // A draft's own id, as the chat that wrote it may call it.
  const draft = [...drafts].reverse().find(key => key.endsWith(`_${text}`));
  if (draft && !nodes.some(node => node.id === text)) return { draft, via: 'draft' };
  const ranked = rank(text, nodes, { kind });
  if (!ranked.length) return {};
  // A viz and a question of the same name are told apart by what is asked for.
  const [best] = ranked;
  const next = ranked.find(entry => entry !== best && entry.node.kind === best.node.kind);
  // Clear: a good fit, and either alone or well ahead of the next of its kind.
  if (best.score >= 0.6 && (!next || best.rank - next.rank >= 0.15)) return { node: best.node, via: 'name' };
  return { candidates: ranked.slice(0, 5).map(entry => entry.node) };
}

/**
 * What the site has on a topic: the best fitting nodes, and for each fitting
 * question its reading path, the nodes its arrows point to, in link order.
 * @param {string} query
 * @param {GraphNode[]} nodes
 * @param {GraphEdge[]} edges
 */
export function find(query, nodes, edges) {
  // On a topic, a question that fits as well as a viz comes first: it leads to the others.
  const ranked = rank(query, nodes, { min: 0.35 })
    .sort((a, b) => b.score - a.score || (a.node.kind === 'question' ? -1 : 0) + (b.node.kind === 'question' ? 1 : 0) || b.rank - a.rank)
    .slice(0, 12);
  const byId = new Map(nodes.map(node => [node.id, node]));
  /** The nodes an arrow leads to from `id`, in the order its file links them. @param {string} id */
  const next = id => {
    const node = byId.get(id);
    return (node ? linksOf(node) : []).map(link => link.to)
      .filter(to => edges.some(edge => (edge.source === id && edge.target === to) || (edge.arrows === 'both' && edge.target === id && edge.source === to)));
  };
  /** The questions that lead to a viz. @param {string} id */
  const askedBy = id => edges.filter(edge => edge.target === id && byId.get(edge.source)?.kind === 'question').map(edge => edge.source);
  return ranked.map(({ node, score }) => ({
    node, score: Math.round(score * 100) / 100,
    ...(node.kind === 'question' ? { leadsTo: next(node.id) } : { askedBy: askedBy(node.id), leadsTo: next(node.id) }),
  }));
}

/** One line per node, for a chat to resolve names itself. @param {GraphNode[]} nodes */
export function catalogLines(nodes) {
  return nodes.map(node => {
    const links = node.links.map(link => `${link.direction && link.direction !== 'forward' ? `${link.direction}:` : ''}${link.to}`).join(' ');
    return node.kind === 'viz'
      ? `viz ${node.id} | ${node.title} | ${node.insight} | tags: ${node.tags.join(', ')}${links ? ` | → ${links}` : ''}`
      : `question ${node.id} | ${node.title} | tags: ${node.tags.join(', ')}${node.steps ? ` | steps: ${node.steps.map(step => step.viz).join(' ')}` : ''}${links ? ` | → ${links}` : ''}`;
  }).join('\n');
}
