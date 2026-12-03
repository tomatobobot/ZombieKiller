// URLs resolve from this module, so nested previews and subdirectory hosting work.
const asset = (file, metadata = {}) => ({
  url: new URL(`../../assets/${file}`, import.meta.url).href,
  ...metadata
});

const ASSET_MANIFEST = {
  zombie_boss: asset('zombie_boss.png', { aspect: 346 / 456 }),
  zombie_normal_sheet: asset('zombie_normal_sheet.png', { sheet: { frames: 4, aspect: 320 / 384 } }),
  zombie_brute_sheet: asset('zombie_brute_sheet.png', { sheet: { frames: 4, aspect: 360 / 400 } }),
  zombie_boss_sheet: asset('zombie_boss_sheet.png', { sheet: { frames: 4, aspect: 360 / 420 } }),
  prop_crate: asset('prop_crate.png', { aspect: 440 / 299 }),
  tank_support: asset('tank_support.png', { aspect: 414 / 512 }),
  sky_apocalypse: asset('sky_apocalypse.png', { aspect: 16 / 9 }),
  biome_horizons_v1: asset('biome_horizons_v1.png', { grid: { columns: 4, rows: 2 } }),
  roadside_props_v1: asset('roadside_props_v1.png', { grid: { columns: 4, rows: 2 } }),
  survivors_sheet_v1: asset('survivors_sheet_v1.png', { grid: { columns: 4, rows: 3 } }),
  // Preserve generated pixels; normalized UV cells support fractional pixel boundaries.
  specialists_sheet_v1: asset('specialists_sheet_v1.png', { grid: { columns: 5, rows: 3 }, fractionalCells: true }),
  zombie_bomber_sheet_v1: asset('zombie_bomber_sheet_v1.png', { sheet: { frames: 4, aspect: 0.75 } })
};

export { ASSET_MANIFEST };
