import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {mobileDevice,initialQuality,effectiveQuality,QUALITY_PROFILES} from '../src/data/quality.js';
import {QualityController} from '../src/platform/quality-controller.js';
import {ReflectionBudget} from '../src/rendering/reflection-budget.js';
import {SceneBudget} from '../src/rendering/scene-budget.js';
import {updateVisibleMatrices} from '../src/rendering/frame-transforms.js';
import {disposeBranch} from '../src/rendering/dispose.js';
import {SimpleAudioKit} from '../src/platform/audio.js';

function tick(app,now) {
  if(app._frameId!==null) cancelAnimationFrame(app._frameId);
  app._loop(now);
}

test('portrait and landscape phones start at full fidelity, and manual quality matches desktop',()=>{
  for(const [width,height] of [[390,844],[844,390]]) {
    const device={width,height,touch:5,coarse:true};
    assert.equal(mobileDevice(device),true);assert.equal(initialQuality(device),'high');
    for(const mode of ['low','medium','high']) {
      const p=effectiveQuality(mode,true);assert.equal(p.fps,60);
      for(const key of Object.keys(QUALITY_PROFILES[mode])) assert.equal(p[key],effectiveQuality(mode,false)[key]);
    }
  }
  assert.equal(mobileDevice({width:1440,height:900,touch:0,coarse:false}),false);
  assert.equal(effectiveQuality('high',false).fps,60);
});

test('adaptive 30 fps and full-rate 60 fps retain identical movement and fast-gun volleys on a 120 Hz display',()=>{
  const samples=[];
  for(const mobile of [true,false]) {
    const browser=installBrowser();globalThis.innerWidth=mobile?390:1200;
    const app=new GameApp({persist:false,autoStartLoop:false,quality:'low'});
    try {
      app.startChapter(1);
      if(mobile) {app.quality.renderFPS=30;app.quality.apply();}
      for(const e of app.enemies) if(!e.isBoss) e.kill();app.boss.z=10000;
      for(const g of app.gates) g.consumed=true;app.doors.forEach(d=>d.kill());app.props.forEach(p=>p.kill());
      app.expedition.stages=[];app.expedition.branches.choices=[];app.expedition.events.events=[];app.expedition.route.restTimer=100;
      app.player.setWeapon('Gatlin');app.player.fireRateMult=2.6;
      let volleys=0;const spawn=app.bullets.spawn.bind(app.bullets);app.bullets.spawn=opts=>{volleys++;return spawn(opts);};
      app.frameClock.reset(0);
      for(let frame=0;frame<=360;frame++) tick(app,frame*1000/120);
      assert.equal(app.fsm.currentStateId,'PLAYING');assert.equal(app.renderStats.simulationSteps,180);
      assert.ok(browser.frames.size<=1);assert.equal(app.renderer.options.antialias,true);
      assert.equal(app.renderer.options.powerPreference,mobile?'low-power':'high-performance');
      samples.push({frames:app.renderStats.sceneFrames,z:app.player.z,time:app.runTime,volleys});
    } finally {app.destroy();}
  }
  assert.ok(samples[0].frames>=90 && samples[0].frames<=92);assert.ok(samples[1].frames>=180 && samples[1].frames<=182);
  assert.ok(Math.abs(samples[0].z-samples[1].z)<1e-6);assert.ok(Math.abs(samples[0].time-3)<1e-6);
  assert.equal(samples[0].volleys,samples[1].volleys,'30 fps must not lower Gatlin fire rate');
});

test('pause and reinforcement selection reuse one 3D frame while Canvas choices remain responsive and late assets invalidate once',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    app.startChapter(3);app.frameClock.reset(0);app.fsm.changeState('PAUSED');
    for(let frame=0;frame<=120;frame++) tick(app,frame*1000/120);
    assert.equal(app.renderStats.sceneFrames,1);const z=app.player.z,time=app.runTime;
    app.ui.interface.dirty=true;tick(app,1100);assert.equal(app.renderStats.sceneFrames,1);
    app.assets.revision++;tick(app,1200);assert.equal(app.renderStats.sceneFrames,2);
    const stage=app.expedition.stages[0];app.fsm.changeState('PLAYING');app.expedition.begin(stage);app.expedition.complete();
    for(let frame=0;frame<=120;frame++) tick(app,1300+frame*1000/120);
    assert.equal(app.renderStats.sceneFrames,3);assert.equal(app.ui.upgradePicker.age,.18);
    assert.equal(app.player.z,z);assert.equal(app.runTime,time);
    const id=app.expedition.pendingChoices[0];assert.equal(app.expedition.choose(id),true);
    tick(app,2400);assert.ok(app.renderStats.sceneFrames>3);assert.ok(app.player.z>z);
  } finally {app.destroy();}
});

