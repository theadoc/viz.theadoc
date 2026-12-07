// Builds the vizzes and serves the site, drafts viewer included, with live reload.
// Only one dev server runs per checkout: if one is up already (another terminal,
// or one Astro put in the background), this follows its log instead of failing.
import { spawn } from 'node:child_process';
import { buildVizzes } from './build-vizzes.mjs';
import { runningServer } from './dev-server.mjs';
import { rootPath } from './content.mjs';

const count = await buildVizzes();
console.log(`Built ${count} vizzes into public/frames/ and the graph into public/graph.json.`);

const astro = (/** @type {string[]} */ ...args) => {
  const child = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', ...args], { cwd: rootPath, stdio: 'inherit' });
  child.on('exit', code => process.exit(code ?? 0));
};

const running = runningServer();
if (running) {
  console.log(`Already running at ${running.url}/ (pid ${running.pid}), drafts viewer at ${running.url}/drafts/`);
  console.log('Following its log. Ctrl+C leaves it running; `npx astro dev stop` stops it.');
  astro('logs', '--follow');
} else {
  astro(...process.argv.slice(2));
}
