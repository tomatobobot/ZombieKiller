import {TOUR_MAPS} from './tour-maps.js';

// Lighting and surface response are visual only; no combat or quality settings.
const ENVIRONMENT_LOOKS={
  ...Object.fromEntries(TOUR_MAPS.map(map=>[map.biome,map.light])),
  harbor:{sky:'#D1E4E9',ground:'#344347',sun:1.05,ambient:.8,rim:.25,exposure:1.04,wet:.25},
  sunset_canyon:{sky:'#F2C6A0',ground:'#50382A',sun:1.12,ambient:.65,rim:.18,exposure:1.04,wet:.04},
  arctic_glacier:{sky:'#C2E5F1',ground:'#4D6570',sun:.88,ambient:.8,rim:.22,exposure:.98,wet:.18},
  glacier_bastion:{sky:'#D2E5EF',ground:'#4D6878',sun:.65,ambient:.95,rim:.2,exposure:1,wet:.22,overcast:true},
  desert_ruins:{sky:'#F0DFC2',ground:'#62503C',sun:1.14,ambient:.7,rim:.16,exposure:1,wet:0},
  neon_cyber:{sky:'#8D9CC9',ground:'#191D36',sun:.6,ambient:.62,rim:.35,exposure:1.02,wet:.65},
  lava_foundry:{sky:'#AF7A72',ground:'#8C4131',sun:.72,ambient:.69,rim:.2,exposure:.98,wet:0},
  toxic_swamp:{sky:'#BDCFB2',ground:'#273D2C',sun:.7,ambient:.8,rim:.16,exposure:1.01,wet:.5},
  orbital_deck:{sky:'#9CB8D9',ground:'#18233D',sun:.8,ambient:.65,rim:.35,exposure:1.02,wet:.02},
  orbital_blockade:{sky:'#B4A7D0',ground:'#261E34',sun:.72,ambient:.83,rim:.34,exposure:1.02,wet:.12,overcast:true},
  storm_coast:{sky:'#B6CAD2',ground:'#2A3C44',sun:.55,ambient:.92,rim:.16,exposure:1.02,wet:.85,overcast:true},
  overgrown_city:{sky:'#C4D8BC',ground:'#293D2D',sun:.72,ambient:.8,rim:.18,exposure:1.01,wet:.5,overcast:true},
  crystal_cavern:{sky:'#8BB6CA',ground:'#152B37',sun:.48,ambient:.56,rim:.36,exposure:1.06,wet:.38,overcast:true}
};
const SUN_DIRECTIONS={
  harbor:[-.53,.61,.59],sunset_canyon:[-.78,.34,.54],arctic_glacier:[.52,.62,.59],
  desert_ruins:[.48,.83,.32],neon_cyber:[-.57,.78,-.25],lava_foundry:[.58,.47,.66],
  toxic_swamp:[-.46,.79,.41],orbital_deck:[.75,.56,-.38],crystal_cavern:[.28,.94,.18],
  mirror_reservoir:[-.57,.50,.65],redrock_quarry:[.72,.42,.54],rainforest_citadel:[.24,.92,.31]
};
const environmentLook=biome=>ENVIRONMENT_LOOKS[biome] || ENVIRONMENT_LOOKS.harbor;
function rainyEnvironment(look) {
  return {...look,overcast:true,wet:Math.max(look.wet,.86),sun:Math.min(look.sun,.54),
    ambient:Math.max(look.ambient,.87),sky:'#B5C6CD'};
}

function sceneLighting(biome,look) {
  const diffuse=look.overcast;
  const direction=SUN_DIRECTIONS[biome] || SUN_DIRECTIONS.harbor;
  return {
    direction:diffuse?[direction[0]*.74,direction[1]+.2,direction[2]*.74]:direction,
    shadowStrength:diffuse?.43:.83,
    shadowRadius:diffuse?3.4:1.7,
    waterGlint:[look.sun*(diffuse?.14:.42),diffuse?44:110],
    lampStrength:biome==='neon_cyber'?.56:diffuse?.36:.17
  };
}
export {ENVIRONMENT_LOOKS,environmentLook,rainyEnvironment,sceneLighting};
