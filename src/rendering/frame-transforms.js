/** Update only renderable branches. Hidden entities catch up before becoming visible.
 * The game's scene root is a fixed identity; camera-dependent passes share these
 * world matrices, while each renderer pass still builds its own view matrices.
 */
function updateVisibleMatrices(node) {
  if(!node.visible) return;
  // Use Three's public API so manually frozen matrices and camera inverses keep
  // their normal semantics. Force also catches parents that moved while hidden.
  node.updateWorldMatrix(false,false,true);
  if(node.isSkinnedMesh && node.bindMode==='attached') node.bindMatrixInverse.copy(node.matrixWorld).invert();
  for(const child of node.children) updateVisibleMatrices(child);
}

export {updateVisibleMatrices};
