const rect=(x,y,w,h)=>({x,y,w,h});
function readSafeInsets(canvas) {
  const css=globalThis.getComputedStyle?.(canvas);
  return Object.fromEntries(['top','bottom','left','right'].map(side=>[side,parseFloat(css?.getPropertyValue(`--safe-${side}`)) || 0]));
}
function interfaceLayout(width,height,safe={}) {
  const top=Math.max(12,(safe.top || 0)+8),bottom=Math.max(12,(safe.bottom || 0)+8);
  const left=Math.max(12,(safe.left || 0)+8),right=width-Math.max(12,(safe.right || 0)+8);
  const centerX=(left+right)/2,centerY=(top+height-bottom)/2;
  const narrow=width<900,short=height<440;
  const actions=narrow?Array.from({length:4},(_,i)=>rect(right-92+(i%2)*48,top+Math.floor(i/2)*48,44,44))
    :Array.from({length:4},(_,i)=>rect(right-188+i*48,top,44,44));
  const stats=narrow?rect(left,top,right-left-104,66):null;
  const hudBottom=top+(narrow?100:44);
  const objective=narrow?rect(left,top+74,Math.min(228,stats.w),56)
    :rect(left,hudBottom+8,228,56);
  const dock=[rect(right-112,height-bottom-104,112,48),rect(right-112,height-bottom-48,112,48)];
  const settingsWidth=Math.min(340,right-left),settingsX=centerX-settingsWidth/2,settingsY=height-bottom-104;
  const startY=Math.min(height*.51,settingsY-76);
  const lobby={titleY:Math.min(height*.25,startY-76),start:rect(centerX-Math.min(240,right-left)/2,startY,Math.min(240,right-left),52),
    difficulty:Array.from({length:3},(_,i)=>rect(settingsX+i*settingsWidth/3,settingsY,settingsWidth/3-5,44)),
    quality:Array.from({length:4},(_,i)=>rect(settingsX+i*settingsWidth/4,settingsY+56,settingsWidth/4-5,44)),
    base:rect(left+94,top,58,44),modes:rect(right-122,top,72,44),
    mute:rect(right-44,top,44,44),replay:rect(left,top,88,44)};
  const campaignWidth=Math.min(560,right-left),campaignX=centerX-campaignWidth/2;
  const campaignY=centerY-110,cellW=(campaignWidth-24)/5;
  const campaign={panel:rect(campaignX,campaignY,campaignWidth,220),
    cells:Array.from({length:10},(_,i)=>rect(campaignX+12+(i%5)*cellW,campaignY+54+Math.floor(i/5)*54,cellW-5,48)),
    back:rect(campaignX+12,campaignY+168,88,44)};
  const pw=Math.min(400,right-left),ph=Math.min(short?280:340,height-top-bottom-16),px=centerX-pw/2,py=centerY-ph/2;
  const pause={panel:rect(px,py,pw,ph),buttons:Array.from({length:3},(_,i)=>rect(px+18,py+58+i*50,pw-36,44)),
    quality:Array.from({length:4},(_,i)=>rect(px+18+i*(pw-36)/4,py+ph-52,(pw-36)/4-5,44))};
  const wideResult=height-top-bottom<453 && width>=500,rw=Math.min(wideResult?620:420,right-left),rh=Math.min(wideResult?278:456,height-top-bottom-16),rx=centerX-rw/2,ry=centerY-rh/2;
  const result={panel:rect(rx,ry,rw,rh),wide:wideResult,metrics:Array.from({length:6},(_,i)=>wideResult?rect(rx+16+i*(rw-32)/6,ry+65,(rw-32)/6-6,44):rect(rx+16+(i%2)*(rw-32)/2,ry+61+Math.floor(i/2)*39,(rw-32)/2-6,37)),
    buttons:Array.from({length:3},(_,i)=>wideResult?rect(rx+16+i*(rw-32)/3,ry+rh-60,(rw-32)/3-8,44):rect(rx+16,ry+rh-156+i*50,rw-32,44))};
  return {width,height,left,right,top,bottom,centerX,narrow,short,hudBottom,stats,actions,objective,dock,lobby,campaign,pause,result};
}
function interfaceHit(hits,x,y) {
  for(let i=hits.length-1;i>=0;i--) {const r=hits[i];if(x>=r.x && x<=r.x+r.w && y>=r.y && y<=r.y+r.h) return r;}
  return null;
}
export {interfaceLayout,interfaceHit,readSafeInsets};
