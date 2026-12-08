import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {surfaceMode} from '../src/data/surface-modes.js';
import {WATERWAYS,LAVA_CHANNEL,shoreDistance} from '../src/data/waterways.js';
import {tourMapsByBiome} from '../src/data/tour-maps.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
const chapterFor=biome=>CONFIG.CHAPTERS.find(c=>c.biome===biome).id;
const flatFloors=()=>app.worldGroup.children.filter(n=>n.geometry?.type==='PlaneGeometry' && n.geometry.parameters.width===360);

test('all chapters have an explicit surface mode; missing liquid profiles and unknown surfaces fail early',()=>{
  for(const chapter of CONFIG.CHAPTERS) assert.ok(surfaceMode(CONFIG.BIOMES[chapter.biome]));
  assert.throws(()=>surfaceMode({id:'new_lake',surface:'water'}),/Missing waterway profile/);
  assert.throws(()=>surfaceMode({id:'new_theme',surface:'unknown'}),/Unknown scene surface/);
  for(const biome of Object.values(CONFIG.BIOMES)) {
    app.startChapter(chapterFor(biome.id));const mode=surfaceMode(biome);
    assert.equal(!!app.world.river,mode==='river');assert.equal(!!app.world.lava,mode==='lava');
    assert.equal(!!app.world.gridTexture,mode==='grid');
    assert.equal(flatFloors().length,mode==='ground' || mode==='grid'?1:0,biome.id);
  }
});

test('orbital scenes keep volumetric stars but no sliding star floor; only the virtual grid scrolls and freezes in menus',()=>{
  app.startChapter(8);
  assert.equal(flatFloors().length,0);assert.ok(app.skyGroup.children.filter(n=>n.isSprite).length>=65);
  for(const biome of ['neon_cyber','overgrown_city','crystal_cavern']) {
    app.startChapter(chapterFor(biome));const map=flatFloors()[0].material.map,before=map.offset.clone();
    app.world.updateEnvironment(.5);
    if(biome==='neon_cyber') assert.ok(map.offset.distanceTo(before)>0);
    else assert.deepEqual(map.offset,before,'solid land must remain stationary');
    const playing=map.offset.clone();
    for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.world.updateEnvironment(3);assert.deepEqual(map.offset,playing);}
  }
});

test('river and lava decorations stand on dry foundations embedded in the actual bank mesh, clear of the bridge',()=>{
  const ray=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
  for(const biome of [...Object.keys(WATERWAYS).filter(id=>id!=='storm_coast' && id!=='glacier_bastion' && !tourMapsByBiome.has(id)),'lava_foundry']) {
    app.startChapter(chapterFor(biome));const channel=app.world.river || app.world.lava;
    const profile=WATERWAYS[biome] || LAVA_CHANNEL;
    channel.root.updateMatrixWorld(true);
    for(const item of app.scenery.items) {
      const {plate,plane}=item,x=plate.position.x,z=plate.position.z,half=plate.geometry.parameters.height*plate.scale.y/2;
      const top=plate.position.y+half,bottom=plate.position.y-half;
      assert.ok(Math.abs(x)-2.6>app.currentChapter.roadWidth/2+4);
      let highest=-Infinity;
      for(const dx of [-2.6,0,2.6]) for(const dz of [-2.7,0,2.7]) {
        assert.ok(shoreDistance(x+dx,z+dz,profile)<-2,`${biome}: entire foundation must be dry`);
        origin.set(x+dx,10,z+dz);ray.set(origin,down);
        const hits=ray.intersectObjects(channel.shoreline?.banks || channel.banks,false);assert.ok(hits.length>0);
        const ground=hits[0].point.y;highest=Math.max(highest,ground);
        assert.ok(bottom<ground,`${biome}: foundation embeds in the ground`);
        assert.ok(top>ground-.05,`${biome}: bank must not bury the decoration`);
      }
      assert.ok(top-highest<.3,`${biome}: no floating foundation`);
      const foot=plane.isMesh && plane.geometry.type==='PlaneGeometry'?plane.position.y-plane.scale.y/2:plane.position.y;
      assert.ok(Math.abs(foot-top)<.025,`${biome}: decoration touches its foundation`);
    }
  }
});

test('recycled glacier defenses rest on dry shore geometry at every visible position',()=>{
  app.startChapter(801);
  const {scenery,world}=app,profile=world.river.profile;
  const foundation=scenery.depth.emplacements[0].mesh;
  const banks=world.river.shoreline.banks;
  const matrix=new THREE.Matrix4(),position=new THREE.Vector3();
  const ray=new THREE.Raycaster(),origin=new THREE.Vector3(),down=new THREE.Vector3(0,-1,0);
  world.river.root.updateMatrixWorld(true);
  for(const playerZ of [0,400,950]) {
    scenery.update(.1,playerZ/10,playerZ);
    for(const [index,item] of scenery.items.entries()) {
      if(!item.visible) continue;
      foundation.getMatrixAt(index,matrix);position.setFromMatrixPosition(matrix);
      let highest=-Infinity;
      for(const dx of [-6,0,6]) for(const dz of [-4,0,4]) {
        const x=position.x+dx,z=position.z+dz;
        assert.ok(shoreDistance(x,z,profile)<-2);
        origin.set(x,10,z);ray.set(origin,down);
        const [ground]=ray.intersectObjects(banks,false);
        assert.ok(ground && ground.point.y>position.y-2.2);
        highest=Math.max(highest,ground.point.y);
      }
      assert.ok(Math.abs(position.y+2.2-highest)<.24);
    }
  }
});

test('all spatial lava clinker instance buffers release exactly once across repeated map switches',()=>{
  for(let i=0;i<3;i++) {
    app.startChapter(6);const rocks=app.world.lava.root.children.filter(n=>n.name==='岸边冷却熔渣');
    const counts=new Array(rocks.length).fill(0);
    rocks.forEach((rock,j)=>rock.addEventListener('dispose',()=>counts[j]++));
    app.startChapter(i%2?8:7);assert.ok(counts.length>2 && counts.every(count=>count===1));
  }
});
