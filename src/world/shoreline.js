import { THREE } from '../engine/three.js';
import { Assets } from '../assets/asset-store.js';
import { WATER_LEVEL, channelCenter, shoreX } from '../data/waterways.js';
import { shorelineGLSL } from '../rendering/shoreline-shader.js';
import {waterWavesGLSL} from '../rendering/water-motion.js';
import {BANK_SECTION} from '../data/bank-profiles.js';
import {addStaticInstanceChunks} from '../rendering/static-instances.js';
import {clipStripDraw} from '../rendering/strip-draw-range.js';

function bankHeightAt(distance,height,z,side,roughness) {
  const foothill=THREE.MathUtils.smoothstep(distance,7,42)*(1.2+Math.sin(z*.027+side*.8)*.8+Math.cos(z*.063)*.25);
  const rough=roughness*THREE.MathUtils.smoothstep(distance,0,3)*(Math.sin(z*.27+distance*.37)+Math.cos(z*.48-distance*.67));
  return WATER_LEVEL+height+foothill+rough;
}

function bankHeight(offset,z,side,profile,section=BANK_SECTION) {
  const r=profile.roughnessHeight || 0;
  for(let i=1;i<section.length;i++) if(offset<=section[i][0]) {
    const a=section[i-1],b=section[i];
    return THREE.MathUtils.lerp(bankHeightAt(a[0],a[1],z,side,r),bankHeightAt(b[0],b[1],z,side,r),THREE.MathUtils.clamp((offset-a[0])/(b[0]-a[0]),0,1));
  }
  const last=section[section.length-1];
  return bankHeightAt(last[0],last[1],z,side,r);
}

const bankTemplateCache = new Map();
const channelTemplateCache = new Map();
const profileIds = new WeakMap();
let nextProfileId = 1;
function profileKey(obj) {
  let id = profileIds.get(obj);
  if (!id) { id = nextProfileId++; profileIds.set(obj, id); }
  return id;
}

