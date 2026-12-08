// Offline numerical correspondence. This never rewrites the source artwork.
// Coarse-to-fine patch search tracks appearance/alpha, then extends motion
// through empty canvas so an entering silhouette has a continuous warp too.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function resize(image,size) {
  const out=new Float32Array(size*size*4),scale=image.size/size;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const sx=Math.min(image.size-1,Math.floor((x+.5)*scale)),sy=Math.min(image.size-1,Math.floor((y+.5)*scale));
    for(let c=0;c<4;c++)out[(y*size+x)*4+c]=image.data[(sy*image.size+sx)*4+c];
  }
  return {size,data:out};
}
function patch(a,b,x,y,dx,dy) {
  const n=a.size;let cost=0;
  for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++) {
    const ai=(clamp(y+oy,0,n-1)*n+clamp(x+ox,0,n-1))*4;
    const bx=x+dx+ox,by=y+dy+oy;
    const bi=(clamp(by,0,n-1)*n+clamp(bx,0,n-1))*4;
    for(let c=0;c<4;c++) {const delta=a.data[ai+c]-(bx<0 || by<0 || bx>=n || by>=n?0:b.data[bi+c]);cost+=delta*delta*(c===3?2:1);}
  }
  return cost;
}
function estimateMotion(a,b,grid=32) {
  if(grid!==16 && grid!==32)throw Error('Unsupported motion grid');
  let previous=null,previousGrid=0;
  for(const size of grid===16?[32,64]:[32,64,128]) {
    const A=resize(a,size),B=resize(b,size),g=size/4,field=new Float32Array(g*g*2),mask=new Uint8Array(g*g);
    for(let y=0;y<g;y++)for(let x=0;x<g;x++) {
      const px=Math.round((x+.5)*4-.5),py=Math.round((y+.5)*4-.5),i=y*g+x;
      let initX=0,initY=0;
      if(previous) {const k=(Math.min(previousGrid-1,Math.floor(y/2))*previousGrid+Math.min(previousGrid-1,Math.floor(x/2)))*2;initX=Math.round(previous[k]*2);initY=Math.round(previous[k+1]*2);}
      let alpha=0;for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++)alpha=Math.max(alpha,A.data[(clamp(py+oy,0,size-1)*size+clamp(px+ox,0,size-1))*4+3]);
      if(alpha<.14) {field[i*2]=initX;field[i*2+1]=initY;continue;}
      mask[i]=1;let best=Infinity,bx=initX,by=initY;
      const range=previous?3:7;
      for(let dy=initY-range;dy<=initY+range;dy++)for(let dx=initX-range;dx<=initX+range;dx++) {
        const cost=patch(A,B,px,py,dx,dy)+(previous?.00002:.0005)*(dx*dx+dy*dy)+.001*((dx-initX)**2+(dy-initY)**2);
        if(cost<best) {best=cost;bx=dx;by=dy;}
      }
      field[i*2]=bx;field[i*2+1]=by;
    }
    // Edge-aware relaxation damps isolated false matches without averaging
    // an opaque limb with the zero velocity of the transparent background.
    for(let pass=0;pass<3;pass++) {
      const copy=field.slice();
      for(let y=0;y<g;y++)for(let x=0;x<g;x++) {
        const i=y*g+x;let sumX=0,sumY=0,weight=0;
        for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++) {
          const nx=x+ox,ny=y+oy;if(nx<0 || ny<0 || nx>=g || ny>=g)continue;
          const k=ny*g+nx,w=mask[k]?1:mask[i]?0:.5;
          sumX+=copy[k*2]*w;sumY+=copy[k*2+1]*w;weight+=w;
        }
        if(weight) {const blend=mask[i]?.25:1;field[i*2]=copy[i*2]*(1-blend)+sumX/weight*blend;field[i*2+1]=copy[i*2+1]*(1-blend)+sumY/weight*blend;}
      }
    }
    previous=field;previousGrid=g;
  }
  if(previousGrid!==grid)throw Error('Unsupported motion grid');
  // Limit excessive spatial gradients: a small patch mismatch must not fold
  // a whole triangle through its neighbour or invert a hand silhouette.
  for(let pass=0;pass<5;pass++)for(let y=0;y<grid;y++)for(let x=0;x<grid;x++) {
    const i=(y*grid+x)*2;
    for(const k of [x?i-2:i,y?i-grid*2:i])for(let c=0;c<2;c++)previous[i+c]=clamp(previous[i+c],previous[k+c]-1.35,previous[k+c]+1.35);
  }
  for(let i=0;i<previous.length;i+=2) {previous[i]/=grid*4;previous[i+1]/=-grid*4;}
  return previous;
}
export {estimateMotion};
