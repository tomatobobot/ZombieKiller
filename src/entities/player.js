import {orientFootprint} from '../rendering/character-light.js';
import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { disposeBranch } from '../rendering/dispose.js';
import { createTankMesh, createDroneMesh, createBulldozerMesh, createSkateboardMesh, updateSupportArt, updateDroneFlight } from '../rendering/player-models.js';
import { createSoldierMesh, setSoldierWeapon, updateSoldierArt, getSoldierMuzzle } from '../rendering/soldier-art.js';
import { updateTankOcclusion } from '../rendering/tank-occlusion.js';
import {FORMATION_COOLDOWN} from '../data/formations.js';

class PlayerGroupController {
  constructor(scene, initialCount, onCountChanged, surfaces) {
    this.surfaces = surfaces;
    this.scene = scene;
    this.group = new THREE.Group();
    this.unitsRoot = new THREE.Group();
    this.group.add(this.unitsRoot);
    this.scene.add(this.group);

    this.onCountChanged = onCountChanged;
    this.count = Math.max(1, initialCount || 2);
    this.maxReachedCount = this.count;
    this.weaponId = 'PuTongiNanAK';
    this.fireRateMult = 1.0;
    this.damageMult = 1.0;
    this.formationMode = 'circle';
    this.formationCooldown=0;this.counterReady=false;

    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.targetX = 0;
    this.dodgeX = null;
    this.vx = 0;
    this.vy = 0;
    this.runDist = 0;
    this.forwardSpeed = 0;
    this.runBlend = 0;

    this.fireTimer = 0;
    this.tankFireTimer = 0;
    this.tankRecoilTimer = 0;
    this.tankMuzzleTimer = 0;
    this.hurtFlashTimer = 0;
    this.heroUpPopTimer = 0;
    this.recoilTimer = 0;
    this.invulnTimer = 0;

    this.hasTank = false;
    this.tankMesh = null;
    this.hasBulldozer = false;
    this.bulldozerMesh = null;
    this.skateMesh = null;
    this.shield = 0;
    this.overdriveTimer = 0;
    this.droneCount = 0;
    this.drones = [];
    this.droneFireTimer = 0;
    this.droneDamageMult = 1.0;
    this.magnetTimer = 0;
    this.boostTimer = 0;
    this.chillTimer = 0;

    // 磁铁能量环（拾取战地磁铁时激活）
    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#E056FD', transparent: true, opacity: 0.75 })
    );
    this.magnetRing.rotation.x = Math.PI / 2;
    this.magnetRing.position.y = 0.22;
    this.magnetRing.visible = false;
    this.group.add(this.magnetRing);

