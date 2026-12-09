import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {TOUR_MAPS,tourMapForChapter} from '../src/data/tour-maps.js';
import {shoreDistance} from '../src/data/waterways.js';
import {installBrowser,THREE} from './helpers/browser.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

test('all four new maps rotate across the campaign while preserving milestones and earlier maps',()=>{
  const counts=new Map(TOUR_MAPS.map(map=>[map.biome,0]));
  for(let start=1;start<=1000;start+=10) {
    const block=CONFIG.CHAPTERS.slice(start-1,start+9);
    const varied=block.filter(chapter=>counts.has(chapter.biome));
    assert.equal(varied.length,start>=301?2:0);
    assert.equal(new Set(varied.map(chapter=>chapter.biome)).size,varied.length);
    for(const chapter of varied) {
      assert.equal(chapter.id%10===0,false);
      const map=tourMapForChapter(chapter.id);
      assert.equal(chapter.biome,map.biome);
      assert.equal(chapter.frontierEvent,map.event);
      assert.ok(chapter.name.includes(map.title));
      counts.set(map.biome,counts.get(map.biome)+1);
    }
  }
  assert.deepEqual([...counts.values()],[35,35,35,35]);
});

test('new maps build their own landmark pools and connect foundations to the correct surface',()=>{
  const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0);
  for(const map of TOUR_MAPS) {
    app.startChapter(CONFIG.CHAPTERS.find(chapter=>chapter.biome===map.biome).id);
    const {scenery,world,currentChapter}=app;
    assert.ok(app.expedition.events.events.some(event=>event.kind===map.event));
    const {emplacements}=scenery.depth;
    assert.ok(emplacements.length>=6 && emplacements.length<=8);
    assert.ok(emplacements.every(part=>part.mesh.isInstancedMesh && part.mesh.count===12));
    const foundation=emplacements[0].mesh;
    const {height,width,depth}=foundation.geometry.parameters;
    for(const playerZ of [0,412]) {
      scenery.update(0,0,playerZ);
      for(const [i,item] of scenery.items.entries()) {
        if(!item.visible) continue;
        foundation.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);
        assert.ok(Math.abs(position.x)-width/2>currentChapter.roadWidth/2+2);
        if(!world.river) {
          const scaledHeight=height*Math.hypot(...matrix.elements.slice(4,7));
          assert.ok(Math.abs(position.y-scaledHeight/2+6.5)<.001);
          continue;
        }
        const {shoreline,profile}=world.river;
        world.river.root.updateMatrixWorld(true);
        let highest=-Infinity;
        for(const dx of [-width/2,width/2]) for(const dz of [-depth/2,depth/2]) {
          const point=new THREE.Vector3(position.x+dx,12,position.z+dz);
          assert.ok(shoreDistance(point.x,point.z,profile)<-2);
          ray.set(point,down);
          const [ground]=ray.intersectObjects(shoreline.banks,false);
          assert.ok(ground && ground.point.y>position.y-height/2);
          highest=Math.max(highest,ground.point.y);
        }
        assert.ok(Math.abs(position.y+height/2-highest)<.33);
      }
    }
  }
});

test('shipyard vessels move on separate water lanes, away from piers and shore',()=>{
  app.startChapter(317);
  const river=app.world.river;
  assert.equal(app.currentChapter.biome,'blacksand_shipyard');
  const initial=river.boats.map(boat=>boat.z);
  for(let frame=0;frame<240;frame++) river.update(.1);
  for(const [i,boat] of river.boats.entries()) {
    assert.ok(Math.abs(boat.z-initial[i])>20);
    assert.ok(shoreDistance(boat.x,boat.z,river.profile)>4);
    assert.ok(Math.abs(boat.x)>app.currentChapter.roadWidth/2+4);
  }
});

test('reservoir spillways and shipyard dry docks occupy the shore without crossing the playable road',()=>{
  for(const [chapter,name] of [[307,'水库坝肩与多孔泄洪闸'],[317,'干船坞闸门、坞底和系缆平台']]) {
    app.startChapter(chapter);
    const {worldGroup,currentChapter,world}=app;
    const structures=worldGroup.children.filter(mesh=>mesh.name===name);
    assert.ok(structures.length>=2);
    for(const mesh of structures) {
      const bounds=new THREE.Box3().setFromObject(mesh);
      assert.ok(bounds.min.x>currentChapter.roadWidth/2 || bounds.max.x<-currentChapter.roadWidth/2);
      assert.ok(bounds.max.y-bounds.min.y>2 && bounds.max.z-bounds.min.z>4);
      if(chapter===317) {
        assert.ok(Math.abs(shoreDistance(mesh.position.x,mesh.position.z,world.river.profile))<1);
      } else {
        const side=Math.sign(bounds.max.x);
        const wing=side>0?bounds.max.x:bounds.min.x;
        assert.ok(shoreDistance(wing,mesh.position.z,world.river.profile)<-14);
      }
    }
  }
});
