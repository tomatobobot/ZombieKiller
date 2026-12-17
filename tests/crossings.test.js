import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {DECK_LENGTH,crossingKind} from '../src/data/crossings.js';
import {DODGE} from '../src/systems/dodge-system.js';

const PASSAGES=['rail','press','tunnel','runway'];
installBrowser();
const game=new GameApp({persist:false,autoStartLoop:false});
after(()=>game.destroy());

function begin(id) {
  game.startChapter(id);
  const system=game.expedition.crossing,p=game.player;
  p.addUnits(8-p.count);p.shield=0;game.skillEnergy=0;
  return {p,system,c:system.plan};
}
function move(system,x,z,from=z-.1) {
  game.player.x=game.player.targetX=x;
  game.player.z=z;
  system.update(x,from);
}

test('first four approaches have distinct 3D encounters and always allow steering around them',()=>{
  for(const [i,kind] of PASSAGES.entries()) {
    const {system,c,p}=begin(i+1);
    assert.equal(c.kind,kind);
    assert.equal(system.view.root.visible,false);
    assert.ok(c.z-c.lead>=150 && c.padZ>c.z+10 && c.deckZ+9<game.currentChapter.baseLength);
    const safeX=-Math.sign(c.x)*p.steeringLimit(game.currentChapter.roadWidth/2);
    for(let z=c.z-c.lead;z<c.z+9;z+=.15) move(system,safeX,z,z-.15);
    assert.equal(p.count,8);
    assert.ok(!system.hitObstacle && system.warned);
    assert.ok(system.view.root.visible);
    move(system,c.x,c.padZ,c.padZ-3);
    assert.equal(system.locked,true);
    assert.equal(p.shield,1);
    assert.equal(game.skillEnergy,10);
    move(system,c.x,c.padZ);
    move(system,c.deckX,c.deckZ);
    assert.equal(p.shield,1);
    assert.equal(game.skillEnergy,10);
    assert.equal(system.view.deck.rotation.x,0);
  }
});

test('moving obstacles sweep the approach without duplicating the impact and the broken deck can be bypassed',()=>{
  for(const [i] of PASSAGES.entries()) {
    const {system,c,p}=begin(i+1);
    move(system,c.x,c.z+1,c.z-6);
    const remaining=8-[4,2,1,2][i];
    assert.equal(p.count,remaining,c.kind);
    p.invulnTimer=0;
    move(system,c.x,c.z+1.1);
    assert.equal(p.count,remaining);
    move(system,c.deckX,c.padZ);
    assert.equal(system.locked,false);
    move(system,0,c.deckZ-4);
    assert.ok(system.view.deck.rotation.x>.5);
    assert.deepEqual(game.world.roadOpening.toArray(),[c.deckX,c.deckZ,c.width*.47,DECK_LENGTH*.5]);
    move(system,c.x,c.deckZ);
    assert.equal(p.count,remaining);
    assert.equal(system.hitDeck,false);
  }
});

function fifth(count=20) {
  const state=begin(5);
  assert.equal(state.c.kind,'rail');
  state.p.addUnits(count-state.p.count);
  return state;
}

test('chapter 5 train hits real formation edges, warns in advance, and leaves an escape lane',()=>{
  for(const formation of ['circle','triangle']) {
    const {system,c,p}=fifth();
    if(formation==='triangle') {p.toggleFormation();p.update(.1,0,5.6);}
    move(system,0,c.z-c.lead+.05);
    assert.ok(system.view.railGlow.visible && system.warned);
    assert.match(system.hint,/高铁/);
    // The center alone would miss by 16 cm in either track orientation.
    for(let z=c.z-2;z<c.z+8;z+=.17) move(system,0,z,z-.17);
    assert.ok(system.hitObstacle && p.count>=17 && p.count<=19);
    assert.equal(game.performance.hits,1);
    assert.match(game.hud.floaters.at(-1).text,/高铁擦碰/);
    assert.equal(system.view.railGlow.visible,false);
    const safe=fifth(100);
    move(safe.system,-Math.sign(safe.c.x)*3.6,safe.c.z+6,safe.c.z-6);
    assert.equal(safe.p.count,100);assert.equal(safe.system.hitObstacle,false);
  }
});

