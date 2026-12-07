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

export {sweptHit};
