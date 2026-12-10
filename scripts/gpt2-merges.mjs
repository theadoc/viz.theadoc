// Writes vizzes/text-to-tokens/merges.json: the first merges of GPT-2's
// byte-pair encoding, in the order GPT-2 learned them. Each one is a real,
// smaller tokenizer; a token's GPT-2 id is 256 + its merge's rank.
//   node scripts/gpt2-merges.mjs <path to GPT-2's vocab.bpe> [count]
// vocab.bpe is at https://openaipublic.blob.core.windows.net/gpt-2/models/124M/vocab.bpe
// (Modified MIT License, vizzes/text-to-tokens/LICENSE-gpt-2).
import { readFile, writeFile } from 'node:fs/promises';

const [source, count = '5000'] = process.argv.slice(2);
if (!source) throw new Error('usage: node scripts/gpt2-merges.mjs <vocab.bpe> [count]');
const lines = (await readFile(source, 'utf8')).split('\n').slice(1).filter(Boolean);
const merges = lines.slice(0, Number(count));
await writeFile(new URL('../vizzes/text-to-tokens/merges.json', import.meta.url), JSON.stringify(merges) + '\n');
console.log(`Wrote the first ${merges.length} of ${lines.length} merges.`);
