import { EnemyEntity } from '../entities/enemy.js';
import { populateChapter1 } from './chapters/chapter-01.js';
import { populateChapter2 } from './chapters/chapter-02.js';
import { populateChapter3 } from './chapters/chapter-03.js';
import { populateChapter4 } from './chapters/chapter-04.js';
import { populateChapter5 } from './chapters/chapter-05.js';
import { populateChapter6 } from './chapters/chapter-06.js';
import { populateChapter7 } from './chapters/chapter-07.js';
import { populateChapter8 } from './chapters/chapter-08.js';
import { populateProceduralChapter } from './procedural.js';
import { populateSupportPickups } from './support-pickups.js';
import { BreakableProp } from '../entities/prop.js';
import { populateEnemyVariety } from './enemy-variety.js';
import { BOSS_THEMES } from '../data/bosses.js';
import { populateWeaponCache } from './weapon-caches.js';

const authoredChapters = [null, populateChapter1, populateChapter2, populateChapter3, populateChapter4, populateChapter5, populateChapter6, populateChapter7, populateChapter8];

class LevelBuilder {
  constructor(game) {
    this.game = game;
  }

  laneX(chapter, laneIndex) {
    const laneW = chapter.roadWidth / chapter.lanes;
    // 索引 0 在屏幕最左侧（相机从 -Z 看向 +Z，+X 为左，-X 为右）
    return chapter.roadWidth / 2 - laneW * (laneIndex + 0.5);
  }

  propHp(baseHp) {
    const diff = this.game.activeDiff || this.game._getDiff();
    return Math.round(baseHp * (diff.propHpMult || 1));
  }

  spawnWaveRow(z, lanesToUse, typeId, hpScale = 1) {
    const diff = this.game.activeDiff || this.game._getDiff();
    for (const lx of lanesToUse) {
      this.game.enemies.push(new EnemyEntity(this.game.scene, typeId, lx + (Math.random() - 0.5) * 0.45, z, hpScale * diff.hpMult, null, false, diff.speedMult));
    }
  }

  spawnSwarm(zStart, count, roadWidth, typeId, hpScale = 1, depth = 7) {
    const diff = this.game.activeDiff || this.game._getDiff();
    const total = Math.max(count, Math.round(count * (diff.countMult || 1)));
    const spanX = Math.max(2.0, roadWidth * 0.84);
    for (let i = 0; i < total; i++) {
      const rx = (Math.random() - 0.5) * spanX;
      const rz = zStart + Math.random() * depth;
      this.game.enemies.push(new EnemyEntity(this.game.scene, typeId, rx, rz, hpScale * diff.hpMult, null, false, diff.speedMult));
    }
  }

  spawnMiniBoss(x, z, hpScale = 1.35) {
    const diff = this.game.activeDiff || this.game._getDiff();
    const mb = new EnemyEntity(this.game.scene, 'PanHuEnemy', x, z, hpScale * diff.hpMult, null, true, diff.speedMult);
    this.game.enemies.push(mb);
    return mb;
  }

  spawnBoss(ch, hpScale = 1) {
    const diff = this.game.activeDiff || this.game._getDiff();
    const totalHp = Math.round(ch.bossHp * hpScale * (diff.bossHpMult || 1));
    this.game.boss = new EnemyEntity(this.game.scene, 'BOSSEnemy', 0, ch.length, 1, totalHp, false, diff.speedMult, BOSS_THEMES[ch.biome]?.art);
    this.game.bosses.configure(this.game.boss,ch);
    this.game.boss.summonCooldown = diff.summonInterval || 4.6;
    this.game.enemies.push(this.game.boss);
    return this.game.boss;
  }
  populate(chapter) {
    const build = authoredChapters[chapter.id] || populateProceduralChapter;
    build(this, chapter);
    populateEnemyVariety(this, chapter);
    populateWeaponCache(this, chapter);
    populateSupportPickups(this, chapter);
  }

  spawnProp(kind, x, z) {
    const prop = new BreakableProp(this.game.scene, { kind, x, z });
    this.game.props.push(prop);
    return prop;
  }

  spawnEnemy(type, x, z, hpScale = 1, speedScale = 1) {
    const enemy = new EnemyEntity(this.game.scene, type, x, z, hpScale, null, false, speedScale);
    this.game.enemies.push(enemy);
    return enemy;
  }
}

export { LevelBuilder };
