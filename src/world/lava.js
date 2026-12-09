import { THREE } from '../engine/three.js';
import { Assets } from '../assets/asset-store.js';
import { LAVA_CHANNEL,WATER_LEVEL,shoreX } from '../data/waterways.js';
import { bankGeometry,channelGeometry } from './shoreline.js';
import { createLavaMaterial,addLavaBankShading,LAVA_MAX_DISPLACEMENT } from '../rendering/lava-shader.js';
import {LAVA_BANK_SECTION} from '../data/bank-profiles.js';
import {addStaticInstanceChunks} from '../rendering/static-instances.js';
import {clipStripDraw} from '../rendering/strip-draw-range.js';
import {addLavaBubbles} from '../rendering/lava-bubbles.js';

class LavaSystem {
  constructor(world,chapter) {
    this.time=0;this.disposed=false;this.cancelLoads=[];this.profile=LAVA_CHANNEL;
    this.root=new THREE.Group();this.root.name='熔岩河与玄武岩岸坡';world.add(this.root);
    this.root.userData.dispose=()=>{this.disposed=true;this.cancelLoads.splice(0).forEach(cancel=>cancel());};
    this.uniforms={time:{value:0},flowMap:{value:null},flowReady:{value:0},crustMap:{value:null},crustReady:{value:0},
      shoreProfile:{value:new THREE.Vector4(this.profile.halfWidth,this.profile.bend,this.profile.irregularity,this.profile.phase)}};
    this.surface=new THREE.Mesh(channelGeometry(chapter,this.profile),createLavaMaterial(this.uniforms));
    this.surface.name='缓流结壳岩浆';this.surface.rotation.x=-Math.PI/2;
    clipStripDraw(this.surface,{surface:true,displacement:LAVA_MAX_DISPLACEMENT});
    this.surface.position.set(0,WATER_LEVEL,chapter.length/2+30);this.root.add(this.surface);
    addLavaBubbles(this.root,chapter,this.profile,this.uniforms);
    const bankMaterial=new THREE.MeshStandardMaterial({color:'#9B918B',roughness:.97,metalness:.02,envMapIntensity:.08,transparent:true,alphaTest:.01});
    bankMaterial.name='冷却玄武岩与接触热光';addLavaBankShading(bankMaterial,this.uniforms);
    this.banks=[];
    for(const side of [-1,1]) {
      const bank=new THREE.Mesh(bankGeometry(side,-140,chapter.length+200,this.profile,LAVA_BANK_SECTION),bankMaterial);
      clipStripDraw(bank);
      bank.name='熔岩冷却岸坡';bank.userData.side=side;bank.receiveShadow=true;this.root.add(bank);this.banks.push(bank);
    }
    const geometry=new THREE.SphereGeometry(1,9,6),p=geometry.attributes.position;
    for(let i=0;i<p.count;i++) {
      const noise=.85+Math.sin(p.getX(i)*8+p.getZ(i)*11+p.getY(i)*5)*.18;
      p.setXYZ(i,p.getX(i)*noise,p.getY(i)*noise,p.getZ(i)*noise);
    }
    geometry.computeVertexNormals();
    const count=Math.ceil((chapter.length+340)/16);
    for(const side of [-1,1]) {
      addStaticInstanceChunks(this.root,'岸边冷却熔渣',geometry,bankMaterial,count,(transform,i)=>{
        const z=-140+i*16+Math.sin(i*4.7)*4,size=.45+(Math.sin(i*6.3+side)+1)*.42;
        transform.position.set(shoreX(side,z,this.profile)+side*(.5+(Math.cos(i*2.9)+1)*1.1),WATER_LEVEL+size*.12,z);
        transform.scale.set(size*1.65,size*.65,size);transform.rotation.set(i*.6,i*1.7,i*.2);
      });
    }
    for(const [key,uniform,ready] of [['lava_flow_v1','flowMap','flowReady'],['basalt_bank_v1','crustMap','crustReady']]) {
      this.cancelLoads.push(Assets.onTextureReady(key,texture=>{
        texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;texture.needsUpdate=true;
        this.uniforms[uniform].value=texture;this.uniforms[ready].value=1;
        if(uniform==='crustMap') {bankMaterial.map=texture;bankMaterial.needsUpdate=true;}
      }));
    }
  }
  update(dt) {
    if(this.disposed) return;
    this.time+=Math.max(0,dt);this.uniforms.time.value=this.time;
  }
}
export { LavaSystem,LAVA_BANK_SECTION };
