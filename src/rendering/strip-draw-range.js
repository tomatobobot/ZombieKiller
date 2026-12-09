import {THREE} from '../engine/three.js';

const projection=new THREE.Matrix4(),frustum=new THREE.Frustum();

/** Skip whole index rows outside the current camera, including the mirrored camera. */
function clipStripDraw(mesh,{surface=false,displacement=0}={}) {
  const geometry=mesh.geometry,rows=geometry.userData.longitudinalRows;
  const count=geometry.index.count,indicesPerRow=count/rows;
  const axis=surface?'y':'z',height=surface?'z':'y';
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox.clone();
  bounds.min[height]-=displacement;
  bounds.max[height]+=displacement;
  const start=bounds.min[axis],end=bounds.max[axis],step=(end-start)/rows;
  const before=mesh.onBeforeRender,after=mesh.onAfterRender;

  mesh.onBeforeRender=function(renderer,scene,camera,...args) {
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.matrixWorld);
    frustum.setFromProjectionMatrix(projection,camera.coordinateSystem,camera.reversedDepth);
    let low=start,high=end;
    for(const plane of frustum.planes) {
      const n=plane.normal,along=n[axis];
      // A row can intersect this plane only if its most favorable transverse
      // point is inside. Include the maximum shader displacement in that bound.
      const other=n.x*(n.x>0?bounds.max.x:bounds.min.x)
        +n[height]*(n[height]>0?bounds.max[height]:bounds.min[height])+plane.constant+.001;
      if(along>0) low=Math.max(low,-other/along);
      else if(along<0) high=Math.min(high,-other/along);
      else if(other<0) high=-Infinity;
      if(low>=high) break;
    }
    if(low>=high) {
      geometry.setDrawRange(0,0);
      return;
    }
    // The liquid geometry runs from +Y to -Y in local space, then rotates
    // onto the ground. Both formats store their strip rows in increasing world Z.
    const first=Math.floor((surface?end-high:low-start)/step);
    const last=Math.min(rows,Math.ceil((surface?end-low:high-start)/step));
    geometry.setDrawRange(first*indicesPerRow,(last-first)*indicesPerRow);
    before.call(this,renderer,scene,camera,...args);
  };
  mesh.onAfterRender=function(...args) {
    geometry.setDrawRange(0,count);
    after.apply(this,args);
  };
}

export {clipStripDraw};
