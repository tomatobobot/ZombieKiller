import { THREE } from '../engine/three.js';

/** Freeze static transforms once and hide whole chunks beyond the fog boundary. */
class SceneBudget {
  constructor(root,excluded=[]) {
    const skip=new Set(excluded.filter(Boolean));this.items=[];this.lastCell=null;this.lastDistance=0;
    root.updateMatrixWorld(true);root.matrixAutoUpdate=false;
    for(const node of root.children) {
      if(skip.has(node)) continue;
      node.traverse(child=>{child.updateMatrix();child.matrixAutoUpdate=false;});
      node.updateMatrixWorld(true);
      node.traverse(child=>{child.matrixWorldAutoUpdate=false;});
      if(node.geometry) {
        if(!node.geometry.boundingBox) node.geometry.computeBoundingBox();
        const box=new THREE.Box3().copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
        this.items.push({node,min:box.min.z,max:box.max.z});
      }
    }
  }
  update(z,distance) {
    const cell=Math.floor(z/4);if(cell===this.lastCell && distance===this.lastDistance) return;
    this.lastCell=cell;this.lastDistance=distance;
    for(const item of this.items) item.node.visible=item.max>=z-35 && item.min<=z+distance;
  }
}
export { SceneBudget };
