(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});
  const cells = new Map();
  const themeOrder = ['harbor', 'sunset_canyon', 'arctic_glacier', 'desert_ruins', 'neon_cyber', 'lava_foundry', 'toxic_swamp', 'orbital_deck'];

  // Extract cells into shared textures: mipmaps can never sample a neighbouring tile.
  // Only the small character frame texture is private to each animated survivor.
  function atlasCell(key, columns, rows, column, row, horizon) {
    const id = `${key}:${column}:${row}`;
    if (cells.has(id)) return cells.get(id);
    const canvas = document.createElement('canvas');
    canvas.width = horizon ? 384 : 288;
    canvas.height = horizon ? 512 : 384;
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    cells.set(id, tex);
    DLY.Assets.onTextureReady(key, (source) => {
      const ctx = canvas.getContext('2d');
      const image = source.image;
      const sw = image.width / columns;
      const sh = image.height / rows;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, column * sw + 1, row * sh + 1, sw - 2, sh - 2, 0, 0, canvas.width, canvas.height);
      if (horizon) {
        // Blend the top into the existing dome; keep the horizon landmarks opaque.
        const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
        fade.addColorStop(0, 'rgba(255,255,255,0)');
        fade.addColorStop(0.22, 'rgba(255,255,255,1)');
        fade.addColorStop(0.88, 'rgba(255,255,255,1)');
        fade.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'source-over';
      }
      tex.needsUpdate = true;
    });
    return tex;
  }

  function horizonTexture(biome) {
    const index = Math.max(0, themeOrder.indexOf(biome));
    const texture = atlasCell('biome_horizons_v1', 4, 2, index % 4, Math.floor(index / 4), true);
    texture.wrapS = THREE.MirroredRepeatWrapping;
    texture.repeat.set(8, 1);
    return texture;
  }

  function propTexture(index) {
    return atlasCell('roadside_props_v1', 4, 2, index % 4, Math.floor(index / 4), false);
  }

  // Dispose only resources owned by a level. Shared source / atlas / cached textures survive.
  function disposeBranch(root) {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    root.traverse((node) => {
      if (node.geometry) geometries.add(node.geometry);
      const mats = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
      for (const mat of mats) {
        materials.add(mat);
        if (mat.map && mat.map.userData.levelOwned) textures.add(mat.map);
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    root.clear();
  }

  class ScenerySystem {
    constructor(world, chapter) {
      this.root = new THREE.Group();
      this.root.name = '沿途场景';
      world.add(this.root);
      this.items = [];
      const biome = chapter.biome;
      const variants = {
        harbor: [2, 0, 1], sunset_canyon: [4, 1], arctic_glacier: [3, 1],
        desert_ruins: [4, 2], neon_cyber: [7, 2, 0], lava_foundry: [5, 2],
        toxic_swamp: [6, 0, 2], orbital_deck: [7, 2]
      }[biome] || [2, 1];
      const plateMat = new THREE.MeshStandardMaterial({ color: '#26364B', roughness: 0.8 });
      const plateGeo = new THREE.BoxGeometry(5.2, 0.35, 5.4);
      const planeGeo = new THREE.PlaneGeometry(1, 1);
      const mats = new Map();
      for (let i = 0, z = 10; z < chapter.length - 18; i++, z += 30) {
        const index = variants[i % variants.length];
        if (!mats.has(index)) mats.set(index, new THREE.MeshBasicMaterial({
          map: propTexture(index), transparent: true, alphaTest: 0.16, side: THREE.DoubleSide
        }));
        const side = i % 2 ? -1 : 1;
        const height = index === 1 ? 2.2 : index === 2 ? 6.1 : 4.5;
        const x = side * (chapter.roadWidth * 0.5 + 3.3);
        const plane = new THREE.Mesh(planeGeo, mats.get(index));
        // Atlas cells are 384 x 512. Preserve the generated object's proportions.
        plane.scale.set(height * 0.75, height, 1);
        plane.rotation.y = Math.PI;
        plane.position.set(x, height * 0.5 - 0.1, z);
        const plate = new THREE.Mesh(plateGeo, plateMat);
        plate.position.set(x, -0.22, z + 0.2);
        this.root.add(plate, plane);
        this.items.push({ plane, plate, z });
      }

      const colors = { sunset_canyon: '#FFD1A1', arctic_glacier: '#D5F8FF', desert_ruins: '#E7BD78', neon_cyber: '#93BBFF', lava_foundry: '#FF993D', toxic_swamp: '#ACFF70', orbital_deck: '#9ACFFF', harbor: '#B9E8F1' };
      this.weather = biome;
      const count = biome === 'arctic_glacier' ? 100 : 56;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = Math.sin(i * 12.9898) * 24;
        positions[i * 3 + 1] = (i * 1.73) % 17;
        positions[i * 3 + 2] = (i * 7.31) % 78 - 12;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.particles = new THREE.Points(geometry, new THREE.PointsMaterial({
        color: colors[biome] || colors.harbor, size: biome === 'arctic_glacier' ? 0.15 : 0.1,
        map: DLY.Textures.createGlowSpriteTexture(), transparent: true, opacity: 0.55,
        depthWrite: false, sizeAttenuation: true
      }));
      this.root.add(this.particles);
    }

    update(dt, time, playerZ) {
      // Bounded particles follow the camera; there is no trail of allocated weather objects.
      this.particles.position.z = playerZ;
      const position = this.particles.geometry.attributes.position;
      const rising = this.weather === 'lava_foundry' || this.weather === 'toxic_swamp';
      for (let i = 0; i < position.count; i++) {
        let y = position.getY(i) + dt * (rising ? 1.1 : this.weather === 'arctic_glacier' ? -1.5 : -0.25);
        if (y > 17) y = 0;
        if (y < 0) y = 17;
        position.setY(i, y);
      }
      position.needsUpdate = true;
      for (const item of this.items) {
        const visible = item.z > playerZ - 22 && item.z < playerZ + 120;
        item.plane.visible = visible;
        item.plate.visible = visible;
      }
    }
  }

  const roles = {
    medic: { row: 0, name: '医疗兵', color: '#62E7C5', reward: '+3 队员 · +2 护盾', radio: '这里还有伤员！靠近绿环接应我。' },
    engineer: { row: 1, name: '工程师', color: '#FFB75B', reward: '+1 队员 · 无人机支援', radio: '设备还能用！带上我，给你空中火力。' },
    scout: { row: 2, name: '侦察员', color: '#86C9FF', reward: '+2 队员 · 射速 +15% · 充能 +20', radio: '前方路线已确认，靠近蓝环接应。' }
  };

  class SurvivorEntity {
    constructor(scene, role, x, z) {
      this.scene = scene;
      this.role = role;
      this.spec = roles[role];
      this.x = x;
      this.z = z;
      this.rescued = false;
      this.missed = false;
      this.notified = false;
      this.escapeTime = 0;
      this.disposed = false;
      this.group = new THREE.Group();
      this.group.name = this.spec.name;
      this.group.position.set(x, 0, z);
      const placeholder = document.createElement('canvas');
      placeholder.width = placeholder.height = 1;
      this.texture = new THREE.CanvasTexture(placeholder);
      // Initially transparent, including when a level starts before preload finishes.
      this.texture.encoding = THREE.sRGBEncoding;
      this.texture.minFilter = THREE.LinearFilter;
      this.texture.magFilter = THREE.LinearFilter;
      this.texture.generateMipmaps = false;
      this.texture.repeat.set(0.25, 1 / 3);
      this.texture.offset.set(0, (2 - this.spec.row) / 3);
      this.cancelReady = DLY.Assets.onTextureReady('survivors_sheet_v1', (base) => {
        if (this.disposed) return;
        this.texture.image = base.image;
        this.texture.needsUpdate = true;
      });
      this.figure = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.95), new THREE.MeshBasicMaterial({
        map: this.texture, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide
      }));
      this.figure.rotation.y = Math.PI;
      this.figure.position.y = 0.98;
      this.ring = new THREE.Mesh(new THREE.RingGeometry(0.67, 0.77, 32), new THREE.MeshBasicMaterial({
        color: this.spec.color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false
      }));
      this.ring.rotation.x = -Math.PI / 2;
      this.ring.position.y = 0.04;
      const label = DLY.Textures.createCrateLabelTexture(`${this.spec.name} · 靠近救援`, this.spec.color);
      label.userData.levelOwned = true;
      this.badge = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.48), new THREE.MeshBasicMaterial({ map: label, transparent: true }));
      this.badge.rotation.y = Math.PI;
      this.badge.position.set(0, 2.3, -0.05);
      this.group.add(this.ring, this.figure, this.badge);
      scene.add(this.group);
    }

    rescue() {
      if (this.rescued || this.missed || this.disposed) return false;
      this.rescued = true;
      this.ring.visible = false;
      this.badge.visible = false;
      return true;
    }

    update(dt, time, player) {
      if (this.disposed) return;
      if (this.rescued) {
        this.escapeTime += dt;
        this.group.position.lerp(new THREE.Vector3(player.x, player.y, player.z - 0.8), Math.min(1, dt * 8));
        this.figure.material.opacity = Math.max(0, 1 - this.escapeTime / 0.7);
        if (this.escapeTime >= 0.7) this.dispose();
        return;
      }
      if (this.z < player.z - 6) {
        this.missed = true;
        this.dispose();
        return;
      }
      const nearby = this.z - player.z < 64;
      this.group.visible = nearby;
      if (!nearby) return;
      this.texture.offset.x = Math.floor(time * 4 + this.spec.row) % 4 / 4;
      const breath = 1 + Math.sin(time * 2.6) * 0.012;
      this.figure.scale.y = breath;
      this.figure.position.y = 0.98 * breath;
      this.ring.scale.setScalar(1 + Math.sin(time * 3) * 0.08);
    }

    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      this.scene.remove(this.group);
      if (this.cancelReady) this.cancelReady();
      this.texture.dispose();
      disposeBranch(this.group);
    }
  }

  DLY.WorldArt = { horizonTexture, disposeBranch, roles, themeOrder };
  DLY.ScenerySystem = ScenerySystem;
  DLY.SurvivorEntity = SurvivorEntity;
})(window);
