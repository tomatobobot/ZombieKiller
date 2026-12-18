import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {TARGET_RING_RATIO} from '../src/rendering/textures.js';
import {GameApp} from '../src/app/game-app.js';
import {floaterLabel} from '../src/ui/combat-feedback.js';

installBrowser();
const app=new GameApp({persist:false,autoStartLoop:false});
after(()=>app.destroy());

test('authored and procedural screws stop taking bullets at their bonus cap',()=>{
  for(const id of [1,2,4,8,12,13,25,124,859,1000]) {
    app.startChapter(id);
    const screws=app.gates.filter(g=>g.hasScrew);
    assert.ok(screws.length);
    for(const gate of screws) {
      const cap=id===2?(gate.z===18?2:4):(gate.z<60?8:12);
      for(let i=0;i<500;i++) gate.onBulletHit(100);
      assert.equal(gate.op,'addUnit');
      assert.equal(gate.value,cap);
      assert.equal(gate.canHitScrew,false);
      assert.equal(gate.onBulletHit(100).hit,false);
    }
  }
});

test('a large formation cannot claim a positive gate by straddling the seam',()=>{
  for(const [id,z] of [[3,218],[8,274],[8,525],[10,24],[859,24]]) {
    app.startChapter(id);
    const p=app.player,w=app.currentChapter.roadWidth/2;
    p.addUnits(100-p.count);
    p.z=z-5;app.interactions.updateGates(0,w);
    assert.equal(app.interactions.selectedGate,null);
    p.z=z;app.interactions.updateGates(0,w);
    assert.ok(!app.gates.some(g=>g.consumed));
    const reward=app.gates.find(g=>g.z===z && g.isPositive());
    p.x=reward.x;app.interactions.updateGates(0,w);
    assert.equal(reward.consumed,true);
    assert.equal(app.gates.filter(g=>g.consumed).length,1);
  }
});

test('the desert keeps its aerial multiplier but requires a lane change for the second one',()=>{
  for(const steer of [false,true]) {
    app.startChapter(4);
    const p=app.player,w=app.currentChapter.roadWidth/2;
    p.addUnits(20-p.count);
    p.z=134;p.y=2.3;app.interactions.updateGates(0,w);
    assert.equal(p.count,40);
    p.z=432;p.y=0;
    if(steer) p.x=app.levels.laneX(app.currentChapter,0);
    app.interactions.updateGates(0,w);
    assert.equal(p.count,steer?80:20);
  }
});

test('later desert jumps offer the gun on the left and the multiplier on the right',()=>{
  for(const id of [12,20,124,492]) {
    app.startChapter(id);
    const p=app.player,half=app.currentChapter.roadWidth/2;
    p.z=134;p.y=2.3;
    const count=p.count;
    app.interactions.updateGates(0,half);
    assert.equal(app.interactions.selectedGate,null);assert.equal(p.count,count);
    assert.ok(app.gates.some(g=>g.z===134 && g.op==='weapon' && g.x>0));
    p.x=app.levels.laneX(app.currentChapter,2);
    app.interactions.updateGates(0,half);
    assert.equal(p.count,count*2);
  }
});

test('weapon gates grant only the chosen loadout, including both orbital options',()=>{
  for(const [id,z,weapon] of [[2,356,'Gatlin'],[7,324,'PlasmaRailgun'],[8,146,'RocketLauncher'],[8,146,'PlasmaRailgun']]) {
    app.startChapter(id);
    const gate=app.gates.find(g=>g.z===z && g.weaponId===weapon);
    const p=app.player,w=app.currentChapter.roadWidth/2,before=p.weaponId;
    p.z=z;app.interactions.updateGates(0,w);
    assert.equal(p.weaponId,before);
    p.x=gate.x;app.interactions.updateGates(0,w);
    assert.equal(p.weaponId,weapon);
    assert.ok(app.gates.filter(g=>g.z===z && g!==gate).every(g=>g.passed));
  }
});

