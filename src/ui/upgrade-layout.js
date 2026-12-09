// Logical CSS-pixel geometry is shared by painting and input, independent of DPR.
function upgradeLayout(width,height,count,detailHeight=0,safe={}) {
  const left=Math.max(12,(safe.left || 0)+8),right=width-Math.max(12,(safe.right || 0)+8);
  const gap=width<600?8:14,available=Math.min(680,Math.max(1,right-left));
  const cardWidth=(available-gap*Math.max(0,count-1))/Math.max(1,count);
  const padding=cardWidth<140?8:12,bottom=Math.max(14,(safe.bottom || 0)+12),footer=104;
  const top=Math.max(42,(safe.top || 0)+40);
  const art=Math.max(24,Math.min(cardWidth-padding*2,height-top-8-bottom-footer-padding*2-detailHeight-(detailHeight?10:0)));
  const cardHeight=art+footer+padding*2;
  const y=Math.max(top,height-bottom-cardHeight-detailHeight-(detailHeight?10:0)),x=(left+right-available)/2;
  const cards=Array.from({length:count},(_,index)=>{
    const cx=x+index*(cardWidth+gap);
    return {x:cx,y,w:cardWidth,h:cardHeight,art:{x:cx+(cardWidth-art)/2,y:y+padding,w:art,h:art},info:{x:cx+cardWidth-44,y,w:44,h:44}};
  });
  return {width,height,cards,header:{x,y:y-32,w:available,h:24},detail:{x,y:y+cardHeight+10,w:available,h:detailHeight}};
}
function inside(rect,x,y) {return x>=rect.x && x<=rect.x+rect.w && y>=rect.y && y<=rect.y+rect.h;}
function upgradeHit(layout,x,y) {
  for(let i=0;i<layout.cards.length;i++) if(inside(layout.cards[i].info,x,y)) return i*2+1;
  for(let i=0;i<layout.cards.length;i++) if(inside(layout.cards[i],x,y)) return i*2;
  return -1;
}
function wrapCanvasText(ctx,text,width) {
  const lines=[];let line='';
  for(const char of text || '') {
    if(char==='\n') {lines.push(line);line='';continue;}
    if(line && ctx.measureText(line+char).width>width) {lines.push(line);line=char;}
    else line+=char;
  }
  if(line) lines.push(line);
  return lines;
}
export { upgradeLayout,upgradeHit,wrapCanvasText };
