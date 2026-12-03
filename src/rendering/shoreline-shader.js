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
  // Height and slope of the same crest: foam cannot drift away from its wave.
  vec2 breakerSample(float distanceToShore, float z, float time, float offset) {
    float cycle = fract(time * 0.21 + z * 0.0035 + offset);
    float front = mix(7.0, -1.2, cycle);
    float width = mix(0.34, 0.85, cycle);
    float delta = distanceToShore - front;
    float life = smoothstep(0.0, 0.12, cycle) * (1.0 - smoothstep(0.90, 1.0, cycle));
    float ridge = exp(-pow(delta / width, 2.0)) * life;
    return vec2(ridge, ridge * -2.0 * delta / (width * width));
  }
  vec2 shoreBreakers(float d, float z, float time, float side) {
    return breakerSample(d, z, time, side * 0.21)
         + breakerSample(d, z + 13.0, time, 0.51 + side * 0.21) * 0.65;
  }
  float waterWave(vec2 p, float time) {
    float d = shoreDistance(p);
    float side = p.x < channelCenter(p.y) ? -1.0 : 1.0;
    float nearBank = 1.0 - smoothstep(0.0, 8.0, d);
    return sin(p.x * 0.48 + p.y * 0.17 + time * 1.3) * 0.075
         + sin(p.x * -0.24 + p.y * 0.39 - time * 0.85) * 0.045
         + shoreBreakers(d, p.y, time, side).x * 0.18 - nearBank * 0.025;
  }
`;

export { shorelineGLSL };
