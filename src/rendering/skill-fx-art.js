import { THREE } from '../engine/three.js';
import { createSheetCloneTexture } from './entity-resources.js';

// Shared atlas pixels and UV geometry, one owner per game; no per-bullet texture clones.
class SkillFxArt {
  constructor({key='skill_fx_v1',columns=4,rows=4}={}) {
    this.texture=createSheetCloneTexture(key,1);
    this.texture.userData.levelOwned=false;
    this.texture.generateMipmaps=false;
    this.material=new THREE.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false});
    this.material.userData.shared=true;
    this.geometries=Array.from({length:columns*rows},(_,cell)=>{
      const geometry=new THREE.PlaneGeometry(1,1),uv=geometry.attributes.uv;
      const col=cell%columns,row=Math.floor(cell/columns),inset=.003;
      for(let i=0;i<uv.count;i++) uv.setXY(i,(col+inset+uv.getX(i)*(1-2*inset))/columns,(rows-1-row+inset+uv.getY(i)*(1-2*inset))/rows);
      geometry.userData.shared=true;return geometry;
    });
  }
  get ready() {return this.texture.image?.width>1;}
  mesh(cell=0,animated=false) {
    const material=animated?this.material.clone():this.material;
    if(animated) material.userData.shared=false;
    return new THREE.Mesh(this.geometries[cell],material);
  }
  dispose() {
    this.texture.userData.cancelReady?.();this.texture.dispose();this.material.dispose();
    this.geometries.forEach(geometry=>geometry.dispose());
  }
}

export { SkillFxArt };
