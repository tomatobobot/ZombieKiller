import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimateMotion} from '../tools/motion-field.js';
import {BOSS_MOTION_FIELD} from '../src/data/boss-motion-field.js';
import {BOSS_MOTION} from '../src/data/boss-motion.js';
import {BossMotionFields} from '../src/rendering/boss-motion-field.js';

function pattern(dx=0,dy=0) {
  const size=128,data=new Float32Array(size*size*4);
  for(let y=32;y<96;y++)for(let x=38;x<90;x++) {const i=((y+dy)*size+x+dx)*4;data[i]=(x-38)/52;data[i+1]=(y-32)/64;data[i+2]=.3+Math.sin(x*.6)*.1;data[i+3]=1;}
  return {size,data};
}
test('appearance correspondence follows actual translated features instead of dissolving stationary images',()=>{
  const motion=estimateMotion(pattern(),pattern(12,-4));let error=0,count=0;
  for(let y=10;y<22;y++)for(let x=12;x<21;x++){const i=(y*32+x)*2;error+=Math.hypot(motion[i]-12/128,motion[i+1]-4/128);count++;}
  assert.ok(error/count<.02,'feature motion must recover direction and distance, within a few source pixels');
  const still=estimateMotion(pattern(),pattern());assert.ok(still.every(x=>Math.abs(x)<1e-6),'unchanged features must remain still');
});

test('every Boss pose keeps its soles anchored and bounds compression and stretching throughout interpolation',()=>{
  for(const [family,spec] of Object.entries(BOSS_MOTION_FIELD)) {
    const bytes=Buffer.from(spec.data,'base64');assert.equal(bytes.length,spec.grid*spec.height*2);
    let offset=0;
    for(const [name,clip] of Object.entries(BOSS_MOTION[family])) {assert.equal(spec.offsets[name],offset);offset+=clip.frames.length;}
    assert.equal(spec.height,offset*spec.grid);assert.ok(spec.height<=4096);
    for(let frame=0;frame<offset;frame++)for(let y=0;y<31;y++)for(let x=0;x<31;x++) {
      const i=(frame*32*32+y*32+x)*2,rx=i+2,up=i+64,scale=31/254;
      if(y===0)assert.deepEqual([bytes[i],bytes[i+1]],[128,128],'the world ground edge must stay planted');
      const dxX=(bytes[rx]-bytes[i])*scale,dxY=(bytes[rx+1]-bytes[i+1])*scale;
      const dyX=(bytes[up]-bytes[i])*scale,dyY=(bytes[up+1]-bytes[i+1])*scale;
      for(const t of [.25,.5,.75,1]) {
        const area=(1+t*dxX)*(1+t*dyY)-t*t*dxY*dyX;
        assert.ok(area>=.6 && area<=1.4,`${family} frame ${frame}: area ratio ${area}`);
      }
    }
  }
});

test('motion textures are decoded once per family, reused between chapters and released once',()=>{
  const library=new BossMotionFields(),a=library.get('generic');assert.equal(library.get('generic'),a);
  assert.equal(a.texture.generateMipmaps,false);assert.equal(a.texture.image.data.length,a.spec.grid*a.spec.height*2);
  let disposed=0;a.texture.addEventListener('dispose',()=>disposed++);library.dispose();library.dispose();assert.equal(disposed,1);
});
