// Checks every viz and question: schemas, parameter declarations and links,
// and that vizzes/INDEX.md is current.
import { readFile } from 'node:fs/promises';
import { catalog } from './catalog.mjs';
import { loadContent, root } from './content.mjs';

const { nodes, edges, problems } = await loadContent();
if (problems.length) {
  console.error(`${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (await readFile(new URL('vizzes/INDEX.md', root), 'utf8').catch(() => '') !== await catalog()) {
  console.error('vizzes/INDEX.md is stale: run npm run catalog.');
  process.exit(1);
}
const vizzes = nodes.filter(node => node.kind === 'viz').length;
console.log(`Content is valid: ${vizzes} vizzes, ${nodes.length - vizzes} question${nodes.length - vizzes === 1 ? "" : "s"}, ${edges.length} edges.`);
