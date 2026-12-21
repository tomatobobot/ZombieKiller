import {contactDistanceSquared} from '../core/swept-hit.js';
import {BODY_RADIUS,formationHitTime,formationHitsDisc} from './formation-contact.js';
import {trainSweep,crushEnemy} from './train-impact.js';
import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { Audio } from '../platform/audio.js';
import { SUPPORT_ITEMS } from '../data/support-items.js';
import { grantSupport } from './support-rewards.js';
import { ENEMY_ENGAGEMENT } from '../data/enemy-tactics.js';

const ROAD_HAZARDS=new Set(['spike','sawBlade','iceWall','oilBarrel','cryoBarrel','weaponCrate','overdriveBox','goldChest']);
const MAGNET_KINDS = new Set(['roadBullet', 'shieldPickup', 'medKit', 'magnetCore', 'rewardBubble']);
const sceneryVisible=(entity,z)=>Math.abs(entity.z-z)<90;
const enemyVisible=(enemy,z)=>enemy.z>=z-12 && enemy.z<=z+ENEMY_ENGAGEMENT.visibleAhead;

class InteractionSystem {
  constructor(game) { this.game = game; }

  syncOpeningVisibility() {
    const game=this.game,z=game.player.z;
    for(const key of ['props','gates','doors']) {
      for(const entity of game[key]) entity.group.visible=!entity.dead && !entity.consumed && sceneryVisible(entity,z);
    }
    for(const enemy of game.enemies) {
      if(!enemy.isBoss) enemy.group.visible=!enemy.dead && enemyVisible(enemy,z);
    }
    for(const npc of game.survivors) npc.group.visible=npc.z-z<64;
  }

  _playerTarget() {
    const p = this.game.player;
    return p ? { x: p.x, y: p.y + 0.9, z: p.z } : null;
  }

  _detonateBarrel(prop, { type, radius, scale, shake, dmg, slow = 1, slowDur = 0, ignited = false }) {
    Audio.playExplosion();
    this.game.world.shake(shake[0], shake[1]);
    this.game.vfx.explode(prop.x, 0.5, prop.z, { type, radius, scale });
    for (const e of this.game.enemies) {
      if (e.dead) continue;
      const lim = radius + e.radius, dz = e.z - prop.z;
      if (dz > lim || dz < -lim) continue;
      const dx = e.x - prop.x;
      if (dx * dx + dz * dz <= lim * lim) this.game.combat.damageEnemy(e, dmg, slow, slowDur);
    }
    for (const other of this.game.props) {
      if (other === prop || other.dead || other.kind !== prop.kind) continue;
      const dx = other.x - prop.x, dz = other.z - prop.z;
      if (dx * dx + dz * dz <= 25) {
        other.kill();
        this.breakProp(other, prop.kind === 'oilBarrel' ? { ignited } : undefined);
      }
    }
  }

  collectSupportItem(prop) {
    const spec = SUPPORT_ITEMS[prop.kind];
    if (!spec || prop.dead || !this.game.player || this.game.player.count <= 0) return false;
    prop.kill();
    grantSupport(this.game, spec.effects);
    Audio.playGatePositive();
    this.game.vfx.burst(prop.x, prop.y + 0.9, prop.z, spec.color, 16, 7, 1);
    this.game.hud.spawnFloater(prop.x, 2.2, prop.z, spec.reward, spec.color, 20, 1.1);
    this.game.ui.showToast('战术补给', spec.name, spec.reward);
    return true;
  }

