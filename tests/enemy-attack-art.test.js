import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {installBrowser} from './helpers/browser.js';
import {readRgbaPng} from './helpers/png.js';
import {GameApp} from '../src/app/game-app.js';
import {ENEMY_MOTION} from '../src/data/enemy-motion.js';
import {ENEMY_MOTION_FIELD} from '../src/data/enemy-motion-field.js';
import {attackKind} from '../src/data/enemy-tactics.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function arena(id='SpitterEnemy',z=24) {
  app.startChapter(500);
  for(const key of ['enemies','props','gates','doors','survivors']) {for(const entity of app[key])entity.dispose();app[key]=[];}
  app.boss=null;app.bosses.clear();app.expedition.clear();
  Object.assign(app.player,{x:0,targetX:0,z:0,forwardSpeed:0,shield:0,invulnTimer:0});app.player.addUnits(30-app.player.count);
  const enemy=app.levels.spawnEnemy(id,0,z);enemy.abilityCooldown=100;
  const ally=app.levels.spawnEnemy('LittleEnemy',2,z+1);ally.hp*=.3;ally.armor=0;ally.abilityCooldown=100;
  return enemy;
}
function tick(dt) {app.runTime+=dt;app.enemyAbilities.update(dt);for(const e of app.enemies)if(!e.dead)e.update(dt,app.runTime,0,0,6,null);}
function cast(e) {assert.equal(app.enemyAbilities.cast(e,attackKind(e)),true,e.typeId);return app.enemyAbilities.pending.at(-1);}

test('all 33 ordinary species have twelve distinct original attack poses with fixed per-clip registration',()=>{
  const images=new Map();let count=0;
  assert.equal(Object.keys(ENEMY_MOTION).length,Object.keys(app.config.ENEMIES).length-1);
  for(const {attack:c} of Object.values(ENEMY_MOTION)) {
    if(!images.has(c.key))images.set(c.key,readRgbaPng(new URL(`../assets/${c.key}.png`,import.meta.url)));
    const png=images.get(c.key),hashes=new Set();assert.equal(c.frames.length,12);assert.deepEqual(c.size,[png.width,png.height]);
    assert.ok(png.opaqueRatio<.6 && png.corners.every(a=>a<36));
    for(const [x,y,w,h] of c.frames) {
      const b=png.bounds(x,y,w,h,128);assert.ok(b && b.height>35);
      const hash=createHash('sha256');for(let row=y;row<y+h;row++)hash.update(png.pixels.subarray((row*png.width+x)*4,(row*png.width+x+w)*4));
      hashes.add(hash.digest('hex'));count++;
    }
    assert.equal(hashes.size,12);assert.ok(c.standing>0 && c.root>0 && c.ground>0);
  }
  assert.equal(count,396);assert.equal(images.size,8);
});

test('every melee, dash, projectile and support attack plays through its poses with grounded feet and no gait/squash during commitment',()=>{
  for(const id of Object.keys(ENEMY_MOTION)) {
    const enemy=arena(id),c=cast(enemy),art=enemy.attackArt,frames=new Set([0]);
    const gait=enemy.stridePhase,x=enemy.x,z=enemy.z;
    for(let i=0;i<200 && (enemy.casting || art.active);i++) {
      if(i%7===0)enemy.takeDamage(.01);
      tick(1/60);frames.add(Math.floor(art.frameFloat));
      if(art.active && !enemy.dead) {
        assert.equal(art.view.mesh.visible,true,id);assert.equal(enemy.spriteMesh.visible,false,id);
        assert.equal(enemy.stridePhase,gait);assert.equal(enemy.group.scale.x,enemy.baseScale);assert.equal(enemy.group.scale.y,enemy.baseScale);
        assert.equal(art.view.mesh.position.y,art.view.span/2);
        if(c.phase!=='dash') {assert.equal(enemy.x,x);assert.equal(enemy.z,z);}
      }
    }
    assert.ok(frames.size>=(id==='BomberEnemy'?6:12),`${id}: ${[...frames]}`);
    assert.equal(art.active,false,id);assert.ok(!enemy.movementLocked,id);
    assert.equal(art.view.mesh.geometry.parameters.widthSegments,16);
    assert.equal(art.view.uniforms.bossMotionGrid.value,16);
  }
});

