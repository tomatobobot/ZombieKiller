import { roles } from '../data/survivors.js';
import { SurvivorEntity } from '../entities/survivor.js';
import { Audio } from '../platform/audio.js';

class RescueSystem {
  constructor(game) {
    this.game = game;
  }

  populate(ch) {
    const roles = ['medic', 'engineer', 'scout'];
    const targets = [10, ch.length * 0.37, ch.length * 0.68];
    const blockers = [...this.game.gates, ...this.game.doors, ...this.game.props];
    roles.forEach((role, index) => {
      let spot = null;
      const laneOrder = Array.from({ length: ch.lanes }, (_, lane) => (lane + ch.id + index) % ch.lanes);
      // The first rescue is a safe, central introduction before the opening gates.
      if (index === 0) {
        spot = { x: 0, z: 10 };
      } else {
        for (let offset = 0; offset <= 60 && !spot; offset += 3) {
          const z = Math.round(targets[index]) + (offset % 2 ? -1 : 1) * Math.ceil(offset / 2) * 2;
          if (z < 35 || z > ch.length - 45) continue;
          // Keep ground rescues out of the known jump / landing corridors.
          if (ch.mode === 'GP2003' && ((z > 96 && z < 178) || (ch.id === 4 && z > 296 && z < 384))) continue;
          for (const lane of laneOrder) {
            const x = this.game.levels.laneX(ch, lane);
            const blocked = blockers.some((b) => Math.abs(b.z - z) < 9 && Math.abs(b.x - x) < (b.width ? b.width / 2 + 1 : (b.radius || 0.8) + 1));
            if (!blocked) {
              spot = { x, z };
              break;
            }
          }
        }
      }
      if (spot) this.game.survivors.push(new SurvivorEntity(this.game.scene, role, spot.x, spot.z));
    });
  }

  rescue(npc) {
    if (!this.game.player || this.game.player.count <= 0 || !npc.rescue()) return;
    this.game.rescuedRoles.push(npc.role);
    if (npc.role === 'medic') {
      this.game.player.addUnits(3);
      this.game.player.addShield(2);
    } else if (npc.role === 'engineer') {
      this.game.player.addUnits(1);
      this.game.player.enableDrone();
    } else {
      this.game.player.addUnits(2);
      this.game.player.fireRateMult = Math.min(2.6, this.game.player.fireRateMult + 0.15);
      this.game.skillEnergy = Math.min(100, this.game.skillEnergy + 20);
    }
    Audio.playGatePositive();
    this.game.vfx.shockwave(npc.x, 0.1, npc.z, npc.spec.color, 2.6, 0.4);
    this.game.hud.spawnFloater(npc.x, 2.5, npc.z, `${npc.spec.name}归队!`, npc.spec.color, 20, 1.1);
    this.game.ui.showRadio(npc, true);
    this.game.ui.syncTopHud();
  }

  update(dt) {
    if (this.game.radioTimer > 0) {
      this.game.radioTimer -= dt;
      if (this.game.radioTimer <= 0) this.game.ui.dom.radio.classList.add('hidden');
    }
    for (const npc of this.game.survivors) {
      npc.update(dt, this.game.runTime, this.game.player);
      if (npc.rescued || npc.missed || npc.disposed || this.game.player.count <= 0) continue;
      const dz = npc.z - this.game.player.z;
      if (!npc.notified && dz < 32 && dz > -2) {
        npc.notified = true;
        this.game.ui.showRadio(npc, false);
      }
      const reach = Math.min(1.85, 0.8 + this.game.player.getRadius() * 0.5);
      if (this.game.player.y < 1.2 && Math.abs(dz) < 1.7 && Math.abs(npc.x - this.game.player.x) < reach) this.rescue(npc);
    }
  }
}

export { RescueSystem };
