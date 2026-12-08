// MCP over stateless Streamable HTTP: one JSON-RPC message per POST, one JSON
// answer, as ../schule.theadoc/src/mcp.rs does. Pure, so rpc.test.mjs runs it
// with stand-in tools.

export const protocols = ['2025-11-25', '2025-06-18', '2025-03-26'];

/**
 * @typedef {{
 *   name: string, version: string, instructions: string,
 *   tools: object[],
 *   callTool: (name: string, args: Record<string, any>) => Promise<object>,
 *   resources: () => object[],
 *   readResource: (uri: string) => object | undefined,
 * }} Server
 */

/** @param {unknown} id @param {number} code @param {string} message */
const error = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

/**
 * Answers one JSON-RPC message.
 * @param {string} body the request body
 * @param {Server} server
 * @returns {Promise<{ status: number, body?: object }>} 202 without a body for a notification
 */
export async function handle(body, server) {
  /** @type {any} */
  let message;
  try {
    message = JSON.parse(body);
  } catch {
    return { status: 200, body: error(null, -32700, 'Parse error') };
  }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') return { status: 200, body: error(message?.id, -32600, 'Invalid Request') };
  if (!('id' in message)) return { status: 202 };
  const { id, method, params = {} } = message;
  /** @type {object} */
  let result;
  switch (method) {
    case 'initialize': {
      const requested = params.protocolVersion;
      result = {
        protocolVersion: protocols.includes(requested) ? requested : protocols[0],
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: server.name, version: server.version },
        instructions: server.instructions,
      };
      break;
    }
    case 'ping':
      result = {};
      break;
    case 'tools/list':
      result = { tools: server.tools };
      break;
    case 'tools/call':
      result = await server.callTool(String(params.name ?? ''), params.arguments ?? {});
      break;
    case 'resources/list':
      result = { resources: server.resources() };
      break;
    case 'resources/read': {
      const found = server.readResource(String(params.uri ?? ''));
      if (!found) return { status: 200, body: error(id, -32002, 'Resource not found') };
      result = { contents: [found] };
      break;
    }
    default:
      return { status: 200, body: error(id, -32601, 'Method not found') };
  }
  return { status: 200, body: { jsonrpc: '2.0', id, result } };
}
