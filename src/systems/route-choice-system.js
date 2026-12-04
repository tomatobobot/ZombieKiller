import { THREE } from '../engine/three.js';
import { createCrateLabelTexture } from '../rendering/textures.js';
import { grantSupport } from './support-rewards.js';

class RouteChoiceSystem {
  constructor(game) {this.game=game;this.clear();}
  clear() {this.choices=[];this.active=null;this.supplyCount=0;this.eliteCount=0;}
  build(chapter) {
    this.clear();
    const root=new THREE.Group();root.name='风险与补给分支';this.game.worldGroup.add(root);
    const extra=chapter.length-chapter.baseLength;
    for(const fraction of [.28,.60]) {
      const marker=new THREE.Group(),z=chapter.baseLength-20+extra*fraction;
      marker.position.z=z;root.add(marker);
      const laneWidth=chapter.roadWidth/2;
      for(const [side,label,color] of [[1,'补给 +6人 +2盾','#67E1B5'],[-1,'精英胜利 额外强化','#FFB05F']]) {
        const x=side*chapter.roadWidth/4;
        const texture=createCrateLabelTexture(label,color);texture.userData.levelOwned=true;
        const sign=new THREE.Mesh(new THREE.PlaneGeometry(laneWidth*.92,1.05),new THREE.MeshBasicMaterial({map:texture,transparent:true,side:THREE.DoubleSide,depthWrite:false}));
        sign.position.set(x,2.5,0);sign.rotation.y=Math.PI;
        const strip=new THREE.Mesh(new THREE.PlaneGeometry(laneWidth*.92,.3),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
        strip.rotation.x=-Math.PI/2;strip.position.set(x,.08,0);
        marker.add(sign,strip);
      }
      this.choices.push({z,state:'pending',marker,index:this.choices.length});
    }
  }
  clampAdvance(from,proposed) {return this.active ? Math.max(from,Math.min(proposed,this.active.stopZ)) : proposed;}
  update() {
    const game=this.game,p=game.player;
    if(this.active) {
      if(this.active.enemies.every(enemy=>enemy.dead)) {
        this.active.choice.state='cleared';this.active=null;
        game.expedition.offerBonus('精英路线胜利');
      }
      return;
    }
    const choice=this.choices.find(c=>c.state==='pending');
    if(choice && p.z>=choice.z) this.choose(choice,p.x>=0?'supply':'elite');
  }
  choose(choice,kind) {
    const game=this.game,p=game.player;
    if(!this.choices.includes(choice) || !['supply','elite'].includes(kind) || choice.state!=='pending' || game.fsm.currentStateId!=='PLAYING' || p.count<=0) return false;
    choice.state=kind;choice.marker.visible=false;
    if(kind==='supply') {
      this.supplyCount++;grantSupport(game,{units:6,shield:2,energy:20});
      game.expedition.route.restTimer=2.5;
      game.ui.showToast('补给路线','队员 +6 · 护盾 +2','充能 +20 · 短暂整备后继续推进');
      game.ui.syncTopHud();
    } else {
      this.eliteCount++;
      const ch=game.currentChapter,hp=(ch.hpScale || 1)*.85;
      const enemies=[game.levels.spawnMiniBoss(0,p.z+24,hp)];
      for(let i=0;i<4;i++) enemies.push(game.levels.spawnEnemy(i===0?'RunnerEnemy':'LittleEnemy',(i-1.5)*ch.roadWidth*.17,p.z+19+(i%2)*4,hp*game.activeDiff.hpMult,game.activeDiff.speedMult));
      enemies.forEach(enemy=>{enemy.expedition=true;enemy.spawnFade=0;});
      this.active={kind:'eliteRoute',choice,enemies,stopZ:choice.z+3};
      game.ui.showToast('精英路线','击败重装与护卫','胜利后额外三选一，失败无法领取');
    }
    return true;
  }
  hint() {
    if(this.active) return {kind:'elite',title:'精英挑战',detail:`${this.active.enemies.filter(e=>!e.dead).length} 敌`,instruction:'清除重装与护卫后额外三选一'};
    const choice=this.choices.find(c=>c.state==='pending'),p=this.game.player;
    if(!choice || choice.z-p.z>55) return null;
    return {kind:'branch',title:'选择路线',detail:`${Math.max(0,Math.ceil(choice.z-p.z))}m`,selected:p.x>=0?'supply':'elite',instruction:'向左：+6队员、+2护盾、+20充能；向右：挑战精英，胜利额外强化'};
  }
}
export { RouteChoiceSystem };
