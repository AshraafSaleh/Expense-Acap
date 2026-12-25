import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildServiceWorker } from '../scripts/build-sw.mjs';

test('sw.js matches the current files (run "npm run build" if this fails)', async () => {
  const saved = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  assert.equal(saved, await buildServiceWorker());
});
