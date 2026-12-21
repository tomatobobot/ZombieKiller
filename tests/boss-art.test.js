import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {installBrowser} from './helpers/browser.js';
import {readRgbaPng} from './helpers/png.js';
import {GameApp} from '../src/app/game-app.js';
import {BOSS_POSE_TIMING} from '../src/data/boss-art.js';
import {BOSS_MOTION} from '../src/data/boss-motion.js';
import {BOSS_THEMES,BOSS_COMBAT} from '../src/data/bosses.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(theme='toxic_swamp',distance=12) {
  app.startChapter(app.config.CHAPTERS.find(ch=>ch.biome===theme).id);
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.dispose();app.enemies=[app.boss];
  for(const key of ['gates','doors','props','survivors']) {for(const e of app[key]) e.dispose();app[key]=[];}
  app.expedition.clear();app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-distance;app.player.fireTimer=1000;app.player.invulnTimer=1000;return app.boss;
}
function tick(time) {for(let t=0;t<time-1e-6;t+=1/60) app.bosses.update(1/60);}
function anchored(boss) {
  assert.equal(boss.spriteMesh.visible,false);assert.equal(boss.art.mesh.visible,true);
  assert.equal(boss.art.mesh.position.y,boss.art.view.span/2);
  assert.equal(boss.group.scale.x,boss.group.scale.y);
  for(const name of ['bossRectA','bossRectB','bossCellA','bossCellB']) assert.ok(boss.art.view.uniforms[name].value.toArray().every(Number.isFinite));
}

test('288 active full-body frames are cutouts, including opposite-hand casts and a fixed-scale 24-frame slam',()=>{
  const loaded=new Map();let count=0;
  for(const clips of Object.values(BOSS_MOTION)) for(const [name,clip] of Object.entries(clips)) {
    if(!loaded.has(clip.key)) loaded.set(clip.key,readRgbaPng(new URL(`../assets/${clip.key}.png`,import.meta.url)));
    const png=loaded.get(clip.key);assert.deepEqual([png.width,png.height],clip.size);assert.ok(png.opaqueRatio<.65);
    assert.equal(clip.frames.length,name==='slam'?24:12);const hashes=new Set(),heights=[];
    for(const [index,[x,y,w,h]] of clip.frames.entries()) {
      const b=png.bounds(x,y,w,h,90);assert.ok(b && b.height>70 && b.width>50);heights.push(b.height);
      assert.equal(y+clip.frameGround[index],b.y+b.height,'each pose reuses the same world-space sole position');
      const hash=createHash('sha256');for(let row=y;row<y+h;row++) hash.update(png.pixels.subarray((row*png.width+x)*4,(row*png.width+x+w)*4));hashes.add(hash.digest('hex'));count++;
    }
    assert.equal(hashes.size,clip.frames.length,'native frames are generated poses rather than copies of a still');
    if(name==='slam') assert.ok(heights[clip.contact]<heights[0]*.85,'the original crouched body is lower in its fixed canvas');
  }
  assert.equal(count,288);assert.equal(loaded.size,12);
});

test('the sustained cast enters its hold and resumes recovery from the displayed pose',()=>{
  const boss=arena(),art=boss.art;
  app.bosses.attackIndex=1;app.bosses.begin(boss);
  let before=art.frameFloat;
  for(let i=0;i<60*5;i++) {
    const holding=art.holding;
    before=art.frameFloat;
    app.bosses.update(1/60);
    if(holding!==art.holding) {
      assert.ok(Math.abs(art.frameFloat-before)<.2);
      if(holding) {
        assert.equal(art.mode,'release');
        assert.equal(art.releaseStart,before);
        return;
      }
    }
  }
  assert.fail('drain should finish and recover within five seconds');
});

test('all eleven bosses play full chronological attacks and retain fixed body scale and world foot baseline',()=>{
  for(const theme of Object.keys(BOSS_THEMES)) {
    const boss=arena(theme),poses=new Set();
    for(let i=0;i<60*18;i++) {app.fsm.update(1/60);poses.add(boss.art.pose);anchored(boss);if(i%30===0)app.renderScene();}
    assert.ok(poses.has('weapon:5') && poses.has('weapon:10'),theme);
    assert.ok([...poses].filter(p=>!p.startsWith('walk:')).length>=20,theme);
    assert.ok([...poses].some(p=>p.startsWith('walk:')),theme);
  }
});

test('release frame and launch coordinates agree, and the complete recovery is independent of projectile distance',()=>{
  const durations=[];
  for(const distance of [12,70]) {
    const boss=arena('harbor',distance);app.bosses.update(BOSS_COMBAT.opening+.01);const phase=app.bosses.phase;
    while(!phase.fired)app.bosses.update(1/60);
    assert.equal(boss.art.clip,'weapon');assert.equal(boss.art.frame,5);
    const origin=boss.art.origin('weapon');assert.ok(Math.abs(phase.shots[0].startX-origin.x)<.08);assert.ok(Math.abs(phase.shots[0].startY-origin.y)<.08);
    let elapsed=0;while(boss.art.mode==='release') {app.bosses.update(1/60);elapsed+=1/60;anchored(boss);}
    durations.push(elapsed);assert.ok(Math.abs(elapsed-BOSS_POSE_TIMING.weaponFollow)<.035);
    if(distance===70) assert.equal(app.bosses.phase,phase,'a distant projectile remains in flight after recovery');
  }
  assert.ok(Math.abs(durations[0]-durations[1])<1e-6);
});

test('poison launches on the throw frame and a sustained drain holds its native channel poses without sliding',()=>{
  const boss=arena();app.bosses.begin(boss);const phase=app.bosses.phase;
  tick(phase.releaseAt-.025);assert.equal(phase.shots[0].projectile.visible,false);assert.equal(boss.art.mode,'cast');
  tick(.025);assert.equal(phase.shots[0].projectile.visible,true);assert.equal(boss.art.clip,'throw');assert.equal(boss.art.frame,5);
  const origin=boss.art.origin('cast');assert.ok(Math.abs(phase.shots[0].startX-origin.x)<.2);
  tick(1);app.bosses.attackIndex=1;app.bosses.begin(boss);tick(BOSS_COMBAT.skillWindup+.05);const x=boss.x;tick(.7);
  assert.equal(boss.art.clip,'channel');assert.ok(boss.art.frameFloat>5 && boss.art.frameFloat<8);tick(.8);
  assert.equal(boss.x,x);assert.equal(boss.strafeSpeed,0);anchored(boss);
});

test('rifle hits preserve body scale, menus freeze frame interpolation, and each private atlas view releases once',()=>{
  const boss=arena();app.bosses.begin(boss);tick(.3);
  for(let i=0;i<20;i++) {boss.takeDamage(.1);app.fsm.update(1/60);anchored(boss);}
  const frame=boss.art.frameFloat,clock=boss.art.clock,uniform=boss.art.view.uniforms.bossFrameMix.value;
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.bosses.update(5);app.renderScene();assert.equal(boss.art.clock,clock);assert.equal(boss.art.frameFloat,frame);assert.equal(boss.art.view.uniforms.bossFrameMix.value,uniform);}
  const disposed=[0,0,0,0,0];boss.sheetTex.addEventListener('dispose',()=>disposed[0]++);
  [...boss.art.view.textures.values()].forEach((t,i)=>t.addEventListener('dispose',()=>disposed[i+1]++));
  app.startChapter(1);assert.deepEqual(disposed,[1,1,1,1,1]);assert.equal(boss.art.disposed,true);assert.equal(app.boss.art.clock,0);
});
