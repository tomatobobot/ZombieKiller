const WATER_LEVEL = -6.5;
// Molten rock has its own renderer; it shares the analytic bank geometry, not water effects.
const LAVA_CHANNEL = {halfWidth:22,bend:2.8,irregularity:2.2,phase:1.7,roughnessHeight:.18};

const WATERWAYS = {
  mirror_reservoir:{halfWidth:31,bend:2.7,irregularity:2.4,phase:4.1,deep:'#21464F',shallow:'#7A9A88',bank:'#899686',foam:'#D5E0CD',current:.47,
    turbidity:.24,reflectivity:1.05,foamStrength:.62,motion:[.36,.22]},
  blacksand_shipyard:{halfWidth:32,bend:1.2,irregularity:1.65,phase:3.1,deep:'#243D4A',shallow:'#596F70',bank:'#747A77',foam:'#C4D0D0',current:.92,
    turbidity:.58,reflectivity:.78,foamStrength:.87,motion:[.72,.68]},
  toxic_swamp:{halfWidth:23,bend:2.4,irregularity:2.1,phase:2.7,deep:'#17372E',shallow:'#617850',bank:'#70805C',foam:'#CBD0A3',current:.55,
    turbidity:.82,reflectivity:.68,filmStrength:.28,foamStrength:.7,motion:[.43,.32]},
  storm_coast:{halfWidth:44,bend:1.2,irregularity:2,phase:.8,deep:'#193B46',shallow:'#62888B',bank:'#87938A',foam:'#E5EDE7',current:1.35,motion:[2.2,1.65],windSwell:true},
  harbor: { halfWidth: 64, bend: 0.4, irregularity: 1.1, phase: 0.2, deep: '#174752', shallow: '#5C8D82', bank: '#A6AA94', foam: '#D8EAE1', current: 0.8, motion:[1,.86] },
  sunset_canyon: { halfWidth: 20, bend: 2.3, irregularity: 1.8, phase: 1.1, deep: '#254D53', shallow: '#719081', bank: '#BE9670', foam: '#E4E4CD', current: 1.2, motion:[.92,1.04] },
  arctic_glacier: { halfWidth: 22, bend: 1.7, irregularity: 1.5, phase: 2.3, deep: '#235564', shallow: '#86BCC0', bank: '#BDCCD0', foam: '#E1F4F3', current: 0.65, motion:[.62,.53] },
  glacier_bastion: {halfWidth:22.5,bend:3.1,irregularity:2.7,phase:1.1,deep:'#164C64',shallow:'#7CB8C8',bank:'#C8DBDE',foam:'#E9FAFA',current:1.1,
    turbidity:.22,reflectivity:.92,foamStrength:1.1,motion:[.75,.64]},
  desert_ruins: { halfWidth: 21, bend: 2.1, irregularity: 1.6, phase: 3.2, deep: '#2B5B59', shallow: '#87A28A', bank: '#C5AE83', foam: '#E8E8CD', current: 0.75, motion:[.68,.58] }
};

// Positive distance is inside the channel. Land geometry and water share this profile.
function channelCenter(z, profile) {
  return (Math.sin(z * 0.035 + profile.phase) + Math.sin(z * 0.091 + profile.phase) * 0.25) * profile.bend;
}

function shoreRadius(side, z, profile) {
  return profile.halfWidth + profile.irregularity * (Math.sin(z * 0.061 + side * 1.7 + profile.phase) + Math.sin(z * 0.173 + side * 0.8) * 0.35);
}

function shoreX(side, z, profile) {
  return channelCenter(z, profile) + side * shoreRadius(side, z, profile);
}

function shoreDistance(x, z, profile) {
  const relative = x - channelCenter(z, profile);
  return shoreRadius(relative < 0 ? -1 : 1, z, profile) - Math.abs(relative);
}

export { WATER_LEVEL, WATERWAYS, LAVA_CHANNEL, channelCenter, shoreRadius, shoreX, shoreDistance };
