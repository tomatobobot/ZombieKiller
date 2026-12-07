import {BUILD_CARDS,BUILD_PAIRS,FIRE_WEAPONS} from '../data/builds.js';
import {PLAYER_LOADOUTS} from '../data/player-art.js';
import {SHOT_STYLES,shotStyle} from '../data/skill-effects.js';
import {WEAPONS} from '../data/weapons.js';

function previewSpec(game,id) {
  const modules=new Set(game.builds.modules);modules.add(id);
  const drone=['droneCore','droneRelay','supplyWing','assaultWing','wingman'].includes(id);
  const weapon=WEAPONS[game.player.weaponId];
  const cold=modules.has('frostCore') || weapon?.element==='cold';
  const fire=modules.has('pyroCore') || FIRE_WEAPONS.has(game.player.weaponId);
  const electric=modules.has('stormLink') || weapon?.element==='electric';
  const style=shotStyle(modules,{cold,fire,electric},drone) || weapon?.shotStyle || null;
  const support=['armor','battery','recovery','formation','salvage'].includes(id);
  return {style,shot:SHOT_STYLES[style],cold,fire,electric,drone,support};
}
function synergyLinks(game,id) {
  const required=BUILD_CARDS[id]?.requires;
  if(required && game.builds.has(required)) return [required];
  const core=Object.keys(BUILD_PAIRS).find(core=>BUILD_PAIRS[core]===id);
  if(core && (game.builds.has(core) || core==='frostCore' && WEAPONS[game.player.weaponId]?.element==='cold'
    || core==='pyroCore' && FIRE_WEAPONS.has(game.player.weaponId) || core==='droneCore' && game.player.droneCount>0)) return [core];
  const pair=BUILD_PAIRS[id];return pair && game.builds.has(pair)?[pair]:[];
}
function fxCell(ctx,image,cell,x,y,w,h) {
  if(!image?.width) return;
  ctx.drawImage(image,cell%4*image.width/4,Math.floor(cell/4)*image.height/4,image.width/4,image.height/4,x,y,w,h);
}
/** A bounded illustration using the same registered figures and shot atlas as combat. */
function drawSkillPreview(ctx,game,id,rect,time) {
  const spec=previewSpec(game,id),r={x:rect.x,y:rect.y+rect.h*.5,w:rect.w,h:rect.h*.5};
  if(r.h<22) return;
  const t=Math.min(1,time/1.2),x=r.x+r.w/2,top=r.y+10,bottom=r.y+r.h-9;
  ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();ctx.fillStyle='#06151ce8';ctx.fillRect(r.x,r.y,r.w,r.h);
  const loadout=PLAYER_LOADOUTS[game.player.weaponId],hero=game.assets.textures[loadout.key]?.image;
  if(hero?.width) {const [sx,sy,sw,sh]=loadout.frameRects[1];ctx.drawImage(hero,sx,sy,sw,sh,x-9,bottom-13,18,18);}
  if(spec.support) {
    const radius=9+Math.min(1,t*2)*6;ctx.strokeStyle=id==='armor'?'#9bd6ff':'#93e7b8';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,bottom-5,radius,Math.PI,Math.PI*2);ctx.stroke();
    if(id==='battery' || id==='salvage') fxCell(ctx,game.assets.textures.skill_fx_v1?.image,6,x-9,top+(bottom-top)*(1-t),18,18);
    else if(hero?.width) {const [sx,sy,sw,sh]=loadout.frameRects[1];for(const side of [-1,1]) ctx.drawImage(hero,sx,sy,sw,sh,x+side*20-8,bottom-12,16,16);}
  } else {
    const enemy=game.assets.textures.zombie_normal_sheet?.image;
    for(const dx of spec.electric || id==='wildfire'?[-14,14]:[0]) if(enemy?.width) ctx.drawImage(enemy,0,0,enemy.width/4,enemy.height,x+dx-7,top-7,14,18);
    if(spec.drone) {
      const drone=game.assets.textures.player_supports_v1?.image;
      if(drone?.width) for(const side of [-1,1]) ctx.drawImage(drone,0,0,drone.width/2,drone.height/2,x+side*19-9,bottom-24,18,18);
    }
    const travel=Math.min(1,t/.6),y=bottom-16-(bottom-top-14)*travel;
    if(travel<1) {
      if(spec.shot) fxCell(ctx,game.assets.textures.skill_fx_v1?.image,spec.shot.cell,x-6,y-7,12,18);
      else {ctx.fillStyle='#ffe4a0';ctx.fillRect(x-1,y-7,id==='marksman'?4:2,10);}
      if(id==='rapid') {ctx.fillStyle='#a8dcff';ctx.fillRect(x-1,y+6,2,6);ctx.fillRect(x-1,y+16,2,6);}
    } else {
      const radius=8+Math.min(1,(t-.6)/.4)*8;
      fxCell(ctx,game.assets.textures.skill_fx_v1?.image,spec.shot?.impact ?? 11,x-radius,top-radius,radius*2,radius*2);
      if(spec.fire || spec.cold) {ctx.strokeStyle=spec.fire?'#ff9c57':'#8de7ff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,top+9,radius,5,0,0,Math.PI*2);ctx.stroke();}
      if(spec.electric) {ctx.strokeStyle='#a8edff';ctx.beginPath();ctx.moveTo(x-13,top);ctx.lineTo(x-3,top-5);ctx.lineTo(x+4,top+4);ctx.lineTo(x+14,top);ctx.stroke();}
    }
  }
  ctx.restore();
}
export {previewSpec,synergyLinks,drawSkillPreview};
