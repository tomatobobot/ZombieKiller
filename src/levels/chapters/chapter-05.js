import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter5(builder, ch) {
  // 第 5 关 (540m)：GPNeon 霓虹夜桥（烈焰火箭筒首秀 + 双精英拦截 + 冰爆/空袭协同）
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.15;

  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 24, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 24, width: laneW, op: 'addUnit', value: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'shieldPickup', x: x(1), z: 36, rewardValue: 3 }));
  builder.spawnSwarm(48, 12, ch.roadWidth, 'LittleEnemy', 1.25, 8);

  // 80m~150m：木门与能量步枪/冰枪 + 首轮混合尸潮
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'WoodenDoor', x: x(0), z: 80, width: laneW, hp: builder.propHp(110), rewardUnits: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 84, hp: builder.propHp(85), rewardType: 'weapon', weaponId: 'NengLiangNanNengLiangQiang' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(1), z: 108, hp: 25 }));
  builder.spawnSwarm(112, 14, ch.roadWidth, 'LittleEnemy', 1.4, 8);
  builder.spawnWaveRow(124, [x(1), x(3)], 'PanHuEnemy', 1.3);

  // 160m~235m：地狱喷火器 / 烈焰火箭筒 + 战斗无人机 + 巡逻锯齿 + 精英#1
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 162, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 162, width: laneW, op: 'drone', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 162, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 188, hp: builder.propHp(135), rewardType: 'weapon', weaponId: 'RocketLauncher' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 188, hp: builder.propHp(135), rewardType: 'weapon', weaponId: 'Flamethrower' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'sawBlade', x: 0, z: 206, hp: builder.propHp(160), moveAmp: 2.8, moveSpeed: 2.3 }));
  builder.spawnMiniBoss(0, 224, 1.55);
  builder.spawnSwarm(228, 12, ch.roadWidth, 'LittleEnemy', 1.55, 7);

  // 270m~370m：空袭轰炸群怪 + 激光防线
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: x(2), z: 268, hp: 42 }));
  builder.spawnSwarm(286, 18, ch.roadWidth, 'LittleEnemy', 1.65, 10);
  builder.spawnWaveRow(298, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.45);
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 334, width: laneW, hp: builder.propHp(220), rewardUnits: 5 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 362, width: laneW, op: 'shield', value: 3 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 362, width: laneW, op: 'damage', value: 45 }));

  // 395m~505m：精英#2 + 狂暴空投 + 霓虹终潮
  builder.spawnMiniBoss(x(1), 404, 1.75);
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'overdriveBox', x: x(2), z: 422, hp: builder.propHp(95) }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 452, width: laneW, op: 'divUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 452, width: laneW, op: 'mulUnit', value: 2 }));
  builder.spawnSwarm(478, 18, ch.roadWidth, 'LittleEnemy', 1.9, 9);
  builder.spawnWaveRow(492, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.65);

  builder.spawnBoss(ch);
}

export { populateChapter5 };
