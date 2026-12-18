import { CONFIG } from '../data/config.js';
import { Audio } from '../platform/audio.js';
import { EventScope } from '../platform/event-scope.js';
import { UpgradeCanvas } from './upgrade-picker.js';
import { InterfaceCanvas } from './interface-canvas.js';
import { mountInterfaceAccessibility } from './interface-accessibility.js';
import { noticeVisual } from './combat-feedback.js';
import {BUILD_CARDS} from '../data/builds.js';
import {openCenter,controlIds,centerAction} from './command-center.js';
import { replayPage } from './campaign-replay.js';

const DOM_IDS = {
  shell:'game-shell', topHud:'top-hud', expeditionHud:'expedition-hud', sceneProgress:'scene-progress',
  upgradeModal:'upgrade-modal', upgradeChoices:'upgrade-choices', upgradeSubtitle:'upgrade-subtitle',
  radio:'rescue-radio', supportRoster:'support-roster', resRescues:'res-rescues',
  skillDock:'skill-dock', btnSkill:'btn-skill', btnDodge:'btn-dodge',
  btnFormation:'btn-formation', btnMute:'btn-mute', btnPause:'btn-pause', btnHome:'btn-home',
  weaponToast:'weapon-toast',
  startOverlay:'start-overlay', startStageBadge:'start-stage-badge', difficultyPills:'difficulty-pills',
  btnStartSelected:'btn-start-selected', btnLobbyMute:'btn-lobby-mute',
  btnBase:'btn-base',btnChallenges:'btn-challenges',centerPanel:'center-panel',
  btnCampaign:'btn-campaign', btnCampaignBack:'btn-campaign-back', campaignReplay:'campaign-replay',
  pauseModal:'pause-modal', pauseInfo:'pause-level-info', btnResume:'btn-resume',
  btnRestartPaused:'btn-restart-paused', btnLobbyPaused:'btn-lobby-paused',
  resultModal:'result-modal', resultBox:'result-box', resultBadge:'result-badge',
  resultTitle:'result-title', resultSubtitle:'result-subtitle',
  resKills:'res-kills', resMaxSquad:'res-max-squad', resGold:'res-gold', resTime:'res-time',
  btnNextLevel:'btn-next-level', btnRetry:'btn-retry', btnResultLobby:'btn-result-lobby'
};

class GameUI {
  constructor(game) {
    this.game = game;
    this.events = new EventScope();
    this.difficultyEvents = new EventScope();
    this.upgradeEvents = new EventScope();
    this.accessibilityValues = new WeakMap();
    this.previewHidden = new Set();
  }

