import { THREE } from '../engine/three.js';
import { cliffTexture } from '../rendering/atlas.js';
import { WATERWAYS, LAVA_CHANNEL, shoreX } from '../data/waterways.js';

const terrainCells = { sunset_canyon:0, arctic_glacier:1, desert_ruins:2, lava_foundry:3 };

// A fixed pool of textured landforms creates parallax without allocating scenery for the whole route.
class TerrainScenery {
  constructor(world,chapter) {
    this.root=new THREE.Group();this.root.name='高清岩壁与山脊';world.add(this.root);
    this.pieces=[];this.spacing=48;this.span=8*this.spacing;
    this.waterway = WATERWAYS[chapter.biome] || (chapter.biome==='lava_foundry'?LAVA_CHANNEL:null);
    this.roadHalfWidth = chapter.roadWidth / 2;
    const index=terrainCells[chapter.biome];
    if(index===undefined) return;
    const texture=cliffTexture(index);
    const materialOptions={map:texture,transparent:true,alphaTest:0.02,side:THREE.DoubleSide,forceSinglePass:true,fog:true,toneMapped:false};
    const geometry=new THREE.PlaneGeometry(1,1,8,1);
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++) p.setZ(i,Math.cos(p.getX(i)*Math.PI)*0.12);
    geometry.computeVertexNormals();
    for(let i=0;i<8;i++) for(const side of [-1,1]) {
      const height=17+(i%3)*3.4, width=height*2;
      const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial(materialOptions));mesh.name=`${chapter.biome}岩壁`;
      mesh.userData.side = side;
      mesh.material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          float toeBlend = smoothstep(0.10, 0.24, vMapUv.y);
          diffuseColor.a *= toeBlend;
          diffuseColor.rgb *= mix(vec3(0.56, 0.61, 0.58), vec3(1.0), smoothstep(0.12, 0.35, vMapUv.y));
        `);
      };
      mesh.material.customProgramCacheKey = () => 'terrain-wet-toe-v1';
      mesh.scale.set(width,height,width);
      mesh.position.set(side*(chapter.roadWidth/2+width*0.5+9+(i%2)*12),height*0.4-6.5,(i-1)*this.spacing);
      mesh.rotation.y=Math.PI-side*0.28;
      this.root.add(mesh);this.pieces.push(mesh);
    }
    this.update(0);
  }

  update(playerZ) {
    for(const piece of this.pieces) {
      if(piece.position.z<playerZ-55) piece.position.z+=Math.ceil((playerZ-55-piece.position.z)/this.span)*this.span;
      if (this.waterway) {
        const side = piece.userData.side;
        const edge = Math.abs(shoreX(side,piece.position.z,this.waterway));
        piece.position.x = side * (Math.max(edge + 1.4,this.roadHalfWidth + 8.1) + piece.scale.x / 2);
      }
      const distance=Math.hypot(piece.position.x,piece.position.z-playerZ);
      piece.material.opacity=1-THREE.MathUtils.smoothstep(distance,85,145);
      piece.visible=piece.position.z>playerZ-40 && piece.material.opacity>0.001;
    }
  }
}

export { TerrainScenery, terrainCells };
