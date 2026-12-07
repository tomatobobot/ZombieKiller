import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowser } from './helpers/browser.js';
import { GameApp } from '../src/app/game-app.js';
import { CONFIG } from '../src/data/config.js';
import { routePack, PACK_NAMES, ROUTE_BUDGET } from '../src/data/route-packs.js';
import { ENEMY_ATTACKS } from '../src/data/enemy-tactics.js';

installBrowser();Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>app.destroy());
function routeArena(chapter=17) {
  app.startChapter(chapter);
  for(const enemy of app.enemies) if(!enemy.isBoss) enemy.kill();
  app.expedition.stages=[];app.expedition.branches.choices=[];app.player.z=app.currentChapter.baseLength-60;
  return app.expedition;
}

test('five route pack formations respect all 500 chapter unlocks, lanes, difficulty and per-pack limits',()=>{
  for(const ch of CONFIG.CHAPTERS) for(const diff of Object.values(CONFIG.DIFFICULTIES)) {
    const names=new Set(),types=new Set();
    for(let i=0;i<5;i++) {
      const pack=routePack(ch,i,diff);names.add(pack.name);
      assert.ok(pack.members.length>=8 && pack.members.length<=14);
      for(const member of pack.members) {
        const spec=CONFIG.ENEMIES[member.type];assert.ok(spec);
        assert.ok(!spec.unlock || spec.unlock<=ch.id);
        assert.ok(member.lane>=0 && member.lane<ch.lanes && Number.isInteger(member.lane));
        types.add(member.type);
      }
    }
    assert.equal(names.size,PACK_NAMES.length);assert.ok(types.size>=2);
    if(ch.id>=14) assert.ok(types.size>=5);
  }
});

test('route pressure begins at the opening handoff, keeps spawning near mission beacons and obeys live budgets',()=>{
  const m=routeArena(),director=m.route;
  assert.equal(director.spawned,0);m.update(.05);
  assert.ok(director.spawned>=8);
  const born=app.enemies.filter(e=>e.routeEnemy);
  assert.ok(born.every(e=>e.z>=app.player.z+44 && e.spawnFade===0));
  born[0].update(.15,0,0,app.player.z,6,app.vfx);assert.ok(born[0].spriteMat.opacity>0 && born[0].spriteMat.opacity<1);
  for(let step=0;step<500;step++) {
    app.player.z+=1.1;
    for(const enemy of app.enemies) if(enemy.routeEnemy && (step%17===0 || enemy.z<app.player.z+24)) enemy.kill();
    m.update(.1);
    assert.ok(app.enemies.filter(e=>e.routeEnemy && !e.dead).length<=ROUTE_BUDGET.maxAlive);
    assert.ok(app.props.filter(p=>p.routePickup).length<=3);
  }
  assert.ok(director.spawned>=100);assert.ok(director.wave>=15);
  assert.equal(app.props.some(p=>p.routePickup),true);
  app.startChapter(17);for(const enemy of app.enemies) if(!enemy.isBoss) enemy.kill();
  const stage=app.expedition.stages[0];app.player.z=stage.z-50;
  app.expedition.update(.05);assert.ok(app.expedition.route.spawned>0,'beacon approach no longer suppresses patrols');
});

test('paused/choosing states freeze the director; active encounter waves and the boss arena manage their own pressure',()=>{
  const m=routeArena();m.update(.05);const spawned=m.route.spawned,cooldown=m.route.cooldown;
  for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);m.update(5);assert.equal(m.route.spawned,spawned);assert.equal(m.route.cooldown,cooldown);}
  app.fsm.changeState('PLAYING');app.enemies.filter(e=>e.routeEnemy).forEach(e=>e.kill());
  const active={kind:'holdout'};for(let i=0;i<10;i++) m.route.update(1,active);assert.equal(m.route.spawned,spawned);
  app.bossEngaged=true;app.player.z=app.boss.z-20;for(let i=0;i<10;i++) m.route.update(1,null);assert.equal(m.route.spawned,spawned);
  app.startChapter(3);assert.equal(m.route.spawned,0);assert.equal(m.route.wave,0);assert.equal(app.props.some(p=>p.routePickup),false);
});

