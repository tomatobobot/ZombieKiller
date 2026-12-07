import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {BuffGate} from '../src/entities/gate.js';
import {DoorEntity} from '../src/entities/door.js';
import {BreakableProp} from '../src/entities/prop.js';
import {SimpleAudioKit} from '../src/platform/audio.js';

function arena(app) {
  app.startChapter(1);
  for(const key of ['gates','doors','props','enemies','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();app.expedition.route.restTimer=1000;
}

test('fast diagonal shots hit enemies, screw gates, doors and supplies through their actual swept path, while a near miss stays safe',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    for(const kind of ['enemy','gate','door','crate','miss']) {
      arena(app);let entity;
      if(kind==='enemy' || kind==='miss') entity=app.levels.spawnEnemy('LittleEnemy',0,kind==='miss'?18:10);
      if(kind==='gate') {entity=new BuffGate(app.scene,{x:0,z:10,width:2,hasScrew:true});app.gates.push(entity);}
      if(kind==='door') {entity=new DoorEntity(app.scene,{x:0,z:10,hp:1});app.doors.push(entity);}
      if(kind==='crate') {entity=new BreakableProp(app.scene,{kind:'weaponCrate',x:0,z:10,hp:1});app.props.push(entity);}
      app.bullets.spawn({x:-5,y:1,z:0,vx:100,vz:200,dmg:10000,life:1});app.combat.updateBullets(.1);
      if(kind==='gate') assert.ok(entity.hitAccum>0);
      else assert.equal(entity.dead,kind!=='miss',kind);
    }
  } finally {app.destroy();}
});

test('multiple shots in one step still hit an enemy moved into another bucket by counter knockback',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    arena(app);const enemy=app.levels.spawnEnemy('LittleEnemy',0,8);enemy.hp=enemy.maxHp=500;
    for(let i=0;i<80;i++) app.levels.spawnEnemy('LittleEnemy',4,6+i*.25);
    app.bullets.spawn({x:0,y:1,z:23,vz:30,dmg:1,life:1});
    app.bullets.spawn({x:0,y:1,z:6,vz:30,dmg:1,life:1,knockback:16});
    app.combat.updateBullets(.1);assert.equal(app.combat.index.enemies.linear,false);
    assert.equal(enemy.z,24);assert.equal(enemy.hp,498);
    app.startChapter(2);assert.ok(app.combat.index.enemies.records.every(r=>r.entity===null));
  } finally {app.destroy();}
});

test('moving supplies, nests and crystal objectives use the same diagonal swept hit as combat targets',()=>{
  installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
  try {
    for(const kind of ['supply','nest','crystals']) {
      arena(app);const system=app.expedition.events,event={kind,lane:0,index:0,z:0,state:'pending'};
      system.events.push(event);assert.equal(system.begin(event),true);const target=event.target;
      app.bullets.spawn({x:target.x-5,y:1,z:target.z-10,vx:100,vz:200,dmg:10000,life:1});
      app.combat.updateBullets(.1);assert.equal(target.hp,0,kind);
      if(kind==='crystals') {assert.equal(event.broken,1);assert.notEqual(event.target,target);}
      else assert.equal(system.completed,1);
    }
  } finally {app.destroy();}
});

test('billboard/transform updates follow rendered frames while 30/60fps retain the same 60Hz projectile simulation',()=>{
  const samples=[];
  for(const fps of [30,60]) {
    installBrowser();const app=new GameApp({persist:false,autoStartLoop:false,quality:'high'});
    try {
      arena(app);app.player.fireTimer=1000;
      app.quality.renderFPS=fps;app.quality.apply();app.frameClock.reset(0);
      for(let i=0;i<64;i++) app.bullets.spawn({x:0,y:1,z:i*.05,vz:.01,life:1000,shotStyle:'frost'});
      let updates=0;const visual=app.bullets.updateVisual.bind(app.bullets);
      app.bullets.updateVisual=(...args)=>{updates++;return visual(...args);};
      for(let frame=0;frame<=360;frame++) {if(app._frameId!==null) cancelAnimationFrame(app._frameId);app._loop(frame*1000/120);}
      assert.equal(app.renderStats.simulationSteps,180);assert.equal(updates,app.renderStats.sceneFrames*64);
      for(const b of app.bullets.pool.active) assert.equal(b.mesh.position.z,b.z);
      samples.push({updates,z:app.bullets.pool.active[0].z});
    } finally {app.destroy();}
  }
  assert.ok(samples[0].updates<samples[1].updates*.52);assert.equal(samples[0].z,samples[1].z);
});

test('window blur stops rendering and combat, clears both input pointers and returns to pause without an elapsed-time jump',()=>{
  const browser=installBrowser(),app=new GameApp({persist:false});
  try {
    app.startChapter(7);app.keys.left=true;app.pointerActive=true;app.movePointerId=4;
    const z=app.player.z;
    browser.target.dispatch('blur');assert.equal(app.fsm.currentStateId,'PAUSED');assert.equal(browser.frames.size,0);
    assert.equal(app.pointerActive,false);assert.ok(app.movePointerId==null);assert.equal(app.keys.left,false);
    browser.target.dispatch('focus');assert.equal(browser.frames.size,1);
    cancelAnimationFrame(app._frameId);
    app._loop(performance.now()+20000);assert.equal(app.player.z,z);assert.equal(app.runTime,0);assert.equal(app.fsm.currentStateId,'PAUSED');
    browser.target.dispatch('blur');browser.target.dispatch('focus');assert.equal(browser.frames.size,1);
  } finally {app.destroy();}
});

test('a thousand explosions reuse one noise buffer per audio context and disconnect every source, filter, gain and tone',()=>{
  const kit=new SimpleAudioKit();kit._canPlay=()=>true;
  let connected=0,buffers=0;const ended=[];
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}};
  const node=()=>({connect(){connected++;},disconnect(){connected--;}});
  const context=()=>({currentTime:0,sampleRate:44100,destination:{},
    createBuffer(channels,length){buffers++;return {getChannelData(){return new Float32Array(length);}};},
    createBufferSource(){const source={...node(),start(){}};ended.push(source);return source;},
    createBiquadFilter(){return {...node(),frequency:param};},createGain(){return {...node(),gain:param};},
    createOscillator(){const oscillator={...node(),frequency:param,start(){},stop(){}};ended.push(oscillator);return oscillator;}
  });
  kit.ctx=context();
  for(let i=0;i<1000;i++) {kit.playExplosion();while(ended.length) ended.pop().onended();}
  assert.equal(buffers,1);assert.equal(connected,0);
  kit.ctx=context();kit.playExplosion();while(ended.length) ended.pop().onended();
  assert.equal(buffers,2);assert.equal(connected,0);
});