  damagePlayer(amount, labelPrefix, {rail=null,obstacle=false,shieldCost=1}={}) {
    const p = this.game.player;
    if (!p || p.count <= 0) return false;
    if (this.game.dodge.avoidsDamage() && (rail || p.invulnTimer <= 0)) {
      this.game.dodge.evade();
      if(rail==='impact') {
        const g=this.game,perfect=g.dodge.inPerfectWindow;
        const extra=perfect?Math.min(20,100-g.skillEnergy):0;
        g.skillEnergy+=extra;
        g.hud.spawnFloater(p.x,3.25,p.z,perfect?'高铁精准闪避'+(extra?' +'+extra+'充能':''):'高铁闪避','#95faff',19,.8);
      }
      if(obstacle && !this.game.dodge.inPerfectWindow) this.game.hud.spawnFloater(p.x,2.4,p.z,labelPrefix+' · 闪避','#95faff',18,.7);
      return 'dodge';
    }
    const before=p.count,shield=p.shield,res=p.takeDamage(amount,{rail,shieldCost});
    if (res === 'shield') {
      this.game.performance.blocks++;
      Audio.playGatePositive();
      this.game.vfx.shockwave(p.x, p.y + 0.3, p.z, '#0BF8FE', 2.8, 0.35);
      let label=obstacle || labelPrefix==='丧尸投石'?labelPrefix+' 护盾 −1':'护盾格挡!';
      if(shield-p.shield>1) label=labelPrefix+' 护盾 −'+(shield-p.shield);
      if(rail==='impact') label='高铁格挡 护盾 −2';
      if(rail==='tick') label='高铁持续格挡 护盾 −1';
      this.game.hud.spawnFloater(p.x,p.y+2.4,p.z,label,'#0BF8FE',20,.85);
      return 'shield';
    }
    if(!res && obstacle) this.game.hud.spawnFloater(p.x,2.4,p.z,labelPrefix+' · 受击保护','#95faff',18,.7);
    if (res) {
      this.game.dodge.breakStreak();
      if(this.game.tutorial && labelPrefix==='撞击' && this.game.runTime<5) p.invulnTimer=Math.max(.65,p.invulnTimer);
      this.game.performance.hurt(before - p.count,labelPrefix);
      if(rail==='tick') this.game.world.shake(.1,.1);
      else this.game.world.shake(0.24,0.24);
      Audio.playGateNegative();
      const lost=before-p.count;
      if(rail==='tick') this.game.hud.showRailLoss(p.x,p.y+3.15,p.z,lost);
      else {
        const label=rail ? labelPrefix+' −'+lost+'人'+(shield?' 盾−1':'') :
          labelPrefix ? `${labelPrefix} -${lost}人` : `-${lost} 队员`;
        this.game.hud.spawnFloater(p.x,p.y+2.3,p.z,label,'#FF4E4E',21,.9);
      }
    }
    return res;
  }

