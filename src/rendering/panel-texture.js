import {THREE} from '../engine/three.js';
import {getTransparentFallbackTex} from './entity-resources.js';

class PanelTexture {
  constructor(anisotropy=1) {
    const fallback=getTransparentFallbackTex();
    this.texture=new THREE.CanvasTexture(fallback.image);
    this.texture.colorSpace=THREE.SRGBColorSpace;
    this.texture.anisotropy=anisotropy;
    this.canvas=null;
    this.ctx=null;
  }

  prepare() {
    if(!this.canvas) {
      this.canvas=document.createElement('canvas');
      this.canvas.width=this.canvas.height=512;
      this.ctx=this.canvas.getContext('2d');
      // Discard any immutable storage Three uploaded for the placeholder.
      this.texture.dispose();
      this.texture.image=this.canvas;
    }
    return this;
  }

  release() {
    if(!this.canvas) return false;
    this.texture.dispose();
    this.texture.image=getTransparentFallbackTex().image;
    this.canvas=null;
    this.ctx=null;
    return true;
  }
}

export {PanelTexture};
