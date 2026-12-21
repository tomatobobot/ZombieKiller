import {SKILL_VISUALS} from '../data/skill-visuals.js';
import {survivorArt} from '../data/survivors.js';
const canvasFont=(size,weight=500)=>`${weight} ${size}px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif`;
function panel(ctx,r,color='#102634e8',border='#6b91a566',cut=7) {
  ctx.beginPath();ctx.moveTo(r.x+cut,r.y);ctx.lineTo(r.x+r.w-cut,r.y);ctx.lineTo(r.x+r.w,r.y+cut);
  ctx.lineTo(r.x+r.w,r.y+r.h-cut);ctx.lineTo(r.x+r.w-cut,r.y+r.h);ctx.lineTo(r.x+cut,r.y+r.h);
  ctx.lineTo(r.x,r.y+r.h-cut);ctx.lineTo(r.x,r.y+cut);ctx.closePath();
  ctx.fillStyle=color;ctx.fill();if(border) {ctx.strokeStyle=border;ctx.lineWidth=1;ctx.stroke();}
}
function text(ctx,value,x,y,size=13,color='#e4f2f8',align='left',weight=500) {
  ctx.font=canvasFont(size,weight);ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(String(value),x,y);
}
function skillImage(ctx,assets,id,r) {
  const image=assets.textures.skill_icons_v1?.image,spec=SKILL_VISUALS[id];if(!image?.width || !spec) return;
  ctx.drawImage(image,spec.cell%6*image.width/6,Math.floor(spec.cell/6)*image.height/4,image.width/6,image.height/4,r.x,r.y,r.w,r.h);
}
function frontierImage(ctx,assets,cell,r) {
  const image=assets.textures.frontier_landmarks_v1?.image;if(!image?.width)return;
  const w=image.width/3,h=image.height/2;
  ctx.drawImage(image,cell%3*w,Math.floor(cell/3)*h,w,h,r.x,r.y,r.w,r.h);
}
function portrait(ctx,assets,role,r) {
  const spec=survivorArt(role),image=assets.textures[spec.asset]?.image;if(!image?.width) return;
  const w=image.width/spec.columns,h=image.height/spec.rows;
  ctx.drawImage(image,spec.column*w+w*.14,spec.row*h+h*.05,w*.72,spec.aspect<.8?w*.72:h*.64,r.x,r.y,r.w,r.h);
}
function dim(ctx,w,h,opacity=.72) {
  const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,`rgba(4,13,24,${opacity})`);g.addColorStop(.5,`rgba(4,13,24,${opacity*.72})`);g.addColorStop(1,`rgba(4,13,24,${Math.min(.96,opacity+.12)})`);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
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
export {wrapCanvasText,canvasFont,panel,text,skillImage,frontierImage,portrait,dim};
