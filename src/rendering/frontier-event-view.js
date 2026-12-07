import {THREE} from '../engine/three.js';
import {frontierFigure} from './frontier-art.js';
import {createContactShadow} from './entity-resources.js';

class FrontierEventView {
  constructor(game,event,root) {
    this.game=game;this.items=[];
    const targets=event.kind==='crystals'?event.nodes:[event.target];
    for(const target of targets) {
      const cell=event.kind==='convoy'?3:event.kind==='nest'?4:5;
      const size=event.kind==='convoy'?2.8:event.kind==='nest'?3.6:2.8;
      const figure=frontierFigure(game,cell,size,size);
      const bar=new THREE.Mesh(new THREE.PlaneGeometry(1.4,.1),new THREE.MeshBasicMaterial({color:'#B7E4C2',side:THREE.DoubleSide,forceSinglePass:true}));
      const bg=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.17),new THREE.MeshBasicMaterial({color:'#172630',side:THREE.DoubleSide,forceSinglePass:true}));
      bar.position.set(0,size/2+.15,.015);bg.position.set(0,size/2+.15,.01);figure.add(bg,bar);
      const shadow=createContactShadow(event.kind==='convoy'?1.2:1);
      root.add(shadow,figure);this.items.push({target,figure,bar,size,shadow});
    }
    this.sync(event);
  }
  sync(event) {
    for(const item of this.items) {
      const {target,figure,bar,size,shadow}=item,ratio=Math.max(0,target.hp/target.maxHp);
      figure.visible=target.hp>0;figure.position.set(target.x,size/2-.1,target.z);
      shadow.visible=figure.visible;shadow.position.set(target.x,.035,target.z);
      figure.quaternion.copy(this.game.camera.quaternion);
      bar.scale.x=Math.max(.001,ratio);bar.position.x=(ratio-1)*.7;
      bar.material.color.set(ratio<.4?'#F49779':'#B7E4C2');
      figure.material.color.set(event.hurtAt!==undefined && event.elapsed-event.hurtAt<.12?'#FFE0BC':'#FFFFFF');
    }
  }
}
export {FrontierEventView};
