import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {FRONTIER_REGIONS,FRONTIER_MAPS} from '../src/data/frontier-regions.js';
import {tourMapForChapter} from '../src/data/tour-maps.js';
import {expeditionChapter,encounterPlan} from '../src/data/expeditions.js';
import {routeEventPlan,ROUTE_EVENTS} from '../src/data/route-events.js';
import {readRgbaPng} from './helpers/png.js';
import {horizonTexture} from '../src/rendering/atlas.js';

installBrowser();const random=Math.random;Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>{app.destroy();Math.random=random;});
function arena(kind) {
  const region=FRONTIER_REGIONS.find(r=>r.event===kind);app.startChapter(region.from);
  for(const key of ['enemies','props','gates','doors','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.enemyAbilities.clear();app.expedition.route.restTimer=100;
  const system=app.expedition.events,event=system.events.find(e=>e.kind===kind);assert.ok(event,kind);
  app.player.z=event.z;app.player.x=app.player.targetX=0;app.player.y=0;app.player.shield=0;
  app.player.addUnits(20-app.player.count);app.player.forwardSpeed=app.currentChapter.moveSpeed;
  assert.equal(system.begin(event),true);return {system,event};
}
function shoot(target,options={}) {
  app.bullets.clear();app.bullets.spawn({x:target.x,y:1.4,z:target.z-2,vx:0,vz:100,dmg:99999,life:1,...options});app.combat.updateBullets(.04);
}

test('frontier maps have distinct generated full-width backgrounds, alpha cutouts and prompt records',()=>{
  assert.equal(Object.keys(CONFIG.BIOMES).length,17);
  const metadata=JSON.parse(fs.readFileSync(new URL('../assets/generated-art.json',import.meta.url)));
  for(const region of FRONTIER_MAPS) {
    const bytes=fs.readFileSync(new URL(`../assets/${region.horizon}.png`,import.meta.url));
    assert.ok(bytes.readUInt32BE(16)>=2000 && bytes.readUInt32BE(20)>=700);
    assert.ok(metadata.assets.some(a=>a.file===region.horizon+'.png' && a.prompt));
    assert.equal(horizonTexture(region.biome).image.width,2172);
  }
  const png=readRgbaPng(new URL('../assets/frontier_landmarks_v1.png',import.meta.url));
  assert.ok(png.ratio>.45);assert.ok(png.corners.every(a=>a===0));
  for(let i=0;i<6;i++) {const b=png.bounds(i%3*512,Math.floor(i/3)*512,512,512,127);assert.ok(b && b.height>350 && b.width>250);}
});

test('each added sector contains its own new landscape, visits and optional objective without extending any route',()=>{
  for(const region of FRONTIER_REGIONS) {
    const chapters=CONFIG.CHAPTERS.slice(region.from-1,region.to);
    assert.equal(chapters.length,100);assert.ok(chapters.filter(c=>c.biome===region.biome).length>=60);
    assert.equal(chapters.at(-1).biome,region.biome);
    for(const base of chapters) for(let seed=0;seed<6;seed++) {
      const ch=expeditionChapter(base),stages=encounterPlan(ch,seed);
      const choices=[.28,.6].map(f=>({z:ch.baseLength-20+(ch.length-ch.baseLength)*f}));
      const plan=routeEventPlan(ch,stages,choices,seed),events=plan.filter(e=>e.kind===(tourMapForChapter(base.id)?.event ?? region.event));
      assert.equal(events.length,1);assert.ok(plan.length>=6 && plan.length<=8);
      const event=events[0],end=event.z+ch.moveSpeed*ROUTE_EVENTS[event.kind].duration;
      assert.ok(event.z>=ch.baseLength && end<ch.length-75);
      for(const point of [...stages,...choices]) assert.ok(end<=point.z-ch.moveSpeed*1.5 || event.z>=point.z+ch.moveSpeed*1.5);
      assert.ok(ch.travelSeconds<145);
    }
  }
  assert.ok(CONFIG.CHAPTERS.slice(0,300).every(ch=>!ch.frontierEvent));
});

test('new landmarks use a twelve-piece recycling pool and keep the playable road clear',()=>{
  for(const region of FRONTIER_REGIONS) {
    app.startChapter(region.from);const scenery=app.scenery,items=scenery.items.slice();
    assert.equal(items.length,12);assert.equal(scenery.poolSpan,360);
    for(let z=0;z<8000;z+=73) {
      scenery.update(.1,z/10,z);assert.deepEqual(scenery.items,items);
      for(const item of items) {
        assert.ok(Math.abs(item.plane.position.x)-item.plane.scale.x/2>app.currentChapter.roadWidth/2+4);
        assert.ok(item.z>=z-35 && item.z<z+360);
      }
    }
  }
});

test('escort rewards grounded proximity during actual forward travel, contact damages the rover only once per enemy',()=>{
  const {system,event}=arena('convoy'),p=app.player;const before=p.count;
  p.x=event.target.x;
  const enemy=app.levels.spawnEnemy('RunnerEnemy',event.target.x,event.target.z);
  system.update(.01);assert.equal(event.target.hp,2);system.update(.01);assert.equal(event.target.hp,2);
  enemy.kill();p.y=3;p.z+=app.currentChapter.moveSpeed*.4;system.update(.4);const held=event.escorted;assert.ok(held<.1);p.y=0;
  const start=p.z;
  for(let i=0;i<175 && system.active;i++) {p.z+=app.currentChapter.moveSpeed/30;system.update(1/30);}
  assert.ok(p.z>start+70);assert.equal(event.state,'completed');assert.equal(p.count,before+6);
  assert.equal(system.finish(true),false);assert.equal(p.count,before+6);assert.equal(app.fsm.currentStateId,'PLAYING');
});

test('leaving an escort or losing its rover forfeits its optional reward without a movement stop',()=>{
  for(const mode of ['away','destroyed']) {
    const {system,event}=arena('convoy'),count=app.player.count;
    app.player.x=event.target.x+4;
    if(mode==='destroyed') for(let i=0;i<3;i++) app.levels.spawnEnemy('RunnerEnemy',event.target.x,event.target.z);
    system.update(mode==='away'?8.01:.01);
    assert.equal(event.state,'missed');assert.equal(app.player.count,count);assert.equal(app.fsm.currentStateId,'PLAYING');
  }
});

test('nests spawn bounded real guards; real bullet kills stop spawning and weaken nearby survivors',()=>{
  const {system,event}=arena('nest');system.update(.81);assert.equal(event.spawned,1);
  const guard=app.enemies[0];assert.ok(guard.expedition && guard.entryTimer>0);
  const hp=event.target.hp;shoot(event.target,{x:event.target.x+4});assert.equal(event.target.hp,hp);
  shoot(event.target,{y:5});assert.equal(event.target.hp,hp);
  const far=app.levels.spawnEnemy('LittleEnemy',0,event.target.z+40),energy=app.skillEnergy;
  shoot(event.target);assert.equal(event.state,'completed');assert.equal(guard.slowTimer,4);assert.equal(far.slowTimer,0);
  assert.equal(app.skillEnergy,Math.min(100,energy+30));const spawned=event.spawned;
  system.update(4);assert.equal(event.spawned,spawned);
  const full=arena('nest');for(let i=0;i<36;i++){const e=app.levels.spawnEnemy('LittleEnemy',3,app.player.z+40);e.expedition=true;}
  full.system.update(.81);assert.equal(full.event.spawned,0);
});

test('crystal cores break in order and their chain bursts damage actual nearby enemies, with one final reward',()=>{
  const {system,event}=arena('crystals'),shield=app.player.shield;
  const laterHp=event.nodes[1].hp;shoot(event.nodes[1]);assert.equal(event.nodes[1].hp,laterHp);assert.equal(event.broken,0);
  const enemy=app.levels.spawnEnemy('PanHuEnemy',event.target.x+2,event.target.z,10),before=enemy.hp;
  shoot(event.target);assert.equal(event.broken,1);assert.ok(enemy.hp<before);assert.equal(system.completed,0);
  shoot(event.target);assert.equal(event.broken,2);shoot(event.target);
  assert.equal(event.state,'completed');assert.equal(system.completed,1);assert.equal(app.player.shield,shield+2);
  assert.equal(system.finish(true),false);assert.equal(app.player.shield,shield+2);
});

test('new objectives freeze on pause, choice and death; restart releases private visuals but retains shared art',()=>{
  for(const kind of ['convoy','nest','crystals']) {
    const {system,event}=arena(kind),figure=system.view.frontier.items[0].figure;
    const start=event.elapsed,z=event.target.z;let disposed=0,textureDisposed=0;
    figure.material.addEventListener('dispose',()=>disposed++);
    const texture=figure.material.map,onDispose=()=>textureDisposed++;texture.addEventListener('dispose',onDispose);
    for(const state of ['PAUSED','CHOOSING']) {app.fsm.changeState(state);system.update(20);assert.equal(event.elapsed,start);assert.equal(event.target.z,z);shoot(event.target);assert.ok(event.target.hp>0);}
    app.fsm.changeState('PLAYING');app.player.count=0;system.update(20);assert.equal(event.elapsed,start);
    app.startChapter(1);assert.equal(disposed,1);assert.equal(textureDisposed,0);assert.equal(system.active,null);
    texture.removeEventListener('dispose',onDispose);
  }
});

test('all three objectives can complete through normal moving, firing simulation without waiting or forced target damage',()=>{
  for(const kind of ['convoy','nest','crystals']) {
    const {system,event}=arena(kind);
    app.expedition.stages=[];app.expedition.branches.choices=[];system.events=[event];
    const start=app.player.z;
    for(let frame=0;frame<490 && event.state==='active';frame++) {
      app.player.targetX=event.target.x;const previous=app.player.z;
      app.fsm.update(1/60);assert.ok(app.player.z>previous);
    }
    assert.equal(event.state,'completed',kind);assert.equal(app.fsm.currentStateId,'PLAYING');
    assert.ok(app.player.z>start+20);assert.equal(system.completed,1);assert.equal(app.expedition.pendingChoices.length,0);
  }
});

test('solid objectives keep their orientation and show convoy steering guides or the other objective artwork',()=>{
  for(const [kind,cell] of [['convoy',3],['nest',4],['crystals',5]]) {
    const {system,event}=arena(kind);
    const {figure,meter}=system.view.frontier.items[0];
    const {min,max}=figure.geometry.boundingBox;
    assert.ok(max.x-min.x>1 && max.y-min.y>1 && max.z-min.z>1);
    assert.ok(figure.material.isMeshStandardMaterial && !figure.material.transparent);
    const rotation=figure.quaternion.clone();
    app.camera.rotateY(.35);
    system.view.sync(event);
    assert.ok(figure.quaternion.equals(rotation));
    assert.ok(meter.quaternion.equals(app.camera.quaternion));
    assert.ok(meter.position.y>figure.position.y+max.y);
    app.expedition.syncHud();assert.equal(app.ui.expeditionView.artCell,cell);
    const view=app.ui.interface,ctx=view.ctx,calls=[];
    view.ctx=new Proxy(ctx,{get(target,key){return key==='drawImage'?(...args)=>calls.push(args):Reflect.get(target,key);}});
    try {view.dirty=true;view.render();} finally {view.ctx=ctx;}
    assert.equal(calls.some(args=>args[0]===app.assets.textures.frontier_landmarks_v1.image && args[1]===cell%3*512 && args[2]===512),kind!=='convoy');
    if(kind==='convoy') {
      assert.equal(app.ui.expeditionView.routeVisual,'escort');
      const [left,right]=system.view.frontier.escortRails;
      assert.ok(left.position.x<event.target.x && right.position.x>event.target.x);
      app.player.x=event.target.x;system.update(.2);app.expedition.syncHud();
      assert.equal(app.ui.expeditionView.escorting,true);
      assert.ok(app.ui.expeditionView.eventProgress>0);
      app.player.y=3;system.update(.2);app.expedition.syncHud();
      assert.equal(app.ui.expeditionView.escorting,false);
    }
  }
});
