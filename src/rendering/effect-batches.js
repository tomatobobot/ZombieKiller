import { THREE } from '../engine/three.js';
import { disposeBranch } from './dispose.js';
import {updateVisibleMatrices} from './frame-transforms.js';

function uploadRange(attribute,count) {
  attribute.clearUpdateRanges();attribute.addUpdateRange(0,count);attribute.needsUpdate=true;
}
const compareItems=(a,b)=>a.depth-b.depth || a.node.id-b.node.id;

// Keep pooled simulation objects off the render tree. Compatible effects share
// one instanced draw, with their original geometry, colour and alpha per item.
class EffectBatches {
  constructor(scene) {
    this.scene=scene;this.enabled=true;
    this.root=new THREE.Group();this.root.name='特效实例批次';scene.add(this.root);
    this.sources=new THREE.Group();this.buckets=new Map();this.entries=new WeakMap();
    this.plane=new THREE.PlaneGeometry(1,1);this.stats={items:0,draws:0};
    this.matrix=new THREE.Matrix4();
    this.sphere=new THREE.Sphere();this.frustum=new THREE.Frustum();this.projection=new THREE.Matrix4();
    this.main={root:new THREE.Group(),buckets:this.buckets,entries:this.entries,stats:this.stats};
    this.reflection={root:new THREE.Group(),buckets:new Map(),entries:new WeakMap(),stats:{items:0,draws:0}};
    this.root.add(this.main.root,this.reflection.root);this.reflection.root.visible=false;
    const before=scene.onBeforeRender,after=scene.onAfterRender;let depth=0;
    const onBefore=(...args)=>{
      before.apply(scene,args);const secondary=depth++>0;
      if(!this.enabled) return;
      this.main.root.visible=!secondary;this.reflection.root.visible=secondary;
      this.sync(args[2],secondary);
    };
    const onAfter=(...args)=>{
      depth--;if(depth>0) {this.main.root.visible=true;this.reflection.root.visible=false;}
      else this.prepared=false;
      after.apply(scene,args);
    };
    scene.onBeforeRender=onBefore;scene.onAfterRender=onAfter;
    this.visit=node=>this._collect(node);
    this.root.userData.dispose=()=>{
      disposeBranch(this.sources);this.plane.dispose();
      for(const pass of [this.main,this.reflection]) {
        for(const bucket of pass.buckets.values()) {bucket.mesh?.dispose();bucket.material.dispose();}
        pass.buckets.clear();
      }
      if(scene.onBeforeRender===onBefore) scene.onBeforeRender=before;
      if(scene.onAfterRender===onAfter) scene.onAfterRender=after;
    };
  }
  add(node) {this.sources.add(node);return node;}
  prepare() {
    if(!this.enabled) return;
    updateVisibleMatrices(this.sources);this.prepared=true;
  }
  // The art-review page can compare both render paths using identical objects.
  setEnabled(enabled) {
    this.enabled=enabled;this.root.visible=enabled;
    if(enabled) this.sources.removeFromParent();else this.scene.add(this.sources);
  }
  _collect(node) {
    if(!node.isMesh && !node.isSprite || !node.material?.visible || node.material.opacity<=0) return;
    const source=node.material,geometry=node.isSprite?this.plane:node.geometry;
    if(node.frustumCulled) {
      if(!geometry.boundingSphere) geometry.computeBoundingSphere();
      this.sphere.copy(geometry.boundingSphere).applyMatrix4(node.matrixWorld);
      // Sprite centres can be offset; retain a conservative sphere in that case.
      if(node.isSprite) this.sphere.radius*=1+2*Math.max(Math.abs(node.center.x-.5),Math.abs(node.center.y-.5));
      if(!this.frustum.intersectsSphere(this.sphere)) return;
    }
    let entry=this.pass.entries.get(node);
    if(entry && entry.geometry===geometry && entry.material===source && entry.map===source.map && entry.alphaMap===source.alphaMap) {
      this._append(entry);return;
    }
    const key=[geometry.uuid,source.map?.uuid,source.alphaMap?.uuid,source.transparent,source.blending,
      source.depthTest,source.depthWrite,source.alphaTest,source.side,source.forceSinglePass,source.toneMapped,source.fog,node.isSprite].join(':');
    let bucket=this.pass.buckets.get(key);
    if(!bucket) {
      const material=new THREE.MeshBasicMaterial({color:0xffffff,map:source.map || null,alphaMap:source.alphaMap || null,
        transparent:source.transparent,blending:source.blending,depthTest:source.depthTest,depthWrite:source.depthWrite,
        alphaTest:source.alphaTest,side:source.side,forceSinglePass:source.forceSinglePass,toneMapped:source.toneMapped,fog:source.fog});
      material.userData.shared=true; // The registry owns it across buffer growth.
      material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute vec4 effectTint; varying vec4 vEffectTint;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nvEffectTint = effectTint;');
        shader.fragmentShader='varying vec4 vEffectTint;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor *= vEffectTint;');
        if(node.isSprite) {
          shader.vertexShader='attribute vec3 effectSprite;\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
            vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vec2 scale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
            vec2 aligned = (position.xy + vec2(0.5) - effectSprite.xy) * scale;
            float c = cos(effectSprite.z), s = sin(effectSprite.z);
            mvPosition.xy += mat2(c, s, -s, c) * aligned;
            gl_Position = projectionMatrix * mvPosition;
          `);
        }
      };
      material.customProgramCacheKey=()=>node.isSprite?'effect-sprite-v1':'effect-mesh-v1';
      bucket={geometry,material,items:[],capacity:0,mesh:null,sprite:!!node.isSprite,root:this.pass.root};
      this.pass.buckets.set(key,bucket);
    }
    entry={node,depth:0,bucket,geometry,material:source,map:source.map,alphaMap:source.alphaMap};this.pass.entries.set(node,entry);
    this._append(entry);
  }
  _append(entry) {
    const node=entry.node;
    const m=node.matrixWorld.elements,c=this.camera.matrixWorldInverse.elements;
    entry.depth=c[2]*m[12]+c[6]*m[13]+c[10]*m[14]+c[14];
    entry.bucket.items.push(entry);
  }
  _grow(bucket,count) {
    if(bucket.capacity>=count) return;
    const capacity=Math.max(32,2**Math.ceil(Math.log2(count))),geometry=bucket.geometry.clone();
    geometry.userData.shared=false;
    geometry.setAttribute('effectTint',new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(THREE.DynamicDrawUsage));
    if(bucket.sprite) geometry.setAttribute('effectSprite',new THREE.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
    const mesh=new THREE.InstancedMesh(geometry,bucket.material,capacity);
    mesh.name=bucket.sprite?'光晕批次':'粒子与弹体批次';mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false;
    if(bucket.mesh) {bucket.root.remove(bucket.mesh);bucket.mesh.dispose();bucket.mesh.geometry.dispose();}
    bucket.root.add(mesh);bucket.mesh=mesh;bucket.capacity=capacity;
  }
  sync(camera,secondary=false) {
    if(!this.enabled) return;
    this.pass=secondary?this.reflection:this.main;
    this.camera=camera;camera.updateMatrixWorld();const stats=this.pass.stats;stats.items=0;stats.draws=0;
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.projection);
    for(const bucket of this.pass.buckets.values()) bucket.items.length=0;
    for(const source of this.sources.children) {
      if(!source.visible) continue;
      if(!this.prepared) updateVisibleMatrices(source);
      source.traverseVisible(this.visit);
    }
    for(const bucket of this.pass.buckets.values()) {
      const items=bucket.items;this._grow(bucket,items.length);
      if(!bucket.mesh) continue;
      const mesh=bucket.mesh;mesh.count=items.length;mesh.visible=!!items.length;
      if(!items.length) continue;
      // Preserve back-to-front order within each translucent effect batch.
      if(bucket.material.transparent) items.sort(compareItems);
      // Give Three's global transparent sort a representative world position.
      let x=0,y=0,z=0;
      for(const item of items) {const m=item.node.matrixWorld.elements;x+=m[12];y+=m[13];z+=m[14];}
      x/=items.length;y/=items.length;z/=items.length;
      mesh.matrix.makeTranslation(x,y,z);mesh.matrixWorld.copy(mesh.matrix);
      const tint=mesh.geometry.attributes.effectTint,sprite=mesh.geometry.attributes.effectSprite;
      for(let i=0;i<items.length;i++) {
        const node=items[i].node,mat=node.material;
        this.matrix.copy(node.matrixWorld);const m=this.matrix.elements;m[12]-=x;m[13]-=y;m[14]-=z;
        mesh.setMatrixAt(i,this.matrix);
        tint.setXYZW(i,mat.color.r,mat.color.g,mat.color.b,mat.opacity);
        if(sprite) sprite.setXYZ(i,node.center.x,node.center.y,mat.rotation);
      }
      uploadRange(mesh.instanceMatrix,items.length*16);
      uploadRange(tint,items.length*4);
      if(sprite) uploadRange(sprite,items.length*3);
      stats.items+=items.length;stats.draws+=bucket.material.transparent && bucket.material.side===THREE.DoubleSide && !bucket.material.forceSinglePass?2:1;
    }
  }
}
export { EffectBatches };