  bindUI() {
    mountInterfaceAccessibility();
    this.dom = Object.fromEntries(Object.entries(DOM_IDS).map(([k, id]) => [k, document.getElementById(id)]));
    this.interface = new InterfaceCanvas(this.game, this);
    this.upgradePicker = new UpgradeCanvas(this.game, this.dom, this.upgradeEvents);
    for (const id of ['quality-lobby', 'quality-pause']) {
      const control = document.getElementById(id);
      this.events.listen(control, 'click', e => e.stopPropagation());
      this.events.listen(control, 'keydown', e => e.stopPropagation());
      this.events.listen(control, 'change', () => this.game.quality.setMode(control.value));
    }
    this.syncQuality();

    const toggleMute = e => { if (e) e.stopPropagation(); Audio.toggleMute(); };
    this.events.listen(this.dom.btnMute, 'click', () => toggleMute());
    this.events.listen(this.dom.btnLobbyMute, 'click', toggleMute);
    this.events.listen(this.dom.btnFormation, 'click', () => this.game.player?.toggleFormation());
    this.events.listen(this.dom.btnBase,'click',()=>openCenter(this));
    this.events.listen(this.dom.btnChallenges,'click',()=>openCenter(this,2));
    this.centerControls={};
    for(const id of controlIds) {
      const node=this.centerControls[id]=document.getElementById('center-'+id);
      this.events.listen(node,'click',()=>centerAction(this,id));
    }
    this.events.listen(this.dom.btnCampaign,'click',()=>this.openCampaign());
    this.events.listen(this.dom.btnCampaignBack,'click',()=>this.campaignBack());
    this.campaignControls=Array.from({length:10},(_,i)=>{
      const node=document.getElementById(`campaign-cell-${i}`);
      this.events.listen(node,'click',()=>this.enterCampaignCell(i));
      return node;
    });
    const startSelected = e => {
      e.stopPropagation();
      if(this.screen!=='lobby') return;
      Audio.unlock();this.game.depart();
    };
    this.events.listen(this.dom.btnStartSelected, 'click', startSelected);
    this.events.listen(this.dom.startOverlay, 'pointerdown', e => {
      if (this.game.fsm.currentStateId !== 'LOBBY' || e.target.closest('button') || e.target.closest('select') || e.target.closest('.start-bottom')) return;
      Audio.unlock(); this.game.depart();
    });
    this.events.listen(this.dom.btnPause, 'click', () => { if (this.game.fsm.currentStateId === 'PLAYING') this.game.fsm.changeState('PAUSED'); });
    this.events.listen(this.dom.btnResume, 'click', () => { if (this.game.fsm.currentStateId === 'PAUSED') this.game.fsm.changeState('PLAYING'); });
    for (const btn of [this.dom.btnRestartPaused, this.dom.btnRetry]) {
      this.events.listen(btn, 'click', () => this.game.restart());
    }
    for (const btn of [this.dom.btnHome, this.dom.btnLobbyPaused, this.dom.btnResultLobby]) {
      this.events.listen(btn, 'click', () => this.game.fsm.changeState('LOBBY'));
    }
    this.events.listen(this.dom.btnNextLevel, 'click', () => {
      if(!this.game.challenge) this.game.startChapter((this.game.currentChapter.id % CONFIG.CHAPTERS.length) + 1);
    });
    if (this.dom.btnSkill) this.events.listen(this.dom.btnSkill, 'click', e => { e.stopPropagation(); this.game.combat.activateSkill(); });
    this.events.listen(this.dom.btnDodge, 'click', e => { e.stopPropagation(); this.game.dodge.trigger(); });
  }

  openCampaign(sector=null,group=null) {
    if(this.game.fsm.currentStateId!=='LOBBY') return;
    this.campaign=replayPage(this.game,sector,group);
    for(const [i,node] of this.campaignControls.entries()) {
      const entry=this.campaign.entries[i];
      this.publishAccessibility(node,'visible',Boolean(entry));
      this.publishAccessibility(node,'disabled',!entry?.available);
      this.publishAccessibility(node,'ariaLabel',entry?.aria ?? '');
    }
    this.showScreen('campaign');
  }

  campaignBack() {
    if(this.screen!=='campaign') return;
    const {sector,group}=this.campaign;
    if(group!==null) this.openCampaign(sector);
    else if(sector!==null) this.openCampaign();
    else this.showScreen('lobby');
  }

  enterCampaignCell(i) {
    if(this.screen!=='campaign') return;
    const {sector,group,entries}=this.campaign,entry=entries[i];
    if(!entry?.available) return;
    if(sector===null) this.openCampaign(entry.first-1);
    else if(group===null) this.openCampaign(sector,entry.first-1);
    else if(this.game.saveData.cleared.includes(entry.first)) {
      Audio.unlock();this.game.startChapter(entry.first);
    }
  }

  showScreen(screen) {
    this.screen = screen; this.interface.resetInput();
    if(screen!=='campaign') this.campaign=null;
    this.previewHidden.clear();
    this.interface.canvas.inert = screen === 'choosing';
    this.dom.shell.classList.toggle('choosing', screen === 'choosing');
    for (const node of [this.dom.topHud, this.dom.expeditionHud, this.dom.supportRoster]) node.inert = screen === 'choosing';
    if (screen !== 'choosing') this.upgradePicker.hide();
    this.dom.upgradeModal.classList.toggle('hidden', screen !== 'choosing');
    this.dom.startOverlay.classList.toggle('hidden', screen !== 'lobby');
    this.dom.centerPanel.classList.toggle('hidden',screen!=='center');
    this.dom.campaignReplay.classList.toggle('hidden',screen!=='campaign');
    this.dom.sceneProgress.classList.toggle('hidden', screen !== 'loading');
    this.dom.topHud.classList.toggle('hidden', !this.battleScreen);
    this.dom.resultModal.classList.toggle('hidden', screen !== 'result');
    if (this.dom.skillDock) this.dom.skillDock.classList.toggle('hidden', screen !== 'playing');
    if (screen !== 'playing') this.toastView=null;
  }

