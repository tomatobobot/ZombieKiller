import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter6(builder, ch) {
  // 第 6 关 (580m)：GPLava 熔岩铁桥（连锁油桶爆炸 + 量子脉冲炮首秀 + 高密度重甲狂尸）
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.16;

  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 24, width: laneW, op: 'addUnit', value: 5 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 24, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(1), z: 48, hp: 22 }));
  builder.spawnSwarm(50, 14, ch.roadWidth, 'LittleEnemy', 1.4, 8);

  // 85m~175m：紫电穿刺 / 赤炎重炮抉择 + 连锁爆破阵
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(0), z: 86, hp: builder.propHp(115), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 86, hp: builder.propHp(115), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 122, width: laneW, hp: builder.propHp(190), rewardUnits: 5 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(0), z: 150, hp: 24 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(2), z: 152, hp: 24 }));
  builder.spawnWaveRow(156, [x(0), x(1), x(2)], 'PanHuEnemy', 1.45);

  // 200m~315m：量子脉冲炮 + 战斗无人机 + 电磁震荡 + 黄金宝箱 + 精英#1 + 装甲坦克支援
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 198, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 198, width: laneW, op: 'drone', value: 1 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 214, hp: builder.propHp(155), rewardType: 'weapon', weaponId: 'PlasmaRailgun' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'shieldPickup', x: x(0), z: 228, rewardValue: 3 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'empBomb', x: x(1), z: 236, hp: 36 }));
  builder.spawnMiniBoss(0, 252, 1.7);
  builder.spawnSwarm(256, 15, ch.roadWidth, 'LittleEnemy', 1.65, 8);
  builder.spawnWaveRow(266, [x(0), x(2)], 'BomberEnemy', 1.5);
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'goldChest', x: x(1), z: 278, hp: builder.propHp(220) }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 296, width: laneW, op: 'tank', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 296, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));

  // 335m~545m：空袭+冰冻连携清场 -> 双精英守桥 -> 熔岩 BOSS
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(1), z: 338, hp: 26 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: x(2), z: 344, hp: 45 }));
  builder.spawnSwarm(360, 18, ch.roadWidth, 'LittleEnemy', 1.85, 10);
  builder.spawnMiniBoss(x(0), 420, 1.85);
  builder.spawnMiniBoss(x(2), 426, 1.85);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 468, width: laneW, op: 'fireRate', value: 45 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 468, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'overdriveBox', x: x(2), z: 492, hp: builder.propHp(110) }));
  builder.spawnSwarm(512, 18, ch.roadWidth, 'LittleEnemy', 2.05, 9);
  builder.spawnWaveRow(528, [x(0), x(1), x(2)], 'PanHuEnemy', 1.8);

  builder.spawnBoss(ch);
}

export { populateChapter6 };
