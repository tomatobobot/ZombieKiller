import {THREE} from '../engine/three.js';
import {WorldSurfaceLibrary} from '../rendering/world-surface-library.js';
import {createTerrainMaterial} from '../rendering/terrain-material.js';
import {WATERWAYS,LAVA_CHANNEL,WATER_LEVEL,shoreX} from '../data/waterways.js';
import {LAVA_BANK_SECTION} from '../data/bank-profiles.js';
import {TERRAIN_PROFILES} from '../data/terrain-profiles.js';
import {frontierMap} from '../data/frontier-regions.js';
import {bankHeight} from './shoreline.js';
import {createCeilingGeometry,rebuildCeiling} from './cave-ceiling.js';

const CHUNK_LENGTH=56;
const CHUNKS_PER_SIDE=8;
const Z_INTERVALS=20;
const Z_STEP=CHUNK_LENGTH/Z_INTERVALS;
const ROWS=Z_INTERVALS+3;
const OFFSETS=[0,.05,.12,.21,.32,.46,.62,.8,1,1.25,1.58,1.95,2.4,2.95,3.55,4.2];
const STRIP_INDICES=(OFFSETS.length-1)*6;
const smooth=THREE.MathUtils.smoothstep;

function createStripGeometry(side) {
  const size=ROWS*OFFSETS.length;
  const geometry=new THREE.BufferGeometry();
  for(const [name,components] of [['position',3],['normal',3],['color',3],['uv',2],['terrainFace',1]]) {
    geometry.setAttribute(name,new THREE.BufferAttribute(new Float32Array(size*components),components).setUsage(THREE.DynamicDrawUsage));
  }
  const indices=[];
  for(let row=0;row<ROWS-1;row++) for(let column=0;column<OFFSETS.length-1;column++) {
    const a=row*OFFSETS.length+column,b=a+OFFSETS.length;
    if(side>0) indices.push(a,b,a+1,a+1,b,b+1);
    else indices.push(a,a+1,b,a+1,b+1,b);
  }
  geometry.setIndex(indices);
  // The two neighboring strips contribute to normals but never render.
  geometry.setDrawRange(STRIP_INDICES,(ROWS-3)*STRIP_INDICES);
  return geometry;
}

function rockRelief(offset,z,side,profile) {
  const phase=profile.phase+side*2.1;
  const axis=offset+.13*Math.sin(z*.059+phase)+.07*Math.sin(z*.123+phase);
  let face=smooth(axis,.04,1.05);
  if(profile.terraces) {
    const scaled=face*profile.terraces,level=Math.floor(scaled);
    face=(level+smooth(scaled-level,.46,.94))/profile.terraces;
  }
  const crest=.58+.25*Math.sin(z*.035+phase)+.14*Math.sin(z*.087+phase)+.07*Math.cos(z*.169-phase);
  const gullies=Math.abs(Math.sin(z*.118+offset*2.6+phase))**2.6;
  const ledges=Math.sin(offset*18-z*.045+phase)*.7+Math.sin(offset*31+z*.079)*.35;
  const inner=face*(1-.72*smooth(axis,1.08,2.25))*(crest*profile.height-gullies*3.1+ledges*2);
  const outerRidge=smooth(axis,1.2,2.55)*(1-.72*smooth(axis,2.85,4.3));
  const outer=outerRidge*profile.back*(.38+.2*Math.sin(z*.037-phase)+.13*Math.sin(z*.099+phase+offset));
  const apron=smooth(offset,0,.29+.08*Math.sin(z*.081+phase));
  return apron*(inner+outer)-.4;
}

function terrainToe(z,side,profile) {
  return profile.toe+Math.sin(z*.061+side*profile.phase)*1.2+Math.cos(z*.125+profile.phase)*.45;
}

function landTerrainHeight(biome,roadHalfWidth,x,z) {
  const profile=TERRAIN_PROFILES[biome],side=Math.sign(x);
  const offset=(Math.abs(x)-roadHalfWidth-terrainToe(z,side,profile))/profile.rise;
  return Math.max(WATER_LEVEL,WATER_LEVEL+rockRelief(Math.max(0,offset),z,side,profile));
}

