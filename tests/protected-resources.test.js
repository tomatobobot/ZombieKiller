import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomBytes,webcrypto} from 'node:crypto';
import {sealResource} from '../scripts/protect-resources.js';
import {decryptResource,hexBytes,RESOURCE_HEADER_SIZE} from '../src/assets/resource-format.js';
import {ProtectedTextureLoader} from '../src/assets/protected-texture-loader.js';
import {AssetStore} from '../src/assets/asset-store.js';

const png=await readFile(new URL('../assets/zombie_boss.png',import.meta.url));
const key=randomBytes(32);
const imported=await webcrypto.subtle.importKey('raw',key,{name:'AES-GCM'},false,['decrypt']);

test('fresh IVs and identities produce different ciphertext while restoring every original PNG byte',async()=>{
  const a=sealResource(png,key),b=sealResource(png,key);
  assert.notDeepEqual(a.bytes,b.bytes);assert.notEqual(a.id,b.id);
  assert.notDeepEqual(a.bytes.subarray(8,20),b.bytes.subarray(8,20));
  assert.equal(a.bytes.length,png.length+RESOURCE_HEADER_SIZE+16);
  assert.deepEqual(Buffer.from(await decryptResource(a.bytes,imported,a.id)),png);
  assert.deepEqual(hexBytes(key.toString('hex'),32),new Uint8Array(key));
});

test('wrong key, identity, header, truncation and changed ciphertext all fail authentication before decoding',async()=>{
  const a=sealResource(png,key),other=await webcrypto.subtle.importKey('raw',randomBytes(32),{name:'AES-GCM'},false,['decrypt']);
  for(const software of [false,true]) {
    const activeKey=software?new Uint8Array(key):imported,wrong=software?randomBytes(32):other,subtle=software?null:webcrypto.subtle;
    await assert.rejects(decryptResource(a.bytes,wrong,a.id,subtle));
    await assert.rejects(decryptResource(a.bytes,activeKey,randomBytes(16).toString('hex'),subtle));
    for(const index of [0,4,10,30,a.bytes.length-1]) {
      const changed=Buffer.from(a.bytes);changed[index]^=1;await assert.rejects(decryptResource(changed,activeKey,a.id,subtle));
    }
    await assert.rejects(decryptResource(a.bytes.subarray(0,25),activeKey,a.id,subtle));
    await assert.rejects(decryptResource(a.bytes.subarray(0,-1),activeKey,a.id,subtle));
  }
});

test('loads are bounded, share one imported key, and failed resources release slots for later images',async()=>{
  const sealed=sealResource(png,key);let running=0,peak=0,decoded=0,imports=0;
  const loader=new ProtectedTextureLoader({key:key.toString('hex'),concurrency:2,
    subtle:{importKey(...args){imports++;return webcrypto.subtle.importKey(...args);},decrypt:(...args)=>webcrypto.subtle.decrypt(...args)},
    async fetcher(url){running++;peak=Math.max(peak,running);await new Promise(resolve=>setTimeout(resolve,2));running--;
      return new Response(url==='broken'?new Uint8Array(10):sealed.bytes);},
    async decode(bytes){assert.deepEqual(Buffer.from(bytes),png);decoded++;return {width:346,height:456};}});
  const jobs=Array.from({length:9},(_,i)=>new Promise(resolve=>loader.load({url:i===3?'broken':'asset',sealed:{id:sealed.id}},texture=>resolve({texture}),null,error=>resolve({error}))));
  const results=await Promise.all(jobs);
  assert.equal(imports,1);assert.ok(peak<=2);assert.equal(decoded,8);
  assert.equal(results.filter(r=>r.error).length,1);assert.ok(results.filter(r=>r.texture).every(r=>r.texture.image.width===346));
  results.forEach(r=>r.texture?.dispose());
});

