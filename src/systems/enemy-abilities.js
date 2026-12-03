import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';

class EnemyAbilitySystem {
  constructor(game) {
    this.game = game;
    this.pending = [];
    this.announcedTypes = new Set();
    this.root = new THREE.Group();
    this.root.name = '怪物预警与投射物';
    game.scene.add(this.root);
  }

  cast(enemy, kind) {
    if (this.pending.length >= 24 || enemy.casting || enemy.dead) return false;
    const player = this.game.player;
    const ranged = kind === 'spit' || kind === 'frost';
    const total = ranged ? 1.1 : 1.25;
    const x = ranged ? player.x : enemy.x;
    const z = ranged ? player.z + Math.max(0, player.forwardSpeed) * total : enemy.z;
    const color = enemy.spec.accentColor;
    const marker = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.65, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(x, 0.07, z);
    this.root.add(marker);
    let projectile = null;
    if (ranged) {
      projectile = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshBasicMaterial({ color }));
      this.root.add(projectile);
    }
    this.pending.push({ source: enemy, kind, x, z, startX: enemy.x, startZ: enemy.z, timer: total, total, marker, projectile });
    enemy.casting = true;
    return true;
  }

  finish(cast) {
    const { source, kind, x, z } = cast;
    const game = this.game;
    if (kind === 'spit' || kind === 'frost') {
      if (kind === 'frost') game.vfx.explode(x, 0.15, z, { type: 'cryo', radius: 1.8, scale: 0.7 });
      else {
        game.vfx.burst(x, 0.4, z, '#A4DB55', 18, 4, 0.7);
        game.vfx.shockwave(x, 0.1, z, '#A4DB55', 1.8, 0.4);
      }
      const player = game.player;
      if (player.y < 1.3 && Math.hypot(player.x - x, player.z - z) < 1.8) {
        const hit = game.interactions.damagePlayer(kind === 'spit' ? 2 : 1, kind === 'spit' ? '腐蚀毒液' : '冰霜弹');
        if (kind === 'frost' && hit === true) {
          player.chillTimer = Math.max(player.chillTimer, 3);
          game.hud.spawnFloater(player.x, 2.7, player.z, '霜蚀：射速降低 3 秒', '#95E7FF', 18, 1.2);
        }
      }
    } else if (!source.dead && kind === 'heal') {
      for (const ally of game.enemies) {
        if (ally.dead || ally.isBoss || Math.hypot(ally.x - source.x, ally.z - source.z) > 10) continue;
        ally.heal(ally.maxHp * 0.1);
      }
      game.vfx.shockwave(source.x, 0.2, source.z, '#CB87EA', 10, 0.5);
      game.hud.spawnFloater(source.x, 2.9, source.z, '疫病治疗', '#CB87EA', 18, 0.8);
    } else if (!source.dead && kind === 'summon') {
      // Per-caster lifetime limit plus a scene budget prevents unbounded spawning.
      if (source.summons < 6 && game.enemies.length <= 880) {
        for (const side of [-1, 1]) {
          const limit = game.currentChapter.roadWidth / 2 - 0.6;
          game.levels.spawnEnemy('RunnerEnemy', THREE.MathUtils.clamp(source.x + side * 1.1, -limit, limit), source.z - 1.5,
            Math.max(0.6, source.hpScale * 0.6), source.speedScale);
          source.summons++;
        }
        game.vfx.shockwave(source.x, 0.2, source.z, '#D57C8B', 3, 0.5);
        game.hud.spawnFloater(source.x, 2.9, source.z, '尸群召唤', '#D57C8B', 18, 0.8);
      }
    }
  }

  release(cast) {
    cast.source.casting = false;
    for (const mesh of [cast.marker, cast.projectile]) {
      if (!mesh) continue;
      this.root.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  update(dt) {
    const game = this.game;
    if (!game.player || game.player.count <= 0) return;
    for (let index = this.pending.length - 1; index >= 0; index--) {
      const cast = this.pending[index];
      const ranged = !!cast.projectile;
      cast.timer -= dt;
      if (!ranged && cast.source.dead) {
        this.release(cast); this.pending.splice(index, 1); continue;
      }
      if (!ranged) cast.marker.position.set(cast.source.x, 0.07, cast.source.z);
      const progress = THREE.MathUtils.clamp(1 - cast.timer / cast.total, 0, 1);
      cast.marker.scale.setScalar(0.75 + progress * 0.25);
      if (ranged) cast.projectile.position.set(
        THREE.MathUtils.lerp(cast.startX, cast.x, progress), 1.2 + Math.sin(progress * Math.PI) * 3.5,
        THREE.MathUtils.lerp(cast.startZ, cast.z, progress));
      if (cast.timer <= 0) {
        this.finish(cast);
        this.release(cast);
        this.pending.splice(index, 1);
      }
    }
    for (const enemy of game.enemies) {
      if (enemy.dead || enemy.casting || enemy.z < game.player.z - 3 || enemy.z > game.player.z + 34) continue;
      if (enemy.spec.variant && !this.announcedTypes.has(enemy.typeId) && game.toastTimer <= 0) {
        game.ui.showToast('威胁识别', enemy.spec.name, enemy.spec.description);
        this.announcedTypes.add(enemy.typeId);
      }
      const kind = enemy.spec.ability;
      if (!['spit', 'frost', 'heal', 'summon'].includes(kind)) continue;
      enemy.abilityCooldown -= dt;
      if (enemy.abilityCooldown > 0) continue;
      if (kind === 'summon' && (enemy.summons >= 6 || game.enemies.length > 880)) continue;
      if (kind === 'heal' && !game.enemies.some(ally => !ally.dead && !ally.isBoss && ally.hp < ally.maxHp && Math.hypot(ally.x - enemy.x, ally.z - enemy.z) < 10)) continue;
      if (this.cast(enemy, kind)) enemy.abilityCooldown = kind === 'summon' ? 7 : kind === 'heal' ? 6 : 4.5;
    }
  }

  clear() {
    for (const cast of this.pending) this.release(cast);
    this.pending.length = 0;
    this.announcedTypes.clear();
    disposeBranch(this.root);
  }

  dispose() {
    this.clear();
    this.game.scene.remove(this.root);
  }
}

export { EnemyAbilitySystem };
