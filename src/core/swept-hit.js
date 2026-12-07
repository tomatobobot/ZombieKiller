// Segment versus an axis-aligned target footprint, including zero-length axes.
function sweptHit(ax,az,bx,bz,x,z,halfX,halfZ) {
  const dx=bx-ax,dz=bz-az;
  if(dx===0) return Math.abs(ax-x)<=halfX && Math.max(az,bz)>=z-halfZ && Math.min(az,bz)<=z+halfZ;
  if(Math.max(ax,bx)<x-halfX || Math.min(ax,bx)>x+halfX || Math.max(az,bz)<z-halfZ || Math.min(az,bz)>z+halfZ) return false;
  let enter=0,exit=1;
  if(Math.abs(dx)<1e-10) {if(Math.abs(ax-x)>halfX) return false;}
  else {
    const a=(x-halfX-ax)/dx,b=(x+halfX-ax)/dx;
    enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
    if(enter>exit) return false;
  }
  if(Math.abs(dz)<1e-10) return Math.abs(az-z)<=halfZ;
  const a=(z-halfZ-az)/dz,b=(z+halfZ-az)/dz;
  return Math.max(enter,Math.min(a,b))<=Math.min(exit,Math.max(a,b));
}

// Earliest contact along the segment, or Infinity when it misses. Keeping the
// normalized time lets combat compare different target classes before effects.
function sweptHitTime(ax,az,bx,bz,x,z,halfX,halfZ) {
  const dx=bx-ax,dz=bz-az;
  if(dx===0) {
    if(Math.abs(ax-x)>halfX) return Infinity;
    if(dz===0) return Math.abs(az-z)<=halfZ?0:Infinity;
    const a=(z-halfZ-az)/dz,b=(z+halfZ-az)/dz;
    const enter=Math.min(a,b),exit=Math.max(a,b);
    return enter<=1 && exit>=0?Math.max(0,enter):Infinity;
  }
  if(Math.max(ax,bx)<x-halfX || Math.min(ax,bx)>x+halfX || Math.max(az,bz)<z-halfZ || Math.min(az,bz)>z+halfZ) return Infinity;
  let enter=0,exit=1;
  if(dx!==0) {
    const a=(x-halfX-ax)/dx,b=(x+halfX-ax)/dx;
    enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
  } else if(Math.abs(ax-x)>halfX) return Infinity;
  if(dz!==0) {
    const a=(z-halfZ-az)/dz,b=(z+halfZ-az)/dz;
    enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
  } else if(Math.abs(az-z)>halfZ) return Infinity;
  return enter<=exit?enter:Infinity;
}

export {sweptHit,sweptHitTime};
