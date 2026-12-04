import {createCipheriv,randomBytes} from 'node:crypto';
import {RESOURCE_MAGIC,RESOURCE_HEADER_SIZE,MAX_RESOURCE_SIZE,resourceAAD} from '../src/assets/resource-format.js';

function sealResource(png,key) {
  if(png.length>MAX_RESOURCE_SIZE) throw new Error('Image exceeds protected resource size limit');
  const id=randomBytes(16).toString('hex'),header=Buffer.alloc(RESOURCE_HEADER_SIZE);
  header.set(RESOURCE_MAGIC);randomBytes(12).copy(header,8);
  const cipher=createCipheriv('aes-256-gcm',key,header.subarray(8));cipher.setAAD(resourceAAD(header,id));
  const body=Buffer.concat([cipher.update(png),cipher.final()]);
  return {bytes:Buffer.concat([header,body,cipher.getAuthTag()]),id};
}
export {sealResource};
