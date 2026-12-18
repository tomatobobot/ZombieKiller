import { Assets } from '../assets/asset-store.js';
import { SceneAssets } from '../assets/scene-assets.js';
import { FSM } from '../core/runtime.js';
import { CONFIG } from '../data/config.js';
import { THREE } from '../engine/three.js';
import { BulletPool } from '../entities/bullet-pool.js';
import { PlayerGroupController } from '../entities/player.js';
import { LevelBuilder } from '../levels/level-builder.js';
import { Audio } from '../platform/audio.js';
import { InputController } from '../platform/input-controller.js';
import { SaveStore } from '../platform/save-store.js';
import { QualityController } from '../platform/quality-controller.js';
import { FrameClock } from '../platform/frame-clock.js';
import { disposeBranch } from '../rendering/dispose.js';
import { VFXSystem } from '../rendering/vfx.js';
import { EffectBatches } from '../rendering/effect-batches.js';
import {updateVisibleMatrices} from '../rendering/frame-transforms.js';
import { SkillFxArt } from '../rendering/skill-fx-art.js';
import { SkillEffects } from '../systems/skill-effects.js';
import { CombatSystem } from '../systems/combat-system.js';
import { InteractionSystem } from '../systems/interaction-system.js';
import { RescueSystem } from '../systems/rescue-system.js';
import { EnemyAbilitySystem } from '../systems/enemy-abilities.js';
import { ExpeditionSystem } from '../systems/expedition-system.js';
import { BuildSystem } from '../systems/build-system.js';
import { BossSystem } from '../systems/boss-system.js';
import { DodgeSystem } from '../systems/dodge-system.js';
import {Challenge} from '../systems/challenge.js';
import {level,crewBonus,recordRescues} from '../data/base.js';
import {grantSupport} from '../systems/support-rewards.js';
import {EndlessRun} from '../systems/endless-run.js';
import {Firepower} from '../systems/firepower.js';
import {RunPerformance} from '../systems/run-performance.js';
import { expeditionChapter } from '../data/expeditions.js';
import { GameUI } from '../ui/game-ui.js';
import { HudCanvas } from '../ui/hud-canvas.js';
import { WorldRenderer } from '../world/world-renderer.js';
import {BOSS_COMBAT} from '../data/bosses.js';

class GameApp {
  constructor({ storage, persist = true, autoStartLoop = true, quality } = {}) {
    this.config = CONFIG;
    this.assets = Assets;
    this.audio = Audio;
    this.threeCanvas = document.getElementById('three-canvas');
    this.hudCanvasEl = document.getElementById('hud-canvas');

    if (!THREE) {
      document.getElementById('three-error-banner').classList.remove('hidden');
      return;
    }

    this.fsm = new FSM();
    this.subFsm = new FSM();
    this.hud = new HudCanvas(this.hudCanvasEl);

    this.saveStore = new SaveStore({ storage, enabled: persist });
    this.saveData = this.saveStore.load();
    this.endless=null;this.challenge=null;
    this.lossStreak=0;
    this.selectedChapterId = this.saveData.currentLevel || 1;
    this.selectedDifficulty = this.saveData.difficulty || 'normal';
    this.activeDiff = this._getDiff();
    this.currentChapter = CONFIG.CHAPTERS[0];
    this.pendingAirstrikes = [];
    this.pendingMeteors = [];
    this.skillEnergy = 0;
    this.quality = new QualityController(this, {storage,enabled:persist,mode:quality});

    // 渲染器与场景（开启 sRGB 输出与 ACES 电影级色调映射，告别生硬色块）
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.threeCanvas,
      antialias: true,
      powerPreference: this.quality.mobile?'low-power':'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(this.quality.profile.pixelRatio, globalThis.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    if(this.renderer.info) this.renderer.info.autoReset=false;
    if (THREE.SRGBColorSpace) this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (THREE.ACESFilmicToneMapping) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
    }