  breakProp(prop, { ignited = false } = {}) {
    const g = this.game;
    if (prop.kind === 'oilBarrel') {
      const catalyzed = ignited && g.builds.has('fuelCatalyst');
      this._detonateBarrel(prop, { type: 'fire', radius: catalyzed ? 6.8 : 5.2, scale: 1.25, shake: [0.34, 0.34], dmg: catalyzed ? 195 : 145, ignited });
    } else if (prop.kind === 'cryoBarrel') {
      this._detonateBarrel(prop, { type: 'cryo', radius: 6.5, scale: 1.3, shake: [0.26, 0.28], dmg: 85, slow: 0.3, slowDur: 4.5 });
    } else if (prop.kind === 'airstrikeBeacon') {
      g.vfx.burst(prop.x, 1.0, prop.z, '#FF7B00', 16, 8, 1.0);
      g.combat.queueAirstrike();
    } else if (prop.kind === 'overdriveBox') {
      g.vfx.burst(prop.x, 1.2, prop.z, '#FFD23F', 20, 9, 1.1);
      g.player.addUnits(5); g.player.triggerOverdrive(5.5);
      Audio.playWeaponUp();
      g.ui.showToast('火力超载', '全员射速暴涨 +75%！', '额外增援 +5 名队员');
      g.hud.spawnFloater(prop.x, 2.2, prop.z, '狂暴空投 +5人!', '#FFD23F', 22, 1.1);
    } else if (prop.kind === 'empBomb') {
      Audio.playEmp(); g.world.shake(0.36, 0.35);
      g.vfx.explode(prop.x, 0.6, prop.z, { type: 'emp', radius: 13.5, scale: 1.45 });
      const empDmg = 180 * (g.player ? g.player.damageMult : 1);
      for (const e of g.enemies) {
        if (e.dead) continue;
        const lim = 14 + e.radius, dz = e.z - prop.z;
        if (dz > lim || dz < -lim) continue;
        const dx = e.x - prop.x;
        if (dx * dx + dz * dz <= lim * lim) {
          g.vfx.spawnLightning(prop.x, 1.0, prop.z, e.x, 1.1, e.z, '#B85CFF', 0.22);
          g.combat.damageEnemy(e, empDmg, 0.18, 4.0);
        }
      }
      for (const other of g.props) {
        if (!other.dead && other.kind === 'sawBlade' && (other.x - prop.x) ** 2 + (other.z - prop.z) ** 2 <= 256) {
          other.kill(); g.vfx.burst(other.x, 0.8, other.z, '#0BF8FE', 14, 7, 0.9);
        }
      }
    } else if (prop.kind === 'goldChest') {
      const diff = g.activeDiff || g._getDiff();
      const goldGain = Math.round((150 + (g.currentChapter.id || 1) * 5) * (diff.goldMult || 1));
      g.runGold += goldGain; g.player.addUnits(3); g.player.damageMult += 0.15;
      Audio.playWeaponUp(); g.vfx.burst(prop.x, 1.0, prop.z, '#FFD23F', 22, 9, 1.15);
      g.ui.showToast('黄金宝箱', `+${goldGain} 金币 / +3 队员`, '全员武器伤害永久 +15%');
      g.hud.spawnFloater(prop.x, 2.2, prop.z, `宝箱 +${goldGain}🪙!`, '#FFD23F', 22, 1.15);
    } else if (prop.kind === 'sawBlade') {
      Audio.playExplosion(); g.runGold += 25;
      g.vfx.burst(prop.x, 0.8, prop.z, '#FF9E1B', 16, 7, 0.95);
      g.hud.spawnFloater(prop.x, 1.6, prop.z, '摧毁锯齿 +25🪙', '#FFD23F', 17, 0.85);
    } else if (prop.kind === 'iceWall' || prop.kind === 'weaponCrate' || prop.kind === 'rewardBubble') {
      const isIce = prop.kind === 'iceWall';
      if (isIce) Audio.playExplosion();
      g.vfx.burst(prop.x, isIce ? 1.0 : 1.2, prop.z, isIce ? '#9BF1FF' : '#0BF8FE', isIce ? 18 : 14, isIce ? 8 : 7, isIce ? 1.0 : 0.9);
      g.vfx.spawnFlyingOrb(prop.x, prop.y + (isIce ? 0.9 : 1.0), prop.z, isIce ? '#6EE7FF' : '#0BF8FE', () => this._playerTarget());
      this.grantReward(prop);
    } else if (prop.kind === 'spike') {
      Audio.playEnemyDie(); g.runGold += 10;
      g.hud.spawnFloater(prop.x, 1.4, prop.z, '清除路障 +10🪙', '#FFD23F', 15, 0.8);
    }
  }

  grantReward(prop) {
    const g = this.game;
    if (prop.rewardType === 'weapon') {
      const wcfg = CONFIG.WEAPONS[prop.weaponId];
      g.player.setWeapon(prop.weaponId); Audio.playWeaponUp();
      g.ui.showToast('武器解锁', `获得 ${wcfg.name}`, wcfg.desc);
      g.hud.spawnFloater(prop.x, 2.2, prop.z, `获得 ${wcfg.name}!`, '#0BF8FE', 21, 1.1);
    } else if (prop.rewardType === 'tank') {
      g.player.enableTank(); Audio.playTankSpawn();
      g.ui.showToast('重装支援', '装甲坦克出击！', '主炮自动轰炸大范围尸潮');
      g.hud.spawnFloater(prop.x, 2.3, prop.z, '装甲坦克出击!', '#6CFD0F', 22, 1.2);
    } else if (prop.rewardType === 'drone') {
      g.player.enableDrone(); Audio.playWeaponUp();
      g.ui.showToast('空中支援', '战斗无人机部署！', '自动追踪锁定前方丧尸射击');
      g.hud.spawnFloater(prop.x, 2.3, prop.z, '无人机升空!', '#0BF8FE', 22, 1.15);
    } else if (prop.rewardType === 'fireRate') {
      g.player.fireRateMult = Math.min(2.6, g.player.fireRateMult + prop.rewardValue / 100);
      Audio.playGatePositive();
      g.hud.spawnFloater(prop.x, 2.1, prop.z, `射速 +${prop.rewardValue}%`, '#2D91FF', 19, 1.0);
    } else {
      g.player.addUnits(prop.rewardValue); Audio.playGatePositive();
      g.hud.spawnFloater(prop.x, 2.1, prop.z, `+${prop.rewardValue} 队员`, '#6CFD0F', 20, 1.0);
    }
  }

