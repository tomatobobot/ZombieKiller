// Three r147 may allocate immutable WebGL texture storage for a placeholder.
// Release that allocation before replacing it with an image of a different size.
function bindTextureImage(texture, source) {
  if (texture.image !== source.image) texture.dispose();
  // UV transforms stay per texture; pixel storage is shared across all atlas users.
  texture.source = source.source;
  texture.needsUpdate = true;
}

export { bindTextureImage };
