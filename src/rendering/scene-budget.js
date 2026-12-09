import { THREE } from '../engine/three.js';
import {freezeWorldBranch} from './frame-transforms.js';

/** Freeze static transforms once and hide whole chunks beyond the fog boundary. */
class SceneBudget {
  constructor(root,excluded=[]) {
    const skip=new Set(excluded.filter(Boolean));this.items=[];this.lastCell=null;this.lastDistance=0;
    root.updateMatrixWorld(true);root.matrixAutoUpdate=false;
    const box=new THREE.Box3();
    for(const node of root.children) {
      if(skip.has(node)) continue;
      freezeWorldBranch(node);
      box.setFromObject(node);
      if(node.visible && !box.isEmpty()) this.items.push({node,min:box.min.z,max:box.max.z});
    }
  }
  update(z,distance) {
    const cell=Math.floor(z/4);if(cell===this.lastCell && distance===this.lastDistance) return;
    this.lastCell=cell;this.lastDistance=distance;
    for(const item of this.items) item.node.visible=item.max>=z-35 && item.min<=z+distance;
  }
}
export { SceneBudget };
