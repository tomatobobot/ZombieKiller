// Toe and rise are measured outwards from the dry shore, in world units.
const TERRAIN_PROFILES = {
  mirror_reservoir:{cell:3,toe:14,rise:21,height:30,back:46,phase:1.9,tint:'#9EAF9F'},
  redrock_quarry:  {cell:0,toe:16,rise:20,height:26,back:40,phase:4.4,tint:'#D9B998',terraces:6},
  rainforest_citadel:{cell:2,toe:19,rise:19,height:24,back:42,phase:3.1,tint:'#9CAD73'},
  sunset_canyon:   {cell:0,toe:10,rise:17,height:27,back:44,phase:.8,tint:'#D8C6B7'},
  arctic_glacier:  {cell:1,toe:11,rise:15,height:31,back:49,phase:2.2,tint:'#C3DEE4'},
  desert_ruins:    {cell:2,toe:12,rise:24,height:20,back:32,phase:3.4,tint:'#DDC3A3'},
  lava_foundry:    {cell:3,toe:11,rise:16,height:28,back:48,phase:4.9,tint:'#9C8782'},
  storm_coast:     {cell:3,toe:6,rise:18,height:35,back:49,phase:2.7,tint:'#9AA8A4'},
  overgrown_city:  {cell:2,toe:10,rise:25,height:29,back:43,phase:3.6,tint:'#819978'},
  crystal_cavern:  {cell:1,toe:22,rise:16,height:34,back:43,phase:5.1,tint:'#768DAD'},
  glacier_bastion: {cell:1,toe:10,rise:14,height:38,back:54,phase:3.7,tint:'#CDE7ED'}
};

export {TERRAIN_PROFILES};
