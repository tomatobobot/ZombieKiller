import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {installBrowser} from './helpers/browser.js';
import {GameApp} from '../src/app/game-app.js';
import {CONFIG} from '../src/data/config.js';
import {encounterMembers} from '../src/data/enemy-encounters.js';
import {isRangedAttack,isChannel,ENEMY_ATTACKS} from '../src/data/enemy-tactics.js';

installBrowser();const originalRandom=Math.random;Math.random=()=>.25;
const app=new GameApp({persist:false,autoStartLoop:false});after(()=>{app.destroy();Math.random=originalRandom;});
function arena(chapter=17) {
  app.selectedDifficulty='normal';app.startChapter(chapter);
  for(const key of ['enemies','props','doors','gates','survivors']) {app[key].forEach(e=>e.dispose());app[key]=[];}
  app.boss=null;app.bosses.clear();app.enemyAbilities.clear();
  app.expedition.route.restTimer=100;app.expedition.branches.choices=[];app.expedition.events.events=[];
  app.player.addUnits(20-app.player.count);app.player.shield=0;app.player.invulnTimer=0;
}
function begin(kind='holdout') {
  const stage=app.expedition.stages.find(s=>s.kind===kind);app.player.z=stage.z;app.expedition.begin(stage);return stage;
}

test('every campaign encounter uses unlocked attack roles, keeps wave sizes and retains its elite',()=>{
  for(const ch of CONFIG.CHAPTERS) for(let wave=0;wave<3;wave++) for(const [count,eliteIndex] of [[6,-1],[5,2],[5,0]]) {
    const plan=encounterMembers(ch,wave,count,eliteIndex);assert.equal(plan.length,count);
    assert.equal(plan.filter(m=>m.elite).length,eliteIndex<0?0:1);
    for(const m of plan) {
      const spec=CONFIG.ENEMIES[m.type];assert.ok(spec && (!spec.unlock || spec.unlock<=ch.id));
      if(m.role==='ranged')assert.ok(isRangedAttack(spec.ability));
      if(m.role==='support')assert.ok(isChannel(spec.ability));
    }
    assert.ok(plan.some(m=>m.role==='flank'));
    if(ch.id>=3)assert.equal(plan.filter(m=>m.role==='ranged').length,1);
    if(ch.id>=6)assert.equal(plan.filter(m=>m.role==='support').length,1);
  }
});

test('normal mission waves automatically fire at the moving squad, and avoiding actual warnings reduces losses',()=>{
  const samples=[];
  for(const move of [false,true]) {
    arena();begin();let frames=0;
    while(frames++<180 && app.fsm.currentStateId==='PLAYING') {
      if(move) {
        const p=app.player;
        const danger=x=>app.enemyAbilities.pending.reduce((sum,c)=>sum+(Math.abs(x-c.x)<ENEMY_ATTACKS[c.kind].radius+.4 && Math.abs(p.z+p.forwardSpeed*c.timer-c.z)<6?10:0),Math.abs(x)*.01)
          +app.enemies.reduce((sum,e)=>sum+(!e.dead && Math.abs(e.z-p.z)<4 && Math.abs(x-e.x)<e.radius+1.6?15:0),0);
        p.targetX=[-3.6,-1.8,0,1.8,3.6].sort((a,b)=>danger(a)-danger(b))[0];
      }
      const z=app.player.z;app.fsm.update(1/60);assert.ok(app.player.z>z);
    }
    samples.push({...app.enemyAbilities.stats});
  }
  assert.ok(samples.every(s=>s.started>=2));assert.ok(samples[0].squadLost>0);
  assert.ok(samples[1].squadLost<samples[0].squadLost,JSON.stringify(samples));
});

