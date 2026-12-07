import { Assets } from '../assets/asset-store.js';
import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { getSharedGeos, createSheetCloneTexture, createContactShadow } from '../rendering/entity-resources.js';
import { isRangedAttack, isChannel, enemyAwakeDistance, ENEMY_ATTACKS } from '../data/enemy-tactics.js';

class EnemyEntity {
  constructor(scene, typeId, x, z, hpScale = 1, customHp = null, isMiniBoss = false, speedScale = 1, artOverride = null) {
    const spec = CONFIG.ENEMIES[typeId] || CONFIG.ENEMIES.LittleEnemy;
    this.scene = scene;
    this.spec = spec;
    this.hpScale = hpScale;
    this.speedScale = speedScale;
    this.typeId = typeId;
    this.isBoss = typeId === 'BOSSEnemy';
    this.isBomber = typeId === 'BomberEnemy';
    this.isMiniBoss = !!isMiniBoss;
    this.meteorCooldown = 5.2;
    this.x = x;
    this.y = 0;
    this.z = z;
    this.radius = this.isMiniBoss ? spec.radius * 1.45 : spec.radius;
    this.speed = spec.speed * (this.isMiniBoss ? 0.88 : 1.0) * (speedScale || 1);
    this.gold = this.isMiniBoss ? spec.gold * 4 : spec.gold;
    this.maxHp = customHp || Math.round(spec.hp * hpScale * (this.isMiniBoss ? 3.2 : 1));
    this.hp = this.maxHp;
    this.dead = false;

    this.baseScale = this.isMiniBoss ? 1.32 : 1.0;
    this.slowTimer = 0;
    this.slowFactor = 1;
    this.hurtFlashTimer = 0;
    this.stompCooldown = 2.6;
    this.summonCooldown = 4.5;
    this.summonWaveCount = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.stridePhase = Math.floor(Math.random() * 4);
    this.lastFrameIdx = this.stridePhase % 4;
    this.yaw = 0;
    this.abilityCooldown = .25 + this.phase / (Math.PI * 2) * .45;
    if(isRangedAttack(spec.ability)) this.abilityCooldown=.1+this.phase/(Math.PI*2)*.12;
    this.tacticSide=this.phase<Math.PI?-1:1;
    this.entryTimer=0;
    this.recoveryTimer=0;
    this.hasteTimer=0;
    this.contactCooldown=0;
    this.attackState='ready';
    this.attackProgress=0;this.attackTint=new THREE.Color(spec.accentColor);
    this.summons = 0;
    this.armor = this.maxHp*(spec.armorFraction || (spec.ability === 'shield' ? .45 : 0));
    this.chargeState = 'ready';

    this.group = new THREE.Group();
    this.group.position.set(this.x, 0, this.z);
    this.group.scale.setScalar(this.baseScale);

    const geos = getSharedGeos();
    const sheetKey = artOverride || spec.atlas?.key || (this.isBoss ? 'zombie_boss_sheet' : this.isBomber ? 'zombie_bomber_sheet_v1' : typeId === 'PanHuEnemy' ? 'zombie_brute_sheet' : 'zombie_normal_sheet');
    const meta = spec.atlas || Assets.sheetMeta[sheetKey] || { frames: 4, aspect: 0.85 };
    this.frames = meta.frames || 4;
    this.atlasColumns = meta.columns || this.frames;
    this.atlasColumn = meta.column || 0;
    this.atlasRects=meta.frameRects;this.atlasSize=meta.sourceSize;
    this.spriteH = spec.spriteH || (this.isBoss ? 4.45 : typeId === 'PanHuEnemy' ? 2.28 : this.isBomber ? 1.92 : 1.72);
    const spriteW = this.spriteH * meta.aspect;

    this.sheetTex = createSheetCloneTexture(sheetKey, this.frames, spec.atlas);
    this.setFrame(this.lastFrameIdx % this.frames);

    this.spriteMat = new THREE.MeshBasicMaterial({
      map: this.sheetTex,
      color: '#FFFFFF',
      transparent: true,
      alphaTest: 0.14,
      side: THREE.DoubleSide
    });

    this.spriteMesh = new THREE.Mesh(new THREE.PlaneGeometry(spriteW, this.spriteH), this.spriteMat);
    this.spriteMesh.position.set(0, this.spriteH / 2, 0);
    // 正面朝向 -Z 相机
    this.spriteMesh.rotation.y = Math.PI;

    this.shadow = createContactShadow(this.isBoss ? 1.85 : typeId === 'PanHuEnemy' ? 1.05 : 0.72);
    this.group.add(this.shadow, this.spriteMesh);

    if (spec.variant) {
      this.intentRing = new THREE.Mesh(new THREE.RingGeometry(this.radius + 0.1, this.radius + 0.19, 28), new THREE.MeshBasicMaterial({ color: spec.accentColor, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
      this.intentRing.rotation.x = -Math.PI / 2;
      this.intentRing.position.y = 0.035;
      this.group.add(this.intentRing);
    }

    if (this.isBomber) {
      this.volatileOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#A6FF00', transparent: true, opacity: 0.85 })
      );
      this.volatileOrb.position.set(0, this.spriteH + 0.15, 0);
      this.group.add(this.volatileOrb);
    }

    if (this.isBoss || this.isMiniBoss) {
      const ringMat = new THREE.MeshBasicMaterial({ color: this.isBoss ? '#FF2A55' : '#FF8A2B' });
      const dangerRing = new THREE.Mesh(geos.bossRing, ringMat);
      dangerRing.rotation.x = Math.PI / 2;
      dangerRing.position.y = 0.05;
      dangerRing.scale.setScalar(this.isBoss ? 2.5 : 1.55);
      this.dangerRing = dangerRing;
      this.dangerRingBase = this.isBoss ? 2.5 : 1.55;
      this.group.add(dangerRing);
    }

    if (!this.isBoss) {
      const barY = this.spriteH + 0.22;
      const barW = typeId === 'PanHuEnemy' ? 1.35 : 0.96;
      this.barHalfW = (barW - 0.06) / 2;
      this.hpBarBg = new THREE.Mesh(
        new THREE.PlaneGeometry(barW, 0.14),
        new THREE.MeshBasicMaterial({ color: '#111827', side: THREE.DoubleSide })
      );
      this.hpBarBg.position.set(0, barY, 0);
      this.hpBarBg.rotation.y = Math.PI;
      this.hpBarFill = new THREE.Mesh(
        new THREE.PlaneGeometry(barW - 0.06, 0.09),
        new THREE.MeshBasicMaterial({ color: this.isMiniBoss ? '#FF9E1B' : '#FF4E4E', side: THREE.DoubleSide })
      );
      this.hpBarFill.position.set(0, barY, -0.01);
      this.hpBarFill.rotation.y = Math.PI;
      this.hpBarBg.visible = this.isMiniBoss;
      this.hpBarFill.visible = this.isMiniBoss;
      this.group.add(this.hpBarBg, this.hpBarFill);
    }

    this.scene.add(this.group);
  }

  kill() {
    this.hp = 0;
    this.dead = true;
    this.group.visible = false;
  }

  setFrame(frame) {
    const rect=this.atlasRects?.[frame];
    if(rect) {
      const [x,y,w,h]=rect,[width,height]=this.atlasSize;
      this.sheetTex.repeat.set(w/width,h/height);this.sheetTex.offset.set(x/width,1-(y+h)/height);
    } else this.sheetTex.offset.x=(this.atlasColumn+frame)/this.atlasColumns;
  }

  takeDamage(dmg, slowFactor = 1, slowDuration = 0,armorPierce=0) {
    if (this.dead) return false;
    if (this.armor > 0 && dmg > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.65*(1-Math.max(0,Math.min(.7,armorPierce))));
      this.armor -= absorbed;
      dmg -= absorbed;
      if (this.armor <= 0 && this.intentRing) this.intentRing.visible = false;
    }
    this.hp -= dmg;
    this.hurtFlashTimer = 0.09;
    if (slowDuration > 0 && slowFactor < 1) {
      this.slowFactor = Math.min(this.slowFactor, slowFactor);
      this.slowTimer = Math.max(this.slowTimer, slowDuration);
    }
    if (this.hpBarFill) {
      this.hpBarBg.visible = true;
      this.hpBarFill.visible = true;
      const r = Math.max(0.01, this.hp / Math.max(1, this.maxHp));
      this.hpBarFill.scale.x = r;
      this.hpBarFill.position.x = (1 - r) * (this.barHalfW || 0.45);
    }
    if (this.hp <= 0) {
      this.kill();
      return true;
    }
    return false;
  }

  heal(amount) {
    if (this.dead) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0, amount));
    if (this.hpBarFill) {
      const ratio = Math.max(0.01, this.hp / this.maxHp);
      this.hpBarFill.scale.x = ratio;
      this.hpBarFill.position.x = (1 - ratio) * (this.barHalfW || 0.45);
    }
    return this.hp - before;
  }

  update(dt, time, playerX, playerZ, halfWidth, vfx, forwardSpeed=0) {
    this.hasteTimer=Math.max(0,this.hasteTimer-dt);
    if(this.spawnFade!==undefined) {
      this.spawnFade=Math.min(1,this.spawnFade+dt/.3);
      this.spriteMat.opacity=this.spawnFade;
    }
    if (this.slowTimer > 0) {
      this.slowTimer -= dt;
      if (this.slowTimer <= 0) this.slowFactor = 1;
    }
    if (this.hurtFlashTimer > 0) {
      this.hurtFlashTimer -= dt;
      this.spriteMat.color.set('#FF9A9A');
      const sq = 1 + (this.hurtFlashTimer / 0.09) * 0.09;
      this.group.scale.set(this.baseScale * sq, this.baseScale * (2 - sq), this.baseScale * sq);
    } else if (this.slowTimer > 0) {
      this.spriteMat.color.set('#74D7FF');
      this.group.scale.setScalar(this.baseScale);
    } else {
      this.spriteMat.color.set(this.warded && this.armor>0?'#B4DCFF':this.hasteTimer>0?'#FFE0A6':'#FFFFFF');
      this.group.scale.setScalar(this.baseScale);
    }
    if (this.volatileOrb) {
      const vp = 0.88 + Math.sin(time * 12 + this.phase) * 0.22;
      this.volatileOrb.scale.setScalar(vp);
    }

    const distZ = this.z - playerZ;
    const activeMove = distZ < enemyAwakeDistance(this) && distZ > -4;
    this.recoveryTimer=Math.max(0,this.recoveryTimer-dt);

    if (activeMove && !this.movementLocked) {
      let dz = playerZ - this.z;
      const ability=this.spec.ability;
      const ranged=isRangedAttack(ability) || isChannel(ability);
      const retreat=isRangedAttack(ability)?Math.min(38,Math.max(24,ENEMY_ATTACKS[ability].range*.45)):24;
      const flanker=ability==='runner' || ability==='weave';
      if(!this.isBoss && !ranged && distZ<1.5) dz=playerZ+2-this.z;
      let targetX=playerX;
      if(flanker && distZ>10) targetX+=this.tacticSide*Math.min(3,halfWidth*.55);
      else if(ranged) targetX+=this.tacticSide*1.8+Math.sin(time*1.8+this.phase)*.9;
      else if(!this.isBoss && distZ>8) targetX+=Math.sin(this.phase)*.8;
      let dx = THREE.MathUtils.clamp(targetX,-halfWidth+this.radius,halfWidth-this.radius)-this.x;
      if(ability==='weave') dx+=Math.sin(time*4+this.phase)*.75;
      const len = Math.hypot(dx, dz) || 1;
      let stepDist = this.speed * this.slowFactor * dt;
      let directionX = dx / len, directionZ = dz / len;
      if(ability==='runner' && distZ<16) stepDist*=1.35;
      if(ranged && distZ<retreat) {directionZ=1;directionX=dx/Math.max(1,Math.abs(dx));stepDist=(this.speed*1.25+Math.min(4,forwardSpeed*.35))*this.slowFactor*dt;}
      else if(ranged && distZ<retreat+10) {directionZ=-.2;directionX=dx/Math.max(1,Math.abs(dx));}
      if(this.entryTimer>0 || this.recoveryTimer>0) stepDist*=.3;
      if(this.hasteTimer>0) stepDist*=1.25;
      if(this.attackState==='aim') stepDist*=.55;

      this.z += directionZ * stepDist;
      this.x += directionX * stepDist * (this.isBoss ? 0.52 : 0.72);
      const lim = halfWidth - this.radius;
      this.x = Math.max(-lim, Math.min(lim, this.x));

      const framesPerMeter = this.isBoss ? 1.5 : this.typeId === 'PanHuEnemy' ? 1.75 : 2.3;
      this.stridePhase += stepDist * framesPerMeter;
      const frameIdx = Math.floor(this.stridePhase) % this.frames;
      if (frameIdx !== this.lastFrameIdx) {
        this.lastFrameIdx = frameIdx;
        this.setFrame(frameIdx);
        if (vfx && (frameIdx === 0 || frameIdx === 2)) {
          const isHeavy = this.isBoss || this.isMiniBoss || this.typeId === 'PanHuEnemy';
          if (isHeavy || Math.random() < 0.45) {
            const footSide = frameIdx === 0 ? -0.22 : 0.22;
            vfx.dustPuff(this.x + footSide * this.baseScale, this.z, this.isBoss ? 1.7 : this.isMiniBoss ? 1.25 : 0.85);
          }
        }
      }

      const targetYaw = THREE.MathUtils.clamp(Math.atan2(-dx, -dz) * 0.45, -0.28, 0.28);
      this.yaw += (targetYaw - this.yaw) * Math.min(1, dt * 6);
      this.spriteMesh.scale.set(1, 1, 1);
      this.spriteMesh.position.y = this.spriteH / 2;
    } else {
      this.yaw += (0 - this.yaw) * Math.min(1, dt * 4);
      const breath = 1 + Math.sin(time * 2.6 + this.phase) * 0.015;
      this.spriteMesh.scale.set(1, breath, 1);
      this.spriteMesh.position.y = (this.spriteH * breath) / 2;
    }

    if(this.attackState==='windup') {
      this.spriteMesh.position.y=this.spriteH*.46;
      this.spriteMesh.scale.y=.92;
      this.spriteMat.color.set('#FFD6A0');
    }
    if(this.attackState==='aim') {
      this.spriteMat.color.lerp(this.attackTint,.35);this.spriteMesh.scale.y=.97;
    }
    if(this.intentRing) this.intentRing.material.opacity=this.attackState==='aim'?.6+this.attackProgress*.35:.6;
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.yaw;

    if (this.dangerRing) {
      const pulse = (this.dangerRingBase || 2.2) * (1 + Math.sin(time * 5) * 0.08);
      this.dangerRing.scale.setScalar(pulse);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    disposeBranch(this.group);
  }
}

export { EnemyEntity };
