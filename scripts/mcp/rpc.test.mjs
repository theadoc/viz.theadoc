import assert from 'node:assert/strict';
import { test } from 'vitest';
import { handle, protocols } from './rpc.mjs';

/** @type {import('./rpc.mjs').Server} */
const server = {
  name: 'test', version: '1', instructions: 'Use the tools.',
  tools: [{ name: 'echo' }],
  callTool: async (name, args) => ({ content: [{ type: 'text', text: `${name} ${JSON.stringify(args)}` }] }),
  resources: () => [{ uri: 'ui://x' }],
  readResource: uri => uri === 'ui://x' ? { uri, text: '<p>' } : undefined,
};
const call = (/** @type {object} */ message) => handle(JSON.stringify({ jsonrpc: '2.0', ...message }), server);

test('initialize keeps a known protocol and offers the newest for an unknown one', async () => {
  const known = await call({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
  assert.equal(/** @type {any} */ (known.body).result.protocolVersion, '2025-06-18');
  assert.equal(/** @type {any} */ (known.body).result.instructions, 'Use the tools.');
  const unknown = await call({ id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
  assert.equal(/** @type {any} */ (unknown.body).result.protocolVersion, protocols[0]);
});

test('tools and resources', async () => {
  assert.deepEqual(/** @type {any} */ ((await call({ id: 1, method: 'tools/list' })).body).result, { tools: [{ name: 'echo' }] });
  const called = /** @type {any} */ ((await call({ id: 2, method: 'tools/call', params: { name: 'echo', arguments: { a: 1 } } })).body);
  assert.equal(called.result.content[0].text, 'echo {"a":1}');
  assert.equal(/** @type {any} */ ((await call({ id: 3, method: 'resources/read', params: { uri: 'ui://x' } })).body).result.contents[0].text, '<p>');
  assert.equal(/** @type {any} */ ((await call({ id: 4, method: 'resources/read', params: { uri: 'ui://y' } })).body).error.code, -32002);
});

test('notifications, unknown methods and bad requests', async () => {
  assert.deepEqual(await call({ method: 'notifications/initialized' }), { status: 202 });
  assert.equal(/** @type {any} */ ((await call({ id: 1, method: 'nope' })).body).error.code, -32601);
  assert.equal(/** @type {any} */ ((await handle('{', server)).body).error.code, -32700);
  assert.equal(/** @type {any} */ ((await handle('{"id":1}', server)).body).error.code, -32600);
});