test('active battle loops sustain combat and never stall before the boss while avoiding bodies and warned attacks',()=>{
  for(const id of [1,3,17]) {
    app.startChapter(id);app.player.addUnits(18);app.player.addShield(8);app.player.setWeapon('Gatlin');
    let frames=0,gap=0,maxGap=0,lastHit=-10,lastAnyHit=0,maxRouteGap=0,hits=0;
    const damage=app.combat.damageEnemy.bind(app.combat);
    app.combat.damageEnemy=(enemy,...args)=>{if(!enemy.dead) lastAnyHit=app.runTime;if(enemy.routeEnemy && !enemy.dead) {lastHit=app.runTime;hits++;}return damage(enemy,...args);};
    try {
      while(frames++<6500 && !['VICTORY','DEFEAT'].includes(app.fsm.currentStateId)) {
        if(app.fsm.currentStateId==='CHOOSING') {app.expedition.choose(app.expedition.pendingChoices[1]);continue;}
        // This is a route/pace check with an active player; body contact is now
        // damaging, so a stationary no-input run is no longer a winning fixture.
        const p=app.player;
        const danger=x=>app.enemyAbilities.pending.reduce((sum,c)=>sum+(Math.abs(x-c.x)<ENEMY_ATTACKS[c.kind].radius+.4 && Math.abs(p.z+p.forwardSpeed*c.timer-c.z)<5?10:0),Math.abs(x)*.01)
          +app.enemyAbilities.hazards.reduce((sum,h)=>sum+(Math.hypot(x-h.x,p.z-h.z)<2?10:0),0)
          +app.enemies.reduce((sum,e)=>sum+(!e.dead && Math.abs(e.z-p.z)<4 && Math.abs(x-e.x)<e.radius+1.7?15:0),0);
        p.targetX=[-3.6,-1.8,0,1.8,3.6].sort((a,b)=>danger(a)-danger(b))[0];
        const previousZ=app.player.z;
        app.fsm.update(1/30);
        if(!app.bossEngaged) assert.ok(app.player.z>previousZ,`chapter ${id}: an intermediate encounter stalled at ${previousZ}m`);
        if(app.player.z>28 && !app.expedition.active && !app.bossEngaged && app.expedition.route.restTimer===0 && app.fsm.currentStateId==='PLAYING') maxRouteGap=Math.max(maxRouteGap,app.runTime-lastAnyHit);
        if(app.player.z>=app.currentChapter.baseLength-20 && !app.expedition.active && !app.bossEngaged && app.expedition.route.restTimer===0 && app.fsm.currentStateId==='PLAYING') {
          gap=app.runTime-lastHit>1/30 ? gap+1/30 : 0;maxGap=Math.max(maxGap,gap);
        } else gap=0;
      }
      assert.equal(app.fsm.currentStateId,'VICTORY',`chapter ${id}`);assert.equal(app.expedition.completed+app.expedition.missed,3);
      assert.equal(app.expedition.selected.length,app.expedition.completed);
      assert.ok(app.runTime>=110 && app.runTime<=180,`chapter ${id}: ${app.runTime}s`);
      assert.ok(app.expedition.route.spawned>=160 && hits>300);
      assert.ok(maxGap<3.5,`chapter ${id}: ${maxGap}s without route damage`);
      assert.ok(maxRouteGap<3.5,`chapter ${id}: ${maxRouteGap}s idle anywhere on the route, including the authored opening`);
      assert.ok(app.expedition.route.maxAlive<=ROUTE_BUDGET.maxAlive);
    } finally {app.combat.damageEnemy=damage;}
  }
});