    this.scene = new THREE.Scene();
    this.scene.matrixAutoUpdate=false;
    // renderScene owns one transform update, shared by the main/reflection passes.
    this.scene.matrixWorldAutoUpdate=false;
    this.scene.background = new THREE.Color('#1B3661');
    this.scene.fog = new THREE.Fog('#4E82B4', 44, 145);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 280);
    this.cameraPos = new THREE.Vector3(0, 9.5, -10.5);
    this.cameraLook = new THREE.Vector3(0, 1.0, 10);
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.portalRings = [];

    this.world = new WorldRenderer(this);
    this.ui = new GameUI(this);
    this.input = new InputController(this);
    this.rescues = new RescueSystem(this);
    this.combat = new CombatSystem(this);
    this.interactions = new InteractionSystem(this);
    this.levels = new LevelBuilder(this);
    this.enemyAbilities = new EnemyAbilitySystem(this);
    this.expedition = new ExpeditionSystem(this);
    this.builds = new BuildSystem(this);
    this.bosses = new BossSystem(this);
    this.dodge = new DodgeSystem(this);
    this.performance=new RunPerformance(this);
    this.firepower=new Firepower(this);

    this.world.setupLights();
    this.quality.apply();

    // 动态场景容器
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.sharedArt=new Set(['skill_icons_v1']);
    this.skillFxArt=this.assets.collect(this.sharedArt,()=>new SkillFxArt());
    this.effectBatches=new EffectBatches(this.scene);
    this.bullets = new BulletPool(this.scene,this.skillFxArt,this.effectBatches);
    this.vfx = new VFXSystem(this.scene,this.effectBatches);
    this.skillFx=new SkillEffects(this,this.skillFxArt);

    // 运行时实体集合
    this.player = null;
    this.gates = [];
    this.doors = [];
    this.props = [];
    this.enemies = [];
    this.survivors = [];
    this.rescuedRoles = [];
    this.scenery = null;
    this.boss = null;
    this.muzzleScratch = [];

    // 局内统计
    this.runTime = 0;
    this.kills = 0;
    this.runGold = 0;
    this.bossEngaged = false;
    this.inBossArena = false;
    this.toastTimer = 0;
    this.gp2003PhaseLabel = '';

    // 输入状态
    this.keys = { left: false, right: false };
    this.pointerActive = false;
    this.pointerLastX = 0;

    this._initStateMachines();
    this.ui.bindUI();
    this.input.bind();
    this.input.events.listen(document.getElementById('retry-assets'),'click',()=>this.retrySceneLoad());
    this.input.events.listen(globalThis,'online',()=>this.retrySceneLoad());
    this._handleResize();

    this.ui.renderDifficultyPills();
    this.ui.syncStartOverlay();
    this.fsm.changeState('LOBBY');

    this._lastTime = performance.now();
    this.frameClock=new FrameClock(this._lastTime);this._simulationTime=0;
    this._autoStartLoop=autoStartLoop;this._sceneDirty=true;this._renderedState=null;this._renderAssetRevision=-1;
    this.renderStats={frames:0,sceneFrames:0,simulationSteps:0};
    this._loop = this._loop.bind(this);
    this._disposed = false;
    this._frameId = autoStartLoop ? requestAnimationFrame(this._loop) : null;
    if(document.addEventListener) this.input.events.listen(document,'visibilitychange',()=>this._handleVisibility());
    this.input.events.listen(globalThis,'pagehide',()=>this._handleVisibility(true));
    this.input.events.listen(globalThis,'pageshow',()=>this._handleVisibility());
  }

  _getDiff() {
    const diffs = CONFIG.DIFFICULTIES || {};
    return diffs[this.selectedDifficulty] || diffs.normal || {
      id: 'normal',
      name: '普通',
      hpMult: 1,
      speedMult: 1,
      countMult: 1,
      bossHpMult: 1,
      propHpMult: 1,
      goldMult: 1,
      summonInterval: 4.8
    };
  }

  _handleAssetFailure(loading,key,error) {
    if(this._disposed || this.fsm.currentStateId==='LOAD_FAILED') return;
    this.failedLoad=loading;
    this.fsm.changeState('LOAD_FAILED');
    const banner=document.getElementById('three-error-banner');
    banner.querySelector('h2').textContent='游戏资源加载失败';
    const status=error?.status || Number(error?.message);
    const message=globalThis.navigator?.onLine===false?'网络已断开，恢复连接后会自动继续。':
      status===404?'未找到资源（404）。若刚更新过游戏，请刷新页面。':
      status?`服务器返回 ${status}，请稍后继续加载。`:
      /timed out/i.test(error?.message)?'资源加载超时，请检查网络后继续。':
      '请检查网络后继续加载。若多次失败，请刷新页面。';
    banner.querySelector('p').textContent=message+' 已加载的资源会保留到刷新前。';
    console.warn('Scene asset unavailable',key,error);
    const retry=document.getElementById('retry-assets');
    retry.classList.remove('hidden');
    banner.classList.remove('hidden');
    retry.focus?.();
  }

  retrySceneLoad() {
    if(this._disposed || this.fsm.currentStateId!=='LOAD_FAILED') return;
    const {target,keys}=this.failedLoad;
    return this._waitForScene(target,keys,true);
  }

  _prepareScene(target,prepare) {
    this.sceneAssets=new SceneAssets(this.assets);
    const keys=this.sceneAssets.build(this,target,prepare);
    if(keys.length) return this._waitForScene(target,keys);
    this.sceneAssets.startBackground();
    if(target==='PLAYING') this.fsm.changeState(target);
  }

  async _waitForScene(target,keys,retry=false) {
    const loading=this.loading={target,keys};
    this.fsm.changeState('LOADING');
    this.ui.interface.render();
    try {
      // Offer recovery as soon as one required resource exhausts its attempts.
      // The other requests can still complete and will be shared on retry.
      await Promise.all(keys.map(async key=>{
        const result=await (retry?this.assets.requestForScene(key):this.assets.load(key,true));
        if(result.status!=='fulfilled') throw result;
      }));
    } catch(failure) {
      if(this.loading===loading) this._handleAssetFailure(loading,failure.key,failure.reason || failure);
      return;
    }
    if(this._disposed || this.loading!==loading) return;

    this.ui.interface.render();
    this.sceneAssets.startBackground();
    this.frameClock.reset(performance.now());
    this._simulationTime=0;
    const pause=target==='PLAYING' && (document.hidden || this._suspended);
    this.fsm.changeState(pause?'PAUSED':target,{prepared:true});
  }

  _initStateMachines() {
    this.fsm
      .addState('LOADING', {
        onEnter: () => this.ui.showScreen('loading'),
        onExit: () => {this.loading=null;}
      })
      .addState('LOAD_FAILED', {
        onEnter: () => {this.input.resetMovement();this.ui.showScreen('failed');},
        onExit: () => {
          this.failedLoad=null;
          document.getElementById('three-error-banner').classList.add('hidden');
        }
      })
      .addState('LOBBY', {
        onEnter: ({prepared=false}={}) => {
          if(!prepared) {
            if(this.endless?.record(this)) this.saveProgress();
            this.endless=null;this.challenge=null;
            this.selectedChapterId = this.saveData.currentLevel || 1;
            const ch = CONFIG.CHAPTERS[this.selectedChapterId - 1] || CONFIG.CHAPTERS[0];
            this.currentChapter = ch;
            this._clearLevelEntities();
            const waiting=this._prepareScene('LOBBY',()=>{
              this.world.build(ch);
              this.player = new PlayerGroupController(this.scene, ch.startUnits+this.veterans, null, this.world.surfaces);
            });
            if(waiting) return waiting;
          }
          this.ui.showScreen('lobby');
          this.ui.syncStartOverlay();
        },
        onUpdate: (dt) => {
          // 实时展示整装待发的小队与大桥战场，轻柔呼吸运镜
          const t = performance.now() * 0.001;
          const halfW = (this.currentChapter ? this.currentChapter.roadWidth : 8) * 0.5;
          if (this.player) {
            this.player.update(dt, t, halfW, 0, 'LOBBY');
          }
          this.camera.position.set(Math.sin(t * 0.45) * 1.4, 7.6, -9.2 + Math.cos(t * 0.45) * 0.7);
          this.camera.lookAt(0, 1.15, 11);
          this.vfx.update(dt);
        }
      })
      .addState('PLAYING', {
        onEnter: () => {
          this.ui.showScreen('playing');
        },
        onExit: () => this.input.resetMovement(),
        onUpdate: (dt) => {
          this._updatePlaying(dt);
        }
      })
      .addState('PAUSED', {
        onEnter: () => {
          this.ui.showScreen('paused');
        }
      })
      .addState('CHOOSING', {
        onEnter: () => this.ui.showScreen('choosing')
      })
      .addState('VICTORY', {
        onEnter: () => {
          if(this.challenge) {
            this.challenge.record(this,true);
            this.performance.finish(true);Audio.playVictory();
            this.saveData.totalGold+=this.runGold;this.saveProgress();
            this.ui.showResult(true);return;
          }
          recordRescues(this);
          if(this.endless) return this.endless.advance(this);
          this.lossStreak=0;
          this.performance.finish(true);
          Audio.playVictory();
          if (!this.saveData.cleared.includes(this.currentChapter.id)) {
            this.saveData.cleared.push(this.currentChapter.id);
          }
          const total = CONFIG.CHAPTERS.length;
          if (this.currentChapter.id >= (this.saveData.currentLevel || 1)) {
            this.saveData.currentLevel = Math.min(total, this.currentChapter.id + 1);
            this.selectedChapterId = this.saveData.currentLevel;
          }
          this.saveData.totalGold += this.runGold;
          this.saveProgress();
          this.ui.showResult(true);
        },
        onUpdate: (dt) => {
          this.vfx.update(dt);
        }
      })
      .addState('DEFEAT', {
        onEnter: () => {
          if(this.challenge) this.challenge.record(this,false);
          else {
            recordRescues(this);
            if(this.endless) this.endless.record(this);
            else this.lossStreak++;
          }
          this.performance.finish(false);
          Audio.playDefeat();
          this.saveData.totalGold += Math.floor(this.runGold * 0.5);
          this.saveProgress();
          this.ui.showResult(false);
        },
        onUpdate: (dt) => {
          this.vfx.update(dt);
        }
      });

    // 第 4 关 GP2003 多阶段状态机
    this.subFsm
      .addState('GROUND', {
        onEnter: () => {
          this.gp2003PhaseLabel = this.currentChapter.mode === 'GP2003' ? '地面突进' : '';
          if (this.player) {
            this.player.y = 0;
            this.player.setSkateboardVisible(false);
          }
        }
      })
      .addState('SLIDING', {
        onEnter: () => {
          this.gp2003PhaseLabel = '滑板疾驰';
          if (this.player) {
            this.player.y = 0;
            this.player.setSkateboardVisible(true);
          }
        }
      })
      .addState('FLYING', {
        onEnter: () => {
          this.gp2003PhaseLabel = '腾空滑翔';
          Audio.playJump();
          if (this.player) {
            this.player.setSkateboardVisible(true);
            this.vfx.shockwave(this.player.x, 0.2, this.player.z, '#0BF8FE', 3.4, 0.35);
          }
        },
        onUpdate: (dt, sec) => {
          const flyDuration = 4.6;
          const p = Math.min(1, sec / flyDuration);
          if (this.player) {
            this.player.y = Math.sin(p * Math.PI) * 3.55;
          }
          if (p >= 1) {
            this.subFsm.changeState('LANDING');
          }
        }
      })
      .addState('LANDING', {
        onEnter: () => {
          this.gp2003PhaseLabel = '落地冲击';
          if (this.player) {
            this.player.y = 0;
            this.player.setSkateboardVisible(false);
            this.vfx.shockwave(this.player.x, 0.1, this.player.z, '#FFD23F', 4.8, 0.4);
            this.world.shake(0.24, 0.35);
          }
        },
        onUpdate: (_dt, sec) => {
          if (sec >= 0.45) {
            this.subFsm.changeState('GROUND');
          }
        }
      });
  }

  _handleResize() {
    this.quality.apply();
    const w = this.threeCanvas.clientWidth || globalThis.innerWidth;
    const h = this.threeCanvas.clientHeight || globalThis.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.hud.resize(this.quality.profile.uiPixelRatio);
    this.ui.interface.resize();
    this.ui.upgradePicker.resize();
    this.requestRender();
  }

  requestRender() {this._sceneDirty=true;this._hudDirty=true;}

  _handleVisibility(hidden=document.hidden) {
    this._suspended=hidden;
    if(hidden) {
      if(this._frameId!==null) cancelAnimationFrame(this._frameId);this._frameId=null;
      if(this.fsm.currentStateId==='PLAYING') this.fsm.changeState('PAUSED');
      else this.input.resetMovement();
      this._simulationTime=0;this.quality.frames=[];
    } else if(!this._disposed) {
      this.frameClock.reset(performance.now());this._simulationTime=0;this.requestRender();
      if(this._autoStartLoop && this._frameId===null) this._frameId=requestAnimationFrame(this._loop);
    }
  }

  _clearLevelEntities() {
    this.sceneAssets?.dispose();
    this.guideTargets=[];
    this.interactions.selectedGate=null;
    this.combat.clear();
    const continuingRush=this.challenge?.id==='rush' && this.challenge.round>0 && !this._disposed;
    if(!continuingRush) this.firepower.clear();
    // WeakSets and counters can span endless legs without retaining the old scene.
    if(!continuingRush && (!this.endless?.legs || this._disposed)) this.performance.clear();
    this.dodge.clear();
    this.bosses.clear();
    this.builds.clear();
    this.expedition.clear();
    this.enemyAbilities.clear();
    this.bullets.clear();
    this.vfx.clear();
    this.skillFx.clear();
    this.hud.clear();

    if (this.player) {
      this.player.dispose();
      this.player = null;
    }
    for (const g of this.gates) g.dispose();
    for (const d of this.doors) d.dispose();
    for (const p of this.props) p.dispose();
    for (const e of this.enemies) e.dispose();
    for (const npc of this.survivors) npc.dispose();

    this.gates.length = 0;
    this.doors.length = 0;
    this.props.length = 0;
    this.enemies.length = 0;
    this.survivors.length = 0;
    this.rescuedRoles.length = 0;
    this.scenery = null;
    this.radioTimer = 0;
    this.boss = null;

    disposeBranch(this.worldGroup);
    this.world.river = null;
  }

  // Permanent reinforcements derive from existing savings, including legacy saves.
  get veterans() {
    const gold=this.saveData.totalGold;
    return Number(gold>=250)+Number(gold>=1500)+Number(gold>=6000);
  }

  depart() {
    const countdown=!this.departed && this.selectedChapterId===1 && !this.saveData.cleared.length;
    this.departed=true;
    return this.startChapter(this.selectedChapterId,{countdown});
  }

  startEndless() {
    if(this.endless?.record(this)) this.saveProgress();
    return this.startChapter(1,{endless:new EndlessRun()});
  }

  startChallenge(id) {
    const challenge=new Challenge(id,this.saveData.currentLevel);
    return this.startChapter(challenge.chapter,{challenge});
  }

  restart() {
    if(this.challenge) return this.startChallenge(this.challenge.id);
    return this.endless?this.startEndless():this.startChapter(this.currentChapter.id);
  }

  startChapter(chapterId,{endless=null,countdown=false,challenge=null}={}) {
    if(this._disposed || this.fsm.currentStateId==='LOAD_FAILED') return;
    this.input.resetMovement();
    const base = CONFIG.CHAPTERS.find((c) => c.id === chapterId) || CONFIG.CHAPTERS[0];
    const ch = expeditionChapter(base);
    if(this.currentChapter.id!==ch.id || this.selectedDifficulty!==this.activeDiff.id || endless) this.lossStreak=0;
    this.endless=endless;this.challenge=challenge;
    this.countdown=countdown?3:0;
    this.tutorial=!challenge && !endless && base.id===1 && this.selectedDifficulty==='normal' && !this.saveData.cleared.includes(1);
    this.selectedChapterId = ch.id;
    this.currentChapter = ch;

    this._clearLevelEntities();
    return this._prepareScene('PLAYING',()=>this._buildChapter(base,ch,endless));
  }

  _buildChapter(base,ch,endless) {
    this.world.build(ch);

    this.runTime = 0;
    this.kills = 0;
    this.runGold = 0;
    this.bossEngaged = false;
    this.inBossArena = false;
    this.toastTimer = 0;
    this.pendingAirstrikes = [];
    this.pendingMeteors = [];
    this.skillEnergy = 0;
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    const diff=this._getDiff(),carry=endless?.squad;
    this.activeDiff=endless?endless.difficulty(diff):diff;
    const reserve=this.challenge?.id==='solo'?1:ch.startUnits+(this.challenge?0:this.veterans+level(this.saveData,'barracks'));
    this.player = new PlayerGroupController(this.scene, Math.max(reserve,carry?.count || 0), null, this.world.surfaces);
    this.player.damageMult = ch.startingDamage || 1;
    const unlocked=['','NengLiangNanNengLiangQiang','BingNanBingQiang','TeslaArc'];
    const weapon=ch.startingWeapon || carry?.weapon || (!this.challenge && unlocked[level(this.saveData,'arsenal')]);
    if(weapon) this.player.setWeapon(weapon);
    if(carry) {
      this.player.shield=carry.shield;
      this.skillEnergy=carry.energy;
    } else if(!this.challenge && diff.id==='normal' && this.lossStreak>=2) {
      this.player.addShield(Math.min(3,this.lossStreak-1));
    }

    this.subFsm.changeState('GROUND');

    if(!this.challenge && !carry) {
      grantSupport(this,{energy:15*level(this.saveData,'command'),droneDamage:.1*level(this.saveData,'hangar')});
      for(const id of this.saveData.crew || []) grantSupport(this,crewBonus(id,this.saveData.rescues[id]).effects);
    }
    this.cameraPos.set(0,9.5,-10.5);this.cameraLook.set(0,1,10);
    this.camera.position.copy(this.cameraPos);this.camera.lookAt(this.cameraLook);
    if(this.challenge) {
      this.challenge.build(this);
      if(this.challenge.arena) {
        this.interactions.syncOpeningVisibility();this.expedition.syncHud();
        return;
      }
    }
    // 1~8 关精编，其余关卡确定性递进；救援和补给随后按解锁配置生成。
    this.levels.populate(base);
    for(const enemy of this.enemies) this.performance.observe(enemy);
    this.rescues.populate(base);
    this.boss.z = ch.length;
    this.boss.group.position.z = ch.length;
    this.expedition.build(ch);
    this.interactions.syncOpeningVisibility();
    this.guideTargets=!this.challenge && ch.id<=3 && diff.id==='normal' ? [
      ...(this.tutorial ? this.survivors.slice(0,1) : []),
      ...this.gates.filter(g=>g.z<110 && g.isPositive()),
      ...this.props.filter(p=>p.z<110 && (p.kind==='weaponCrate' || p.kind==='iceWall'))
    ].sort((a,b)=>a.z-b.z) : [];

    this.expedition.syncHud();
  }

  _updatePlaying(dt) {
    if (!this.player) return;
    const ch = this.currentChapter;
    const halfW = ch.roadWidth / 2;

    // Let the last impact play out without accepting more hits or rewards.
    if(this.firepower.finale>0) {
      const before=this.firepower.finale;
      this.firepower.finale=Math.max(0,before-dt);
      if(before>.23 && this.firepower.finale<=.23) {
        this.vfx.explode(this.boss.x,2,this.boss.z,{type:'boss',radius:5,scale:1.3});
      }
      this.vfx.update(dt*.55);this.world.updateCamera(dt);
      this.camera.fov-=dt*10;this.camera.updateProjectionMatrix();
      if(!this.firepower.finale) this._completeBattle();
      return;
    }
    // 1. 键盘水平输入
    const moveInput = (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0);
    if (moveInput !== 0) {
      this.player.targetX += moveInput * 10.5 * dt;
    }

    if(this.countdown>0) {
      this.countdown=this.countdown<=dt+1e-9?0:this.countdown-dt;
      this.player.update(dt,0,halfW,0,'GROUND');
      this.interactions.updateGates(0,halfW);
      return;
    }
    this.runTime += dt;
    this.firepower.update(dt);

    this.toastTimer = Math.max(0, this.toastTimer - dt);

    // 2. 前进速度（抵达 Boss 战圈后减速/驻停迎战）
    const distToBoss = this.boss && !this.boss.dead ? this.boss.z - this.player.z : 999;
    this.bosses.engage(this.boss);
    if (distToBoss < BOSS_COMBAT.arenaEntry) this.inBossArena = true;

    let forwardSpeed = this.challenge?.id==='defense'?0:ch.moveSpeed;
    if (this.player.boostTimer > 0) forwardSpeed *= 1.42;
    if (this.subFsm.currentStateId === 'SLIDING') forwardSpeed *= 1.18;
    if (this.bosses.chill > 0) forwardSpeed *= 0.72;
    else if (this.subFsm.currentStateId === 'FLYING') forwardSpeed *= 1.32;
    if (this.inBossArena && this.boss && !this.boss.dead) {
      forwardSpeed = Math.max(0, (distToBoss - BOSS_COMBAT.standOff) * BOSS_COMBAT.settleRate);
    }

    const previousX=this.player.x,previousZ=this.player.z;
    this.player.z += forwardSpeed * dt;
    this.dodge.update(dt);
    this.subFsm.update(dt);

    // 第 4 关前期滑板状态切换
    if (ch.mode === 'GP2003' && this.subFsm.currentStateId === 'GROUND' && this.player.z > 14 && this.player.z < 95) {
      this.subFsm.changeState('SLIDING');
    }

    this.player.update(dt, this.runTime, halfW, (this.player.z-previousZ)/Math.max(.001,dt), this.subFsm.currentStateId);

    // 3. 自动开火 (WeaponBase + Tank + Drones)
    this.enemyAbilities.update(dt,previousX,previousZ);
    if(this._endIfDefeated()) return;
    this.combat.updateShooting(dt);

    // 4. 更新子弹并做扫描碰撞
    this.combat.updateBullets(dt);

    if(this.firepower.finale>0) {this.bosses.clear();return;}

    // 5. 更新门、障碍、奖励球、敌人
    this.interactions.update(dt, halfW, previousX, previousZ);
    if(this._endIfDefeated()) return;
    this.expedition.crossing.update(previousX,previousZ);
    if(this._endIfDefeated()) return;
    this.bosses.update(dt, previousZ);
    if(this._endIfDefeated()) return;
    this.rescues.update(dt);
    this.builds.update(dt);
    this.expedition.update(dt);
    if(this._endIfDefeated() || this.fsm.currentStateId!=='PLAYING') return;

    // 5.5 处理空袭轰炸队列与 BOSS 陨石打击队列
    if (this.pendingAirstrikes && this.pendingAirstrikes.length > 0) {
      for (let i = this.pendingAirstrikes.length - 1; i >= 0; i--) {
        const s = this.pendingAirstrikes[i];
        s.timer -= dt;
        if (s.timer <= 0) {
          this.pendingAirstrikes.splice(i, 1);
          this.combat.airstrikeDrop(s.x, s.z);
        }
      }
    }
    if (this.pendingMeteors && this.pendingMeteors.length > 0) {
      for (let i = this.pendingMeteors.length - 1; i >= 0; i--) {
        const m = this.pendingMeteors[i];
        m.timer -= dt;
        if (m.timer <= 0) {
          this.pendingMeteors.splice(i, 1);
          this.combat.meteorImpact(m.x, m.z);
          if(this._endIfDefeated()) return;
        }
      }
    }

    // 6. VFX 更新
    this.vfx.update(dt);

    // 7. 相机跟随 + 震动 (CameraFollow + CameraImpulse)
    this.world.updateCamera(dt);
    this.skillFx.update(dt);

    // 8. 检查胜负
    if(this._endIfDefeated()) return;
    if (this.boss && this.boss.dead && !this.firepower.finale) {
      this._completeBattle();
    }
  }

  _completeBattle() {
    if(this.challenge?.id==='rush' && this.challenge.round<2) {
      this.expedition.offerBonus('首领击破 · 选择下一战强化');
    } else this.fsm.changeState('VICTORY');
  }

  _endIfDefeated() {
    if(this.player.count>0) return false;
    this.fsm.changeState('DEFEAT');return true;
  }

  _loop(now) {
    if (this._disposed) return;
    if(document.hidden) {this._handleVisibility();return;}
    this._frameId=requestAnimationFrame(this._loop);
    const beforeState=this.fsm.currentStateId,profile=this.quality.profile;
    const fps=beforeState==='LOBBY'?profile.idleFPS:beforeState==='PLAYING'?profile.fps:30;
    const frameDt=this.frameClock.tick(now,fps);if(frameDt===null) return;
    const dt=beforeState!=='PLAYING'?frameDt:frameDt*(this.firepower.slow>0?.42:this.dodge.slowTime>0?.58:1);
    this.renderStats.frames++;
    if(beforeState==='LOADING' || beforeState==='LOAD_FAILED') {
      this.ui.interface.render();
      return;
    }
    const workStarted=performance.now();this._lastTime=now;
    const animated=beforeState==='PLAYING' || beforeState==='LOBBY';

    if (animated && this.portalRings && this.portalRings.length >= 2) {
      this.portalRings[0].rotation.z += dt * 1.1;
      this.portalRings[1].rotation.z -= dt * 1.8;
    }

    if(beforeState==='PLAYING') {
      this._simulationTime+=dt;
      // Combat stays at 60 Hz even when the GPU renders at 30 Hz.
      while(this._simulationTime+1e-9>=1/60 && this.fsm.currentStateId==='PLAYING') {
        this.fsm.update(1/60);this._simulationTime-=1/60;
        this.renderStats.simulationSteps++;
      }
      if(this.fsm.currentStateId!=='PLAYING') this._simulationTime=0;
    } else {this._simulationTime=0;if(beforeState==='LOBBY') this.fsm.update(dt);}
    if(animated) this.world.updateEnvironment(dt);
    if (this.scenery && animated) {
      this.scenery.update(dt, this.runTime, this.player ? this.player.z : 0);
    }
    if (this.skyGroup) {
      this.skyGroup.position.z = this.camera.position.z;
    }
    const state=this.fsm.currentStateId;
    const assetsChanged=this._renderAssetRevision!==this.assets.revision;
    if(animated || this._sceneDirty || this._renderedState!==state || assetsChanged) {
      this.player?.updateSupportVisibility(this.camera,dt);
      this.world.updateVisibility(this.camera.position.z+10);
      if(assetsChanged) this.world.river?.reflections.invalidate();
      this.renderScene();
      this.renderStats.sceneFrames++;
      this._sceneDirty=false;this._renderedState=state;this._renderAssetRevision=this.assets.revision;
    }

    const isPlaying = this.fsm.currentStateId === 'PLAYING';
    if(isPlaying || this._hudWasPlaying || this._hudDirty) this.hud.render(dt, {
      active: isPlaying && !!this.player,
      camera: this.camera,
      player: this.player,
      boss: this.boss,
      bossVisible: this.bossEngaged,
      countdown:this.countdown,firepower:this.firepower,
      gate:this.interactions.selectedGate,
      guide:this.guideTargets?.find(t=>!t.rescued && !t.missed && !t.dead && !t.passed && !t.consumed && t.z>this.player.z+1 && t.z<this.player.z+30),
      progress: this.player ? this.player.z / Math.max(1, this.currentChapter.length) : 0,
      expeditionActive: this.expedition.stages.length > 0,
      phaseLabel: this.gp2003PhaseLabel,
      hudTopInset: this.ui.interface.hudInset,
      radioActive: this.radioTimer > 0,
      elapsed: this.runTime
    });
    this._hudWasPlaying=isPlaying;this._hudDirty=false;

    this.ui.interface.render();
    this.ui.upgradePicker.render(dt);
    this.quality.sample(frameDt,(performance.now()-workStarted)/1000);
  }

  saveProgress() {
    this.saveStore.write(this.saveData);
  }

  renderScene() {
    // A volley can change a panel many times; paint/upload only its final state.
    for(const gate of this.gates) gate.flushVisual();
    for(const door of this.doors) door.flushVisual();
    // Physics stays at 60Hz; billboards/transforms only need the frame we draw.
    this.bullets.syncVisual(this.camera);
    this.world.updateSun(this.player?.z || 0);
    updateVisibleMatrices(this.scene);
    this.effectBatches.prepare();
    // Include reflection and shadow passes; nested Reflector renders must not
    // reset counters partway through the main frame.
    this.renderer.info?.reset();
    this.renderer.render(this.scene,this.camera);
  }

  destroy() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._frameId !== null) cancelAnimationFrame(this._frameId);
    this.input.resetMovement();
    this.input.events.dispose();
    this.ui.dispose();
    this._clearLevelEntities();
    disposeBranch(this.scene);
    this.skillFxArt.dispose();
    this.bossFxArt?.dispose();this.bossMotionFields?.dispose();this.enemyMotionFields?.dispose();
    this.world.dispose();
    this.environmentTarget?.dispose();
    this.renderer.dispose();
  }
}

export { GameApp };
