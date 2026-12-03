import { THREE } from '../engine/three.js';
import { riverShader } from '../rendering/river-shader.js';
import { createBoat, createWakeTexture } from '../rendering/boat-models.js';
import { VesselLibrary } from '../rendering/vessel-library.js';
import { updateVesselPose } from './vessel-motion.js';

class RiverSystem {
  constructor(world, chapter, { camera, library } = {}) {
    this.time = 0;
    this.disposed = false;
    this.camera = camera;
    this.library = library || new VesselLibrary();
    this.minZ = -90;
    this.maxZ = chapter.length + 160;
    this.root = new THREE.Group();
    this.root.name = '河道与船舶';
    this.root.userData.dispose = () => { this.disposed = true; if (!library) this.library.dispose(); };
    world.add(this.root);
    const reflectionSize = (globalThis.innerWidth || 800) < 700 ? 512 : 1024;
    this.water = new THREE.Reflector(new THREE.PlaneGeometry(360, chapter.length + 340, 64, 128), {
      shader: riverShader, color: '#174752', textureWidth: reflectionSize, textureHeight: reflectionSize, multisample: 0, clipBias: 0.003
    });
    this.water.name = '动态反射水面';
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(0, -6.5, chapter.length / 2 + 30);
    this.water.material.uniforms.color.value.convertSRGBToLinear();
    this.water.material.fog = true;
    this.water.userData.dispose = () => this.water.getRenderTarget().dispose();
    this.root.add(this.water);

    // Quays place waterfront buildings on solid banks rather than in the channel.
    const bankMaterial = new THREE.MeshStandardMaterial({ color: '#69776C', roughness: 0.95 });
    const quayMaterial = new THREE.MeshStandardMaterial({ color: '#81867C', roughness: 0.9 });
    for (const side of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(90, 3, chapter.length + 340), bankMaterial);
      bank.name = '河岸';
      bank.position.set(side * 113, -7, chapter.length / 2 + 30);
      const quay = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, chapter.length + 340), quayMaterial);
      quay.name = '岸堤';
      quay.position.set(side * 68, -6, chapter.length / 2 + 30);
      this.root.add(bank, quay);
    }

    this.boats = [];
    const wakeTexture = createWakeTexture();
    const nearZ = [62, 34, 96];
    const fleet = ['cargo','rescue','sail','fishing','tug','ferry','tanker','yacht','fishing','rescue','ferry','tug'];
    for (let index = 0; index < fleet.length; index++) {
      const model = createBoat(fleet[index], wakeTexture, this.library);
      const direction = index % 2 ? -1 : 1;
      const laneScale = (globalThis.innerWidth || 800) < 700 ? 0.65 : 1;
      const x = (index % 2 ? 1 : -1) * (model.spec.lane + index % 2 * 2) * laneScale;
      const z = index < 3 ? nearZ[index] : 130 + (index - 3) * (chapter.length + 10) / 9;
      const speed = 2.4 + index % 4 * 0.55;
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
    for (const boat of this.boats) {
      boat.x += boat.velocity.x * dt;
      boat.z += boat.velocity.z * dt;
      const span = this.maxZ - this.minZ;
      boat.z = this.minZ + ((boat.z - this.minZ) % span + span) % span;
      updateVesselPose(boat,this.time);
      const cameraPosition = this.camera?.position || { x: 0, z: -9.2 };
      const distance = Math.hypot(cameraPosition.x - boat.x, cameraPosition.z - boat.z);
      const visibility = 1 - THREE.MathUtils.smoothstep(distance, 90, 150);
      boat.group.visible = visibility > 0.001 && boat.z > cameraPosition.z - 25;
      for (const material of boat.materials) material.opacity = visibility;
      boat.contact.material.opacity = 0.18 * visibility;
      boat.wake.visible = boat.group.visible;
      boat.wake.material.opacity = (0.3 + Math.sin(this.time * 3 + boat.length) * 0.04) * visibility;
      boat.wake.scale.x = 1 + Math.sin(this.time * 1.7 + boat.length) * 0.05;
    }
  }
}

export { RiverSystem };
