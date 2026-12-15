// Versioned authenticated binary container. Client-held keys deter direct PNG
// harvesting; they cannot provide secrecy against someone controlling the client.
const RESOURCE_MAGIC=new Uint8Array([68,76,89,65,1,0,0,0]);
const RESOURCE_HEADER_SIZE=20;
const MAX_RESOURCE_SIZE=16*1024*1024;
let softwareGCM;

function hexBytes(value,size) {
  if(typeof value!=='string' || value.length!==size*2 || !/^[a-f0-9]+$/i.test(value)) throw new Error('Invalid resource credentials');
  return Uint8Array.from(value.match(/../g),byte=>parseInt(byte,16));
}
function resourceAAD(header,id) {
  const identity=hexBytes(id,16),aad=new Uint8Array(header.length+identity.length);
  aad.set(header);aad.set(identity,header.length);return aad;
}
async function decryptResource(payload,key,id,subtle=globalThis.crypto?.subtle) {
  const bytes=payload instanceof Uint8Array?payload:new Uint8Array(payload);
  if(bytes.length<RESOURCE_HEADER_SIZE+16 || bytes.length>MAX_RESOURCE_SIZE+RESOURCE_HEADER_SIZE+16
    || !RESOURCE_MAGIC.every((byte,index)=>bytes[index]===byte)) throw new Error('Invalid protected resource');
  const header=bytes.subarray(0,RESOURCE_HEADER_SIZE);
  const iv=header.subarray(8),aad=resourceAAD(header,id),ciphertext=bytes.subarray(RESOURCE_HEADER_SIZE);
  let plain;
  if(subtle) plain=await subtle.decrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,ciphertext);
  else {
    if(!(key instanceof Uint8Array) || key.length!==32) throw new Error('Invalid resource credentials');
    softwareGCM ||= import('@noble/ciphers/aes.js').then(module=>module.gcm).catch(err=>{softwareGCM=null;throw err;});
    const gcm=await softwareGCM;
    // Yield between images on HTTP; software decryption runs only at preload.
    await new Promise(resolve=>setTimeout(resolve,0));
    plain=gcm(key,iv,aad).decrypt(ciphertext);
  }
  const image=plain instanceof Uint8Array?plain:new Uint8Array(plain);
  imageType(image);
  return image;
}
function imageType(bytes) {
  if(bytes.length>=33 && [137,80,78,71,13,10,26,10].every((byte,i)=>bytes[i]===byte)) return 'image/png';
  if(bytes.length>=20 && String.fromCharCode(...bytes.subarray(0,4))==='RIFF'
    && String.fromCharCode(...bytes.subarray(8,15))==='WEBPVP8' && [32,76,88].includes(bytes[15])
    && new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(4,true)===bytes.length-8) return 'image/webp';
  throw new Error('Invalid decoded image');
}
export {RESOURCE_MAGIC,RESOURCE_HEADER_SIZE,MAX_RESOURCE_SIZE,hexBytes,resourceAAD,decryptResource,imageType};
