// URLs resolve from this module, so nested previews and subdirectory hosting work.
const asset = (file, metadata = {}) => ({
  url: new URL(`../../assets/${file}`, import.meta.url).href,
  ...metadata
});

const ASSET_MANIFEST = {
  scene_surfaces_v1:asset('scene_surfaces_v1.png',{grid:{columns:2,rows:2},fractionalCells:true,minCellSize:512}),
  storm_coast_horizon_v1:asset('storm_coast_horizon_v1.png',{grid:{columns:1,rows:1}}),
  overgrown_city_horizon_v1:asset('overgrown_city_horizon_v1.png',{grid:{columns:1,rows:1}}),
  crystal_cavern_horizon_v1:asset('crystal_cavern_horizon_v1.png',{grid:{columns:1,rows:1}}),
  frontier_landmarks_v1:asset('frontier_landmarks_v1.png',{grid:{columns:3,rows:2},minCellSize:512}),
  water_ripple_height_v1: asset('water_ripple_height_v1.png', { grid:{columns:1,rows:1} }),
  architecture_facades_v1: asset('architecture_facades_v1.png', { grid:{columns:2,rows:2},fractionalCells:true,minCellSize:512 }),
  infrastructure_surfaces_v1: asset('infrastructure_surfaces_v1.png', { grid:{columns:2,rows:2},fractionalCells:true,minCellSize:512 }),
  lava_flow_v1: asset('lava_flow_v1.png', { grid:{columns:1,rows:1} }),
  basalt_bank_v1: asset('basalt_bank_v1.png', { grid:{columns:1,rows:1} }),
  zombie_boss: asset('zombie_boss.png', { aspect: 346 / 456 }),
  zombie_normal_sheet: asset('zombie_normal_sheet.png', { sheet: { frames: 4, aspect: 320 / 384 } }),
  zombie_brute_sheet: asset('zombie_brute_sheet.png', { sheet: { frames: 4, aspect: 360 / 400 } }),
  zombie_boss_sheet: asset('zombie_boss_sheet.png', { sheet: { frames: 4, aspect: 360 / 420 } }),
  boss_harbor_sheet_v1: asset('boss_harbor_sheet_v1.png', { sheet: { frames: 4, aspect: 0.75 }, fractionalCells: true }),
  boss_glacier_sheet_v1: asset('boss_glacier_sheet_v1.png', { sheet: { frames: 4, aspect: 0.75 }, fractionalCells: true }),
  boss_generic_rig_v1: asset('boss_generic_rig_v1.png', {grid:{columns:4,rows:3},fractionalCells:true,minCellSize:320}),
  boss_harbor_rig_v1: asset('boss_harbor_rig_v1.png', {grid:{columns:4,rows:3},fractionalCells:true,minCellSize:320}),
  boss_glacier_rig_v1: asset('boss_glacier_rig_v1.png', {grid:{columns:4,rows:3},fractionalCells:true,minCellSize:320}),
  boss_projectiles_v1: asset('boss_projectiles_v1.png', {grid:{columns:4,rows:3},fractionalCells:true,minCellSize:320}),
  prop_crate: asset('prop_crate.png', { aspect: 440 / 299 }),
  player_loadouts_a_v2: asset('player_loadouts_a_v2.png', { grid: { columns: 4, rows: 5 }, fractionalCells: true, minCellSize: 192 }),
  player_loadouts_b_v2: asset('player_loadouts_b_v2.png', { grid: { columns: 4, rows: 5 }, fractionalCells: true, minCellSize: 192 }),
  player_loadouts_c_v1: asset('player_loadouts_c_v1.png', { grid: { columns: 4, rows: 3 }, minCellSize: 256 }),
  player_loadouts_d_v1: asset('player_loadouts_d_v1.png', { grid: { columns: 4, rows: 3 }, minCellSize: 256 }),
  player_supports_v1: asset('player_supports_v1.png', { grid: { columns: 2, rows: 2 }, fractionalCells: true }),
  skill_icons_v1: asset('skill_icons_v1.png', { grid: { columns: 6, rows: 4 }, minCellSize: 256 }),
  skill_fx_v1: asset('skill_fx_v1.png', { grid: { columns: 4, rows: 4 }, fractionalCells:true, minCellSize:192 }),
  sky_apocalypse: asset('sky_apocalypse.png', { aspect: 16 / 9 }),
  biome_horizons_v1: asset('biome_horizons_v1.png', { grid: { columns: 4, rows: 2 } }),
  harbor_horizon_v2: asset('harbor_horizon_v2.png', { grid: { columns: 1, rows: 1 } }),
  canyon_horizon_v2: asset('canyon_horizon_v2.png', { grid: { columns: 1, rows: 1 } }),
  glacier_horizon_v2: asset('glacier_horizon_v2.png', { grid: { columns: 1, rows: 1 } }),
  desert_horizon_v2: asset('desert_horizon_v2.png', { grid: { columns: 1, rows: 1 } }),
  volcanic_horizon_v2: asset('volcanic_horizon_v2.png', { grid: { columns: 1, rows: 1 } }),
  terrain_cliffs_v1: asset('terrain_cliffs_v1.png', { grid: { columns: 2, rows: 2 }, fractionalCells: true, minCellSize: 384 }),
  riverbank_gravel_v1: asset('riverbank_gravel_v1.png', { grid: { columns: 1, rows: 1 } }),
  shore_foam_mask_v1: asset('shore_foam_mask_v1.png', { grid: { columns: 1, rows: 1 } }),
  marine_painted_metal_v1: asset('marine_painted_metal_v1.png', { grid: { columns: 1, rows: 1 } }),
  marine_teak_deck_v1: asset('marine_teak_deck_v1.png', { grid: { columns: 1, rows: 1 } }),
  marine_cabin_windows_v1: asset('marine_cabin_windows_v1.png', { grid: { columns: 1, rows: 1 } }),
  vessel_wake_v1: asset('vessel_wake_v1.png', { grid: { columns: 1, rows: 1 } }),
  roadside_props_v1: asset('roadside_props_v1.png', { grid: { columns: 4, rows: 2 } }),
  survivors_sheet_v1: asset('survivors_sheet_v1.png', { grid: { columns: 4, rows: 3 } }),
  // Preserve generated pixels; normalized UV cells support fractional pixel boundaries.
  specialists_sheet_v1: asset('specialists_sheet_v1.png', { grid: { columns: 5, rows: 3 }, fractionalCells: true }),
  specialists_sheet_v2: asset('specialists_sheet_v2.png', { grid: { columns: 5, rows: 2 }, fractionalCells: true }),
  zombie_bomber_sheet_v1: asset('zombie_bomber_sheet_v1.png', { sheet: { frames: 4, aspect: 0.75 } }),
  zombie_variants_v1: asset('zombie_variants_v1.png', { grid: { columns: 8, rows: 4 }, fractionalCells: true, minCellSize: 192 }),
  zombie_variants_v2: asset('zombie_variants_v2.png', { grid: { columns: 4, rows: 6 }, minCellSize: 192 }),
  zombie_variants_v3: asset('zombie_variants_v3.png', { grid: { columns: 4, rows: 6 }, minCellSize: 192 }),
  zombie_variants_v4: asset('zombie_variants_v4.png', { grid: { columns: 4, rows: 6 }, minCellSize: 192 })
};

// Replaced with a fresh client-side decoding key by the production build only.
const ASSET_CIPHER_KEY=null;
export { ASSET_MANIFEST,ASSET_CIPHER_KEY };
