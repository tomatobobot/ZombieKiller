// Reusable broad phase for a long, narrow road. Results retain authored order.
class ZTargetIndex {
  constructor(size=8) {
    this.size=size;this.buckets=new Map();this.free=[];this.records=[];this.all=[];this.result=[];this.bits=new Uint32Array(4);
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
  query(fromZ,toZ) {
    this.stats.queries++;
    if(this.linear) {this.stats.candidates+=this.count;return this.all;}
    const lo=Math.floor((Math.min(fromZ,toZ)-this.maxExtent)/this.size);
    const hi=Math.floor((Math.max(fromZ,toZ)+this.maxExtent)/this.size);
    const result=this.result,bits=this.bits;result.length=0;bits.fill(0);
    for(let key=lo;key<=hi;key++) {
      const bucket=this.buckets.get(key);
      if(bucket) for(const record of bucket) bits[record.order>>>5]|=1<<(record.order&31);
    }
    for(let word=0;word<Math.ceil(this.count/32);word++) {
      let mask=bits[word];
      while(mask) {const bit=31-Math.clz32(mask&-mask);result.push(this.records[word*32+bit].entity);mask&=mask-1;}
    }
    this.stats.candidates+=result.length;
    return result;
  }
  clear() {
    for(const bucket of this.buckets.values()) {bucket.length=0;this.free.push(bucket);}
    this.buckets.clear();this.all.length=0;this.result.length=0;
    for(const record of this.records) {record.entity=null;record.bucket=null;}
    this.lookup=new WeakMap();this.count=0;
  }
}

export {ZTargetIndex};
