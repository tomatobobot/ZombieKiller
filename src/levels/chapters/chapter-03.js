import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter3(builder, ch) {
  // 第 3 关 (480m)：GP1004 破冰桶阵坦克战（高血冰墙 + 连锁桶爆 + 双精英强攻）
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.15;

  // 20m~78m：高耐久冰墙封路 + 32m 瞬时突袭 + 油桶
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(1), z: 22, hp: builder.propHp(130), rewardType: 'units', rewardValue: 3 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(2), z: 22, hp: builder.propHp(150), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 22, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 4 }));
  builder.spawnSwarm(32, 12, ch.roadWidth, 'LittleEnemy', 1.25, 7);
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(1), z: 54, hp: 24 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(2), z: 56, hp: 24 }));
  builder.spawnSwarm(60, 14, ch.roadWidth, 'LittleEnemy', 1.35, 8);
  builder.spawnWaveRow(70, [x(0), x(3)], 'PanHuEnemy', 1.25);

  // 92m~165m：铲车与破冰解封装甲坦克 + 激光门
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 94, width: laneW, op: 'bulldozer', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 94, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(1), z: 126, hp: builder.propHp(220), rewardType: 'tank', rewardValue: 1 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(2), z: 126, hp: builder.propHp(240), rewardType: 'weapon', weaponId: 'Gatlin' }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(0), z: 126, width: laneW, hp: builder.propHp(220), rewardUnits: 4 }));
  builder.spawnSwarm(150, 15, ch.roadWidth, 'LittleEnemy', 1.48, 8);

  // 180m~260m：双油桶爆破 + 电磁震荡核心 + 四路狂暴 + 无人机补给 + 精英#1
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(0), z: 180, hp: 24 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'empBomb', x: x(2), z: 181, hp: 32 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(3), z: 182, hp: 24 }));
  builder.spawnWaveRow(188, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.35);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 218, width: laneW, op: 'drone', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 218, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 218, width: laneW, op: 'subUnit', value: 12, hasScrew: true, hitsPerStep: 4 }));
  builder.spawnMiniBoss(0, 248, 1.65);
  builder.spawnSwarm(252, 12, ch.roadWidth, 'LittleEnemy', 1.58, 7);

  // 285m~452m：紫电/冰爆桶 + 精英#2 + 激光重防线 + 狂暴空投
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(0), z: 286, hp: builder.propHp(235), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(2), z: 290, hp: builder.propHp(195), rewardType: 'units', rewardValue: 5 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 320, width: laneW, op: 'tank', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 320, width: laneW, op: 'shield', value: 3 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(1), z: 348, hp: 26 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(2), z: 350, hp: 26 }));
  builder.spawnSwarm(354, 17, ch.roadWidth, 'LittleEnemy', 1.75, 9);
  builder.spawnMiniBoss(x(2) * 0.5, 382, 1.85);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 404, width: laneW, op: 'damage', value: 45 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 404, width: laneW, op: 'addUnit', value: 6 }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 422, width: laneW, hp: builder.propHp(290), rewardUnits: 5 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'overdriveBox', x: x(2), z: 426, hp: builder.propHp(175) }));
  builder.spawnSwarm(436, 17, ch.roadWidth, 'LittleEnemy', 1.9, 8);
  builder.spawnWaveRow(448, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.65);

  builder.spawnBoss(ch);
}

export { populateChapter3 };
