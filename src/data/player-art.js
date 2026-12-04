// Source rectangles register the generated frames without resampling their original PNGs.
// Pixel coordinates start at the top left; muzzle points are normalized within each frame.
const weaponOrder = [
  'PuTongiNanAK','NengLiangNanNengLiangQiang','BingNanBingQiang','NengLiangNanHongQiang','NengLiangNanZiQiang',
  'Gatlin','RocketLauncher','PlasmaRailgun','TeslaArc','Flamethrower'
];
const registered = [
  {"key":"player_loadouts_a_v2","sourceSize":[1122,1402],"frameRects":[[32,31,260,260],[298,31,260,260],[567,31,260,260],[834,31,260,260]],"muzzleFrames":[[0.5365,0.0615],[0.5385,0.0654],[0.5423,0.0615],[0.5423,0.0615]]},
  {"key":"player_loadouts_a_v2","sourceSize":[1122,1402],"frameRects":[[32,299,260,260],[298,299,260,260],[567,299,260,260],[834,299,260,260]],"muzzleFrames":[[0.5462,0.0808],[0.5538,0.0808],[0.55,0.0808],[0.5538,0.0808]]},
  {"key":"player_loadouts_a_v2","sourceSize":[1122,1402],"frameRects":[[32,572,260,260],[298,572,260,260],[567,572,260,260],[834,572,260,260]],"muzzleFrames":[[0.55,0.0654],[0.5577,0.0654],[0.5481,0.0654],[0.5519,0.0692]]},
  {"key":"player_loadouts_a_v2","sourceSize":[1122,1402],"frameRects":[[32,840,260,260],[300,840,260,260],[567,840,260,260],[835,840,260,260]],"muzzleFrames":[[0.5462,0.0731],[0.5519,0.0769],[0.5538,0.0731],[0.5519,0.0769]]},
  {"key":"player_loadouts_a_v2","sourceSize":[1122,1402],"frameRects":[[32,1118,260,260],[299,1118,260,260],[567,1118,260,260],[834,1118,260,260]],"muzzleFrames":[[0.55,0.0538],[0.5519,0.0538],[0.55,0.0538],[0.5558,0.0538]]},
  {"key":"player_loadouts_b_v2","sourceSize":[1122,1402],"frameRects":[[28,1,260,260],[299,1,260,260],[566,1,260,260],[834,1,260,260]],"muzzleFrames":[[0.5788,0.1423],[0.5827,0.1346],[0.5769,0.1346],[0.5731,0.1385]]},
  {"key":"player_loadouts_b_v2","sourceSize":[1122,1402],"frameRects":[[24,272,260,260],[294,272,260,260],[562,272,260,260],[829,272,260,260]],"muzzleFrames":[[0.5942,0.1731],[0.6,0.1731],[0.5904,0.1731],[0.5923,0.1731]]},
  {"key":"player_loadouts_b_v2","sourceSize":[1122,1402],"frameRects":[[24,539,260,260],[295,539,260,260],[562,539,260,260],[829,539,260,260]],"muzzleFrames":[[0.6,0.1731],[0.6,0.1731],[0.5962,0.1692],[0.6,0.1692]]},
  {"key":"player_loadouts_b_v2","sourceSize":[1122,1402],"frameRects":[[24,797,260,260],[296,797,260,260],[562,797,260,260],[830,797,260,260]],"muzzleFrames":[[0.5965,0.1692],[0.5962,0.1731],[0.5904,0.1692],[0.5962,0.1654]]},
  {"key":"player_loadouts_b_v2","sourceSize":[1122,1402],"frameRects":[[26,1064,260,260],[298,1064,260,260],[564,1064,260,260],[831,1064,260,260]],"muzzleFrames":[[0.5904,0.1846],[0.5846,0.1846],[0.5865,0.1846],[0.5904,0.1846]]}
];
const PLAYER_LOADOUTS = Object.fromEntries(weaponOrder.map((id,index)=>[id,{
  ...registered[index],columns:4,rows:5,row:index%5,column:0,frames:4,
  muzzleScale:['Gatlin','RocketLauncher','NengLiangNanHongQiang'].includes(id)?.24:.18
}]));
const SUPPORT_ART = { drone:0, tank:1, bulldozer:2, skateboard:3 };
export { PLAYER_LOADOUTS, SUPPORT_ART };
