import { THREE } from '../engine/three.js';

function windowPanel(b, width, height, p, r, material) {
  const geometry = new THREE.PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * width / 4);
  b.add(geometry, material, p, r);
}

function cabin(b, m, width, height, depth, y, z, roof = true) {
  b.box(width, height, depth, [0,y + height / 2,z], m.ivory, [0,0,0], true);
  const windowY = y + height * 0.65, windowH = height * 0.48;
  // Rounded cabin extrusion extends beyond its nominal box by up to 0.036 m.
  const glazingClearance = 0.06;
  for (const side of [-1, 1]) {
    windowPanel(b, depth * 0.88, windowH, [side * (width / 2 + glazingClearance),windowY,z], [0,side * Math.PI / 2,0], m.windows);
    windowPanel(b, width * 0.88, windowH, [0,windowY,z + side * (depth / 2 + glazingClearance)], [0,side === 1 ? 0 : Math.PI,0], m.windows);
  }
  if (roof) b.box(width + 0.28, 0.16, depth + 0.32, [0,y + height + 0.1,z], m.ivory, [0,0,0], true);
}

function mast(b, m, y, z, height = 3) {
  b.cylinder(0.055, height, [0,y + height / 2,z], m.rail, [0,0,0], 8);
  b.line([-0.72,y + height * 0.65,z], [0.72,y + height * 0.65,z], 0.035, m.rail);
  b.box(1.0, 0.12, 0.18, [0,y + height * 0.82,z], m.ivory);
  b.sphere(0.14, [0,y + height,z], m.warm);
  b.sphere(0.08, [-0.72,y + height * 0.65,z], m.red);
  b.sphere(0.08, [0.72,y + height * 0.65,z], m.green);
}

function lifering(b, m, x, y, z) {
  b.ring(0.3, 0.075, [x,y,z], m.orange, [0,Math.sign(x) * Math.PI / 2,0]);
  for (const sign of [-1,1]) b.box(0.16, 0.13, 0.16, [x,y + sign * 0.3,z], m.ivory);
}

function fenders(b, m, spec, count = 5) {
  for (const side of [-1,1]) for (let i = 0; i < count; i++) {
    const z = (i / (count - 1) - 0.5) * spec.length * 0.62;
    const x = side * (spec.beam / 2 + 0.04);
    b.ring(0.3, 0.12, [x,spec.freeboard * 0.62,z], m.rubber, [0,Math.PI / 2,0]);
    b.line([x,spec.freeboard + 0.22,z], [x,spec.freeboard * 0.62,z], 0.018, m.rope);
  }
}

function winch(b, m, y, z, scale = 1) {
  b.box(1.25 * scale, 0.2 * scale, 0.85 * scale, [0,y,z], m.paint);
  b.cylinder(0.32 * scale, 0.95 * scale, [0,y + 0.35 * scale,z], m.rope, [0,0,Math.PI / 2]);
  for (const side of [-1,1]) b.cylinder(0.43 * scale, 0.08 * scale, [side * 0.52 * scale,y + 0.35 * scale,z], m.rail, [0,0,Math.PI / 2]);
}

function bollards(b, m, spec) {
  for (const side of [-1,1]) for (const u of [-0.36,0.27]) {
    const x = side * spec.beam * 0.33, z = spec.length * u;
    b.cylinder(0.075, 0.35, [x,spec.freeboard + 0.22,z], m.rail, [0,0,0], 8);
    b.box(0.4, 0.09, 0.12, [x,spec.freeboard + 0.4,z], m.rail);
  }
}

function container(b, material, rail, x, y, z, width = 1.65, length = 3.0) {
  b.box(width, 1.5, length, [x,y + 0.75,z], material);
  for (let i = 0; i <= 8; i++) for (const side of [-1,1]) {
    b.box(0.035, 1.42, 0.055, [x + side * (width / 2 + 0.012),y + 0.75,z - length / 2 + i * length / 8], rail);
  }
  for (const side of [-1,1]) b.line([x + side * width * 0.22,y + 0.12,z - length / 2 - 0.01], [x + side * width * 0.22,y + 1.38,z - length / 2 - 0.01], 0.016, rail);
}

export { cabin, mast, lifering, fenders, winch, bollards, container };
