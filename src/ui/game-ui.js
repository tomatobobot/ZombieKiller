import { CONFIG } from '../data/config.js';

import { Audio } from '../platform/audio.js';
import { EventScope } from '../platform/event-scope.js';
import { setSurvivorPortrait } from './survivor-portrait.js';
import { UpgradeCanvas } from './upgrade-picker.js';
import { InterfaceCanvas } from './interface-canvas.js';
import { mountInterfaceAccessibility } from './interface-accessibility.js';
import { setSkillArt } from './skill-art.js';
import { noticeVisual } from './combat-feedback.js';

class GameUI {
  constructor(game) {
    this.game = game;
    this.events = new EventScope();
    this.difficultyEvents = new EventScope();
    this.upgradeEvents = new EventScope();
  }

  bindUI() {
    mountInterfaceAccessibility();
    this.dom = {
      shell: document.getElementById('game-shell'),
      topHud: document.getElementById('top-hud'),
      expeditionHud: document.getElementById('expedition-hud'),
      objectiveTitle: document.getElementById('objective-title'),
      objectiveDetail: document.getElementById('objective-detail'),
      objectiveArt: document.getElementById('objective-art'),
      routeOptions: document.getElementById('route-options'),
      supplyOption: document.getElementById('route-supply'),
      eliteOption: document.getElementById('route-elite'),
      routeProgress: document.getElementById('route-progress'),
      routeStage: document.getElementById('route-stage'),
      upgradeModal: document.getElementById('upgrade-modal'),
      upgradeChoices: document.getElementById('upgrade-choices'),
      upgradeSubtitle: document.getElementById('upgrade-subtitle'),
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
      radioPortrait: document.getElementById('radio-portrait'),
      supportRoster: document.getElementById('support-roster'),
      rosterMembers: document.getElementById('roster-members'),
      resRescues: document.getElementById('res-rescues'),
      skillDock: document.getElementById('skill-dock'),
      btnSkill: document.getElementById('btn-skill'),
      btnDodge: document.getElementById('btn-dodge'),
      skillFill: document.getElementById('skill-fill'),
      skillText: document.getElementById('skill-text'),
      btnFormation: document.getElementById('btn-formation'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),
      btnHome: document.getElementById('btn-home'),
      weaponToast: document.getElementById('weapon-toast'),
      toastTitle: document.getElementById('toast-title'),
      toastArt: document.getElementById('toast-art'),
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
    this.interface=new InterfaceCanvas(this.game,this);
    this.upgradePicker=new UpgradeCanvas(this.game,this.dom,this.upgradeEvents);
    setSkillArt(document.getElementById('route-supply-art'),'recovery');
    setSkillArt(document.getElementById('route-elite-art'),'elite');

    const syncMuteButtons = () => {
      const m = Audio.muted;
      this.dom.btnMute.textContent = m ? '🔇' : '🔊';
      this.dom.btnLobbyMute.textContent = m ? '🔇' : '🔊';
    };
    syncMuteButtons();
    for (const id of ['quality-lobby','quality-pause']) {
      const control=document.getElementById(id);
      this.events.listen(control,'click',e=>e.stopPropagation());
      this.events.listen(control,'keydown',e=>e.stopPropagation());
      this.events.listen(control,'change',()=>this.game.quality.setMode(control.value));
    }
    this.syncQuality();

    this.events.listen(this.dom.btnMute, 'click', () => {
      Audio.toggleMute();
      syncMuteButtons();
    });
    this.events.listen(this.dom.btnLobbyMute, 'click', (e) => {
      e.stopPropagation();
      Audio.toggleMute();
      syncMuteButtons();
    });

    this.events.listen(this.dom.btnFormation, 'click', () => {
      if (!this.game.player) return;
      const mode = this.game.player.toggleFormation();
      this.dom.btnFormation.textContent = mode === 'circle' ? '阵形: 圆形' : '阵形: 三角';
    });

    this.events.listen(this.dom.btnStartSelected, 'click', (e) => {
      e.stopPropagation();
      Audio.unlock();
      this.game.startChapter(this.game.selectedChapterId);
    });

    // 点击开始界面任意空白区域立即进入战斗
    this.events.listen(this.dom.startOverlay, 'pointerdown', (e) => {
      if (this.game.fsm.currentStateId !== 'LOBBY') return;
      if (e.target.closest('button') || e.target.closest('select') || e.target.closest('.start-bottom')) return;
      Audio.unlock();
      this.game.startChapter(this.game.selectedChapterId);
    });

    this.events.listen(this.dom.btnPause, 'click', () => {
      if (this.game.fsm.currentStateId === 'PLAYING') {
        this.game.fsm.changeState('PAUSED');
      }
    });

    this.events.listen(this.dom.btnResume, 'click', () => {
      if (this.game.fsm.currentStateId === 'PAUSED') {
        this.game.fsm.changeState('PLAYING');
      }
    });

    this.events.listen(this.dom.btnRestartPaused, 'click', () => {
      this.game.startChapter(this.game.currentChapter.id);
    });

    this.events.listen(this.dom.btnHome, 'click', () => {
      this.game.fsm.changeState('LOBBY');
    });
    this.events.listen(this.dom.btnLobbyPaused, 'click', () => {
      this.game.fsm.changeState('LOBBY');
    });
    this.events.listen(this.dom.btnResultLobby, 'click', () => {
      this.game.fsm.changeState('LOBBY');
    });

    this.events.listen(this.dom.btnRetry, 'click', () => {
      this.game.startChapter(this.game.currentChapter.id);
    });

    this.events.listen(this.dom.btnNextLevel, 'click', () => {
      const nextId = (this.game.currentChapter.id % CONFIG.CHAPTERS.length) + 1;
      this.game.startChapter(nextId);
    });

    if (this.dom.btnSkill) {
      this.events.listen(this.dom.btnSkill, 'click', (e) => {
        e.stopPropagation();
        this.game.combat.activateSkill();
      });
    }
    this.events.listen(this.dom.btnDodge,'click',e=>{e.stopPropagation();this.game.dodge.trigger();});
  }

  showScreen(screen) {
    this.screen=screen;this.interface.resetInput();
    this.interface.canvas.inert=screen==='choosing';
    if(screen!=='playing') {this.game.keys.left=this.game.keys.right=false;this.game.pointerActive=false;this.game.movePointerId=null;}
    this.dom.shell.classList.toggle('choosing', screen === 'choosing');
    for(const node of [this.dom.topHud,this.dom.expeditionHud,this.dom.supportRoster]) node.inert=screen==='choosing';
    if (screen !== 'choosing') this.upgradePicker.hide();
    this.dom.upgradeModal.classList.toggle('hidden', screen !== 'choosing');
    this.dom.expeditionHud.classList.toggle('hidden', !['playing', 'paused', 'choosing'].includes(screen));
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
    this.dom.radio.classList.toggle('hidden', screen !== 'playing' || !(this.game.radioTimer > 0));
    this.dom.supportRoster.classList.toggle('hidden', screen === 'lobby');
    this.syncDodgeUi();
  }

  renderDifficultyPills() {
    this.difficultyEvents.dispose();
    const container = this.dom.difficultyPills;
    if (!container || !CONFIG.DIFFICULTIES) return;
    container.innerHTML = '';

    for (const diff of Object.values(CONFIG.DIFFICULTIES)) {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.dataset.diff = diff.id;
      pill.className = 'diff-pill' + (diff.id === this.game.selectedDifficulty ? ' active' : '');
      pill.textContent = diff.name;

      this.difficultyEvents.listen(pill, 'click', (e) => {
        e.stopPropagation();
        this.game.selectedDifficulty = diff.id;
        this.game.saveData.difficulty = diff.id;
        this.game.saveProgress();
        this.renderDifficultyPills();
      });
      container.appendChild(pill);
    }
  }

  syncExpedition({ title, detail, progress, completed, kind='holdout', selected, instruction, ...event }) {
    this.expeditionView={title,detail,progress,completed,kind,selected,instruction,...event};
    this.dom.expeditionHud.classList.toggle('hidden', this.game.bossEngaged || !['PLAYING','PAUSED','CHOOSING'].includes(this.game.fsm.currentStateId));
    this.dom.expeditionHud.title=instruction || detail;
    this.dom.expeditionHud.ariaLabel=event.routeEvent?`${title}，${detail}${event.time===null?'，完成':`，剩余 ${event.time} 秒`}`:`${title}，${detail}，任务 ${completed}/3`;
    setSkillArt(this.dom.objectiveArt,kind==='hunt' || kind==='branch'?'elite':kind);
    this.dom.objectiveTitle.textContent = title;
    this.dom.objectiveDetail.textContent = detail;
    this.dom.routeOptions.classList.toggle('hidden',kind!=='branch');
    this.dom.supplyOption.classList.toggle('selected',selected==='supply');
    this.dom.eliteOption.classList.toggle('selected',selected==='elite');
    this.dom.routeProgress.style.width = `${event.routeEvent?event.eventProgress*100:progress}%`;
    this.dom.routeStage.textContent = event.routeEvent?(event.time===null?'✓':`${event.time}s`):`${completed}/3`;
  }

  showUpgrades(ids, encounterName) {
    this.upgradePicker.show(ids,encounterName);
  }

  syncStartOverlay() {
    const total = CONFIG.CHAPTERS.length;
    const lv = Math.max(1, Math.min(total, this.game.saveData.currentLevel || this.game.selectedChapterId || 1));
    this.game.selectedChapterId = lv;
    const ch = CONFIG.CHAPTERS[lv - 1] || CONFIG.CHAPTERS[0];
    const themeTitle = ch.name.replace(/^第\s*\d+\s*关\s*·\s*/, '');
    if (this.dom.startStageBadge) {
      this.dom.startStageBadge.textContent = `第 ${ch.id} / ${total} 关 · ${themeTitle}`;
    }
    if (this.dom.btnStartSelected) {
      this.dom.btnStartSelected.textContent = `▶ 开始第 ${ch.id} 关`;
    }
  }

  syncQuality() {
    if(!this.dom) return;
    const quality=this.game.quality;
    for(const id of ['quality-lobby','quality-pause']) {
      document.getElementById(id).value=quality.mode;
      document.getElementById(`${id}-detail`).textContent=quality.mode==='auto' ? `当前${quality.profile.name}档` : '';
    }
  }

  showResult(isVictory) {
    const rating=this.game.performance.result || this.game.performance.snapshot(isVictory);
    this.showScreen('result');
    this.dom.resultBox.classList.toggle('victory', isVictory);
    this.dom.resultBox.classList.toggle('defeat', !isVictory);
    this.dom.resultBadge.textContent = isVictory ? 'VICTORY' : 'DEFEAT';
    this.dom.resultTitle.textContent = `${isVictory?'胜利通关！':'落地成盒'} · ${rating.grade}`;
    this.dom.resultBox.ariaLabel=`评级 ${rating.grade}，击倒率 ${rating.killRate}%，受击 ${rating.hits} 次`;
    this.dom.resultSubtitle.textContent = isVictory
      ? `${this.game.currentChapter.name} 挑战成功！完成 ${this.game.expedition.completed}/3 项任务`
      : '小队全员阵亡，重新集结火力再战一次吧！';

    this.dom.resKills.textContent = this.game.kills.toString();
    this.dom.resMaxSquad.textContent = (this.game.player ? this.game.player.maxReachedCount : 1).toString();
    this.dom.resGold.textContent = (isVictory ? this.game.runGold : Math.floor(this.game.runGold * 0.5)).toString();
    this.dom.resTime.textContent = `${this.game.runTime.toFixed(1)}s`;
    this.dom.resRescues.textContent = `${this.game.rescuedRoles.length} / ${this.game.survivors.length}`;

    this.dom.btnNextLevel.textContent = this.game.currentChapter.id < CONFIG.CHAPTERS.length ? '下一关' : '重玩第 1 关';
    this.dom.btnNextLevel.classList.toggle('hidden', !isVictory);
  }

  showToast(badge, title, desc) {
    const notice=noticeVisual(badge,title);
    if(!notice) return;
    this.toastView=notice;
    setSkillArt(this.dom.toastArt,notice.art);
    this.dom.toastTitle.textContent = notice.title;
    this.dom.weaponToast.title=`${badge}：${title}。${desc || ''}`;
    this.dom.weaponToast.ariaLabel=this.dom.weaponToast.title;
    this.dom.radio.classList.add('hidden');this.game.radioTimer=0;
    this.dom.weaponToast.classList.remove('hidden');
    this.game.toastTimer = 1.25;
  }

  renderSupportRoster() {
    this.dom.rosterMembers.innerHTML = '';
    for (const npc of this.game.survivors) {
      const member = document.createElement('div');
      member.className = 'roster-member';
      member.dataset.role = npc.role;
      member.title = `${npc.spec.name}：${npc.spec.reward}`;
      const portrait = document.createElement('span');
      portrait.className = 'survivor-portrait';
      setSurvivorPortrait(portrait, npc.role);
      const name = document.createElement('span');
      name.textContent = npc.spec.name;
      member.appendChild(portrait);
      member.appendChild(name);
      this.dom.rosterMembers.appendChild(member);
    }
  }

  syncTopHud() {
    if (!this.game.player) return;
    const wcfg = CONFIG.WEAPONS[this.game.player.weaponId] || CONFIG.WEAPONS.PuTongiNanAK;
    const diff = this.game.activeDiff || this.game._getDiff();
    this.dom.levelText.textContent = `第 ${this.game.currentChapter.id}/${CONFIG.CHAPTERS.length} 关 · ${diff.name}`;
    this.dom.squadCount.textContent = this.game.player.count.toString();
    this.dom.goldCount.textContent = this.game.runGold.toString();
    this.dom.rescueCount.textContent = `${this.game.rescuedRoles.length}/${this.game.survivors.length}`;
    for (const item of this.dom.supportRoster.querySelectorAll('[data-role]')) {
      item.classList.toggle('rescued', this.game.rescuedRoles.includes(item.dataset.role));
    }
    this.dom.weaponName.textContent = wcfg.name;
    this.dom.weaponDot.style.background = wcfg.color;
    this.dom.weaponDot.style.color = wcfg.color;
    if (this.dom.shieldPill) {
      this.dom.shieldPill.classList.toggle('hidden', this.game.player.shield <= 0);
      this.dom.shieldCount.textContent = this.game.player.shield.toString();
    }
    if (this.dom.dronePill) {
      this.dom.dronePill.classList.toggle('hidden', this.game.player.droneCount <= 0);
      this.dom.droneCount.textContent = this.game.player.droneCount.toString();
    }
    this.syncSkillUi();
    this.syncDodgeUi();
    this.dom.btnFormation.textContent = this.game.player.formationMode === 'circle' ? '阵形: 圆形' : '阵形: 三角';
    this.dom.btnFormation.title=this.game.player.formationMode==='circle'?'圆阵：分散火力覆盖两侧；切换为三角阵集中破甲':'三角阵：集中火力、穿透部分护甲；切换为圆阵扩大覆盖';
  }

  syncDodgeUi() {
    if(!this.dom?.btnDodge) return;
    const dodge=this.game.dodge;
    this.dom.btnFormation.disabled=this.game.fsm.currentStateId!=='PLAYING' || this.game.player?.formationCooldown>0;
    const airborne=this.game.subFsm.currentStateId==='FLYING';
    const label=airborne?'闪避 · 滑翔中':dodge.cooldown>0?`闪避 ${(Math.ceil(dodge.cooldown*10)/10).toFixed(1)}s`:'↔ 闪避';
    if(this.dom.btnDodge.textContent!==label) this.dom.btnDodge.textContent=label;
    this.dom.btnDodge.disabled=this.game.fsm.currentStateId!=='PLAYING' || airborne || dodge.cooldown>0;
    this.dom.btnDodge.classList.toggle('ready',!this.dom.btnDodge.disabled);
  }

  syncSkillUi() {
    if (!this.dom.btnSkill) return;
    const pct = Math.max(0, Math.min(100, Math.floor(this.game.skillEnergy || 0)));
    const ready = pct >= 100;
    if (this.dom.skillFill) this.dom.skillFill.style.width = `${pct}%`;
    if (this.dom.skillText) this.dom.skillText.textContent = ready ? '⚡ 轰炸' : `⚡ ${pct}%`;
    this.dom.btnSkill.classList.toggle('ready', ready);
  }

  showRadio(npc, rescued) {
    this.radioView={role:npc.role,name:npc.spec.name,rescued};
    this.dom.radioName.textContent = `${npc.spec.name} ${rescued?'✓':'＋'}`;
    this.dom.radio.title=rescued ? npc.spec.reward : npc.spec.radio;
    setSurvivorPortrait(this.dom.radioPortrait, npc.role);
    this.dom.radio.style.setProperty('--radio-color', npc.spec.color);
    this.dom.weaponToast.classList.add('hidden');this.game.toastTimer=0;
    this.dom.radio.classList.remove('hidden');
    this.game.radioTimer = rescued ? 1.5 : 1.1;
  }

  dispose() {
    this.interface.dispose();
    this.upgradePicker.hide();
    this.events.dispose();
    this.difficultyEvents.dispose();
  }
}

export { GameUI };
