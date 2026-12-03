import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, realpath } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { preferredEncodings, selectRepresentation } from '../scripts/http-compression.js';

test('compression negotiation respects quality values and explicitly disabled encodings', () => {
  assert.deepEqual(preferredEncodings(), []);
  assert.deepEqual(preferredEncodings('gzip, br'), ['br', 'gzip']);
  assert.deepEqual(preferredEncodings('gzip;q=1, br;q=0.5'), ['gzip', 'br']);
  assert.deepEqual(preferredEncodings('br;q=0, *;q=1'), ['gzip']);
  assert.deepEqual(preferredEncodings('gzip;q=0,br;q=0'), []);
});

test('preview falls back to gzip or the original file when a sidecar is absent', async () => {
  const directory = await realpath(await mkdtemp(path.join(os.tmpdir(), 'zombie-http-test-')));
  const filename = path.join(directory, 'game.js');
  const inside = candidate => candidate.startsWith(directory + path.sep);
  try {
    await writeFile(filename, 'game');
    assert.equal((await selectRepresentation(filename, 'br,gzip', inside)).encoding, undefined);
    await writeFile(filename + '.gz', 'gz');
    assert.equal((await selectRepresentation(filename, 'br,gzip', inside)).encoding, 'gzip');
    await writeFile(filename + '.br', 'br');
    assert.equal((await selectRepresentation(filename, 'br,gzip', inside)).encoding, 'br');
    assert.equal((await selectRepresentation(filename, 'br;q=0,gzip;q=0', inside)).filename, filename);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
