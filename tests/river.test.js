import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser, THREE } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { waterHeight } from '../src/rendering/water-motion.js';
import {WATER_LEVEL} from '../src/data/waterways.js';
import { Assets } from '../src/assets/asset-store.js';
import { VESSELS } from '../src/data/vessels.js';
import { VesselGeometry } from '../src/rendering/vessel-geometry.js';
import { cabin } from '../src/rendering/vessel-details.js';

installBrowser();
const app = new GameApp({ persist: false, autoStartLoop: false });
after(() => app.destroy());
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `${a} != ${b}`);

test('cabin glazing sits outside the rounded wall extrusion on all four faces', () => {
  const builder=new VesselGeometry();
  const body=new THREE.MeshStandardMaterial(), windows=new THREE.MeshStandardMaterial();
  cabin(builder,{ivory:body,windows},3,1.7,3,0,0,false);
  const wall=builder.parts.get(body)[0];wall.computeBoundingBox();
  for(const pane of builder.parts.get(windows)) {
    pane.computeBoundingBox();
    const box=pane.boundingBox, hull=wall.boundingBox;
    assert.ok(box.min.x>hull.max.x || box.max.x<hull.min.x || box.min.z>hull.max.z || box.max.z<hull.min.z,'window panels must not be buried in the beveled walls');
  }
  for(const parts of builder.parts.values()) parts.forEach(g=>g.dispose());
  body.dispose();windows.dispose();
});

function assertAligned(boat,profile) {
  boat.group.updateMatrixWorld(true);
  const origin = new THREE.Vector3(), bow = new THREE.Vector3();
  boat.group.getWorldPosition(origin);
  boat.bow.getWorldPosition(bow);
  const forward = bow.sub(origin); forward.y = 0; forward.normalize();
  const velocity = new THREE.Vector3(boat.velocity.x,0,boat.velocity.z).normalize();
  assert.ok(forward.dot(velocity) > 0.99999, 'bow must face actual displacement, including oblique headings');
  const trail = boat.wake.position.clone().sub(origin);
  assert.ok(trail.dot(velocity) < -boat.length / 2, 'foam trails behind the stern');
  near(boat.wake.position.y,WATER_LEVEL+.036);
  const throughWater=new THREE.Vector3(boat.velocity.x,0,boat.velocity.z-profile.current).normalize();
  const wakeAxis=new THREE.Vector3(0,0,1).applyQuaternion(boat.wake.quaternion);
  assert.ok(wakeAxis.dot(throughWater)>.99999,'the foam points along the vessel motion relative to the current');
  const wakeTip=boat.wake.position.clone().addScaledVector(wakeAxis,boat.wakeLength*boat.wake.scale.z*.5);
  wakeTip.y=origin.y;
  assert.ok(wakeTip.distanceTo(origin.clone().addScaledVector(forward,-boat.length*.5))<.5,'foam reaches the stern');
}

test('harbor reflection and twelve vessels have two-way motion, bounded wave response and stern wakes', () => {
  app.startChapter(1);
  const river = app.world.river;
  assert.equal(river.water.isReflector,true);
  assert.equal(river.water.getRenderTarget().width,1024);
  assert.equal(river.boats.length,12);
  assert.equal(new Set(river.boats.map(b=>b.type)).size,8);
  const before = river.boats.map(boat=>boat.z);
  app.world.updateEnvironment(2);
  near(river.time,2);
  for (const [i,boat] of river.boats.entries()) {
    near(boat.z,before[i]+boat.velocity.z*2);
    near(boat.group.position.y,WATER_LEVEL+waterHeight(boat.x,boat.z,river.time,river.profile));
    assert.ok(Math.abs(boat.group.rotation.z)<=0.035);
    assert.ok(Math.abs(boat.group.rotation.x)<=0.035);
    assertAligned(boat,river.profile);
    assert.ok(Math.abs(boat.x)>20);
  }
  river.update(10000);
  assert.ok(river.boats.every(b=>b.z>=river.minZ && b.z<river.maxZ));
});

test('all eight types have distinct curved hull geometry, fittings and generated material maps', () => {
  app.startChapter(1);
  const fingerprints = new Set();
  for (const type of Object.keys(VESSELS)) {
    const boat = app.world.river.boats.find(b=>b.type===type);
    assert.ok(boat.materials.length>=9 && boat.materials.length<=16, 'fittings are batched by material');
    const hull=boat.group.children.find(m=>m.material?.name===`hull-${type}`);
    fingerprints.add(hull.geometry);
    assert.ok(hull.geometry.attributes.position.count>4000);
    for(const mesh of boat.group.children.filter(m=>m.isMesh && m!==boat.contact)) {
      assert.ok(mesh.geometry.userData.shared);
      assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));
      assert.ok([...mesh.geometry.attributes.normal.array].every(Number.isFinite));
      if(mesh.material.userData.asset) assert.equal(mesh.material.map,Assets.textures[mesh.material.userData.asset]);
    }
    assert.ok(boat.materials.some(m=>m.map===Assets.textures.marine_cabin_windows_v1));
    assert.equal(boat.wake.material.map.image,Assets.textures.vessel_wake_v1.image);
  }
  assert.equal(fingerprints.size,8);
});