test('backgrounding cancels animation, clears movement, pauses combat and returns to a frozen pause screen without a time jump',()=>{
  const browser=installBrowser(),app=new GameApp({persist:false});
  try {
    app.startChapter(1);app.keys.left=true;app.pointerActive=true;const z=app.player.z;
    document.hidden=true;app._handleVisibility();assert.equal(browser.frames.size,0);assert.equal(app.fsm.currentStateId,'PAUSED');
    assert.equal(app.keys.left,false);assert.equal(app.pointerActive,false);assert.equal(app._simulationTime,0);
    app._loop(600000);assert.equal(app.player.z,z);assert.equal(app.renderStats.sceneFrames,0);
    document.hidden=false;app._handleVisibility();assert.equal(browser.frames.size,1);
    tick(app,performance.now()+50);assert.equal(app.fsm.currentStateId,'PAUSED');assert.equal(app.player.z,z);
    assert.equal(app.runTime,0);
    app.fsm.changeState('PLAYING');browser.target.dispatch('pagehide');
    assert.equal(browser.frames.size,0);assert.equal(app.fsm.currentStateId,'PAUSED');
    browser.target.dispatch('pageshow');assert.equal(browser.frames.size,1);assert.equal(app.fsm.currentStateId,'PAUSED');
  } finally {document.hidden=false;app.destroy();}
});

test('auto changes cadence before fidelity, ignores stable 30 fps and only scales resolution after sustained low-end overload',()=>{
  installBrowser();globalThis.innerWidth=390;
  const game={renderer:{setPixelRatio(){},shadowMap:{}},fsm:{currentStateId:'PLAYING'}};
  const q=new QualityController(game,{enabled:false});game.quality=q;
  for(let i=0;i<360;i++) q.sample(1/30);
  assert.equal(q.level,'high');assert.equal(q.profile.fps,30);assert.equal(q.resolutionScale,1);
  for(let i=0;i<900;i++) q.sample(1/30);assert.equal(q.level,'high');
  for(let i=0;i<4000;i++) q.sample(1/15);
  assert.equal(q.resolutionScale,.75);assert.equal(q.profile.fps,30);
  q.setMode('high');for(let i=0;i<1200;i++) q.sample(1/15);assert.equal(q.level,'high');assert.equal(q.resolutionScale,1);assert.equal(q.profile.fps,60);
});

test('reflection work is cached at eight updates per second and invalidates for camera jumps, resize and quality changes',()=>{
  installBrowser();let time=0,draws=0;
  const water=new THREE.Mesh();water.onBeforeRender=()=>draws++;
  const camera=new THREE.PerspectiveCamera(50,1,.5,200),budget=new ReflectionBudget(water,()=>time,8);
  for(let frame=0;frame<=240;frame++) {time=frame/60;water.onBeforeRender({},new THREE.Scene(),camera);}
  assert.ok(draws>=28 && draws<=33,`${draws} reflections in four seconds`);
  const before=draws;for(let i=0;i<60;i++) water.onBeforeRender({},null,camera);assert.equal(draws,before);
  camera.position.x+=10;water.onBeforeRender({},null,camera);assert.equal(draws,before+1);
  camera.aspect=2;camera.updateProjectionMatrix();water.onBeforeRender({},null,camera);assert.equal(draws,before+2);
  budget.setRate(15);water.onBeforeRender({},null,camera);assert.equal(draws,before+3);
});

