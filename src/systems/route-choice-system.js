import { THREE } from '../engine/three.js';
import {ROUTE_COLORS,routeSymbolTexture} from '../rendering/route-symbols.js';
import { grantSupport } from './support-rewards.js';
import {encounterMembers} from '../data/enemy-encounters.js';
import {ROUTE_BUDGET} from '../data/route-packs.js';
import {rewardBadges} from '../data/route-events.js';

const FORK_PREVIEW_RANGE=55;
const SUPPLY_REWARD={units:6,shield:2,energy:20};

class RouteChoiceSystem {
  constructor(game) {this.game=game;this.clear();}
  clear() {this.choices=[];this.active=null;this.supplyCount=0;this.eliteCount=0;this.rewardTime=0;this.rewards=[];}
  build(chapter) {
    this.clear();
    const root=new THREE.Group();root.name='风险与补给分支';this.game.worldGroup.add(root);
    const extra=chapter.length-chapter.baseLength;
    const plateGeometry=new THREE.PlaneGeometry(1.32,1.32);
    const arrow=new THREE.Shape();
    arrow.moveTo(-.56,.32);arrow.lineTo(0,-.34);arrow.lineTo(.56,.32);
    arrow.lineTo(.4,.32);arrow.lineTo(0,-.14);arrow.lineTo(-.4,.32);arrow.closePath();
    const markingGeometry=new THREE.ShapeGeometry(arrow).rotateX(-Math.PI/2);
    const sides=[[1,'crate',ROUTE_COLORS.supply],[-1,'elite',ROUTE_COLORS.elite]].map(([side,symbol,color])=>({
      x:side*chapter.roadWidth/4,
      name:side===1?'补给路线图标':'精英路线图标',
      plate:new THREE.MeshBasicMaterial({map:routeSymbolTexture(symbol,color,true),side:THREE.DoubleSide,forceSinglePass:true,alphaTest:.04}),
      marking:new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,depthWrite:false})
    }));
    for(const fraction of [.28,.60]) {
      const marker=new THREE.Group(),z=chapter.baseLength-20+extra*fraction;
      marker.position.z=z;root.add(marker);
      for(const {x,name,plate,marking} of sides) {
        const sign=new THREE.Mesh(plateGeometry,plate);sign.name=name;
        sign.position.set(x,1.34,0);sign.rotation.y=Math.PI;
        marker.add(sign);
        for(const offset of [-7,-3.7,-.8]) {
          const chevron=new THREE.Mesh(markingGeometry,marking);
          chevron.name='车道导向箭头';chevron.position.set(x,.035,offset);marker.add(chevron);
        }
      }
      this.choices.push({z,state:'pending',marker,index:this.choices.length});
    }
  }
  selectedRoute() {
    const {player,currentChapter}=this.game;
    // Odd roads have a middle lane. Even roads only need a small neutral strip.
    const center=currentChapter.lanes%2 ? currentChapter.roadWidth/currentChapter.lanes/2 : .5;
    if(currentChapter.id!==1 && Math.abs(player.x)<=center) return null;
    return player.x>=0?'supply':'elite';
  }
  update(dt=0) {
    const game=this.game,p=game.player;
    if(game.fsm.currentStateId!=='PLAYING' || !p || p.count<=0) return;
    this.rewardTime=Math.max(0,this.rewardTime-dt);
    if(this.active) {
      const active=this.active;active.elapsed+=dt;
      if(active.enemies.every(enemy=>enemy.combatDefeated)) {
        this.active.choice.state='cleared';this.active=null;
        game.expedition.offerBonus('精英路线胜利');
      } else if(game.bossEngaged || active.elapsed>=8 || p.z>active.choice.z+game.currentChapter.moveSpeed*8 || active.enemies.some(enemy=>enemy.routeEscaped || enemy.dead && !enemy.combatDefeated)) {
        active.choice.state='missed';this.active=null;
      }
      return;
    }
    const choice=this.choices.find(c=>c.state==='pending');
    if(choice && p.z>=choice.z) {
      const selected=this.selectedRoute();
      if(selected) this.choose(choice,selected);
      else {choice.state='missed';choice.marker.visible=false;}
    }
  }
  choose(choice,kind) {
    const game=this.game,p=game.player;
    if(!this.choices.includes(choice) || !['supply','elite'].includes(kind) || choice.state!=='pending' || game.fsm.currentStateId!=='PLAYING' || p.count<=0) return false;
    choice.state=kind;choice.marker.visible=false;
    if(kind==='supply') {
      const count=p.count,shield=p.shield,energy=game.skillEnergy;
      this.supplyCount++;grantSupport(game,SUPPLY_REWARD);
      const gained={units:p.count-count,shield:p.shield-shield,energy:game.skillEnergy-energy};
      this.rewards=rewardBadges(gained,Object.keys(gained).filter(key=>gained[key]>0));
      this.rewardTime=1.4;
    } else {
      this.eliteCount++;
      const ch=game.currentChapter,hp=(ch.hpScale || 1)*.85;
      const capacity=Math.max(0,ROUTE_BUDGET.maxAlive-game.enemies.filter(e=>!e.dead && e.expedition).length);
      if(capacity===0) {choice.state='missed';return true;}
      const enemies=encounterMembers(ch,choice.index,5,0).slice(0,capacity).map(member=>{
        const x=member.elite?0:(member.index-2.5)*ch.roadWidth*.17;
        const enemy=member.elite?game.levels.spawnMiniBoss(x,p.z+24,hp):game.levels.spawnEnemy(member.type,x,p.z+member.distance,hp*game.activeDiff.hpMult,game.activeDiff.speedMult);
        enemy.encounterRole=member.role;if(member.role==='flank')game.enemyAbilities.armEntry(enemy);return enemy;
      });
      enemies.forEach(enemy=>{enemy.expedition=true;enemy.spawnFade=0;});
      this.active={kind:'eliteRoute',choice,enemies,elapsed:0};
      game.ui.showToast('精英路线','行进中击败重装与护卫','胜利后额外三选一，错过继续前进');
    }
    return true;
  }
  hint() {
    if(this.active) return {kind:'elite',title:'精英挑战',detail:`${this.active.enemies.filter(e=>!e.dead).length} 敌`,instruction:'清除重装与护卫后额外三选一'};
    if(this.rewardTime>0) return {kind:'recovery',routeVisual:'reward',title:'已领取补给',detail:'补给已加入小队',
      rewards:this.rewards,routeEvent:true,eventProgress:1,time:null};
    const choice=this.choices.find(c=>c.state==='pending'),p=this.game.player;
    if(!choice || choice.z-p.z>FORK_PREVIEW_RANGE) return null;
    const distance=Math.max(0,choice.z-p.z),selected=this.selectedRoute();
    return {kind:'branch',routeVisual:'fork',eventProgress:1-distance/FORK_PREVIEW_RANGE,title:'选择路线',distance,
      detail:`${Math.ceil(distance)} 米`,selected,instruction:!selected?'向左补给，向右挑战精英，居中跳过。':'向左补给，获得 6 名队员、2 层护盾和 20 充能。向右挑战精英，胜利获得额外强化。'};
  }
}
export { RouteChoiceSystem };
