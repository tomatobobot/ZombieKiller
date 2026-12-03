import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { installBrowser, THREE } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { TerrainScenery, terrainCells } from '../src/world/terrain-scenery.js';
import { horizonTexture, mountainHorizons } from '../src/rendering/atlas.js';
import { disposeBranch } from '../src/rendering/dispose.js';
import { readRgbaPng } from './helpers/png.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('four mountain themes use detailed full-width generated horizons and no primitive cone landmarks',()=>{
  for(const biome of Object.keys(terrainCells)) {
    const ch=CONFIG.CHAPTERS.find(c=>c.biome===biome);app.startChapter(ch.id);
    assert.equal(app.skyGroup.children[0].material.depthWrite,false,'sky dome cannot occlude the panorama edges');
    const cones=[];app.worldGroup.traverse(n=>{if(n.geometry?.type==='ConeGeometry')cones.push(n);});
    assert.equal(cones.length,0,biome);
    const texture=horizonTexture(biome);
    assert.equal(texture.image.width,2172);assert.equal(texture.image.height,724);
    const bytes=fs.readFileSync(new URL(`../assets/${mountainHorizons[biome]}.png`,import.meta.url));
    assert.ok(bytes.readUInt32BE(16)>=2000);
    assert.equal(app.world.terrain.pieces.length,16);
  }
});

test('landmarks reuse a fixed pool, recycle only behind the camera, clear the road and release once',()=>{
  const chapter=CONFIG.CHAPTERS[1],world=new THREE.Group();
  const terrain=new TerrainScenery(world,chapter),pieces=terrain.pieces.slice();
  const near=pieces.find(p=>p.position.z===48);const original=near.position.z;
  terrain.update(48);assert.equal(near.position.z,original,'visible landform must not jump at a grid boundary');
  const far=pieces.find(p=>p.position.z>200);assert.equal(far.visible,false);
  for(let z=48;z<=10000;z+=53) {
    terrain.update(z);assert.deepEqual(terrain.pieces,pieces);
    for(const mesh of pieces) {
      assert.ok(mesh.position.z>=z-55 && mesh.position.z<z-55+terrain.span);
      assert.ok(Math.abs(mesh.position.x)-mesh.scale.x/2>chapter.roadWidth/2+8);
    }
  }
  let disposed=0;pieces[0].geometry.addEventListener('dispose',()=>disposed++);
  disposeBranch(terrain.root);assert.equal(disposed,1);
});

test('rock atlas has transparent padding, four separate complete landforms and clean matte edges',()=>{
  const p=readRgbaPng(new URL('../assets/terrain_cliffs_v1.png',import.meta.url));
  assert.ok(p.ratio>0.35);assert.ok(p.corners.every(a=>a<5));
  for(let row=0;row<2;row++) for(let col=0;col<2;col++) {
    const x=Math.ceil(col*p.width/2),y=Math.ceil(row*p.height/2);
    const width=Math.floor(p.width/2),height=Math.floor(p.height/2);
    const b=p.bounds(x,y,width,height,127);assert.ok(b);
    assert.ok(b.x>x+10 && b.y>y+10);
    assert.ok(b.x+b.width<x+width-10 && b.y+b.height<y+height-10);
  }
  let matte=0;
  for(let i=0;i<p.pixels.length;i+=4) if(p.pixels[i]>180&&p.pixels[i+1]<70&&p.pixels[i+2]<70&&p.pixels[i+3]>128)matte++;
  assert.ok(matte<20,`${matte} red matte pixels`);
});
