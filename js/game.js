(function (global) {
  'use strict';

  const DLY = (global.DLY = global.DLY || {});

  class GameApp {
    constructor() {
      this.threeCanvas = document.getElementById('three-canvas');
      this.hudCanvasEl = document.getElementById('hud-canvas');

      if (!global.THREE) {
        document.getElementById('three-error-banner').classList.remove('hidden');
        return;
      }

      this.events = new DLY.EventBus();
      this.fsm = new DLY.FSM();
      this.subFsm = new DLY.FSM();
      this.hud = new DLY.HudCanvas(this.hudCanvasEl);

      this.saveData = this._loadSave();
      this.selectedChapterId = this.saveData.currentLevel || 1;
      this.selectedDifficulty = this.saveData.difficulty || 'normal';
      this.activeDiff = this._getDiff();
      this.currentChapter = DLY.CONFIG.CHAPTERS[0];
      this.pendingAirstrikes = [];
      this.pendingMeteors = [];
      this.skillEnergy = 0;
      this.surfaceScrollSpeed = 0.14;

      // 渲染器与场景（开启 sRGB 输出与 ACES 电影级色调映射，告别生硬色块）
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.threeCanvas,
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(2, global.devicePixelRatio || 1));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;
      if (THREE.ACESFilmicToneMapping) {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;
      }

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#1B3661');
      this.scene.fog = new THREE.Fog('#4E82B4', 44, 145);

      this.camera = new THREE.PerspectiveCamera(50, 1, 0.5, 280);
      this.cameraPos = new THREE.Vector3(0, 9.5, -10.5);
      this.cameraLook = new THREE.Vector3(0, 1.0, 10);
      this.shakeTime = 0;
      this.shakeMag = 0;
      this.waterTex = null;
      this.portalRings = [];

      this._setupEnvironment();
      this._setupLights();

      // 动态场景容器
      this.worldGroup = new THREE.Group();
      this.scene.add(this.worldGroup);

      this.bullets = new DLY.BulletPool(this.scene);
      this.vfx = new DLY.VFXSystem(this.scene);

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
      this._bindUI();
      this._bindInput();
      this._handleResize();

      DLY.Textures.preloadGameAssets();
      this._renderDifficultyPills();
      this._syncStartOverlay();
      this.fsm.changeState('LOBBY');

      this._lastTime = performance.now();
      this._loop = this._loop.bind(this);
      requestAnimationFrame(this._loop);
    }

    _getDiff() {
      const diffs = DLY.CONFIG.DIFFICULTIES || {};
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

    _loadSave() {
      const def = { cleared: [], totalGold: 0, difficulty: 'normal', currentLevel: 1 };
      try {
        const raw = global.localStorage && global.localStorage.getItem(DLY.CONFIG.STORAGE_KEY);
        if (!raw) return def;
        const parsed = JSON.parse(raw);
        const diff = DLY.CONFIG.DIFFICULTIES && DLY.CONFIG.DIFFICULTIES[parsed.difficulty] ? parsed.difficulty : 'normal';
        const maxLv = (DLY.CONFIG.CHAPTERS && DLY.CONFIG.CHAPTERS.length) || 50;
        const curLv = Math.max(1, Math.min(maxLv, Number(parsed.currentLevel) || 1));
        return {
          cleared: Array.isArray(parsed.cleared) ? parsed.cleared : [],
          totalGold: Number(parsed.totalGold) || 0,
          difficulty: diff,
          currentLevel: curLv
        };
      } catch (_) {
        return def;
      }
    }

    _writeSave() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(DLY.CONFIG.STORAGE_KEY, JSON.stringify(this.saveData));
        }
      } catch (_) {}
    }

    _setupEnvironment() {
      if (!THREE.PMREMGenerator) return;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const sky = new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 12),
        new THREE.MeshBasicMaterial({
          map: DLY.Textures.createSkyTexture('#3869A8', '#89C4F4', '#E8F4FF'),
          side: THREE.BackSide
        })
      );
      const sunBulb = new THREE.Mesh(
        new THREE.SphereGeometry(2.5, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#FFF6D6' })
      );
      sunBulb.position.set(10, 14, -8);
      envScene.add(sky, sunBulb);

      const rt = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = rt.texture;
      pmrem.dispose();
    }

    _setupLights() {
      const hemi = new THREE.HemisphereLight('#E4F3FF', '#2C3F5E', 0.95);
      this.scene.add(hemi);

      this.sunLight = new THREE.DirectionalLight('#FFF5E0', 1.3);
      this.sunLight.position.set(14, 28, -10);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 85;
      const d = 16;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      const rim = new THREE.DirectionalLight('#6CC8FF', 0.65);
      rim.position.set(-14, 14, 24);
      this.scene.add(rim);
    }

    _initStateMachines() {
      this.fsm
        .addState('LOBBY', {
          onEnter: () => {
            this.selectedChapterId = this.saveData.currentLevel || 1;
            const ch = DLY.CONFIG.CHAPTERS[this.selectedChapterId - 1] || DLY.CONFIG.CHAPTERS[0];
            this.currentChapter = ch;
            this._clearLevelEntities();
            this._buildBridgeEnvironment(ch);
            this.player = new DLY.PlayerGroupController(this.scene, ch.startUnits, () => {});
            this._showScreen('lobby');
            this._syncStartOverlay();
          },
          onUpdate: (dt) => {
            // 实时展示整装待发的小队与大桥战场，轻柔呼吸运镜
            const t = performance.now() * 0.001;
            const halfW = (this.currentChapter ? this.currentChapter.roadWidth : 8) * 0.5;
            if (this.player) {
              this.player.update(dt, t, halfW, 0, 'LOBBY');
            }
            if (this.waterTex) {
              this.waterTex.offset.y -= dt * 0.14;
            }
            this.camera.position.set(Math.sin(t * 0.45) * 1.4, 7.6, -9.2 + Math.cos(t * 0.45) * 0.7);
            this.camera.lookAt(0, 1.15, 11);
            this.vfx.update(dt);
          }
        })
        .addState('PLAYING', {
          onEnter: () => {
            this._showScreen('playing');
          },
          onUpdate: (dt) => {
            this._updatePlaying(dt);
          }
        })
        .addState('PAUSED', {
          onEnter: () => {
            this._showScreen('paused');
          }
        })
        .addState('VICTORY', {
          onEnter: () => {
            DLY.Audio.playVictory();
            if (!this.saveData.cleared.includes(this.currentChapter.id)) {
              this.saveData.cleared.push(this.currentChapter.id);
            }
            const total = DLY.CONFIG.CHAPTERS.length;
            if (this.currentChapter.id >= (this.saveData.currentLevel || 1)) {
              this.saveData.currentLevel = Math.min(total, this.currentChapter.id + 1);
              this.selectedChapterId = this.saveData.currentLevel;
            }
            this.saveData.totalGold += this.runGold;
            this._writeSave();
            this._showResult(true);
          },
          onUpdate: (dt) => {
            this.vfx.update(dt);
          }
        })
        .addState('DEFEAT', {
          onEnter: () => {
            DLY.Audio.playDefeat();
            this.saveData.totalGold += Math.floor(this.runGold * 0.5);
            this._writeSave();
            this._showResult(false);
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
            DLY.Audio.playJump();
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
              this._triggerShake(0.24, 0.35);
            }
          },
          onUpdate: (_dt, sec) => {
            if (sec >= 0.45) {
              this.subFsm.changeState('GROUND');
            }
          }
        });
    }

    _bindUI() {
      this.dom = {
        topHud: document.getElementById('top-hud'),
        levelText: document.getElementById('hud-level-text'),
        squadCount: document.getElementById('hud-squad-count'),
        goldCount: document.getElementById('hud-gold-count'),
        weaponDot: document.getElementById('hud-weapon-dot'),
        weaponName: document.getElementById('hud-weapon-name'),
        shieldPill: document.getElementById('hud-shield-pill'),
        shieldCount: document.getElementById('hud-shield-count'),
        dronePill: document.getElementById('hud-drone-pill'),
        droneCount: document.getElementById('hud-drone-count'),
        rescueCount: document.getElementById('hud-rescue-count'),
        radio: document.getElementById('rescue-radio'),
        radioName: document.getElementById('radio-name'),
        radioMessage: document.getElementById('radio-message'),
        radioPortrait: document.getElementById('radio-portrait'),
        supportRoster: document.getElementById('support-roster'),
        resRescues: document.getElementById('res-rescues'),
        skillDock: document.getElementById('skill-dock'),
        btnSkill: document.getElementById('btn-skill'),
        skillFill: document.getElementById('skill-fill'),
        skillText: document.getElementById('skill-text'),
        btnFormation: document.getElementById('btn-formation'),
        btnMute: document.getElementById('btn-mute'),
        btnPause: document.getElementById('btn-pause'),
        btnHome: document.getElementById('btn-home'),
        weaponToast: document.getElementById('weapon-toast'),
        toastBadge: document.getElementById('toast-badge'),
        toastTitle: document.getElementById('toast-title'),
        toastDesc: document.getElementById('toast-desc'),
        startOverlay: document.getElementById('start-overlay'),
        startStageBadge: document.getElementById('start-stage-badge'),
        difficultyPills: document.getElementById('difficulty-pills'),
        btnStartSelected: document.getElementById('btn-start-selected'),
        btnLobbyMute: document.getElementById('btn-lobby-mute'),
        pauseModal: document.getElementById('pause-modal'),
        pauseInfo: document.getElementById('pause-level-info'),
        btnResume: document.getElementById('btn-resume'),
        btnRestartPaused: document.getElementById('btn-restart-paused'),
        btnLobbyPaused: document.getElementById('btn-lobby-paused'),
        resultModal: document.getElementById('result-modal'),
        resultBox: document.getElementById('result-box'),
        resultBadge: document.getElementById('result-badge'),
        resultTitle: document.getElementById('result-title'),
        resultSubtitle: document.getElementById('result-subtitle'),
        resKills: document.getElementById('res-kills'),
        resMaxSquad: document.getElementById('res-max-squad'),
        resGold: document.getElementById('res-gold'),
        resTime: document.getElementById('res-time'),
        btnNextLevel: document.getElementById('btn-next-level'),
        btnRetry: document.getElementById('btn-retry'),
        btnResultLobby: document.getElementById('btn-result-lobby')
      };

      const syncMuteButtons = () => {
        const m = DLY.Audio.muted;
        this.dom.btnMute.textContent = m ? '🔇' : '🔊';
        this.dom.btnLobbyMute.textContent = m ? '🔇' : '🔊';
      };
      syncMuteButtons();

      this.dom.btnMute.addEventListener('click', () => {
        DLY.Audio.toggleMute();
        syncMuteButtons();
      });
      this.dom.btnLobbyMute.addEventListener('click', (e) => {
        e.stopPropagation();
        DLY.Audio.toggleMute();
        syncMuteButtons();
      });

      this.dom.btnFormation.addEventListener('click', () => {
        if (!this.player) return;
        const mode = this.player.toggleFormation();
        this.dom.btnFormation.textContent = mode === 'circle' ? '阵形: 圆形' : '阵形: 三角';
      });

      this.dom.btnStartSelected.addEventListener('click', (e) => {
        e.stopPropagation();
        DLY.Audio.unlock();
        this.startChapter(this.selectedChapterId);
      });

      // 点击开始界面任意空白区域立即进入战斗
      this.dom.startOverlay.addEventListener('pointerdown', (e) => {
        if (this.fsm.currentStateId !== 'LOBBY') return;
        if (e.target.closest('button') || e.target.closest('.start-bottom')) return;
        DLY.Audio.unlock();
        this.startChapter(this.selectedChapterId);
      });

      this.dom.btnPause.addEventListener('click', () => {
        if (this.fsm.currentStateId === 'PLAYING') {
          this.fsm.changeState('PAUSED');
        }
      });

      this.dom.btnResume.addEventListener('click', () => {
        if (this.fsm.currentStateId === 'PAUSED') {
          this.fsm.changeState('PLAYING');
        }
      });

      this.dom.btnRestartPaused.addEventListener('click', () => {
        this.startChapter(this.currentChapter.id);
      });

      this.dom.btnHome.addEventListener('click', () => {
        this.fsm.changeState('LOBBY');
      });
      this.dom.btnLobbyPaused.addEventListener('click', () => {
        this.fsm.changeState('LOBBY');
      });
      this.dom.btnResultLobby.addEventListener('click', () => {
        this.fsm.changeState('LOBBY');
      });

      this.dom.btnRetry.addEventListener('click', () => {
        this.startChapter(this.currentChapter.id);
      });

      this.dom.btnNextLevel.addEventListener('click', () => {
        const nextId = (this.currentChapter.id % DLY.CONFIG.CHAPTERS.length) + 1;
        this.startChapter(nextId);
      });

      if (this.dom.btnSkill) {
        this.dom.btnSkill.addEventListener('click', (e) => {
          e.stopPropagation();
          this._activateOrbitalSkill();
        });
      }
    }

    _bindInput() {
      const shell = document.getElementById('game-shell');

      shell.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || e.target.closest('.start-bottom') || e.target.closest('.modal-box')) return;
        DLY.Audio.unlock();
        if (this.fsm.currentStateId === 'LOBBY') {
          this.startChapter(this.selectedChapterId);
          return;
        }
        if (this.fsm.currentStateId !== 'PLAYING') return;
        this.pointerActive = true;
        this.pointerLastX = e.clientX;
      });

      global.addEventListener('pointermove', (e) => {
        if (!this.pointerActive || this.fsm.currentStateId !== 'PLAYING' || !this.player) return;
        const dx = e.clientX - this.pointerLastX;
        this.pointerLastX = e.clientX;
        const sensitivity = (this.currentChapter.roadWidth / Math.max(320, global.innerWidth * 0.56));
        // 相机从 -Z 看向 +Z，屏幕向右对应世界 -X
        this.player.targetX -= dx * sensitivity;
      });

      const endPointer = () => {
        this.pointerActive = false;
      };
      global.addEventListener('pointerup', endPointer);
      global.addEventListener('pointercancel', endPointer);

      global.addEventListener('keydown', (e) => {
        if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && this.fsm.currentStateId === 'LOBBY') {
          e.preventDefault();
          DLY.Audio.unlock();
          this.startChapter(this.selectedChapterId);
          return;
        }
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = true;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = true;

        if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat && this.fsm.currentStateId === 'PLAYING') {
          e.preventDefault();
          this._activateOrbitalSkill();
        }
        if (e.code === 'KeyF' && this.fsm.currentStateId === 'PLAYING' && this.player) {
          const mode = this.player.toggleFormation();
          this.dom.btnFormation.textContent = mode === 'circle' ? '阵形: 圆形' : '阵形: 三角';
        }
        if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
          if (this.fsm.currentStateId === 'PLAYING') this.fsm.changeState('PAUSED');
          else if (this.fsm.currentStateId === 'PAUSED') this.fsm.changeState('PLAYING');
        }
        if (e.code === 'KeyR' && !e.repeat && (this.fsm.currentStateId === 'PLAYING' || this.fsm.currentStateId === 'DEFEAT' || this.fsm.currentStateId === 'VICTORY')) {
          this.startChapter(this.currentChapter.id);
        }
        if (e.code === 'KeyM' && !e.repeat) {
          const m = DLY.Audio.toggleMute();
          this.dom.btnMute.textContent = m ? '🔇' : '🔊';
          this.dom.btnLobbyMute.textContent = m ? '🔇' : '🔊';
        }
      });

      global.addEventListener('keyup', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
      });

      global.addEventListener('resize', () => this._handleResize());
    }

    _handleResize() {
      const w = this.threeCanvas.clientWidth || global.innerWidth;
      const h = this.threeCanvas.clientHeight || global.innerHeight;
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      this.hud.resize();
    }

    _showScreen(screen) {
      this.dom.startOverlay.classList.toggle('hidden', screen !== 'lobby');
      this.dom.topHud.classList.toggle('hidden', screen === 'lobby');
      this.dom.pauseModal.classList.toggle('hidden', screen !== 'paused');
      this.dom.resultModal.classList.toggle('hidden', screen !== 'result');
      if (this.dom.skillDock) {
        this.dom.skillDock.classList.toggle('hidden', screen !== 'playing');
      }
      if (screen !== 'playing') {
        this.dom.weaponToast.classList.add('hidden');
      }
      this.dom.radio.classList.toggle('hidden', screen !== 'playing' || !(this.radioTimer > 0));
      this.dom.supportRoster.classList.toggle('hidden', screen === 'lobby');
    }

    _renderDifficultyPills() {
      const container = this.dom.difficultyPills;
      if (!container || !DLY.CONFIG.DIFFICULTIES) return;
      container.innerHTML = '';

      for (const diff of Object.values(DLY.CONFIG.DIFFICULTIES)) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.dataset.diff = diff.id;
        pill.className = 'diff-pill' + (diff.id === this.selectedDifficulty ? ' active' : '');
        pill.textContent = diff.name;

        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          this.selectedDifficulty = diff.id;
          this.saveData.difficulty = diff.id;
          this._writeSave();
          this._renderDifficultyPills();
        });
        container.appendChild(pill);
      }
    }

    _syncStartOverlay() {
      const total = DLY.CONFIG.CHAPTERS.length;
      const lv = Math.max(1, Math.min(total, this.saveData.currentLevel || this.selectedChapterId || 1));
      this.selectedChapterId = lv;
      const ch = DLY.CONFIG.CHAPTERS[lv - 1] || DLY.CONFIG.CHAPTERS[0];
      const themeTitle = ch.name.replace(/^第\s*\d+\s*关\s*·\s*/, '');
      if (this.dom.startStageBadge) {
        this.dom.startStageBadge.textContent = `第 ${ch.id} / ${total} 关 · ${themeTitle}`;
      }
      if (this.dom.btnStartSelected) {
        this.dom.btnStartSelected.textContent = `▶ 开始第 ${ch.id} 关`;
      }
    }

    _showResult(isVictory) {
      this._showScreen('result');
      this.dom.resultBox.classList.toggle('victory', isVictory);
      this.dom.resultBox.classList.toggle('defeat', !isVictory);
      this.dom.resultBadge.textContent = isVictory ? 'VICTORY' : 'DEFEAT';
      this.dom.resultTitle.textContent = isVictory ? '胜利通关！' : '落地成盒';
      this.dom.resultSubtitle.textContent = isVictory
        ? `${this.currentChapter.name} 挑战成功！`
        : '小队全员阵亡，重新集结火力再战一次吧！';

      this.dom.resKills.textContent = this.kills.toString();
      this.dom.resMaxSquad.textContent = (this.player ? this.player.maxReachedCount : 1).toString();
      this.dom.resGold.textContent = (isVictory ? this.runGold : Math.floor(this.runGold * 0.5)).toString();
      this.dom.resTime.textContent = `${this.runTime.toFixed(1)}s`;
      this.dom.resRescues.textContent = `${this.rescuedRoles.length} / ${this.survivors.length}`;

      this.dom.btnNextLevel.textContent = this.currentChapter.id < DLY.CONFIG.CHAPTERS.length ? '下一关' : '重玩第 1 关';
      this.dom.btnNextLevel.classList.toggle('hidden', !isVictory);
    }

    _showToast(badge, title, desc) {
      this.dom.toastBadge.textContent = badge;
      this.dom.toastTitle.textContent = title;
      this.dom.toastDesc.textContent = desc || '';
      this.dom.weaponToast.style.top = `${Math.max(112, (this.dom.topHud.offsetHeight || 0) + 76)}px`;
      this.dom.weaponToast.classList.remove('hidden');
      this.toastTimer = 2.4;
    }

    _syncTopHud() {
      if (!this.player) return;
      const wcfg = DLY.CONFIG.WEAPONS[this.player.weaponId] || DLY.CONFIG.WEAPONS.PuTongiNanAK;
      const diff = this.activeDiff || this._getDiff();
      this.dom.levelText.textContent = `第 ${this.currentChapter.id}/${DLY.CONFIG.CHAPTERS.length} 关 · ${diff.name}`;
      this.dom.squadCount.textContent = this.player.count.toString();
      this.dom.goldCount.textContent = this.runGold.toString();
      this.dom.rescueCount.textContent = `${this.rescuedRoles.length}/${this.survivors.length}`;
      for (const item of this.dom.supportRoster.querySelectorAll('[data-role]')) {
        item.classList.toggle('rescued', this.rescuedRoles.includes(item.dataset.role));
      }
      this.dom.weaponName.textContent = wcfg.name;
      this.dom.weaponDot.style.background = wcfg.color;
      this.dom.weaponDot.style.color = wcfg.color;
      if (this.dom.shieldPill) {
        this.dom.shieldPill.classList.toggle('hidden', this.player.shield <= 0);
        this.dom.shieldCount.textContent = this.player.shield.toString();
      }
      if (this.dom.dronePill) {
        this.dom.dronePill.classList.toggle('hidden', this.player.droneCount <= 0);
        this.dom.droneCount.textContent = this.player.droneCount.toString();
      }
      this._syncSkillUi();
      this.dom.btnFormation.textContent = this.player.formationMode === 'circle' ? '阵形: 圆形' : '阵形: 三角';
    }

    _syncSkillUi() {
      if (!this.dom.btnSkill) return;
      const pct = Math.max(0, Math.min(100, Math.floor(this.skillEnergy || 0)));
      const ready = pct >= 100;
      if (this.dom.skillFill) this.dom.skillFill.style.width = `${pct}%`;
      if (this.dom.skillText) this.dom.skillText.textContent = ready ? '⚡ 轨道轰炸 就绪!' : `⚡ 充能 ${pct}%`;
      this.dom.btnSkill.classList.toggle('ready', ready);
    }

    _clearLevelEntities() {
      this.bullets.clear();
      this.vfx.clear();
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

      DLY.WorldArt.disposeBranch(this.worldGroup);
    }

    _buildBridgeEnvironment(chapter) {
      DLY.WorldArt.disposeBranch(this.worldGroup);
      this.portalRings = [];

      const biome = (DLY.CONFIG.BIOMES && DLY.CONFIG.BIOMES[chapter.biome]) || (DLY.CONFIG.BIOMES && DLY.CONFIG.BIOMES.harbor) || {
        id: 'harbor',
        surface: 'water',
        railColor: '#AEBBD1',
        guideColor: '#0BF8FE',
        lampColor: '#8BF7FF',
        postColor: '#4E6284',
        sunColor: '#FFF5E0',
        skyTop: chapter.skyTop,
        skyBottom: chapter.skyBottom,
        fogColor: chapter.fogColor,
        scrollSpeed: 0.14
      };

      this.scene.background = new THREE.Color(chapter.skyTop || biome.skyTop);
      this.scene.fog = new THREE.Fog(chapter.fogColor || biome.fogColor, 46, 155);
      if (this.sunLight) {
        this.sunLight.color.set(biome.sunColor || '#FFF5E0');
      }
      this.surfaceScrollSpeed = biome.scrollSpeed || 0.14;

      const totalLen = chapter.length + 45;
      const roadW = chapter.roadWidth;

      // 天空盒随相机 Z 轴同步移动，避免长关卡裁剪与边缘接缝
      this.skyGroup = new THREE.Group();
      this.worldGroup.add(this.skyGroup);

      const skyTex = DLY.Textures.createSkyTexture(chapter.skyTop || biome.skyTop, chapter.fogColor || biome.fogColor, chapter.skyBottom || biome.skyBottom);
      skyTex.userData.levelOwned = true;
      const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(225, 28, 18),
        new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
      );
      skyDome.position.set(0, 10, 0);
      this.skyGroup.add(skyDome);

      const glowTex = DLY.Textures.createGlowSpriteTexture();

      if (biome.id === 'orbital_deck') {
        // 太空轨道地图：生成环绕 3D 星尘粒子与深空星云光团
        for (let i = 0; i < 65; i++) {
          const ang = (i / 65) * Math.PI * 2;
          const dist = 120 + (i % 5) * 14;
          const star = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: i % 3 === 0 ? '#0BF8FE' : i % 5 === 0 ? '#FFD23F' : '#C8E8FF',
              transparent: true,
              opacity: 0.55 + (i % 4) * 0.1,
              fog: false
            })
          );
          const sc = 2.4 + (i % 4) * 1.4;
          star.scale.set(sc, sc, 1);
          star.position.set(Math.cos(ang) * dist, 18 + (i % 7) * 9, Math.sin(ang) * dist);
          this.skyGroup.add(star);
        }
      }

      const skyHorizon = new THREE.Mesh(
        new THREE.CylinderGeometry(190, 190, 118, 64, 1, true),
        new THREE.MeshBasicMaterial({
          map: DLY.WorldArt.horizonTexture(biome.id), side: THREE.BackSide,
          transparent: true, fog: false, depthWrite: false, toneMapped: false
        })
      );
      skyHorizon.position.set(0, 39, 0);
      this.skyGroup.add(skyHorizon);

      const sunDisc = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: biome.id === 'lava_foundry' ? '#FF7B00' : biome.id === 'neon_cyber' ? '#FF2A85' : biome.id === 'orbital_deck' ? '#4DE8FF' : '#FFF2CC',
          transparent: true,
          opacity: 0.72,
          fog: false
        })
      );
      sunDisc.scale.set(42, 42, 1);
      sunDisc.position.set(-28, 42, 170);
      this.skyGroup.add(sunDisc);

      // 动态地形表面（海洋 / 熔岩河 / 冰川 / 赛博网格 / 峡谷 / 沙海 / 酸液 / 星穹深空）
      this.waterTex = DLY.Textures.createSurfaceTexture(biome.id);
      this.waterTex.repeat.set(20, (totalLen + 260) / 14);
      const surfaceMatOpts = {
        map: this.waterTex,
        roughness: biome.id === 'harbor' || biome.id === 'arctic_glacier' || biome.id === 'neon_cyber' ? 0.22 : 0.72,
        metalness: biome.id === 'neon_cyber' || biome.id === 'orbital_deck' ? 0.42 : 0.18
      };
      if (biome.id === 'lava_foundry') {
        surfaceMatOpts.emissive = new THREE.Color('#FF4500');
        surfaceMatOpts.emissiveMap = this.waterTex;
        surfaceMatOpts.emissiveIntensity = 0.55;
      } else if (biome.id === 'toxic_swamp') {
        surfaceMatOpts.emissive = new THREE.Color('#1FD655');
        surfaceMatOpts.emissiveMap = this.waterTex;
        surfaceMatOpts.emissiveIntensity = 0.36;
      } else if (biome.id === 'neon_cyber') {
        surfaceMatOpts.emissive = new THREE.Color('#2D186B');
        surfaceMatOpts.emissiveMap = this.waterTex;
        surfaceMatOpts.emissiveIntensity = 0.45;
      }
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(360, totalLen + 260),
        new THREE.MeshStandardMaterial(surfaceMatOpts)
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, -6.5, totalLen / 2);
      this.worldGroup.add(water);

      // 主题化桥面道路
      const roadTex = DLY.Textures.createRoadTexture(chapter.lanes, biome.id);
      roadTex.repeat.set(1, totalLen / 9);
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(roadW, 0.72, totalLen),
        new THREE.MeshStandardMaterial({ map: roadTex, roughness: biome.id === 'arctic_glacier' ? 0.32 : 0.7, metalness: biome.id === 'orbital_deck' ? 0.3 : 0.1 })
      );
      road.position.set(0, -0.36, totalLen / 2 - 14);
      road.receiveShadow = true;
      this.worldGroup.add(road);

      // 两侧护栏与主题发光导引条
      const railMat = new THREE.MeshStandardMaterial({ color: biome.railColor, metalness: 0.52, roughness: 0.34 });
      const guideMat = new THREE.MeshBasicMaterial({ color: biome.guideColor });
      const curbGeo = new THREE.BoxGeometry(0.42, 0.46, totalLen);
      const railCylGeo = new THREE.CylinderGeometry(0.08, 0.08, totalLen, 10);
      railCylGeo.rotateX(Math.PI / 2);

      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(curbGeo, railMat);
        curb.position.set(side * (roadW / 2 + 0.21), 0.22, totalLen / 2 - 14);
        const topRail = new THREE.Mesh(railCylGeo, railMat);
        topRail.position.set(side * (roadW / 2 + 0.22), 0.78, totalLen / 2 - 14);
        const guide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, totalLen), guideMat);
        guide.position.set(side * (roadW / 2 + 0.02), 0.44, totalLen / 2 - 14);
        this.worldGroup.add(curb, topRail, guide);
      }

      // 主题化路灯、桥墩、跨桥门架与沿线地标
      const postMat = new THREE.MeshStandardMaterial({ color: biome.postColor, metalness: 0.52, roughness: 0.34 });
      const cableMat = new THREE.MeshStandardMaterial({ color: '#C2D4EC', metalness: 0.72, roughness: 0.25 });
      const lampMat = new THREE.MeshBasicMaterial({ color: biome.lampColor });
      const pierMat = new THREE.MeshStandardMaterial({ color: '#2B3852', roughness: 0.75 });
      const buildingTex = DLY.Textures.createBuildingTexture(biome.id);
      const bldMat = new THREE.MeshStandardMaterial({ map: buildingTex, roughness: 0.45, metalness: 0.25 });
      const rockMat = new THREE.MeshStandardMaterial({
        color: biome.id === 'lava_foundry' ? '#2B1B1A' : biome.id === 'desert_ruins' ? '#B98C4B' : '#7D422E',
        roughness: 0.85,
        metalness: 0.05
      });
      const iceSceneryMat = new THREE.MeshStandardMaterial({
        color: '#A8F0FF',
        emissive: '#146B96',
        emissiveIntensity: 0.25,
        roughness: 0.16,
        transparent: true,
        opacity: 0.9
      });
      const bioSiloMat = new THREE.MeshStandardMaterial({
        color: '#254D32',
        emissive: '#22FF66',
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.45
      });

      for (let z = -6; z <= totalLen - 14; z += 16) {
        for (const side of [-1, 1]) {
          const px = side * (roadW / 2 + 0.32);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.8, 10), postMat);
          post.position.set(px, 1.4, z);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), lampMat);
          lamp.position.set(px - side * 0.18, 2.85, z);
          this.worldGroup.add(post, lamp);

          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 7.2, 12), pierMat);
          pier.position.set(side * (roadW / 2 - 0.55), -3.8, z);
          this.worldGroup.add(pier);
        }

        // 每隔 56m 树立主题化桥梁门架（横梁保持 >= 13.4m 高以防滑翔机位遮挡）
        if (Math.abs((z + 6) % 56) < 1) {
          const towerH = 14.8;
          if (biome.id === 'orbital_deck') {
            const arch = new THREE.Mesh(new THREE.TorusGeometry(roadW * 0.58 + 0.6, 0.22, 10, 28, Math.PI), guideMat);
            arch.position.set(0, 7.2, z);
            this.worldGroup.add(arch);
          } else {
            for (const side of [-1, 1]) {
              const tx = side * (roadW / 2 + 0.75);
              const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, towerH, 12), postMat);
              col.position.set(tx, towerH / 2 - 0.5, z);
              const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), lampMat);
              beacon.position.set(tx, towerH - 0.2, z);
              this.worldGroup.add(col, beacon);

              if (biome.id === 'harbor' || biome.id === 'arctic_glacier') {
                for (const dir of [-1, 1]) {
                  for (const k of [1, 2]) {
                    const start = new THREE.Vector3(tx, towerH - 1.4 - k * 1.5, z);
                    const end = new THREE.Vector3(side * (roadW / 2 + 0.25), 0.75, z + dir * (7 * k));
                    const len = start.distanceTo(end);
                    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, len, 6), cableMat);
                    cable.position.copy(start).add(end).multiplyScalar(0.5);
                    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
                    this.worldGroup.add(cable);
                  }
                }
              }
            }
            const beam = new THREE.Mesh(
              new THREE.CapsuleGeometry(0.24, roadW + 1.4, 4, 10),
              biome.id === 'neon_cyber' || biome.id === 'lava_foundry' ? guideMat : postMat
            );
            beam.rotation.z = Math.PI / 2;
            beam.position.set(0, towerH - 1.2, z);
            this.worldGroup.add(beam);
          }
        }

        // 远景主题地标群（高楼 / 冰山 / 峡谷岩柱 / 火山锥 / 生化罐 / 太空陨石）
        if (Math.random() > 0.28) {
          const side = Math.random() > 0.5 ? 1 : -1;
          const distX = side * (roadW / 2 + 14 + Math.random() * 18);
          if (biome.id === 'arctic_glacier') {
            const ih = 10 + Math.random() * 18;
            const berg = new THREE.Mesh(new THREE.ConeGeometry(3.2 + Math.random() * 3.5, ih, 6), iceSceneryMat);
            berg.position.set(distX, ih / 2 - 6.5, z);
            this.worldGroup.add(berg);
          } else if (biome.id === 'sunset_canyon' || biome.id === 'desert_ruins' || biome.id === 'lava_foundry') {
            const rh = 11 + Math.random() * 20;
            const mesa = new THREE.Mesh(new THREE.ConeGeometry(3.8 + Math.random() * 3.6, rh, biome.id === 'desert_ruins' ? 4 : 7), rockMat);
            mesa.position.set(distX, rh / 2 - 6.5, z);
            this.worldGroup.add(mesa);
            if (biome.id === 'lava_foundry' && Math.random() > 0.5) {
              const vent = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), lampMat);
              vent.position.set(distX, rh * 0.4 - 4.0, z);
              this.worldGroup.add(vent);
            }
          } else if (biome.id === 'toxic_swamp') {
            const sh = 12 + Math.random() * 14;
            const silo = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, sh, 12), bioSiloMat);
            silo.position.set(distX, sh / 2 - 6.5, z);
            this.worldGroup.add(silo);
          } else if (biome.id === 'orbital_deck') {
            const asteroid = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2 + Math.random() * 3.0, 0), pierMat);
            asteroid.position.set(distX, (Math.random() - 0.3) * 14, z);
            asteroid.rotation.set(Math.random() * 2, Math.random() * 2, 0);
            this.worldGroup.add(asteroid);
          } else {
            const bh = 14 + Math.random() * 26;
            const bw = 3.8 + Math.random() * 4.5;
            const bld = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), bldMat);
            bld.position.set(distX, bh / 2 - 6.5, z);
            this.worldGroup.add(bld);
          }
        }

        // 柔和飘浮云团
        if (biome.id !== 'orbital_deck' && Math.random() > 0.55) {
          const cloud = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: glowTex, color: '#FFFFFF', transparent: true, opacity: 0.16, depthWrite: false })
          );
          cloud.scale.set(22 + Math.random() * 14, 7 + Math.random() * 4, 1);
          cloud.position.set((Math.random() - 0.5) * 65, 22 + Math.random() * 10, z);
          this.worldGroup.add(cloud);
        }
      }

      // 终点 BOSS 决战台（黄黑警戒纹理）& 旋转双环传送门 (PortalEntity)
      const bossZ = chapter.length;
      const arenaTex = DLY.Textures.createBossArenaTexture();
      arenaTex.userData.levelOwned = true;
      const arena = new THREE.Mesh(
        new THREE.CylinderGeometry(roadW * 0.78, roadW * 0.85, 0.82, 32),
        new THREE.MeshStandardMaterial({ map: arenaTex, roughness: 0.45, metalness: 0.22 })
      );
      arena.scale.set(1, 1, 1.35);
      arena.position.set(0, -0.34, bossZ + 3);
      arena.receiveShadow = true;
      this.worldGroup.add(arena);

      const outerPortal = new THREE.Mesh(
        new THREE.TorusGeometry(2.8, 0.2, 12, 36),
        new THREE.MeshBasicMaterial({ color: biome.guideColor || '#0BF8FE' })
      );
      outerPortal.position.set(0, 2.9, bossZ + 11.5);
      const innerPortal = new THREE.Mesh(
        new THREE.TorusGeometry(2.15, 0.12, 10, 32),
        new THREE.MeshBasicMaterial({ color: biome.lampColor || '#6CFD0F' })
      );
      innerPortal.position.set(0, 2.9, bossZ + 11.5);
      const vortex = new THREE.Mesh(
        new THREE.CircleGeometry(2.05, 32),
        new THREE.MeshBasicMaterial({ color: '#2D91FF', transparent: true, opacity: 0.38, side: THREE.DoubleSide })
      );
      vortex.position.set(0, 2.9, bossZ + 11.5);
      this.worldGroup.add(outerPortal, innerPortal, vortex);
      this.portalRings.push(outerPortal, innerPortal);
      this.scenery = new DLY.ScenerySystem(this.worldGroup, chapter);
    }

    startChapter(chapterId) {
      const ch = DLY.CONFIG.CHAPTERS.find((c) => c.id === chapterId) || DLY.CONFIG.CHAPTERS[0];
      this.selectedChapterId = ch.id;
      this.currentChapter = ch;

      this._clearLevelEntities();
      this._buildBridgeEnvironment(ch);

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
      this.activeDiff = this._getDiff();
      this.keys.left = false;
      this.keys.right = false;
      this.pointerActive = false;

      this.player = new DLY.PlayerGroupController(this.scene, ch.startUnits, (cnt) => {
        this.dom.squadCount.textContent = cnt.toString();
      });

      this.subFsm.changeState('GROUND');

      // 根据章节生成关卡布局（1~8 关精编 + 9~50 关程序化递进关卡）
      const builder = this[`_populateChapter${ch.id}`];
      if (typeof builder === 'function') builder.call(this, ch);
      else this._populateProceduralChapter(ch);
      this._populateSurvivors(ch);

      this.dom.pauseInfo.textContent = `${ch.name} (${this.activeDiff.name})`;
      this._syncTopHud();
      this.cameraPos.set(0, 9.5, -10.5);
      this.cameraLook.set(0, 1.0, 10);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);

      this.fsm.changeState('PLAYING');
    }

    _populateSurvivors(ch) {
      const roles = ['medic', 'engineer', 'scout'];
      const targets = [10, ch.length * 0.37, ch.length * 0.68];
      const blockers = [...this.gates, ...this.doors, ...this.props];
      roles.forEach((role, index) => {
        let spot = null;
        const laneOrder = Array.from({ length: ch.lanes }, (_, lane) => (lane + ch.id + index) % ch.lanes);
        // The first rescue is a safe, central introduction before the opening gates.
        if (index === 0) {
          spot = { x: 0, z: 10 };
        } else {
          for (let offset = 0; offset <= 60 && !spot; offset += 3) {
            const z = Math.round(targets[index]) + (offset % 2 ? -1 : 1) * Math.ceil(offset / 2) * 2;
            if (z < 35 || z > ch.length - 45) continue;
            // Keep ground rescues out of the known jump / landing corridors.
            if (ch.mode === 'GP2003' && ((z > 96 && z < 178) || (ch.id === 4 && z > 296 && z < 384))) continue;
            for (const lane of laneOrder) {
              const x = this._laneX(ch, lane);
              const blocked = blockers.some((b) => Math.abs(b.z - z) < 9 && Math.abs(b.x - x) < (b.width ? b.width / 2 + 1 : (b.radius || 0.8) + 1));
              if (!blocked) {
                spot = { x, z };
                break;
              }
            }
          }
        }
        if (spot) this.survivors.push(new DLY.SurvivorEntity(this.scene, role, spot.x, spot.z));
      });
    }

    _showRadio(npc, rescued) {
      this.dom.radioName.textContent = rescued ? `${npc.spec.name}已归队` : `${npc.spec.name} · 求援信号`;
      this.dom.radioMessage.textContent = rescued ? npc.spec.reward : npc.spec.radio;
      this.dom.radioPortrait.dataset.role = npc.role;
      this.dom.radio.style.setProperty('--radio-color', npc.spec.color);
      this.dom.radio.classList.remove('hidden');
      this.radioTimer = rescued ? 3.5 : 4.5;
    }

    _rescueSurvivor(npc) {
      if (!this.player || this.player.count <= 0 || !npc.rescue()) return;
      this.rescuedRoles.push(npc.role);
      if (npc.role === 'medic') {
        this.player.addUnits(3);
        this.player.addShield(2);
      } else if (npc.role === 'engineer') {
        this.player.addUnits(1);
        this.player.enableDrone();
      } else {
        this.player.addUnits(2);
        this.player.fireRateMult = Math.min(2.6, this.player.fireRateMult + 0.15);
        this.skillEnergy = Math.min(100, this.skillEnergy + 20);
      }
      DLY.Audio.playGatePositive();
      this.vfx.shockwave(npc.x, 0.1, npc.z, npc.spec.color, 2.6, 0.4);
      this.hud.spawnFloater(npc.x, 2.5, npc.z, `${npc.spec.name}归队!`, npc.spec.color, 20, 1.1);
      this._showRadio(npc, true);
      this._syncTopHud();
    }

    _updateSurvivors(dt) {
      if (this.radioTimer > 0) {
        this.radioTimer -= dt;
        if (this.radioTimer <= 0) this.dom.radio.classList.add('hidden');
      }
      for (const npc of this.survivors) {
        npc.update(dt, this.runTime, this.player);
        if (npc.rescued || npc.missed || npc.disposed || this.player.count <= 0) continue;
        const dz = npc.z - this.player.z;
        if (!npc.notified && dz < 32 && dz > -2) {
          npc.notified = true;
          this._showRadio(npc, false);
        }
        const reach = Math.min(1.85, 0.8 + this.player.getRadius() * 0.5);
        if (this.player.y < 1.2 && Math.abs(dz) < 1.7 && Math.abs(npc.x - this.player.x) < reach) this._rescueSurvivor(npc);
      }
    }

    _laneX(chapter, laneIndex) {
      const laneW = chapter.roadWidth / chapter.lanes;
      // 索引 0 在屏幕最左侧（相机从 -Z 看向 +Z，+X 为左，-X 为右）
      return chapter.roadWidth / 2 - laneW * (laneIndex + 0.5);
    }

    _propHp(baseHp) {
      const diff = this.activeDiff || this._getDiff();
      return Math.round(baseHp * (diff.propHpMult || 1));
    }

    _spawnWaveRow(z, lanesToUse, typeId, hpScale = 1) {
      const diff = this.activeDiff || this._getDiff();
      for (const lx of lanesToUse) {
        this.enemies.push(new DLY.EnemyEntity(this.scene, typeId, lx + (Math.random() - 0.5) * 0.45, z, hpScale * diff.hpMult, null, false, diff.speedMult));
      }
    }

    _spawnSwarm(zStart, count, roadWidth, typeId, hpScale = 1, depth = 7) {
      const diff = this.activeDiff || this._getDiff();
      const total = Math.max(count, Math.round(count * (diff.countMult || 1)));
      const spanX = Math.max(2.0, roadWidth * 0.84);
      for (let i = 0; i < total; i++) {
        const rx = (Math.random() - 0.5) * spanX;
        const rz = zStart + Math.random() * depth;
        this.enemies.push(new DLY.EnemyEntity(this.scene, typeId, rx, rz, hpScale * diff.hpMult, null, false, diff.speedMult));
      }
    }

    _spawnMiniBoss(x, z, hpScale = 1.35) {
      const diff = this.activeDiff || this._getDiff();
      const mb = new DLY.EnemyEntity(this.scene, 'PanHuEnemy', x, z, hpScale * diff.hpMult, null, true, diff.speedMult);
      this.enemies.push(mb);
      return mb;
    }

    _spawnBoss(ch, hpScale = 1) {
      const diff = this.activeDiff || this._getDiff();
      const totalHp = Math.round(ch.bossHp * hpScale * (diff.bossHpMult || 1));
      this.boss = new DLY.EnemyEntity(this.scene, 'BOSSEnemy', 0, ch.length, 1, totalHp, false, diff.speedMult);
      this.boss.summonCooldown = diff.summonInterval || 4.6;
      this.enemies.push(this.boss);
      return this.boss;
    }

    _populateChapter1(ch) {
      // 第 1 关 (440m)：GPFourRoad 四路大桥（开局2.5秒迎敌 + 高压螺丝门 + 击破解锁武器 + 双精英伏击）
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.15;

      // 18m~42m：高压起手门抉择 + 瞬时疾行突袭（开局 2.5 秒交火）
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 18, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 4 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 18, width: laneW, op: 'subUnit', value: 5, hasScrew: false }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 18, width: laneW, op: 'addUnit', value: 2, hasScrew: false }));
      this._spawnSwarm(26, 10, ch.roadWidth, 'LittleEnemy', 1.05, 7);
      this._spawnWaveRow(31, [x(1)], 'PanHuEnemy', 1.0);

      // 52m~108m：击破解锁能量步枪（木门与地刺掩护）+ 油桶爆破高密度尸潮
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'WoodenDoor', x: x(0), z: 52, width: laneW, hp: this._propHp(145), rewardUnits: 3 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 52, hp: this._propHp(155), rewardType: 'weapon', weaponId: 'NengLiangNanNengLiangQiang' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(2), z: 54, hp: this._propHp(95) }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'WoodenDoor', x: x(3), z: 52, width: laneW, hp: this._propHp(145), rewardUnits: 3 }));

      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(1), z: 86, hp: 24 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(2), z: 88, hp: 24 }));
      this._spawnSwarm(92, 14, ch.roadWidth, 'LittleEnemy', 1.2, 8);
      this._spawnWaveRow(102, [x(0), x(3)], 'PanHuEnemy', 1.15);

      // 128m~186m：-10 螺丝攻坚门 vs +25% 射速 + 激光封锁 + 极寒冰枪 + 折半陷阱
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 128, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 4 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 128, width: laneW, op: 'fireRate', value: 25, hasScrew: false }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 162, width: laneW, hp: this._propHp(210), rewardUnits: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 164, hp: this._propHp(190), rewardType: 'weapon', weaponId: 'BingNanBingQiang' }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 168, width: laneW, op: 'divUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 168, width: laneW, op: 'damage', value: 30 }));

      // 210m~284m：精英#1 双重伏击 + 护盾拾取 + 极速加速带 + 医疗增援 + 爆破毒尸群
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'shieldPickup', x: x(2), z: 192, rewardValue: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'speedPad', x: x(1), z: 196 }));
      this._spawnMiniBoss(0, 210, 1.45);
      this._spawnSwarm(212, 10, ch.roadWidth, 'LittleEnemy', 1.35, 7);
      this._spawnWaveRow(224, [x(0), x(3)], 'BomberEnemy', 1.15);

      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(1), z: 256, hp: 24 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'medKit', x: x(0), z: 258 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 262, hp: this._propHp(240), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
      this._spawnSwarm(268, 15, ch.roadWidth, 'LittleEnemy', 1.5, 9);
      this._spawnWaveRow(278, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.3);

      // 315m~415m：地刺掩护下的移动倍增门 + 精英#2 + 黄金宝箱 + 狂暴空投 + 决战重甲潮
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(1), z: 310, hp: this._propHp(115) }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 320, width: laneW, op: 'mulUnit', value: 2, moveAmp: 1.6, moveSpeed: 1.5 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 320, width: laneW, op: 'subUnit', value: 12, hasScrew: true, hitsPerStep: 4 }));
      this._spawnMiniBoss(x(0) * 0.5, 354, 1.65);
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'overdriveBox', x: x(3), z: 360, hp: this._propHp(165) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'goldChest', x: x(0), z: 374, hp: this._propHp(195) }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 382, width: laneW, hp: this._propHp(235), rewardUnits: 5 }));
      this._spawnSwarm(396, 17, ch.roadWidth, 'LittleEnemy', 1.68, 9);
      this._spawnWaveRow(410, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.48);

      this._spawnBoss(ch);
    }

    _populateChapter2(ch) {
      // 第 2 关 (460m)：GP2000 双门肉鸽冲锋（高风险折半门 vs 极速双线压迫）
      const leftX = this._laneX(ch, 0);
      const rightX = this._laneX(ch, 1);
      const gateW = ch.roadWidth * 0.44;

      // 18m~95m：开局急袭与击破武器抉择
      this.gates.push(new DLY.BuffGate(this.scene, { x: leftX, z: 18, width: gateW, op: 'addUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: rightX, z: 18, width: gateW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 4 }));
      this._spawnSwarm(28, 11, ch.roadWidth, 'LittleEnemy', 1.15, 7);
      this._spawnWaveRow(35, [rightX], 'PanHuEnemy', 1.05);

      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: leftX, z: 62, hp: this._propHp(170), rewardType: 'weapon', weaponId: 'BingNanBingQiang' }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'WoodenDoor', x: rightX, z: 62, width: gateW, hp: this._propHp(165), rewardUnits: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: leftX, z: 86, hp: this._propHp(95) }));

      // 102m~200m：射速 vs 倍增 + 双重甲 + 赤炎/紫电武器箱
      this.gates.push(new DLY.BuffGate(this.scene, { x: leftX, z: 102, width: gateW, op: 'fireRate', value: 30 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: rightX, z: 102, width: gateW, op: 'divUnit', value: 2 }));
      this._spawnWaveRow(124, [leftX, rightX], 'PanHuEnemy', 1.25);
      this._spawnSwarm(132, 13, ch.roadWidth, 'LittleEnemy', 1.32, 8);

      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: leftX, z: 162, hp: this._propHp(210), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: rightX, z: 162, hp: this._propHp(210), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: leftX, z: 192, width: gateW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 4 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: rightX, z: 192, width: gateW, op: 'damage', value: 38 }));

      // 220m~350m：精英#1 + 战地磁铁 + 巡逻锯齿机关 + 折半门 + 油桶/冰爆桶清场
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'shieldPickup', x: leftX * 0.6, z: 208, rewardValue: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'magnetCore', x: rightX * 0.6, z: 212 }));
      this._spawnMiniBoss(0, 222, 1.55);
      this._spawnSwarm(226, 12, ch.roadWidth, 'LittleEnemy', 1.48, 8);
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'sawBlade', x: 0, z: 254, hp: this._propHp(150), moveAmp: 2.2, moveSpeed: 2.0 }));

      this.gates.push(new DLY.BuffGate(this.scene, { x: leftX, z: 276, width: gateW, op: 'divUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: rightX, z: 276, width: gateW, op: 'mulUnit', value: 2, moveAmp: 1.3, moveSpeed: 1.4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: leftX * 0.5, z: 308, hp: 25 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: rightX * 0.5, z: 310, hp: 25 }));
      this._spawnSwarm(314, 16, ch.roadWidth, 'LittleEnemy', 1.65, 9);
      this._spawnWaveRow(328, [leftX, rightX], 'PanHuEnemy', 1.45);

      // 360m~435m：精英#2 + 加特林箱 + 激光门 + 空袭信标
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: leftX, z: 356, hp: this._propHp(275), rewardType: 'weapon', weaponId: 'Gatlin' }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: rightX, z: 356, width: gateW, hp: this._propHp(245), rewardUnits: 5 }));
      this._spawnMiniBoss(0, 378, 1.72);
      this.gates.push(new DLY.BuffGate(this.scene, { x: leftX, z: 400, width: gateW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: rightX, z: 400, width: gateW, op: 'fireRate', value: 38 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: 0, z: 414, hp: 42 }));
      this._spawnSwarm(420, 16, ch.roadWidth, 'LittleEnemy', 1.82, 8);
      this._spawnWaveRow(432, [leftX, 0, rightX], 'PanHuEnemy', 1.55);

      this._spawnBoss(ch);
    }

    _populateChapter3(ch) {
      // 第 3 关 (480m)：GP1004 破冰桶阵坦克战（高血冰墙 + 连锁桶爆 + 双精英强攻）
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.15;

      // 20m~78m：高耐久冰墙封路 + 32m 瞬时突袭 + 油桶
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(1), z: 22, hp: this._propHp(130), rewardType: 'units', rewardValue: 3 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(2), z: 22, hp: this._propHp(150), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 22, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 4 }));
      this._spawnSwarm(32, 12, ch.roadWidth, 'LittleEnemy', 1.25, 7);
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(1), z: 54, hp: 24 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(2), z: 56, hp: 24 }));
      this._spawnSwarm(60, 14, ch.roadWidth, 'LittleEnemy', 1.35, 8);
      this._spawnWaveRow(70, [x(0), x(3)], 'PanHuEnemy', 1.25);

      // 92m~165m：铲车与破冰解封装甲坦克 + 激光门
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 94, width: laneW, op: 'bulldozer', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 94, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(1), z: 126, hp: this._propHp(220), rewardType: 'tank', rewardValue: 1 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(2), z: 126, hp: this._propHp(240), rewardType: 'weapon', weaponId: 'Gatlin' }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(0), z: 126, width: laneW, hp: this._propHp(220), rewardUnits: 4 }));
      this._spawnSwarm(150, 15, ch.roadWidth, 'LittleEnemy', 1.48, 8);

      // 180m~260m：双油桶爆破 + 电磁震荡核心 + 四路狂暴 + 无人机补给 + 精英#1
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(0), z: 180, hp: 24 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'empBomb', x: x(2), z: 181, hp: 32 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(3), z: 182, hp: 24 }));
      this._spawnWaveRow(188, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.35);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 218, width: laneW, op: 'drone', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 218, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 218, width: laneW, op: 'subUnit', value: 12, hasScrew: true, hitsPerStep: 4 }));
      this._spawnMiniBoss(0, 248, 1.65);
      this._spawnSwarm(252, 12, ch.roadWidth, 'LittleEnemy', 1.58, 7);

      // 285m~452m：紫电/冰爆桶 + 精英#2 + 激光重防线 + 狂暴空投
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(0), z: 286, hp: this._propHp(235), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(2), z: 290, hp: this._propHp(195), rewardType: 'units', rewardValue: 5 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 320, width: laneW, op: 'tank', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 320, width: laneW, op: 'shield', value: 3 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(1), z: 348, hp: 26 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(2), z: 350, hp: 26 }));
      this._spawnSwarm(354, 17, ch.roadWidth, 'LittleEnemy', 1.75, 9);
      this._spawnMiniBoss(x(2) * 0.5, 382, 1.85);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 404, width: laneW, op: 'damage', value: 45 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 404, width: laneW, op: 'addUnit', value: 6 }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 422, width: laneW, hp: this._propHp(290), rewardUnits: 5 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'overdriveBox', x: x(2), z: 426, hp: this._propHp(175) }));
      this._spawnSwarm(436, 17, ch.roadWidth, 'LittleEnemy', 1.9, 8);
      this._spawnWaveRow(448, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.65);

      this._spawnBoss(ch);
    }

    _populateChapter4(ch) {
      // 第 4 关 (520m)：GP2003 滑翔突围冲刺 (高速滑板 + 地刺突袭 + 两段飞跃 + 双精英决战)
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.18;

      // 18m~88m：瞬时弹药包 + 地刺阵 + 28m 快攻突袭 + 击破紫电穿刺
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'roadBullet', x: x(0), z: 18, rewardValue: 14 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'roadBullet', x: x(2), z: 22, rewardValue: 14 }));
      this._spawnSwarm(28, 10, ch.roadWidth, 'LittleEnemy', 1.3, 6);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 42, width: laneW, op: 'addUnit', value: 4 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 42, width: laneW, op: 'subUnit', value: 9, hasScrew: true, hitsPerStep: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(0), z: 58, hp: this._propHp(105) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(2), z: 58, hp: this._propHp(105) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 64, hp: this._propHp(200), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
      this._spawnSwarm(80, 14, ch.roadWidth, 'LittleEnemy', 1.45, 8);
      this._spawnWaveRow(88, [x(0), x(2)], 'PanHuEnemy', 1.3);

      // 108m~152m：第一段滑翔跳台 + 空中门 (y = 2.3) + 地面激光防线
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(0), z: 108 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(1), z: 108 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(2), z: 108 }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 128, width: laneW, hp: this._propHp(280), rewardUnits: 3 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), y: 2.3, z: 134, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), y: 2.3, z: 134, width: laneW, op: 'weapon', weaponId: 'Gatlin' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'rewardBubble', x: x(2), y: 2.2, z: 146, hp: this._propHp(55), rewardType: 'fireRate', rewardValue: 30 }));

      // 176m~265m：加速带 + 雷霆电弧枪 + 医疗增援 + 螺丝负门 + 精英#1
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'speedPad', x: x(1), z: 170 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(0), z: 176, hp: this._propHp(120) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 184, hp: this._propHp(175), rewardType: 'weapon', weaponId: 'TeslaArc' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(0), z: 192, hp: 24 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'medKit', x: x(1), z: 194 }));
      this._spawnSwarm(198, 15, ch.roadWidth, 'LittleEnemy', 1.6, 8);
      this._spawnWaveRow(206, [x(0), x(2)], 'BomberEnemy', 1.3);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 228, width: laneW, op: 'subUnit', value: 11, hasScrew: true, hitsPerStep: 4 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 228, width: laneW, op: 'damage', value: 42 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 228, width: laneW, op: 'addUnit', value: 5 }));
      this._spawnMiniBoss(0, 260, 1.7);
      this._spawnWaveRow(265, [x(0), x(2)], 'PanHuEnemy', 1.45);

      // 296m~356m：第二段飞跃跳台 + 空中坦克/倍增补给
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'roadBullet', x: x(1), z: 294, rewardValue: 20 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(0), z: 312 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(1), z: 312 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(2), z: 312 }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(0), z: 332, width: laneW, hp: this._propHp(300), rewardUnits: 4 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), y: 2.3, z: 338, width: laneW, op: 'tank', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), y: 2.3, z: 338, width: laneW, op: 'damage', value: 45 }));

      // 380m~486m：精英#2 + 地刺 + 狂潮长廊
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(0), z: 382, hp: this._propHp(135) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(2), z: 382, hp: this._propHp(135) }));
      this._spawnMiniBoss(0, 396, 1.85);
      this._spawnSwarm(406, 17, ch.roadWidth, 'LittleEnemy', 1.85, 9);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 432, width: laneW, op: 'divUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 432, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 432, width: laneW, op: 'fireRate', value: 40 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: x(0), z: 460, hp: 42 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(1), z: 462, hp: 25 }));
      this._spawnSwarm(466, 17, ch.roadWidth, 'LittleEnemy', 2.0, 8);
      this._spawnWaveRow(480, [x(0), x(1), x(2)], 'PanHuEnemy', 1.75);

      this._spawnBoss(ch);
    }

    _populateChapter5(ch) {
      // 第 5 关 (540m)：GPNeon 霓虹夜桥（烈焰火箭筒首秀 + 双精英拦截 + 冰爆/空袭协同）
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.15;

      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 24, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 24, width: laneW, op: 'addUnit', value: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'shieldPickup', x: x(1), z: 36, rewardValue: 3 }));
      this._spawnSwarm(48, 12, ch.roadWidth, 'LittleEnemy', 1.25, 8);

      // 80m~150m：木门与能量步枪/冰枪 + 首轮混合尸潮
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'WoodenDoor', x: x(0), z: 80, width: laneW, hp: this._propHp(110), rewardUnits: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 84, hp: this._propHp(85), rewardType: 'weapon', weaponId: 'NengLiangNanNengLiangQiang' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(1), z: 108, hp: 25 }));
      this._spawnSwarm(112, 14, ch.roadWidth, 'LittleEnemy', 1.4, 8);
      this._spawnWaveRow(124, [x(1), x(3)], 'PanHuEnemy', 1.3);

      // 160m~235m：地狱喷火器 / 烈焰火箭筒 + 战斗无人机 + 巡逻锯齿 + 精英#1
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 162, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 162, width: laneW, op: 'drone', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 162, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 188, hp: this._propHp(135), rewardType: 'weapon', weaponId: 'RocketLauncher' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 188, hp: this._propHp(135), rewardType: 'weapon', weaponId: 'Flamethrower' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'sawBlade', x: 0, z: 206, hp: this._propHp(160), moveAmp: 2.8, moveSpeed: 2.3 }));
      this._spawnMiniBoss(0, 224, 1.55);
      this._spawnSwarm(228, 12, ch.roadWidth, 'LittleEnemy', 1.55, 7);

      // 270m~370m：空袭轰炸群怪 + 激光防线
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: x(2), z: 268, hp: 42 }));
      this._spawnSwarm(286, 18, ch.roadWidth, 'LittleEnemy', 1.65, 10);
      this._spawnWaveRow(298, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.45);
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 334, width: laneW, hp: this._propHp(220), rewardUnits: 5 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 362, width: laneW, op: 'shield', value: 3 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 362, width: laneW, op: 'damage', value: 45 }));

      // 395m~505m：精英#2 + 狂暴空投 + 霓虹终潮
      this._spawnMiniBoss(x(1), 404, 1.75);
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'overdriveBox', x: x(2), z: 422, hp: this._propHp(95) }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 452, width: laneW, op: 'divUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 452, width: laneW, op: 'mulUnit', value: 2 }));
      this._spawnSwarm(478, 18, ch.roadWidth, 'LittleEnemy', 1.9, 9);
      this._spawnWaveRow(492, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.65);

      this._spawnBoss(ch);
    }

    _populateChapter6(ch) {
      // 第 6 关 (580m)：GPLava 熔岩铁桥（连锁油桶爆炸 + 量子脉冲炮首秀 + 高密度重甲狂尸）
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.16;

      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 24, width: laneW, op: 'addUnit', value: 5 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 24, width: laneW, op: 'subUnit', value: 8, hasScrew: true, hitsPerStep: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(1), z: 48, hp: 22 }));
      this._spawnSwarm(50, 14, ch.roadWidth, 'LittleEnemy', 1.4, 8);

      // 85m~175m：紫电穿刺 / 赤炎重炮抉择 + 连锁爆破阵
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(0), z: 86, hp: this._propHp(115), rewardType: 'weapon', weaponId: 'NengLiangNanHongQiang' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 86, hp: this._propHp(115), rewardType: 'weapon', weaponId: 'NengLiangNanZiQiang' }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 122, width: laneW, hp: this._propHp(190), rewardUnits: 5 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(0), z: 150, hp: 24 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(2), z: 152, hp: 24 }));
      this._spawnWaveRow(156, [x(0), x(1), x(2)], 'PanHuEnemy', 1.45);

      // 200m~315m：量子脉冲炮 + 战斗无人机 + 电磁震荡 + 黄金宝箱 + 精英#1 + 装甲坦克支援
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 198, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 198, width: laneW, op: 'drone', value: 1 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 214, hp: this._propHp(155), rewardType: 'weapon', weaponId: 'PlasmaRailgun' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'shieldPickup', x: x(0), z: 228, rewardValue: 3 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'empBomb', x: x(1), z: 236, hp: 36 }));
      this._spawnMiniBoss(0, 252, 1.7);
      this._spawnSwarm(256, 15, ch.roadWidth, 'LittleEnemy', 1.65, 8);
      this._spawnWaveRow(266, [x(0), x(2)], 'BomberEnemy', 1.5);
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'goldChest', x: x(1), z: 278, hp: this._propHp(220) }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 296, width: laneW, op: 'tank', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 296, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));

      // 335m~545m：空袭+冰冻连携清场 -> 双精英守桥 -> 熔岩 BOSS
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(1), z: 338, hp: 26 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: x(2), z: 344, hp: 45 }));
      this._spawnSwarm(360, 18, ch.roadWidth, 'LittleEnemy', 1.85, 10);
      this._spawnMiniBoss(x(0), 420, 1.85);
      this._spawnMiniBoss(x(2), 426, 1.85);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 468, width: laneW, op: 'fireRate', value: 45 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 468, width: laneW, op: 'mulUnit', value: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'overdriveBox', x: x(2), z: 492, hp: this._propHp(110) }));
      this._spawnSwarm(512, 18, ch.roadWidth, 'LittleEnemy', 2.05, 9);
      this._spawnWaveRow(528, [x(0), x(1), x(2)], 'PanHuEnemy', 1.8);

      this._spawnBoss(ch);
    }

    _populateChapter7(ch) {
      // 第 7 关 (620m)：GPToxic 生化禁区（电弧连锁 + 自爆毒尸 + 医疗磁铁 + 金块铲车/坦克）
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.15;

      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 26, hp: this._propHp(110), rewardType: 'weapon', weaponId: 'TeslaArc' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 26, hp: this._propHp(105), rewardType: 'weapon', weaponId: 'BingNanBingQiang' }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 26, width: laneW, op: 'shield', value: 3 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'empBomb', x: x(1), z: 58, hp: 34 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(2), z: 60, hp: 25 }));
      this._spawnSwarm(62, 15, ch.roadWidth, 'LittleEnemy', 1.5, 9);
      this._spawnWaveRow(72, [x(0), x(3)], 'BomberEnemy', 1.45);

      // 95m~230m：铲车破冰与火箭筒/加特林获取
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 98, width: laneW, op: 'bulldozer', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 98, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(1), z: 140, hp: this._propHp(150), rewardType: 'tank', rewardValue: 1 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'iceWall', x: x(2), z: 140, hp: this._propHp(150), rewardType: 'weapon', weaponId: 'RocketLauncher' }));
      this._spawnSwarm(176, 16, ch.roadWidth, 'LittleEnemy', 1.7, 9);
      this._spawnWaveRow(190, [x(0), x(3)], 'PanHuEnemy', 1.55);

      // 240m~400m：中途精英#1 -> 折半危门 -> 量子脉冲炮
      this._spawnMiniBoss(0, 245, 1.85);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 292, width: laneW, op: 'divUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 292, width: laneW, op: 'mulUnit', value: 2, moveAmp: 1.5, moveSpeed: 1.5 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'medKit', x: x(0), z: 312 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'magnetCore', x: x(3), z: 314 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 324, hp: this._propHp(165), rewardType: 'weapon', weaponId: 'PlasmaRailgun' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(3), z: 332, hp: 28 }));
      this._spawnSwarm(340, 18, ch.roadWidth, 'LittleEnemy', 1.9, 9);

      // 410m~580m：地刺与激光双门 + 空袭信标 + 极寒终战前哨
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(0), z: 408, width: laneW, hp: this._propHp(240), rewardUnits: 6 }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(2), z: 408, width: laneW, hp: this._propHp(240), rewardUnits: 6 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: x(1), z: 446, hp: 48 }));
      this._spawnMiniBoss(x(3), 475, 2.0);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 515, width: laneW, op: 'damage', value: 55 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 515, width: laneW, op: 'shield', value: 4 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'overdriveBox', x: x(2), z: 540, hp: this._propHp(120) }));
      this._spawnSwarm(552, 20, ch.roadWidth, 'LittleEnemy', 2.15, 10);
      this._spawnWaveRow(568, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 1.9);

      this._spawnBoss(ch);
    }

    _populateChapter8(ch) {
      // 第 8 关 (680m)：GPFinal 末日终战（全武器全道具集结 + 三精英连战 + 极限末日尸王）
      const x = (i) => this._laneX(ch, i);
      const laneW = ch.roadWidth / ch.lanes - 0.15;

      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 24, width: laneW, op: 'addUnit', value: 5 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 24, width: laneW, op: 'shield', value: 3 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 24, width: laneW, op: 'subUnit', value: 10, hasScrew: true, hitsPerStep: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 46, hp: this._propHp(100), rewardType: 'weapon', weaponId: 'Gatlin' }));
      this._spawnSwarm(60, 16, ch.roadWidth, 'LittleEnemy', 1.6, 8);

      // 110m~230m：激光双门 + 火箭筒 vs 量子脉冲炮 + 精英#1
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(0), z: 112, width: laneW, hp: this._propHp(210), rewardUnits: 5 }));
      this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(3), z: 112, width: laneW, hp: this._propHp(210), rewardUnits: 5 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 146, hp: this._propHp(160), rewardType: 'weapon', weaponId: 'RocketLauncher' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(2), z: 146, hp: this._propHp(160), rewardType: 'weapon', weaponId: 'PlasmaRailgun' }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'cryoBarrel', x: x(0), z: 185, hp: 28 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'oilBarrel', x: x(3), z: 185, hp: 28 }));
      this._spawnMiniBoss(0, 210, 2.0);
      this._spawnSwarm(215, 16, ch.roadWidth, 'LittleEnemy', 1.85, 8);

      // 270m~440m：双门倍增 + 无人机/坦克/铲车 + 巡逻锯齿 + 加速带 + 精英#2
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 274, width: laneW, op: 'tank', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 274, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 274, width: laneW, op: 'drone', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(3), z: 274, width: laneW, op: 'divUnit', value: 2 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'speedPad', x: x(1), z: 298 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'sawBlade', x: 0, z: 304, hp: this._propHp(195), moveAmp: 3.1, moveSpeed: 2.3 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: x(2), z: 312, hp: 45 }));
      this._spawnSwarm(330, 20, ch.roadWidth, 'LittleEnemy', 2.0, 10);
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), z: 378, width: laneW, op: 'bulldozer', value: 1 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 378, width: laneW, op: 'shield', value: 4 }));
      this._spawnMiniBoss(x(1), 425, 2.15);
      this._spawnMiniBoss(x(2), 430, 2.15);

      // 480m~645m：末日决战长廊（地刺 + 狂暴空投 + 高压尸海）
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(0), z: 482, hp: this._propHp(140) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(3), z: 482, hp: this._propHp(140) }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), z: 525, width: laneW, op: 'mulUnit', value: 2 }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(2), z: 525, width: laneW, op: 'damage', value: 60 }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'overdriveBox', x: x(1), z: 560, hp: this._propHp(130) }));
      this.props.push(new DLY.BreakableProp(this.scene, { kind: 'airstrikeBeacon', x: x(2), z: 572, hp: 45 }));
      this._spawnSwarm(592, 22, ch.roadWidth, 'LittleEnemy', 2.35, 11);
      this._spawnWaveRow(615, [x(0), x(1), x(2), x(3)], 'PanHuEnemy', 2.1);

      this._spawnBoss(ch);
    }

    _populateProceduralChapter(ch) {
      // 第 9~100 关确定性递进生成器（全武器 / 新道具 / 移动门 / 锯齿陷阱 / 自爆尸潮）
      let seed = ch.id * 9301 + 49297;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      const lanes = ch.lanes || 4;
      const x = (i) => this._laneX(ch, ((i % lanes) + lanes) % lanes);
      const laneW = ch.roadWidth / lanes - 0.16;
      const hpScale = ch.hpScale || 1 + (ch.id - 1) * 0.14;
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
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(openLane), z: 24, width: laneW, op: 'addUnit', value: 4 + Math.floor(ch.id / 15) }));
      this.gates.push(new DLY.BuffGate(this.scene, { x: x(openLane + 1), z: 24, width: laneW, op: 'subUnit', value: 7 + Math.floor(ch.id / 10), hasScrew: true, hitsPerStep: 2 }));
      if (lanes >= 3) {
        this.gates.push(new DLY.BuffGate(this.scene, { x: x(openLane + 2), z: 24, width: laneW, op: 'shield', value: 2 + Math.floor(ch.id / 25) }));
      }
      this.props.push(new DLY.BreakableProp(this.scene, { kind: rand() > 0.5 ? 'speedPad' : 'roadBullet', x: x(openLane + 1), z: 42, rewardValue: 16 }));

      // 滑翔关卡保留第 4 关同款跳台飞跃体验
      let cursor = 56;
      if (ch.mode === 'GP2003') {
        this.props.push(new DLY.BreakableProp(this.scene, { kind: 'weaponCrate', x: x(1), z: 58, hp: this._propHp(80 + ch.id * 2), rewardType: 'weapon', weaponId: 'TeslaArc' }));
        this._spawnSwarm(78, 12 + Math.floor(ch.id / 8), ch.roadWidth, 'LittleEnemy', hpScale * 0.9, 8);
        for (let l = 0; l < lanes; l++) {
          this.props.push(new DLY.BreakableProp(this.scene, { kind: 'jumpRamp', x: x(l), z: 108 }));
        }
        this.doors.push(new DLY.DoorEntity(this.scene, { kind: 'LaserDoor', x: x(1), z: 128, width: laneW, hp: this._propHp(220 + ch.id * 4), rewardUnits: 4 }));
        this.gates.push(new DLY.BuffGate(this.scene, { x: x(1), y: 2.3, z: 134, width: laneW, op: 'mulUnit', value: 2 }));
        this.gates.push(new DLY.BuffGate(this.scene, { x: x(0), y: 2.3, z: 134, width: laneW, op: 'weapon', weaponId: 'Gatlin' }));
        this.props.push(new DLY.BreakableProp(this.scene, { kind: 'rewardBubble', x: x(lanes - 1), y: 2.2, z: 146, hp: this._propHp(45), rewardType: 'fireRate', rewardValue: 30 }));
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
          this._spawnMiniBoss(0, cursor, localHp * 1.15);
          this._spawnSwarm(cursor + 4, 10 + Math.floor(ch.id / 8), ch.roadWidth, 'LittleEnemy', localHp, 7);
          cursor += 48;
          continue;
        }
        if (!spawnedLateMini && ch.id >= 14 && cursor >= lateMiniZ) {
          spawnedLateMini = true;
          this._spawnMiniBoss(x(0) * 0.6, cursor, localHp * 1.25);
          if (ch.id % 10 === 0 || ch.id >= 30) {
            this._spawnMiniBoss(x(lanes - 1) * 0.6, cursor + 5, localHp * 1.25);
          }
          this._spawnSwarm(cursor + 6, 12 + Math.floor(ch.id / 7), ch.roadWidth, 'LittleEnemy', localHp, 8);
          cursor += 50;
          continue;
        }

        const roll = waveIdx % 5;
        if (roll === 0) {
          // 油桶 / 冰爆桶 / 电磁炸弹 + 密集尸潮 + 自爆毒尸
          const barrelKind = rand() > 0.65 ? 'empBomb' : rand() > 0.35 ? 'cryoBarrel' : 'oilBarrel';
          this.props.push(new DLY.BreakableProp(this.scene, { kind: barrelKind, x: x(l0), z: cursor, hp: 24 + Math.floor(ch.id * 0.4) }));
          if (rand() > 0.4) {
            this.props.push(new DLY.BreakableProp(this.scene, { kind: barrelKind === 'oilBarrel' ? 'cryoBarrel' : 'oilBarrel', x: x(l2), z: cursor + 2, hp: 24 }));
          }
          const swarmCount = Math.min(26, 12 + Math.floor(ch.id * 0.16) + Math.floor(progress * 6));
          this._spawnSwarm(cursor + 4, swarmCount, ch.roadWidth, 'LittleEnemy', localHp, 8);
          if (ch.id >= 10 || progress > 0.4) {
            this._spawnWaveRow(cursor + 10, [x(l0), x(l2)], 'BomberEnemy', localHp * 0.92);
          }
          if (progress > 0.35 || ch.id >= 15) {
            const row = lanes === 2 ? [x(0), x(1)] : [x(l0), x(l2)];
            this._spawnWaveRow(cursor + 16, row, 'PanHuEnemy', localHp * 0.95);
          }
        } else if (roll === 1) {
          // 武器箱 / 破冰壁 / 黄金宝箱 + 激光门防线 + 战地磁铁/医疗箱
          const maxTier = Math.min(weaponsTier.length - 1, 1 + Math.floor((ch.id - 5) / 8) + Math.floor(progress * 3));
          const wId = weaponsTier[maxTier];
          const crateKind = ch.biome === 'arctic_glacier' ? 'iceWall' : 'weaponCrate';
          this.props.push(new DLY.BreakableProp(this.scene, {
            kind: crateKind,
            x: x(l0),
            z: cursor,
            hp: this._propHp(90 + ch.id * 2.2 + progress * 75),
            rewardType: 'weapon',
            weaponId: wId
          }));
          const doorKind = progress > 0.35 || ch.id >= 12 ? 'LaserDoor' : 'WoodenDoor';
          this.doors.push(new DLY.DoorEntity(this.scene, {
            kind: doorKind,
            x: x(l1),
            z: cursor + 2,
            width: laneW,
            hp: this._propHp((doorKind === 'LaserDoor' ? 145 : 95) + ch.id * 3.2),
            rewardUnits: 4 + Math.floor(ch.id / 18)
          }));
          const supportPick = rand() > 0.65 ? 'goldChest' : rand() > 0.48 ? 'medKit' : rand() > 0.25 ? 'magnetCore' : 'shieldPickup';
          this.props.push(new DLY.BreakableProp(this.scene, {
            kind: supportPick,
            x: x(l2),
            z: cursor + 10,
            hp: this._propHp(140 + ch.id * 2),
            rewardValue: 2 + Math.floor(ch.id / 25)
          }));
        } else if (roll === 2) {
          // 战术移动/固定门抉择（倍增 / 无人机 / 坦克 / 铲车 vs 螺丝门/折半门）
          const opPos = progress > 0.55 && rand() > 0.55 ? 'tank' : rand() > 0.68 ? 'drone' : rand() > 0.4 ? 'mulUnit' : 'damage';
          const posVal = opPos === 'mulUnit' ? 2 : opPos === 'tank' || opPos === 'drone' ? 1 : 35 + Math.floor(ch.id * 0.5);
          const moveAmp = ch.id >= 12 && rand() > 0.45 ? 1.4 : 0;
          this.gates.push(new DLY.BuffGate(this.scene, { x: x(l0), z: cursor, width: laneW, op: opPos, value: posVal, moveAmp, moveSpeed: 1.5 }));
          const negOp = progress > 0.5 ? 'divUnit' : 'subUnit';
          const negVal = negOp === 'divUnit' ? 2 : 8 + Math.floor(ch.id / 8);
          this.gates.push(new DLY.BuffGate(this.scene, { x: x(l1), z: cursor, width: laneW, op: negOp, value: negVal, hasScrew: negOp === 'subUnit', hitsPerStep: 2 }));
          if (lanes >= 3) {
            const extraOp = rand() > 0.55 ? 'fireRate' : rand() > 0.4 ? 'drone' : 'bulldozer';
            this.gates.push(new DLY.BuffGate(this.scene, { x: x(l2), z: cursor, width: laneW, op: extraOp, value: extraOp === 'fireRate' ? 35 : 1 }));
          }
          this._spawnSwarm(cursor + 18, 12 + Math.floor(ch.id * 0.14), ch.roadWidth, 'LittleEnemy', localHp, 7);
        } else if (roll === 3) {
          // 加速带 + 巡逻锯齿机关 / 医疗增援
          this.props.push(new DLY.BreakableProp(this.scene, { kind: 'speedPad', x: x(l0), z: cursor }));
          this.props.push(new DLY.BreakableProp(this.scene, { kind: 'sawBlade', x: 0, z: cursor + 16, hp: this._propHp(120 + ch.id * 2), moveAmp: Math.min(3.2, ch.roadWidth * 0.28), moveSpeed: 1.8 + Math.min(1.4, ch.id * 0.02) }));
          this._spawnSwarm(cursor + 24, 14 + Math.floor(ch.id * 0.16), ch.roadWidth, 'LittleEnemy', localHp, 8);
        } else {
          // 空袭信标 / 狂暴空投 / 地刺障碍阵
          const special = rand() > 0.48 ? 'airstrikeBeacon' : 'overdriveBox';
          this.props.push(new DLY.BreakableProp(this.scene, { kind: special, x: x(l1), z: cursor, hp: this._propHp(45 + ch.id * 1.6) }));
          this.props.push(new DLY.BreakableProp(this.scene, { kind: 'spike', x: x(l0), z: cursor + 6, hp: this._propHp(70 + ch.id * 2) }));
          this._spawnSwarm(cursor + 16, 15 + Math.floor(ch.id * 0.18), ch.roadWidth, 'LittleEnemy', localHp * 1.05, 9);
          this._spawnWaveRow(cursor + 26, [x(l0), x(l2)], 'PanHuEnemy', localHp);
        }

        cursor += 58;
        waveIdx += 1;
      }

      this._spawnBoss(ch);
    }

    _triggerShake(mag, duration) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    _updatePlaying(dt) {
      if (!this.player) return;
      this.runTime += dt;

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          this.dom.weaponToast.classList.add('hidden');
        }
      }

      const ch = this.currentChapter;
      const halfW = ch.roadWidth / 2;

      // 1. 键盘水平输入
      const moveInput = (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0);
      if (moveInput !== 0) {
        this.player.targetX += moveInput * 10.5 * dt;
      }

      // 2. 前进速度（抵达 Boss 战圈后减速/驻停迎战）
      const distToBoss = this.boss && !this.boss.dead ? this.boss.z - this.player.z : 999;
      if (distToBoss < 28) this.bossEngaged = true;
      if (distToBoss < 13.5) this.inBossArena = true;

      let forwardSpeed = ch.moveSpeed;
      if (this.player.boostTimer > 0) forwardSpeed *= 1.42;
      if (this.subFsm.currentStateId === 'SLIDING') forwardSpeed *= 1.18;
      else if (this.subFsm.currentStateId === 'FLYING') forwardSpeed *= 1.32;
      if (this.inBossArena && this.boss && !this.boss.dead) {
        forwardSpeed = Math.max(0, (distToBoss - 11.5) * 1.4);
      }

      this.player.z += forwardSpeed * dt;
      this.subFsm.update(dt);

      // 第 4 关前期滑板状态切换
      if (ch.mode === 'GP2003' && this.subFsm.currentStateId === 'GROUND' && this.player.z > 14 && this.player.z < 95) {
        this.subFsm.changeState('SLIDING');
      }

      this.player.update(dt, this.runTime, halfW, forwardSpeed, this.subFsm.currentStateId);

      // 3. 自动开火 (WeaponBase + Tank + Drones)
      this._updatePlayerShooting(dt);

      // 4. 更新子弹并做扫描碰撞
      this._updateBullets(dt);

      // 5. 更新门、障碍、奖励球、敌人
      this._updateWorldEntities(dt, halfW);
      this._updateSurvivors(dt);

      // 5.5 处理空袭轰炸队列与 BOSS 陨石打击队列
      if (this.pendingAirstrikes && this.pendingAirstrikes.length > 0) {
        for (let i = this.pendingAirstrikes.length - 1; i >= 0; i--) {
          const s = this.pendingAirstrikes[i];
          s.timer -= dt;
          if (s.timer <= 0) {
            this.pendingAirstrikes.splice(i, 1);
            this._triggerAirstrikeDrop(s.x, s.z);
          }
        }
      }
      if (this.pendingMeteors && this.pendingMeteors.length > 0) {
        for (let i = this.pendingMeteors.length - 1; i >= 0; i--) {
          const m = this.pendingMeteors[i];
          m.timer -= dt;
          if (m.timer <= 0) {
            this.pendingMeteors.splice(i, 1);
            this._triggerMeteorImpact(m.x, m.z);
          }
        }
      }

      // 6. VFX 更新
      this.vfx.update(dt);

      // 7. 相机跟随 + 震动 (CameraFollow + CameraImpulse)
      this._updateCamera(dt);

      // 8. 检查胜负
      if (this.player.count <= 0) {
        this.fsm.changeState('DEFEAT');
        return;
      }
      if (this.boss && this.boss.dead) {
        this.fsm.changeState('VICTORY');
      }
    }

    _updatePlayerShooting(dt) {
      const wcfg = DLY.CONFIG.WEAPONS[this.player.weaponId] || DLY.CONFIG.WEAPONS.PuTongiNanAK;
      const rateMult = this.player.getEffectiveFireRateMult ? this.player.getEffectiveFireRateMult() : this.player.fireRateMult;
      const interval = wcfg.fireInterval / Math.max(0.4, rateMult);
      this.player.fireTimer -= dt;

      if (this.player.fireTimer <= 0) {
        this.player.fireTimer += interval;
        this.player.getMuzzlePositions(this.muzzleScratch);
        this.player.triggerMuzzleFlash(wcfg.color);
        const dmgPerBullet = wcfg.dmg * this.player.getPowerScale();

        for (const m of this.muzzleScratch) {
          for (let p = 0; p < wcfg.pellets; p++) {
            const spreadAngle = (Math.random() - 0.5) * wcfg.spread * (wcfg.pellets > 1 ? 2.2 : 1);
            this.bullets.spawn({
              x: m.x,
              y: m.y,
              z: m.z,
              vx: Math.sin(spreadAngle) * wcfg.bulletSpeed,
              vz: Math.cos(spreadAngle) * wcfg.bulletSpeed,
              dmg: dmgPerBullet / wcfg.pellets,
              color: wcfg.color,
              pierce: wcfg.pierce,
              splashRadius: wcfg.splashRadius,
              life: wcfg.life || 1.25,
              chainCount: wcfg.chainCount || 0,
              chainRadius: wcfg.chainRadius || 0,
              slowFactor: wcfg.slowFactor,
              slowDuration: wcfg.slowDuration
            });
          }
        }
        DLY.Audio.playShoot(wcfg.id);
      }

      if (this.player.droneCount > 0 && this.player.drones.length > 0) {
        this.player.droneFireTimer -= dt;
        if (this.player.droneFireTimer <= 0) {
          this.player.droneFireTimer = 0.42;
          let targetEnemy = null;
          let bestDist = 36;
          for (const e of this.enemies) {
            if (e.dead || e.z < this.player.z - 2) continue;
            const dist = Math.hypot(e.x - this.player.x, e.z - this.player.z);
            if (dist < bestDist) {
              bestDist = dist;
              targetEnemy = e;
            }
          }
          const spd = 56;
          for (const drone of this.player.drones) {
            const sx = this.player.x + drone.position.x;
            const sy = this.player.y + drone.position.y;
            const sz = this.player.z + drone.position.z + 0.35;
            let vx = 0;
            let vz = spd;
            if (targetEnemy) {
              const dx = targetEnemy.x - sx;
              const dz = targetEnemy.z - sz;
              const len = Math.hypot(dx, dz) || 1;
              vx = (dx / len) * spd;
              vz = (dz / len) * spd;
            }
            this.bullets.spawn({
              x: sx,
              y: sy,
              z: sz,
              vx,
              vz,
              dmg: 22 * this.player.damageMult * (this.player.droneDamageMult || 1),
              color: '#0BF8FE',
              pierce: 1,
              life: 0.9,
              isDroneBolt: true
            });
            drone.userData.muzzleTimer = 0.08;
            drone.userData.muzzleSprite.material.opacity = 0.95;
          }
        }
      }

      if (this.player.hasTank) {
        this.player.tankFireTimer -= dt;
        if (this.player.tankFireTimer <= 0) {
          this.player.tankFireTimer = 0.85;
          this.player.triggerTankRecoil();
          this.vfx.burst(this.player.x, this.player.y + 1.85, this.player.z - 1.45, '#FFAE24', 10, 6.5, 0.85);
          this.vfx.burst(this.player.x, this.player.y + 1.75, this.player.z - 1.55, '#B8C4D4', 5, 3.2, 0.7);
          this.bullets.spawn({
            x: this.player.x,
            y: this.player.y + 1.65,
            z: this.player.z - 1.25,
            vx: 0,
            vz: 40,
            dmg: 68 * this.player.damageMult,
            color: '#FF9E1B',
            pierce: 1,
            splashRadius: 2.3,
            isTankShell: true
          });
          DLY.Audio.playExplosion();
        }
      }
    }

    _updateBullets(dt) {
      const active = this.bullets.pool.active;
      for (let i = active.length - 1; i >= 0; i--) {
        const b = active[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.bullets.pool.releaseAt(i);
          continue;
        }
        b.prevZ = b.z;
        b.x += b.vx * dt;
        b.z += b.vz * dt;
        b.mesh.position.set(b.x, b.y, b.z);

        let consumed = false;

        // A. 检测螺丝门 (LuosiDrillController)
        for (const g of this.gates) {
          if (g.consumed || !g.hasScrew) continue;
          if (Math.abs(b.y - (g.y + 1.1)) > 1.8) continue;
          if (Math.abs(b.x - g.x) <= g.width * 0.5 && b.z >= g.z - 0.6 && b.prevZ <= g.z + 0.6) {
            const res = g.onBulletHit(b.dmg);
            if (res.hit) {
              this.vfx.burst(b.x, b.y, g.z - 0.3, res.flipped ? '#6CFD0F' : '#FFD23F', res.flipped ? 14 : 4, 5, 0.7);
              if (res.flipped) {
                DLY.Audio.playGateFlip();
                this.hud.spawnFloater(g.x, g.y + 2.7, g.z, '门已翻转!', '#6CFD0F', 20, 1.0);
              } else {
                DLY.Audio.playScrewHit();
              }
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          this.bullets.pool.releaseAt(i);
          continue;
        }

        // B. 检测门 (DoorEntity)
        for (const d of this.doors) {
          if (d.dead) continue;
          if (Math.abs(b.y - (d.y + 1.1)) > 1.6) continue;
          if (Math.abs(b.x - d.x) <= d.width * 0.52 && b.z >= d.z - 0.45 && b.prevZ <= d.z + 0.45) {
            const killed = d.takeDamage(b.dmg);
            this.vfx.burst(b.x, b.y, d.z, d.kind === 'LaserDoor' ? '#FF4E4E' : '#C88D4B', killed ? 16 : 4, 6, 0.75);
            if (killed) {
              this.runGold += 25;
              this.player.addUnits(d.rewardUnits);
              this.hud.spawnFloater(d.x, d.y + 2.2, d.z, `破门 +${d.rewardUnits}人`, '#6CFD0F', 19, 1.0);
              DLY.Audio.playEnemyDie();
            }
            consumed = true;
            break;
          }
        }
        if (consumed) {
          this.bullets.pool.releaseAt(i);
          continue;
        }

        // C. 检测可射击道具 (油桶 / 冰墙 / 武器箱 / 悬浮球 / 地刺)
        for (const p of this.props) {
          if (p.dead || !p.isShootable()) continue;
          if (Math.abs(b.y - (p.y + 0.8)) > 1.7) continue;
          if (Math.abs(b.x - p.x) <= p.radius + 0.25 && b.z >= p.z - p.radius - 0.3 && b.prevZ <= p.z + p.radius + 0.3) {
            const killed = p.takeDamage(b.dmg);
            this.vfx.burst(b.x, b.y, p.z, p.kind === 'iceWall' ? '#6EE7FF' : '#FFD23F', killed ? 14 : 3, 6, 0.7);
            if (killed) {
              this._onPropBroken(p);
            }
            consumed = true;
            break;
          }
        }
        if (consumed) {
          this.bullets.pool.releaseAt(i);
          continue;
        }

        // D. 检测僵尸敌人
        for (const e of this.enemies) {
          if (e.dead || b.hitSet.has(e)) continue;
          if (Math.abs(b.x - e.x) <= e.radius + 0.22 && b.z >= e.z - e.radius - 0.35 && b.prevZ <= e.z + e.radius + 0.35) {
            b.hitSet.add(e);
            this._damageEnemy(e, b.dmg, b.slowFactor, b.slowDuration);

            if (b.splashRadius > 0) {
              this.vfx.explode(b.x, 0.5, b.z, {
                type: 'rocket',
                radius: b.splashRadius,
                scale: b.isTankShell ? 0.95 : 0.72
              });
              for (const other of this.enemies) {
                if (other === e || other.dead) continue;
                if (Math.hypot(other.x - b.x, other.z - b.z) <= b.splashRadius + other.radius) {
                  this._damageEnemy(other, b.dmg * 0.65, b.slowFactor, b.slowDuration);
                }
              }
            }

            if (b.chainCount > 0) {
              let jumps = b.chainCount;
              let prevX = e.x;
              let prevZ = e.z;
              for (const other of this.enemies) {
                if (jumps <= 0) break;
                if (other === e || other.dead || b.hitSet.has(other)) continue;
                if (Math.hypot(other.x - prevX, other.z - prevZ) <= b.chainRadius + other.radius) {
                  b.hitSet.add(other);
                  this.vfx.spawnLightning(prevX, 1.0, prevZ, other.x, 1.0, other.z, '#4DE8FF', 0.16);
                  this._damageEnemy(other, b.dmg * 0.75, 0.78, 0.8);
                  prevX = other.x;
                  prevZ = other.z;
                  jumps--;
                }
              }
            }

            b.pierceLeft -= 1;
            if (b.pierceLeft <= 0) {
              consumed = true;
              break;
            }
          }
        }

        if (consumed) {
          this.bullets.pool.releaseAt(i);
        }
      }
    }

    _damageEnemy(enemy, dmg, slowFactor = 1, slowDuration = 0) {
      const killed = enemy.takeDamage(dmg, slowFactor, slowDuration);
      this.vfx.burst(enemy.x, 0.9, enemy.z, slowDuration > 0 ? '#6EE7FF' : '#8BFF6B', killed ? 12 : 3, 5.5, enemy.isBoss ? 1.2 : 0.75);
      if (Math.random() < 0.32 || killed || enemy.isBoss) {
        this.hud.spawnFloater(
          enemy.x,
          enemy.isBoss ? 3.2 : 1.5,
          enemy.z,
          Math.ceil(dmg).toString(),
          slowDuration > 0 ? '#6EE7FF' : '#FFFFFF',
          enemy.isBoss ? 19 : 14,
          0.55
        );
      }

      if (killed) {
        this.kills += 1;
        const diff = this.activeDiff || this._getDiff();
        const magnetGoldMult = this.player && this.player.magnetTimer > 0 ? 2 : 1;
        this.runGold += Math.round(enemy.gold * (diff.goldMult || 1) * magnetGoldMult);
        this.dom.goldCount.textContent = this.runGold.toString();
        this.hud.addCombo();
        DLY.Audio.playEnemyDie();

        const skillGain = enemy.isMiniBoss ? 18 : enemy.typeId === 'PanHuEnemy' || enemy.isBomber ? 6 : 4;
        if (this.skillEnergy < 100) {
          this.skillEnergy = Math.min(100, this.skillEnergy + skillGain);
          this._syncSkillUi();
        }

        if (enemy.isBomber) {
          this.vfx.explode(enemy.x, 0.5, enemy.z, { type: 'fire', radius: 4.2, scale: 1.05 });
          DLY.Audio.playExplosion();
          this._triggerShake(0.22, 0.24);
          const splashDmg = 95 * (this.currentChapter.hpScale || 1);
          for (const other of this.enemies) {
            if (other === enemy || other.dead) continue;
            if (Math.hypot(other.x - enemy.x, other.z - enemy.z) <= 4.2 + other.radius) {
              this._damageEnemy(other, splashDmg);
            }
          }
        }

        if (enemy.isBoss) {
          this.vfx.explode(enemy.x, 1.2, enemy.z, { type: 'boss', radius: 7.0, scale: 1.65 });
          this._triggerShake(0.45, 0.5);
        } else if (enemy.isMiniBoss) {
          this.player.addUnits(5);
          this._syncTopHud();
          this.vfx.explode(enemy.x, 0.9, enemy.z, { type: 'boss', radius: 5.0, scale: 1.2 });
          this._triggerShake(0.32, 0.35);
          this.hud.spawnFloater(enemy.x, 2.3, enemy.z, '击败精英 +5人!', '#FFD23F', 22, 1.15);
        }
      } else {
        DLY.Audio.playEnemyHit();
      }
    }

    _triggerMeteorImpact(x, z) {
      DLY.Audio.playExplosion();
      this._triggerShake(0.28, 0.28);
      this.vfx.explode(x, 0.3, z, { type: 'fire', radius: 3.4, scale: 1.0 });
      if (this.player && this.player.y < 1.2 && Math.hypot(this.player.x - x, this.player.z - z) < 2.65) {
        this._applyPlayerDamage(2, '陨石轰击');
      }
    }

    _activateOrbitalSkill() {
      if (this.fsm.currentStateId !== 'PLAYING' || !this.player || this.skillEnergy < 100) return;
      this.skillEnergy = 0;
      this._syncSkillUi();
      DLY.Audio.playSkill();
      this._triggerShake(0.42, 0.45);
      this._showToast('轨道打击', '全频高能齐射！', '清空前方尸潮并触发连锁电弧');

      const pz = this.player.z;
      const span = (this.currentChapter ? this.currentChapter.roadWidth : 9.6) * 0.34;
      for (let i = 0; i < 4; i++) {
        const sx = (i % 2 === 0 ? -0.55 : 0.55) * span;
        const sz = pz + 11 + i * 7;
        const delay = 0.16 + i * 0.14;
        this.pendingAirstrikes.push({ x: sx, z: sz, timer: delay });
        this.vfx.spawnAirstrikeTelegraph(sx, sz, delay);
      }

      let arcLeft = 8;
      for (const e of this.enemies) {
        if (arcLeft <= 0) break;
        if (e.dead || e.z < pz - 2 || e.z > pz + 42) continue;
        this.vfx.spawnLightning(this.player.x, 4.5, pz + 4, e.x, 1.2, e.z, '#0BF8FE', 0.24);
        this._damageEnemy(e, 240 * (this.player.damageMult || 1), 0.35, 2.5);
        arcLeft--;
      }
    }

    _triggerAirstrikeDrop(x, z) {
      DLY.Audio.playExplosion();
      this._triggerShake(0.32, 0.28);
      this.vfx.explode(x, 0.3, z, { type: 'airstrike', radius: 5.6, scale: 1.45 });
      const dmg = 260 * (this.player ? this.player.damageMult : 1);
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - x, e.z - z) <= 5.5 + e.radius) {
          this._damageEnemy(e, dmg);
        }
      }
    }

    _queueAirstrikeSalvo() {
      const pz = this.player ? this.player.z : 0;
      const roadW = this.currentChapter ? this.currentChapter.roadWidth : 9.6;
      const span = roadW * 0.35;
      for (let i = 0; i < 5; i++) {
        const sx = (Math.random() - 0.5) * span * 2;
        const sz = pz + 14 + i * 6;
        const delay = 0.32 + i * 0.22;
        this.pendingAirstrikes.push({ x: sx, z: sz, timer: delay });
        this.vfx.spawnAirstrikeTelegraph(sx, sz, delay);
      }
      DLY.Audio.playWeaponUp();
      this._showToast('战术空袭', '呼唤覆盖轰炸！', '前方尸潮即将遭受连续打击');
    }

    _applyPlayerDamage(amount, labelPrefix) {
      if (!this.player) return false;
      const res = this.player.takeDamage(amount);
      if (res === 'shield') {
        DLY.Audio.playGatePositive();
        this.vfx.shockwave(this.player.x, this.player.y + 0.3, this.player.z, '#0BF8FE', 2.8, 0.35);
        this.hud.spawnFloater(this.player.x, this.player.y + 2.4, this.player.z, '护盾格挡!', '#0BF8FE', 20, 0.85);
        this._syncTopHud();
        return 'shield';
      }
      if (res) {
        this._triggerShake(0.24, 0.24);
        DLY.Audio.playGateNegative();
        const text = labelPrefix ? `${labelPrefix} -${amount}人` : `-${amount} 队员`;
        this.hud.spawnFloater(this.player.x, this.player.y + 2.3, this.player.z, text, '#FF4E4E', 21, 0.9);
        this._syncTopHud();
      }
      return res;
    }

    _onPropBroken(prop) {
      if (prop.kind === 'oilBarrel') {
        DLY.Audio.playExplosion();
        this._triggerShake(0.34, 0.34);
        this.vfx.explode(prop.x, 0.5, prop.z, { type: 'fire', radius: 5.2, scale: 1.25 });

        // 范围伤害 + 连环引爆邻近油桶
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - prop.x, e.z - prop.z) <= 5.2 + e.radius) {
            this._damageEnemy(e, 145);
          }
        }
        for (const other of this.props) {
          if (other !== prop && !other.dead && other.kind === 'oilBarrel') {
            if (Math.hypot(other.x - prop.x, other.z - prop.z) <= 5.0) {
              other.kill();
              this._onPropBroken(other);
            }
          }
        }
      } else if (prop.kind === 'cryoBarrel') {
        DLY.Audio.playExplosion();
        this._triggerShake(0.26, 0.28);
        this.vfx.explode(prop.x, 0.5, prop.z, { type: 'cryo', radius: 6.5, scale: 1.3 });
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - prop.x, e.z - prop.z) <= 6.5 + e.radius) {
            this._damageEnemy(e, 85, 0.3, 4.5);
          }
        }
        for (const other of this.props) {
          if (other !== prop && !other.dead && other.kind === 'cryoBarrel') {
            if (Math.hypot(other.x - prop.x, other.z - prop.z) <= 5.0) {
              other.kill();
              this._onPropBroken(other);
            }
          }
        }
      } else if (prop.kind === 'airstrikeBeacon') {
        this.vfx.burst(prop.x, 1.0, prop.z, '#FF7B00', 16, 8, 1.0);
        this._queueAirstrikeSalvo();
      } else if (prop.kind === 'overdriveBox') {
        this.vfx.burst(prop.x, 1.2, prop.z, '#FFD23F', 20, 9, 1.1);
        this.player.addUnits(5);
        this.player.triggerOverdrive(5.5);
        DLY.Audio.playWeaponUp();
        this._showToast('火力超载', '全员射速暴涨 +75%！', '额外增援 +5 名队员');
        this.hud.spawnFloater(prop.x, 2.2, prop.z, '狂暴空投 +5人!', '#FFD23F', 22, 1.1);
        this._syncTopHud();
      } else if (prop.kind === 'empBomb') {
        DLY.Audio.playEmp();
        this._triggerShake(0.36, 0.35);
        this.vfx.explode(prop.x, 0.6, prop.z, { type: 'emp', radius: 13.5, scale: 1.45 });
        const empDmg = 180 * (this.player ? this.player.damageMult : 1);
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - prop.x, e.z - prop.z) <= 14 + e.radius) {
            this.vfx.spawnLightning(prop.x, 1.0, prop.z, e.x, 1.1, e.z, '#B85CFF', 0.22);
            this._damageEnemy(e, empDmg, 0.18, 4.0);
          }
        }
        for (const other of this.props) {
          if (!other.dead && other.kind === 'sawBlade' && Math.hypot(other.x - prop.x, other.z - prop.z) <= 16) {
            other.kill();
            this.vfx.burst(other.x, 0.8, other.z, '#0BF8FE', 14, 7, 0.9);
          }
        }
      } else if (prop.kind === 'goldChest') {
        const diff = this.activeDiff || this._getDiff();
        const goldGain = Math.round((150 + (this.currentChapter.id || 1) * 5) * (diff.goldMult || 1));
        this.runGold += goldGain;
        this.player.addUnits(3);
        this.player.damageMult += 0.15;
        DLY.Audio.playWeaponUp();
        this.vfx.burst(prop.x, 1.0, prop.z, '#FFD23F', 22, 9, 1.15);
        this._showToast('黄金宝箱', `+${goldGain} 金币 / +3 队员`, '全员武器伤害永久 +15%');
        this.hud.spawnFloater(prop.x, 2.2, prop.z, `宝箱 +${goldGain}🪙!`, '#FFD23F', 22, 1.15);
        this._syncTopHud();
      } else if (prop.kind === 'sawBlade') {
        DLY.Audio.playExplosion();
        this.runGold += 25;
        this.dom.goldCount.textContent = this.runGold.toString();
        this.vfx.burst(prop.x, 0.8, prop.z, '#FF9E1B', 16, 7, 0.95);
        this.hud.spawnFloater(prop.x, 1.6, prop.z, '摧毁锯齿 +25🪙', '#FFD23F', 17, 0.85);
      } else if (prop.kind === 'iceWall') {
        DLY.Audio.playExplosion();
        this.vfx.burst(prop.x, 1.0, prop.z, '#9BF1FF', 18, 8, 1.0);
        this.vfx.spawnFlyingOrb(prop.x, prop.y + 0.9, prop.z, '#6EE7FF', () => this.player ? { x: this.player.x, y: this.player.y + 0.9, z: this.player.z } : null);
        this._grantPropReward(prop);
      } else if (prop.kind === 'weaponCrate' || prop.kind === 'rewardBubble') {
        this.vfx.burst(prop.x, 1.2, prop.z, '#0BF8FE', 14, 7, 0.9);
        this.vfx.spawnFlyingOrb(prop.x, prop.y + 1.0, prop.z, '#0BF8FE', () => this.player ? { x: this.player.x, y: this.player.y + 0.9, z: this.player.z } : null);
        this._grantPropReward(prop);
      } else if (prop.kind === 'spike') {
        DLY.Audio.playEnemyDie();
        this.runGold += 10;
        this.dom.goldCount.textContent = this.runGold.toString();
        this.hud.spawnFloater(prop.x, 1.4, prop.z, '清除路障 +10🪙', '#FFD23F', 15, 0.8);
      }
    }

    _grantPropReward(prop) {
      if (prop.rewardType === 'weapon') {
        const wcfg = DLY.CONFIG.WEAPONS[prop.weaponId];
        this.player.setWeapon(prop.weaponId);
        DLY.Audio.playWeaponUp();
        this._syncTopHud();
        this._showToast('武器解锁', `获得 ${wcfg.name}`, wcfg.desc);
        this.hud.spawnFloater(prop.x, 2.2, prop.z, `获得 ${wcfg.name}!`, '#0BF8FE', 21, 1.1);
      } else if (prop.rewardType === 'tank') {
        this.player.enableTank();
        DLY.Audio.playTankSpawn();
        this._showToast('重装支援', '装甲坦克出击！', '主炮自动轰炸大范围尸潮');
        this.hud.spawnFloater(prop.x, 2.3, prop.z, '装甲坦克出击!', '#6CFD0F', 22, 1.2);
      } else if (prop.rewardType === 'drone') {
        this.player.enableDrone();
        DLY.Audio.playWeaponUp();
        this._syncTopHud();
        this._showToast('空中支援', '战斗无人机部署！', '自动追踪锁定前方丧尸射击');
        this.hud.spawnFloater(prop.x, 2.3, prop.z, '无人机升空!', '#0BF8FE', 22, 1.15);
      } else if (prop.rewardType === 'fireRate') {
        this.player.fireRateMult = Math.min(2.6, this.player.fireRateMult + prop.rewardValue / 100);
        DLY.Audio.playGatePositive();
        this.hud.spawnFloater(prop.x, 2.1, prop.z, `射速 +${prop.rewardValue}%`, '#2D91FF', 19, 1.0);
      } else {
        this.player.addUnits(prop.rewardValue);
        DLY.Audio.playGatePositive();
        this.hud.spawnFloater(prop.x, 2.1, prop.z, `+${prop.rewardValue} 队员`, '#6CFD0F', 20, 1.0);
      }
    }

    _applyGate(g) {
      g.consume();

      if (g.op === 'addUnit') {
        if (g.value >= 0) {
          this.player.addUnits(g.value);
          DLY.Audio.playGatePositive();
          this.vfx.burst(g.x, g.y + 1.2, g.z, '#2D91FF', 16, 7, 1.0);
          this.hud.spawnFloater(this.player.x, this.player.y + 2.4, this.player.z, `+${g.value} 队员`, '#2D91FF', 22, 1.0);
        } else {
          this.player.addUnits(g.value);
          DLY.Audio.playGateNegative();
          this.vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 14, 7, 1.0);
          this.hud.spawnFloater(this.player.x, this.player.y + 2.4, this.player.z, `${g.value} 队员`, '#FF4E4E', 22, 1.0);
        }
      } else if (g.op === 'subUnit') {
        const loss = Math.abs(g.value);
        this.player.addUnits(-loss);
        DLY.Audio.playGateNegative();
        this.vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 14, 7, 1.0);
        this.hud.spawnFloater(this.player.x, this.player.y + 2.4, this.player.z, `-${loss} 队员`, '#FF4E4E', 22, 1.0);
      } else if (g.op === 'mulUnit') {
        this.player.multiplyUnits(g.value);
        DLY.Audio.playGatePositive();
        this.vfx.burst(g.x, g.y + 1.2, g.z, '#6CFD0F', 20, 8, 1.1);
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, `×${g.value} 人数翻倍!`, '#6CFD0F', 24, 1.15);
      } else if (g.op === 'divUnit') {
        this.player.divideUnits(g.value);
        DLY.Audio.playGateNegative();
        this.vfx.burst(g.x, g.y + 1.2, g.z, '#FF4E4E', 16, 7, 1.0);
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, `÷${g.value} 人数折半!`, '#FF4E4E', 23, 1.1);
      } else if (g.op === 'weapon') {
        const wcfg = DLY.CONFIG.WEAPONS[g.weaponId];
        this.player.setWeapon(g.weaponId);
        DLY.Audio.playWeaponUp();
        this.vfx.burst(g.x, g.y + 1.2, g.z, wcfg.color, 18, 8, 1.0);
        this._showToast('武器升级', `换装 ${wcfg.name}`, wcfg.desc);
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, `换装 ${wcfg.name}`, wcfg.color, 22, 1.1);
      } else if (g.op === 'fireRate') {
        this.player.fireRateMult = Math.max(0.5, Math.min(2.6, this.player.fireRateMult + g.value / 100));
        if (g.value >= 0) {
          DLY.Audio.playGatePositive();
          this.player.triggerLevelUpRing('#2D91FF');
        } else {
          DLY.Audio.playGateNegative();
        }
        this.hud.spawnFloater(this.player.x, this.player.y + 2.4, this.player.z, `射速 ${g.value >= 0 ? '+' : ''}${g.value}%`, g.value >= 0 ? '#2D91FF' : '#FF4E4E', 21, 1.0);
      } else if (g.op === 'damage') {
        this.player.damageMult += g.value / 100;
        DLY.Audio.playGatePositive();
        this.player.triggerLevelUpRing('#6CFD0F');
        this.hud.spawnFloater(this.player.x, this.player.y + 2.4, this.player.z, `伤害 +${g.value}%`, '#6CFD0F', 22, 1.0);
      } else if (g.op === 'tank') {
        this.player.enableTank();
        DLY.Audio.playTankSpawn();
        this._showToast('重装支援', '装甲坦克出击！', '主炮自动发射高爆炮弹');
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, '装甲坦克出击!', '#6CFD0F', 23, 1.15);
      } else if (g.op === 'drone') {
        this.player.enableDrone();
        DLY.Audio.playWeaponUp();
        this._showToast('空中支援', '战斗无人机部署！', '自动锁定目标高射速支援');
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, '无人机升空!', '#0BF8FE', 23, 1.15);
      } else if (g.op === 'bulldozer') {
        this.player.enableBulldozer();
        DLY.Audio.playTankSpawn();
        this._showToast('推进武装', '金块铲车装备！', '前方冲撞直接碾碎僵尸与木门');
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, '金块铲车出击!', '#FFD23F', 23, 1.15);
      } else if (g.op === 'shield') {
        this.player.addShield(g.value || 3);
        DLY.Audio.playGatePositive();
        this.vfx.burst(g.x, g.y + 1.2, g.z, '#0BF8FE', 18, 8, 1.0);
        this._showToast('能量护盾', `获得 ${g.value || 3} 层护盾`, '可自动抵挡致命伤害与撞击');
        this.hud.spawnFloater(this.player.x, this.player.y + 2.5, this.player.z, `护盾 +${g.value || 3}层!`, '#0BF8FE', 22, 1.1);
      }
      this._syncTopHud();
    }

    _updateWorldEntities(dt, halfW) {
      const px = this.player.x;
      const py = this.player.y;
      const pz = this.player.z;
      const pRadius = this.player.getRadius();

      // 1. Buff 门触发
      for (const g of this.gates) {
        if (g.consumed) continue;
        g.update(dt, this.runTime, halfW);
        if (Math.abs(py - g.y) <= 1.8 && Math.abs(pz - g.z) <= 0.75 && Math.abs(px - g.x) <= g.width * 0.5 + pRadius * 0.4) {
          this._applyGate(g);
        }
      }

      // 2. 破坏门碰撞
      for (const d of this.doors) {
        if (d.dead) continue;
        d.update(dt);
        if (py < 1.8 && Math.abs(pz - d.z) <= 0.65 && Math.abs(px - d.x) <= d.width * 0.5 + pRadius * 0.45) {
          if (this.player.hasBulldozer) {
            d.kill();
            this.runGold += 30;
            this.vfx.burst(d.x, 1.0, d.z, '#FFD23F', 18, 8, 1.0);
            this.hud.spawnFloater(d.x, 2.0, d.z, '铲车撞碎 +30🪙', '#FFD23F', 20, 1.0);
            DLY.Audio.playExplosion();
          } else {
            d.kill();
            this._applyPlayerDamage(d.penaltyUnits, '撞门');
          }
          this._syncTopHud();
        }
      }

      // 3. 道具更新与全类型拾取/碰撞/磁铁吸附处理
      const magnetActive = this.player.magnetTimer > 0;
      for (const p of this.props) {
        if (p.dead) {
          p.group.visible = false;
          continue;
        }
        p.update(dt, this.runTime, halfW);
        if (Math.abs(py - p.y) > 1.8) continue;

        if (magnetActive && (p.kind === 'roadBullet' || p.kind === 'shieldPickup' || p.kind === 'medKit' || p.kind === 'magnetCore' || p.kind === 'rewardBubble')) {
          const distMag = Math.hypot(px - p.x, pz - p.z);
          if (distMag < 14 && distMag > 0.1) {
            p.x += ((px - p.x) / distMag) * 18 * dt;
            p.z += ((pz - p.z) / distMag) * 18 * dt;
            p.group.position.x = p.x;
            p.group.position.z = p.z;
          }
        }

        if (Math.hypot(px - p.x, pz - p.z) <= p.radius + pRadius * 0.72) {
          if (p.kind === 'jumpRamp') {
            if (!p.triggered) {
              p.triggered = true;
              if (this.subFsm.currentStateId !== 'FLYING') {
                this.subFsm.changeState('FLYING');
              }
            }
          } else if (p.kind === 'speedPad') {
            if (!p.triggered) {
              p.triggered = true;
              this.player.triggerBoost(2.2);
              DLY.Audio.playBoost();
              this.vfx.shockwave(px, 0.1, pz, '#0BF8FE', 3.4, 0.35);
              this.hud.spawnFloater(px, py + 2.1, pz, '氮气加速 +35%射速!', '#0BF8FE', 20, 0.95);
            }
          } else if (p.kind === 'roadBullet') {
            p.kill();
            this.vfx.burst(p.x, p.y + 0.5, p.z, '#FFD23F', 12, 6, 0.8);
            this.player.fireRateMult = Math.min(2.6, this.player.fireRateMult + p.rewardValue / 100);
            this.runGold += 15;
            DLY.Audio.playGatePositive();
            this.hud.spawnFloater(px, py + 2.0, pz, `弹药补给 射速+${p.rewardValue}%`, '#FFD23F', 18, 0.9);
            this._syncTopHud();
          } else if (p.kind === 'shieldPickup') {
            p.kill();
            const val = p.rewardValue || 3;
            this.player.addShield(val);
            this.vfx.burst(p.x, p.y + 0.9, p.z, '#0BF8FE', 16, 7, 1.0);
            DLY.Audio.playGatePositive();
            this.hud.spawnFloater(px, py + 2.2, pz, `护盾 +${val}层!`, '#0BF8FE', 21, 1.0);
            this._syncTopHud();
          } else if (p.kind === 'medKit') {
            p.kill();
            this.player.addUnits(5);
            this.player.addShield(1);
            this.vfx.burst(p.x, p.y + 0.9, p.z, '#22FF88', 18, 7.5, 1.0);
            DLY.Audio.playGatePositive();
            this.hud.spawnFloater(px, py + 2.2, pz, '医疗箱 +5人 +1盾!', '#22FF88', 21, 1.05);
            this._syncTopHud();
          } else if (p.kind === 'magnetCore') {
            p.kill();
            this.player.triggerMagnet(10.0);
            this.vfx.burst(p.x, p.y + 0.9, p.z, '#E056FD', 18, 7.5, 1.0);
            DLY.Audio.playWeaponUp();
            this._showToast('战地磁铁', '吸附开启 (10秒)', '自动吸附周围补给且击杀金币翻倍');
            this.hud.spawnFloater(px, py + 2.2, pz, '磁铁吸附+双倍金币!', '#E056FD', 21, 1.05);
            this._syncTopHud();
          } else if (p.kind === 'airstrikeBeacon' || p.kind === 'empBomb') {
            p.kill();
            this._onPropBroken(p);
          } else if (p.kind === 'weaponCrate' || p.kind === 'overdriveBox' || p.kind === 'goldChest') {
            // 武器箱/狂暴空投/宝箱必须靠射击打爆解锁，直接撞击只会损毁并扣员！
            p.kill();
            this.vfx.burst(p.x, p.y + 0.8, p.z, '#FF4E4E', 14, 7, 0.9);
            if (this.player.hasBulldozer) {
              this.runGold += 10;
            } else {
              this._applyPlayerDamage(1, '撞毁补给');
            }
            this._syncTopHud();
          } else if (p.kind === 'rewardBubble') {
            p.kill();
            this.vfx.burst(p.x, p.y + 1.0, p.z, '#0BF8FE', 14, 7, 0.9);
            this._grantPropReward(p);
            this._syncTopHud();
          } else if (p.kind === 'oilBarrel' || p.kind === 'cryoBarrel') {
            p.kill();
            this._onPropBroken(p);
            if (!this.player.hasBulldozer) {
              this._applyPlayerDamage(2);
            }
            this._syncTopHud();
          } else if (p.kind === 'sawBlade') {
            p.kill();
            if (this.player.hasBulldozer) {
              this.runGold += 25;
              this.vfx.burst(p.x, 0.8, p.z, '#FFD23F', 16, 7, 1.0);
              DLY.Audio.playExplosion();
            } else {
              this._applyPlayerDamage(3, '锯齿切割');
            }
            this._syncTopHud();
          } else if (p.kind === 'iceWall' || p.kind === 'spike') {
            p.kill();
            if (this.player.hasBulldozer) {
              this.runGold += 15;
              this.vfx.burst(p.x, 0.8, p.z, '#FFD23F', 12, 6, 0.9);
            } else {
              const dmg = p.kind === 'spike' ? 3 : 2;
              this._applyPlayerDamage(dmg, '受阻');
            }
            this._syncTopHud();
          }
        }
      }

      // 4. 僵尸推进与近战碰撞
      const diff = this.activeDiff || this._getDiff();
      for (const e of this.enemies) {
        if (e.dead) {
          e.group.visible = false;
          continue;
        }
        e.update(dt, this.runTime, px, pz, halfW, this.vfx);

        // Boss 震地冲击波 + 定期召唤两侧小僵尸潮与重甲护卫
        if (e.isBoss && this.bossEngaged) {
          e.stompCooldown -= dt;
          if (e.stompCooldown <= 0) {
            e.stompCooldown = 2.4;
            this.vfx.shockwave(e.x, 0.12, e.z, '#FF2A55', 5.8, 0.48);
            this._triggerShake(0.32, 0.3);
            DLY.Audio.playExplosion();
            if (Math.hypot(px - e.x, pz - e.z) < 6.4 && py < 1.2) {
              this._applyPlayerDamage(3, '震地冲击');
            }
          }

          e.summonCooldown -= dt;
          if (e.summonCooldown <= 0) {
            e.summonCooldown = diff.summonInterval || 3.8;
            e.summonWaveCount = (e.summonWaveCount || 0) + 1;
            const spawnOffsets = [-3.0, -1.6, 0, 1.6, 3.0];
            for (const ox of spawnOffsets) {
              const sx = THREE.MathUtils.clamp(e.x + ox, -(halfW - 0.6), halfW - 0.6);
              const minion = new DLY.EnemyEntity(this.scene, 'LittleEnemy', sx, e.z - 2.2, 1.35 * diff.hpMult, null, false, diff.speedMult);
              this.enemies.push(minion);
            }
            if (e.summonWaveCount % 2 === 0) {
              const bx = THREE.MathUtils.clamp(e.x, -(halfW - 0.8), halfW - 0.8);
              this.enemies.push(new DLY.EnemyEntity(this.scene, 'PanHuEnemy', bx, e.z - 2.6, 1.25 * diff.hpMult, null, false, diff.speedMult));
            }
            this.vfx.shockwave(e.x, 0.14, e.z - 1.5, '#0BF8FE', 4.8, 0.45);
            this.hud.spawnFloater(e.x, 3.1, e.z, 'BOSS 召唤尸潮!', '#FF9E1B', 20, 1.0);
          }

          if ((this.currentChapter.id || 1) >= 4 || (this.currentChapter.id || 1) % 10 === 0) {
            e.meteorCooldown -= dt;
            if (e.meteorCooldown <= 0) {
              e.meteorCooldown = 5.2;
              const mx = THREE.MathUtils.clamp(px, -(halfW - 1.2), halfW - 1.2);
              const mz = Math.min(e.z - 2.5, pz + 1.8);
              this.pendingMeteors.push({ x: mx, z: mz, timer: 1.15 });
              this.vfx.spawnAirstrikeTelegraph(mx, mz, 1.15);
            }
          }
        }

        if (py < 1.5 && Math.hypot(px - e.x, pz - e.z) <= e.radius + pRadius * 0.78) {
          if (e.isBoss) {
            this._applyPlayerDamage(3);
            // 轻微弹开 Boss 避免单帧秒杀
            e.z += 2.2;
          } else if (this.player.hasBulldozer) {
            this._damageEnemy(e, e.hp + 10);
          } else {
            this._damageEnemy(e, e.hp + 10);
            const meleeDmg = e.isMiniBoss ? 4 : e.typeId === 'PanHuEnemy' ? 3 : 1;
            this._applyPlayerDamage(meleeDmg);
          }
        }
      }
    }

    _updateCamera(dt) {
      if (!this.player) return;
      const isFlying = this.subFsm.currentStateId === 'FLYING';
      const isBoss = this.inBossArena;

      const targetCamX = this.player.x * 0.48;
      const targetCamY = isFlying ? 12.2 : isBoss ? 10.6 : 9.4;
      const targetCamZ = this.player.z - (isFlying ? 12.5 : isBoss ? 11.8 : 10.2);

      const alpha = Math.min(1, dt * 6.5);
      this.cameraPos.x += (targetCamX - this.cameraPos.x) * alpha;
      this.cameraPos.y += (targetCamY - this.cameraPos.y) * alpha;
      this.cameraPos.z += (targetCamZ - this.cameraPos.z) * alpha;

      let sx = 0;
      let sy = 0;
      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        sx = (Math.random() - 0.5) * this.shakeMag;
        sy = (Math.random() - 0.5) * this.shakeMag;
        if (this.shakeTime <= 0) this.shakeMag = 0;
      }

      this.camera.position.set(this.cameraPos.x + sx, this.cameraPos.y + sy, this.cameraPos.z);

      const lookX = this.player.x * 0.35;
      const lookY = this.player.y * 0.5 + 1.0;
      const lookZ = this.player.z + (isBoss ? 11.5 : 10.0);
      this.cameraLook.lerp(new THREE.Vector3(lookX, lookY, lookZ), Math.min(1, dt * 8));
      this.camera.lookAt(this.cameraLook);

      const targetFov = this.player.boostTimer > 0 ? 58 : 50;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
        this.camera.updateProjectionMatrix();
      }

      this.sunLight.position.set(16, 30, this.player.z - 8);
      this.sunLight.target.position.set(0, 0, this.player.z + 12);
    }

    _loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
      this._lastTime = now;

      if (this.waterTex) {
        this.waterTex.offset.y -= dt * (this.surfaceScrollSpeed || 0.14);
        this.waterTex.offset.x += dt * 0.03;
      }
      if (this.portalRings && this.portalRings.length >= 2) {
        this.portalRings[0].rotation.z += dt * 1.1;
        this.portalRings[1].rotation.z -= dt * 1.8;
      }

      this.fsm.update(dt);
      if (this.scenery && (this.fsm.currentStateId === 'PLAYING' || this.fsm.currentStateId === 'LOBBY')) {
        this.scenery.update(dt, this.runTime, this.player ? this.player.z : 0);
      }
      if (this.skyGroup) {
        this.skyGroup.position.z = this.camera.position.z;
      }
      this.renderer.render(this.scene, this.camera);

      const isPlaying = this.fsm.currentStateId === 'PLAYING';
      this.hud.render(dt, {
        active: isPlaying && !!this.player,
        camera: this.camera,
        player: this.player,
        boss: this.boss,
        bossVisible: this.bossEngaged,
        progress: this.player ? this.player.z / Math.max(1, this.currentChapter.length) : 0,
        phaseLabel: this.gp2003PhaseLabel,
        hudTopInset: Math.max(62, (this.dom.topHud.offsetHeight || 0) + 24),
        radioActive: this.radioTimer > 0,
        elapsed: this.runTime
      });

      requestAnimationFrame(this._loop);
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    DLY.game = new GameApp();
  });
})(window);
