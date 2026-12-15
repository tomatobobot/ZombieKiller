import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {DECK_LENGTH} from '../src/data/crossings.js';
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

test('moving obstacle contacts are swept, one-shot, and the broken deck can be bypassed',()=>{
  for(const [i] of PASSAGES.entries()) {
    const {system,c,p}=begin(i+1);
    move(system,c.x,c.z+1,c.z-6);
    assert.equal(p.count,7,c.kind);
    p.invulnTimer=0;
    move(system,c.x,c.z+1.1);
    assert.equal(p.count,7);
    move(system,c.deckX,c.padZ);
    assert.equal(system.locked,false);
    move(system,0,c.deckZ-4);
    assert.ok(system.view.deck.rotation.x>.5);
    assert.deepEqual(game.world.roadOpening.toArray(),[c.deckX,c.deckZ,c.width*.47,DECK_LENGTH*.5]);
    move(system,c.x,c.deckZ);
    assert.equal(p.count,7);
    assert.equal(system.hitDeck,false);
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
