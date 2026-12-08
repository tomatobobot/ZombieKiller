import {THREE} from '../engine/three.js';
import {Assets} from '../assets/asset-store.js';
import {createSheetCloneTexture} from './entity-resources.js';
import {BossMotionFields} from './boss-motion-field.js';

// Native frames are spatially aligned by their offline displacement field.
// The surface moves between poses instead of dissolving two stationary cards.
const sampleFragment=`
uniform sampler2D bossNextMap;
uniform vec4 bossRectA, bossRectB, bossCellA, bossCellB;
uniform float bossFrameMix;
uniform float bossMotionSpatial;
varying vec2 bossUvA, bossUvB;
vec4 bossSample(sampler2D image, vec4 rect, vec4 cell, vec2 local) {
  vec2 p=rect.xy+local*rect.zw;
  if(any(lessThan(p,cell.xy)) || any(greaterThan(p,cell.zw))) return vec4(0.0);
  vec4 c=texture2D(image,p);
  if(c.a<0.14) return vec4(0.0);
  return vec4(c.rgb*c.a,c.a);
}
`;
const white=new THREE.Color(0xffffff);
class BossSequenceView {
  constructor(boss,clips,game,family) {
    this.boss=boss;this.clips=clips;this.span=boss.spriteH*1.24;
    this.game=game;game.bossMotionFields ||= new BossMotionFields();this.field=game.bossMotionFields.get(family);
    this.textures=new Map(Object.values(clips).map(c=>[c.key,null]));
    for(const key of this.textures.keys()) {
      const texture=createSheetCloneTexture(key,1);texture.userData.levelOwned=false;
      this.textures.set(key,texture);
    }
    this.uniforms={bossNextMap:{value:null},bossRectA:{value:new THREE.Vector4()},bossRectB:{value:new THREE.Vector4()},
      bossCellA:{value:new THREE.Vector4()},bossCellB:{value:new THREE.Vector4()},bossFrameMix:{value:0},
      bossMotionMap:{value:this.field.texture},bossMotionSlice:{value:new THREE.Vector2()},bossMotionEnabled:{value:0},bossMotionSpatial:{value:0},bossSpan:{value:this.span}};
    this.material=new THREE.MeshBasicMaterial({map:this.textures.values().next().value,transparent:true,alphaTest:.14,side:THREE.DoubleSide,forceSinglePass:true});
    this.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms);
      shader.vertexShader=`uniform sampler2D bossMotionMap;\nuniform vec2 bossMotionSlice;\nuniform float bossMotionEnabled,bossFrameMix,bossSpan;\nvarying vec2 bossUvA,bossUvB;\n`+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 fieldUv=vec2((uv.x*31.0+0.5)/32.0,bossMotionSlice.x+uv.y*bossMotionSlice.y);
        vec2 displacement=(texture2D(bossMotionMap,fieldUv).rg*255.0-128.0)/254.0*bossMotionEnabled;
        transformed.xy+=displacement*bossFrameMix*bossSpan;
        bossUvA=uv;bossUvB=uv+displacement;
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+sampleFragment)
        .replace('#include <map_fragment>',
          `vec4 bossA=bossSample(map,bossRectA,bossCellA,bossUvA);
           vec4 bossB=bossSample(bossNextMap,bossRectB,bossCellB,bossUvB);
           float mismatch=abs(bossA.a-bossB.a)+length(bossA.rgb/max(bossA.a,0.0001)-bossB.rgb/max(bossB.a,0.0001));
           float chooseNear=step(0.24,mismatch)*bossMotionSpatial;
           float detailMix=mix(bossFrameMix,step(0.5,bossFrameMix),chooseNear);
           if(bossMotionSpatial>0.5 && bossFrameMix>0.001 && bossFrameMix<0.999) {
             if(bossA.a<0.14 && bossB.a>=0.14) detailMix=1.0;
             if(bossB.a<0.14 && bossA.a>=0.14) detailMix=0.0;
           }
           vec4 bossC=mix(bossA,bossB,detailMix);
           diffuseColor *= vec4(bossC.rgb/max(bossC.a,0.0001),bossC.a);`);
    };
    this.material.customProgramCacheKey=()=> 'boss-spatial-motion-v4';
    this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(this.span,this.span,32,32),this.material);
    this.mesh.name='首领完整身体连续帧';this.mesh.position.y=this.span/2;this.mesh.rotation.y=Math.PI;
    this.mesh.visible=false;boss.group.add(this.mesh);this.point=new THREE.Vector3();
  }
  setFrame(clip,frame,nextClip=clip,nextFrame=frame,mix=0) {
    const a=this.clips[clip],b=this.clips[nextClip];
    // A delayed action source never fades a loaded character into empty pixels.
    const readyA=!!Assets.loadedKeys[a.key],readyB=!!Assets.loadedKeys[b.key];
    const selected=readyA?a:readyB?b:null;
    this.mesh.visible=!!selected || !!this.lastReady;this.boss.spriteMesh.visible=!this.mesh.visible;
    if(!selected) return;
    this.lastReady=true;
    if(!readyA) {clip=nextClip;frame=nextFrame;mix=0;}
    if(!readyB) {nextClip=clip;nextFrame=frame;mix=0;}
    this.material.map=this.textures.get(this.clips[clip].key);
    this.uniforms.bossNextMap.value=this.textures.get(this.clips[nextClip].key);
    this.registration(this.clips[clip],frame,this.uniforms.bossRectA.value,this.uniforms.bossCellA.value);
    this.registration(this.clips[nextClip],nextFrame,this.uniforms.bossRectB.value,this.uniforms.bossCellB.value);
    this.uniforms.bossFrameMix.value=mix;
    const adjacent=clip===nextClip && nextFrame===(frame+1)%this.clips[clip].frames.length;
    this.uniforms.bossMotionEnabled.value=adjacent && !this.game.reviewBossBlendOnly?1:0;
    this.uniforms.bossMotionSpatial.value=this.uniforms.bossMotionEnabled.value;
    const offset=(this.field.spec.offsets[clip]+frame)*32;
    this.uniforms.bossMotionSlice.value.set((offset+.5)/this.field.spec.height,31/this.field.spec.height);
    this.material.color.copy(this.boss.spriteMat.color).lerp(white,.75);
  }
  registration(clip,frame,rect,cell) {
    const [x,y,w,h]=clip.frames[frame],[width,height]=clip.size;
    const span=this.span/this.boss.spriteH*clip.standing;
    rect.set((x+clip.root-span/2)/width,1-(y+clip.ground)/height,span/width,span/height);
    cell.set((x+.5)/width,1-(y+h-.5)/height,(x+w-.5)/width,1-(y+.5)/height);
  }
  origin(clipName,frame,kind,hand='left') {
    const clip=this.clips[clipName],[,,w,h]=clip.frames[0];
    const cannon=kind==='weapon' && this.boss.theme==='harbor';
    const points=cannon?MUZZLE:HAND[clipName] || HAND.weapon;
    if(clipName==='slam') frame=frame<=(clip.release ?? 5)?frame/(clip.release ?? 5)*5:frame<=(clip.contact ?? 6)?5+(frame-(clip.release ?? 5))/((clip.contact ?? 6)-(clip.release ?? 5)):6+(frame-(clip.contact ?? 6))/(clip.frames.length-1-(clip.contact ?? 6))*5;
    const i=Math.min(10,Math.floor(frame)),t=Math.min(1,frame-i),a=points[i],b=points[i+1];
    let u=THREE.MathUtils.lerp(a[0],b[0],t);
    if(!cannon && clipName==='channel' && hand==='right') u=1-u;
    const x=u*w,y=THREE.MathUtils.lerp(a[1],b[1],t)*h;
    this.point.set(-(x-clip.root)/clip.standing*this.boss.spriteH,(clip.ground-y)/clip.standing*this.boss.spriteH,-.12);
    this.boss.group.updateWorldMatrix(true,false);this.point.applyMatrix4(this.boss.group.matrixWorld);
    return {x:this.point.x,y:this.point.y,z:this.point.z};
  }
  dispose() {for(const texture of this.textures.values()) {texture.userData.cancelReady?.();texture.dispose();}}
}
const MUZZLE=Array.from({length:12},(_,i)=>[i===6?.79:.78,i===6?.25:.23]);
const HAND={
  walk:[[.35,.65],[.34,.63],[.34,.60],[.33,.57],[.34,.55],[.34,.56],[.35,.60],[.35,.62],[.35,.64],[.35,.65],[.35,.65],[.35,.65]],
  weapon:[[.35,.65],[.34,.60],[.31,.52],[.30,.43],[.29,.38],[.26,.35],[.26,.36],[.28,.42],[.31,.50],[.34,.57],[.35,.62],[.35,.65]],
  throw:[[.35,.65],[.34,.60],[.32,.51],[.30,.37],[.31,.19],[.25,.35],[.25,.44],[.29,.50],[.32,.55],[.34,.60],[.35,.64],[.35,.65]],
  slam:[[.35,.65],[.35,.66],[.35,.60],[.35,.39],[.35,.17],[.35,.08],[.35,.91],[.35,.91],[.35,.81],[.35,.72],[.35,.67],[.35,.65]],
  sweep:[[.35,.65],[.40,.58],[.46,.51],[.50,.45],[.35,.41],[.20,.40],[.16,.42],[.25,.47],[.30,.53],[.33,.58],[.35,.63],[.35,.65]],
  channel:[[.35,.65],[.36,.64],[.39,.59],[.40,.54],[.39,.49],[.38,.46],[.38,.46],[.38,.46],[.39,.51],[.38,.57],[.36,.62],[.35,.65]]
};
HAND.rightCast=[[.65,.65],[.65,.64],[.68,.56],[.70,.46],[.73,.20],[.75,.29],[.71,.49],[.69,.54],[.67,.58],[.66,.62],[.65,.65],[.65,.65]];
HAND.rightSweep=[[.72,.62],[.74,.55],[.77,.47],[.80,.42],[.84,.33],[.84,.34],[.66,.44],[.65,.45],[.65,.49],[.65,.55],[.69,.62],[.72,.62]];
export {BossSequenceView};
