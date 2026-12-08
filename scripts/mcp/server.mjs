// The MCP server, so a web chat (ChatGPT, Gemini, claude.ai) can read the
// vizzes, write drafts and show them. It listens on 127.0.0.1 only; `mise run dev
// tunnel` puts it behind a public HTTPS address. Every path starts with a secret
// token, kept in drafts/.mcp-token, since the tunnel is public. See doc/drafts.md.
//
//   POST /mcp/<token>                        MCP, stateless Streamable HTTP (rpc.mjs)
//   GET  /mcp/<token>/frames/<path>          built frames, for the chat view
//
// VIZ_MCP_PORT (4329 by default) and VIZ_MCP_PUBLIC_URL (an origin, for a stable tunnel).
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createChecker, drafts } from '../draft-check.mjs';
import { handle } from './rpc.mjs';
import { callTool, instructions, tools, viewUri } from './tools.mjs';

export const port = Number(process.env.VIZ_MCP_PORT ?? 4329);
const tokenFile = new URL('.mcp-token', drafts);
const pidFile = new URL('.mcp.json', drafts);
const viewHtml = readFileSync(new URL('view.html', import.meta.url), 'utf8');
const framePath = /^(\.live\/[a-z0-9-]+\.html|[\w-]+_[a-z0-9-]+_\d+\/frame\.html)$/;

/** The secret every path starts with, made once. */
export function token() {
  if (!existsSync(tokenFile)) {
    mkdirSync(drafts, { recursive: true });
    writeFileSync(tokenFile, randomBytes(16).toString('hex') + '\n', { mode: 0o600 });
  }
  return readFileSync(tokenFile, 'utf8').trim();
}

/** The server this checkout runs, if any, from drafts/.mcp.json. @returns {{ pid: number, port: number } | undefined} */
export function runningMcp() {
  try {
    const { pid, port } = JSON.parse(readFileSync(pidFile, 'utf8'));
    process.kill(pid, 0);
    return { pid, port };
  } catch {
    return undefined;
  }
}

/** Who calls, for the drafts' model field: from initialize, else the user agent. @param {string} agent */
function clientOf(agent) {
  const known = [['openai', 'ChatGPT'], ['chatgpt', 'ChatGPT'], ['google', 'Gemini'], ['gemini', 'Gemini'], ['claude', 'Claude'], ['anthropic', 'Claude']];
  const found = known.find(([part]) => agent.toLowerCase().includes(part));
  return found ? found[1] : 'chat';
}

async function main() {
  const secret = token();
  const checker = createChecker();
  /** The client named in the last initialize; one person uses this server. */
  let lastClient = '';

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const prefix = `/mcp/${secret}`;
    if (url.pathname !== prefix && !url.pathname.startsWith(`${prefix}/`)) return response.writeHead(404).end();
    const host = request.headers.host ?? `127.0.0.1:${port}`;
    const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
    const origin = process.env.VIZ_MCP_PUBLIC_URL?.replace(/\/$/, '') ?? `${local ? 'http' : 'https'}://${host}`;

    if (request.method === 'GET' && url.pathname.startsWith(`${prefix}/frames/`)) {
      const path = decodeURIComponent(url.pathname.slice(`${prefix}/frames/`.length));
      if (!framePath.test(path)) return response.writeHead(404).end();
      const html = await readFile(new URL(path, drafts)).catch(() => undefined);
      if (!html) return response.writeHead(404).end();
      return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
    }
    if (url.pathname !== prefix) return response.writeHead(404).end();
    if (request.method !== 'POST') {
      console.log(`mcp: ${request.method} ${request.headers.accept ?? ''} → 405 (no server stream; that is fine)`);
      return response.writeHead(405, { allow: 'POST' }).end();
    }

    let body = '';
    for await (const chunk of request) body += chunk;
    try {
      const parsed = JSON.parse(body);
      if (parsed?.method === 'initialize' && parsed.params?.clientInfo?.name) lastClient = String(parsed.params.clientInfo.name);
    } catch { /* handle() answers a parse error */ }
    const client = lastClient ? clientOf(lastClient) === 'chat' ? lastClient.slice(0, 30) : clientOf(lastClient) : clientOf(request.headers['user-agent'] ?? '');
    const resource = {
      uri: viewUri, name: 'Vizzes', mimeType: 'text/html;profile=mcp-app',
      _meta: { ui: { csp: { frameDomains: [origin] }, prefersBorder: true } },
    };
    // One line per request, so a chat that connects but never calls a tool shows up.
    try {
      const { method, params } = JSON.parse(body);
      if (method !== 'tools/call' && method !== 'ping') console.log(`mcp ${client}: ${method}${method === 'initialize' ? ` (${params?.clientInfo?.name ?? '?'} ${params?.protocolVersion ?? ''})` : ''}`);
    } catch { /* logged by the answer */ }
    const answer = await handle(body, {
      name: 'viz.theadoc', version: '1', instructions, tools,
      callTool: (name, args) => {
        console.log(`mcp ${client}: ${name} ${JSON.stringify(args).slice(0, 160)}`);
        return callTool(name, args, { checker, client, frameUrl: path => `${origin}${prefix}/frames/${path}` });
      },
      resources: () => [resource],
      readResource: uri => uri === viewUri ? { ...resource, text: viewHtml } : undefined,
    });
    if (!answer.body) return response.writeHead(answer.status).end();
    response.writeHead(answer.status, { 'content-type': 'application/json' }).end(JSON.stringify(answer.body));
  });

  server.on('error', error => {
    console.error(/** @type {NodeJS.ErrnoException} */ (error).code === 'EADDRINUSE'
      ? `Port ${port} is taken: is another MCP server running? Set VIZ_MCP_PORT to use another.`
      : String(error));
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => {
    writeFileSync(pidFile, JSON.stringify({ pid: process.pid, port }));
    console.log(`MCP server at http://127.0.0.1:${port}/mcp/${secret}`);
  });
  const stop = async () => {
    rmSync(pidFile, { force: true });
    await checker.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
