import { THREE } from '../engine/three.js';
import { riverShader, waveHeight } from '../rendering/river-shader.js';
import { createBoat, createWakeTexture } from '../rendering/boat-models.js';

class RiverSystem {
  constructor(world, chapter) {
    this.time = 0;
    this.disposed = false;
    this.minZ = -90;
    this.maxZ = chapter.length + 160;
    this.root = new THREE.Group();
    this.root.name = '河道与船舶';
    this.root.userData.dispose = () => { this.disposed = true; };
    world.add(this.root);
    this.water = new THREE.Reflector(new THREE.PlaneGeometry(360, chapter.length + 340, 64, 128), {
      shader: riverShader, color: '#174752', textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.003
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
    for (let index = 0; index < 8; index++) {
      const model = createBoat(['cargo', 'tug', 'ferry'][index % 3], wakeTexture);
      const direction = index % 2 ? -1 : 1;
      const x = (index % 2 ? 1 : -1) * (22 + index % 3 * 10);
      const z = 18 + Math.floor(index / 2) * (chapter.length + 100) / 4 + index % 2 * 22;
      const boat = { ...model, x, z, direction, speed: 2.4 + index % 4 * 0.55, phase: index * 1.7 };
      boat.group.rotation.y = direction === 1 ? 0 : Math.PI;
      this.root.add(boat.group);
      this.boats.push(boat);
    }
    this.update(0);
  }

  update(dt) {
    if (this.disposed) return;
    this.time += Math.max(0, dt);
    this.water.material.uniforms.time.value = this.time;
    for (const boat of this.boats) {
      boat.z += boat.speed * boat.direction * dt;
      const span = this.maxZ - this.minZ;
      boat.z = this.minZ + ((boat.z - this.minZ) % span + span) % span;
      const y = waveHeight(boat.x, boat.z, this.time);
      boat.group.position.set(boat.x, -6.5 + y, boat.z);
      boat.group.rotation.x = Math.sin(this.time * 0.8 + boat.phase) * 0.012;
      boat.group.rotation.z = Math.sin(this.time * 1.1 + boat.phase) * 0.018;
      boat.wake.material.opacity = 0.36 + Math.sin(this.time * 3 + boat.phase) * 0.06;
      boat.wake.scale.x = 1 + Math.sin(this.time * 1.7 + boat.phase) * 0.05;
    }
  }
}

export { RiverSystem };
