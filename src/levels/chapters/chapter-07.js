import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter7(builder, ch) {
  // 第 7 关 (620m)：GPToxic 生化禁区（电弧连锁 + 自爆毒尸 + 医疗磁铁 + 金块铲车/坦克）
  const x = (i) => builder.laneX(ch, i);
  const laneW = ch.roadWidth / ch.lanes - 0.15;

  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 26, hp: builder.propHp(110), rewardType: 'weapon', weaponId: 'TeslaArc' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(2), z: 26, hp: builder.propHp(105), rewardType: 'weapon', weaponId: 'BingNanBingQiang' }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 26, width: laneW, op: 'shield', value: 3 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'empBomb', x: x(1), z: 58, hp: 34 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(2), z: 60, hp: 25 }));
  builder.spawnSwarm(62, 15, ch.roadWidth, 'LittleEnemy', 1.5, 9);
  builder.spawnWaveRow(72, [x(0), x(3)], 'BomberEnemy', 1.45);

  // 95m~230m：铲车破冰与火箭筒/加特林获取
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 98, width: laneW, op: 'bulldozer', value: 1 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 98, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(1), z: 140, hp: builder.propHp(150), rewardType: 'tank', rewardValue: 1 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'iceWall', x: x(2), z: 140, hp: builder.propHp(150), rewardType: 'weapon', weaponId: 'RocketLauncher' }));
  builder.spawnSwarm(176, 16, ch.roadWidth, 'LittleEnemy', 1.7, 9);
  builder.spawnWaveRow(190, [x(0), x(3)], 'PanHuEnemy', 1.55);

  // 240m~400m：中途精英#1 -> 折半危门 -> 量子脉冲炮
  builder.spawnMiniBoss(0, 245, 1.85);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 292, width: laneW, op: 'divUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(2), z: 292, width: laneW, op: 'mulUnit', value: 2, moveAmp: 1.5, moveSpeed: 1.5 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'medKit', x: x(0), z: 312 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'magnetCore', x: x(3), z: 314 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 324, hp: builder.propHp(165), rewardType: 'weapon', weaponId: 'PlasmaRailgun' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: x(3), z: 332, hp: 28 }));
  builder.spawnSwarm(340, 18, ch.roadWidth, 'LittleEnemy', 1.9, 9);

  // 410m~580m：地刺与激光双门 + 空袭信标 + 极寒终战前哨
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(0), z: 408, width: laneW, hp: builder.propHp(240), rewardUnits: 6 }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(2), z: 408, width: laneW, hp: builder.propHp(240), rewardUnits: 6 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: x(1), z: 446, hp: 48 }));
  builder.spawnMiniBoss(x(3), 475, 2.0);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), z: 515, width: laneW, op: 'damage', value: 55 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(3), z: 515, width: laneW, op: 'shield', value: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'overdriveBox', x: x(2), z: 540, hp: builder.propHp(120) }));
  builder.spawnSwarm(552, 20, ch.roadWidth, 'LittleEnemy', 2.15, 10);
  builder.spawnWaveRow(568, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.9);

  builder.spawnBoss(ch);
}

export { populateChapter7 };
