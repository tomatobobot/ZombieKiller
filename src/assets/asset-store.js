import { THREE } from '../engine/three.js';
import { ASSET_MANIFEST,ASSET_CIPHER_KEY } from './manifest.js';
import { ProtectedTextureLoader } from './protected-texture-loader.js';

function retryable(error) {
  const status=error.status || Number(error.message);
  return error.retryable!==false && (!(status>=400 && status<500) || status===408 || status===429);
}

/** Deduplicated, bounded loading of shared source textures. Full preload is an
 * explicit inspection/export operation; normal gameplay requests dependencies.
 */
class AssetStore {
  constructor({manifest=ASSET_MANIFEST,loader,autoLoad=false,concurrency=3,retryDelays=[400,1400],timeoutMs=25000}={}) {
    this.manifest=manifest;this.loader=loader;this.autoLoad=autoLoad;
    this.retryDelays=retryDelays;this.timeoutMs=timeoutMs;
    this.textures={};this.aspects={};this.sheetMeta={};this.loadedKeys={};this.errors={};
    this.status='idle';this.revision=0;this.ready=false;this.bossImg=null;
    this.listeners=new Map();this.failureListeners=new Set();this.preloadPromise=null;
    this.promises=new Map();this.pending=new Map();this.requested=new Set();this.results=new Map();
    this.queue=[];this.running=0;this.limit=Math.max(1,Math.min(6,Math.floor(concurrency)||3));this.pumping=false;
    for(const [key,spec] of Object.entries(manifest)) {
      if(spec.aspect) this.aspects[key]=spec.aspect;
      if(spec.sheet) this.sheetMeta[key]={...spec.sheet};
    }
  }
  // Scene construction is synchronous. Collect subscriptions before assigning
  // priorities so a distant actor created first cannot jump ahead of the map.
  collect(keys,build) {
    const previous=this.collecting;
    this.collecting=keys;
    try {return build();} finally {this.collecting=previous;}
  }
  note(key) {
    if(!this.loadedKeys[key]) this.collecting?.add(key);
  }
  onTextureReady(key,callback) {
    if(!Object.hasOwn(this.manifest,key)) throw new Error(`Unknown asset: ${key}`);
    if(this.loadedKeys[key]) {callback(this.textures[key]);return ()=>{};}
    this.note(key);
    if(this.errors[key] && !this.autoLoad) return ()=>{};
    if(!this.listeners.has(key)) this.listeners.set(key,new Set());
    const callbacks=this.listeners.get(key);callbacks.add(callback);
    if(this.autoLoad && !this.collecting) this.load(key,true);
    return ()=>{callbacks.delete(callback);if(!callbacks.size && this.listeners.get(key)===callbacks) this.listeners.delete(key);};
  }
  onFailure(callback) {this.failureListeners.add(callback);return ()=>this.failureListeners.delete(callback);}
  _status() {
    this.ready=this.requested.size>0 && !this.pending.size && !Object.keys(this.errors).length;
    this.status=this.pending.size?'loading':this.ready?'ready':this.requested.size?'error':'idle';
  }
  cancelQueued(owner) {
    this.queue=this.queue.filter(job=>{
      if(job.owner!==owner) return true;
      this._cancel(job);
      return false;
    });
    this._status();
    this._pump();
  }
  _cancel(job) {
    this.pending.delete(job.key);this.promises.delete(job.key);this.requested.delete(job.key);
    job.resolve({key:job.key,status:'cancelled'});
  }
  // Only an explicit retry or a new scene may reopen a failed request.
  // Individual actors can ask for the same sheet every frame.
  requestForScene(key,owner=null) {
    if(this.errors[key]) {
      this.promises.delete(key);this.results.delete(key);this.preloadPromise=null;
    }
    return this.load(key,!owner,owner);
  }
  load(key,priority=false,owner=null) {
    if(!Object.hasOwn(this.manifest,key)) throw new Error(`Unknown asset: ${key}`);
    if(this.promises.has(key)) {
      const pending=this.pending.get(key);
      if(pending && priority) {
        pending.owner=null;
        const queued=this.queue.indexOf(pending);
        if(queued>0) this.queue.unshift(this.queue.splice(queued,1)[0]);
        this._pump();
      } else if(pending?.owner?.disposed && owner) {
        pending.owner=owner;
      }
      return this.promises.get(key);
    }
    let resolve;const promise=new Promise(done=>{resolve=done;});
    const job={key,spec:this.manifest[key],resolve,owner,promise,retries:0,reload:!!this.errors[key]};
    delete this.errors[key];
    this.promises.set(key,promise);this.pending.set(key,job);this.requested.add(key);
    if(priority) this.queue.unshift(job);else this.queue.push(job);
    this._status();this._pump();return promise;
  }
  _pump() {
    if(this.pumping) return;
    this.pumping=true;
    try {
      while(this.running<this.limit && this.queue.length) {
        // Reserve a slot for an immediate request, e.g. after a chapter switch.
        if(this.queue[0].owner && this.running>=Math.max(1,this.limit-1)) break;
        this._start(this.queue.shift());
      }
    } finally {this.pumping=false;}
  }
  _start(job) {
    this.running++;
    let finished=false,timer;
    const finish=(texture,error)=>{
      if(finished) {if(texture && texture!==this.textures[job.key]) texture.dispose();return;}
      finished=true;clearTimeout(timer);this.running--;
      this._settle(job,texture,error);
    };
    const fail=error=>finish(null,error || new Error(`Could not load ${job.key}`));
    try {
      if(job.spec.sealed) {
        this.protectedLoader ||= new ProtectedTextureLoader({key:ASSET_CIPHER_KEY,timeoutMs:this.timeoutMs});
        this.protectedLoader.load(job.spec,finish,undefined,fail,job.reload);
      } else {
        this.plainLoader ||= this.loader || new THREE.TextureLoader();
        timer=setTimeout(()=>fail(new Error('Image request timed out')),this.timeoutMs);
        this.plainLoader.load(job.spec.url,finish,undefined,fail);
      }
    } catch(error) {fail(error);}
  }
  _settle(job,texture,error) {
    const {key,owner}=job;
    const delay=this.retryDelays[job.retries];
    if(error && delay!==undefined && retryable(error) && (!owner || (!owner.disposed && job.retries===0))) {
      // Backoff must not occupy a download slot or release shared subscribers.
      job.retries++;job.reload=true;
      setTimeout(()=>{
        // A replacement scene may have claimed this request during backoff.
        if(job.owner?.disposed) {this._cancel(job);this._status();return;}
        if(job.owner) this.queue.push(job);else this.queue.unshift(job);
        this._pump();
      },delay);
      this._pump();return;
    }
    this.pending.delete(key);this.revision++;
    const callbacks=this.listeners.get(key);
    // Live materials still need the recovered texture after a manual retry.
    if(!error || !this.autoLoad) this.listeners.delete(key);
    const result=error?{key,status:'rejected',reason:error}:{key,status:'fulfilled'};
    if(error) this.errors[key]=error;
    else {
      texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;texture.needsUpdate=true;
      this.textures[key]=texture;this.loadedKeys[key]=true;
      const image=texture.image;
      if(image?.width && image?.height) {
        this.aspects[key]=image.width/image.height;
        if(this.sheetMeta[key]) this.sheetMeta[key].aspect=image.width/this.sheetMeta[key].frames/image.height;
      }
      if(key==='zombie_boss') this.bossImg=image;
    }
    this.results.set(key,result);
    if(!error) for(const callback of callbacks || []) {
      try {callback(texture);} catch(cause) {console.error(`Asset subscriber failed: ${key}`,cause);}
    }
    this._status();job.resolve(result);
    if(error) for(const callback of this.failureListeners) {
      try {callback(key,error);} catch(cause) {console.error('Asset failure handler failed',cause);}
    }
    this._pump();
  }
  // Keep the explicit all-assets operation shared for art inspection/tests.
  preload(keys) {
    if(keys) return Promise.all([...new Set(keys)].map(key=>this.load(key)));
    return this.preloadPromise ||= Promise.all(Object.keys(this.manifest).map(key=>this.load(key)));
  }
  async whenReady() {
    // A subscriber may request another dependency during image publication.
    while(this.pending.size) await Promise.all([...this.pending.values()].map(job=>job.promise));
    return [...this.requested].map(key=>this.results.get(key));
  }
}

const Assets=new AssetStore({autoLoad:true});
export {AssetStore,Assets};
