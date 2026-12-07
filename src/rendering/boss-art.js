/** Animate the generated poses with travel, anticipation and release, rather
 * than leaving a locked caster on the last frame throughout every recovery.
 */
function updateBossArt(boss,dt,time) {
  const mesh=boss.spriteMesh,state=boss.attackState,t=boss.attackProgress;
  const moving=Math.abs(boss.strafeSpeed || 0)>.01;
  let frame,bob=0,lean=0;
  if(state==='ready') {
    if(moving) {
      boss.stridePhase+=Math.abs(boss.strafeSpeed)*dt*1.8;
      frame=Math.floor(boss.stridePhase)%boss.frames;
      bob=Math.abs(Math.sin(boss.stridePhase*Math.PI))*.07;
      lean=-Math.sign(boss.strafeSpeed)*.035;
    } else frame=Math.floor(time*2)%boss.frames;
  } else if(state==='aim') {
    frame=t<.4?1:0;lean=-.035*Math.sin(t*Math.PI);
    mesh.scale.y*=1-.055*Math.sin(t*Math.PI);
  } else if(state==='recoil') frame=2;
  else frame=Math.min(boss.frames-1,Math.floor(t*boss.frames));
  frame%=boss.frames;
  if(frame!==boss.lastFrameIdx) {boss.lastFrameIdx=frame;boss.setFrame(frame);}
  const recoil=state==='recoil'?Math.max(0,1-t*3):0;
  mesh.position.z=recoil*.45;
  mesh.rotation.x=state==='windup'?Math.sin(t*Math.PI)*.09:-recoil*.1;
  mesh.rotation.z=lean;
  mesh.position.y=boss.spriteH*mesh.scale.y/2+bob;
}

export {updateBossArt};
