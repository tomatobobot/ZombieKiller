// Modern Three.js uses scene.environmentIntensity for implicit environment maps.
// Bind the shared PMREM explicitly to retain each surface's authored strength.
function bindMaterialEnvironment(root,texture) {
  if(!texture) return;
  root.traverse(node=>{
    const materials=Array.isArray(node.material)?node.material:node.material?[node.material]:[];
    for(const material of materials) if(material.isMeshStandardMaterial && material.envMap===null) {
      material.envMap=texture;material.needsUpdate=true;
    }
  });
}
export {bindMaterialEnvironment};
