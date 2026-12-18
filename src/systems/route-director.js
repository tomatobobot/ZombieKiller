import { ROUTE_BUDGET, routePack, isStarterOpening, patrolAdjustment, isMidRoute, hasHeavyFire } from '../data/route-packs.js';

const COMMON_BY_TIER=[2,4,6];
const ENCOUNTER_RESERVE=10; // Largest scheduled encounter wave.

/** Fill gaps throughout the route without stacking reinforcements onto authored encounters. */
class RouteDirector {
  constructor(game) {this.game=game;this.clear();}
  clear() {
    this.nextZ=0;this.wave=0;this.cooldown=0;this.emptyTime=0;this.ahead=0;
    this.spawned=0;this.maxAlive=0;this.packName='';this.restTimer=0;
    this.airdropSpoils=null;
    this.nextRankZ=0;this.rank=0;
    this.followUp=null;
  }
  build() {this.clear();this.nextZ=64;}
  dropSupply(kind,lane,z) {
    const g=this.game;
    if(g.props.filter(p=>p.routePickup && !p.dead).length>=3) return false;
    const pickup=g.levels.spawnProp(kind,g.levels.laneX(g.currentChapter,lane),z);
    pickup.routePickup=true;
    return true;
  }
  dropEliteKit(enemy) {
    const g=this.game,ch=g.currentChapter;
    if(ch.id===1 || g.challenge || g.endless || g.bossEngaged) return false;
    const z=Math.max(g.player.z+16,enemy.z);
    if(z>ch.length-32) return false;
    const lane=Math.floor((.5-enemy.x/ch.roadWidth)*ch.lanes);
    return this.dropSupply('medKit',Math.max(0,Math.min(ch.lanes-1,lane)),z);
  }
  cleanupSupplies() {
    const game=this.game;
    for(let i=game.props.length-1;i>=0;i--) {
      const prop=game.props[i];
      if(prop.routePickup && (prop.dead || prop.z<game.player.z-14)) {
        prop.kill();prop.dispose();game.props.splice(i,1);
      }
    }
  }
  update(dt,active) {
    const game=this.game,p=game.player,ch=game.currentChapter;
    this.cleanupSupplies();
    this.restTimer=Math.max(0,this.restTimer-dt);
    this.cooldown=Math.max(0,this.cooldown-dt);
    let living=0,ahead=0,close=0,nearby=0;
    for(const enemy of game.enemies) {
      if(!enemy.dead && enemy.expedition) living++;
      if(enemy.dead || enemy.isBoss || enemy.z<p.z-5 || enemy.z>p.z+80) continue;
      if(enemy.z<=p.z+55) ahead++;
      if(enemy.z>=p.z && enemy.z<=p.z+32) nearby++;
      if(enemy.z<=p.z+18) close++;
    }
    this.ahead=ahead;this.maxAlive=Math.max(this.maxAlive,living);
    if(this.restTimer>0 || active && active.kind!=='airraid' || game.bossEngaged || p.z<(ch.patrol?.start ?? 28) || p.z>ch.length-62) {
      this.emptyTime=0;this.followUp=null;return;
    }
    this.emptyTime=ahead===0 ? this.emptyTime+dt : 0;
    const opening=ch.id===1 && game.activeDiff.id==='normal' && p.z<105;
    // Before the first cache, fill holes in the authored swarm instead of
    // adding a full patrol and its second rank on top of the survivors.
    const starter=isStarterOpening(game);
    let target=p.z<ch.baseLength-64 ? 8 : ROUTE_BUDGET.targetAhead;
    if(game.challenge?.id==='legion') target=30;
    else if(opening) target=Math.min(8,Math.ceil(p.count/3));
    else if(starter) target=5;
    let capacity=ROUTE_BUDGET.maxAlive-living;
    const heavy=hasHeavyFire(game);
    // Feed short rows into actual gaps, independent of the distant specialist
    // rotation. Distance pacing also freezes reinforcements when stopped.
    if(heavy && p.z>=this.nextRankZ && p.z<ch.length-102 && close<4 && nearby<9) {
      const added=this.fillNearGap(nearby,capacity);
      capacity-=added;ahead+=added;
    }
    const ready=this.cooldown<=0 && capacity>0 && ahead<target &&
      (this.nextZ<=p.z+ROUTE_BUDGET.lookAhead || this.emptyTime>=.8);
    const late=ch.id>1 && isMidRoute(game) && p.count>=20 && game.firepower.tier>0;
    const allowExtra=!heavy && (!active || late) && !opening && !starter && p.z<ch.length-(late?190:220);
    if(!allowExtra) this.followUp=null;
    if(this.followUp && p.z>=this.followUp.at && (!ready || late)) {
      const {anchor}=this.followUp;
      this.followUp=null;
      if(close<4 && p.count>=6) {
        this.spawnCommon(anchor,target,capacity,late);
        return;
      }
    }
    if(!ready) return;
    const anchor=Math.min(ch.length-32,Math.max(p.z+ROUTE_BUDGET.arrivalDistance,Math.min(this.nextZ,p.z+ROUTE_BUDGET.lookAhead)));
    if(anchor<p.z+30) return;
    this.spawn(opening?p.z+36:anchor,opening || starter?Math.min(target-ahead,capacity):capacity);
    this.nextZ=anchor+ROUTE_BUDGET.spacing+(this.wave%3)*3;
    // A second rank between patrols leaves the special rotation and supply
    // schedule intact. Use distance so a speed boost doesn't bunch the waves.
    const gap=this.nextZ-ROUTE_BUDGET.lookAhead-p.z;
    this.followUp=allowExtra ? {at:p.z+Math.max(8,gap/2),anchor:anchor+6} : null;
    this.cooldown=game.challenge?.id==='legion'?.75:ROUTE_BUDGET.minimumInterval;this.emptyTime=0;
  }
  fillNearGap(nearby,capacity) {
    const g=this.game,ch=g.currentChapter,adjustment=patrolAdjustment(g);
    const size=3+Math.round(g.firepower.tier*adjustment);
    const count=Math.min(size,9-nearby,capacity-ENCOUNTER_RESERVE,880-g.enemies.length);
    if(count<=0) return 0;
    for(let i=0;i<count;i++) {
      const lane=(this.rank+i)%ch.lanes;
      const enemy=this.spawnMember('LittleEnemy',g.levels.laneX(ch,lane),g.player.z+23+2*i);
      enemy.skillGain=1;
    }
    this.rank++;this.nextRankZ=g.player.z+10-3*adjustment;
    return count;
  }
  spawnCommon(anchor,target,capacity,late) {
    const g=this.game,ch=g.currentChapter;
    const tier=g.firepower.tier;
    const size=COMMON_BY_TIER[tier]+(late?Math.round(tier*2*patrolAdjustment(g)):0);
    const count=Math.min(size-Math.max(0,this.ahead-target),capacity-ENCOUNTER_RESERVE,880-g.enemies.length);
    // Spread arrivals across the gap instead of bunching them with the next main wave.
    const start=late?g.player.z+30:Math.max(g.player.z+ROUTE_BUDGET.arrivalDistance,anchor);
    for(let i=0;i<count;i++) {
      const lane=(this.wave+i)%ch.lanes;
      const z=start+(late?i*3.5:Math.floor(i/ch.lanes)*3+(i%ch.lanes)*.8);
      this.spawnMember('LittleEnemy',g.levels.laneX(ch,lane),z);
    }
  }
  spawnMember(type,x,z,elite=false) {
    const g=this.game,hp=(g.currentChapter.hpScale || 1)*.72;
    const enemy=elite ? g.levels.spawnMiniBoss(x,z,hp*.8)
      : g.levels.spawnEnemy(type,x,z,hp*g.activeDiff.hpMult,g.activeDiff.speedMult);
    enemy.expedition=true;enemy.routeEnemy=true;enemy.spawnFade=0;
    if(type==='LittleEnemy' && !elite && isMidRoute(g)) {
      enemy.patrolAdjustment=patrolAdjustment(g);
      enemy.skillGain=4-Math.round(3*enemy.patrolAdjustment);
    }
    this.spawned++;
    return enemy;
  }
  spawn(anchor,capacity) {
    const game=this.game,ch=game.currentChapter;
    const plan=routePack(ch,this.wave,game.activeDiff,anchor);
    const spoils=this.airdropSpoils;
    if(spoils && capacity>0) {
      // The infected field a ranged escort in the stolen crate's lane in the next patrol.
      const slot=Math.min(plan.members.length,capacity)-1;
      plan.members[slot]={type:'SpitterEnemy',lane:spoils.lane,entry:'front',depth:12,elite:false};
      this.airdropSpoils=null;
    }
    this.packName=plan.name;
    const spawned=[];
    for(const member of plan.members.slice(0,capacity)) {
      const x=game.levels.laneX(ch,member.lane),z=member.entry==='flank'?Math.min(anchor+member.depth,game.player.z+24+member.depth):anchor+member.depth;
      const enemy=this.spawnMember(member.type,x,z,member.elite);
      if(member.entry==='flank') {enemy.flankEntry=true;game.enemyAbilities.armEntry(enemy);}
      spawned.push(enemy);
    }
    if(ch.patrol?.ambushStart) spawned.forEach((enemy,i)=>{
      const caster=spawned[plan.members[i].screens];
      if(caster) {
        enemy.screening=caster;
        enemy.z=caster.z-3.4;
        enemy.group.position.z=enemy.z;
      }
    });
    this.wave++;
    const interval=ch.patrol?.supplyInterval ?? 4,supplyIndex=this.wave/interval;
    if(this.wave%interval===0) this.dropSupply(supplyIndex%2===0?'shieldPickup':'medKit',supplyIndex%ch.lanes,anchor+13);
  }
  reinforceAfterLoot(lane) {this.airdropSpoils={lane};}
}
export { RouteDirector };