// Opaque terrain follows the shoreline in world space. Adjacent chunks share
// positions, UVs and normals even when a buffer is reused further down the route.
class TerrainScenery {
  constructor(world,chapter,surfaces) {
    this.root=new THREE.Group();
    this.root.name='立体岸坡与岩层';
    world.add(this.root);
    this.pieces=[];
    this.ceiling=[];
    this.span=CHUNKS_PER_SIDE*CHUNK_LENGTH;
    this.profile=TERRAIN_PROFILES[chapter.biome];
    if(!this.profile) return;
    this.waterway=WATERWAYS[chapter.biome] || (chapter.biome==='lava_foundry'?LAVA_CHANNEL:null);
    this.section=chapter.biome==='lava_foundry'?LAVA_BANK_SECTION:undefined;
    this.roadHalfWidth=chapter.roadWidth/2;
    this.surfaces=surfaces || new WorldSurfaceLibrary();
    if(!surfaces) this.root.userData.dispose=()=>this.surfaces.dispose();
    const ground=frontierMap(chapter.biome)?.ground;
    const material=createTerrainMaterial(this.surfaces,this.profile,this.waterway,!!this.section,ground);
    for(let i=0;i<CHUNKS_PER_SIDE;i++) for(const side of [-1,1]) {
      const mesh=new THREE.Mesh(createStripGeometry(side),material);
      mesh.name='岸边地形网格';
      mesh.position.z=(i-2)*CHUNK_LENGTH;
      mesh.userData.side=side;
      this.root.add(mesh);
      this.pieces.push(mesh);
    }
    if(chapter.biome==='crystal_cavern') {
      const roofMaterial=new THREE.MeshStandardMaterial({
        map:this.surfaces.tile('terrain_rock_surfaces_v1',1),color:'#687E9D',vertexColors:true,
        emissive:'#152945',emissiveIntensity:.42,roughness:.96,envMapIntensity:.14
      });
      for(let i=0;i<CHUNKS_PER_SIDE;i++) {
        const mesh=new THREE.Mesh(createCeilingGeometry(ROWS),roofMaterial);
        mesh.name='连续洞顶岩层';
        mesh.position.z=(i-2)*CHUNK_LENGTH;
        this.root.add(mesh);
        this.ceiling.push(mesh);
      }
    }
    this.update(0);
  }

  rebuild(mesh) {
    const {position,uv,color,normal,terrainFace}=mesh.geometry.attributes;
    const side=mesh.userData.side,origin=mesh.position.z,profile=this.profile;
    for(let row=0;row<ROWS;row++) {
      const z=origin+(row-1)*Z_STEP;
      const edge=this.waterway?shoreX(side,z,this.waterway):side*this.roadHalfWidth;
      const toe=terrainToe(z,side,profile);
      for(const [column,offset] of OFFSETS.entries()) {
        const i=row*OFFSETS.length+column,distance=toe+offset*profile.rise;
        const ground=this.waterway?bankHeight(distance,z,side,this.waterway,this.section):WATER_LEVEL;
        const relief=rockRelief(offset,z,side,profile),x=edge+side*distance;
        const seam=smooth(offset,0,.35);
        const stratum=Math.sin(relief*.7+x*.16+z*.033)*.065;
        const tone=1.19-seam*(.23-stratum);
        position.setXYZ(i,x,ground+relief,z-origin);
        uv.setXY(i,(z+x*.27)/14,(distance*.46+relief*.68)/9);
        color.setXYZ(i,tone,tone,tone);
        terrainFace.setX(i,smooth(offset,.025,.46));
      }
    }
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingSphere();
    position.needsUpdate=uv.needsUpdate=color.needsUpdate=terrainFace.needsUpdate=true;
    mesh.userData.builtZ=origin;
  }

  update(playerZ) {
    const recycleBefore=playerZ-112;
    for(const mesh of this.pieces) {
      if(this.needsRebuild(mesh,playerZ,recycleBefore)) this.rebuild(mesh);
    }
    for(const mesh of this.ceiling) {
      if(!this.needsRebuild(mesh,playerZ,recycleBefore)) continue;
      rebuildCeiling(mesh.geometry,mesh.position.z,Z_STEP,ROWS,this.roadHalfWidth+34);
      mesh.userData.builtZ=mesh.position.z;
    }
  }

  needsRebuild(mesh,playerZ,recycleBefore) {
    const delta=mesh.position.z-recycleBefore;
    if(delta<0 || delta>=this.span) mesh.position.z-=Math.floor(delta/this.span)*this.span;
    mesh.visible=mesh.position.z+CHUNK_LENGTH>=playerZ-28 && mesh.position.z<=playerZ+176;
    return mesh.visible && mesh.userData.builtZ!==mesh.position.z;
  }
}

export {TerrainScenery,landTerrainHeight};