test('initial train impact costs 50% rounded up with a floor of four, even during a monster cooldown',()=>{
  for(const [n,lost] of [[2,2],[4,4],[5,4],[8,4],[20,10],[21,11],[100,50]]) {
    const {p,system,c}=fifth(n);
    p.invulnTimer=.28;
    move(system,c.x,c.z+.1,c.z-2);
    assert.equal(p.count,n-lost);
    assert.deepEqual(game.performance.snapshot(false).mainLoss,{source:'高铁正撞',units:lost});
    assert.equal(game.hud.floaters.at(-1).text,'高铁正撞 −'+lost+'人');
    assert.ok(game.shakeMag>.4);
    p.invulnTimer=0;move(system,c.x,c.z+4);assert.equal(p.count,n-lost);
    if(p.count) {
      const body=p.visualUnits[0].userData.bodyGroup;
      p.update(.18,.18,5.6);assert.ok(body.position.y>.8);
      p.update(.5,.68,5.6);assert.ok(Math.abs(body.position.y)<.02);
    }
  }
});

test('train shield, flight and timed dodge outcomes stay distinct and bonus energy is capped',()=>{
  for(const [shield,expected,left] of [[1,15,0],[2,20,0],[3,20,1]]) {
    const {p,c,system}=fifth();
    p.shield=shield;move(system,c.x,c.z,c.z-2);
    assert.equal(p.shield,left);assert.equal(p.count,expected);
    assert.equal(game.performance.blocks,Number(shield>=2));
    assert.match(game.hud.floaters.at(-1).text,shield>=2?/高铁格挡 护盾 −2/:/盾−1/);
  }
  for(const [elapsed,start,expected] of [[.05,0,32],[.05,90,100],[.17,0,0]]) {
    const {p,c,system}=fifth();
    game.skillEnergy=start;p.shield=2;
    assert.ok(game.dodge.trigger(-Math.sign(c.x)));game.dodge.update(elapsed);
    move(system,c.x,c.z,c.z-2);move(system,c.x,c.z+2);
    assert.equal(p.count,20);assert.equal(p.shield,2);assert.equal(game.skillEnergy,expected);
    assert.equal(game.dodge.perfectCount,Number(elapsed<=DODGE.perfectWindow));
  }
  const {p,c,system}=fifth();p.y=2;
  move(system,c.x,c.z+7,c.z-5);
  assert.equal(p.count,20);assert.equal(system.hitObstacle,false);
});

test('sustained train hits remove 20% of exposed troops every 0.15 game seconds at any update frequency',()=>{
  for(const hz of [30,60,120]) {
    const {p,c,system}=fifth();
    move(system,c.x,c.z+1,c.z-2);
    assert.equal(p.count,10);
    assert.match(system.hint,/持续伤害/);
    for(let i=1;i<=hz;i++) {
      game.runTime=i/hz;
      move(system,c.x,c.z+1,c.z+1);
      const tick=Math.floor(i*20/(3*hz));
      assert.equal(p.count,[10,8,6,4,3,2,1][tick]);
    }
    assert.equal(game.performance.damageSources.get('高铁正撞'),10);
    assert.equal(game.performance.damageSources.get('高铁持续伤害'),9);
    const tally=game.hud.floaters.filter(f=>f.railHits);
    assert.equal(tally.length,1);
    assert.match(tally[0].text,/高铁持续伤害 ×6\s+−9人/);
  }
});

test('sustained contact scales past the model cap and responds to partial escape between ticks',()=>{
  const {p,c,system}=fifth(100),z=c.z+2;
  p.formationMode='circle';p._layoutUnits(true);
  move(system,c.x,z,c.z-2);
  assert.equal(p.count,50);
  assert.ok(p.visualUnits.length<p.count);
  // Keep half the visible formation under the train, then only one soldier.
  p.visualUnits.forEach((u,i)=>u.position.x=i<p.visualUnits.length/2?0:2);
  game.runTime=.15;move(system,c.x,z,z);
  assert.equal(p.count,45);
  p.visualUnits.forEach((u,i)=>u.position.x=i?2:0);
  game.runTime=.30;move(system,c.x,z,z);
  assert.equal(p.count,44);
  p.visualUnits[0].position.x=2;
  game.runTime=.45;move(system,c.x,z,z);
  assert.equal(p.count,44);assert.equal(system.railTickAt,null);
  assert.equal(game.performance.damageSources.get('高铁持续伤害'),6);
});