  renderDifficultyPills() {
    this.difficultyEvents.dispose();
    const container = this.dom.difficultyPills;
    if (!container || !CONFIG.DIFFICULTIES) return;
    container.innerHTML = '';
    for (const diff of Object.values(CONFIG.DIFFICULTIES)) {
      const pill = document.createElement('button');
      pill.type = 'button'; pill.dataset.diff = diff.id;
      pill.className = 'diff-pill' + (diff.id === this.game.selectedDifficulty ? ' active' : '');
      pill.textContent = diff.name;
      this.difficultyEvents.listen(pill, 'click', e => {
        e.stopPropagation(); this.game.selectedDifficulty = this.game.saveData.difficulty = diff.id;
        this.game.saveProgress(); this.renderDifficultyPills();
      });
      container.appendChild(pill);
    }
  }

  syncExpedition(mission) {this.expeditionView=mission;}

  get expeditionVisible() {
    return !this.game.bossEngaged && !this.previewHidden.has('expedition')
      && (this.screen==='playing' || this.screen==='paused' || this.screen==='choosing');
  }
  get battleScreen() {return ['playing','paused','choosing','result'].includes(this.screen);}
  get rosterVisible() {return this.battleScreen && !this.previewHidden.has('roster');}
  get loadingLabel() {
    const {assets,loading}=this.game;
    if(loading.keys.some(key=>assets.pending.get(key)?.retries)) return '正在重试未加载的资源';
    return loading.target==='LOBBY'?'正在加载游戏资源':'正在加载关卡地图';
  }
  get loadingPercent() {
    const {assets,loading}=this.game;
    const completed=loading.keys.reduce((n,key)=>n+Number(!!assets.loadedKeys[key]),0);
    return Math.floor(100*completed/loading.keys.length);
  }
  get pauseVisible() {return this.screen==='paused' && !this.previewHidden.has('pause');}
  get radioNotice() {return this.screen==='playing' && this.game.radioTimer>0 ? this.radioView : null;}
  get toastNotice() {return this.screen==='playing' && this.game.toastTimer>0 ? this.toastView : null;}
  get dodgeDisabled() {
    const {dodge,subFsm,player}=this.game;
    return this.screen!=='playing' || this.game.countdown>0 || !player?.count || subFsm.currentStateId==='FLYING' || dodge.cooldown>0 || dodge.active;
  }
  setPreviewHidden(panel,hidden=true) {
    if(hidden) this.previewHidden.add(panel);else this.previewHidden.delete(panel);
    this.interface.dirty=true;
  }

  showUpgrades(ids, encounterName) { this.upgradePicker.show(ids, encounterName); }

  syncStartOverlay() {
    const total = CONFIG.CHAPTERS.length;
    const lv = Math.max(1, Math.min(total, this.game.saveData.currentLevel || this.game.selectedChapterId || 1));
    this.game.selectedChapterId = lv;
    const ch = CONFIG.CHAPTERS[lv - 1] || CONFIG.CHAPTERS[0];
    const themeTitle = ch.name.replace(/^第\s*\d+\s*关\s*·\s*/, '');
    if (this.dom.startStageBadge) this.dom.startStageBadge.textContent = `第 ${ch.id} / ${total} 关 · ${themeTitle}`;
    if (this.dom.btnStartSelected) this.dom.btnStartSelected.textContent = `▶ 开始第 ${ch.id} 关`;
  }

  syncQuality() {
    if (!this.dom) return;
    const quality = this.game.quality;
    for (const id of ['quality-lobby', 'quality-pause']) {
      document.getElementById(id).value = quality.mode;
      document.getElementById(`${id}-detail`).textContent = quality.mode === 'auto' ? `当前${quality.profile.name}档` : '';
    }
  }

