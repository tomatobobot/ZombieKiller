import {THREE} from '../engine/three.js';
import {DECK_LENGTH} from '../data/crossings.js';

// All subscriptions happen while the chapter is being assembled, including
// effects that will only become visible after the player misses a switch.
function cutout(surfaces,root,atlas,cell,size,x,y,z,yaw=Math.PI) {
  const map=surfaces.tile(atlas,cell);
  const mesh=new THREE.Mesh(surfaces.geometry('passage:quad',()=>new THREE.PlaneGeometry()),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
  mesh.position.set(x,y,z);
  mesh.rotation.y=yaw;
  mesh.scale.setScalar(size);
  root.add(mesh);
  return mesh;
}

// Map the panorama along a half cylinder outside the glass. Both sides
// meet at the sunlit surface, leaving the two portals open.
function seabed(surfaces,root,z) {
  const geometry=surfaces.geometry('passage:ocean',()=>{
    const g=new THREE.CylinderGeometry(11,11,72,32,1,true,-Math.PI/2,Math.PI).rotateX(-Math.PI/2);
    const {position,uv}=g.attributes;
    for(let i=0;i<position.count;i++) {
      const v=Math.max(0,position.getY(i)/11);
      // Sink the lower rim below the bridge to hide the biome outside.
      position.setY(i,15*v-4);
      uv.setXY(i,(position.getZ(i)+36)/72,.01+.97*v);
    }
    return g;
  });
  const ocean=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    map:surfaces.tile('passage_ocean_v1'),side:THREE.BackSide,toneMapped:false
  }));
  ocean.position.set(0,0,z+9);
  root.add(ocean);
}

class CrossingArt {
  constructor(surfaces,root,{kind,x,z,deckZ,deckX,width}) {
    this.z=z;
    const fx=(cell,size,x,y,z)=>cutout(surfaces,root,'passage_fx_v1',cell,size,x,y,z);
    this.dust=fx(1,width,deckX,.5,deckZ+DECK_LENGTH/2);
    if(kind==='press') {
      this.gears=[-1,1].map(side=>{
        const geometry=surfaces.geometry('passage:gear',()=>new THREE.CircleGeometry(1.16,40));
        const material=surfaces.material('passage:gear',{map:surfaces.tile('passage_factory_v1',1),
          metalness:.34,roughness:.55});
        const gear=new THREE.Mesh(geometry,material);
        gear.rotation.y=Math.PI;
        gear.position.set(side*6.9,5.32,z-.79);
        root.add(gear);
        return gear;
      });
      this.sparks=fx(2,2.6,x,.46,z-2.45);
    } else if(kind==='tunnel') {
      seabed(surfaces,root,z);
      const marine=(cell,size,side,y,d)=>cutout(surfaces,root,'passage_marine_v1',cell,size,
        side*8.3,y,z+d,-side*1.92);
      this.whale=marine(0,8.2,1,4.6,8);
      this.fish=marine(1,4.3,-1,3.9,6);
      for(const side of [-1,1]) {
        marine(2,4.1,side,1.28,side*4);
        marine(2,5.4,side,1.51,24-side*5);
      }
      const side=Math.sign(x)||1;
      cutout(surfaces,root,'passage_marine_v1',3,3.2,side*7.44,2.7,z+3,-side*Math.PI/2);
      this.splash=fx(0,3.6,x,1,z-1);
      this.shards=fx(3,2.5,side*6.9,2.65,z+3);
    }
  }
  sync(d,time,drop,obstacle) {
    this.dust.visible=this.dust.material.map.userData.ready && drop>0 && drop<1;
    this.dust.material.opacity=.72*Math.sin(drop*Math.PI);
    this.dust.position.y=.32+drop*.78;
    if(this.gears) {
      this.gears[0].rotation.z=time*.9;
      this.gears[1].rotation.z=-time*.9;
      this.sparks.visible=this.sparks.material.map.userData.ready && d<4.6 && d>1.6;
      this.sparks.material.opacity=Math.max(0,1-Math.abs(d-3.1)/1.5);
      this.sparks.position.y=.39+obstacle.position.y;
    }
    if(this.whale) {
      this.whale.position.z=this.z+8-THREE.MathUtils.clamp(d*.21,-8,8);
      this.whale.position.y=4.6+.31*Math.sin(time*.55);
      this.fish.position.z=this.z+6+THREE.MathUtils.clamp(d*.26,-7,7);
      this.fish.position.y=3.9+.48*Math.sin(time*1.3);
      this.splash.visible=this.splash.material.map.userData.ready && obstacle.visible;
      this.splash.material.opacity=obstacle.scale.y;
      this.shards.visible=this.shards.material.map.userData.ready && d>3 && d<12;
      this.shards.material.opacity=Math.max(0,1-Math.abs(d-7.5)/4.5);
      this.shards.position.y=2.65-.029*(12-d)**2;
    }
  }
}

export {CrossingArt};
