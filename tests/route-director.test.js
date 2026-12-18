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

test('five route pack formations respect all campaign unlocks, lanes, difficulty and per-pack limits',()=>{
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

test('a starter rifle only fills gaps until the first weapon stretch or a firepower upgrade',()=>{
  for(const mode of ['starter','evolved','weapon','distance']) {
    const {route}=routeArena(18),p=app.player;
    p.z=mode==='distance'?114:40;
    if(mode==='evolved') app.firepower.tier=1;
    if(mode==='weapon') p.setWeapon('Gatlin');
    for(let i=0;i<3;i++) app.levels.spawnEnemy('LittleEnemy',0,p.z+30+i);
    route.update(.05,null);
    assert.equal(route.spawned,mode==='starter'?2:8);
    assert.equal(!!route.followUp,mode!=='starter');
  }
});

test('the two-lane opening staggers both heavies for the starting rifle only',()=>{
  for(const arsenal of [0,1]) {
    const save=app.saveData;
    app.saveData={...save,base:{arsenal}};
    try {
      app.startChapter(18);
      const pair=app.enemies.filter(e=>e.typeId==='PanHuEnemy' && e.z<170);
      assert.deepEqual(pair.map(e=>e.z),arsenal?[72,72]:[136,156]);
      assert.ok(pair[0].x*pair[1].x<0);
    } finally {app.saveData=save;}
  }
});

test('patrol gaps add ordinary zombies by weapon tier without advancing specialists or supply rewards',()=>{
  for(const [tier,size] of [[0,2],[1,4],[2,6]]) {
    const {route}=routeArena(5),p=app.player;
    p.addUnits(24-p.count);app.firepower.tier=tier;
    route.update(.05,null);
    const wave=route.wave,spawned=route.spawned,first=app.enemies.length;
    const ordinary=app.enemies.find(e=>e.routeEnemy && e.typeId==='LittleEnemy');
    p.z+=9;route.update(.85,null);
    const batch=app.enemies.slice(first);
    assert.equal(batch.length,size);
    assert.ok(batch.every(e=>e.typeId==='LittleEnemy' && e.routeEnemy && e.expedition && !e.isMiniBoss));
    assert.ok(batch.every(e=>e.maxHp===ordinary.maxHp && e.z>=p.z+44 && e.spawnFade===0));
    assert.equal(new Set(batch.map(e=>e.x)).size,Math.min(size,app.currentChapter.lanes));
    assert.equal(new Set(batch.map(e=>e.z)).size,size);
    route.update(.01,null);
    assert.equal(route.wave,wave);assert.equal(route.spawned,spawned+size);
    assert.ok(!app.props.some(prop=>prop.routePickup));
  }
});

test('extra ranks back off for depleted squads, crowds, scripted fights and the boss approach',()=>{
  for(const mode of ['depleted','close','crowded','reserve','holdout','airraid','lastStand','boss','rest']) {
    const {route}=routeArena(5),p=app.player;
    p.addUnits(24-p.count);app.firepower.tier=2;
    route.update(.05,null);const spawned=route.spawned;
    p.z+=9;
    if(mode==='depleted') p.addUnits(5-p.count);
    if(mode==='close') for(let i=0;i<4;i++) app.levels.spawnEnemy('LittleEnemy',i,p.z+10);
    if(mode==='crowded') for(let i=0;i<14;i++) app.levels.spawnEnemy('LittleEnemy',0,p.z+32);
    if(mode==='reserve') {
      for(let i=spawned;i<25;i++) app.levels.spawnEnemy('LittleEnemy',0,p.z+75).expedition=true;
    }
    if(mode==='lastStand') p.z=app.currentChapter.length-190;
    if(mode==='boss') app.bossEngaged=true;
    if(mode==='rest') route.restTimer=2;
    route.update(.85,['holdout','airraid'].includes(mode)?{kind:mode}:null);
    assert.equal(route.spawned-spawned,mode==='reserve'?1:0,mode);
    assert.equal(route.followUp,null);
  }
});

test('near reinforcements fill gaps despite distant enemies, then stop for crowds and the boss',()=>{
  const {route}=routeArena(6),p=app.player,ch=app.currentChapter;
  p.addUnits(100-p.count);app.firepower.tier=2;
  p.z=ch.length*.4-.1;
  for(let i=0;i<16;i++) app.levels.spawnEnemy('LittleEnemy',0,p.z+50);
  route.update(.05,null);
  assert.equal(route.spawned,0);
  p.z=ch.length*.4;
  route.update(.05,null);
  assert.equal(route.spawned,5);
  assert.equal(route.wave,0);
  const line=app.enemies.filter(e=>e.routeEnemy);
  assert.ok(line.every(e=>e.typeId==='LittleEnemy' && e.z>=p.z+23 && e.z<=p.z+31));
  for(const enemy of line) enemy.kill();
  route.update(4,null);
  assert.equal(route.spawned,5,'no refill while stopped');
  p.z+=7;
  const close=Array.from({length:4},()=>app.levels.spawnEnemy('LittleEnemy',0,p.z+12));
  route.update(.05,null);
  assert.equal(route.spawned,5);
  for(const e of close) e.kill();
  route.update(.05,{kind:'holdout'});
  assert.equal(route.spawned,5);
  route.update(.05,null);
  assert.equal(route.spawned,10);
  route.cooldown=10;
  p.z=ch.length-120;
  route.update(.05,null);
  assert.equal(route.spawned,15,'cover the gap after the final horde');
  p.z=ch.length-102;
  route.update(.05,null);
  assert.equal(route.spawned,15);
});

test('a fully evolved Gatlin has common targets throughout most of a moving chapter 5 patrol',()=>{
  const m=routeArena(5),p=app.player;
  m.events.clear();m.crossing.clear();
  p.z=app.currentChapter.baseLength+30;
  p.addUnits(24-p.count);p.shield=8;p.setWeapon('Gatlin');
  app.kills=75;app.firepower.tier=2;
  let samples=0,empty=0,total=0;
  for(let i=1;i<=720;i++) {
    app.fsm.update(1/30);
    if(i<=90) continue;
    const common=app.enemies.filter(e=>e.routeEnemy && !e.dead && e.typeId==='LittleEnemy' && e.z>=p.z && e.z<=p.z+40);
    samples++;total+=common.length;if(!common.length) empty++;
  }
  assert.equal(app.fsm.currentStateId,'PLAYING');
  assert.ok(total/samples>=3,'at least three common targets on average within 40 m');
  assert.ok(empty/samples<.3,'fewer than 30% of patrol frames without a common target');
  assert.ok(m.route.maxAlive<=ROUTE_BUDGET.maxAlive);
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
