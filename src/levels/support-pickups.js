import { SUPPORT_ITEMS } from '../data/support-items.js';

function populateSupportPickups(builder, chapter) {
  const available = Object.keys(SUPPORT_ITEMS).filter(kind => SUPPORT_ITEMS[kind].unlock <= chapter.id);
  if (!available.length) return;
  const count = Math.min(8, 2 + Math.floor(chapter.id / 25));
  const blockers = [...builder.game.gates, ...builder.game.doors, ...builder.game.props];
  for (let index = 0; index < count; index++) {
    const target = 46 + index * (chapter.length - 110) / count;
    let placed = false;
    for (let offset = 0; offset <= 60 && !placed; offset += 3) {
      const z = Math.round(target) + (offset % 2 ? -offset : offset);
      if (z < 35 || z > chapter.length - 45) continue;
      if (chapter.mode === 'GP2003' && z > 96 && z < 178) continue;
      for (let lane = 0; lane < chapter.lanes; lane++) {
        const x = builder.laneX(chapter, (lane + index + chapter.id) % chapter.lanes);
        if (blockers.some(b => Math.abs(b.z - z) < 7 && Math.abs(b.x - x) < (b.width ? b.width / 2 + 0.9 : (b.radius || 0.8) + 0.9))) continue;
        const kind = available[(chapter.id - 9 + index) % available.length];
        const pickup = builder.spawnProp(kind, x, z);
        blockers.push(pickup);
        placed = true;
        break;
      }
    }
  }
}

export { populateSupportPickups };
