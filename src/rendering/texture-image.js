// Three r147 may allocate immutable WebGL texture storage for a placeholder.
// Release that allocation before replacing it with an image of a different size.
function bindTextureImage(texture, source) {
  if (texture.image !== source.image) texture.dispose();
  texture.image = source.image;
  texture.needsUpdate = true;
}

export { bindTextureImage };