  showResult(isVictory) {
    const rating = this.game.performance.result || this.game.performance.snapshot(isVictory);
    const {player,currentChapter,runGold,runTime,rescuedRoles,survivors,kills,endless}=this.game;
    const {firepower,challenge,builds,expedition}=this.game;
    const path=BUILD_CARDS[[...builds.modules].at(-1)]?.name || firepower.weapon.name;
    const hint=challenge?.id==='defense'?'优先消灭逼近防线的敌人':
      rating.mainLoss?.source==='撞击'?'横移避开近身敌人，留好闪避':
      !isVictory && this.game.bossEngaged?'集中攻击亮点，躲开地面预警':
      rescuedRoles.length<survivors.length?'接近彩色救援环，提高救援率':
      rating.hits>2?'用闪避穿过预警区，减少受击':
      !challenge?.arena && expedition.completed<3?'完成途中遭遇，提高任务分':
      rating.killRate<90?'切换圆阵，清理两侧漏网敌人':'精准闪避后，下一轮齐射伤害更高';
    const result=this.resultView={
      path,hint,leader:firepower.leader,streak:firepower.best,
      challenge:challenge?.title,points:challenge?.score,meters:Math.floor(player.z),
      victory:isVictory,rating,kills:kills+(endless?.kills || 0),maxSquad:Math.max(player?.maxReachedCount || 0,endless?.maxSquad || 0,challenge?.maxSquad || 0),
      gold:(endless?.gold || 0)+(isVictory?runGold:Math.floor(runGold*.5)),time:`${(runTime+(endless?.seconds || 0)).toFixed(1)}s`,
      rescues:`${rescuedRoles.length+(endless?.rescues || 0)} / ${survivors.length+(endless?.survivors || 0)}`,
      distance:endless && `∞ ${endless.distance(this.game)} m · 最佳 ${this.game.saveData.endlessBest?.[this.game.selectedDifficulty] || 0} m`,
      nextLabel:currentChapter.id<CONFIG.CHAPTERS.length?'下一关':'重玩第 1 关'
    };
    this.showScreen('result');
    this.dom.resultBox.classList.toggle('victory', isVictory);
    this.dom.resultBox.classList.toggle('defeat', !isVictory);
    this.dom.resultBox.ariaLabel+='，最高连杀 '+result.streak+'，'+path+'，'+hint+(challenge?'，'+challenge.name+'，'+challenge.score+' 分':'');
    this.dom.resultBadge.textContent = isVictory ? 'VICTORY' : 'DEFEAT';
    this.dom.resultTitle.textContent = `${isVictory ? '胜利通关！' : '落地成盒'} · ${rating.grade}`;
    const loss=rating.mainLoss?`，主要减员 ${rating.mainLoss.source} ${rating.mainLoss.units} 人`:'';
    this.dom.resultBox.ariaLabel = `评级 ${rating.grade}，击倒率 ${rating.killRate}%，受击 ${rating.hits} 次，精准闪避 ${rating.perfectDodges} 次${loss}`;
    this.dom.resultSubtitle.textContent = isVictory
      ? `${this.game.currentChapter.name} 挑战成功！完成 ${this.game.expedition.completed}/3 项任务`
      : '小队全员阵亡，重新集结火力再战一次吧！';
    if(endless) this.dom.resultSubtitle.textContent=result.distance;
    this.dom.resKills.textContent = String(result.kills);
    this.dom.resMaxSquad.textContent = String(result.maxSquad);
    this.dom.resGold.textContent = String(result.gold);
    this.dom.resTime.textContent = result.time;
    this.dom.resRescues.textContent = result.rescues;
    this.dom.btnNextLevel.textContent = result.nextLabel;
    this.dom.btnNextLevel.classList.toggle('hidden', !isVictory || !!challenge);
  }

  showToast(badge, title, desc) {
    const notice = noticeVisual(badge, title);
    if (!notice) return;
    this.toastView = {...notice,announcement:`${badge}：${title}。${desc || ''}`};
    this.game.radioTimer = 0;
    this.game.toastTimer = 1.25;
  }

  showRadio(npc, rescued) {
    const {name,reward,radio}=npc.spec;
    this.radioView = {role:npc.role,name,rescued,announcement:`${name}，${rescued?reward:radio}`};
    this.game.toastTimer = 0;
    this.game.radioTimer = rescued ? 1.5 : 1.1;
  }

