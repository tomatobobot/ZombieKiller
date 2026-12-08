import fs from 'node:fs';
import {readRgbaPng} from '../tests/helpers/png.js';
import {ENEMY_MOTION} from '../src/data/enemy-motion.js';
import {estimateMotion} from './motion-field.js';

const output={},sources=new Map(),size=64,grid=16,spanScale=1.4;
function sample(clip,index) {
  if(!sources.has(clip.key))sources.set(clip.key,readRgbaPng(new URL(`../assets/${clip.key}.png`,import.meta.url)));
  const png=sources.get(clip.key),[x,y,w,h]=clip.frames[index],data=new Float32Array(size*size*4),span=clip.standing*spanScale;
  for(let py=0;py<size;py++)for(let px=0;px<size;px++) {
    const sx=Math.round(clip.root+((px+.5)/size-.5)*span),sy=Math.round(clip.ground-(1-(py+.5)/size)*span);
    if(sx<0 || sy<0 || sx>=w || sy>=h)continue;
    const source=((y+sy)*png.width+x+sx)*4,target=(py*size+px)*4,alpha=png.pixels[source+3]/255;
    if(alpha<.14)continue;
    for(let c=0;c<3;c++)data[target+c]=png.pixels[source+c]/255*alpha;data[target+3]=alpha;
  }
  return {size,data};
}
for(const [id,clips] of Object.entries(ENEMY_MOTION)) {
  const frames=Object.fromEntries(Object.entries(clips).map(([name,c])=>[name,c.frames.map((_,i)=>sample(c,i))]));
  const fields=[],offsets={},edges={};
  function add(a,b) {const index=fields.length;fields.push(a===b?new Float32Array(grid*grid*2):estimateMotion(a,b,grid));return index;}
  // Only attack playback needs a subdivided surface. Existing walking remains
  // one quad, with spatial entry/exit correspondences instead of hard swaps.
  offsets.attack=0;
  for(let i=0;i<12;i++)add(frames.attack[i],frames.attack[Math.min(11,i+1)]);
  for(let i=0;i<4;i++) {
    edges[`walk:${i}>attack:0`]=add(frames.walk[i],frames.attack[0]);
    edges[`attack:11>walk:${i}`]=add(frames.attack[11],frames.walk[i]);
  }
  const bytes=Buffer.alloc(fields.length*grid*grid*2);
  fields.forEach((motion,i)=>{
    for(let y=0;y<grid;y++)for(let x=0;x<grid;x++)for(let c=0;c<2;c++) {
      const source=(y*grid+x)*2+c,target=(i*grid*grid+(grid-1-y)*grid+x)*2+c;
      bytes[target]=Math.max(0,Math.min(255,Math.round(128+motion[source]*254)));
    }
  });
  output[id]={grid,height:fields.length*grid,offsets,edges,data:bytes.toString('base64')};
  console.log(`${id}: ${fields.length} offline motion fields`);
}
fs.writeFileSync(new URL('../src/data/enemy-motion-field.js',import.meta.url),'// Offline per-species correspondences, decoded once on demand.\nconst ENEMY_MOTION_FIELD='+JSON.stringify(output)+';\nexport {ENEMY_MOTION_FIELD};\n');
