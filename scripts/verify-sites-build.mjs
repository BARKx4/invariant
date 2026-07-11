/* global Request, Response, console, process */

import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const clientEntry = resolve(root, 'dist', 'client', 'index.html');
const workerEntry = resolve(root, 'dist', 'server', 'index.js');
const sourceManifest = resolve(root, '.openai', 'hosting.json');
const builtManifest = resolve(root, 'dist', '.openai', 'hosting.json');

await Promise.all(
  [clientEntry, workerEntry, builtManifest].map((path) => access(path)),
);

const sourceManifestData = JSON.parse(await readFile(sourceManifest, 'utf8'));
const builtManifestData = JSON.parse(await readFile(builtManifest, 'utf8'));

assert.deepEqual(Object.keys(sourceManifestData).sort(), [
  'd1',
  'project_id',
  'r2',
]);
assert.equal(typeof sourceManifestData.project_id, 'string');
assert.ok(sourceManifestData.project_id.length > 0);
assert.strictEqual(sourceManifestData.d1, null);
assert.strictEqual(sourceManifestData.r2, null);

assert.deepEqual(builtManifestData, sourceManifestData);

const moduleUrl = `${pathToFileURL(workerEntry).href}?verification=${Date.now()}`;
const { default: worker } = await import(moduleUrl);
const request = new Request('https://invariant.example/?thought=continuance');
const response = new Response('field', { status: 203 });
let observed;
const result = await worker.fetch(request, {
  ASSETS: {
    async fetch(candidate) {
      observed = candidate;
      return response;
    },
  },
});

assert.strictEqual(observed, request);
assert.strictEqual(result, response);
console.log('Sites artifact verified.');
