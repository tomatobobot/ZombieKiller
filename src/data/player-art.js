const weaponOrder = [
  'PuTongiNanAK','NengLiangNanNengLiangQiang','BingNanBingQiang','NengLiangNanHongQiang','NengLiangNanZiQiang',
  'Gatlin','RocketLauncher','PlasmaRailgun','TeslaArc','Flamethrower'
];
const PLAYER_LOADOUTS = Object.fromEntries(weaponOrder.map((id,index)=>[id, {
  key:index<5?'player_loadouts_a_v1':'player_loadouts_b_v1',
  columns:4,rows:5,row:index%5,column:0,frames:4
}]));
const SUPPORT_ART = { drone:0, tank:1, bulldozer:2, skateboard:3 };
export { PLAYER_LOADOUTS, SUPPORT_ART };
