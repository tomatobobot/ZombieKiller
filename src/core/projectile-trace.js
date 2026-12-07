import {sweptHitTime} from './swept-hit.js';

/** Reused hit records; only actual intersections enter the distance sort. */
class ProjectileTrace {
  constructor() {this.records=[];this.hits=[];}
  begin(bullet,endX,endZ) {
    this.clear();this.ax=bullet.prevX;this.az=bullet.prevZ;this.bx=endX;this.bz=endZ;
  }
  add(kind,entity,halfX,halfZ) {
    this.addTime(kind,entity,sweptHitTime(this.ax,this.az,this.bx,this.bz,entity.x,entity.z,halfX,halfZ));
  }
  addTime(kind,entity,time) {
    if(!Number.isFinite(time)) return;
    const order=this.hits.length,record=this.records[order] ||= {};
    record.kind=kind;record.entity=entity;record.time=time;record.order=order;this.hits.push(record);
  }
  ordered() {
    if(this.hits.length>1) this.hits.sort((a,b)=>a.time-b.time || a.order-b.order);
    return this.hits;
  }
  clear() {for(const hit of this.hits) hit.entity=null;this.hits.length=0;}
}

export {ProjectileTrace};
