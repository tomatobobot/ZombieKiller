// Residual damage is shown by the material left behind, without a UI boundary.
// Three atlas patches per field; shared pixels/geometry, privately owned materials.
const fieldArt={ember:15,hail:14,spit:6,venom:6,gravityTrap:3,iceRam:14,siegeShell:3};
function createEnemyField(game,kind,x,z,radius,color) {
  const cell=fieldArt[kind] ?? 6;
  const field=game.skillFxArt.mesh(cell,true);
  field.position.set(x,.075,z);field.rotation.x=-Math.PI/2;
  field.userData.patches=[field];
  for(let i=0;i<2;i++) {
    const patch=game.skillFxArt.mesh(cell,true);
    patch.position.set(i===0?-.25:.25,i===0?.2:-.2,.008+i*.002);
    patch.rotation.z=i===0?-.8:1.4;patch.scale.set(.65,.65,1);
    field.add(patch);field.userData.patches.push(patch);
  }
  // Keep the original flame/ice palette; tint the energy streaks for acid/gravity.
  for(const patch of field.userData.patches) {
    if(kind!=='ember' && kind!=='hail') patch.material.color.set(color);
    patch.material.opacity=.7;
  }
  field.scale.set(radius*1.65,radius*1.65,1);
  updateEnemyField(game,field,1,0);
  return field;
}
function updateEnemyField(game,field,life,time) {
  field.visible=game.skillFxArt.ready;
  const fade=Math.min(1,Math.max(0,life)/.45);
  for(let i=0;i<field.userData.patches.length;i++) {
    const patch=field.userData.patches[i];
    patch.material.opacity=fade*(.6+.1*Math.sin(time*4+i*2));
  }
}
export {createEnemyField,updateEnemyField};
