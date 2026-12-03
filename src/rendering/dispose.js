function disposeBranch(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  root.traverse((node) => {
    node.userData.dispose?.();
    delete node.userData.dispose;
    if (node.geometry && !node.geometry.userData.shared) geometries.add(node.geometry);
    const mats = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
    for (const mat of mats) {
      materials.add(mat);
      if (mat.map && mat.map.userData.levelOwned) textures.add(mat.map);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => {
    t.userData.cancelReady?.();
    t.dispose();
  });
  root.clear();
}

export { disposeBranch };
