import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter4(builder, ch) {
  // 第 4 关 (520m)：GP2003 滑翔突围冲刺 (高速滑板 + 地刺突袭 + 两段飞跃 + 双精英决战)
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.18;

  // 18m~88m：瞬时弹药包 + 地刺阵 + 28m 快攻突袭 + 击破紫电穿刺
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'roadBullet', x: x(0), z: 18, rewardValue: 14 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'roadBullet', x: x(2), z: 22, rewardValue: 14 }));
  builder.spawnSwarm(28, 10, ch.roadWidth, 'LittleEnemy', 1.3, 6);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 42, width: laneW, op: 'addUnit', value: 4 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 42, width: laneW, op: 'subUnit', value: 9, hasScrew: true, hitsPerStep: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(0), z: 58, hp: builder.propHp(105) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(2), z: 58, hp: builder.propHp(105) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 64, hp: builder.propHp(200), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
  builder.spawnSwarm(80, 14, ch.roadWidth, 'LittleEnemy', 1.45, 8);
  builder.spawnWaveRow(88, [x(0), x(2)], 'PanHuEnemy', 1.3);

  // 108m~152m：第一段滑翔跳台 + 空中门 (y = 2.3) + 地面激光防线
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(0), z: 108 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(1), z: 108 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(2), z: 108 }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 128, width: laneW, hp: builder.propHp(280), rewardUnits: 3 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), y: 2.3, z: 134, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), y: 2.3, z: 134, width: laneW, op: 'weapon', weaponId: 'Gatlin' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'rewardBubble', x: x(2), y: 2.2, z: 146, hp: builder.propHp(55), rewardType: 'fireRate', rewardValue: 30 }));

  // 176m~265m：加速带 + 雷霆电弧枪 + 医疗增援 + 螺丝负门 + 精英#1
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'speedPad', x: x(1), z: 170 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(0), z: 176, hp: builder.propHp(120) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 184, hp: builder.propHp(175), rewardType: 'weapon', weaponId: 'TeslaArc' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(0), z: 192, hp: 24 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'medKit', x: x(1), z: 194 }));
  builder.spawnSwarm(198, 15, ch.roadWidth, 'LittleEnemy', 1.6, 8);
  builder.spawnWaveRow(206, [x(0), x(2)], 'BomberEnemy', 1.3);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 228, width: laneW, op: 'subUnit', value: 11, hasScrew: true, hitsPerStep: 4 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 228, width: laneW, op: 'damage', value: 42 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 228, width: laneW, op: 'addUnit', value: 5 }));
  builder.spawnMiniBoss(0, 260, 1.7);
  builder.spawnWaveRow(265, [x(0), x(2)], 'PanHuEnemy', 1.45);

  // 296m~356m：第二段飞跃跳台 + 空中坦克/倍增补给
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'roadBullet', x: x(1), z: 294, rewardValue: 20 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(0), z: 312 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(1), z: 312 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(2), z: 312 }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(0), z: 332, width: laneW, hp: builder.propHp(300), rewardUnits: 4 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), y: 2.3, z: 338, width: laneW, op: 'tank', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), y: 2.3, z: 338, width: laneW, op: 'damage', value: 45 }));

  // 380m~486m：精英#2 + 地刺 + 狂潮长廊
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(0), z: 382, hp: builder.propHp(135) }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(2), z: 382, hp: builder.propHp(135) }));
  builder.spawnMiniBoss(0, 396, 1.85);
  builder.spawnSwarm(406, 17, ch.roadWidth, 'LittleEnemy', 1.85, 9);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 432, width: laneW, op: 'divUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), z: 432, width: laneW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 432, width: laneW, op: 'fireRate', value: 40 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: x(0), z: 460, hp: 42 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: x(1), z: 462, hp: 25 }));
  builder.spawnSwarm(466, 17, ch.roadWidth, 'LittleEnemy', 2.0, 8);
  builder.spawnWaveRow(480, [x(0), x(1), x(2)], 'PanHuEnemy', 1.75);

  builder.spawnBoss(ch);
}

export { populateChapter4 };