test('ordinary HTTP without Web Crypto decrypts the same protected resource, while network failures still surface',async()=>{
  let fetched=0,decoded=0;
  const sealed=sealResource(png,key),url='http://192.168.1.8/assets/resource.bin';
  const loader=new ProtectedTextureLoader({key:key.toString('hex'),subtle:null,
    fetcher:async request=>{assert.equal(request,url);fetched++;return new Response(sealed.bytes);},
    decode:bytes=>{assert.deepEqual(Buffer.from(bytes),png);decoded++;return {width:346,height:456};}});
  const texture=await new Promise((resolve,reject)=>loader.load({url,sealed:{id:sealed.id}},resolve,null,reject));
  assert.equal(texture.image.width,346);texture.dispose();assert.equal(fetched,1);assert.equal(decoded,1);
  const failing=new ProtectedTextureLoader({key:key.toString('hex'),fetcher:async()=>{fetched++;return new Response(null,{status:404});},decode:()=>{decoded++;}});
  const notFound=await new Promise(resolve=>failing.load({url:'asset',sealed:{id:'bad'}},()=>assert.fail('loaded'),null,resolve));
  assert.match(notFound.message,/404/);assert.equal(fetched,2);assert.equal(decoded,1);
});

test('sealed retries bypass a corrupt cached body, then verify the replacement before decoding',async()=>{
  const sealed=sealResource(png,key),modes=[];
  const store=new AssetStore({manifest:{map:{url:'map',sealed:{id:sealed.id}}},retryDelays:[0,0]});
  let decoded=0;
  store.protectedLoader=new ProtectedTextureLoader({key:key.toString('hex'),
    fetcher:async (url,{cache})=>{
      modes.push(cache);
      if(modes.length===1) return new Response(null,{status:503});
      return new Response(modes.length===2?sealed.bytes.subarray(0,-1):sealed.bytes);
    },
    decode:async bytes=>{decoded++;assert.deepEqual(Buffer.from(bytes),png);return {width:346,height:456};}});
  assert.equal((await store.load('map')).status,'fulfilled');
  assert.deepEqual(modes,['default','reload','reload']);
  assert.equal(decoded,1);assert.equal(store.ready,true);
});

test('an unresponsive resource is aborted without blocking the next protected download',async()=>{
  const sealed=sealResource(png,key);
  let firstSignal;
  const loader=new ProtectedTextureLoader({key:key.toString('hex'),concurrency:1,timeoutMs:30,
    fetcher:async (url,{signal})=>{
      if(url==='stalled') {firstSignal=signal;return new Promise(()=>{});}
      return new Response(null,{status:404});
    }});
  const request=url=>new Promise(resolve=>loader.load({url,sealed:{id:sealed.id}},()=>assert.fail(),null,resolve));
  const [timeout,missing]=await Promise.all([request('stalled'),request('missing')]);
  assert.match(timeout.message,/timed out/);assert.equal(firstSignal.aborted,true);
  assert.equal(missing.status,404);
});

test('temporary object URLs are revoked on successful image decoding and decode failures',async()=>{
  const originalImage=globalThis.Image,create=URL.createObjectURL,revoke=URL.revokeObjectURL;
  const sealed=sealResource(png,key);let made=0,revoked=0;
  URL.createObjectURL=blob=>{assert.equal(blob.type,'image/png');made++;return 'blob:test';};URL.revokeObjectURL=()=>revoked++;
  try {
    for(const fails of [false,true]) {
      globalThis.Image=class {set src(url){assert.equal(url,'blob:test');queueMicrotask(()=>fails?this.onerror():this.onload());}};
      const loader=new ProtectedTextureLoader({key:key.toString('hex'),fetcher:async()=>new Response(sealed.bytes)});
      await new Promise(resolve=>loader.load({url:'asset',sealed:{id:sealed.id}},texture=>{texture.dispose();resolve();},null,()=>resolve()));
    }
    assert.equal(made,2);assert.equal(revoked,2);
  } finally {globalThis.Image=originalImage;URL.createObjectURL=create;URL.revokeObjectURL=revoke;}
});