test('leaving on a tick, flight and the tail clear exposure; re-entry never repeats the impact',()=>{
  const {p,c,system}=fifth(),z=c.z+1;
  move(system,c.x,z,c.z-1);
  for(const state of ['PAUSED','CHOOSING']) {
    game.fsm.changeState(state);game.fsm.update(1);system.update(c.x,z);
    assert.equal(p.count,10);
    game.fsm.changeState('PLAYING');
  }
  game.runTime=.15;
  p.x=-Math.sign(c.x)*3.8;system.update(c.x,z);
  assert.equal(p.count,10);assert.doesNotMatch(system.hint,/持续伤害/);
  game.runTime=.4;move(system,c.x,z,z);
  game.runTime=.54;move(system,c.x,z,z);assert.equal(p.count,10);
  game.runTime=.55;move(system,c.x,z,z);assert.equal(p.count,8);
  p.y=2;game.runTime=.7;move(system,c.x,z,z);assert.equal(p.count,8);
  p.y=0;game.runTime=1;move(system,c.x,z,z);
  game.runTime=1.2;move(system,c.x,c.z+8,z);
  assert.equal(p.count,8);assert.equal(system.railTickAt,null);
  const retry=fifth();assert.equal(retry.system.railTickAt,null);
});

test('only feet still on the rail take sustained damage, with one shield per tick and no repeated rail dodge bonus',()=>{
  const {p,c,system}=fifth(),z=c.z+1;
  p.shield=3;move(system,c.x,z,c.z-2);
  assert.equal(p.shield,1);
  game.runTime=.2;move(system,c.x,z,z);
  assert.equal(p.shield,0);assert.equal(p.count,20);
  assert.equal(game.performance.blocks,2);
  assert.match(game.hud.floaters.at(-1).text,/持续格挡 护盾 −1/);
  game.runTime=.4;move(system,c.x,z,z);assert.equal(p.count,16);

  const dodge=fifth();
  assert.ok(game.dodge.trigger(-Math.sign(dodge.c.x)));
  game.dodge.update(.04);
  move(dodge.system,dodge.c.x,dodge.c.z+1,dodge.c.z-2);
  assert.equal(game.skillEnergy,32);
  game.dodge.update(.2);game.runTime=.2;
  move(dodge.system,dodge.c.x,dodge.c.z+1);
  assert.equal(game.skillEnergy,32);assert.equal(dodge.p.count,16);

  const graze=fifth(4);
  graze.p._layoutUnits(true);
  const edge=Math.max(...graze.p.visualUnits.map(u=>u.position.x));
  const x=graze.c.x-1.35-edge;
  move(graze.system,x,graze.c.z+1,graze.c.z-2);
  assert.equal(graze.p.count,3);
  game.runTime=1;move(graze.system,x,graze.c.z+1);
  assert.equal(graze.p.count,3);
});

test('chapter 5 fixed steps distinguish a sustained collision, immediate escape and defeat',()=>{
  for(const [count,escape,remaining,loss] of [[20,false,4,6],[20,true,10,0],[5,false,0,1],[4,false,0,0]]) {
    const {p,c,system}=fifth(count);
    for(const e of game.enemies) if(!e.isBoss) e.kill();
    game.expedition.route.restTimer=20;
    p._layoutUnits(true);
    p.x=p.targetX=c.x;p.z=c.z-6;
    for(let i=0;i<180 && p.z<c.z+9 && p.count>0;i++) {
      if(escape && system.hitObstacle) p.targetX=-Math.sign(c.x)*4;
      game.fsm.update(1/60);
    }
    assert.equal(p.count,remaining);
    assert.equal(game.fsm.currentStateId,remaining?'PLAYING':'DEFEAT');
    assert.equal(game.performance.damageSources.get('高铁持续伤害') || 0,loss);
  }
});

test('a moving train clears zombies ahead of the player, with normal kill credit and no repeated rewards',()=>{
  const {p,c}=fifth();
  for(const e of game.enemies) if(!e.isBoss) e.kill();
  p.z=c.z-4;p.x=p.targetX=-c.x;
  const z=c.z+12;
  const victim=game.levels.spawnEnemy('LittleEnemy',c.x,z);
  const elite=game.levels.spawnMiniBoss(c.x,z+1);
  const safe=game.levels.spawnEnemy('LittleEnemy',-c.x,z);
  game.interactions.update(1/60,5.6,p.x,p.z-3);
  assert.ok(victim.combatDefeated && elite.combatDefeated);
  assert.ok(!safe.dead && !game.boss.dead);
  const gold=game.runGold;
  assert.equal(game.kills,2);assert.equal(game.firepower.chain,2);
  game.interactions.update(1/60,5.6,p.x,p.z);
  assert.equal(game.kills,2);assert.equal(game.runGold,gold);
});

