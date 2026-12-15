import {THREE} from '../engine/three.js';
import {hexBytes,decryptResource,imageType,MAX_RESOURCE_SIZE,RESOURCE_HEADER_SIZE} from './resource-format.js';

function decodeImage(bytes) {
  return new Promise((resolve,reject)=>{
    const image=new Image(),url=URL.createObjectURL(new Blob([bytes],{type:imageType(bytes)}));
    const finish=()=>{URL.revokeObjectURL(url);image.onload=image.onerror=null;};
    image.onload=()=>{finish();resolve(image);};
    image.onerror=()=>{finish();reject(new Error('Image decoding failed'));};
    try {image.src=url;} catch(error) {finish();reject(error);}
  });
}

class ProtectedTextureLoader {
  constructor({key,concurrency=3,fetcher=(...args)=>fetch(...args),subtle=globalThis.crypto?.subtle,decode=decodeImage}={}) {
    this.key=key;this.subtle=subtle;this.fetcher=fetcher;this.decode=decode;
    this.limit=Math.max(1,Math.min(6,Math.floor(concurrency)||3));this.running=0;this.queue=[];this.importedKey=null;
  }
  load(spec,onLoad,_progress,onError) {
    const texture=new THREE.Texture();
    this.queue.push({spec,texture,onLoad,onError});this._pump();return texture;
  }
  _pump() {
    while(this.running<this.limit && this.queue.length) {
      const job=this.queue.shift();this.running++;
      this._load(job).then(()=>job.onLoad?.(job.texture),error=>{job.texture.dispose();job.onError?.(error);})
        .catch(error=>console.error('Resource callback failed',error))
        .finally(()=>{this.running--;this._pump();});
    }
  }
  async _load({spec,texture}) {
    if(!this.importedKey) {
      const raw=hexBytes(this.key,32);
      this.importedKey=this.subtle?this.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['decrypt']):Promise.resolve(raw);
    }
    const key=await this.importedKey;
    const response=await this.fetcher(spec.url,{credentials:'same-origin'});
    if(!response.ok) throw new Error(`Resource request failed (${response.status})`);
    const max=MAX_RESOURCE_SIZE+RESOURCE_HEADER_SIZE+16;
    if(Number(response.headers.get('content-length'))>max) throw new Error('Protected resource is too large');
    const bytes=await response.arrayBuffer();
    const image=await decryptResource(bytes,key,spec.sealed.id,this.subtle);
    texture.image=await this.decode(image);texture.needsUpdate=true;
  }
}
export {ProtectedTextureLoader};
