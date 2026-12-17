// Segment versus an axis-aligned target footprint, including zero-length axes.
function sweptHit(ax,az,bx,bz,x,z,halfX,halfZ) {
  return Number.isFinite(sweptHitTime(ax,az,bx,bz,x,z,halfX,halfZ));
}

// Earliest contact along the segment, or Infinity when it misses. Keeping the
// normalized time lets combat compare different target classes before effects.
function sweptHitTime(ax,az,bx,bz,x,z,halfX,halfZ) {
  if(halfX<0 || halfZ<0) return Infinity;
  const dx=bx-ax,dz=bz-az;
  if(dx===0) {
    if(Math.abs(ax-x)>halfX) return Infinity;
    if(dz===0) return Math.abs(az-z)<=halfZ?0:Infinity;
    const a=(z-halfZ-az)/dz,b=(z+halfZ-az)/dz;
    const enter=Math.min(a,b),exit=Math.max(a,b);
    return enter<=1 && exit>=0?Math.max(0,enter):Infinity;
  }
  if(Math.max(ax,bx)<x-halfX || Math.min(ax,bx)>x+halfX || Math.max(az,bz)<z-halfZ || Math.min(az,bz)>z+halfZ) return Infinity;
  const ax0=(x-halfX-ax)/dx,ax1=(x+halfX-ax)/dx;
  let enter=Math.max(0,Math.min(ax0,ax1)),exit=Math.min(1,Math.max(ax0,ax1));
  if(enter>exit) return Infinity;
  if(dz!==0) {
    const az0=(z-halfZ-az)/dz,az1=(z+halfZ-az)/dz;
    enter=Math.max(enter,Math.min(az0,az1));exit=Math.min(exit,Math.max(az0,az1));
  } else if(Math.abs(az-z)>halfZ) return Infinity;
  return enter<=exit?enter:Infinity;
}

// Closest approach in relative player/enemy motion, without temporary vectors.
function contactDistanceSquared(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, -(ax * dx + az * dz) / length)) : 0;
  const x = ax + dx * t, z = az + dz * t;
  return x * x + z * z;
}

export {sweptHit,sweptHitTime,contactDistanceSquared};
