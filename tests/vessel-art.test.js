import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import { readRgbaPng } from './helpers/png.js';

test('three distinct full-resolution generated marine materials are runtime assets; angle atlases are archived',()=>{
  const fingerprints=new Set();
  const metadata=JSON.parse(fs.readFileSync(new URL('../assets/generated-art.json',import.meta.url)));
  for(const key of ['marine_painted_metal_v1','marine_teak_deck_v1','marine_cabin_windows_v1']) {
    const data=fs.readFileSync(new URL(ASSET_MANIFEST[key].url));
    assert.ok(data.readUInt32BE(16)>=1024 && data.readUInt32BE(20)>=700);
    assert.ok([2,6].includes(data[25]),'full-color material');
    fingerprints.add(createHash('sha256').update(data).digest('hex'));
    assert.ok(metadata.assets.find(a=>a.file===key+'.png')?.prompt);
  }
  assert.equal(fingerprints.size,3);
  for(const key of ['vessel_coastal_cargo_v1','vessel_harbor_tug_v1','vessel_passenger_ferry_v1']) {
    assert.equal(ASSET_MANIFEST[key],undefined,'do not preload unused angle images');
    assert.equal(metadata.assets.find(a=>a.file===key+'.png').archived,true);
  }
});

test('foam wake has genuine alpha and sufficient resolution for a smooth water decal',()=>{
  const png=readRgbaPng(new URL('../assets/vessel_wake_v1.png',import.meta.url));
  assert.ok(png.width>=768 && png.height>=1536);
  assert.ok(png.ratio>0.2 && png.opaqueRatio>0.1);
  assert.ok(png.corners.every(alpha=>alpha<5));
});
