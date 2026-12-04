import { THREE } from '../engine/three.js';

/** Reuse the last planar reflection; wave shading still animates on every main frame. */
class ReflectionBudget {
  constructor(water,clock,fps=15) {
    this.water=water;this.clock=clock;this.fps=fps;this.last=-Infinity;this.updates=0;
    this.position=new THREE.Vector3();this.rotation=new THREE.Quaternion();this.projection=[0,0];
    this.original=water.onBeforeRender;
    water.onBeforeRender=(renderer,scene,camera,...args)=>{
      const now=clock(),projection=camera.projectionMatrix.elements;
      const jump=this.position.distanceToSquared(camera.position)>64 || Math.abs(this.rotation.dot(camera.quaternion))<.98;
      const resized=this.projection[0]!==projection[0] || this.projection[1]!==projection[5];
      if(now-this.last+1e-6<1/this.fps && !jump && !resized) return;
      this.original.call(water,renderer,scene,camera,...args);
      this.last=now;this.updates++;this.position.copy(camera.position);this.rotation.copy(camera.quaternion);
      this.projection[0]=projection[0];this.projection[1]=projection[5];
    };
  }
  invalidate() {this.last=-Infinity;}
  setRate(fps) {if(this.fps!==fps) {this.fps=fps;this.invalidate();}}
}
export { ReflectionBudget };
