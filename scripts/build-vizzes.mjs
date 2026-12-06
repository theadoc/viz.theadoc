// Builds every viz into one self-contained, sandboxable HTML file under
// public/frames/, and the graph into public/graph.json. See doc/frame.md.
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { loadContent, root, rootPath } from './content.mjs';

const out = new URL('public/', root);
const bootstrap = fileURLToPath(new URL('frame/bootstrap.js', root));
const libFolder = fileURLToPath(new URL('lib/', root));

/** Library stylesheets, with their WOFF2 fonts inlined since frames load nothing. */
const libraryStyles = { katex: 'katex/dist/katex.min.css' };

/** @param {string[]} libraries */
async function stylesFor(libraries) {
  const parts = [];
  for (const name of libraries) {
    const path = libraryStyles[/** @type {keyof typeof libraryStyles} */ (name)];
    if (!path) continue;
    const file = fileURLToPath(new URL(`node_modules/${path}`, root));
    const folder = pathToFileURL(dirname(file) + '/');
    const css = await readFile(file, 'utf8');
    const fonts = new Map();
    for (const [, font] of css.matchAll(/url\(([^)]+\.woff2)\)/g)) {
      fonts.set(font, (await readFile(new URL(font, folder))).toString('base64'));
    }
    parts.push(css.replace(/url\(([^)]+\.woff2)\) format\("woff2"\)(?:,url\([^)]+\) format\("[^"]+"\))*/g,
      (_, font) => `url(data:font/woff2;base64,${fonts.get(font)}) format("woff2")`));
  }
  return parts.join('\n');
}

/**
 * Bundles the bootstrap and a viz into one script. A viz may import `viz`, its
 * declared libraries, files in its own folder and modules under lib/.
 * @param {string} folder path ending in a slash
 * @param {string[]} libraries
 */
async function bundle(folder, libraries) {
  const entry = folder + 'viz.js';
  const { outputFiles } = await build({
    stdin: { contents: `import ${JSON.stringify(bootstrap)};\nimport ${JSON.stringify(entry)};`, resolveDir: rootPath, loader: 'js' },
    bundle: true, format: 'iife', platform: 'browser', target: 'es2022',
    write: false, minify: true, legalComments: 'none', logLevel: 'silent',
    plugins: [{
      name: 'viz-imports',
      setup(builder) {
        builder.onResolve({ filter: /.*/ }, args => {
          const importer = args.importer;
          if (!importer.startsWith(folder) && !importer.startsWith(libFolder)) return;
          const shown = relative(rootPath, importer);
          if (args.path === 'viz') return { path: bootstrap };
          if (args.path.startsWith('.')) {
            const target = resolve(args.resolveDir, args.path);
            const home = importer.startsWith(folder) ? folder : libFolder;
            if (!target.startsWith(home) && !target.startsWith(libFolder)) {
              return { errors: [{ text: `${shown} imports "${args.path}" from outside its folder and lib/.` }] };
            }
            return;
          }
          const name = args.path.split('/')[0];
          if (!libraries.includes(name)) {
            return { errors: [{ text: `${shown} imports "${args.path}". Declare "${name}" in libraries, or import only viz, lib/ and its own files.` }] };
          }
        });
      },
    }],
  });
  return outputFiles[0].text;
}

const escapeHTML = (/** @type {string} */ text) =>
  text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] ?? char);
/** JSON inside <script> must not close the element. */
const scriptJSON = (/** @type {unknown} */ value) => JSON.stringify(value).replace(/</g, '\\u003c');

const policy = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'font-src data:', "form-action 'none'", "base-uri 'none'",
].join('; ');

/**
 * @param {{ id: string, title: string, params: object, styles: string, markup: string, code: string }} viz
 */
function frame({ id, title, params, styles, markup, code }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="${escapeHTML(policy)}">
<title>${escapeHTML(title)}</title><style>${styles}</style></head>
<body>${markup}
<script type="application/json" id="viz-spec">${scriptJSON({ id, params })}</script>
<script>${code.replace(/<\/script/gi, '<\\/script')}</script></body></html>
`;
}

/**
 * One viz as a self-contained frame. Throws esbuild's errors when it does not bundle.
 * @param {{ folder: URL, viz: import('../app/graph.ts').VizNode, libraries: string[] }} source
 *   folder: vizzes/<id>/ or a draft's folder, ending in a slash
 */
export async function buildFrame({ folder, viz, libraries }) {
  const read = async (/** @type {string} */ file) =>
    existsSync(new URL(file, folder)) ? readFile(new URL(file, folder), 'utf8') : '';
  return frame({
    id: viz.id, title: viz.title, params: viz.params,
    styles: [await stylesFor(libraries), await readFile(new URL('frame/frame.css', root), 'utf8'), await read('viz.css')].join('\n'),
    markup: await read('viz.html'),
    code: await bundle(fileURLToPath(folder), libraries),
  });
}

/**
 * esbuild's errors, or any other error, as one line.
 * @param {unknown} error
 */
export function buildErrors(error) {
  const errors = /** @type {{ errors?: { text: string, location?: { file: string, line: number } }[] }} */ (error).errors;
  return errors?.map(e => `${e.text}${e.location ? ` (${e.location.file}:${e.location.line})` : ''}`).join('; ') ?? String(error);
}

/** @param {{ only?: string[] }} [options] */
export async function buildVizzes({ only } = {}) {
  const content = await loadContent();
  if (content.problems.length) throw new Error(`Content problems:\n- ${content.problems.join('\n- ')}`);
  const vizzes = content.nodes.filter(node => node.kind === 'viz');
  if (!only) await rm(new URL('frames/', out), { recursive: true, force: true });
  await mkdir(new URL('frames/', out), { recursive: true });
  const failures = [];
  for (const viz of vizzes) {
    if (only && !only.includes(viz.id)) continue;
    try {
      const html = await buildFrame({ folder: new URL(`vizzes/${viz.id}/`, root), viz, libraries: content.libraries[viz.id] });
      await writeFile(new URL(`frames/${viz.id}.html`, out), html);
    } catch (error) {
      failures.push(`${viz.id}: ${buildErrors(error)}`);
    }
  }
  /** @type {import('../app/graph.ts').Graph} */
  const graph = { nodes: content.nodes, edges: content.edges };
  await writeFile(new URL('graph.json', out), JSON.stringify(graph));
  if (failures.length) throw new Error(`Could not build:\n- ${failures.join('\n- ')}`);
  return vizzes.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = await buildVizzes();
  console.log(`Built ${count} vizzes into public/frames/ and the graph into public/graph.json.`);
}

