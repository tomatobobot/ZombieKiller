import { THREE } from '../engine/three.js';
import { Assets } from '../assets/asset-store.js';

/** Generated tiles are shared across chapters. Only this library owns their GPU lifetime. */
class WorldSurfaceLibrary {
  constructor({assets=Assets,geometryOwner=null}={}) {
    this.geometryOwner=geometryOwner;
    this.assets=assets;this.tiles=new Map();this.materials=new Map();this.geometries=new Map();this.cancelLoads=[];this.disposed=false;
  }
  tile(asset,cell=0,data=false,usage='') {
    if(this.disposed) throw new Error('World surface library has been disposed');
    const id=`${asset}:${cell}:${data}${usage?`:${usage}`:''}`;
    if(this.tiles.has(id)) {
      this.assets.note?.(asset);
      return this.tiles.get(id);
    }
    const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#808080';ctx.fillRect(0,0,1,1);
    const texture=new THREE.CanvasTexture(canvas);
    texture.name=id;texture.colorSpace=data?THREE.NoColorSpace:THREE.SRGBColorSpace;
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;
    texture.userData.asset=asset;texture.userData.cell=cell;texture.userData.ready=false;texture.userData.readyUniform={value:0};
    this.tiles.set(id,texture);
    this.cancelLoads.push(this.assets.onTextureReady(asset,source=>{
      // WebGL2 uses immutable texture storage. Resizing an uploaded 1px fallback
      // needs a fresh allocation, while materials keep the same texture object.
      texture.dispose();
      const grid=this.assets.manifest[asset].grid || {columns:1,rows:1};
      if(grid.columns===1 && grid.rows===1) texture.source=source.source;
      else {
        const w=source.image.width/grid.columns,h=source.image.height/grid.rows;
        canvas.width=Math.round(w);canvas.height=Math.round(h);
        ctx.drawImage(source.image,cell%grid.columns*w,Math.floor(cell/grid.columns)*h,w,h,0,0,canvas.width,canvas.height);
      }
      texture.userData.ready=true;texture.userData.readyUniform.value=1;texture.needsUpdate=true;
    }));
    return texture;
  }
  material(name,options) {
    if(this.materials.has(name)) return this.materials.get(name);
    const material=new THREE.MeshStandardMaterial(options);
    material.name=name;material.userData.shared=true;
    this.materials.set(name,material);return material;
  }
  geometry(name,create) {
    if(this.geometryOwner) return this.geometryOwner.geometry(name,create);
    if(!this.geometries.has(name)) {
      const geometry=create();
      geometry.userData.shared=true;
      this.geometries.set(name,geometry);
    }
    return this.geometries.get(name);
  }
  structure(cell=0,color='#ffffff') {
    const tile=this.tile('infrastructure_surfaces_v1',cell);
    const material=this.material(`结构材质:${cell}:${color}`,{map:tile,bumpMap:tile,bumpScale:cell===0?.035:.018,color,
      roughness:cell===1?.58:.9,metalness:cell===1?.48:cell===2?.32:0,envMapIntensity:.35});
    if(cell===0 && !material.userData.wetShader) {
      material.userData.wetShader=true;
      material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 vConcreteWorld;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          vec4 concreteLocal=vec4(position,1.0);
          #ifdef USE_INSTANCING
            concreteLocal=instanceMatrix*concreteLocal;
          #endif
          vConcreteWorld=(modelMatrix*concreteLocal).xyz;`);
        shader.fragmentShader='varying vec3 vConcreteWorld;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          float tideMark=vConcreteWorld.y+.085*sin(vConcreteWorld.x*12.0+vConcreteWorld.z*8.0);
          float wetConcrete=1.0-smoothstep(-6.45,-5.65,tideMark);
          float silt=1.0-smoothstep(.035,.15,abs(tideMark+6.18));
          diffuseColor.rgb*=mix(vec3(1.0),vec3(.62,.65,.49),silt);
          diffuseColor.rgb*=mix(vec3(1.0),vec3(0.44,0.51,0.43),wetConcrete);`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor*=mix(1.0,0.68,wetConcrete);');
      };
      material.customProgramCacheKey=()=> 'wet-bridge-concrete-v2';
    }
    return material;
  }
  facade(cell=0) {
    const tile=this.tile('architecture_facades_v1',cell);
    const material=this.material(`建筑外墙:${cell}`,{map:tile,bumpMap:tile,bumpScale:cell===0?.025:.065,
      roughnessMap:tile,roughness:cell===0?.55:.9,metalness:cell===0?.2:cell===2?.38:0,envMapIntensity:cell===0?.65:.3});
    if(!material.userData.roofShader) {
      material.userData.roofShader=true;
      // A facade must never put rows of windows on the horizontal roof of a box.
      material.onBeforeCompile=shader=>{
        shader.uniforms.roofColor={value:new THREE.Color('#67716c')};
        shader.vertexShader='varying float vRoofFace;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vRoofFace=step(0.7,abs(normal.y));');
        shader.fragmentShader='varying float vRoofFace;\n uniform vec3 roofColor;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,roofColor,vRoofFace);');
      };
      material.customProgramCacheKey=()=>`generated-facade-roof-v1:${cell}`;
    }
    return material;
  }
  dispose() {
    if(this.disposed) return;this.disposed=true;
    this.cancelLoads.splice(0).forEach(cancel=>cancel());
    this.tiles.forEach(texture=>texture.dispose());this.materials.forEach(material=>material.dispose());
    this.geometries.forEach(geometry=>geometry.dispose());
    this.tiles.clear();this.materials.clear();this.geometries.clear();
  }
}
export { WorldSurfaceLibrary };
