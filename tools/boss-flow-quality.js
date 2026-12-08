// A reliable match should make the same trip back to its original pixel.
// A new silhouette, such as a hand emerging from behind the torso, has no
// reliable match and contributes less to the interpolation.
function stabilizeBossFlow(forward, backward, grid) {
  const result = new Float32Array(forward.length);
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const index = (y * grid + x) * 2;
      const dx = forward[index], dy = forward[index + 1];
      const tx = x + dx * (grid - 1), ty = y - dy * (grid - 1);
      if (tx < 0 || tx >= grid - 1 || ty < 0 || ty >= grid - 1) continue;
      const rx = sample(backward, grid, tx, ty, 0);
      const ry = sample(backward, grid, tx, ty, 1);
      const error = Math.hypot(dx + rx, dy + ry);
      const confidence = 1 / (1 + (error * 25) ** 2);
      const gain = confidence * Math.min(1, .085 / Math.max(.001, Math.hypot(dx, dy)));
      result[index] = dx * gain;
      result[index + 1] = dy * gain;
    }
  }

  // Smooth changes in confidence before limiting strain. One gain per pair
  // preserves coherent motion without introducing new pinches at mask edges.
  const smooth = result.slice();
  for (let y = 1; y < grid - 1; y++) {
    for (let x = 1; x < grid - 1; x++) {
      const i = (y * grid + x) * 2;
      for (let axis = 0; axis < 2; axis++) {
        const p = i + axis;
        smooth[p] = .5 * result[p] + .125 * (
          result[p - 2] + result[p + 2] + result[p - grid * 2] + result[p + grid * 2]
        );
      }
    }
  }
  // All source poses have a registered ground plane. Keep the lowest row
  // planted and progressively lift the constraint above the soles.
  for (let y = grid - 3; y < grid; y++) {
    const gain = (grid - 1 - y) / 3;
    for (let i = y * grid * 2; i < (y + 1) * grid * 2; i++) smooth[i] *= gain;
  }
  let maxGradient = 0;
  for (let i = 0; i < smooth.length; i += 2) {
    for (const j of [i % (grid * 2) ? i - 2 : i, i >= grid * 2 ? i - grid * 2 : i]) {
      maxGradient = Math.max(maxGradient, Math.hypot(smooth[i] - smooth[j], smooth[i + 1] - smooth[j + 1]));
    }
  }
  const strainGain = Math.min(1, .16 / Math.max(.001, maxGradient * (grid - 1)));
  return smooth.map(value => value * strainGain);
}

function sample(field, grid, x, y, axis) {
  const left = Math.floor(x), top = Math.floor(y);
  const i = (top * grid + left) * 2 + axis;
  const fx = x - left, fy = y - top;
  const a = field[i] * (1 - fx) + field[i + 2] * fx;
  const b = field[i + grid * 2] * (1 - fx) + field[i + grid * 2 + 2] * fx;
  return a * (1 - fy) + b * fy;
}

export {stabilizeBossFlow};
