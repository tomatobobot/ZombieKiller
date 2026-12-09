// x: half width, y: bend, z: bank irregularity, w: phase. Mirrors data/waterways.js.
const shorelineGLSL = `
  uniform vec4 shoreProfile;
  float channelCenter(float z) {
    return (sin(z * 0.035 + shoreProfile.w) + sin(z * 0.091 + shoreProfile.w) * 0.25) * shoreProfile.y;
  }
  float shoreRadius(float side, float z) {
    return shoreProfile.x + shoreProfile.z * (sin(z * 0.061 + side * 1.7 + shoreProfile.w) + sin(z * 0.173 + side * 0.8) * 0.35);
  }
  float shoreDistance(vec2 p) {
    float relative = p.x - channelCenter(p.y);
    return shoreRadius(relative < 0.0 ? -1.0 : 1.0, p.y) - abs(relative);
  }
`;

export { shorelineGLSL };