    // 护盾能量穹顶（拾取护盾时激活）
    this.shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 20, 14),
      new THREE.MeshBasicMaterial({
        color: '#0BF8FE',
        transparent: true,
        opacity: 0.22,
        wireframe: true,
        depthWrite: false
      })
    );
    this.shieldDome.position.y = 0.65;
    this.shieldDome.visible = false;
    this.group.add(this.shieldDome);

    // 小队脚底光环 + 升级光环
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#2D91FF',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,forceSinglePass:true
    });
    this.auraRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.9, 32), ringMat);
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.04;
    this.group.add(this.auraRing);

    this.levelUpRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.06, 8, 32),
      new THREE.MeshBasicMaterial({ color: '#6CFD0F', transparent: true, opacity: 0 })
    );
    this.levelUpRing.rotation.x = Math.PI / 2;
    this.levelUpRing.visible = false;
    this.group.add(this.levelUpRing);
    this.levelUpTimer = 0;

    this.muzzleFlashTimer = 0;
    this._muzzlePosition=new THREE.Vector3();this._flashScratch=[];this._muzzleRecords=[];

    this.visualUnits = [];
    this._rebuildVisualUnits();
  }

  getRadius() {
    const vis = this.visualUnits.length;
    if (vis <= 1) return 0.55;
    return Math.min(2.45, 0.62 + Math.sqrt(vis) * 0.36);
  }

  steeringLimit(halfWidth) {
    return Math.max(1.2, halfWidth - Math.min(1.6, this.getRadius() * 0.65));
  }

  setSteeringTarget(x, halfWidth) {
    const limit = this.steeringLimit(halfWidth);
    this.targetX = Math.max(-limit, Math.min(limit, x));
  }

  getPowerScale(reserveEfficiency=1, rearEfficiency=reserveEfficiency) {
    const shooters = Math.max(1, Math.min(this.visualUnits.length, 16));
    // Reserves keep adding damage, but a deep formation cannot bring every
    // extra rifle to bear as efficiently as the front ranks.
    const strength = Math.min(this.count,24) + Math.max(0,Math.min(this.count,40)-24)*reserveEfficiency
      + Math.max(0,this.count-40)*rearEfficiency;
    const eff = strength <= 10 ? strength : 10 + Math.pow(strength - 10, 0.78);
    return (eff / shooters) * this.damageMult;
  }

  triggerLevelUpRing(color) {
    this.levelUpTimer = 0.45;
    this.levelUpRing.material.color.set(color || '#6CFD0F');
    this.levelUpRing.material.opacity = 0.95;
    this.levelUpRing.position.y = 0.15;
    const r = Math.max(1.0, this.getRadius() * 0.85);
    this.levelUpRing.scale.setScalar(r);
    this.levelUpRing.visible = true;
  }

  setWeapon(weaponId) {
    if (!CONFIG.WEAPONS[weaponId]) return false;
    const changed = this.weaponId !== weaponId;
    this.weaponId = weaponId;
    for (const unit of this.visualUnits) setSoldierWeapon(unit,weaponId);
    this.heroUpPopTimer = 0.35;
    this.triggerLevelUpRing(CONFIG.WEAPONS[weaponId].color);
    return changed;
  }

  toggleFormation() {
    if(this.formationCooldown>0 || this.count<=0) return this.formationMode;
    this.formationMode = this.formationMode === 'circle' ? 'triangle' : 'circle';
    this.formationCooldown=FORMATION_COOLDOWN;
    this.triggerLevelUpRing(this.formationMode==='circle'?'#81dfff':'#ffe29b');
    this._layoutUnits(false);
    return this.formationMode;
  }

  enableTank() {
    if (this.hasTank) {
      this.damageMult += 0.25;
      this.triggerLevelUpRing('#6CFD0F');
      return;
    }
    this.hasTank = true;
    this.tankMesh = createTankMesh(this.surfaces);
    this.tankMesh.position.set(0, 0, -2.05);
    this.group.add(this.tankMesh);
    this.triggerLevelUpRing('#6CFD0F');
  }

  enableBulldozer() {
    if (this.hasBulldozer) {
      this.addUnits(3);
      return;
    }
    this.hasBulldozer = true;
    this.bulldozerMesh = createBulldozerMesh(this.surfaces);
    this.bulldozerMesh.position.set(0, 0, 1.68);
    this.group.add(this.bulldozerMesh);
    this.triggerLevelUpRing('#FFD23F');
  }

  setSkateboardVisible(visible) {
    if (visible && !this.skateMesh) {
      this.skateMesh = createSkateboardMesh(this.surfaces);
      this.group.add(this.skateMesh);
    }
    if (this.skateMesh) {
      this.skateMesh.visible = !!visible;
    }
    this.unitsRoot.position.y = visible ? 0.16 : 0;
  }

  triggerMuzzleFlash(color,muzzles) {
    this.muzzleFlashTimer = 0.06;
    this.recoilTimer = 0.065;
    if(!muzzles) {this.getMuzzlePositions(this._flashScratch);muzzles=this._flashScratch;}
    for(const unit of this.visualUnits) {unit.userData.isShooting=false;unit.userData.muzzleSprite.material.opacity=0;}
    for(const muzzle of muzzles) {
      muzzle.unit.userData.isShooting=true;
      muzzle.unit.userData.muzzleSprite.material.color.set(color || '#FFD23F');
      muzzle.unit.userData.muzzleSprite.material.opacity=.85;
    }
  }

  triggerTankRecoil() {
    this.tankRecoilTimer = 0.22;
    this.tankMuzzleTimer = 0.11;
    if (this.tankMesh && this.tankMesh.userData.muzzleSprite) {
      const ms = this.tankMesh.userData.muzzleSprite;
      ms.material.opacity = 0.98;
      ms.scale.set(2.35, 2.35, 1);
    }
  }

  addUnits(delta) {
    // A defeated squad cannot be resurrected by a later reward in this step.
    if(this.count<=0 && delta>0) return;
    const prev = this.count;
    this.count = Math.min(CONFIG.MAX_LOGICAL_UNITS, Math.max(0, Math.round(this.count + delta)));
    if (this.count > this.maxReachedCount) this.maxReachedCount = this.count;
    if (this.count > prev) {
      this.heroUpPopTimer = 0.3;
      this.triggerLevelUpRing('#2D91FF');
    }
    if (this.count < prev) this.hurtFlashTimer = 0.25;
    this._rebuildVisualUnits();
    if (this.onCountChanged) this.onCountChanged(this.count, prev);
  }

  multiplyUnits(factor) {
    const target = Math.max(1, Math.round(this.count * factor));
    this.addUnits(target - this.count);
  }

  divideUnits(divisor) {
    const target = Math.max(0, Math.floor(this.count / Math.max(1, divisor)));
    this.addUnits(target - this.count);
  }

  recoilFromTrain(trackX,frontal) {
    for(const unit of this.visualUnits) {
      const offset=this.x+unit.position.x-trackX;
      if(!frontal && Math.abs(offset)>1.85) continue;
      unit.userData.impact={
        age:0,duration:(frontal?.45:.3)+unit.userData.phase*.015,
        side:Math.sign(offset || 1),strength:frontal?1:.52
      };
    }
  }

  takeDamage(amount,{rail=null,shieldCost=1}={}) {
    // The impact and timed train hits run independently of monster cooldowns.
    if (!rail && this.invulnTimer > 0) return false;
    // Only the train can break through a last shield and still cost troops.
    if (this.shield >= (rail==='impact'?2:1)) {
      this.shield -= rail==='impact'?2:Math.min(this.shield,shieldCost);
      this.invulnTimer = 0.45;
      this.triggerLevelUpRing('#0BF8FE');
      return 'shield';
    }
    if(rail==='impact' && this.shield===1) {
      this.shield=0;amount=Math.ceil(amount/2);
      this.triggerLevelUpRing('#0BF8FE');
    }
    this.invulnTimer = Math.max(this.invulnTimer,0.28);
    this.addUnits(-Math.max(1, Math.round(amount)));
    return true;
  }

  addShield(amount) {
    this.shield = Math.min(8, this.shield + Math.max(1, Math.round(amount || 1)));
    this.triggerLevelUpRing('#0BF8FE');
  }

  triggerOverdrive(sec) {
    this.overdriveTimer = Math.max(this.overdriveTimer, sec || 5.0);
    this.triggerLevelUpRing('#FFD23F');
  }

  enableDrone() {
    if (this.droneCount < 2) {
      const side = this.droneCount === 0 ? -1 : 1;
      const mesh = createDroneMesh(this.surfaces,side*Math.max(1.25,this.getRadius()+.85));
      this.drones.push(mesh);
      this.droneCount = this.drones.length;
      this.group.add(mesh);
    } else {
      this.droneDamageMult = Math.min(3, this.droneDamageMult + 0.35);
    }
    this.triggerLevelUpRing('#0BF8FE');
  }

  triggerMagnet(sec) {
    this.magnetTimer = Math.max(this.magnetTimer, sec || 10.0);
    this.triggerLevelUpRing('#E056FD');
  }

  triggerBoost(sec) {
    this.boostTimer = Math.max(this.boostTimer, sec || 2.2);
    this.triggerLevelUpRing('#0BF8FE');
  }

  getEffectiveFireRateMult() {
    return this.fireRateMult * (this.overdriveTimer > 0 ? 1.75 : 1.0) * (this.boostTimer > 0 ? 1.35 : 1.0) * (this.chillTimer > 0 ? 0.7 : 1);
  }

  _rebuildVisualUnits() {
    const targetVis = Math.min(CONFIG.MAX_VISUAL_UNITS, Math.max(0, this.count));
    while (this.visualUnits.length < targetVis) {
      const u = createSoldierMesh(this.weaponId);
      this.unitsRoot.add(u);
      this.visualUnits.push(u);
    }
    while (this.visualUnits.length > targetVis) {
      const unit = this.visualUnits.pop();
      this.unitsRoot.remove(unit);
      disposeBranch(unit);
    }
    this._layoutUnits(false);
    this.muzzleSprite=this.visualUnits[0]?.userData.muzzleSprite || null;
  }

  _layoutUnits(immediate) {
    const n = this.visualUnits.length;
    if (n === 0) return;

    for (let i = 0; i < n; i++) {
      let tx = 0;
      let tz = 0;

      if (this.formationMode === 'triangle') {
        if (i > 0) {
          let row = 1;
          let acc = 1;
          while (acc + (row + 1) <= i) {
            row++;
            acc += row;
          }
          const idxInRow = i - acc;
          const cols = row + 1;
          tx = (idxInRow - (cols - 1) / 2) * 0.68;
          tz = -row * 0.6 + 0.35;
        } else {
          tz = 0.35;
        }
      } else {
        if (i > 0) {
          let ring = 1;
          let capacity = 6;
          let startIdx = 1;
          while (i >= startIdx + capacity) {
            startIdx += capacity;
            ring++;
            capacity = Math.round(ring * 6);
          }
          const idxInRing = i - startIdx;
          const countInRing = Math.min(capacity, n - startIdx);
          const angle = (idxInRing / Math.max(1, countInRing)) * Math.PI * 2 + ring * 0.4;
          const r = ring * 0.58;
          tx = Math.cos(angle) * r;
          tz = Math.sin(angle) * r;
        }
      }

      const u = this.visualUnits[i];
      u.userData.targetX = tx;
      u.userData.targetZ = tz;
      if (immediate || !u.userData.laidOut) {
        u.position.x = tx;
        u.position.z = tz;
        u.userData.laidOut = true;
      }
    }
  }

  update(dt, time, clampHalfWidth, forwardSpeed = 0, moveMode = 'GROUND') {
    this.formationCooldown=Math.max(0,this.formationCooldown-dt);
    this.forwardSpeed = forwardSpeed;
    this.chillTimer = Math.max(0, this.chillTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer -= dt;
    if (this.heroUpPopTimer > 0) this.heroUpPopTimer -= dt;
    if (this.recoilTimer > 0) this.recoilTimer -= dt;
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
    }

    if (this.levelUpTimer > 0) {
      this.levelUpTimer -= dt;
      const p = 1 - this.levelUpTimer / 0.45;
      this.levelUpRing.position.y = 0.15 + p * 1.4;
      this.levelUpRing.material.opacity = Math.max(0, (1 - p) * 0.95);
      if (this.levelUpTimer <= 0) this.levelUpRing.visible = false;
    }

    const auraScale = Math.max(0.85, this.getRadius() * 1.05);
    this.auraRing.scale.setScalar(auraScale);
    if (this.overdriveTimer > 0) {
      this.overdriveTimer -= dt;
      this.auraRing.material.color.set('#FFD23F');
      this.auraRing.material.opacity = 0.65;
    } else {
      this.auraRing.material.color.set('#2D91FF');
      this.auraRing.material.opacity = 0.35;
    }
    if(this.counterReady) {this.auraRing.material.color.set('#FFE29B');this.auraRing.material.opacity=.75;}
    if (this.shieldDome) {
      this.shieldDome.visible = this.shield > 0;
      if (this.shieldDome.visible) {
        const s = Math.max(1.05, this.getRadius() * 1.12);
        this.shieldDome.scale.set(s, s * 0.85, s);
        this.shieldDome.rotation.y += dt * 1.4;
      }
    }

    this.setSteeringTarget(this.targetX, clampHalfWidth);

    const prevX = this.x;
    if(Number.isFinite(this.dodgeX)) this.x=this.dodgeX;
    else this.x += (this.targetX - this.x) * Math.min(1, dt * 16);
    this.vx = (this.x - prevX) / Math.max(0.001, dt);
    this.group.position.set(this.x, this.y, this.z);

    const isSurfing = moveMode === 'SLIDING' || moveMode === 'FLYING';
    const isRunning = !isSurfing && forwardSpeed > 0.35;
    this.runDist += Math.max(0, forwardSpeed) * dt;
    this.runBlend += ((isRunning ? 1 : 0) - this.runBlend) * Math.min(1, dt * 10);

    const popMult = this.heroUpPopTimer > 0 ? 1 + Math.sin((this.heroUpPopTimer / 0.35) * Math.PI) * 0.05 : 1;
    const recoilZ = this.recoilTimer > 0 ? -(this.recoilTimer / 0.065) * 0.06 : 0;
    const flashRed = this.hurtFlashTimer > 0;
    const light=this.scene.userData?.characterLight;
    const groundShadowSize=.83+this.y*.13,groundShadowFade=1/(1+this.y*.63);

    for (let i = 0; i < this.visualUnits.length; i++) {
      const u = this.visualUnits[i];
      u.position.x += ((u.userData.targetX || 0) - u.position.x) * Math.min(1, dt * 12);
      u.position.z += ((u.userData.targetZ || 0) - u.position.z) * Math.min(1, dt * 12);
      u.scale.setScalar(u.userData.baseScale * popMult);

      const d = u.userData;
      const phase = this.runDist * .55 + d.phase;
      const frame = isRunning ? Math.floor(phase) % 4 : 1;
      updateSoldierArt(u,dt,frame,flashRed,light);
      d.bodyGroup.position.y = isSurfing ? -.03 : Math.sin(time*2.8+d.phase)*.009;
      d.bodyGroup.position.z = recoilZ*.35;
      d.bodyGroup.rotation.set(0,0,0);
      d.bodyGroup.position.x=0;
      if(d.impact) {
        const hit=d.impact;
        hit.age+=dt;
        const t=Math.min(1,hit.age/hit.duration),arc=4*t*(1-t)*hit.strength;
        d.bodyGroup.position.y+=arc*1.18;
        d.bodyGroup.position.z-=arc*.73;
        d.bodyGroup.position.x+=arc*hit.side*.38;
        d.bodyGroup.rotation.z=-hit.side*arc*.48;
        d.shadow.material.opacity*=1-arc*.75;
        if(t===1) d.impact=null;
      }
      d.muzzleSprite.material.opacity=d.isShooting?Math.max(0,this.muzzleFlashTimer/.06)*.85:0;
      const shadowSize=groundShadowSize-Math.abs(Math.sin(phase))*.05*this.runBlend;
      d.shadow.position.y=(.024-this.y)/u.scale.y;
      if(light) orientFootprint(d.shadow,light,shadowSize);
      else d.shadow.scale.set(shadowSize,shadowSize*.89,1);
      d.shadow.material.opacity*=groundShadowFade;
    }

    updateSupportArt(this.tankMesh,dt);updateSupportArt(this.bulldozerMesh,dt);updateSupportArt(this.skateMesh,dt);

    if (this.bulldozerMesh) {
      this.bulldozerMesh.position.y = Math.sin(time * 18) * 0.015;
    }

    if (this.tankMesh && this.tankMesh.userData && this.tankMesh.userData.bodyGroup) {
      const { bodyGroup, muzzleSprite } = this.tankMesh.userData;
      const rumble = (isRunning ? 0.022 : 0.008) * Math.sin(time * 36);
      bodyGroup.position.y = Math.max(0, rumble);
      bodyGroup.rotation.z = THREE.MathUtils.clamp(-this.vx * 0.012, -0.14, 0.14);
      bodyGroup.rotation.y = THREE.MathUtils.clamp(this.vx * 0.016, -0.16, 0.16);

      if (this.tankRecoilTimer > 0) {
        this.tankRecoilTimer -= dt;
        const k = Math.max(0, Math.sin((Math.max(0, this.tankRecoilTimer) / 0.22) * Math.PI));
        bodyGroup.position.z = -k * 0.34;
      } else bodyGroup.position.z = 0;

      if (muzzleSprite) {
        if (this.tankMuzzleTimer > 0) {
          this.tankMuzzleTimer -= dt;
          const p = Math.max(0, this.tankMuzzleTimer / 0.11);
          muzzleSprite.material.opacity = p * 0.98;
          const ms = 1.6 + (1 - p) * 1.1;
          muzzleSprite.scale.set(ms, ms, 1);
        } else {
          muzzleSprite.material.opacity = 0;
        }
      }
    }

    if (this.magnetRing) {
      if (this.magnetTimer > 0) {
        this.magnetTimer -= dt;
        this.magnetRing.visible = true;
        const ms = Math.max(1.05, this.getRadius() * 1.18) * (1 + Math.sin(time * 8) * 0.06);
        this.magnetRing.scale.setScalar(ms);
        this.magnetRing.rotation.z += dt * 3.2;
      } else {
        this.magnetRing.visible = false;
      }
    }

    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
    }

    if (this.drones.length > 0) {
      const wingSpan = Math.max(1.25, this.getRadius() + 0.85);
      for (let i = 0; i < this.drones.length; i++) {
        const side = i === 0 ? -1 : 1;
        updateDroneFlight(this.drones[i],dt,time,this,clampHalfWidth,side*wingSpan,i);
      }
    }
  }

  updateSupportVisibility(camera,dt) {
    if(this.tankMesh) updateTankOcclusion(this.tankMesh,this.visualUnits,camera,dt);
  }

  getMuzzlePositions(outList) {
    outList.length = 0;
    const maxShooters = Math.min(this.visualUnits.length, 16);
    const step = this.visualUnits.length / Math.max(1, maxShooters);
    for (let k = 0; k < maxShooters; k++) {
      const u = this.visualUnits[Math.floor(k * step)];
      const point=getSoldierMuzzle(u,this._muzzlePosition);
      const record=this._muzzleRecords[k] ||= {};
      record.x=point.x;record.y=point.y;record.z=point.z;record.unit=u;
      outList.push(record);
    }
  }

  dispose() {
    this.scene.remove(this.group);
    disposeBranch(this.group);
  }
}

export { PlayerGroupController };
