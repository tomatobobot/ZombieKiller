import { DoorEntity } from '../entities/door.js';
import { BuffGate } from '../entities/gate.js';
import { BreakableProp } from '../entities/prop.js';
import { unlockedArsenal } from './weapon-caches.js';
import { endgameSector } from '../data/endgame-sectors.js';

function populateProceduralChapter(builder, ch) {
  // 第 9 关起确定性递进生成。百关后限制波次规模以控制场景开销。
  let seed = ch.id * 9301 + 49297;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const lanes = ch.lanes || 4;
  const x = (i) => builder.laneX(ch, ((i % lanes) + lanes) % lanes);
  const laneW = ch.roadWidth / lanes - 0.16;
  const hpScale = ch.hpScale || 1 + (ch.id - 1) * 0.14;
  const densityLevel = Math.min(ch.id, 140);
  const endgame = endgameSector(ch.id);
  const weaponsTier = [
    'NengLiangNanNengLiangQiang',
    'BingNanBingQiang',
    'NengLiangNanHongQiang',
    'NengLiangNanZiQiang',
    'Gatlin',
    'TeslaArc',
    'Flamethrower',
    'RocketLauncher',
    'PlasmaRailgun'
  ];

  // 开局增益门与护盾/弹药起步
  const openLane = Math.floor(rand() * lanes);
  // A late-game lane mistake should cost troops rather than wipe a fresh team.
  const openingLoss = endgame ? Math.ceil(ch.startUnits / 2) : 7 + Math.floor(ch.id / 10);
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(openLane), z: 24, width: laneW, op: 'addUnit', value: 4 + Math.floor(ch.id / 15) }));
  builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(openLane + 1), z: 24, width: laneW, op: 'subUnit', value: openingLoss, hasScrew: true, hitsPerStep: 2 }));
  if (lanes >= 3) {
    builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(openLane + 2), z: 24, width: laneW, op: 'shield', value: 2 + Math.floor(ch.id / 25) }));
  }
  builder.game.props.push(new BreakableProp(builder.game.scene, { kind: rand() > 0.5 ? 'speedPad' : 'roadBullet', x: x(openLane + 1), z: 42, rewardValue: 16 }));

  // 滑翔关卡保留第 4 关同款跳台飞跃体验
  let cursor = 56;
  if (ch.mode === 'GP2003') {
    builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'weaponCrate', x: x(1), z: 58, hp: builder.propHp(80 + ch.id * 2), rewardType: 'weapon', weaponId: 'TeslaArc' }));
    builder.spawnSwarm(78, 12 + Math.floor(densityLevel / 8), ch.roadWidth, 'LittleEnemy', hpScale * 0.9, 8);
    for (let l = 0; l < lanes; l++) {
      builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'jumpRamp', x: x(l), z: 108 }));
    }
    builder.game.doors.push(new DoorEntity(builder.game.scene, { kind: 'LaserDoor', x: x(1), z: 128, width: laneW, hp: builder.propHp(220 + ch.id * 4), rewardUnits: 4 }));
    builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(1), y: 2.3, z: 134, width: laneW, op: 'mulUnit', value: 2 }));
    builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(0), y: 2.3, z: 134, width: laneW, op: 'weapon', weaponId: 'Gatlin' }));
    builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'rewardBubble', x: x(lanes - 1), y: 2.2, z: 146, hp: builder.propHp(45), rewardType: 'fireRate', rewardValue: 30 }));
    cursor = 178;
  }

  const endZ = ch.length - 44;
  const midMiniZ = ch.length * 0.45;
  const lateMiniZ = ch.length * 0.72;
  let spawnedMidMini = false;
  let spawnedLateMini = false;
  let waveIdx = 0;

  while (cursor < endZ) {
    const progress = cursor / ch.length;
    const localHp = hpScale * (0.88 + progress * 0.48);
    const l0 = Math.floor(rand() * lanes);
    const l1 = (l0 + 1) % lanes;
    const l2 = (l0 + 2) % lanes;

    // 精英伏击点
    if (!spawnedMidMini && cursor >= midMiniZ) {
      spawnedMidMini = true;
      builder.spawnMiniBoss(0, cursor, localHp * 1.15);
      builder.spawnSwarm(cursor + 4, 10 + Math.floor(densityLevel / 8), ch.roadWidth, 'LittleEnemy', localHp, 7);
      cursor += 48;
      continue;
    }
    if (!spawnedLateMini && ch.id >= 14 && cursor >= lateMiniZ) {
      spawnedLateMini = true;
      builder.spawnMiniBoss(x(0) * 0.6, cursor, localHp * 1.25);
      if (ch.id % 10 === 0 || ch.id >= 30) {
        builder.spawnMiniBoss(x(lanes - 1) * 0.6, cursor + 5, localHp * 1.25);
      }
      builder.spawnSwarm(cursor + 6, 12 + Math.floor(densityLevel / 7), ch.roadWidth, 'LittleEnemy', localHp, 8);
      cursor += 50;
      continue;
    }

    const roll = waveIdx % 5;
    if (roll === 0) {
      // 油桶 / 冰爆桶 / 电磁炸弹 + 密集尸潮 + 自爆毒尸
      const barrelKind = rand() > 0.65 ? 'empBomb' : rand() > 0.35 ? 'cryoBarrel' : 'oilBarrel';
      builder.game.props.push(new BreakableProp(builder.game.scene, { kind: barrelKind, x: x(l0), z: cursor, hp: 24 + Math.floor(ch.id * 0.4) }));
      if (rand() > 0.4) {
        builder.game.props.push(new BreakableProp(builder.game.scene, { kind: barrelKind === 'oilBarrel' ? 'cryoBarrel' : 'oilBarrel', x: x(l2), z: cursor + 2, hp: 24 }));
      }
      const swarmCount = Math.min(26, 12 + Math.floor(ch.id * 0.16) + Math.floor(progress * 6));
      builder.spawnSwarm(cursor + 4, swarmCount, ch.roadWidth, 'LittleEnemy', localHp, 8);
      if (ch.id >= 10 || progress > 0.4) {
        builder.spawnWaveRow(cursor + 10, [x(l0), x(l2)], 'BomberEnemy', localHp * 0.92);
      }
      if (progress > 0.35 || ch.id >= 15) {
        const row = lanes === 2 ? [x(0), x(1)] : [x(l0), x(l2)];
        builder.spawnWaveRow(cursor + 16, row, 'PanHuEnemy', localHp * 0.95);
      }
    } else if (roll === 1) {
      // 武器箱 / 破冰壁 / 黄金宝箱 + 激光门防线 + 战地磁铁/医疗箱
      const maxTier = Math.min(weaponsTier.length - 1, 1 + Math.floor((ch.id - 5) / 8) + Math.floor(progress * 3));
      const lateArsenal=ch.id>300?[...unlockedArsenal(ch.id).map(weapon=>weapon.id),'PlasmaRailgun','TeslaArc','RocketLauncher']:null;
      const wId = lateArsenal?lateArsenal[(ch.id+Math.floor(waveIdx/5))%lateArsenal.length]:weaponsTier[maxTier];
      const crateKind = ch.biome === 'arctic_glacier' || ch.biome === 'glacier_bastion' ? 'iceWall' : 'weaponCrate';
      builder.game.props.push(new BreakableProp(builder.game.scene, {
        kind: crateKind,
        x: x(l0),
        z: cursor,
        hp: builder.propHp(90 + ch.id * 2.2 + progress * 75),
        rewardType: 'weapon',
        weaponId: wId
      }));
      const doorKind = progress > 0.35 || ch.id >= 12 ? 'LaserDoor' : 'WoodenDoor';
      builder.game.doors.push(new DoorEntity(builder.game.scene, {
        kind: doorKind,
        x: x(l1),
        z: cursor + 2,
        width: laneW,
        hp: builder.propHp((doorKind === 'LaserDoor' ? 145 : 95) + ch.id * 3.2),
        rewardUnits: 4 + Math.floor(ch.id / 18)
      }));
      const supportPick = rand() > 0.65 ? 'goldChest' : rand() > 0.48 ? 'medKit' : rand() > 0.25 ? 'magnetCore' : 'shieldPickup';
      builder.game.props.push(new BreakableProp(builder.game.scene, {
        kind: supportPick,
        x: x(l2),
        z: cursor + 10,
        hp: builder.propHp(140 + ch.id * 2),
        rewardValue: 2 + Math.floor(ch.id / 25)
      }));
    } else if (roll === 2) {
      // 战术移动/固定门抉择（倍增 / 无人机 / 坦克 / 铲车 vs 螺丝门/折半门）
      const opPos = progress > 0.55 && rand() > 0.55 ? 'tank' : rand() > 0.68 ? 'drone' : rand() > 0.4 ? 'mulUnit' : 'damage';
      const posVal = opPos === 'mulUnit' ? 2 : opPos === 'tank' || opPos === 'drone' ? 1 : 35 + Math.floor(ch.id * 0.5);
      const moveAmp = ch.id >= 12 && rand() > 0.45 ? 1.4 : 0;
      builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(l0), z: cursor, width: laneW, op: opPos, value: posVal, moveAmp, moveSpeed: 1.5 }));
      const negOp = progress > 0.5 ? 'divUnit' : 'subUnit';
      // Keep early screw gates costly without erasing a whole late-game squad.
      const negVal = negOp === 'divUnit' ? 2 : endgame ? ch.startUnits + 8 : 8 + Math.floor(ch.id / 8);
      builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(l1), z: cursor, width: laneW, op: negOp, value: negVal, hasScrew: negOp === 'subUnit', hitsPerStep: 2 }));
      if (lanes >= 3) {
        const extraOp = rand() > 0.55 ? 'fireRate' : rand() > 0.4 ? 'drone' : 'bulldozer';
        builder.game.gates.push(new BuffGate(builder.game.scene, { x: x(l2), z: cursor, width: laneW, op: extraOp, value: extraOp === 'fireRate' ? 35 : 1 }));
      }
      builder.spawnSwarm(cursor + 18, 12 + Math.floor(densityLevel * 0.14), ch.roadWidth, 'LittleEnemy', localHp, 7);
    } else if (roll === 3) {
      // 加速带 + 巡逻锯齿机关 / 医疗增援
      builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'speedPad', x: x(l0), z: cursor }));
      builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'sawBlade', x: 0, z: cursor + 16, hp: builder.propHp(120 + ch.id * 2), moveAmp: Math.min(3.2, ch.roadWidth * 0.28), moveSpeed: 1.8 + Math.min(1.4, ch.id * 0.02) }));
      builder.spawnSwarm(cursor + 24, 14 + Math.floor(densityLevel * 0.16), ch.roadWidth, 'LittleEnemy', localHp, 8);
    } else {
      // 空袭信标 / 狂暴空投 / 地刺障碍阵
      const special = rand() > 0.48 ? 'airstrikeBeacon' : 'overdriveBox';
      builder.game.props.push(new BreakableProp(builder.game.scene, { kind: special, x: x(l1), z: cursor, hp: builder.propHp(45 + ch.id * 1.6) }));
      builder.game.props.push(new BreakableProp(builder.game.scene, { kind: 'spike', x: x(l0), z: cursor + 6, hp: builder.propHp(70 + ch.id * 2) }));
      builder.spawnSwarm(cursor + 16, 15 + Math.floor(densityLevel * 0.18), ch.roadWidth, 'LittleEnemy', localHp * 1.05, 9);
      builder.spawnWaveRow(cursor + 26, [x(l0), x(l2)], 'PanHuEnemy', localHp);
    }

    cursor += 58;
    waveIdx += 1;
  }

  builder.spawnBoss(ch);
}

export { populateProceduralChapter };
