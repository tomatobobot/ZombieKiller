import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
function chapter7() {
  app.startChapter(7);
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.dispose();app.enemies=[app.boss];
  for(const key of ['gates','doors','props','survivors']) {for(const entity of app[key]) entity.dispose();app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-12;app.player.addUnits(40-app.player.count);app.player.shield=0;
  app.player.fireTimer=100;app.player.invulnTimer=0;
  return app.boss;
}

test('chapter seven naturally patrols, animates all generated poses and uses weapons, poison and drain in the actual battle/render loop',()=>{
  const boss=chapter7(),kinds=new Set(),frames=new Set(),x=[];
  // Keep the stationary target alive for the full choreography check.
  app.player.addUnits(100-app.player.count);
  let previous=boss.x,maxStep=0,committed=null,sawPoisonFlight=false,sawDrainBeam=false;
  const lightning=app.vfx.spawnLightning.bind(app.vfx);
  app.vfx.spawnLightning=(...args)=>{sawDrainBeam=true;return lightning(...args);};
  try {
    for(let i=0;i<60*24;i++) {
      app.fsm.update(1/60);if(i%2===0) app.renderScene();
      assert.equal(app.fsm.currentStateId,'PLAYING');
      maxStep=Math.max(maxStep,Math.abs(boss.x-previous));previous=boss.x;x.push(boss.x);frames.add(boss.lastFrameIdx);
      const phase=app.bosses.phase;
      if(phase) {
        kinds.add(phase.kind);
        if(committed?.phase===phase) assert.equal(boss.x,committed.x,'a committed attack must not slide sideways');
        else committed={phase,x:boss.x};
        if(phase.kind==='poison') sawPoisonFlight ||= phase.shots.some(s=>s.projectile.visible && s.projectile.position.z<boss.z-1);
      } else committed=null;
      assert.ok(Math.abs(boss.x)<=app.currentChapter.roadWidth/2-boss.radius-.45+1e-6);
      assert.equal(boss.z,app.currentChapter.length);
    }
    assert.deepEqual([...kinds].sort(),['drain','poison','weapon']);assert.equal(frames.size,12);
    assert.ok(Math.max(...x)-Math.min(...x)>5);assert.ok(maxStep<=1.8/60+1e-6);
    assert.equal(sawPoisonFlight,true);assert.equal(sawDrainBeam,true);
    assert.ok(app.player.count<50,'standing still should cost more than half a 100-unit squad');
  } finally {app.vfx.spawnLightning=lightning;}
});

test('patrol and body poses freeze in pause/selection, while slow affects travel and every new chapter resets its state',()=>{
  const boss=chapter7();app.bosses.cooldown=10;
  for(let i=0;i<30;i++) app.fsm.update(1/60);
  const normal=boss.x;assert.ok(normal>.65 && normal<.9);
  boss.slowTimer=10;boss.slowFactor=.5;
  for(let i=0;i<30;i++) app.fsm.update(1/60);
  assert.ok(boss.x-normal>.4 && boss.x-normal<.55);
  app.renderScene();const position=boss.group.position.clone(),stride=boss.stridePhase,pose=boss.spriteMesh.matrixWorld.clone();
  for(const state of ['PAUSED','CHOOSING']) {
    app.fsm.changeState(state);app.fsm.update(3);app.bosses.update(3);app.renderScene();
    assert.deepEqual(boss.group.position,position);assert.equal(boss.stridePhase,stride);assert.deepEqual(boss.spriteMesh.matrixWorld,pose);
  }
  app.startChapter(7);assert.equal(app.boss.x,0);assert.equal(app.boss.strafeSpeed,0);assert.equal(app.boss.patrolSide,1);
});

test('poison and drain lock lane seams as valid targets, permit a lateral dodge and do not retarget the warning',()=>{
  for(const attack of [0,1]) for(const x of [0,-2.8,2.8]) {
    const boss=chapter7();app.player.x=app.player.targetX=x;app.bosses.attackIndex=attack;
    app.bosses.begin(boss);const phase=app.bosses.phase,zone={...phase.zones[0]};
    assert.equal(app.bosses.contains(zone),true,`${phase.kind} at lane seam ${x}`);
    app.player.x=app.player.targetX=x<=0?4:-4;
    assert.equal(app.bosses.contains(zone),false);app.bosses.update(.8);
    assert.deepEqual(phase.zones[0],zone);
    const count=app.player.count;app.bosses.update(.7);app.bosses.update(.05);
    assert.equal(app.player.count,count,'leaving the locked zone avoids the actual field tick');
  }
});

test('poison flight uses generated art at low quality, locks its target and disposes private buffers on impact, death and restart',()=>{
  for(const end of ['impact','death','restart']) {
    const boss=chapter7();app.quality.setMode('low');
    app.bosses.begin(boss);const phase=app.bosses.phase,shot=phase.shots[0],target={x:shot.x,z:shot.z};
    let disposed=0;shot.projectile.userData.trail.geometry.addEventListener('dispose',()=>disposed++);
    app.player.x=app.player.targetX=-4;
    app.bosses.update(.8);assert.equal(shot.projectile.visible,true);assert.deepEqual({x:shot.x,z:shot.z},target);
    assert.equal(shot.projectile.userData.figure.geometry,app.bossFxArt.geometries[6]);
    if(end==='impact') app.bosses.update(.7);
    else if(end==='death') {boss.kill();app.bosses.update(.01);}
    else app.startChapter(8);
    assert.equal(disposed,1,end);assert.equal(shot.projectile.parent,null);
  }
});

test('full authored seventh chapter reaches an active final boss through normal progression and upgrade choices',()=>{
  app.startChapter(7);app.player.invulnTimer=1000;
  const boss=app.boss;let attacks=0,previous=null,moved=false;const frames=new Set();
  // Keep authored HP and all route entities. Trains ignore ordinary hit
  // protection, so take the safe side until the last carriage passes.
  const track=app.expedition.crossing.plan;
  for(let i=0;i<60*160;i++) {
    if(app.fsm.currentStateId==='CHOOSING') assert.equal(app.expedition.choose(app.expedition.pendingChoices[0]),true);
    if(app.fsm.currentStateId!=='PLAYING') break;
    const distance=track.z-app.player.z;
    app.player.targetX=distance<track.lead && distance>-8 ? -Math.sign(track.x)*4 : 0;
    app.fsm.update(1/60);
    if(app.bosses.phase && app.bosses.phase!==previous) attacks++;
    previous=app.bosses.phase;
    if(app.bossEngaged) {moved ||=Math.abs(boss.x)>.4;frames.add(boss.lastFrameIdx);}
    if(attacks>=4 && frames.size===12 && moved) break;
  }
  assert.equal(app.bossEngaged,true);assert.ok(attacks>=2);assert.equal(moved,true);assert.equal(frames.size,12);
});
