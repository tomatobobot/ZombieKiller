import fs from 'node:fs';
import {readRgbaPng} from '../tests/helpers/png.js';
import {ENEMIES} from '../src/data/enemies.js';
import {ENDGAME_ENEMY_SHEETS} from '../src/data/endgame-enemies.js';

// Measure original RGBA pixels only; fixed registration per species/action.
const groups={
  core:['LittleEnemy','PanHuEnemy','BomberEnemy'],
  raiders:['RunnerEnemy','ShieldEnemy','SpitterEnemy','ChargerEnemy'],
  casters:['PlagueMedicEnemy','SummonerEnemy','FrostEnemy','StalkerEnemy'],
  reinforcements:['EmberEnemy','MortarEnemy','LeechEnemy','DisruptorEnemy','AegisEnemy','SplitterEnemy'],
  expansion_a:['CleaverEnemy','BastionEnemy','LancerEnemy','HailEnemy','VenomEnemy','ArcSentinelEnemy'],
  expansion_b:['ReaperEnemy','SaboteurEnemy','WarDrummerEnemy','PurifierEnemy','VoltRunnerEnemy','GravityTrapperEnemy']
};
const origins={SpitterEnemy:[.80,.40],FrostEnemy:[.79,.38],EmberEnemy:[.16,.35],MortarEnemy:[.25,.27],LeechEnemy:[.24,.44],
  DisruptorEnemy:[.28,.44],HailEnemy:[.22,.35],VenomEnemy:[.25,.40],ArcSentinelEnemy:[.25,.45],SaboteurEnemy:[.25,.42],GravityTrapperEnemy:[.75,.33],
  IceSniperEnemy:[.82,.29],RelayJammerEnemy:[.69,.36],SiegeSentinelEnemy:[.58,.39]};
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)],cache=new Map(),output={};
function png(key) {if(!cache.has(key))cache.set(key,readRgbaPng(new URL(`../assets/${key}.png`,import.meta.url)));return cache.get(key);}
function feet(image,rect) {
  const [x,y,w,h]=rect,b=image.bounds(x,y,w,h,128);
  if(!b || b.height<35)throw Error('Missing body in '+rect);
  const lower=image.bounds(x,b.y+b.height-Math.max(4,Math.floor(b.height*.07)),w,Math.max(4,Math.floor(b.height*.07)),160);
  return {height:b.height,ground:b.y+b.height-y,root:lower?lower.x+lower.width/2-x:w/2};
}
const sheets=[...Object.entries(groups).map(([group,types])=>[`npc_attacks_${group}_v1`,types,false]),
  ...Object.entries(ENDGAME_ENEMY_SHEETS).map(([key,types])=>[key,types,true])];
for(const [key,types,combined] of sheets) {
  const image=png(key);
  if(image.opaqueRatio>.6 || image.corners.some(a=>a>35))throw Error(`${key}: invalid transparent cutouts`);
  for(const [row,id] of types.entries()) {
    const spec=ENEMIES[id],walkKey=spec.atlas?.key || (id==='LittleEnemy'?'zombie_normal_sheet':id==='PanHuEnemy'?'zombie_brute_sheet':'zombie_bomber_sheet_v1'),source=png(walkKey);
    const a=spec.atlas || {columns:4,rows:1,column:0,row:0};
    const walkFrames=a.frameRects || Array.from({length:4},(_,i)=>{
      const x=Math.round((a.column+i)*source.width/a.columns),y=Math.round(a.row*source.height/a.rows);
      return [x,y,Math.round((a.column+i+1)*source.width/a.columns)-x,Math.round((a.row+1)*source.height/a.rows)-y];
    });
    const frames=Array.from({length:12},(_,i)=>{
      const columns=combined?8:12,rows=combined?4:types.length;
      const column=combined?(i+4)%8:i,sourceRow=combined?row*2+Math.floor((i+4)/8):row;
      const x=Math.round(column*image.width/columns),y=Math.round(sourceRow*image.height/rows);
      return [x,y,Math.round((column+1)*image.width/columns)-x,Math.round((sourceRow+1)*image.height/rows)-y];
    });
    const walkFeet=walkFrames.map(r=>feet(source,r)),attackFeet=frames.map(r=>feet(image,r));
    const h=walkFrames[0][3],bodyFraction=median(walkFeet.map(f=>f.height))/h;
    const standing=median([0,10,11].map(i=>attackFeet[i].height))/bodyFraction;
    const ground=median(attackFeet.map(f=>f.ground))+(1-median(walkFeet.map(f=>f.ground))/h)*standing;
    output[id]={
      walk:{key:walkKey,size:[source.width,source.height],standing:h,root:walkFrames[0][2]/2,ground:h,frames:walkFrames},
      attack:{key,size:[image.width,image.height],standing,ground,root:median([0,10,11].map(i=>attackFeet[i].root)),
        release:5,contact:6,origin:origins[id] || [.5,.48],frames}
    };
  }
}
fs.writeFileSync(new URL('../src/data/enemy-motion.js',import.meta.url),'// Measured by tools/measure-enemy-motion.js; original RGBA pixels unchanged.\nconst ENEMY_MOTION='+JSON.stringify(output)+';\nexport {ENEMY_MOTION};\n');
console.log(`Registered ${Object.keys(output).length} species, ${Object.keys(output).length*12} native attack poses.`);
