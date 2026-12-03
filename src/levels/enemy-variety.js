import { ENEMIES } from '../data/enemies.js';

function populateEnemyVariety(builder, chapter) {
  const available = Object.values(ENEMIES).filter(spec => spec.variant && spec.unlock <= chapter.id);
  const introduction = available.find(spec => spec.unlock === chapter.id);
  const waves = Math.min(4, 1 + Math.floor(chapter.id / 15));
  for (let wave = 0; wave < waves; wave++) {
    const z = 88 + wave * (chapter.length - 170) / waves;
    for (let index = 0; index < Math.min(2, available.length); index++) {
      const spec = wave === 0 && index === 0 && introduction ? introduction
        : available[(chapter.id - 1 + wave * 3 + index) % available.length];
      const lane = (chapter.id + wave + index * 2) % chapter.lanes;
      builder.spawnWaveRow(z + index * 4, [builder.laneX(chapter, lane)], spec.id, (chapter.hpScale || 1) * 0.85);
    }
  }
}

export { populateEnemyVariety };
