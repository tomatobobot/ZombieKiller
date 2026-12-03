import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter8(builder, ch) {
  // 第 8 关 (680m)：GPFinal 末日终战（全武器全道具集结 + 三精英连战 + 极限末日尸王）
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.15;

  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 24, width: laneW, op: 'addUnit', value: 5 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 24, width: laneW, op: 'shield', value: 3 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 24, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 46, hp: builder.propHp(100), rewardType: 'weapon', weaponId: 'Gatlin' }));
  builder.spawnSwarm(60, 16, ch.roadWidth, 'LittleEnemy', 1.6, 8);

  // 110m~230m：激光双门 + 火箭筒 vs 量子脉冲炮 + 精英#1
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(0), z: 112, width: laneW, hp: builder.propHp(210), rewardUnits: 5 }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(3), z: 112, width: laneW, hp: builder.propHp(210), rewardUnits: 5 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 146, hp: builder.propHp(160), rewardType: 'weapon', weaponId: 'RocketLauncher' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 146, hp: builder.propHp(160), rewardType: 'weapon', weaponId: 'PlasmaRailgun' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(0), z: 185, hp: 28 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(3), z: 185, hp: 28 }));
  builder.spawnMiniBoss(0, 210, 2.0);
  builder.spawnSwarm(215, 16, ch.roadWidth, 'LittleEnemy', 1.85, 8);

  // 270m~440m：双门倍增 + 无人机/坦克/铲车 + 巡逻锯齿 + 加速带 + 精英#2
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 274, width: laneW, op: 'tank', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 274, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 274, width: laneW, op: 'drone', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 274, width: laneW, op: 'divUnit', value: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'speedPad', x: x(1), z: 298 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'sawBlade', x: 0, z: 304, hp: builder.propHp(195), moveAmp: 3.1, moveSpeed: 2.3 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: x(2), z: 312, hp: 45 }));
  builder.spawnSwarm(330, 20, ch.roadWidth, 'LittleEnemy', 2.0, 10);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 378, width: laneW, op: 'bulldozer', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 378, width: laneW, op: 'shield', value: 4 }));
  builder.spawnMiniBoss(x(1), 425, 2.15);
  builder.spawnMiniBoss(x(2), 430, 2.15);

  // 480m~645m：末日决战长廊（地刺 + 狂暴空投 + 高压尸海）
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(0), z: 482, hp: builder.propHp(140) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(3), z: 482, hp: builder.propHp(140) }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 525, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 525, width: laneW, op: 'damage', value: 60 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'overdriveBox', x: x(1), z: 560, hp: builder.propHp(130) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: x(2), z: 572, hp: 45 }));
  builder.spawnSwarm(592, 22, ch.roadWidth, 'LittleEnemy', 2.35, 11);
  builder.spawnWaveRow(615, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 2.1);

  builder.spawnBoss(ch);
}

export { populateChapter8 };
