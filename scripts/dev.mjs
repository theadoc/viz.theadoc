// Builds the vizzes and serves the site, drafts viewer included, with live reload,
// and the MCP server for chats (scripts/mcp/). `tunnel` also puts the MCP server
// behind a public HTTPS address, so ChatGPT, Gemini or claude.ai can connect.
// Only one dev server runs per checkout: if one is up already (another terminal,
// or one Astro put in the background), this follows its log instead of failing.
import { spawn } from 'node:child_process';
import { buildVizzes } from './build-vizzes.mjs';
import { runningServer } from './dev-server.mjs';
import { rootPath } from './content.mjs';
import { port as mcpPort, runningMcp, token } from './mcp/server.mjs';
import { copy, startTunnel, waitReachable } from './mcp/tunnel.mjs';

const args = process.argv.slice(2);
const tunnel = args.includes('tunnel');
const astroArgs = args.filter(arg => arg !== 'tunnel');

/** @type {import('node:child_process').ChildProcess[]} */
const children = [];
const stop = () => { for (const child of children) child.kill(); };
process.on('exit', stop);
for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM'])) process.on(signal, () => { stop(); process.exit(130); });

const count = await buildVizzes();
console.log(`Built ${count} vizzes into public/frames/ and the graph into public/graph.json.`);

/** @param {{ follow?: boolean }} mode @param {string[]} args */
const astro = ({ follow = false }, ...args) => {
  const child = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', ...args], { cwd: rootPath, stdio: 'inherit' });
  children.push(child);
  // Following another terminal's server may fail; the MCP server and the tunnel go on.
  child.on('exit', code => { if (!follow) process.exit(code ?? 0); });
};

const running = runningServer();
if (running) {
  console.log(`Already running at ${running.url}/ (pid ${running.pid}), drafts viewer at ${running.url}/drafts/`);
  console.log('Following its log. Ctrl+C leaves it running; `npx astro dev stop` stops it.');
  astro({ follow: true }, 'logs', '--follow');
} else {
  astro({}, ...astroArgs);
}

// The MCP server: one per checkout, like the dev server.
const mcp = runningMcp();
const port = mcp?.port ?? mcpPort;
if (mcp) {
  console.log(`MCP server already running (pid ${mcp.pid}) on port ${port}.`);
} else {
  const child = spawn(process.execPath, ['scripts/mcp/server.mjs'], { cwd: rootPath, stdio: 'inherit' });
  children.push(child);
}
const path = `/mcp/${token()}`;

if (tunnel) {
  let origin = process.env.VIZ_MCP_PUBLIC_URL?.replace(/\/$/, '');
  try {
    if (!origin) {
      console.log('Starting a Cloudflare quick tunnel to the MCP server …');
      const started = await startTunnel(port);
      children.push(started.child);
      started.child.on('exit', code => console.error(`The tunnel exited (${code}); chats cannot reach the MCP server now.`));
      origin = started.url;
      if (!await waitReachable(`${origin}${path}`)) console.error('The tunnel is not reachable yet; it may need a little longer.');
    }
    const connector = `${origin}${path}`;
    const copied = await copy(connector);
    console.log(`
  MCP connector  ${connector}${copied ? '   (copied)' : ''}

  Add it as a custom connector (MCP server URL, no authentication):
    ChatGPT    turn on developer mode in the settings, then create a connector
    Gemini     add a custom app in the settings
    claude.ai  Settings → Connectors → Add custom connector
  The address changes on every start: remove the old connector and add this one.
  Drafts land in the drafts viewer, ${(runningServer()?.url ?? 'http://localhost:4321')}/drafts/
`);
  } catch (error) {
    console.error(`No tunnel: ${/** @type {Error} */ (error).message}`);
  }
} else {
  console.log(`MCP for local clients: http://127.0.0.1:${port}${path}  (mise run dev tunnel: for web chats)`);
}
