import { DoorEntity } from '../entities/door.js';
import { BuffGate } from '../entities/gate.js';

// Declarative authored layouts for chapters 1–8.
// Entries: ['g', laneOrX, z, op, value, extra?] | ['d', kind, laneOrX, z, hp, rewardUnits]
//        | ['p', kind, laneOrX, z, extra?] | ['s', z, count, typeId, hpScale, depth]
//        | ['r', z, lanesOrXs, typeId, hpScale] | ['m', laneOrX, z, hpScale]
// Positions: integer lane index uses laneX(ch, i), { x: val } uses literal world x, { lane: i, mul: k } uses laneX(ch, i) * k.
const AUTHORED = {
  1: { width: ch => ch.roadWidth / ch.lanes - 0.15, items: [
    ['g', 0, 18, 'subUnit', 8, { hasScrew: true, hitsPerStep: 4 }], ['g', 1, 18, 'subUnit', 5, { hasScrew: false }], ['g', 2, 18, 'addUnit', 2, { hasScrew: false }],
    ['s', 26, 10, 'LittleEnemy', 1.05, 7], ['r', 31, [1], 'PanHuEnemy', 1.0],
    ['d', 'WoodenDoor', 0, 52, 145, 3], ['p', 'weaponCrate', 1, 52, { hp: 155, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanNengLiangQiang' }],
    ['p', 'spike', 2, 54, { hp: 95, scaled: true }], ['d', 'WoodenDoor', 3, 52, 145, 3],
    ['p', 'oilBarrel', 1, 86, { hp: 24 }], ['p', 'oilBarrel', 2, 88, { hp: 24 }],
    ['s', 92, 14, 'LittleEnemy', 1.2, 8], ['r', 102, [0, 3], 'PanHuEnemy', 1.15],
    ['g', 0, 128, 'subUnit', 10, { hasScrew: true, hitsPerStep: 4 }], ['g', 2, 128, 'fireRate', 25, { hasScrew: false }],
    ['d', 'LaserDoor', 1, 162, 210, 4], ['p', 'weaponCrate', 2, 164, { hp: 190, scaled: true, rewardType: 'weapon', weaponId: 'BingNanBingQiang' }],
    ['g', 0, 168, 'divUnit', 2], ['g', 3, 168, 'damage', 30],
    ['p', 'shieldPickup', 2, 192, { rewardValue: 2 }], ['p', 'speedPad', 1, 196],
    ['m', { x: 0 }, 210, 1.45], ['s', 212, 10, 'LittleEnemy', 1.35, 7], ['r', 224, [0, 3], 'BomberEnemy', 1.15],
    ['p', 'cryoBarrel', 1, 256, { hp: 24 }], ['p', 'medKit', 0, 258],
    ['p', 'weaponCrate', 2, 262, { hp: 240, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }],
    ['s', 268, 15, 'LittleEnemy', 1.5, 9], ['r', 278, [0, 1, 2, 3], 'PanHuEnemy', 1.3],
    ['p', 'spike', 1, 310, { hp: 115, scaled: true }],
    ['g', 1, 320, 'mulUnit', 2, { moveAmp: 1.6, moveSpeed: 1.5 }], ['g', 3, 320, 'subUnit', 12, { hasScrew: true, hitsPerStep: 4 }],
    ['m', { lane: 0, mul: 0.5 }, 354, 1.65], ['p', 'overdriveBox', 3, 360, { hp: 165, scaled: true }], ['p', 'goldChest', 0, 374, { hp: 195, scaled: true }],
    ['d', 'LaserDoor', 1, 382, 235, 5], ['s', 396, 17, 'LittleEnemy', 1.68, 9], ['r', 410, [0, 1, 2, 3], 'PanHuEnemy', 1.48]
  ] },
  2: { width: ch => ch.roadWidth * 0.44, gateWidth: 2.3, items: [
    ['g', 0, 18, 'addUnit', 2], ['g', 1, 18, 'subUnit', 3, { hasScrew: true, hitsPerStep: 4, maxBonus: 2 }],
    ['s', 32, 11, 'LittleEnemy', 1.15, 7], ['r', 44, [1], 'PanHuEnemy', 1.05],
    ['p', 'weaponCrate', 0, 62, { hp: 170, scaled: true, rewardType: 'weapon', weaponId: 'BingNanBingQiang' }],
    ['d', 'WoodenDoor', 1, 62, 165, 4], ['p', 'spike', 0, 86, { hp: 95, scaled: true }],
    ['g', 0, 102, 'fireRate', 24], ['g', 1, 102, 'shield', 1],
    ['r', 124, [0, 1], 'PanHuEnemy', 1.25], ['s', 132, 13, 'LittleEnemy', 1.32, 8],
    ['p', 'weaponCrate', 0, 162, { hp: 210, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }],
    ['p', 'weaponCrate', 1, 162, { hp: 210, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }],
    ['g', 0, 192, 'subUnit', 6, { hasScrew: true, hitsPerStep: 4, maxBonus: 4 }], ['g', 1, 192, 'damage', 22],
    ['p', 'shieldPickup', { lane: 0, mul: 0.6 }, 208, { rewardValue: 2 }], ['p', 'magnetCore', { lane: 1, mul: 0.6 }, 212],
    ['m', { x: 0 }, 222, 1.55], ['s', 226, 12, 'LittleEnemy', 1.48, 8],
    ['p', 'sawBlade', { x: 0 }, 254, { hp: 150, scaled: true, moveAmp: 2.2, moveSpeed: 2.0 }],
    ['g', 0, 276, 'addUnit', 4], ['g', 1, 276, 'damage', 18],
    ['p', 'oilBarrel', { lane: 0, mul: 0.5 }, 308, { hp: 25 }], ['p', 'cryoBarrel', { lane: 1, mul: 0.5 }, 310, { hp: 25 }],
    ['s', 314, 16, 'LittleEnemy', 1.65, 9], ['r', 328, [0, 1], 'PanHuEnemy', 1.45],
    ['p', 'weaponCrate', 0, 356, { hp: 275, scaled: true, rewardType: 'weapon', weaponId: 'Gatlin' }],
    ['d', 'LaserDoor', 1, 356, 245, 5], ['m', { x: 0 }, 378, 1.72],
    ['g', 0, 400, 'addUnit', 6], ['g', 1, 400, 'fireRate', 24],
    ['p', 'airstrikeBeacon', { x: 0 }, 414, { hp: 42 }],
    ['s', 420, 16, 'LittleEnemy', 1.82, 8], ['r', 432, [0, { x: 0 }, 1], 'PanHuEnemy', 1.55]
  ] },
  3: { width: ch => ch.roadWidth / ch.lanes - 0.15, items: [
    ['p', 'iceWall', 1, 22, { hp: 130, scaled: true, rewardType: 'units', rewardValue: 3 }],
    ['p', 'iceWall', 2, 22, { hp: 150, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }],
    ['g', 0, 22, 'subUnit', 8, { hasScrew: true, hitsPerStep: 4 }], ['s', 32, 12, 'LittleEnemy', 1.25, 7],
    ['p', 'oilBarrel', 1, 54, { hp: 24 }], ['p', 'oilBarrel', 2, 56, { hp: 24 }],
    ['s', 60, 14, 'LittleEnemy', 1.35, 8], ['r', 70, [0, 3], 'PanHuEnemy', 1.25],
    ['g', 0, 94, 'bulldozer', 1], ['g', 3, 94, 'subUnit', 10, { hasScrew: true, hitsPerStep: 4 }],
    ['p', 'iceWall', 1, 126, { hp: 220, scaled: true, rewardType: 'tank', rewardValue: 1 }],
    ['p', 'iceWall', 2, 126, { hp: 240, scaled: true, rewardType: 'weapon', weaponId: 'Gatlin' }],
    ['d', 'LaserDoor', 0, 126, 220, 4], ['s', 150, 15, 'LittleEnemy', 1.48, 8],
    ['p', 'oilBarrel', 0, 180, { hp: 24 }], ['p', 'empBomb', 2, 181, { hp: 32 }], ['p', 'oilBarrel', 3, 182, { hp: 24 }],
    ['r', 188, [0, 1, 2, 3], 'PanHuEnemy', 1.35],
    ['g', 0, 218, 'drone', 1], ['g', 1, 218, 'mulUnit', 2], ['g', 2, 218, 'subUnit', 12, { hasScrew: true, hitsPerStep: 4 }],
    ['m', { x: 0 }, 248, 1.65], ['s', 252, 12, 'LittleEnemy', 1.58, 7],
    ['p', 'weaponCrate', 0, 286, { hp: 235, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }],
    ['p', 'iceWall', 2, 290, { hp: 195, scaled: true, rewardType: 'units', rewardValue: 5 }],
    ['g', 1, 320, 'tank', 1], ['g', 3, 320, 'shield', 3],
    ['p', 'cryoBarrel', 1, 348, { hp: 26 }], ['p', 'oilBarrel', 2, 350, { hp: 26 }],
    ['s', 354, 17, 'LittleEnemy', 1.75, 9], ['m', { lane: 2, mul: 0.5 }, 382, 1.85],
    ['g', 0, 404, 'damage', 45], ['g', 3, 404, 'addUnit', 6],
    ['d', 'LaserDoor', 1, 422, 290, 5], ['p', 'overdriveBox', 2, 426, { hp: 175, scaled: true }],
    ['s', 436, 17, 'LittleEnemy', 1.9, 8], ['r', 448, [0, 1, 2, 3], 'PanHuEnemy', 1.65]
  ] },
  4: { width: ch => ch.roadWidth / ch.lanes - 0.18, items: [
    ['p', 'roadBullet', 0, 18, { rewardValue: 14 }], ['p', 'roadBullet', 2, 22, { rewardValue: 14 }],
    ['s', 28, 10, 'LittleEnemy', 1.3, 6],
    ['g', 1, 42, 'addUnit', 4], ['g', 2, 42, 'subUnit', 9, { hasScrew: true, hitsPerStep: 4 }],
    ['p', 'spike', 0, 58, { hp: 105, scaled: true }], ['p', 'spike', 2, 58, { hp: 105, scaled: true }],
    ['p', 'weaponCrate', 1, 64, { hp: 200, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }],
    ['s', 80, 14, 'LittleEnemy', 1.45, 8], ['r', 88, [0, 2], 'PanHuEnemy', 1.3],
    ['p', 'jumpRamp', 0, 108], ['p', 'jumpRamp', 1, 108], ['p', 'jumpRamp', 2, 108],
    ['d', 'LaserDoor', 1, 128, 280, 3],
    ['g', 1, 134, 'mulUnit', 2, { y: 2.3 }], ['g', 0, 134, 'weapon', undefined, { y: 2.3, weaponId: 'Gatlin' }],
    ['p', 'rewardBubble', 2, 146, { y: 2.2, hp: 55, scaled: true, rewardType: 'fireRate', rewardValue: 30 }],
    ['p', 'speedPad', 1, 170], ['p', 'spike', 0, 176, { hp: 120, scaled: true }],
    ['p', 'weaponCrate', 2, 184, { hp: 175, scaled: true, rewardType: 'weapon', weaponId: 'TeslaArc' }],
    ['p', 'oilBarrel', 0, 192, { hp: 24 }], ['p', 'medKit', 1, 194],
    ['s', 198, 15, 'LittleEnemy', 1.6, 8], ['r', 206, [0, 2], 'BomberEnemy', 1.3],
    ['g', 0, 228, 'subUnit', 11, { hasScrew: true, hitsPerStep: 4 }], ['g', 1, 228, 'damage', 42], ['g', 2, 228, 'addUnit', 5],
    ['m', { x: 0 }, 260, 1.7], ['r', 265, [0, 2], 'PanHuEnemy', 1.45],
    ['p', 'roadBullet', 1, 294, { rewardValue: 20 }],
    ['p', 'jumpRamp', 0, 312], ['p', 'jumpRamp', 1, 312], ['p', 'jumpRamp', 2, 312],
    ['d', 'LaserDoor', 0, 332, 300, 4],
    ['g', 1, 338, 'tank', 1, { y: 2.3 }], ['g', 2, 338, 'damage', 45, { y: 2.3 }],
    ['p', 'spike', 0, 382, { hp: 135, scaled: true }], ['p', 'spike', 2, 382, { hp: 135, scaled: true }],
    ['m', { x: 0 }, 396, 1.85], ['s', 406, 17, 'LittleEnemy', 1.85, 9],
    ['g', 0, 432, 'divUnit', 2], ['g', 1, 432, 'mulUnit', 2], ['g', 2, 432, 'fireRate', 40],
    ['p', 'airstrikeBeacon', 0, 460, { hp: 42 }], ['p', 'oilBarrel', 1, 462, { hp: 25 }],
    ['s', 466, 17, 'LittleEnemy', 2.0, 8], ['r', 480, [0, 1, 2], 'PanHuEnemy', 1.75]
  ] },
  5: { width: ch => ch.roadWidth / ch.lanes - 0.15, items: [
    ['g', 0, 24, 'subUnit', 8, { hasScrew: true, hitsPerStep: 2 }], ['g', 2, 24, 'addUnit', 4],
    ['p', 'shieldPickup', 1, 36, { rewardValue: 3 }], ['s', 48, 12, 'LittleEnemy', 1.25, 8],
    ['d', 'WoodenDoor', 0, 80, 110, 4], ['p', 'weaponCrate', 2, 84, { hp: 85, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanNengLiangQiang' }],
    ['p', 'cryoBarrel', 1, 108, { hp: 25 }], ['s', 112, 14, 'LittleEnemy', 1.4, 8], ['r', 124, [1, 3], 'PanHuEnemy', 1.3],
    ['g', 0, 162, 'mulUnit', 2], ['g', 2, 162, 'drone', 1], ['g', 3, 162, 'subUnit', 10, { hasScrew: true, hitsPerStep: 2 }],
    ['p', 'weaponCrate', 1, 188, { hp: 135, scaled: true, rewardType: 'weapon', weaponId: 'RocketLauncher' }],
    ['p', 'weaponCrate', 2, 188, { hp: 135, scaled: true, rewardType: 'weapon', weaponId: 'Flamethrower' }],
    ['p', 'sawBlade', { x: 0 }, 206, { hp: 160, scaled: true, moveAmp: 2.8, moveSpeed: 2.3 }],
    ['m', { x: 0 }, 224, 1.55], ['s', 228, 12, 'LittleEnemy', 1.55, 7],
    ['p', 'airstrikeBeacon', 2, 268, { hp: 42 }], ['s', 286, 18, 'LittleEnemy', 1.65, 10], ['r', 298, [0, 1, 2, 3], 'PanHuEnemy', 1.45],
    ['d', 'LaserDoor', 1, 334, 220, 5], ['g', 0, 362, 'shield', 3], ['g', 3, 362, 'damage', 45],
    ['m', 1, 404, 1.75], ['p', 'overdriveBox', 2, 422, { hp: 95, scaled: true }],
    ['g', 0, 452, 'divUnit', 2], ['g', 2, 452, 'mulUnit', 2],
    ['s', 478, 18, 'LittleEnemy', 1.9, 9], ['r', 492, [0, 1, 2, 3], 'PanHuEnemy', 1.65]
  ] },
  6: { width: ch => ch.roadWidth / ch.lanes - 0.16, items: [
    ['g', 0, 24, 'addUnit', 5], ['g', 2, 24, 'subUnit', 8, { hasScrew: true, hitsPerStep: 2, maxBonus: 8 }],
    ['p', 'oilBarrel', 1, 48, { hp: 22 }], ['s', 50, 14, 'LittleEnemy', 1.4, 8],
    ['p', 'weaponCrate', 0, 86, { hp: 115, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }],
    ['p', 'weaponCrate', 2, 86, { hp: 115, scaled: true, rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }],
    ['d', 'LaserDoor', 1, 122, 190, 5], ['p', 'oilBarrel', 0, 150, { hp: 24 }], ['p', 'oilBarrel', 2, 152, { hp: 24 }],
    ['r', 156, [0, 1, 2], 'PanHuEnemy', 1.45],
    ['g', 0, 198, 'mulUnit', 2], ['g', 2, 198, 'drone', 1],
    ['p', 'weaponCrate', 2, 214, { hp: 155, scaled: true, rewardType: 'weapon', weaponId: 'PlasmaRailgun' }],
    ['p', 'shieldPickup', 0, 228, { rewardValue: 3 }], ['p', 'empBomb', 1, 236, { hp: 36 }],
    ['m', { x: 0 }, 252, 1.7], ['s', 256, 15, 'LittleEnemy', 1.65, 8], ['r', 266, [0, 2], 'BomberEnemy', 1.5],
    ['p', 'goldChest', 1, 278, { hp: 220, scaled: true }],
    ['g', 0, 296, 'tank', 1], ['g', 2, 296, 'subUnit', 10, { hasScrew: true, hitsPerStep: 2, maxBonus: 12 }],
    ['p', 'cryoBarrel', 1, 338, { hp: 26 }], ['p', 'airstrikeBeacon', 2, 344, { hp: 45 }],
    ['s', 360, 18, 'LittleEnemy', 1.85, 10], ['m', 0, 420, 1.85], ['m', 2, 426, 1.85],
    ['g', 0, 468, 'fireRate', 45], ['g', 1, 468, 'divUnit', 2], ['g', 2, 468, 'mulUnit', 2],
    ['p', 'overdriveBox', 2, 492, { hp: 110, scaled: true }],
    ['s', 512, 18, 'LittleEnemy', 2.05, 9], ['r', 528, [0, 1, 2], 'PanHuEnemy', 1.8]
  ] },
  7: { width: ch => ch.roadWidth / ch.lanes - 0.15, items: [
    ['p', 'weaponCrate', 1, 26, { hp: 110, scaled: true, rewardType: 'weapon', weaponId: 'TeslaArc' }],
    ['p', 'weaponCrate', 2, 26, { hp: 105, scaled: true, rewardType: 'weapon', weaponId: 'BingNanBingQiang' }],
    ['g', 0, 26, 'shield', 3], ['p', 'empBomb', 1, 58, { hp: 34 }], ['p', 'cryoBarrel', 2, 60, { hp: 25 }],
    ['s', 62, 15, 'LittleEnemy', 1.5, 9], ['r', 72, [0, 3], 'BomberEnemy', 1.45],
    ['g', 0, 98, 'bulldozer', 1], ['g', 3, 98, 'subUnit', 10, { hasScrew: true, hitsPerStep: 2 }],
    ['p', 'iceWall', 1, 140, { hp: 150, scaled: true, rewardType: 'tank', rewardValue: 1 }],
    ['p', 'iceWall', 2, 140, { hp: 150, scaled: true, rewardType: 'weapon', weaponId: 'RocketLauncher' }],
    ['s', 176, 16, 'LittleEnemy', 1.7, 9], ['r', 190, [0, 3], 'PanHuEnemy', 1.55],
    ['m', { x: 0 }, 245, 1.85], ['g', 0, 292, 'divUnit', 2], ['g', 2, 292, 'mulUnit', 2, { moveAmp: 1.5, moveSpeed: 1.5 }],
    ['p', 'medKit', 0, 312], ['p', 'magnetCore', 3, 314],
    ['p', 'weaponCrate', 1, 324, { hp: 165, scaled: true, rewardType: 'weapon', weaponId: 'PlasmaRailgun' }],
    ['p', 'cryoBarrel', 3, 332, { hp: 28 }], ['s', 340, 18, 'LittleEnemy', 1.9, 9],
    ['d', 'LaserDoor', 0, 408, 240, 6], ['d', 'LaserDoor', 2, 408, 240, 6],
    ['p', 'airstrikeBeacon', 1, 446, { hp: 48 }], ['m', 3, 475, 2.0],
    ['g', 0, 515, 'damage', 55], ['g', 3, 515, 'shield', 4], ['p', 'overdriveBox', 2, 540, { hp: 120, scaled: true }],
    ['s', 552, 20, 'LittleEnemy', 2.15, 10], ['r', 568, [0, 1, 2, 3], 'PanHuEnemy', 1.9]
  ] },
  8: { width: ch => ch.roadWidth / ch.lanes - 0.15, items: [
    ['g', 0, 24, 'addUnit', 5], ['g', 2, 24, 'shield', 3], ['g', 3, 24, 'subUnit', 10, { hasScrew: true, hitsPerStep: 2 }],
    ['p', 'weaponCrate', 1, 46, { hp: 100, scaled: true, rewardType: 'weapon', weaponId: 'Gatlin' }],
    ['s', 60, 16, 'LittleEnemy', 1.6, 8],
    ['d', 'LaserDoor', 0, 112, 210, 5], ['d', 'LaserDoor', 3, 112, 210, 5],
    ['p', 'weaponCrate', 1, 146, { hp: 160, scaled: true, rewardType: 'weapon', weaponId: 'RocketLauncher' }],
    ['p', 'weaponCrate', 2, 146, { hp: 160, scaled: true, rewardType: 'weapon', weaponId: 'PlasmaRailgun' }],
    ['p', 'cryoBarrel', 0, 185, { hp: 28 }], ['p', 'oilBarrel', 3, 185, { hp: 28 }],
    ['m', { x: 0 }, 210, 2.0], ['s', 215, 16, 'LittleEnemy', 1.85, 8],
    ['g', 0, 274, 'tank', 1], ['g', 1, 274, 'mulUnit', 2], ['g', 2, 274, 'drone', 1], ['g', 3, 274, 'divUnit', 2],
    ['p', 'speedPad', 1, 298], ['p', 'sawBlade', { x: 0 }, 304, { hp: 195, scaled: true, moveAmp: 3.1, moveSpeed: 2.3 }],
    ['p', 'airstrikeBeacon', 2, 312, { hp: 45 }], ['s', 330, 20, 'LittleEnemy', 2.0, 10],
    ['g', 0, 378, 'bulldozer', 1], ['g', 2, 378, 'shield', 4],
    ['m', 1, 425, 2.15], ['m', 2, 430, 2.15],
    ['p', 'spike', 0, 482, { hp: 140, scaled: true }], ['p', 'spike', 3, 482, { hp: 140, scaled: true }],
    ['g', 1, 525, 'mulUnit', 2], ['g', 2, 525, 'damage', 60],
    ['p', 'overdriveBox', 1, 560, { hp: 130, scaled: true }], ['p', 'airstrikeBeacon', 2, 572, { hp: 45 }],
    ['s', 592, 22, 'LittleEnemy', 2.35, 11], ['r', 615, [0, 1, 2, 3], 'PanHuEnemy', 2.1]
  ] }
};

function resolveX(builder, ch, pos) {
  if (typeof pos === 'number') return builder.laneX(ch, pos);
  return 'x' in pos ? pos.x : builder.laneX(ch, pos.lane) * pos.mul;
}

function populateAuthoredChapter(builder, ch) {
  const spec = AUTHORED[ch.id];
  if (!spec) return false;
  const width = spec.width(ch), gateWidth = spec.gateWidth ?? width, scene = builder.game.scene;
  const tutorial=ch.id===1 && builder.game.activeDiff.id==='normal';
  for (const entry of spec.items) {
    const tag = entry[0];
    if (tag === 'g') {
      const [, pos, z, op, value, extra] = entry;
      const cfg = { x: resolveX(builder, ch, pos), z, width:gateWidth, op, ...(value !== undefined ? { value } : {}), ...extra };
      if(tutorial && z===18 && op==='subUnit') cfg.value=pos===0?3:2;
      builder.game.gates.push(new BuffGate(scene, cfg));
    } else if (tag === 'd') {
      const [, kind, pos, z, hp, rewardUnits] = entry;
      builder.game.doors.push(new DoorEntity(scene, { kind, x: resolveX(builder, ch, pos), z, width, hp: builder.propHp(hp), rewardUnits }));
    } else if (tag === 'p') {
      const [, kind, pos, z, extra] = entry;
      const cfg = { kind, x: resolveX(builder, ch, pos), z, ...extra };
      if (cfg.scaled) { cfg.hp = builder.propHp(cfg.hp); delete cfg.scaled; }
      builder.addProp(cfg);
    } else if (tag === 's') {
      const [,z,count,type,hpScale,depth]=entry;
      builder.spawnSwarm(z,tutorial && z<105?Math.ceil(count*.5):count,ch.roadWidth,type,hpScale,depth);
    } else if (tag === 'r') {
      builder.spawnWaveRow(entry[1], entry[2].map(p => resolveX(builder, ch, p)), entry[3], entry[4]);
    } else if (tag === 'm') {
      builder.spawnMiniBoss(resolveX(builder, ch, entry[1]), entry[2], entry[3]);
    }
  }
  builder.spawnBoss(ch);
  return true;
}

function authoredEnemyTypes(id) {
  const spec=AUTHORED[id];
  if(!spec) return null;
  const types=new Set();
  for(const entry of spec.items) {
    if(entry[0]==='r' || entry[0]==='s') types.add(entry[3]);
    if(entry[0]==='m') types.add('PanHuEnemy');
  }
  return types;
}

export { populateAuthoredChapter,authoredEnemyTypes };
