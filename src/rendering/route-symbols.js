import {THREE} from '../engine/three.js';

const ROUTE_COLORS={supply:'#99EDC6',elite:'#FFC286',escort:'#F2D18C'};

function drawRouteSymbol(ctx,kind,x,y,size,color) {
  ctx.save();
  ctx.translate(x,y);ctx.scale(size/24,size/24);
  ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=1.7;ctx.lineCap='round';ctx.lineJoin='round';
  const line=(...points)=>{
    ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1]);
  };
  ctx.beginPath();
  switch(kind) {
    case 'crate':
      line(-8,-4,0,-8,8,-4,8,5,0,9,-8,5,-8,-4,0,0,8,-4);
      line(0,0,0,9);line(-4,-6,4,-2,4,2);break;
    case 'target':
      for(const i of [-1,1]) for(const j of [-1,1]) line(i*5,j*10,i*10,j*10,i*10,j*5);
      line(-5,0,-2,0);line(2,0,5,0);line(0,-5,0,-2);line(0,2,0,5);break;
    case 'drop':
      ctx.moveTo(-10,-2);ctx.quadraticCurveTo(-8,-10,0,-10);ctx.quadraticCurveTo(8,-10,10,-2);
      line(-10,-2,10,-2,4,5);line(-10,-2,-4,5);line(-4,5,4,5,4,10,-4,10,-4,5);break;
    case 'escort':
      line(0,-9,8,-6,7,3,4,7,0,10,-4,7,-7,3,-8,-6,0,-9);
      line(-3,1,-1,3,4,-2);break;
    case 'elite':
      line(-8,2,-8,-4,-4,-8,4,-8,8,-4,8,2,5,4,5,8,-5,8,-5,4,-8,2);
      line(-5,-1,-2,0);line(5,-1,2,0);line(-2,5,2,5);break;
    case 'check':
      ctx.lineWidth=2.5;line(-7,0,-2,5,7,-5);break;
    case 'left':
      line(5,0,-5,0,-1,-4);line(-5,0,-1,4);break;
    case 'right':
      line(-5,0,5,0,1,-4);line(5,0,1,4);break;
    case 'clock':
      line(0,-5,0,0,3,2);break;
  }
  ctx.stroke();ctx.restore();
}

function routeSymbolTexture(kind,color,plate=false) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  if(plate) {
    ctx.beginPath();ctx.moveTo(20,5);ctx.lineTo(108,5);ctx.lineTo(123,20);ctx.lineTo(123,108);
    ctx.lineTo(108,123);ctx.lineTo(20,123);ctx.lineTo(5,108);ctx.lineTo(5,20);ctx.closePath();
    ctx.fillStyle='#152C36';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=5;ctx.stroke();
  }
  drawRouteSymbol(ctx,kind,64,64,plate?98:128,color);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.userData.levelOwned=true;
  return texture;
}

export {ROUTE_COLORS,drawRouteSymbol,routeSymbolTexture};
