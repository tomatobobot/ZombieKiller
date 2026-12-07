import { test,after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser,THREE } from './helpers/browser.js';
import { readRgbaPng } from './helpers/png.js';
import { GameApp } from '../src/app/game-app.js';
import { PLAYER_LOADOUTS } from '../src/data/player-art.js';
import { CONFIG } from '../src/data/config.js';
import {FORMATIONS} from '../src/data/formations.js';
import { updateSoldierArt } from '../src/rendering/soldier-art.js';

installBrowser();const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());
const eps=1e-8;
function near(a,b) {assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);}

// Inspect real PNG alpha as well as metadata: a valid anchor must sit on the barrel,
// and each registered frame must contain a complete, isolated silhouette.
test('all sixty-four forward-aim frames contain complete figures with anchors on their gun tips',()=>{
  const images=new Map();
  for(const [id,spec] of Object.entries(PLAYER_LOADOUTS)) {
    if(!images.has(spec.key)) images.set(spec.key,readRgbaPng(new URL(`../assets/${spec.key}.png`,import.meta.url)));
    const png=images.get(spec.key);assert.deepEqual(spec.sourceSize,[png.width,png.height]);
    for(let f=0;f<4;f++) {
      const [x,y,w,h]=spec.frameRects[f],[u,v]=spec.muzzleFrames[f];
      const bounds=png.bounds(x,y,w,h,160);assert.ok(bounds,`${id}/${f}`);
      assert.ok(bounds.x>x+5 && bounds.x+bounds.width<x+w-5);
      assert.ok(bounds.y>y+5 && bounds.y+bounds.height<y+h-5,`${id}/${f} clipped vertically`);
      const px=Math.round(x+u*w),py=Math.round(y+v*h);
      assert.ok(png.pixels[(py*png.width+px)*4+3]>127,`${id}/${f} muzzle misses barrel`);
      assert.ok(py<bounds.y+8,`${id}/${f} muzzle is below the barrel tip`);
      // A forward barrel stays above the same shoulder; it must not lean sideways.
      const shaftX=[];
      for(let yy=py+5;yy<=py+15;yy++) {
        const xs=[];for(let xx=px-8;xx<=px+8;xx++) if(png.pixels[(yy*png.width+xx)*4+3]>160) xs.push(xx);
        if(xs.length) shaftX.push(xs.reduce((a,b)=>a+b)/xs.length);
      }
      assert.ok(shaftX.length>=8 && Math.abs(shaftX.reduce((a,b)=>a+b)/shaftX.length-px)<6,`${id}/${f} angled barrel`);
    }
  }
});

test('every weapon fires from its displayed frame through strafe, formations, skating and flight',()=>{
  app.startChapter(1);const p=app.player;p.addUnits(5);
  for(const id of Object.keys(PLAYER_LOADOUTS)) {
    p.setWeapon(id);p.update(.3,0,6,0);
    for(const mode of ['GROUND','SLIDING','FLYING']) for(const formation of [false,true]) {
      if(formation) {p.formationCooldown=0;p.toggleFormation();}
      p.y=mode==='FLYING'?3:0;p.targetX=p.x>0?-2:2;
      p.update(.02,.2,6,10,mode);
      for(let f=0;f<4;f++) {
        for(const unit of p.visualUnits) updateSoldierArt(unit,0,f);
        const origins=[];p.getMuzzlePositions(origins);app.bullets.clear();p.fireTimer=0;app.combat.updateShooting(0);
        const bullets=app.bullets.pool.active,wcfg=CONFIG.WEAPONS[id];
        assert.equal(bullets.length,origins.length*wcfg.pellets);
        origins.forEach((origin,i)=>{
          const unit=origin.unit,{art,bodyGroup,muzzleSprite}=unit.userData;
          near(bodyGroup.rotation.y,0);near(bodyGroup.rotation.z,0);
          const [u,v]=art.spec.muzzleFrames[f];
          const expected=art.figure.localToWorld(new THREE.Vector3((u-.5)*1.52,(.5-v)*1.52,.015));
          const flash=muzzleSprite.getWorldPosition(new THREE.Vector3());
          near(origin.x,expected.x);near(origin.y,expected.y);near(origin.z,expected.z);
          near(flash.x,origin.x);near(flash.y,origin.y);near(flash.z,origin.z);
          assert.ok(muzzleSprite.material.opacity>0);
          for(const b of bullets.slice(i*wcfg.pellets,(i+1)*wcfg.pellets)) {
            near(b.x,origin.x);near(b.y,origin.y);near(b.z,origin.z);assert.ok(b.vz>0);
            const shape=FORMATIONS[p.formationMode];
            assert.ok(Math.abs(Math.atan2(b.vx,b.vz))<=shape.fan+wcfg.spread*(wcfg.pellets>1?1.1:.5)*shape.spread+eps);
          }
        });
      }
    }
  }
});

test('weapon crossfades and rapid switches retain the dominant visible gun as the firing source',()=>{
  app.startChapter(1);const p=app.player;p.update(.3,0,6,0);const unit=p.visualUnits[0],old=unit.userData.art.figure;
  p.setWeapon('Gatlin');updateSoldierArt(unit,.06,2);
  p.getMuzzlePositions([]);assert.equal(unit.userData.muzzleSprite.parent,old);
  p.setWeapon('TeslaArc');p.getMuzzlePositions([]);assert.equal(unit.userData.muzzleSprite.parent,old);
  updateSoldierArt(unit,.12,3);p.getMuzzlePositions([]);assert.equal(unit.userData.muzzleSprite.parent,unit.userData.art.figure);
  updateSoldierArt(unit,.1,0);assert.equal(unit.userData.art.previous,null);
  assert.ok(unit.userData.muzzleSprite.parent.parent===unit.userData.bodyGroup);
});

test('only actual shooters flash and the flash expires with the shot',()=>{
  app.startChapter(1);const p=app.player;p.addUnits(50);p.update(.3,0,6,0);
  const shots=[];p.getMuzzlePositions(shots);assert.equal(shots.length,16);p.triggerMuzzleFlash('#00FFFF',shots);
  assert.equal(p.visualUnits.filter(u=>u.userData.muzzleSprite.material.opacity>0).length,16);
  p.update(.08,.08,6,10);assert.ok(p.visualUnits.every(u=>u.userData.muzzleSprite.material.opacity===0));
});
