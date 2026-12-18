import {THREE} from '../engine/three.js';
import {hexBytes,decryptResource,imageType,MAX_RESOURCE_SIZE,RESOURCE_HEADER_SIZE} from './resource-format.js';

function decodeImage(bytes,signal) {
  return new Promise((resolve,reject)=>{
    const image=new Image(),url=URL.createObjectURL(new Blob([bytes],{type:imageType(bytes)}));
    const abort=()=>{finish();reject(new Error('Image decoding timed out'));};
    const finish=()=>{signal.removeEventListener('abort',abort);URL.revokeObjectURL(url);image.onload=image.onerror=null;};
    signal.addEventListener('abort',abort);
    image.onload=()=>{finish();resolve(image);};
    image.onerror=()=>{finish();reject(new Error('Image decoding failed'));};
    try {image.src=url;} catch(error) {finish();reject(error);}
  });
}

class ProtectedTextureLoader {
  constructor({key,concurrency=3,fetcher=(...args)=>fetch(...args),subtle=globalThis.crypto?.subtle,decode=decodeImage,timeoutMs=25000}={}) {
    this.timeoutMs=timeoutMs;
    this.key=key;this.subtle=subtle;this.fetcher=fetcher;this.decode=decode;
    this.limit=Math.max(1,Math.min(6,Math.floor(concurrency)||3));this.running=0;this.queue=[];this.importedKey=null;
  }
  load(spec,onLoad,_progress,onError,reload=false) {
    const texture=new THREE.Texture();
    this.queue.push({spec,texture,onLoad,onError,reload});this._pump();return texture;
  }
  _pump() {
    while(this.running<this.limit && this.queue.length) {
      const job=this.queue.shift();this.running++;
      this._load(job).then(()=>job.onLoad?.(job.texture),error=>{job.texture.dispose();job.onError?.(error);})
        .catch(error=>console.error('Resource callback failed',error))
        .finally(()=>{this.running--;this._pump();});
    }
  }
  async _load({spec,texture,reload}) {
    const controller=new AbortController();
    let timer;
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{
        reject(new Error('Resource request timed out'));
        controller.abort();
      },this.timeoutMs);
    });
    try {
      texture.image=await Promise.race([this._read(spec,controller.signal,reload),deadline]);
      texture.needsUpdate=true;
    } finally {clearTimeout(timer);}
  }
  async _read(spec,signal,reload) {
    if(!this.importedKey) {
      const raw=hexBytes(this.key,32);
      this.importedKey=this.subtle?this.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']):Promise.resolve(raw);
    }
    const imported=this.importedKey;
    let key;
    try {key=await imported;} catch(error) {
      if(this.importedKey===imported) this.importedKey=null;
      throw error;
    }
    const response=await this.fetcher(spec.url,{credentials:'same-origin',signal,cache:reload?'reload':'default'});
    if(!response.ok) throw Object.assign(new Error(`Resource request failed (${response.status})`),{status:response.status});
    const max=MAX_RESOURCE_SIZE+RESOURCE_HEADER_SIZE+16;
    if(Number(response.headers.get('content-length'))>max) throw Object.assign(new Error('Protected resource is too large'),{retryable:false});
    const bytes=await response.arrayBuffer();
    if(signal.aborted) return;
    const image=await decryptResource(bytes,key,spec.sealed.id,this.subtle);
    if(!signal.aborted) return this.decode(image,signal);
  }
}
export {ProtectedTextureLoader};