function bankGeometry(side, startZ, endZ, profile, section=BANK_SECTION) {
  const key = `${side}:${startZ}:${endZ}:${profileKey(profile)}:${profileKey(section)}`;
  let tpl = bankTemplateCache.get(key);
  if (!tpl) {
    const steps = Math.ceil((endZ - startZ) / 5);
    const cols = section.length;
    const verts = (steps + 1) * cols;
    const positions = new Float32Array(verts * 3);
    const uvs = new Float32Array(verts * 2);
    const indices = verts > 65535 ? new Uint32Array(steps * (cols - 1) * 6) : new Uint16Array(steps * (cols - 1) * 6);
    const rough = profile.roughnessHeight || 0;
    let pi = 0, ui = 0, ii = 0;
    for (let row = 0; row <= steps; row++) {
      const z = startZ + (endZ - startZ) * (row / steps);
      const edge = shoreX(side, z, profile);
      for (let col = 0; col < cols; col++) {
        const [offset, h] = section[col];
        const x = col === cols - 1 ? side * 180 : edge + side * offset;
        positions[pi++] = x;
        positions[pi++] = bankHeightAt(offset, h, z, side, rough);
        positions[pi++] = z;
        uvs[ui++] = x / 5;
        uvs[ui++] = z / 5;
        if (row < steps && col < cols - 1) {
          const a = row * cols + col, b = a + cols;
          if (side > 0) { indices[ii++]=a; indices[ii++]=b; indices[ii++]=a+1; indices[ii++]=a+1; indices[ii++]=b; indices[ii++]=b+1; }
          else { indices[ii++]=a; indices[ii++]=a+1; indices[ii++]=b; indices[ii++]=a+1; indices[ii++]=b+1; indices[ii++]=b; }
        }
      }
    }
    const tmp = new THREE.BufferGeometry();
    tmp.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    tmp.setIndex(new THREE.BufferAttribute(indices, 1));
    tmp.computeVertexNormals();
    tpl = { positions, uvs, normals: tmp.attributes.normal.array, indices, steps };
    if (bankTemplateCache.size < 128) bankTemplateCache.set(key, tpl);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(tpl.positions.slice(), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(tpl.uvs.slice(), 2));
  geometry.setAttribute('normal', new THREE.BufferAttribute(tpl.normals.slice(), 3));
  geometry.setIndex(new THREE.BufferAttribute(tpl.indices.slice(), 1));
  geometry.userData.longitudinalRows=tpl.steps;
  return geometry;
}

// Concentrate vertices around both shores so run-up has geometry without a huge uniform grid.
const CHANNEL_OFFSETS = [-16,-8,-4,-2,-1,0,1,2,3,4,6,10];
function channelGeometry(chapter,profile,interiorStep=Infinity) {
  const nOff=CHANNEL_OFFSETS.length,innerOffset=CHANNEL_OFFSETS[nOff-1];
  const widestGap=profile.halfWidth+1.35*profile.irregularity-innerOffset-5;
  const coreSteps=Math.max(1,Math.ceil(widestGap/interiorStep));
  const key=`${chapter.length}:${profileKey(profile)}:${coreSteps}`;
  let tpl = channelTemplateCache.get(key);
  if (!tpl) {
    const startZ = -140, endZ = chapter.length + 200;
    const steps = Math.ceil((endZ - startZ) / 4);
    const centerZ = chapter.length / 2 + 30;
    const columns=nOff*2+5+(coreSteps-1)*2;
    const verts = (steps + 1) * columns;
    const positions = new Float32Array(verts * 3);
    const normals = new Float32Array(verts * 3);
    const indices = verts > 65535 ? new Uint32Array(steps * (columns - 1) * 6) : new Uint16Array(steps * (columns - 1) * 6);
    let pi = 0, ii = 0;
    function vertex(x,y) {
      positions[pi]=x;positions[pi+1]=y;normals[pi+2]=1;pi+=3;
    }
    for (let row = 0; row <= steps; row++) {
      const z = startZ + (endZ - startZ) * (row / steps);
      const y = centerZ - z;
      const left = shoreX(-1, z, profile), right = shoreX(1, z, profile), center = channelCenter(z, profile);
      const base = row * columns;
      vertex(-180,y);
      for(const offset of CHANNEL_OFFSETS) vertex(left+offset,y);
      for(let i=1;i<coreSteps;i++) vertex(THREE.MathUtils.lerp(left+innerOffset,center-5,i/coreSteps),y);
      vertex(center-5,y);vertex(center,y);vertex(center+5,y);
      for(let i=1;i<coreSteps;i++) vertex(THREE.MathUtils.lerp(center+5,right-innerOffset,i/coreSteps),y);
      for(let k=nOff-1;k>=0;k--) vertex(right-CHANNEL_OFFSETS[k],y);
      vertex(180,y);
      if (row < steps) {
        for (let col = 0; col < columns - 1; col++) {
          const a = base + col, b = a + columns;
          indices[ii++]=a; indices[ii++]=b; indices[ii++]=a+1; indices[ii++]=a+1; indices[ii++]=b; indices[ii++]=b+1;
        }
      }
    }
    tpl = { positions, normals, indices, steps };
    if (channelTemplateCache.size < 128) channelTemplateCache.set(key, tpl);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(tpl.positions.slice(), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(tpl.normals.slice(), 3));
  geometry.setIndex(new THREE.BufferAttribute(tpl.indices.slice(), 1));
  geometry.userData.longitudinalRows=tpl.steps;
  return geometry;
}

class Shoreline {
  constructor(root, chapter, profile, uniforms) {
    this.banks = [];
    this.profile = profile;
    this.uniforms = uniforms;
    this.cancelLoads = [];
    const material = new THREE.MeshStandardMaterial({ color:profile.bank,roughness:0.92,metalness:0.02,envMapIntensity:0.18,transparent:true,alphaTest:0.01 });
    material.name = '湿润砾石与岸坡';
    material.onBeforeCompile = shader => {
      shader.uniforms.time = uniforms.time;
      shader.uniforms.shoreProfile = uniforms.shoreProfile;
      shader.uniforms.waterMotion=uniforms.waterMotion;
      shader.vertexShader = 'varying vec3 vBankWorld;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 bankLocal = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          bankLocal = instanceMatrix * bankLocal;
        #endif
        vBankWorld = (modelMatrix * bankLocal).xyz;
      `);
      shader.fragmentShader = 'uniform float time;\n varying vec3 vBankWorld;\n' + shorelineGLSL + waterWavesGLSL + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float wash = waterWave(vBankWorld.xz, time);
        float wetness = 1.0 - smoothstep(-0.08, 0.62, vBankWorld.y + 6.5 - wash);
        diffuseColor.rgb *= mix(1.0, 0.46, wetness);
        diffuseColor.a *= smoothstep(-0.12, 0.22, vBankWorld.y + 6.5 - wash);
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(1.0, 0.72, wetness);');
    };
    material.customProgramCacheKey = () => 'shore-wet-gravel-v2';
    this.cancelLoads.push(Assets.onTextureReady('riverbank_gravel_v1', texture => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8; texture.needsUpdate = true;
      material.map = texture; material.needsUpdate = true;
      uniforms.bedMap.value = texture;
      uniforms.bedReady.value = 1;
    }));
    this.cancelLoads.push(Assets.onTextureReady('shore_foam_mask_v1', texture => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.needsUpdate = true;
      uniforms.foamMap.value = texture;
      uniforms.foamReady.value = 1;
    }));
    for (const side of [-1,1]) {
      const bank = new THREE.Mesh(bankGeometry(side,-140,chapter.length+200,profile),material);
      bank.name = '河岸'; bank.receiveShadow = true;
      clipStripDraw(bank);
      bank.userData.side = side;
      root.add(bank); this.banks.push(bank);
    }
    const rockGeometry = new THREE.SphereGeometry(1,10,7);
    const rockVertices = rockGeometry.attributes.position;
    for (let i = 0; i < rockVertices.count; i++) {
      const scale = 0.9 + Math.sin(rockVertices.getY(i) * 9 + rockVertices.getX(i) * 7) * 0.12;
      rockVertices.setXYZ(i,rockVertices.getX(i)*scale,rockVertices.getY(i)*scale,rockVertices.getZ(i)*scale);
    }
    rockGeometry.computeVertexNormals();
    const count = Math.ceil((chapter.length + 340) / 14);
    for (const side of [-1,1]) {
      addStaticInstanceChunks(root,'水线湿石',rockGeometry,material,count,(transform,i)=>{
        const z = -140 + i * 14 + Math.sin(i * 8.7) * 3;
        const size = 0.28 + (Math.sin(i * 5.3 + side) * 0.5 + 0.5) * 0.48;
        const offset = 0.1 + Math.cos(i * 3.7) * 0.7;
        transform.position.set(shoreX(side,z,profile) + side * offset,WATER_LEVEL - size * 0.28,z);
        transform.rotation.set(i * 0.7, i * 2.3, i * 0.3);
        transform.scale.set(size * 1.35,size * 0.65,size);
      });
    }
    // Each river owns its subscriptions, while the source image textures remain cached.
    const cleanup = new THREE.Group();
    cleanup.name = '岸线资源生命周期';
    cleanup.userData.dispose = () => this.cancelLoads.splice(0).forEach(cancel => cancel());
    root.add(cleanup);
  }
}

export { Shoreline, BANK_SECTION, bankHeight, bankGeometry, channelGeometry };
