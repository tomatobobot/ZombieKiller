import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {TERRAIN_PROFILES} from '../src/data/terrain-profiles.js';
import {frontierMap} from '../src/data/frontier-regions.js';
import {shoreDistance} from '../src/data/waterways.js';
import {bankHeight} from '../src/world/shoreline.js';
import {TerrainScenery} from '../src/world/terrain-scenery.js';
import {horizonTexture,mountainHorizons} from '../src/rendering/atlas.js';
import {disposeBranch} from '../src/rendering/dispose.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());

test('terrain themes use opaque lit geometry and a separate distant panorama',()=>{
  for(const [biome,profile] of Object.entries(TERRAIN_PROFILES)) {
    app.startChapter(CONFIG.CHAPTERS.find(c=>c.biome===biome).id);
    assert.equal(app.skyGroup.children[0].material.depthWrite,false);
    const texture=horizonTexture(biome);
    assert.equal(texture.image.width,2172);assert.equal(texture.image.height,724);
    const key=mountainHorizons[biome] || frontierMap(biome).horizon;
    const bytes=fs.readFileSync(new URL('../assets/'+key+'.png',import.meta.url));
    assert.ok(bytes.readUInt32BE(16)>=2000);
    const terrain=app.world.terrain;
    assert.equal(terrain.pieces.length,16);
    for(const piece of terrain.pieces.filter(m=>m.visible)) {
      assert.ok(piece.material.isMeshStandardMaterial && !piece.material.transparent && piece.material.depthWrite);
      assert.equal(piece.material.map.userData.asset,'terrain_rock_surfaces_v1');
      assert.equal(piece.material.map.userData.cell,profile.cell);
      const heights=piece.geometry.attributes.position.array.filter((_,i)=>i%3===1);
      assert.ok(Math.max(...heights)-Math.min(...heights)>10,biome);
    }
  }
});

test('terrain reuses its pool, only uploads changed chunks and releases geometry once',()=>{
  const chapter=CONFIG.CHAPTERS[1],world=new THREE.Group(),terrain=new TerrainScenery(world,chapter);
  const pieces=terrain.pieces.slice(),near=pieces.find(p=>p.position.z===56);
  const version=near.geometry.attributes.position.version;
  terrain.update(48);
  assert.equal(near.position.z,56);
  assert.equal(near.geometry.attributes.position.version,version);
  for(let z=48;z<=10000;z+=53) {
    terrain.update(z);assert.deepEqual(terrain.pieces,pieces);
    for(const mesh of pieces) {
      assert.ok(mesh.position.z>=z-112 && mesh.position.z<z-112+terrain.span);
      if(mesh.visible) assert.equal(mesh.userData.builtZ,mesh.position.z);
    }
    assert.ok(pieces.filter(m=>m.visible).length<=10);
  }
  let disposed=0;pieces[0].geometry.addEventListener('dispose',()=>disposed++);
  disposeBranch(terrain.root);assert.equal(disposed,1);
});

test('neighboring terrain chunks share edge positions, normals, UVs and a continuous shoreline base',()=>{
  for(const id of [2,6,801]) {
    app.startChapter(id);
    const terrain=app.world.terrain;
    for(const playerZ of [0,570,1111,64]) {
      terrain.update(playerZ);
      for(const side of [-1,1]) {
        const visible=terrain.pieces.filter(m=>m.visible && m.userData.side===side).sort((a,b)=>a.position.z-b.position.z);
        for(const [index,mesh] of visible.entries()) {
          const {attributes:{position,normal,uv,terrainFace},drawRange}=mesh.geometry;
          const columns=drawRange.start/6+1;
          for(let i=columns;i<position.count-columns;i+=columns) {
            const x=position.getX(i),z=mesh.position.z+position.getZ(i);
            const offset=-shoreDistance(x,z,terrain.waterway);
            assert.ok(offset>7);
            assert.ok(Math.abs(position.getY(i)-bankHeight(offset,z,side,terrain.waterway,terrain.section)+.4)<.001);
            assert.equal(terrainFace.getX(i),0);
            assert.equal(terrainFace.getX(i+columns-1),1);
          }
          const next=visible[index+1];
          if(!next) continue;
          for(let col=0;col<columns;col++) {
            const a=position.count-2*columns+col,b=columns+col;
            for(const [name,attribute] of Object.entries({position,normal,uv,terrainFace})) {
              const other=next.geometry.attributes[name];
              for(let axis=0;axis<attribute.itemSize;axis++) {
                const longitudinal=name==='position' && axis===2;
                const left=attribute.array[a*attribute.itemSize+axis]+(longitudinal?mesh.position.z:0);
                const right=other.array[b*attribute.itemSize+axis]+(longitudinal?next.position.z:0);
                assert.ok(Math.abs(left-right)<.0001,id+'/'+side+'/'+name);
              }
            }
          }
        }
      }
    }
  }
});

test('four full-resolution rock materials use an opaque atlas',()=>{
  const image=fs.readFileSync(new URL('../assets/terrain_rock_surfaces_v1.png',import.meta.url));
  assert.ok(image.readUInt32BE(16)/2>=600 && image.readUInt32BE(20)/2>=600);
  assert.equal(image[25],2,'opaque RGB color type');
});
