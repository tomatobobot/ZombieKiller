import { THREE } from '../engine/three.js';
import { Assets } from '../assets/asset-store.js';
import { WATER_LEVEL, channelCenter, shoreX } from '../data/waterways.js';
import { shorelineGLSL } from '../rendering/shoreline-shader.js';
import {BANK_SECTION} from '../data/bank-profiles.js';

function bankHeight(offset,z,side,profile,section=BANK_SECTION) {
  const heightAt=([distance,height])=>{
    const foothill=THREE.MathUtils.smoothstep(distance,7,42)*(1.2+Math.sin(z*.027+side*.8)*.8+Math.cos(z*.063)*.25);
    const rough=(profile.roughnessHeight || 0)*THREE.MathUtils.smoothstep(distance,0,3)*(Math.sin(z*.27+distance*.37)+Math.cos(z*.48-distance*.67));
    return WATER_LEVEL+height+foothill+rough;
  };
  for(let i=1;i<section.length;i++) if(offset<=section[i][0]) {
    const a=section[i-1],b=section[i];
    return THREE.MathUtils.lerp(heightAt(a),heightAt(b),THREE.MathUtils.clamp((offset-a[0])/(b[0]-a[0]),0,1));
  }
  return heightAt(section[section.length-1]);
}

function bankGeometry(side, startZ, endZ, profile, section=BANK_SECTION) {
  const steps = Math.ceil((endZ - startZ) / 5);
  const positions = [], uvs = [], indices = [];
  for (let row = 0; row <= steps; row++) {
    const z = THREE.MathUtils.lerp(startZ, endZ, row / steps);
    const edge = shoreX(side, z, profile);
    for (let col = 0; col < section.length; col++) {
      const [offset] = section[col];
      const x = col === section.length - 1 ? side * 180 : edge + side * offset;
      positions.push(x,bankHeight(offset,z,side,profile,section),z);
      uvs.push(x / 5, z / 5);
      if (row < steps && col < section.length - 1) {
        const a = row * section.length + col, b = a + section.length;
        if (side > 0) indices.push(a,b,a+1,a+1,b,b+1);
        else indices.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Concentrate vertices around both shores so run-up has geometry without a huge uniform grid.
function channelGeometry(chapter, profile) {
  const startZ = -140, endZ = chapter.length + 200;
  const steps = Math.ceil((endZ - startZ) / 4);
  const centerZ = chapter.length / 2 + 30;
  const positions = [], indices = [];
  const offsets = [-16,-8,-4,-2,-1,0,1,2,3,4,6,10];
  const columns = offsets.length * 2 + 5;
  for (let row = 0; row <= steps; row++) {
    const z = THREE.MathUtils.lerp(startZ,endZ,row / steps);
    const left = shoreX(-1,z,profile), right = shoreX(1,z,profile), center = channelCenter(z,profile);
    const xs = [-180,...offsets.map(offset => left + offset),center-5,center,center+5,...offsets.slice().reverse().map(offset => right-offset),180];
    for (let col = 0; col < columns; col++) {
      positions.push(xs[col],centerZ-z,0);
      if (row < steps && col < columns - 1) {
        const a = row * columns + col, b = a + columns;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

class Shoreline {
  constructor(root, chapter, profile, uniforms) {
    this.banks = [];
    this.profile = profile;
    this.uniforms = uniforms;
    this.cancelLoads = [];
    const material = new THREE.MeshStandardMaterial({ color:profile.bank,roughness:0.92,metalness:0.02,envMapIntensity:0.18,transparent:true,alphaTest:0.01 });
    material.color.convertSRGBToLinear();
    material.name = '湿润砾石与岸坡';
    material.onBeforeCompile = shader => {
      shader.uniforms.time = uniforms.time;
      shader.uniforms.shoreProfile = uniforms.shoreProfile;
      shader.vertexShader = 'varying vec3 vBankWorld;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 bankLocal = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          bankLocal = instanceMatrix * bankLocal;
        #endif
        vBankWorld = (modelMatrix * bankLocal).xyz;
      `);
      shader.fragmentShader = 'uniform float time;\n varying vec3 vBankWorld;\n' + shorelineGLSL + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float wash = waterWave(vBankWorld.xz, time);
        float wetness = 1.0 - smoothstep(-0.08, 0.62, vBankWorld.y + 6.5 - wash);
        diffuseColor.rgb *= mix(1.0, 0.46, wetness);
        diffuseColor.a *= smoothstep(-0.12, 0.22, vBankWorld.y + 6.5 - wash);
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= mix(1.0, 0.72, wetness);');
    };
    material.customProgramCacheKey = () => 'shore-wet-gravel-v1';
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
    const transform = new THREE.Object3D();
    for (const side of [-1,1]) {
      const stones = new THREE.InstancedMesh(rockGeometry,material,count);
      stones.userData.dispose=()=>stones.dispose();
      stones.name = '水线湿石';
      for (let i = 0; i < count; i++) {
        const z = -140 + i * 14 + Math.sin(i * 8.7) * 3;
        const size = 0.28 + (Math.sin(i * 5.3 + side) * 0.5 + 0.5) * 0.48;
        const offset = 0.1 + Math.cos(i * 3.7) * 0.7;
        transform.position.set(shoreX(side,z,profile) + side * offset,WATER_LEVEL - size * 0.28,z);
        transform.rotation.set(i * 0.7, i * 2.3, i * 0.3);
        transform.scale.set(size * 1.35,size * 0.65,size);
        transform.updateMatrix();stones.setMatrixAt(i,transform.matrix);
      }
      root.add(stones);
    }
    // Each river owns its subscriptions, while the source image textures remain cached.
    const cleanup = new THREE.Group();
    cleanup.name = '岸线资源生命周期';
    cleanup.userData.dispose = () => this.cancelLoads.splice(0).forEach(cancel => cancel());
    root.add(cleanup);
  }
}

export { Shoreline, BANK_SECTION, bankHeight, bankGeometry, channelGeometry };
