import { viz } from 'viz';
import merges from './merges.json';

// GPT-2's byte-pair encoding, cut to its first merges (merges.json, see
// scripts/gpt2-merges.mjs). Text is split into words, each word into bytes,
// and the learned merges glue neighbouring pieces in the order GPT-2 learned them.

/** @type {Record<string, string>} */
const samples = {
  english: 'Tokenizers split unusual words into pieces.',
  german: 'Die Donaudampfschifffahrt fährt.',
  code: 'for (let i = 0; i < n; i++) {}',
  emoji: 'I love 🍕 and 🐈!',
};

// GPT-2 writes each byte as a printable character, so merges are plain text.
const printable = [...range(33, 126), ...range(161, 172), ...range(174, 255)];
/** @type {string[]} */
const byteChar = [];
/** @type {number[]} the GPT-2 id of each byte */
const byteId = [];
let extra = 0;
for (let byte = 0; byte < 256; byte++) {
  byteChar[byte] = String.fromCodePoint(printable.includes(byte) ? byte : 256 + extra++);
}
[...printable, ...range(0, 255).filter(byte => !printable.includes(byte))].forEach((byte, id) => { byteId[byte] = id; });
const charByte = new Map(byteChar.map((char, byte) => [char, byte]));

const rank = new Map(/** @type {string[]} */ (merges).map((pair, index) => [pair, index]));
const words = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

/** @param {number} from @param {number} to */
function range(from, to) { return Array.from({ length: to - from + 1 }, (_, i) => from + i); }

/**
 * @param {string} text
 * @param {number} allowed how many merges, in order, may be used
 * @returns {{ token: string, id: number }[]}
 */
function tokenize(text, allowed) {
  return (text.match(words) ?? []).flatMap(word => {
    let parts = [...encoder.encode(word)].map(byte => byteChar[byte]);
    for (;;) {
      let best = -1, at = -1;
      for (let i = 0; i < parts.length - 1; i++) {
        const r = rank.get(`${parts[i]} ${parts[i + 1]}`);
        if (r !== undefined && r < allowed && (best < 0 || r < best)) { best = r; at = i; }
      }
      if (at < 0) break;
      parts = [...parts.slice(0, at), parts[at] + parts[at + 1], ...parts.slice(at + 2)];
    }
    return parts.map(part => ({
      token: part,
      id: part.length === 1 ? byteId[/** @type {number} */ (charByte.get(part))] : 256 + /** @type {number} */ (rank.get(mergeOf(part))),
    }));
  });
}

/** @type {Map<string, string>} the merge that made each merged token */
const made = new Map(/** @type {string[]} */ (merges).map(pair => [pair.replace(' ', ''), pair]));
/** @param {string} token */
function mergeOf(token) { return /** @type {string} */ (made.get(token)); }

/** What a token shows: its text, or its bytes in hex when it holds part of a character. @param {string} token */
function label(token) {
  const bytes = Uint8Array.from([...token].map(char => /** @type {number} */ (charByte.get(char))));
  try {
    return decoder.decode(bytes).replace(/ /g, '␣');
  } catch {
    return [...bytes].map(byte => byte.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  }
}

const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#tokens'));
const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
const characters = /** @type {HTMLOutputElement} */ (document.querySelector('#characters'));
const count = /** @type {HTMLOutputElement} */ (document.querySelector('#count'));
const style = getComputedStyle(document.body);
const hues = [200, 30, 140, 330, 260, 90];

function draw() {
  const text = samples[String(viz.values.text)];
  const tokens = tokenize(text, Number(viz.values.merges));
  characters.value = String([...text].length);
  count.value = String(tokens.length);

  const ratio = devicePixelRatio;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  // Shrink the type until every token fits.
  for (let size = 26; size >= 9; size--) {
    const boxes = layout(tokens, size, width);
    const bottom = boxes.length ? Math.max(...boxes.map(box => box.y + box.h)) : 0;
    if (bottom <= height - 4 || size === 9) {
      const top = Math.max(4, (height - bottom) / 2);
      for (const [index, box] of boxes.entries()) {
        const hue = hues[index % hues.length];
        context.fillStyle = `hsl(${hue} 70% 90%)`;
        context.strokeStyle = `hsl(${hue} 45% 55%)`;
        context.beginPath();
        context.roundRect(box.x, box.y + top, box.w, box.h, 5);
        context.fill();
        context.stroke();
        context.fillStyle = style.getPropertyValue('--ink') || '#222';
        context.font = `${size}px system-ui, sans-serif`;
        context.textAlign = 'center';
        context.fillText(box.text, box.x + box.w / 2, box.y + top + size * 1.05);
        context.fillStyle = style.getPropertyValue('--muted') || '#777';
        context.font = `${Math.round(size * 0.5)}px ui-monospace, monospace`;
        context.fillText(String(box.id), box.x + box.w / 2, box.y + top + size * 1.75);
      }
      return;
    }
  }
}

/**
 * @param {{ token: string, id: number }[]} tokens
 * @param {number} size
 * @param {number} width
 */
function layout(tokens, size, width) {
  const gap = size * 0.25, pad = size * 0.3, h = size * 2.05;
  let x = gap, y = 0;
  return tokens.map(token => {
    const text = label(token.token);
    context.font = `${size}px system-ui, sans-serif`;
    const textWidth = context.measureText(text).width;
    context.font = `${Math.round(size * 0.5)}px ui-monospace, monospace`;
    const w = Math.max(textWidth, context.measureText(String(token.id)).width) + 2 * pad;
    if (x + w > width - gap && x > gap) { x = gap; y += h + gap; }
    const box = { x, y, w, h, text, id: token.id };
    x += w + gap;
    return box;
  });
}

new ResizeObserver(draw).observe(canvas);
viz.subscribe(draw);
