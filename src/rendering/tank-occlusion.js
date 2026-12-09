import { THREE } from '../engine/three.js';
import {setSupportOpacity} from './player-models.js';

const point=new THREE.Vector3();
const tankBounds={},unitBounds={};

// Use the depth of both the equipment hull and the soldier's animation plane.
function projectBounds(mesh,camera,bounds,inset=0) {
  if(!mesh?.visible) return false;
  const geometry=mesh.geometry;
  if(!geometry.boundingBox) geometry.computeBoundingBox();
  const box=geometry.boundingBox;
  const left=box.min.x+(box.max.x-box.min.x)*inset;
  const right=box.max.x-(box.max.x-box.min.x)*inset;
  const bottom=box.min.y+(box.max.y-box.min.y)*inset;
  const top=box.max.y-(box.max.y-box.min.y)*inset;
  mesh.updateWorldMatrix(true,false);
  bounds.left=bounds.bottom=bounds.near=Infinity;
  bounds.right=bounds.top=bounds.far=-Infinity;
  for(let i=0;i<8;i++) {
    point.set(i&1?right:left,i&2?top:bottom,i&4?box.max.z:box.min.z).applyMatrix4(mesh.matrixWorld).project(camera);
    if(!Number.isFinite(point.x+point.y+point.z)) return false;
    bounds.left=Math.min(bounds.left,point.x);bounds.right=Math.max(bounds.right,point.x);
    bounds.bottom=Math.min(bounds.bottom,point.y);bounds.top=Math.max(bounds.top,point.y);
    bounds.near=Math.min(bounds.near,point.z);bounds.far=Math.max(bounds.far,point.z);
  }
  return bounds.far>-1 && bounds.near<1 && bounds.left<1 && bounds.right>-1 && bounds.bottom<1 && bounds.top>-1;
}

function updateTankOcclusion(tank,units,camera,dt) {
  const art=tank?.userData.art;
  if(!art) return;
  camera.updateWorldMatrix(true,false);
  let occluded=false;
  // A small hysteresis band prevents camera shake at a silhouette edge from flickering.
  const threshold=art.occluded ? .02 : .08;
  if(projectBounds(art.figure,camera,tankBounds,.04)) {
    for(const unit of units) {
      const soldier=unit.userData.art;
      const figure=soldier.material.opacity>.12 ? soldier.figure : soldier.previous;
      if(!projectBounds(figure,camera,unitBounds,.12) || tankBounds.near>=unitBounds.far) continue;
      const width=Math.max(0,Math.min(tankBounds.right,unitBounds.right)-Math.max(tankBounds.left,unitBounds.left));
      const height=Math.max(0,Math.min(tankBounds.top,unitBounds.top)-Math.max(tankBounds.bottom,unitBounds.bottom));
      const area=(unitBounds.right-unitBounds.left)*(unitBounds.top-unitBounds.bottom);
      if(area>0 && width*height/area>threshold) {occluded=true;break;}
    }
  }
  art.occluded=occluded;
  const target=occluded ? .24 : 1;
  art.opacityScale+=(target-art.opacityScale)*(1-Math.exp(-Math.max(0,dt)*(occluded?18:6)));
  setSupportOpacity(art);
}

export { updateTankOcclusion };
