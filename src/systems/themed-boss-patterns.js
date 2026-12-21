import {THREE} from '../engine/three.js';
import {BOSS_THEMES,BOSS_DAMAGE,BOSS_COMBAT} from '../data/bosses.js';
import {createEnemyProjectile} from '../rendering/enemy-projectile.js';
import {bossPatternZones} from './boss-pattern-zones.js';
import {leadTargetZ} from './boss-weapons.js';
import {createBossFieldView} from '../rendering/boss-attack-view.js';

function ensureCovers(system,targetZ=system.game.player.z) {
  const g=system.game,p=g.player,width=g.currentChapter.roadWidth;
  for(let i=system.covers.length-1;i>=0;i--) {
    if(system.covers[i].z<=p.z) {
      const stale=system.covers.splice(i,1)[0];
      system.remove(stale.mesh);system.remove(stale.marker);
    }
  }
  if(system.covers.length) return;
  for(const side of [-1,1]) {
    const x=side*width/4,z=targetZ+3;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(width*.16,.85,.7),g.world.surfaces.structure(0,'#c0ab86'));
    mesh.name='可破坏沙海掩体';mesh.position.set(x,.425,z);mesh.receiveShadow=true;system.root.add(mesh);
    const marker=system.marker({x,z:targetZ-1,width:width*.18,length:5},'#85DCDE');
    system.covers.push({x,z,hp:2,mesh,marker,width:width*.18});
  }
}
function isCovered(system) {
  const p=system.game.player;
  return system.covers.some(c=>c.hp>0 && Math.abs(p.x-c.x)<c.width/2 && p.z<c.z && p.z>c.z-8);
}
function breakCovers(system,zones) {
  for(let i=system.covers.length-1;i>=0;i--) {
    const c=system.covers[i];
    if(!zones.some(z=>Math.abs(c.x-z.x)<z.width/2+c.width/2)) continue;
    c.hp--;system.game.vfx.burst(c.x,.65,c.z,'#CDBB99',8,4,.7);
    if(c.hp<=0) {system.remove(c.mesh);system.remove(c.marker);system.covers.splice(i,1);}
    else c.mesh.scale.y=.75;
  }
}
function themedPhase(system,boss,attack) {
  const g=system.game,p=g.player,ch=g.currentChapter,theme=BOSS_THEMES[boss.theme];
  if(!theme.patterns) return null;
  const kind=theme.patterns[attack];
  const duration=BOSS_COMBAT.skillWindup;
  const targetZ=leadTargetZ(g,boss,duration);
  const zones=bossPatternZones(ch,kind,system.attackIndex,p.x,targetZ,boss.z);
  if(kind==='sandblast') ensureCovers(system,targetZ);
  const phase={kind,zones,elapsed:0,duration,impactZ:targetZ,markers:zones.map(z=>system.marker(z,theme.color)),balls:[]};
  if(kind==='poison') {
    const origin=boss.art.origin('cast');
    phase.shots=zones.map(zone=>{
      const projectile=createEnemyProjectile(g,'venom',theme.color,6,g.bossFxArt);
      projectile.name='首领腐蚀毒团';projectile.visible=false;projectile.userData.trail.visible=false;
      projectile.userData.figure.scale.set(.85,.95,1);system.root.add(projectile,projectile.userData.trail);
      return {projectile,x:zone.x,z:zone.z,startX:origin.x,startZ:origin.z,startY:origin.y,endY:.12,arcHeight:2.2,boss:true};
    });
  }
  if(kind==='rockfall' || kind==='meteor' || kind==='crystalVolley') {
    const cell=kind==='rockfall'?2:kind==='meteor'?5:10;
    phase.shots=zones.map(zone=>{const projectile=createEnemyProjectile(g,kind,theme.color,cell,g.bossFxArt);projectile.visible=false;projectile.userData.trail.visible=false;
      projectile.userData.figure.scale.set(.9,1.1,1);system.root.add(projectile,projectile.userData.trail);
      return {projectile,x:zone.x,z:zone.z,startX:zone.x,startZ:zone.z+2,startY:9,endY:.15,arcHeight:0,boss:true,overhead:true};});
  }
  return phase;
}
const fieldKinds=new Set(['laser','pulse','eruption','lavafield','poison','drain','gravity','powerline','roots','resonance']);
function impactThemed(system,boss,phase) {
  const theme=BOSS_THEMES[boss.theme];if(!theme.patterns) return false;
  const g=system.game,covered=phase.kind==='sandblast' && isCovered(system);
  for(const [i,zone] of phase.zones.entries()) {
    g.vfx.shockwave(zone.x,.12,phase.shots?.[i]?.z ?? phase.impactZ,theme.color,zone.width,.4);
    if(fieldKinds.has(phase.kind)) {
      if(system.hazards.length>=4) {const old=system.hazards.shift();system.remove(old.marker);if(old.view)system.remove(old.view);}
      const view=createBossFieldView(g,boss,phase.kind,zone,phase.hand);system.root.add(view);
      const life=phase.kind==='poison' || phase.kind==='drain'?BOSS_COMBAT.poisonLife:BOSS_COMBAT.fieldLife;
      const hazard={kind:phase.kind,hand:phase.hand,zone,marker:phase.markers[i],view,life,duration:life,tick:0};
      system.hazards.push(hazard);
      // Only a squad inside the warning at impact takes the full skill hit.
      updateField(system,hazard,0,theme.attacks[(system.attackIndex-1)%2]);
      phase.markers[i].children[0].material.opacity=.06;
    } else {
      if(!covered && system.contains(zone)) system.damage(phase.kind==='rockfall'?3:2,theme.attacks[(system.attackIndex-1)%2]);
      system.remove(phase.markers[i]);
    }
  }
  if(phase.kind==='sandblast' || phase.kind==='sandquake') breakCovers(system,phase.zones);
  for(const shot of phase.shots || []) {system.remove(shot.projectile.userData.trail);system.remove(shot.projectile);}
  phase.balls.forEach(ball=>system.remove(ball));if(phase.sweep)system.remove(phase.sweep);system.recover(boss);return true;
}
function updateField(system,hazard,dt,impactLabel=null) {
  const g=system.game,p=g.player;
  if(hazard.kind==='gravity' && system.contains(hazard.zone) && !g.dodge.active) p.targetX+=Math.sign(hazard.zone.x-p.x)*dt*.6;
  if(hazard.tick>0 || !system.contains(hazard.zone)) return;
  hazard.tick=BOSS_COMBAT.fieldTick;
  const hit=impactLabel ? system.damage(2,impactLabel)
    : system.damage(['eruption','lavafield'].includes(hazard.kind)?2:1,'首领领域',BOSS_DAMAGE.field);
  if(hazard.kind==='drain') {const origin=g.boss.art.origin('cast',hazard.hand);g.vfx.spawnLightning(origin.x,origin.y,origin.z,p.x,1,p.z,'#B0DE75',.3);}
  if(hit===true && hazard.kind==='drain') g.boss.hp=Math.min(g.boss.maxHp,g.boss.hp+g.boss.maxHp*.02);
  if(hit===true && hazard.kind==='roots') p.chillTimer=Math.max(p.chillTimer,1.5);
  if(hit===true && (!hazard.kind || hazard.kind==='fissure')) {system.chill=2;p.chillTimer=Math.max(p.chillTimer,2);}
}
export {themedPhase,impactThemed,updateField,isCovered};
