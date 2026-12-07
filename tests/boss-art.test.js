import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {readRgbaPng} from './helpers/png.js';
import {GameApp} from '../src/app/game-app.js';
import {BOSS_ART,BOSS_POSE_TIMING} from '../src/data/boss-art.js';
import {BOSS_THEMES,BOSS_COMBAT} from '../src/data/bosses.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(theme='toxic_swamp',distance=12) {
  app.startChapter(app.config.CHAPTERS.find(ch=>ch.biome===theme).id);
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.dispose();app.enemies=[app.boss];
  for(const key of ['gates','doors','props','survivors']) {for(const e of app[key]) e.dispose();app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-distance;app.player.fireTimer=1000;app.player.invulnTimer=1000;
  return app.boss;
}
function tick(time) {for(let t=0;t<time-1e-6;t+=1/60) app.bosses.update(1/60);}
function anchored(boss) {
  const art=boss.art,actions=art.pose.startsWith('action'),spec=art.spec;
  const pivot=(actions?spec.pivots:spec.walkPivots)[art.frame];
  const ground=boss.spriteMesh.position.y+boss.spriteH*boss.spriteMesh.scale.y*(.5-pivot.foot);
  assert.ok(Math.abs(ground)<1e-5,`${boss.theme} ${art.pose} feet must remain on the ground`);
  assert.equal(boss.spriteMesh.rotation.x,0);assert.equal(boss.spriteMesh.rotation.z,0);
  assert.equal(boss.spriteMesh.position.z,0);
}

test('three generated combat atlases have eight distinct complete alpha poses with measured feet and clear gutters',()=>{
  for(const spec of Object.values(BOSS_ART)) {
    const png=readRgbaPng(new URL(`../assets/${spec.key}.png`,import.meta.url));
    assert.deepEqual([png.width,png.height],[1536,1024]);assert.ok(png.ratio>.45);assert.ok(png.corners.every(a=>a===0));
    for(let i=0;i<8;i++) {
      const x=i%4*384,y=Math.floor(i/4)*512,b=png.bounds(x,y,384,512);
      assert.ok(b.width>200 && b.height>400);assert.ok(b.x>x && b.x+b.width<x+384);
      assert.ok(Math.abs(spec.pivots[i].foot-(b.y+b.height-y)/512)<1e-6);
      for(const [dx,dy] of [[0,0],[383,0],[0,511],[383,511]]) assert.ok(png.pixels[((y+dy)*png.width+x+dx)*4+3]<=2);
      if(!i) continue;
      let changed=0;
      for(let py=80;py<330;py++) for(let px=50;px<330;px++) {
        const a=(py*png.width+px)*4,b=((y+py)*png.width+x+px)*4;
        if(Math.abs(png.pixels[a]-png.pixels[b])+Math.abs(png.pixels[a+1]-png.pixels[b+1])+Math.abs(png.pixels[a+3]-png.pixels[b+3])>100) changed++;
      }
      assert.ok(changed>3000,`${spec.key}: pose ${i} must change the arms/torso`);
    }
  }
});

test('all eleven bosses use authored attack poses and grounded, undistorted bodies in the real battle loop',()=>{
  for(const theme of Object.keys(BOSS_THEMES)) {
    const boss=arena(theme),poses=new Set();
    for(let i=0;i<60*18;i++) {
      app.fsm.update(1/60);poses.add(boss.art.pose);anchored(boss);
      assert.equal(boss.group.scale.x,boss.group.scale.y);
      if(i%30===0) app.renderScene();
    }
    assert.ok(poses.has('action:6') && poses.has('action:7'),theme);
    assert.ok(poses.has('action:2') && poses.has('action:3') && poses.has('action:5'),theme);
    assert.ok([...poses].some(p=>p.startsWith('walk:')),theme);
  }
});

test('short recoil completes independently of short and long projectile flights and starts at the actual hand or cannon',()=>{
  const durations=[];
  for(const distance of [12,70]) {
    const boss=arena('harbor',distance);app.bosses.update(BOSS_COMBAT.opening+.01);
    const phase=app.bosses.phase,origin=boss.art.origin('weapon');
    assert.equal(phase.shots[0].startX,origin.x);assert.equal(phase.shots[0].startY,origin.y);
    assert.deepEqual(phase.charge.position.toArray(),[origin.x,origin.y,origin.z]);
    assert.equal(boss.art.pose,'action:0');
    while(!phase.fired) app.bosses.update(1/60);
    assert.equal(boss.art.pose,'action:7');let elapsed=0;
    while(boss.art.mode==='release') {app.bosses.update(1/60);elapsed+=1/60;anchored(boss);}
    durations.push(elapsed);assert.ok(Math.abs(elapsed-BOSS_POSE_TIMING.weaponFollow)<.035);
    assert.equal(app.bosses.phase,phase,'the projectile is still flying after the boss has settled');
    assert.equal(boss.art.pose,'action:0');
  }
  assert.ok(Math.abs(durations[0]-durations[1])<1e-6);
});

test('a poison release coincides with real flight, and drain channels plant the feet instead of sliding',()=>{
  const boss=arena();app.bosses.begin(boss);const phase=app.bosses.phase;
  tick(.4);assert.equal(phase.shots[0].projectile.visible,false);assert.equal(boss.art.pose,'action:2');
  tick(.05);assert.equal(phase.shots[0].projectile.visible,true);assert.equal(boss.art.pose,'action:3');
  const origin=boss.art.origin('cast');assert.equal(phase.shots[0].startX,origin.x);
  tick(1);app.bosses.attackIndex=1;app.bosses.begin(boss);tick(1.4);
  const x=boss.x;tick(.7);assert.equal(boss.art.pose,'action:3');
  tick(.8);assert.equal(boss.x,x);assert.equal(boss.strafeSpeed,0);anchored(boss);
});

test('repeated rifle hits never squash the boss, and pause, choice, restart and disposal preserve pose ownership',()=>{
  const boss=arena();app.bosses.begin(boss);tick(.3);
  for(let i=0;i<20;i++) {boss.takeDamage(.1);app.fsm.update(1/60);assert.equal(boss.group.scale.x,boss.group.scale.y);anchored(boss);}
  app.renderScene();const pose=boss.art.pose,clock=boss.art.clock,matrix=boss.spriteMesh.matrixWorld.clone();
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.bosses.update(5);app.renderScene();assert.equal(boss.art.clock,clock);assert.equal(boss.art.pose,pose);assert.deepEqual(boss.spriteMesh.matrixWorld,matrix);}
  let walk=0,actions=0;boss.sheetTex.addEventListener('dispose',()=>walk++);boss.art.texture.addEventListener('dispose',()=>actions++);
  app.startChapter(1);assert.deepEqual([walk,actions],[1,1]);assert.equal(boss.art.disposed,true);
  assert.equal(app.boss.art.mode,'idle');assert.equal(app.boss.art.clock,0);
});
