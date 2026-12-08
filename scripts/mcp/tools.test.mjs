import assert from 'node:assert/strict';
import { test } from 'vitest';
import { tools } from './tools.mjs';

/**
 * Where a schema leaves the subset Gemini's function calling accepts: an object
 * must declare its properties, and additionalProperties is not allowed.
 * @param {any} schema @param {string} path @returns {string[]}
 */
function outside(schema, path) {
  /** @type {string[]} */
  const found = [];
  if ('additionalProperties' in schema) found.push(`${path}: additionalProperties`);
  if (schema.type === 'object') {
    if (!schema.properties || !Object.keys(schema.properties).length) found.push(`${path}: an object without properties`);
    for (const [key, value] of Object.entries(schema.properties ?? {})) found.push(...outside(value, `${path}.${key}`));
    for (const key of schema.required ?? []) if (!(key in (schema.properties ?? {}))) found.push(`${path}: requires undeclared ${key}`);
  }
  if (schema.type === 'array') found.push(...outside(schema.items ?? {}, `${path}[]`));
  if (!schema.type) found.push(`${path}: no type`);
  return found;
}

test('tool schemas stay within what Gemini accepts', () => {
  assert.deepEqual(tools.flatMap(tool => outside(tool.inputSchema, tool.name)), []);
});
