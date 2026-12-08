// Toe and rise are measured outwards from the dry shore, in world units.
const TERRAIN_PROFILES = {
  sunset_canyon:   {cell:0,toe:10,rise:17,height:27,back:44,phase:.8,tint:'#D8C6B7'},
  arctic_glacier:  {cell:1,toe:11,rise:15,height:31,back:49,phase:2.2,tint:'#C3DEE4'},
  desert_ruins:    {cell:2,toe:12,rise:24,height:20,back:32,phase:3.4,tint:'#DDC3A3'},
  lava_foundry:    {cell:3,toe:11,rise:16,height:28,back:48,phase:4.9,tint:'#9C8782'},
  storm_coast:     {cell:3,toe:6,rise:18,height:35,back:49,phase:2.7,tint:'#9AA8A4'},
  crystal_cavern:  {cell:1,toe:22,rise:16,height:34,back:43,phase:5.1,tint:'#768DAD'},
  glacier_bastion: {cell:1,toe:10,rise:14,height:38,back:54,phase:3.7,tint:'#CDE7ED'}
};

export {TERRAIN_PROFILES};
