import {THREE} from '../engine/three.js';
import {turbineGeometries,crystalGeometry,rubbleGeometry,ruinFacadeGeometry} from '../rendering/landmark-geometry.js';
import {WATERWAYS,WATER_LEVEL,shoreX} from '../data/waterways.js';
import {tourMapsByBiome} from '../data/tour-maps.js';
import {bankHeight} from './shoreline.js';
import {tourLandmarkParts} from './tour-landmarks.js';
import {buildNaturalDetails} from './natural-landmarks.js';
import {weatherVelocity} from '../data/scene-weather.js';

// The same twelve recycled locations now have volume. Geometry and textures are
// shared per batch; only the rotor batch changes every animated frame.
class LandmarkDepth {
  constructor(root,chapter,surfaces,items) {
    this.items=items;this.biome=chapter.biome;this.clock=0;this.cached=items.map(()=>({z:NaN,scale:NaN}));this.first=true;
    this.root=new THREE.Group();this.root.name='实体地标与地面衔接';root.add(this.root);
    this.scratch=new THREE.Object3D();this.batches=[];
    this.detailBatches=[];
    this.rainforest=this.biome==='rainforest_citadel';
    const material=(cell,color,options={})=>new THREE.MeshStandardMaterial({map:surfaces.tile('scene_surfaces_v1',cell),color,roughness:.8,metalness:.05,...options});
    const tour=tourMapsByBiome.get(this.biome);
    if(tour) {
      this.foundation=tour.foundation;
      this.emplacementY=WATER_LEVEL;
      this.emplacements=tourLandmarkParts(this.biome,surfaces,this.batch.bind(this),items.length);
    } else if(this.biome==='glacier_bastion') {
      this.foundation={bankOffset:10,halfWidth:6,halfDepth:4};
      this.emplacements=[
        {mesh:this.batch(new THREE.BoxGeometry(12,4.4,8),surfaces.structure(0,'#B6C9CC'),items.length,'冰垒混凝土基座'),y:-2.2},
        {mesh:this.batch(new THREE.BoxGeometry(10,3.4,6),material(3,'#71878C'),items.length,'冰垒装甲墙'),y:1.7},
        {mesh:this.batch(new THREE.BoxGeometry(11.5,.65,7),material(1,'#DFEEF0'),items.length,'覆雪防御工事'),y:3.72},
        {mesh:this.batch(new THREE.BoxGeometry(5,.14,.14),new THREE.MeshBasicMaterial({color:'#FFCB87'}),items.length,'冰垒行车灯'),y:2.65,z:-3.08}
      ];
    } else if(this.biome==='orbital_blockade') {
      const color=new THREE.MeshBasicMaterial({color:'#FFB56C',toneMapped:false});
      this.emplacements=[
        {mesh:this.batch(new THREE.BoxGeometry(8,15,4.5),surfaces.structure(1,'#75708A'),items.length,'轨道装卸塔'),y:-3},
        {mesh:this.batch(new THREE.TorusGeometry(5.2,.48,6,22),material(3,'#979AAD',{metalness:.45}),items.length,'对接圆环'),y:6,z:-2.6},
        {mesh:this.batch(new THREE.BoxGeometry(4,.18,.18),color,items.length,'对接指示灯带'),y:3.25,z:-2.32}
      ];
    } else if(this.biome==='storm_coast') {
      const [windX,,windZ]=weatherVelocity(this.biome,'rain');
      this.rotorYaw=Math.atan2(windX,windZ);
      this.rotorRate=Math.hypot(windX,windZ)*.24;
      this.rotorOffsetX=-.95*Math.sin(this.rotorYaw);
      this.rotorOffsetZ=-.95*Math.cos(this.rotorYaw);
      const geos=turbineGeometries();
      this.base=this.batch(geos.foundation,surfaces.structure(0,'#87928C'),items.length,'风机混凝土基座');
      const steel=material(3,'#C4CDC8',{roughness:.64,metalness:.3});
      this.metal=this.batch(geos.metal,steel,items.length,'风机塔筒与机舱');
      this.rotors=this.batch(geos.rotor,steel,items.length,'缓速转动的三叶叶轮');
    } else {
      if(this.biome==='overgrown_city') {
        const body=new THREE.BoxGeometry(12.5,14,5),uv=body.attributes.uv,n=body.attributes.normal;
        for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*(Math.abs(n.getX(i))>.5?1.25:3.125),uv.getY(i)*(Math.abs(n.getY(i))>.5?1.25:3.5));
        this.body=this.batch(body,surfaces.facade(3),items.length,'废楼实体侧墙与屋顶');
        this.facade=this.batch(ruinFacadeGeometry(),material(1,'#ACBDA3',{roughness:.96}),items.length,'废楼实体立柱与断裂楼板');
      } else {
        this.crystals=this.batch(crystalGeometry(),material(2,'#293D62',{roughness:.58,metalness:.1,emissive:'#1D4C63',emissiveIntensity:.08,envMapIntensity:.45}),items.length*5,'晶簇侧向体积');
        this.rocks=this.batch(rubbleGeometry(),new THREE.MeshStandardMaterial({map:surfaces.tile('basalt_bank_v1'),color:'#70828A',roughness:.96}),items.length,'晶簇碎石基座');
      }
      const map=surfaces.tile(this.biome==='overgrown_city'?'scene_surfaces_v1':'basalt_bank_v1',this.biome==='overgrown_city'?1:0);
      const ground=new THREE.MeshStandardMaterial({map,color:this.biome==='overgrown_city'?'#7A8D68':'#4C6671',roughness:.98,
        transparent:true,opacity:.5,depthWrite:false,alphaTest:.01,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      ground.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        vec2 toeUV=vMapUv-.5;
        float toeEdge=length(toeUV)+.025*sin(vMapUv.x*31.0)*sin(vMapUv.y*27.0);
        diffuseColor.a*=1.0-smoothstep(.25,.49,toeEdge);
      `);};
      ground.customProgramCacheKey=()=> 'landmark-organic-footing-v1';
      const plane=new THREE.PlaneGeometry(1,1);plane.rotateX(-Math.PI/2);
      this.ground=this.batch(plane,ground,items.length,'自然混合的苔藓与碎石');
    }
    const batch=(geometry,material,count,name)=>this.batch(geometry,material,count,name,this.detailBatches);
    const place=this.place.bind(this);
    const details=buildNaturalDetails(chapter,surfaces,batch,items.length);
    if(details) this.placeDetails=(index,x,z)=>details(place,index,x,z);
  }
  batch(geometry,material,count,name,batches=this.batches) {
    const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=name;mesh.frustumCulled=false;
    mesh.userData.dispose=()=>mesh.dispose();
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.receiveShadow=true;
    this.root.add(mesh);batches.push(mesh);return mesh;
  }
  place(mesh,index,x,y,z,sx=1,sy=1,sz=1,ry=0,rz=0) {
    const object=this.scratch;object.position.set(x,y,z);object.scale.set(sx,sy,sz);object.rotation.set(0,ry,rz);object.updateMatrix();mesh.setMatrixAt(index,object.matrix);
  }
  placeEmplacement(index,x,z,scale) {
    let y=this.emplacementY ?? 0;
    if(this.foundation) {
      const {bankOffset,halfWidth,halfDepth}=this.foundation;
      const side=Math.sign(x),profile=WATERWAYS[this.biome];
      x=shoreX(side,z,profile)+side*bankOffset;
      y=-Infinity;
      for(const dx of [-halfWidth,0,halfWidth]) for(const dz of [-halfDepth,0,halfDepth]) {
        const offset=side*(x+dx-shoreX(side,z+dz,profile));
        y=Math.max(y,bankHeight(offset,z+dz,side,profile)+.08);
      }
    }
    const height=this.rainforest?.93+.15*Math.sin(z*.18):1;
    const angle=this.rainforest?.19*Math.sin(z*.12):0;
    // Rotate the whole assembly, including every offset from its foundation.
    const cos=Math.cos(angle),sin=Math.sin(angle);
    for(const part of this.emplacements) {
      const dx=part.x || 0,dz=part.z || 0;
      this.place(part.mesh,index,x+dx*cos+dz*sin,y+part.y*height,z+dz*cos-dx*sin,scale,scale*height,scale,angle);
    }
  }
  update(dt) {
    const animated=dt>0;this.clock+=Math.max(0,dt);
    let changed=this.first;
    for(let i=0;i<this.items.length;i++) {
      const item=this.items[i],x=item.plane.position.x,z=item.z,scale=item.visible?1:0;
      const cached=this.cached[i];
      if(this.first || cached.z!==z || cached.scale!==scale) {
        cached.z=z;cached.scale=scale;changed=true;
        if(this.base) {this.place(this.base,i,x,-5.4,z,scale,scale,scale);this.place(this.metal,i,x,-6.5,z,scale,scale,scale,this.rotorYaw);}
        if(this.emplacements) this.placeEmplacement(i,x,z,scale);
        if(this.body) {
          const width=.82+.21*Math.sin(z*.091);
          const height=.8+.38*(.5+.5*Math.cos(z*.079));
          const y=-6.5+height*7;
          this.place(this.body,i,x,y,z+2.65,scale*width,scale*height,scale);
          this.place(this.facade,i,x,y,z-.32,scale*width,scale*height,scale);
        }
        if(this.crystals) {
          for(let j=0;j<5;j++) {
            const angle=j*2.4+i*.7,r=j===0?0:2.6,height=j===0?12:5+(j*7+i)%5;
            this.place(this.crystals,i*5+j,x+Math.cos(angle)*r,-6.5,z+4.4+Math.sin(angle)*r,scale*(j===0?1.9:1+j*.14),height*.84*scale,scale*1.4,angle,.12*Math.sin(angle));
          }
          this.place(this.rocks,i,x,-6.2,z,scale*4.4,scale*1.6,scale*3.7,i*.7);
        }
        if(this.ground) this.place(this.ground,i,x,-6.475,z,scale*19,scale,scale*11);
      }
      if(this.rotors && (animated || changed)) {
        const angle=this.clock*this.rotorRate*(.92+.08*Math.sin(i*4.1))+.13*Math.sin(this.clock*.65+i)+i*.8;
        this.place(this.rotors,i,x+this.rotorOffsetX,12.6,z+this.rotorOffsetZ,scale,scale,scale,this.rotorYaw,angle);
      }
      item.plane.visible=false;
    }
    if(changed) for(const batch of this.batches) batch.instanceMatrix.needsUpdate=true;
    else if(animated && this.rotors) this.rotors.instanceMatrix.needsUpdate=true;
    if(changed && this.placeDetails) this.updateDetails();
    this.first=false;
  }
  updateDetails() {
    let count=0;
    for(const item of this.items) {
      if(item.visible) this.placeDetails(count++,item.plane.position.x,item.z);
    }
    for(const batch of this.detailBatches) {
      const instancesPerSite=batch.instanceMatrix.count/this.items.length;
      batch.count=count*instancesPerSite;
      batch.instanceMatrix.needsUpdate=true;
    }
  }
}
export {LandmarkDepth};
