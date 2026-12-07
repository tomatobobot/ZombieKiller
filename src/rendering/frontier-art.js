import {THREE} from '../engine/three.js';
function frontierFigure(game,cell,width,height) {
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({
    map:game.world.surfaces.tile('frontier_landmarks_v1',cell),transparent:true,alphaTest:.08,side:THREE.DoubleSide,forceSinglePass:true
  }));
}
export {frontierFigure};