test('mission, hunt and elite branch share the live budget without granting empty-wave rewards',()=>{
  for(const kind of ['holdout','hunt']) {
    arena();const stageZ=app.expedition.stages.find(s=>s.kind===kind).z;
    for(let i=0;i<36;i++){const e=app.levels.spawnEnemy('LittleEnemy',3,stageZ+50);e.expedition=true;}
    begin(kind);assert.equal(app.expedition.wave,0);assert.equal(app.expedition.enemies.length,0);
    app.expedition.update(.01);assert.equal(app.expedition.completed,0);assert.equal(app.expedition.wave,0);
    app.enemies[0].kill();app.expedition.update(.01);
    assert.equal(app.expedition.wave,1);assert.equal(app.expedition.enemies.length,1);
    assert.equal(app.enemies.filter(e=>e.expedition && !e.dead).length,36);
    if(kind==='hunt')assert.equal(app.expedition.enemies[0].isMiniBoss,true);
  }
  app.startChapter(17);for(let i=0;i<36;i++){const e=app.levels.spawnEnemy('LittleEnemy',0,20);e.expedition=true;}
  const branch=app.expedition.branches,choice=branch.choices[0];
  branch.choose(choice,'elite');assert.equal(choice.state,'missed');assert.equal(branch.active,null);assert.equal(app.expedition.bonusSelected.length,0);
});

test('ranged casts show a solid projectile and a soft trail, freeze with pause and release private resources once',()=>{
  arena();const source=app.levels.spawnEnemy('SpitterEnemy',0,app.player.z+35);source.abilityCooldown=100;
  assert.equal(app.enemyAbilities.cast(source,'spit'),true);const cast=app.enemyAbilities.pending[0],shot=cast.projectile;
  const {figure,core,trail}=shot.userData;assert.equal(source.attackState,'aim');assert.equal(figure.visible,true);
  assert.equal(figure.material.map,app.skillFxArt.texture);
  assert.ok(core.visible && core.material.isMeshStandardMaterial);
  assert.ok(figure.material.opacity<.5);
  assert.equal(shot.visible,false);assert.equal(trail.visible,false);
  app.enemyAbilities.update(cast.launchDelay+.25);assert.ok(source.attackProgress>0);assert.equal(cast.launched,true);
  const end=trail.geometry.attributes.position;assert.equal(end.count,2);
  assert.ok(Math.abs(end.getZ(1)-shot.position.z)<.0001);
  const point=shot.position.clone(),timer=cast.timer;app.fsm.changeState('PAUSED');app.enemyAbilities.update(5);
  assert.equal(cast.timer,timer);assert.deepEqual(shot.position,point);app.fsm.changeState('PLAYING');
  let trailDisposed=0,figureDisposed=0,sharedDisposed=0;
  trail.geometry.addEventListener('dispose',()=>trailDisposed++);figure.material.addEventListener('dispose',()=>figureDisposed++);
  const onDispose=()=>sharedDisposed++;app.skillFxArt.texture.addEventListener('dispose',onDispose);
  source.kill();app.enemyAbilities.update(cast.timer+.01);
  assert.equal(trailDisposed,1);assert.equal(figureDisposed,1);assert.equal(sharedDisposed,0);assert.equal(source.attackState,'ready');
  app.enemyAbilities.clear();assert.equal(trailDisposed,1);app.skillFxArt.texture.removeEventListener('dispose',onDispose);
});

test('elite and bounty guards include unlocked ranged support instead of only basic walkers',()=>{
  app.startChapter(175);const branch=app.expedition.branches;branch.choose(branch.choices[0],'elite');
  assert.ok(branch.active.enemies.some(e=>e.encounterRole==='ranged'));
  assert.ok(branch.active.enemies.some(e=>e.encounterRole==='support'));
  arena(175);const events=app.expedition.events;
  const event={kind:'bounty',state:'pending',lane:0,z:app.player.z,index:0};events.events=[event];
  assert.equal(events.begin(event),true);assert.equal(event.targets.length,6);
  assert.ok(event.targets.some(e=>e.encounterRole==='ranged'));assert.ok(event.targets.some(e=>e.encounterRole==='support'));
});
