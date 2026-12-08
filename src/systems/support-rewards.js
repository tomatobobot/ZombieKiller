import { BUILD_CARDS } from '../data/builds.js';

// Shared, data-driven support effects for rescuable specialists and pickups.
function grantSupport(game, effects) {
  const player = game.player;
  if (!player || player.count <= 0) return false;
  if (effects.modules?.length) {
    const seen = new Set(), groups = new Set();
    for (const id of effects.modules) {
      if (seen.has(id) || !game.builds.canAcquire(id)) return false;
      seen.add(id);
      const group = BUILD_CARDS[id]?.group;
      if (group) { if (groups.has(group)) return false; groups.add(group); }
    }
  }
  if (effects.units) player.addUnits(effects.units);
  if (effects.shield) player.addShield(effects.shield);
  if (effects.damage) player.damageMult += effects.damage;
  if (effects.fireRate) player.fireRateMult = Math.min(2.6, player.fireRateMult + effects.fireRate);
  if (effects.energy) game.skillEnergy = Math.min(100, game.skillEnergy + effects.energy);
  if (effects.gold) game.runGold += effects.gold;
  if (effects.drone) player.enableDrone();
  if (effects.droneDamage) player.droneDamageMult=Math.min(3,player.droneDamageMult+effects.droneDamage);
  if (effects.weapon) player.setWeapon(effects.weapon);
  if (effects.tank) player.enableTank();
  if (effects.bulldozer) player.enableBulldozer();
  if (effects.overdrive) player.triggerOverdrive(effects.overdrive);
  if (effects.magnet) player.triggerMagnet(effects.magnet);
  if (effects.airstrike) game.combat.queueAirstrike();
  if (effects.freeze) {
    for (const enemy of game.enemies) {
      if (enemy.dead || Math.hypot(enemy.x - player.x, enemy.z - player.z) > 24) continue;
      game.combat.damageEnemy(enemy, 0, 0.25, effects.freeze);
    }
    game.vfx.shockwave(player.x, 0.2, player.z, '#9BF1FF', 12, 0.6);
  }
  for (const id of effects.modules || []) game.builds.acquire(id);
  return true;
}

export { grantSupport };