  publishAccessibility(node,field,value) {
    let fields=this.accessibilityValues.get(node);
    if(!fields) {fields={};this.accessibilityValues.set(node,fields);}
    if(fields[field]===value) return;
    fields[field]=value;
    if(field==='visible') node.classList.toggle('hidden',!value);
    else node[field]=value;
  }

  syncAccessibility() {
    const {dom,game:g}=this,p=g.player,m=this.expeditionView;
    const publish=(node,field,value)=>this.publishAccessibility(node,field,value);
    const playing=this.screen==='playing';
    const diff=g.activeDiff || g._getDiff();
    publish(dom.pauseModal,'visible',this.pauseVisible);
    if(this.pauseVisible) publish(dom.pauseInfo,'textContent',`${g.currentChapter.name} (${diff.name})`);
    publish(dom.expeditionHud,'visible',Boolean(m && this.expeditionVisible));
    publish(dom.supportRoster,'visible',this.rosterVisible);
    for(const [node,notice] of [[dom.radio,this.radioNotice],[dom.weaponToast,this.toastNotice]]) {
      publish(node,'visible',Boolean(notice));
      publish(node,'textContent',notice?.announcement ?? '');
    }
    const audio=Audio.muted?'取消静音':'静音';
    publish(dom.btnMute,'ariaLabel',audio);publish(dom.btnLobbyMute,'ariaLabel',audio);
    if(this.screen==='loading') publish(dom.sceneProgress,'value',this.loadingPercent);
    if(!p || !this.battleScreen) return;
    const weapon=g.firepower.weapon;
    const stage=g.challenge?g.challenge.title:g.endless?`∞ ${g.endless.distance(g)} m`:`第 ${g.currentChapter.id} 关`;
    const stats=`${stage}，${diff.name}，队员 ${p.count}，金币 ${g.runGold}，${weapon.name}，护盾 ${p.shield}，无人机 ${p.droneCount}，救援 ${g.rescuedRoles.length}/${g.survivors.length}`;
    publish(dom.topHud,'ariaLabel',g.expedition.hazardHint?stats+'，'+g.expedition.hazardHint:stats);
    if(this.rosterVisible) {
      const roster=g.survivors.map(npc=>`${npc.spec.name}${g.rescuedRoles.includes(npc.role)?'已归队':'待救援'}，${npc.spec.reward}`).join('。');
      publish(dom.supportRoster,'ariaLabel',roster?`本局救援支援，${roster}`:'本局救援支援');
    }
    if(m && this.expeditionVisible) {
      const distance=Number.isFinite(m.distance)?`约 ${Math.ceil(m.distance/10)*10} 米`:m.detail;
      const summary=m.kind==='branch'?`${m.title}，${distance}。${m.instruction}`
        : m.routeVisual==='stolen'?`${m.title}，${m.detail}`
        : m.routeEvent?`${m.title}，${m.time===null?'完成':`${m.detail}，剩余 ${m.time} 秒`}`
          : `${m.title}，${distance}，任务 ${m.completed}/3${m.instruction?`。${m.instruction}`:''}`;
      publish(dom.expeditionHud,'ariaLabel',summary);
    }
    publish(dom.btnFormation,'disabled',!playing || p.formationCooldown>0);
    publish(dom.btnFormation,'ariaLabel',p.formationMode==='circle'?'圆阵，切换为三角阵':'三角阵，切换为圆阵');
    publish(dom.btnDodge,'disabled',this.dodgeDisabled);
    publish(dom.btnDodge,'ariaLabel',g.subFsm.currentStateId==='FLYING'?'滑翔中，无法闪避':g.dodge.cooldown>0?`横向闪避，冷却约 ${Math.ceil(g.dodge.cooldown)} 秒`:'横向闪避');
    publish(dom.btnSkill,'disabled',!playing || g.skillEnergy<100);
    publish(dom.btnSkill,'ariaLabel',g.skillEnergy>=100?'轨道轰炸':'轨道轰炸充能中');
  }

  dispose() {
    this.interface.dispose(); this.upgradePicker.hide();
    this.events.dispose(); this.difficultyEvents.dispose();
  }
}

export { GameUI };
