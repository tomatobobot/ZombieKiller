import { DoorEntity } from '../../entities/door.js';
import { BuffGate } from '../../entities/gate.js';
import { BreakableProp } from '../../entities/prop.js';

function populateChapter2(builder, ch) {
  // 第 2 关 (460m)：GP2000 双门肉鸽冲锋（高风险折半门 vs 极速双线压迫）
  const leftX = builder.laneX(ch, 0);
  const rightX = builder.laneX(ch, 1);
  const gateW = ch.roadWidth * 0.44;

  // 18m~95m：开局急袭与击破武器抉择
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: leftX, z: 18, width: gateW, op: 'addUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: rightX, z: 18, width: gateW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 4 }));
  builder.spawnSwarm(28, 11, ch.roadWidth, 'LittleEnemy', 1.15, 7);
  builder.spawnWaveRow(35, [rightX], 'PanHuEnemy', 1.05);

  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: leftX, z: 62, hp: builder.propHp(170), rewardType: 'weapon', weaponId: 'BingNanBingQiang' }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'WoodenDoor', x: rightX, z: 62, width: gateW, hp: builder.propHp(165), rewardUnits: 4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: leftX, z: 86, hp: builder.propHp(95) }));

  // 102m~200m：射速 vs 倍增 + 双重甲 + 赤炎/紫电武器箱
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: leftX, z: 102, width: gateW, op: 'fireRate', value: 30 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: rightX, z: 102, width: gateW, op: 'divUnit', value: 2 }));
  builder.spawnWaveRow(124, [leftX, rightX], 'PanHuEnemy', 1.25);
  builder.spawnSwarm(132, 13, ch.roadWidth, 'LittleEnemy', 1.32, 8);

  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: leftX, z: 162, hp: builder.propHp(210), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: rightX, z: 162, hp: builder.propHp(210), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: leftX, z: 192, width: gateW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 4 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: rightX, z: 192, width: gateW, op: 'damage', value: 38 }));

  // 220m~350m：精英#1 + 战地磁铁 + 巡逻锯齿机关 + 折半门 + 油桶/冰爆桶清场
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'shieldPickup', x: leftX * 0.6, z: 208, rewardValue: 2 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'magnetCore', x: rightX * 0.6, z: 212 }));
  builder.spawnMiniBoss(0, 222, 1.55);
  builder.spawnSwarm(226, 12, ch.roadWidth, 'LittleEnemy', 1.48, 8);
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'sawBlade', x: 0, z: 254, hp: builder.propHp(150), moveAmp: 2.2, moveSpeed: 2.0 }));

  builder.game.gates.push(new BuffGate(builder.game.scene, { x: leftX, z: 276, width: gateW, op: 'divUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: rightX, z: 276, width: gateW, op: 'mulUnit', value: 2, moveAmp: 1.3, moveSpeed: 1.4 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'oilBarrel', x: leftX * 0.5, z: 308, hp: 25 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'cryoBarrel', x: rightX * 0.5, z: 310, hp: 25 }));
  builder.spawnSwarm(314, 16, ch.roadWidth, 'LittleEnemy', 1.65, 9);
  builder.spawnWaveRow(328, [leftX, rightX], 'PanHuEnemy', 1.45);

  // 360m~435m：精英#2 + 加特林箱 + 激光门 + 空袭信标
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: leftX, z: 356, hp: builder.propHp(275), rewardType: 'weapon', weaponId: 'Gatlin' }));
  builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: rightX, z: 356, width: gateW, hp: builder.propHp(245), rewardUnits: 5 }));
  builder.spawnMiniBoss(0, 378, 1.72);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: leftX, z: 400, width: gateW, op: 'mulUnit', value: 2 }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: rightX, z: 400, width: gateW, op: 'fireRate', value: 38 }));
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'airstrikeBeacon', x: 0, z: 414, hp: 42 }));
  builder.spawnSwarm(420, 16, ch.roadWidth, 'LittleEnemy', 1.82, 8);
  builder.spawnWaveRow(432, [leftX, 0, rightX], 'PanHuEnemy', 1.55);

  builder.spawnBoss(ch);
}

export { populateChapter2 };