test('static transforms stop recomputing, distant chunks are hidden and excluded moving objects still update normally',()=>{
  installBrowser();const scene=new THREE.Scene();scene.matrixAutoUpdate=false;
  const root=new THREE.Group();scene.add(root);const geometry=new THREE.BoxGeometry(2,2,2),material=new THREE.MeshBasicMaterial();
  const meshes=[];for(let i=0;i<100;i++) {const mesh=new THREE.Mesh(geometry,material);mesh.position.z=i*32;root.add(mesh);meshes.push(mesh);}
  const moving=new THREE.Mesh(geometry,material);root.add(moving);
  const building=new THREE.Group(),roof=new THREE.Mesh(geometry,material);
  roof.position.z=8;building.position.z=632;building.add(roof);root.add(building);
  const budget=new SceneBudget(root,[moving]);budget.update(0,85);
  assert.equal(meshes.filter(m=>m.visible).length,3);assert.equal(meshes[20].visible,false);
  assert.equal(building.visible,false);
  let updates=0;const update=meshes[0].updateMatrix.bind(meshes[0]);meshes[0].updateMatrix=()=>{updates++;update();};
  moving.position.z=15;scene.updateMatrixWorld();scene.updateMatrixWorld();
  assert.equal(updates,0);assert.equal(moving.matrixWorld.elements[14],15);assert.equal(moving.matrixAutoUpdate,true);
  budget.update(640,85);assert.equal(meshes[0].visible,false);assert.equal(meshes[20].visible,true);assert.equal(moving.visible,true);
  assert.equal(building.visible,true);assert.equal(roof.matrixWorld.elements[14],640);
  let visits=0;roof.updateWorldMatrix=()=>{visits++;};updateVisibleMatrices(scene);
  assert.equal(visits,0,'a visible static group already has valid world matrices');
  disposeBranch(scene);
});

test('projectile broad phase retains fast swept hits while ignoring distant chapter entities',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    app.startChapter(1);app.enemies.forEach(e=>e.kill());
    for(let i=0;i<100;i++) app.levels.spawnEnemy('LittleEnemy',0,500+i*8);
    const target=app.levels.spawnEnemy('LittleEnemy',0,180);
    app.bullets.spawn({x:0,y:1.2,z:170,vx:0,vz:240,dmg:10000,life:1});
    app.combat.updateBullets(.1);assert.equal(target.combatDefeated,true);assert.equal(app.combat.targets.enemies.length,1);
    const far=app.enemies.find(e=>!e.dead && e.z>=500);let steps=0;const update=far.update.bind(far);far.update=(...args)=>{steps++;return update(...args);};
    app.interactions.update(.01,6);assert.equal(steps,0);assert.equal(far.group.visible,false);
    app.player.z=far.z-35;app.interactions.update(.01,6);assert.equal(steps,1);assert.equal(far.group.visible,true);
  } finally {app.destroy();}
});

test('two minutes of full-rate mobile rendering retain 60 fps and a bounded projectile pool',()=>{
  const browser=installBrowser();globalThis.innerWidth=390;
  const app=new GameApp({persist:false,autoStartLoop:false,quality:'low'});
  try {
    app.startChapter(1);app.enemies.forEach(e=>e.kill());
    app.boss.dead=false;app.boss.z=50000;
    app.gates.forEach(g=>g.consumed=true);app.doors.forEach(d=>d.kill());app.props.forEach(p=>p.kill());
    app.expedition.stages=[];app.expedition.branches.choices=[];app.expedition.events.events=[];app.expedition.route.restTimer=200;
    app.frameClock.reset(0);let steadyPool=0;
    for(let frame=0;frame<=14400;frame++) {
      tick(app,frame*1000/120);
      if(frame===1200) steadyPool=app.bullets.pool.active.length+app.bullets.pool._free.length;
    }
    assert.equal(app.fsm.currentStateId,'PLAYING');assert.equal(app.renderStats.simulationSteps,7200);
    assert.ok(app.renderStats.sceneFrames>=7200 && app.renderStats.sceneFrames<=7202);
    assert.ok(Math.abs(app.runTime-120)<1e-6);
    assert.ok(app.bullets.pool.active.length+app.bullets.pool._free.length<=steadyPool+2);
    assert.ok(app.world.surfaces.tiles.size<=9);assert.equal(browser.frames.size,1);
  } finally {app.destroy();}
});

test('completed sound effects disconnect both audio nodes, avoiding a growing idle graph',()=>{
  const kit=new SimpleAudioKit(),voices=[];let connected=0;
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}};
  kit.ctx={currentTime:0,destination:{},createOscillator(){const node={frequency:param,connect(){connected++;},disconnect(){connected--;},start(){},stop(){}};voices.push(node);return node;},
    createGain(){return {gain:param,connect(){connected++;},disconnect(){connected--;}};}};
  for(let i=0;i<1000;i++) {kit._tone('sine',440,220,.1,.05);voices.at(-1).onended();}
  assert.equal(connected,0);
});
