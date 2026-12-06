// Checks every viz and question: schemas, parameter declarations and links.
import { loadContent } from './content.mjs';

const { nodes, edges, problems } = await loadContent();
if (problems.length) {
  console.error(`${problems.length} problem${problems.length === 1 ? '' : 's'}:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
const vizzes = nodes.filter(node => node.kind === 'viz').length;
console.log(`Content is valid: ${vizzes} vizzes, ${nodes.length - vizzes} question${nodes.length - vizzes === 1 ? "" : "s"}, ${edges.length} edges.`);