test('camera sweeps cannot rotate vessels, change geometry or snap their heading', () => {
  app.startChapter(1);
  const river=app.world.river, boat=river.boats[0];
  boat.velocity={x:1.2,z:2.4};
  river.update(0);
  const q=boat.group.quaternion.clone(), geometry=boat.group.children[0].geometry;
  for(let i=0;i<64;i++) {
    const angle=i*Math.PI/32;
    app.camera.position.set(boat.x+Math.sin(angle)*60,8,boat.z+Math.cos(angle)*60);
    river.update(0);
    near(boat.group.quaternion.angleTo(q),0);
    assert.equal(boat.group.children[0].geometry,geometry);
    assertAligned(boat,river.profile);
  }
  app.camera.position.set(0,7.6,-9.2);
  let previous=boat.group.quaternion.clone();
  for(let i=0;i<180;i++) {
    river.update(1/60);
    assert.ok(boat.group.quaternion.angleTo(previous)<0.005,'no abrupt straightening between frames');
    assertAligned(boat,river.profile);
    previous.copy(boat.group.quaternion);
  }
});

test('motion is independent of frame rate, negative time cannot reverse it and recycling is outside view', () => {
  app.startChapter(1);
  let river=app.world.river;
  river.update(2);
  const expected=river.boats.map(b=>({x:b.x,z:b.z,q:b.group.quaternion.clone()}));
  app.startChapter(1); river=app.world.river;
  for(let i=0;i<120;i++) river.update(1/60);
  river.boats.forEach((b,i)=>{near(b.x,expected[i].x);near(b.z,expected[i].z);assert.ok(b.group.quaternion.angleTo(expected[i].q)<1e-6);});
  const z=river.boats[0].z,time=river.time;
  river.update(-3); near(river.time,time);near(river.boats[0].z,z);
  const boat=river.boats[0];
  boat.z=river.maxZ-0.01; river.update(0);
  assert.equal(boat.group.visible,false);
  river.update(1);
  assert.ok(boat.z<river.minZ+5);
  assert.equal(boat.group.visible,false);
});

test('pause freezes river; lobby animates once and waterfront buildings sit on banks', () => {
  app.startChapter(1);
  const river=app.world.river;
  app.fsm.changeState('PAUSED'); app.world.updateEnvironment(2);near(river.time,0);
  app.fsm.changeState('LOBBY');
  const lobby=app.world.river;
  app.world.updateEnvironment(0.1);near(lobby.time,0.1);
  for(const building of app.worldGroup.children.filter(n=>n.name==='滨水建筑')) {
    assert.ok(Math.abs(building.position.x)>=79);
    near(building.position.y,building.geometry.parameters.height/2-5.5);
  }
  assert.equal(lobby.root.children.filter(n=>n.name==='河岸').length,2);
});

test('private materials fade independently while shared geometry survives chapter switches', () => {
  app.camera.position.set(0,7.6,-9.2);app.startChapter(1);
  const river=app.world.river, boat=river.boats[0], camera=app.camera.position;
  boat.z=camera.z+80;river.update(0);assert.ok(boat.materials.every(m=>m.opacity>0.9));
  boat.z=camera.z+130;river.update(0);assert.ok(boat.materials.every(m=>m.opacity>0 && m.opacity<0.5));
  boat.z=camera.z+180;river.update(0);assert.equal(boat.group.visible,false);assert.equal(boat.wake.visible,false);
  const [first,second]=river.boats.filter(b=>b.type==='tug');
  assert.equal(first.group.children[0].geometry,second.group.children[0].geometry);
  assert.notEqual(first.materials[0],second.materials[0]);
  assert.notEqual(first.contact.material,second.contact.material);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};
  first.wake.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.wakeTime,river.water.material.uniforms.time);
  assert.equal(shader.uniforms.waterMotion,river.water.material.uniforms.waterMotion);
  assert.match(shader.vertexShader,/transformed.y\+=waterWave\(wakeWorld,wakeTime\)/);
  let targets=0,privateDisposed=0,sharedDisposed=0,wakeDisposed=0;
  const geometry=boat.group.children[0].geometry;
  river.water.getRenderTarget().addEventListener('dispose',()=>targets++);
  boat.materials[0].addEventListener('dispose',()=>privateDisposed++);
  geometry.addEventListener('dispose',()=>sharedDisposed++);
  boat.wake.material.map.addEventListener('dispose',()=>wakeDisposed++);
  app.startChapter(2);
  assert.equal(river.disposed,true);assert.equal(app.world.river.boats.length,0,'canyon channel uses shores without harbor ships');
  assert.equal(targets,1);assert.equal(privateDisposed,1);assert.equal(sharedDisposed,0);assert.equal(wakeDisposed,1);
  const time=river.time;river.update(3);near(river.time,time);
  app.startChapter(9);assert.equal(app.world.river.boats[0].group.children[0].geometry,geometry);
});

test('mobile starts with the selected full-resolution reflection and cached vessel resources release once at app destruction', () => {
  const oldWidth=globalThis.innerWidth;
  const other=new GameApp({persist:false,autoStartLoop:false});
  try {
    globalThis.innerWidth=390;other.startChapter(1);
    assert.equal(other.world.river.water.getRenderTarget().width,1024);
    let disposed=0;
    other.world.river.boats[0].group.children[0].geometry.addEventListener('dispose',()=>disposed++);
    other.destroy();other.world.dispose();assert.equal(disposed,1);
  } finally {globalThis.innerWidth=oldWidth;}
});