test('centered squads skip both forks on two, three and four lanes, with chapter one kept forgiving',()=>{
  for(const id of [1,2,4,8,130,1000]) {
    app.startChapter(id);
    const {branches}=app.expedition,p=app.player;
    for(const choice of branches.choices) {
      p.z=choice.z-10;branches.update(2);
      p.x=app.currentChapter.roadWidth/4;assert.equal(branches.hint().selected,'supply');
      p.x=-p.x;assert.equal(branches.hint().selected,'elite');
      p.x=0;assert.equal(branches.hint().selected,id===1?'supply':null);
      p.z=choice.z;branches.update();
      assert.equal(choice.state,id===1?'supply':'missed');
    }
    assert.equal(branches.supplyCount,id===1?2:0);
  }
});

test('the desert tank and orbital bonuses require leaving the weapon lane',()=>{
  app.startChapter(4);
  assert.ok(app.gates.some(g=>g.z===338 && g.op==='tank' && g.x<0 && g.y>2));
  app.startChapter(8);
  const lane=i=>app.levels.laneX(app.currentChapter,i);
  assert.ok(app.gates.some(g=>g.z===378 && g.op==='shield' && g.x===lane(3)));
  assert.ok(app.gates.some(g=>g.z===525 && g.op==='damage' && g.x===lane(0)));
});

test('patrol elite recruits and armor come from one reachable kit, with immediate credit at the drop cap',()=>{
  app.startChapter(8);
  const p=app.player,route=app.expedition.route,w=app.currentChapter.roadWidth/2;
  const count=p.count;
  const elite=route.spawnMember('PanHuEnemy',w*.8,5,true);
  app.combat.damageEnemy(elite,1e6);
  app.combat.damageEnemy(elite,1e6);
  const drops=()=>app.props.filter(o=>o.routePickup && !o.dead);
  assert.equal(drops().length,1);
  const kit=drops()[0];
  assert.equal(kit.kind,'medKit');assert.equal(kit.x,app.levels.laneX(app.currentChapter,0));
  assert.ok(kit.z>=p.z+16);
  assert.equal(app.runGold,elite.gold+30);assert.equal(app.skillEnergy,30);
  assert.equal(p.count,count);assert.equal(p.shield,0);
  assert.equal(floaterLabel('精英掉落医疗箱'),'精英掉落医疗箱');
  p.z=kit.z;p.x=kit.x;app.interactions.update(0,w);
  assert.equal(p.count,count+5);assert.equal(p.shield,1);
  route.cleanupSupplies();
  for(let i=0;i<3;i++) route.dropSupply('shieldPickup',i,60);
  app.combat.damageEnemy(route.spawnMember('PanHuEnemy',0,48,true),1e6);
  assert.equal(drops().length,3);
  assert.equal(p.count,count+10);assert.equal(p.shield,2);
});

test('patrol kits in neighboring lanes require steering unless pulled in by a magnet',()=>{
  for(const magnet of [false,true]) {
    app.startChapter(8);
    const p=app.player,w=app.currentChapter.roadWidth/2;
    p.addUnits(100-p.count);
    const kit=app.levels.spawnProp('medKit',app.levels.laneX(app.currentChapter,1),p.z);
    kit.routePickup=true;
    app.interactions.update(0,w);
    assert.equal(kit.dead,false);
    if(magnet) p.triggerMagnet(2);
    else p.x=kit.x;
    app.interactions.update(.03,w);
    assert.equal(p.count,105);
  }
});

test('canyon air raids lock the center seam once and can be sidestepped or blocked',()=>{
  for(const response of ['hold','steer','shield']) {
    app.startChapter(10);
    const m=app.expedition,p=app.player;
    p.addUnits(41-p.count);
    m.begin(m.stages.find(stage=>stage.kind==='airraid'));m.updateRaid(.01);
    const strike=m.strikes[0];
    assert.equal(strike.x,0);
    const circle=app.vfx.reticles.active.at(-1);
    assert.ok(Math.abs(circle.mesh.scale.x*TARGET_RING_RATIO-1.8)<1e-6);
    if(response==='steer') p.x=app.levels.laneX(app.currentChapter,0);
    if(response==='shield') p.addShield(1);
    p.z=strike.z;m.updateRaid(1.4);
    assert.equal(p.count,response==='hold'?32:41);
    assert.equal(p.shield,0);
    assert.equal(m.hit,response!=='steer');
  }
});