test('other crossings distinguish the press, cold surge, tractor, and open deck',()=>{
  for(const [id,loss,label] of [[2,6,'冲压机'],[3,1,'涌水'],[4,4,'牵引车']]) {
    const {system,c,p}=begin(id);
    p.addUnits(40-p.count);
    move(system,c.x,c.z,c.z-4);
    assert.equal(p.count,40-loss);assert.equal(game.performance.damageSources.get(label),loss);
    if(id===3) assert.equal(p.chillTimer,1.5);
    p.invulnTimer=0;move(system,c.deckX,c.deckZ,c.deckZ-5);
    assert.equal(game.performance.damageSources.get('断桥'),Math.ceil((40-loss)/10));
  }
});

test('a single flank can graze a machine, water jet or open deck without taking a direct hit',()=>{
  for(const id of [2,3,4]) for(const mode of ['circle','triangle']) {
    const {p,c,system}=begin(id);
    p.addUnits(28-p.count);p.formationMode=mode;p._layoutUnits(true);
    const x=c.x-Math.sign(c.x)*(id===4?3.2:1.8);
    move(system,x,c.z+5,c.z-6);
    assert.equal(p.count,27,c.kind+' '+mode);
    assert.equal(p.chillTimer,id===3?1.5:0);
    assert.ok(system.hitObstacle);
    p.invulnTimer=0;
    const side=c.deckX===0?1:-Math.sign(c.deckX);
    move(system,c.deckX+side*(c.width*.47+.75),c.deckZ+7,c.deckZ-6);
    assert.equal(system.hitDeck,true);assert.equal(p.count,26);
    p.invulnTimer=0;move(system,c.deckX,c.deckZ);
    assert.equal(p.count,26);
  }
});

test('temporary protection cannot consume a persistent obstacle or deck, and a block ends contact',()=>{
  for(const id of [2,3,4]) {
    const {p,c,system}=begin(id);
    p.invulnTimer=.12;p.shield=1;
    move(system,c.x,c.z);move(system,c.x,c.z+.05);
    assert.equal(system.hitObstacle,false);assert.equal(p.shield,1);
    assert.equal(game.hud.floaters.filter(f=>f.text.includes('受击保护')).length,1);
    p.invulnTimer=0;move(system,c.x,c.z+.1);
    assert.equal(system.hitObstacle,true);assert.equal(p.shield,0);
    assert.match(game.hud.floaters.at(-1).text,/护盾 −1/);
    p.invulnTimer=0;move(system,c.x,c.z+.2);
    assert.equal(p.chillTimer,0);assert.equal(p.count,8);
    p.invulnTimer=.1;move(system,c.deckX,c.deckZ);
    assert.equal(system.hitDeck,false);
    p.invulnTimer=0;move(system,c.deckX,c.deckZ+.1);
    assert.equal(p.count,7);assert.equal(system.hitDeck,true);
  }
});

test('every campaign road layout retains a safe edge for both full formations',()=>{
  const layouts=new Map();
  for(const chapter of game.config.CHAPTERS) {
    const kind=crossingKind(chapter);
    layouts.set([kind,chapter.lanes,chapter.roadWidth].join('/'),{kind,chapter});
  }
  const {p,system}=begin(4);
  p.addUnits(100-p.count);
  for(const mode of ['circle','triangle']) {
    p.formationMode=mode;p._layoutUnits(true);
    for(const {kind,chapter} of layouts.values()) for(const side of [-1,1]) {
      const width=chapter.roadWidth/chapter.lanes;
      const x=side*width*(chapter.lanes===3?1:.5);
      const deckX=chapter.lanes===3?0:-x;
      const limit=p.steeringLimit(chapter.roadWidth/2);
      system.plan={kind,width,x,deckX,z:200,padZ:235,deckZ:250,lead:22};
      system.hitObstacle=system.hitDeck=system.locked=false;
      move(system,-side*limit,207,194);
      assert.equal(system.hitObstacle,false,[chapter.id,kind,side,mode].join(' '));
      move(system,side*limit,257,244);
      assert.equal(system.hitDeck,false,[chapter.id,kind,side,mode].join(' '));
      assert.equal(p.count,100);
    }
  }
});