test('real projectiles remain hidden during anticipation and launch at the source hand, while recovery finishes before a distant impact',()=>{
  const e=arena('MortarEnemy',76),c=cast(e),art=e.attackArt;
  tick(c.launchDelay-.001);assert.equal(c.launched,false);assert.equal(c.projectile.visible,false);assert.equal(c.projectile.userData.trail.visible,false);
  assert.ok(art.frameFloat>4 && art.frameFloat<5);tick(.001);
  assert.equal(c.launched,true);assert.ok(Math.abs(art.frameFloat-5)<1e-8);assert.equal(c.projectile.visible,true);
  const origin=art.origin();assert.deepEqual([c.startX,c.startY,c.startZ],[origin.x,origin.y,origin.z]);
  assert.ok(Math.abs(c.startX-e.x)>.1);assert.ok(c.startY>.5 && c.startY<e.spriteH*1.3);
  for(let i=0;i<31;i++)tick(1/60);
  assert.equal(art.active,false);assert.ok(c.timer>0);assert.equal(c.phase,'flight');assert.ok(!e.movementLocked);
  assert.ok(c.projectile.position.z<c.startZ && c.projectile.position.z>c.z);
});

test('killing a caster before release interrupts, while killing it after launch preserves the locked landing damage',()=>{
  for(const launched of [false,true]) {
    const e=arena(),c=cast(e),before=app.player.count;
    tick(launched?c.launchDelay+.001:c.launchDelay*.5);e.kill();tick(c.timer+.001);
    assert.equal(app.enemyAbilities.pending.length,0);assert.equal(app.player.count<before,launched);
    assert.equal(app.enemyAbilities.stats.interrupted,launched?0:1);assert.equal(app.enemyAbilities.hazards.length,launched?1:0);
    assert.equal(e.attackArt.active,false);assert.ok(!e.movementLocked);
  }
});

test('paused menus freeze attack interpolation and restart releases every private view while keeping shared motion fields',()=>{
  const e=arena('CleaverEnemy'),c=cast(e);tick(c.total*.5);const art=e.attackArt,frame=art.frameFloat,mix=art.view.uniforms.bossFrameMix.value;
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);app.enemyAbilities.update(5);app.renderScene();assert.equal(art.frameFloat,frame);assert.equal(art.view.uniforms.bossFrameMix.value,mix);}
  const field=app.enemyMotionFields.get(e.typeId),counts=[0,0,0];
  for(const texture of art.view.textures.values())assert.equal(texture.generateMipmaps,false);
  [...art.view.textures.values()].forEach((t,i)=>t.addEventListener('dispose',()=>counts[i]++));art.view.material.addEventListener('dispose',()=>counts[2]++);
  app.startChapter(1);assert.deepEqual(counts,[1,1,1]);assert.equal(art.disposed,true);assert.equal(app.enemyMotionFields.get(e.typeId),field);
});

test('compact motion fields include all native and gait transition slices without folding or runtime pixel readback',()=>{
  for(const spec of Object.values(ENEMY_MOTION_FIELD)) {
    const bytes=Buffer.from(spec.data,'base64');assert.equal(spec.grid,16);assert.equal(spec.height,320);assert.equal(bytes.length,16*320*2);
    assert.equal(Object.keys(spec.edges).length,8);assert.ok(bytes.some(x=>x!==128));
    for(let frame=0;frame<20;frame++)for(let y=0;y<15;y++)for(let x=0;x<15;x++) {
      const i=(frame*256+y*16+x)*2,rx=i+2,up=i+32,s=15/254;
      const ax=(bytes[rx]-bytes[i])*s,ay=(bytes[rx+1]-bytes[i+1])*s,bx=(bytes[up]-bytes[i])*s,by=(bytes[up+1]-bytes[i+1])*s;
      for(const t of [.5,1])assert.ok((1+t*ax)*(1+t*by)-t*t*ay*bx>0);
    }
  }
});
