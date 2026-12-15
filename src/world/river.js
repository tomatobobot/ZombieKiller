import { THREE } from '../engine/three.js';
import { riverShader } from '../rendering/river-shader.js';
import {waterDisplacement} from '../rendering/water-motion.js';
import { createBoat, createWakeTexture } from '../rendering/boat-models.js';
import { VesselLibrary } from '../rendering/vessel-library.js';
import { updateVesselPose } from './vessel-motion.js';
import { WATER_LEVEL, WATERWAYS } from '../data/waterways.js';
import { Shoreline, channelGeometry } from './shoreline.js';
import { WorldSurfaceLibrary } from '../rendering/world-surface-library.js';
import { ReflectionBudget } from '../rendering/reflection-budget.js';
import {clipStripDraw} from '../rendering/strip-draw-range.js';
import {BRIDGE_START} from '../data/bridge-layout.js';

const HARBOR_FLEET=['cargo','rescue','sail','fishing','tug','ferry','tanker','yacht','fishing','rescue','ferry','tug'];
const SHIPYARD_FLEET=['tug','cargo','rescue','tanker','fishing','tug'];

class RiverSystem {
  constructor(world, chapter, { camera, library, surfaces,quality,rain=false } = {}) {
    this.time = 0;
    this.disposed = false;
    this.camera = camera;
    this.profile = WATERWAYS[chapter.biome] || WATERWAYS.harbor;
    this.library = library || new VesselLibrary();
    this.surfaces=surfaces || new WorldSurfaceLibrary();
    this.minZ = -90;
    this.maxZ = chapter.length + 160;
    this.root = new THREE.Group();
    this.root.name = '河道与船舶';
    this.root.userData.dispose = () => { this.disposed = true; if (!library) this.library.dispose();if(!surfaces) this.surfaces.dispose(); };
    world.add(this.root);
    const reflectionSize = quality?.reflectionSize || ((globalThis.innerWidth || 800) < 700 ? 512 : 1024);
    this.water = new THREE.Reflector(channelGeometry(chapter,this.profile,5), {
      shader: riverShader, color: this.profile.deep, textureWidth: reflectionSize, textureHeight: reflectionSize, multisample: 0, clipBias: 0.003
    });
    this.water.name = '动态反射水面';
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(0, WATER_LEVEL, chapter.length / 2 + 30);
    const uniforms = this.water.material.uniforms;
    uniforms.shallowColor.value.set(this.profile.shallow);
    uniforms.foamColor.value.set(this.profile.foam);
    uniforms.shoreProfile.value.set(this.profile.halfWidth,this.profile.bend,this.profile.irregularity,this.profile.phase);
    uniforms.currentSpeed.value = this.profile.current;
    uniforms.waterMotion.value.set(...this.profile.motion,this.profile.windSwell?-1:1);
    uniforms.rainStrength.value=rain?1:0;
    uniforms.waterStyle.value.set(this.profile.turbidity ?? 0,this.profile.reflectivity ?? 1,this.profile.filmStrength ?? 0,this.profile.foamStrength ?? 1);
    uniforms.rippleMap.value=this.surfaces.tile('water_ripple_height_v1',0,true);
    uniforms.bridgePierX.value=chapter.roadWidth/2-.55;
    uniforms.bridgeSpan.value.set(BRIDGE_START,chapter.length+45+BRIDGE_START);
    uniforms.detailLayers.value=quality?.waterDetail || 2;
    this.water.material.fog = true;
    this.water.userData.dispose = () => this.water.getRenderTarget().dispose();
    this.reflections=new ReflectionBudget(this.water,()=>this.time,quality?.reflectionFPS || 15);
    this.displacement=waterDisplacement(this.profile);
    clipStripDraw(this.water,{surface:true,displacement:this.displacement});
    this.root.add(this.water);

    this.shoreline = new Shoreline(this.root,chapter,this.profile,uniforms);

    this.boats = [];
    const shipyard=chapter.biome==='blacksand_shipyard';
    const fleet=shipyard?SHIPYARD_FLEET:chapter.biome==='harbor'?HARBOR_FLEET:null;
    if (!fleet) { this.update(0); return; }
    const wakeTexture = createWakeTexture();
    const nearZ = shipyard?[36,67,110]:[62,34,96];
    const laneScale = (globalThis.innerWidth || 800) < 700 ? 0.65 : 1;
    for (let index = 0; index < fleet.length; index++) {
      const model = createBoat(fleet[index],wakeTexture,this.library,uniforms,this.displacement);
      const direction = index % 2 ? -1 : 1;
      const lane=shipyard?14+(index%3)*2.7:(model.spec.lane + index % 2 * 2)*laneScale;
      const x = (index % 2 ? 1 : -1)*lane;
      const z = index < 3 ? nearZ[index] : 130 + (index - 3) * (chapter.length + 10) / (fleet.length-3);
      const speed = (shipyard?1.5:2.4) + index % 4 * 0.55;
      const boat = { ...model,x,z,direction,speed,velocity:{x:0,z:direction * speed},heading:direction === 1 ? 0 : Math.PI };
      this.root.add(boat.group);
      // Foam stays on the water surface rather than pitching with the hull.
      this.root.add(boat.wake);
      this.boats.push(boat);
    }
    this.update(0);
  }

  update(dt) {
    if (this.disposed) return;
    dt = Math.max(0, dt);
    this.time += dt;
    this.water.material.uniforms.time.value = this.time;
    this.water.material.uniforms.rippleReady.value=this.water.material.uniforms.rippleMap.value.userData.ready?1:0;
    for (const boat of this.boats) {
      boat.x += boat.velocity.x * dt;
      boat.z += boat.velocity.z * dt;
      const span = this.maxZ - this.minZ;
      boat.z = this.minZ + ((boat.z - this.minZ) % span + span) % span;
      updateVesselPose(boat,this.time,this.profile);
      const cameraPosition = this.camera?.position || { x: 0, z: -9.2 };
      const distance = Math.hypot(cameraPosition.x - boat.x, cameraPosition.z - boat.z);
      const visibility = 1 - THREE.MathUtils.smoothstep(distance, 90, 150);
      boat.group.visible = visibility > 0.001 && boat.z > cameraPosition.z - 25;
      for (const material of boat.materials) material.opacity = visibility;
      boat.contact.material.opacity = 0.18 * visibility;
      boat.wake.visible = boat.group.visible;
      boat.wake.material.opacity=(.12+.30*boat.wakeStrength)*visibility*THREE.MathUtils.smoothstep(boat.wakeFlow.value,0,.65);
    }
  }
  setQuality(profile) {
    const target=this.water.getRenderTarget();
    if(target.width!==profile.reflectionSize || target.height!==profile.reflectionSize) {
      target.setSize(profile.reflectionSize,profile.reflectionSize);this.reflections.invalidate();
    }
    this.water.material.uniforms.detailLayers.value=profile.waterDetail;
    this.reflections.setRate(profile.reflectionFPS);
  }
}

export { RiverSystem };
