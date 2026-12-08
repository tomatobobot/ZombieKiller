const BOSS_ATTACK_STYLES={
  cannon:'throw',poison:'throw',rockfall:'throw',meteor:'throw',crystalVolley:'throw',sporeburst:'throw',
  chain:'sweep',stormfront:'sweep',landslide:'sweep',sandblast:'sweep',pulse:'sweep',
  fissure:'slam',roots:'slam',eruption:'slam',lavafield:'slam',sandquake:'slam',resonance:'slam',
  laser:'channel',drain:'channel',powerline:'channel',gravity:'channel',charge:'rush'
};
function bossReleaseAt(phase) {
  if(phase.kind==='charge') return phase.duration;
  if(phase.shots?.length || phase.balls?.length) return phase.duration*.3;
  const style=BOSS_ATTACK_STYLES[phase.kind];
  return phase.duration*(style==='slam'?.78:style==='sweep'?.62:style==='channel'?.7:1);
}
export {BOSS_ATTACK_STYLES,bossReleaseAt};
