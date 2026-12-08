import {THREE} from '../engine/three.js';
import {Assets} from '../assets/asset-store.js';
import {createSheetCloneTexture} from './entity-resources.js';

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
class SpatialSequenceView {
  constructor(boss,clips,game,field,{spanScale=1.24,segments=32,name='连续姿态',stableSilhouette=false}={}) {
    this.boss=boss;this.clips=clips;this.span=boss.spriteH*spanScale;
    this.game=game;this.field=field;
    this.textures=new Map(Object.values(clips).map(c=>[c.key,null]));
    for(const key of this.textures.keys()) {
      const texture=createSheetCloneTexture(key,1);texture.userData.levelOwned=false;
      this.textures.set(key,texture);
    }
    this.uniforms={bossNextMap:{value:null},bossRectA:{value:new THREE.Vector4()},bossRectB:{value:new THREE.Vector4()},
      bossCellA:{value:new THREE.Vector4()},bossCellB:{value:new THREE.Vector4()},bossFrameMix:{value:0},
      bossMotionGrid:{value:this.field.spec.grid},bossMotionMap:{value:this.field.texture},bossMotionSlice:{value:new THREE.Vector2()},bossMotionEnabled:{value:0},bossMotionSpatial:{value:0},bossSpan:{value:this.span}};
    this.material=new THREE.MeshBasicMaterial({map:this.textures.values().next().value,transparent:true,alphaTest:.14,side:THREE.DoubleSide,forceSinglePass:true});
    this.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms);
      shader.vertexShader=`uniform sampler2D bossMotionMap;\nuniform vec2 bossMotionSlice;\nuniform float bossMotionGrid,bossMotionEnabled,bossFrameMix,bossSpan;\nvarying vec2 bossUvA,bossUvB;\n`+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 fieldUv=vec2((uv.x*(bossMotionGrid-1.0)+0.5)/bossMotionGrid,bossMotionSlice.x+uv.y*bossMotionSlice.y);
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
           // Preserve a dominant pose at either end, but never hard-switch
           // unmatched face/weapon detail halfway through a moving surface.
           float detailMix=mix(bossFrameMix,smoothstep(0.18,0.82,bossFrameMix),chooseNear);
           ${stableSilhouette?'':`if(bossMotionSpatial>0.5 && bossFrameMix>0.001 && bossFrameMix<0.999) {
             if(bossA.a<0.14 && bossB.a>=0.14) detailMix=1.0;
             if(bossB.a<0.14 && bossA.a>=0.14) detailMix=0.0;
           }`}
           vec4 bossC=mix(bossA,bossB,detailMix);
           diffuseColor *= vec4(bossC.rgb/max(bossC.a,0.0001),bossC.a);`);
    };
    // For large actors, an unmatched limb must appear and disappear with
    // the pose weight. Keeping it opaque produces extra or stretched limbs.
    this.material.customProgramCacheKey=()=> stableSilhouette?'spatial-sequence-boss-v6':'spatial-sequence-v5';
    this.mesh=new THREE.Mesh(new THREE.PlaneGeometry(this.span,this.span,segments,segments),this.material);
    this.mesh.name=name;this.mesh.position.y=this.span/2;this.mesh.rotation.y=Math.PI;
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
    const edge=this.field.spec.edges?.[`${clip}:${frame}>${nextClip}:${nextFrame}`];
    const motionIndex=edge ?? (adjacent?this.field.spec.offsets[clip]+frame:undefined);
    this.uniforms.bossMotionEnabled.value=Number.isFinite(motionIndex) && !this.game.reviewBossBlendOnly?1:0;
    this.uniforms.bossMotionSpatial.value=this.uniforms.bossMotionEnabled.value;
    const grid=this.field.spec.grid,offset=(motionIndex || 0)*grid;
    this.uniforms.bossMotionSlice.value.set((offset+.5)/this.field.spec.height,(grid-1)/this.field.spec.height);
    this.material.color.copy(this.boss.spriteMat.color).lerp(white,.75);
    this.material.opacity=this.boss.spriteMat.opacity;
  }
  registration(clip,frame,rect,cell) {
    const [x,y,w,h]=clip.frames[frame],[width,height]=clip.size;
    const span=this.span/this.boss.spriteH*clip.standing;
    const ground=clip.frameGround?.[frame] ?? clip.ground;
    rect.set((x+clip.root-span/2)/width,1-(y+ground)/height,span/width,span/height);
    cell.set((x+.5)/width,1-(y+h-.5)/height,(x+w-.5)/width,1-(y+.5)/height);
  }
  dispose() {for(const texture of this.textures.values()) {texture.userData.cancelReady?.();texture.dispose();}}
}
export {SpatialSequenceView};