test('missed switch leaves one real opening, respects shields and flight, and cleans up after passage',()=>{
  const {system,c,p}=begin(1);
  p.y=2;move(system,c.x,c.z);move(system,c.x,c.padZ);
  assert.equal(p.count,8);assert.equal(system.locked,false);
  p.y=0;p.shield=1;
  move(system,c.deckX,c.deckZ+4,c.deckZ-4);
  assert.ok(system.hitDeck);assert.equal(p.shield,0);
  assert.equal(p.count,8);assert.equal(game.performance.blocks,1);
  const root=system.view.root;
  move(system,c.deckX,c.deckZ+23);
  assert.equal(root.parent,null);
  assert.equal(root.children.length,0);
  assert.equal(game.world.roadOpening.length(),0);
});

test('train warning and pressure plate freeze in overlays, precise dodge works and restart releases private assets',()=>{
  const {system,c,p}=begin(1);
  move(system,c.x,c.z-6);
  const view=system.view,root=view.root,position=view.obstacle.position.clone();
  let released=0;view.pad.material.addEventListener('dispose',()=>released++);
  for(const state of ['PAUSED','CHOOSING']) {
    game.fsm.changeState(state);
    move(system,c.x,c.padZ,c.z-6);
    assert.ok(view.obstacle.position.equals(position));assert.equal(system.locked,false);
  }
  game.fsm.changeState('PLAYING');
  assert.ok(game.dodge.trigger(-Math.sign(c.x)));
  game.dodge.update(.05);
  move(system,c.x,c.z+.01);
  assert.equal(game.dodge.perfectCount,1);assert.equal(p.count,8);
  game.startChapter(1);
  assert.equal(root.parent,null);assert.equal(released,1);assert.equal(game.world.roadOpening.length(),0);
  assert.equal(game.expedition.crossing.view.obstacle.geometry,view.obstacle.geometry);
});

test('consecutive perfect dodges cap bonus and time dilation, and reset on a miss, damage, timeout or restart',()=>{
  const {p}=begin(1),d=game.dodge;
  const evade=()=>{
    d.update(DODGE.cooldown);
    assert.ok(d.trigger());d.update(.04);
    assert.equal(game.interactions.damagePlayer(1),'dodge');
    game.interactions.damagePlayer(1);
  };
  evade();assert.equal(game.skillEnergy,12);assert.equal(d.slowTime,0);
  evade();assert.equal(game.skillEnergy,28);assert.ok(d.slowTime>0);
  evade();assert.equal(game.skillEnergy,48);assert.ok(p.boostTimer>0);
  evade();assert.equal(game.skillEnergy,68);assert.equal(d.streak,3);
  d.update(4);d.trigger();d.update(.3);assert.equal(d.streak,0);
  evade();d.update(.3);game.interactions.damagePlayer(1);assert.equal(d.streak,0);
  p.invulnTimer=0;evade();d.update(9);assert.equal(d.streak,0);
  evade();evade();game.startChapter(2);assert.equal(d.streak,0);assert.equal(d.slowTime,0);
});

test('normal fixed steps advance through the warning, switch and deck without any new controls',()=>{
  for(const id of [1,2,3,4]) {
    const {p,system,c}=begin(id);
    p.z=c.z-c.lead-1;
    p.x=p.targetX=-Math.sign(c.x)*p.steeringLimit(game.currentChapter.roadWidth/2);
    // Isolate movement and triggering from unrelated combat losses.
    p.invulnTimer=90;
    let shown=false;
    for(let i=0;i<720 && p.z<c.deckZ+5;i++) {
      if(p.z>=c.padZ-7) p.targetX=c.x;
      game.fsm.update(1/60);
      shown ||= system.view?.warning.visible;
    }
    assert.ok(shown && system.warned,c.kind);
    assert.equal(system.hitObstacle,false,c.kind);
    assert.ok(system.locked,c.kind);
    assert.ok(p.z>=c.deckZ+5 && !system.hitDeck,c.kind);
  }
});
