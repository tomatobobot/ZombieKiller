import fs from 'node:fs';
import {readRgbaPng} from '../tests/helpers/png.js';
import {BOSS_MOTION} from '../src/data/boss-motion.js';
import {estimateMotion} from './motion-field.js';
import {stabilizeBossFlow} from './boss-flow-quality.js';

const output={},sources=new Map(),size=128,grid=32;
function frameImage(clip,index) {
  if(!sources.has(clip.key))sources.set(clip.key,readRgbaPng(new URL(`../assets/${clip.key}.png`,import.meta.url)));
  const png=sources.get(clip.key),[x,y,w,h]=clip.frames[index],data=new Float32Array(size*size*4),span=clip.standing*1.24;
  for(let py=0;py<size;py++)for(let px=0;px<size;px++) {
    const sx=Math.round(clip.root+((px+.5)/size-.5)*span),sy=Math.round(clip.frameGround[index]-(1-(py+.5)/size)*span);
    if(sx<0 || sy<0 || sx>=w || sy>=h)continue;
    const source=((y+sy)*png.width+x+sx)*4,target=(py*size+px)*4,alpha=png.pixels[source+3]/255;
    if(alpha<.14)continue;
    for(let c=0;c<3;c++)data[target+c]=png.pixels[source+c]/255*alpha;data[target+3]=alpha;
  }
  return {size,data};
}
for(const [family,clips] of Object.entries(BOSS_MOTION)) {
  const total=Object.values(clips).reduce((n,c)=>n+c.frames.length,0),bytes=Buffer.alloc(total*grid*grid*2),offsets={};let offset=0;
  for(const [name,clip] of Object.entries(clips)) {
    offsets[name]=offset;const frames=clip.frames.map((_,i)=>frameImage(clip,i));
    for(let i=0;i<frames.length;i++) {
      const next=name==='walk'?(i+1)%frames.length:Math.min(frames.length-1,i+1);
      const motion=i===next?new Float32Array(grid*grid*2):stabilizeBossFlow(
        estimateMotion(frames[i],frames[next]),estimateMotion(frames[next],frames[i]),grid
      );
      for(let y=0;y<grid;y++)for(let x=0;x<grid;x++) {
        const source=(y*grid+x)*2,target=((offset+i)*grid*grid+(grid-1-y)*grid+x)*2;
        bytes[target]=Math.max(0,Math.min(255,Math.round(128+motion[source]*254)));
        bytes[target+1]=Math.max(0,Math.min(255,Math.round(128+motion[source+1]*254)));
      }
    }
    offset+=frames.length;console.log(`${family}/${name}: ${frames.length} displacement fields`);
  }
  output[family]={grid,height:total*grid,offsets,data:bytes.toString('base64')};
}
fs.writeFileSync(new URL('../src/data/boss-motion-field.js',import.meta.url),'// Offline, confidence-checked and strain-limited patch correspondences.\nconst BOSS_MOTION_FIELD='+JSON.stringify(output)+';\nexport {BOSS_MOTION_FIELD};\n');