  applyGate(g) {
    const p = this.game.player, { vfx, hud, ui } = this.game;
    if (g.consumed || g.passed || !p || p.count <= 0) return;
    const before=p.count;
    g.consume();
    const float = (text, color, size = 22, dur = 1.0, dy = 2.4) => hud.spawnFloater(p.x, p.y + dy, p.z, text, color, size, dur);

    if (g.op === 'addUnit') {
      const pos = g.value >= 0;
      p.addUnits(g.value);
      (pos ? Audio.playGatePositive : Audio.playGateNegative).call(Audio);
      vfx.burst(g.x, g.y + 1.2, g.z, pos ? '#2D91FF' : '#FF4E4E', pos ? 16 : 14, 7, 1.0);
      float(`${pos ? '+' : ''}${g.value} 队员`, pos ? '#2D91FF' : '#FF4E4E');
    } else if (g.op === 'subUnit') {
      const loss = Math.abs(g.value);
      p.addUnits(-loss); Audio.playGateNegative();
      vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 14, 7, 1.0);
      float(`-${loss} 队员`, '#FF4E4E');
    } else if (g.op === 'mulUnit') {
      p.multiplyUnits(g.value); Audio.playGatePositive();
      vfx.burst(g.x, g.y + 1.2, g.z, '#6CFD0F', 20, 8, 1.1);
      float(`×${g.value} 人数翻倍!`, '#6CFD0F', 24, 1.15, 2.5);
    } else if (g.op === 'divUnit') {
      p.divideUnits(g.value); Audio.playGateNegative();
      vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 16, 7, 1.0);
      float(`÷${g.value} 人数折半!`, '#FF4E4E', 23, 1.1, 2.5);
    } else if (g.op === 'weapon') {
      const wcfg = CONFIG.WEAPONS[g.weaponId];
      p.setWeapon(g.weaponId); Audio.playWeaponUp();
      vfx.burst(g.x, g.y + 1.2, g.z, wcfg.color, 18, 8, 1.0);
      ui.showToast('武器升级', `换装 ${wcfg.name}`, wcfg.desc);
      float(`换装 ${wcfg.name}`, wcfg.color, 22, 1.1, 2.5);
    } else if (g.op === 'fireRate') {
      p.fireRateMult = Math.max(0.5, Math.min(2.6, p.fireRateMult + g.value / 100));
      if (g.value >= 0) { Audio.playGatePositive(); p.triggerLevelUpRing('#2D91FF'); } else Audio.playGateNegative();
      float(`射速 ${g.value >= 0 ? '+' : ''}${g.value}%`, g.value >= 0 ? '#2D91FF' : '#FF4E4E', 21);
    } else if (g.op === 'damage') {
      p.damageMult += g.value / 100; Audio.playGatePositive(); p.triggerLevelUpRing('#6CFD0F');
      float(`伤害 +${g.value}%`, '#6CFD0F');
    } else if (g.op === 'tank') {
      p.enableTank(); Audio.playTankSpawn();
      ui.showToast('重装支援', '装甲坦克出击！', '主炮自动发射高爆炮弹');
      float('装甲坦克出击!', '#6CFD0F', 23, 1.15, 2.5);
    } else if (g.op === 'drone') {
      p.enableDrone(); Audio.playWeaponUp();
      ui.showToast('空中支援', '战斗无人机部署！', '自动锁定目标高射速支援');
      float('无人机升空!', '#0BF8FE', 23, 1.15, 2.5);
    } else if (g.op === 'bulldozer') {
      p.enableBulldozer(); Audio.playTankSpawn();
      ui.showToast('推进武装', '金块铲车装备！', '前方冲撞直接碾碎僵尸与木门');
      float('金块铲车出击!', '#FFD23F', 23, 1.15, 2.5);
    } else if (g.op === 'shield') {
      const val = g.value || 3;
      p.addShield(val); Audio.playGatePositive();
      vfx.burst(g.x, g.y + 1.2, g.z, '#0BF8FE', 18, 8, 1.0);
      ui.showToast('能量护盾', `获得 ${val} 层护盾`, '可自动抵挡致命伤害与撞击');
      float(`护盾 +${val}层!`, '#0BF8FE', 22, 1.1, 2.5);
    }
    if(p.count<before) this.game.performance.hurt(before-p.count,g.op==='divUnit'?'折半门':'减员门');
  }

  // Preview and crossing both use the squad center. Keep chapter one's
  // generous tutorial reach, and break true overlaps in authored order.
  updateGates(dt,halfW) {
    const {gates,player,runTime}=this.game;
    let selected=null,nearest=Infinity;
    const reach=this.game.currentChapter.id===1 ? player.getRadius()*.4 : 0;
    for(const gate of gates) {
      if(gate.consumed || gate.passed) continue;
      gate.group.visible=sceneryVisible(gate,player.z);
      if(!gate.group.visible) continue;
      gate.update(dt,runTime,halfW);
      const dz=gate.z-player.z,dx=Math.abs(player.x-gate.x);
      if(dz<-.75 || dz>32 || Math.abs(player.y-gate.y)>1.8 || dx>gate.width*.5+reach) continue;
      if(selected && gate.z>selected.z) continue;
      if(selected && gate.z===selected.z) {
        const tie=Math.abs(dx-nearest)<1e-6;
        if(tie ? gate.x===selected.x || !gate.isPositive() || selected.isPositive() : dx>nearest) continue;
      }
      selected=gate;nearest=dx;
    }
    this.selectedGate=selected;
    if(!selected || selected.z-player.z>.75) return;
    this.applyGate(selected);
    this.selectedGate=null;
    // Growing or changing lanes during the crossing cannot trigger a second gate.
    for(const gate of gates) if(gate!==selected && gate.z===selected.z && gate.y===selected.y) {
      gate.passed=true;gate.group.visible=false;
    }
  }

  update(dt, halfW, previousX = this.game.player?.x, previousZ = this.game.player?.z) {
    const g = this.game, pl = g.player;
    if (g.fsm.currentStateId !== 'PLAYING' || !pl || pl.count <= 0) return;
    const px = pl.x, py = pl.y, pz = pl.z, pRadius = pl.getRadius();

    this.updateGates(dt,halfW);
    if(pl.count<=0) return;

    for (const d of g.doors) {
      if (d.dead) continue;
      d.group.visible = sceneryVisible(d,pz);
      if (!d.group.visible) continue;
      d.update(dt);
      if (py < 1.8 && previousZ<=d.z+4 && pz>=d.z-3 && Number.isFinite(
        formationHitTime(pl,previousX-d.x,previousZ-d.z,px-d.x,pz-d.z,d.width/2,.13))) {
        d.kill();
        if (pl.hasBulldozer) {
          g.runGold += 30; g.vfx.burst(d.x, 1.0, d.z, '#FFD23F', 18, 8, 1.0);
          g.hud.spawnFloater(d.x, 2.0, d.z, '铲车撞碎 +30🪙', '#FFD23F', 20, 1.0); Audio.playExplosion();
        } else this.damagePlayer(d.penaltyUnits,d.kind==='LaserDoor'?'激光门':'木门',{obstacle:true});
        if (pl.count <= 0) return;
      }
    }

    const magnetActive = pl.magnetTimer > 0;
    for (const p of g.props) {
      if (pl.count <= 0) return;
      if (p.dead) { p.group.visible = false; continue; }
      p.group.visible = sceneryVisible(p,pz);
      if (!p.group.visible) continue;
      const oldX=p.x,oldZ=p.z;
      p.update(dt, g.runTime, halfW);
      if (Math.abs(py - p.y) > 1.8) continue;

      if (magnetActive && (p.supportSpec || MAGNET_KINDS.has(p.kind))) {
        const distMag = Math.hypot(px - p.x, pz - p.z);
        if (distMag < 14 && distMag > 0.1) {
          p.x += ((px - p.x) / distMag) * 18 * dt; p.z += ((pz - p.z) / distMag) * 18 * dt;
          p.group.position.x = p.x; p.group.position.z = p.z;
        }
      }

      if(ROAD_HAZARDS.has(p.kind)) {
        if(previousZ>p.z+5 || pz<p.z-4) continue;
        const ax=previousX-oldX,az=previousZ-oldZ,bx=px-p.x,bz=pz-p.z;
        if(p.kind==='sawBlade' || p.kind==='oilBarrel' || p.kind==='cryoBarrel') {
          if(!formationHitsDisc(pl,ax,az,bx,bz,p.halfWidth)) continue;
        } else {
          // Spikes hurt feet only. A shoulder overhang must not close the
          // center lane between the paired spike beds in chapter four.
          const margin=p.kind==='spike'?0:BODY_RADIUS;
          if(!Number.isFinite(formationHitTime(pl,ax,az,bx,bz,p.halfWidth,p.radius,margin))) continue;
        }
      } else {
        // Patrol drops stay in their lane even when the formation grows.
        // Magnets still move the actual pickup into range.
        const touchR = p.routePickup && g.currentChapter.id!==1
          ? Math.min(p.radius + pRadius * .72, g.currentChapter.roadWidth/g.currentChapter.lanes*.44)
          : p.radius + pRadius * .72;
        if ((px - p.x) ** 2 + (pz - p.z) ** 2 > touchR * touchR) continue;
      }
      if (p.supportSpec) { this.collectSupportItem(p); continue; }
      if (p.kind === 'jumpRamp') {
        if (!p.triggered) { p.triggered = true; if (g.subFsm.currentStateId !== 'FLYING') g.subFsm.changeState('FLYING'); }
        continue;
      }
      if (p.kind === 'speedPad') {
        if (!p.triggered) {
          p.triggered = true; pl.triggerBoost(2.2); Audio.playBoost();
          g.vfx.shockwave(px, 0.1, pz, '#0BF8FE', 3.4, 0.35);
          g.hud.spawnFloater(px, py + 2.1, pz, '氮气加速 +35%射速!', '#0BF8FE', 20, 0.95);
        }
        continue;
      }
      p.kill();
      if (p.kind === 'roadBullet') {
        g.vfx.burst(p.x, p.y + 0.5, p.z, '#FFD23F', 12, 6, 0.8);
        pl.fireRateMult = Math.min(2.6, pl.fireRateMult + p.rewardValue / 100); g.runGold += 15; Audio.playGatePositive();
        g.hud.spawnFloater(px, py + 2.0, pz, `弹药补给 射速+${p.rewardValue}%`, '#FFD23F', 18, 0.9);
      } else if (p.kind === 'shieldPickup') {
        const val = p.rewardValue || 3; pl.addShield(val); Audio.playGatePositive();
        g.vfx.burst(p.x, p.y + 0.9, p.z, '#0BF8FE', 16, 7, 1.0);
        g.hud.spawnFloater(px, py + 2.2, pz, `护盾 +${val}层!`, '#0BF8FE', 21, 1.0);
      } else if (p.kind === 'medKit') {
        pl.addUnits(5); pl.addShield(1); Audio.playGatePositive();
        g.vfx.burst(p.x, p.y + 0.9, p.z, '#22FF88', 18, 7.5, 1.0);
        g.hud.spawnFloater(px, py + 2.2, pz, '医疗箱 +5人 +1盾!', '#22FF88', 21, 1.05);
      } else if (p.kind === 'magnetCore') {
        pl.triggerMagnet(10.0); Audio.playWeaponUp();
        g.vfx.burst(p.x, p.y + 0.9, p.z, '#E056FD', 18, 7.5, 1.0);
        g.ui.showToast('战地磁铁', '吸附开启 (10秒)', '自动吸附周围补给且击杀金币翻倍');
        g.hud.spawnFloater(px, py + 2.2, pz, '磁铁吸附+双倍金币!', '#E056FD', 21, 1.05);
      } else if (p.kind === 'airstrikeBeacon' || p.kind === 'empBomb') {
        this.breakProp(p); continue;
      } else if (p.kind === 'weaponCrate' || p.kind === 'overdriveBox' || p.kind === 'goldChest') {
        g.vfx.burst(p.x, p.y + 0.8, p.z, '#FF4E4E', 14, 7, 0.9);
        if (pl.hasBulldozer) g.runGold += 10; else this.damagePlayer(1,'撞毁补给',{obstacle:true});
      } else if (p.kind === 'rewardBubble') {
        g.vfx.burst(p.x, p.y + 1.0, p.z, '#0BF8FE', 14, 7, 0.9); this.grantReward(p);
      } else if (p.kind === 'oilBarrel' || p.kind === 'cryoBarrel') {
        this.breakProp(p); if (!pl.hasBulldozer) this.damagePlayer(2,p.kind==='oilBarrel'?'油桶':'低温桶',{obstacle:true});
      } else if (p.kind === 'sawBlade') {
        if (pl.hasBulldozer) { g.runGold += 25; g.vfx.burst(p.x, 0.8, p.z, '#FFD23F', 16, 7, 1.0); Audio.playExplosion(); }
        else this.damagePlayer(3,'锯齿切割',{obstacle:true});
      } else if (p.kind === 'iceWall' || p.kind === 'spike') {
        if (pl.hasBulldozer) { g.runGold += 15; g.vfx.burst(p.x, 0.8, p.z, '#FFD23F', 12, 6, 0.9); }
        else this.damagePlayer(p.kind==='spike'?3:2,p.kind==='spike'?'地刺':'冰墙',{obstacle:true});
      }
    }

    const train=trainSweep(g.expedition.crossing.plan,previousZ,pz);
    for (const e of g.enemies) {
      if (e.dead) { e.group.visible = false; continue; }
      const visible = enemyVisible(e,pz);
      e.group.visible = visible;
      if (!visible) continue;
      g.performance.observe(e);
      e.contactCooldown = Math.max(0, e.contactCooldown - dt);
      const oldX = e.x, oldZ = e.z;
      e.update(dt, g.runTime, px, pz, halfW, g.vfx, pl.forwardSpeed);
      if(train) {
        crushEnemy(g,train,e,oldX,oldZ);
        if(e.dead) continue;
      }
      const radius = e.radius + pRadius * 0.78;
      if (py >= 1.5 || contactDistanceSquared(previousX - oldX, previousZ - oldZ, px - e.x, pz - e.z) > radius * radius) continue;
      if (!e.isBoss && pl.hasBulldozer) { g.combat.damageEnemy(e, e.hp + e.armor + 10); continue; }
      if (e.entryTimer > 0 || e.casting && e.attackState === 'dash' || e.isBoss && e.movementLocked || e.contactCooldown > 0) continue;
      const result = this.damagePlayer(e.isMiniBoss ? Math.max(4, e.spec.contactDamage || 1) : e.spec.contactDamage || 1, '撞击');
      if (!result) continue;
      e.contactCooldown = 0.9;
      if (result !== 'dodge' && !e.movementLocked) {
        const dx = e.x - px, dz = e.z - pz, distance = Math.hypot(dx, dz), push = Math.max(0.6, radius - distance + 0.2);
        if (distance > 0.001) { e.x += (dx / distance) * push; e.z += (dz / distance) * push; }
        else e.z = pz + radius + 0.2;
        e.x = THREE.MathUtils.clamp(e.x, -halfW + e.radius, halfW - e.radius);
        e.group.position.set(e.x, 0, e.z);
      }
      if (pl.count <= 0) break;
    }
  }
}

export { InteractionSystem };
