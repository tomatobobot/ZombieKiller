import {THREE} from '../engine/three.js';
import {createFrontierModel} from './frontier-art.js';
import {createContactShadow} from './entity-resources.js';

class FrontierEventView {
  constructor(game,event,root) {
    this.game=game;this.items=[];
    game.assets.load('frontier_landmarks_v1',true);
    const targets=event.kind==='crystals'?event.nodes:[event.target];
    const model=createFrontierModel(game.world.surfaces,event.kind);
    const barGeometry=new THREE.PlaneGeometry(1.4,.1);
    const backgroundGeometry=new THREE.PlaneGeometry(1.5,.17);
    const backgroundMaterial=new THREE.MeshBasicMaterial({color:'#172630'});
    for(const [index,target] of targets.entries()) {
      const figure=index===0?model:model.clone();
      figure.rotation.y=event.kind==='convoy'?0:.2+index*.82;
      const height=model.geometry.boundingBox.max.y;
      const meter=new THREE.Group();
      const bar=new THREE.Mesh(barGeometry,new THREE.MeshBasicMaterial({color:'#B7E4C2'}));
      const bg=new THREE.Mesh(backgroundGeometry,backgroundMaterial);
      bar.position.z=.015;meter.add(bg,bar);
      const shadow=createContactShadow(event.kind==='convoy'?1.2:1);
      if(event.kind==='convoy') shadow.scale.y*=1.35;
      root.add(shadow,figure,meter);this.items.push({target,figure,bar,meter,height,shadow});
    }
    this.sync(event);
  }
  sync(event) {
    for(const item of this.items) {
      const {target,figure,bar,meter,height,shadow}=item,ratio=Math.max(0,target.hp/target.maxHp);
      figure.visible=target.hp>0;figure.position.set(target.x,.025,target.z);
      shadow.visible=figure.visible;shadow.position.set(target.x,.035,target.z);
      meter.visible=figure.visible;meter.position.set(target.x,height+.28,target.z);
      meter.quaternion.copy(this.game.camera.quaternion);
      bar.scale.x=Math.max(.001,ratio);bar.position.x=(ratio-1)*.7;
      bar.material.color.set(ratio<.4?'#F49779':'#B7E4C2');
      figure.material.color.set(event.hurtAt!==undefined && event.elapsed-event.hurtAt<.12?'#FFE0BC':'#FFFFFF');
    }
  }
}
export {FrontierEventView};
