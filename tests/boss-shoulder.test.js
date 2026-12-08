import {after,test} from 'node:test';
import assert from 'node:assert/strict';
import {GameApp} from '../src/app/game-app.js';
import {BROKEN_CHARGE_WIDTH} from '../src/systems/boss-shoulder.js';
import {installBrowser} from './helpers/browser.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

function arena(chapter=11) {
  app.startChapter(chapter);
  for(const enemy of app.enemies) if(enemy!==app.boss) enemy.dispose();
  app.enemies=[app.boss];
  for(const key of ['props','doors','gates','survivors']) {
    app[key].forEach(entity=>entity.dispose());
    app[key]=[];
  }
  app.expedition.clear();
  app.expedition.route.restTimer=1000;
  app.player.z=app.boss.z-12;
  app.player.addUnits(20-app.player.count);
  app.player.fireTimer=1000;
  app.bosses.weaponNext=false;
  return app.boss;
}

function until(predicate, seconds=12) {
  for(let frame=0;frame<seconds*60 && !predicate();frame++) app.fsm.update(1/60);
  assert.ok(predicate(),'condition not reached during the fight');
}

function startCharge() {
  until(()=>app.bosses.phase?.kind==='charge');
  return app.bosses.phase;
}

test('sidestepping chapter 11 charge exposes its shoulder and aligned automatic fire narrows the next real charge',()=>{
  const boss=arena(), shoulder=boss.shoulder, first=startCharge();
  app.player.targetX=-3.8;
  until(()=>app.bosses.phase!==first);
  assert.equal(app.player.count,20);
  assert.ok(shoulder.exposed && shoulder.marker.visible);
  const window=shoulder.remaining;
  app.fsm.changeState('PAUSED');
  app.fsm.update(.5);
  assert.equal(shoulder.remaining,window);
  app.fsm.changeState('PLAYING');

  app.player.targetX=shoulder.x;
  app.player.toggleFormation();
  app.player.fireTimer=0;
  until(()=>shoulder.broken,window);
  assert.equal(shoulder.marker.visible,false);
  assert.equal(app.kills,0);
  app.player.fireTimer=1000;
  app.player.addShield(8);
  const next=startCharge(),zone=next.zones[0],firstWidth=first.zones[0].width;
  assert.equal(zone.width,firstWidth*BROKEN_CHARGE_WIDTH);
  assert.equal(next.markers[0].children[0].geometry.parameters.width,zone.width);
  // A position cut out of the original lane width by the new warning is safe.
  const side=zone.x>=first.zones[0].x?-1:1;
  app.player.x=zone.x+side*(zone.width/2+.23);
  app.player.z=zone.z;
  assert.ok(Math.abs(app.player.x-first.zones[0].x)<firstWidth/2+.2);
  assert.equal(app.bosses.contains(zone),false);
});

test('body fire, indirect attacks, and shield blocks do not damage or reveal the part',()=>{
  const boss=arena(),shoulder=boss.shoulder,first=startCharge();
  app.player.addShield(1);
  until(()=>app.bosses.phase!==first);
  assert.equal(first.chargeContact,'shield');
  assert.equal(shoulder.exposed,false);
  app.bosses.attackIndex=0;
  app.bosses.begin(boss);
  const second=app.bosses.phase;
  app.player.targetX=-3.8;
  until(()=>app.bosses.phase!==second);
  assert.ok(shoulder.exposed);
  const fire=(x,extra={})=>{
    app.bullets.spawn({x,y:1,z:boss.z-4,vz:60,dmg:100,...extra});
    app.combat.updateBullets(.1);
  };
  fire(boss.x);
  fire(shoulder.x,{isTankShell:true});
  fire(shoulder.x,{isDroneBolt:true});
  app.combat.damageEnemy(boss,200);
  assert.equal(shoulder.integrity,shoulder.maxIntegrity);
  fire(shoulder.x,{armorPierce:.35});
  assert.equal(shoulder.integrity,shoulder.maxIntegrity-135);
  until(()=>!shoulder.exposed,3);
  fire(shoulder.x);
  assert.equal(shoulder.integrity,shoulder.maxIntegrity-135);
  assert.equal(shoulder.marker.visible,false);
});

test('shoulder state resets at restart and the pilot only appears on chapter 11',()=>{
  const boss=arena(),shoulder=boss.shoulder;
  let disposals=0;
  shoulder.marker.material.addEventListener('dispose',()=>disposals++);
  shoulder.integrity=0;
  const fresh=arena().shoulder;
  assert.equal(disposals,1);
  assert.equal(fresh.integrity,fresh.maxIntegrity);
  assert.equal(fresh.exposed,false);
  assert.equal(arena(3).shoulder,undefined);
});
