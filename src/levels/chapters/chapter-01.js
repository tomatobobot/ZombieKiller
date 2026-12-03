import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter1(builder, ch) {
  // 第 1 关 (440m)：GPFourRoad 四路大桥（开局2.5秒迎敌 + 高压螺丝门 + 击破解锁武器 + 双精英伏击）
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.15;

  // 18m~42m：高压起手门抉择 + 瞬时疾行突袭（开局 2.5 秒交火）
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 18, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 4 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 18, width: laneW, op: 'subUnit', value: 5, hasScrew: false }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 18, width: laneW, op: 'addUnit', value: 2, hasScrew: false }));
  builder.spawnSwarm(26, 10, ch.roadWidth, 'LittleEnemy', 1.05, 7);
  builder.spawnWaveRow(31, [x(1)], 'PanHuEnemy', 1.0);

  // 52m~108m：击破解锁能量步枪（木门与地刺掩护）+ 油桶爆破高密度尸潮
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'WoodenDoor', x: x(0), z: 52, width: laneW, hp: builder.propHp(145), rewardUnits: 3 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 52, hp: builder.propHp(155), rewardType: 'weapon', weaponId: 'NengLiangNanNengLiangQiang' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(2), z: 54, hp: builder.propHp(95) }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'WoodenDoor', x: x(3), z: 52, width: laneW, hp: builder.propHp(145), rewardUnits: 3 }));

  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(1), z: 86, hp: 24 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(2), z: 88, hp: 24 }));
  builder.spawnSwarm(92, 14, ch.roadWidth, 'LittleEnemy', 1.2, 8);
  builder.spawnWaveRow(102, [x(0), x(3)], 'PanHuEnemy', 1.15);

  // 128m~186m：-10 螺丝攻坚门 vs +25% 射速 + 激光封锁 + 极寒冰枪 + 折半陷阱
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 128, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 4 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 128, width: laneW, op: 'fireRate', value: 25, hasScrew: false }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 162, width: laneW, hp: builder.propHp(210), rewardUnits: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 164, hp: builder.propHp(190), rewardType: 'weapon', weaponId: 'BingNanBingQiang' }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 168, width: laneW, op: 'divUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 168, width: laneW, op: 'damage', value: 30 }));

  // 210m~284m：精英#1 双重伏击 + 护盾拾取 + 极速加速带 + 医疗增援 + 爆破毒尸群
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'shieldPickup', x: x(2), z: 192, rewardValue: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'speedPad', x: x(1), z: 196 }));
  builder.spawnMiniBoss(0, 210, 1.45);
  builder.spawnSwarm(212, 10, ch.roadWidth, 'LittleEnemy', 1.35, 7);
  builder.spawnWaveRow(224, [x(0), x(3)], 'BomberEnemy', 1.15);

  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(1), z: 256, hp: 24 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'medKit', x: x(0), z: 258 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 262, hp: builder.propHp(240), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
  builder.spawnSwarm(268, 15, ch.roadWidth, 'LittleEnemy', 1.5, 9);
  builder.spawnWaveRow(278, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.3);

  // 315m~415m：地刺掩护下的移动倍增门 + 精英#2 + 黄金宝箱 + 狂暴空投 + 决战重甲潮
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(1), z: 310, hp: builder.propHp(115) }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 320, width: laneW, op: 'mulUnit', value: 2, moveAmp: 1.6, moveSpeed: 1.5 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 320, width: laneW, op: 'subUnit', value: 12, hasScrew: true, hitsPerStep: 4 }));
  builder.spawnMiniBoss(x(0) * 0.5, 354, 1.65);
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'overdriveBox', x: x(3), z: 360, hp: builder.propHp(165) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'goldChest', x: x(0), z: 374, hp: builder.propHp(195) }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 382, width: laneW, hp: builder.propHp(235), rewardUnits: 5 }));
  builder.spawnSwarm(396, 17, ch.roadWidth, 'LittleEnemy', 1.68, 9);
  builder.spawnWaveRow(410, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.48);

  builder.spawnBoss(ch);
}

export { populateChapter1 };
