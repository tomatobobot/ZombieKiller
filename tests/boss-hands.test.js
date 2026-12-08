import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser,THREE} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {beginBossWeapon} from '../src/systems/boss-weapons.js';
import {BOSS_THEMES} from '../src/data/bosses.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(theme='toxic_swamp') {
  app.startChapter(app.config.CHAPTERS.find(ch=>ch.biome===theme).id);
  for(const e of app.enemies)if(e!==app.boss)e.dispose();app.enemies=[app.boss];
  for(const key of ['props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-12;app.player.x=app.player.targetX=0;app.player.fireTimer=1000;app.player.invulnTimer=1000;
  return app.boss;
}
function tick(time) {for(let t=0;t<time-1e-7;t+=1/60)app.bosses.update(1/60);}
function finish() {
  while(app.bosses.phase)app.bosses.update(1/60);
  app.bosses.cooldown=1000;while(app.bosses.hazards.length)app.bosses.update(1/60);
}
function side(boss,origin,hand) {assert.ok((origin.x-boss.x)*(hand==='right'?-1:1)>.25,`${boss.theme}/${hand} must emit at the visible hand`);}

test('every non-cannon boss alternates both hands for the same weapon, with charge, pose and real launch origins aligned',()=>{
  for(const theme of Object.keys(BOSS_THEMES).filter(x=>x!=='harbor')) {
    const boss=arena(theme);
    for(const hand of ['left','right','left']) {
      beginBossWeapon(app.bosses,boss);const phase=app.bosses.phase;assert.equal(phase.hand,hand);
      assert.equal(boss.art.clip,hand==='right'?'rightCast':'weapon');assert.equal(boss.art.mesh.scale.x,1,'select authored poses without flipping the whole character');
      side(boss,phase.charge.position,hand);
      while(!phase.fired)app.bosses.update(1/60);
      assert.ok(phase.shots[0].launched);side(boss,{x:phase.shots[0].startX},hand);
      const origin=boss.art.origin('weapon',hand);assert.ok(Math.abs(origin.x-phase.shots[0].startX)<.15);
      assert.equal(phase.shots[0].hand,hand);finish();
    }
  }
});

test('poison and channel each alternate independently, while persistent beams keep their chosen palm and pause freezes the choice',()=>{
  const boss=arena();
  for(const hand of ['left','right']) {
    app.bosses.attackIndex=0;app.bosses.begin(boss);const poison=app.bosses.phase;
    assert.equal(poison.hand,hand);while(!poison.fired)app.bosses.update(1/60);
    side(boss,{x:poison.shots[0].startX},hand);assert.equal(boss.art.clip,hand==='right'?'rightCast':'throw');finish();
    app.bosses.attackIndex=1;app.bosses.begin(boss);assert.equal(app.bosses.phase.hand,hand);
    tick(1.5);const field=app.bosses.hazards[0];assert.equal(field.hand,hand);assert.equal(field.view.userData.hand,hand);
    assert.equal(boss.art.clip,'channel');side(boss,boss.art.origin('cast'),hand);
    const counts={...boss.art.handCounts},frame=boss.art.frameFloat;
    app.fsm.changeState('PAUSED');app.bosses.update(4);assert.deepEqual(boss.art.handCounts,counts);assert.equal(boss.art.frameFloat,frame);
    app.fsm.changeState('PLAYING');finish();
  }
  arena();assert.deepEqual(app.boss.art.handCounts,{});beginBossWeapon(app.bosses,app.boss);assert.equal(app.bosses.phase.hand,'left');
});

test('harbor cannon stays at its fixed muzzle while successive chain attacks use different authored arms',()=>{
  const boss=arena('harbor');
  for(const hand of ['left','right']) {
    beginBossWeapon(app.bosses,boss);const weapon=app.bosses.phase;assert.equal(weapon.hand,'cannon');assert.equal(boss.art.clip,'weapon');
    const muzzle=boss.art.origin('weapon');assert.ok(muzzle.x<boss.x);finish();
    app.bosses.attackIndex=1;app.bosses.begin(boss);const chain=app.bosses.phase;assert.equal(chain.hand,hand);
    assert.equal(boss.art.clip,hand==='right'?'rightSweep':'sweep');tick(.95);assert.equal(chain.sweep.visible,true);
    const matrix=new THREE.Matrix4();chain.sweep.children[0].getMatrixAt(0,matrix);side(boss,{x:matrix.elements[12]},hand);finish();
  }
});

test('both hands preserve the same locked landing damage and the same lateral escape',()=>{
  for(const escape of [false,true]) {
    const boss=arena();app.player.invulnTimer=0;app.player.shield=0;
    for(const hand of ['left','right']) {
      app.player.x=app.player.targetX=0;app.player.invulnTimer=0;beginBossWeapon(app.bosses,boss);const phase=app.bosses.phase;
      assert.equal(phase.hand,hand);const target={x:phase.shots[0].x,z:phase.shots[0].z},before=app.player.count;
      if(escape)app.player.x=app.player.targetX=4;
      finish();assert.deepEqual({x:phase.shots[0].x,z:phase.shots[0].z},target);
      if(escape)assert.equal(app.player.count,before);else assert.ok(app.player.count<before);
    }
  }
});
