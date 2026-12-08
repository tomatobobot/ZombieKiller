// Reusable broad phase for a long, narrow road. Results retain authored order.
class ZTargetIndex {
  constructor(size=8) {
    this.size=Number.isFinite(size) && size>0?size:8;this.buckets=new Map();this.free=[];this.records=[];this.all=[];this.result=[];this.bits=new Uint32Array(4);
    this.lookup=new WeakMap();this.count=0;this.maxExtent=1;
    this.stats={indexed:0,queries:0,candidates:0};
  }
  bucket(key) {
    let bucket=this.buckets.get(key);
    if(!bucket) {bucket=this.free.pop() || [];this.buckets.set(key,bucket);}
    return bucket;
  }
  rebuild(source,minZ=-Infinity,maxZ=Infinity) {
    for(const bucket of this.buckets.values()) {bucket.length=0;this.free.push(bucket);}
    this.buckets.clear();let count=0;this.maxExtent=1;
    for(let order=0;order<source.length;order++) {
      const entity=source[order];
      if(entity.dead || entity.consumed) continue;
      const extent=(entity.radius || 1)+1;
      if(entity.z+extent<minZ || entity.z-extent>maxZ) continue;
      const record=this.records[count] ||= {};
      record.entity=entity;record.order=count;record.bucket=null;this.all[count]=entity;
      this.maxExtent=Math.max(this.maxExtent,extent);count++;
    }
    for(let i=count;i<this.count;i++) {this.records[i].entity=null;this.records[i].bucket=null;}
    this.count=count;this.all.length=count;this.linear=count<=48;
    if(!this.linear) {
      if(this.bits.length*32<count) this.bits=new Uint32Array(2**Math.ceil(Math.log2(Math.ceil(count/32))));
      for(let i=0;i<count;i++) {
        const record=this.records[i];record.key=Math.floor(record.entity.z/this.size);
        record.bucket=this.bucket(record.key);record.slot=record.bucket.length;record.bucket.push(record);
        if(this.lookup.get(record.entity)!==record) this.lookup.set(record.entity,record);
      }
    }
    this.stats.indexed=count;this.stats.queries=0;this.stats.candidates=0;
  }
  relocate(entity) {
    if(this.linear) return;
    const record=this.lookup.get(entity),key=Math.floor(entity.z/this.size);
    if(!record || record.entity!==entity || record.key===key || !record.bucket) return;
    const bucket=record.bucket,last=bucket.pop();
    if(last!==record) {bucket[record.slot]=last;last.slot=record.slot;}
    record.key=key;record.bucket=this.bucket(key);record.slot=record.bucket.length;record.bucket.push(record);
  }
  insert(entity) {
    if(!entity || entity.dead || entity.consumed || !Number.isFinite(entity.z)) return;
    const existing=this.lookup.get(entity);
    if(existing && existing.entity===entity && existing.order<this.count) {this.relocate(entity);return;}
    const order=this.count,extent=(entity.radius || 1)+1;
    const record=this.records[order] ||= {};
    record.entity=entity;record.order=order;record.bucket=null;
    this.all[order]=entity;this.count=order+1;this.maxExtent=Math.max(this.maxExtent,extent);
    this.stats.indexed=this.count;
    if(this.linear && this.count>48) {
      this.linear=false;
      if(this.bits.length*32<this.count) this.bits=new Uint32Array(2**Math.ceil(Math.log2(Math.ceil(this.count/32))));
      for(let i=0;i<this.count;i++) {
        const r=this.records[i];r.key=Math.floor(r.entity.z/this.size);
        r.bucket=this.bucket(r.key);r.slot=r.bucket.length;r.bucket.push(r);
        if(this.lookup.get(r.entity)!==r) this.lookup.set(r.entity,r);
      }
    } else if(!this.linear) {
      if(this.bits.length*32<this.count) this.bits=new Uint32Array(2**Math.ceil(Math.log2(Math.ceil(this.count/32))));
      record.key=Math.floor(entity.z/this.size);
      record.bucket=this.bucket(record.key);record.slot=record.bucket.length;record.bucket.push(record);
      this.lookup.set(entity,record);
    }
  }
  query(fromZ,toZ) {
    this.stats.queries++;
    if(this.linear || !Number.isFinite(fromZ) || !Number.isFinite(toZ)) {this.stats.candidates+=this.count;return this.all;}
    const lo=Math.floor((Math.min(fromZ,toZ)-this.maxExtent)/this.size);
    const hi=Math.floor((Math.max(fromZ,toZ)+this.maxExtent)/this.size);
    const result=this.result,bits=this.bits,words=Math.ceil(this.count/32);
    result.length=0;bits.fill(0,0,words);
    for(let key=lo;key<=hi;key++) {
      const bucket=this.buckets.get(key);
      if(bucket) for(const record of bucket) bits[record.order>>>5]|=1<<(record.order&31);
    }
    for(let word=0;word<words;word++) {
      let mask=bits[word];
      while(mask) {const bit=31-Math.clz32(mask&-mask);result.push(this.records[word*32+bit].entity);mask&=mask-1;}
    }
    this.stats.candidates+=result.length;
    return result;
  }
  forEachInRange(fromZ,toZ,fn) {
    if(this.linear || !Number.isFinite(fromZ) || !Number.isFinite(toZ)) {
      for(let i=0;i<this.count;i++) if(fn(this.all[i])===false) return;
      return;
    }
    const lo=Math.floor((Math.min(fromZ,toZ)-this.maxExtent)/this.size);
    const hi=Math.floor((Math.max(fromZ,toZ)+this.maxExtent)/this.size);
    for(let key=lo;key<=hi;key++) {
      const bucket=this.buckets.get(key);
      if(!bucket) continue;
      for(let i=0;i<bucket.length;i++) if(fn(bucket[i].entity)===false) return;
    }
  }
  clear() {
    for(const bucket of this.buckets.values()) {bucket.length=0;this.free.push(bucket);}
    this.buckets.clear();this.all.length=0;this.result.length=0;
    for(const record of this.records) {record.entity=null;record.bucket=null;}
    this.lookup=new WeakMap();this.count=0;
  }
}

export {ZTargetIndex};
