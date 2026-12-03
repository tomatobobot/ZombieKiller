import { THREE } from '../engine/three.js';

// Bake static fittings into one mesh per material, keeping detailed boats inexpensive.
class VesselGeometry {
  constructor() { this.parts = new Map(); }

  add(geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation));
    matrix.setPosition(...position);
    geometry.applyMatrix4(matrix);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(flat);
  }

  box(w, h, d, p, m, r = [0, 0, 0], rounded = false) {
    let geometry;
    if (rounded) {
      const radius = Math.min(0.12, w * 0.08, h * 0.08, d * 0.08);
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 + radius, -h / 2);
      shape.lineTo(w / 2 - radius, -h / 2);
      shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + radius);
      shape.lineTo(w / 2, h / 2 - radius);
      shape.quadraticCurveTo(w / 2, h / 2, w / 2 - radius, h / 2);
      shape.lineTo(-w / 2 + radius, h / 2);
      shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - radius);
      shape.lineTo(-w / 2, -h / 2 + radius);
      shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + radius, -h / 2);
      geometry = new THREE.ExtrudeGeometry(shape, { depth: d, steps: 1, bevelEnabled: true, bevelSize: radius * 0.3, bevelThickness: radius * 0.3, bevelSegments: 2, curveSegments: 3 });
      geometry.translate(0, 0, -d / 2);
    } else geometry = new THREE.BoxGeometry(w, h, d);
    this.add(geometry, m, p, r);
  }

  cylinder(radius, height, p, m, r = [0, 0, 0], segments = 16) {
    this.add(new THREE.CylinderGeometry(radius, radius, height, segments), m, p, r);
  }

  sphere(radius, p, m) { this.add(new THREE.SphereGeometry(radius, 12, 8), m, p); }

  ring(radius, tube, p, m, r = [0, 0, 0]) {
    this.add(new THREE.TorusGeometry(radius, tube, 8, 24), m, p, r);
  }

  line(a, b, radius, material) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const geometry = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 6);
    const direction = end.clone().sub(start).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    geometry.applyQuaternion(q);
    this.add(geometry, material, start.add(end).multiplyScalar(0.5).toArray());
  }

  tube(points, radius, material, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
    this.add(new THREE.TubeGeometry(curve, Math.max(12, points.length * 3), radius, 5, closed), material);
  }

  finish() {
    const group = new THREE.Group();
    for (const [material, parts] of this.parts) {
      const geometry = THREE.mergeBufferGeometries(parts);
      parts.forEach(part => part.dispose());
      if (!geometry) throw new Error('Vessel geometry attributes must match');
      geometry.computeBoundingSphere();
      geometry.userData.shared = true;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

function hullWidth(spec, u) {
  const stern = spec.hull === 'fast' ? 0.62 : 0.78;
  if (u < 0.15) return (stern + (1 - stern) * Math.sin(u / 0.15 * Math.PI / 2)) * spec.beam / 2;
  if (u > 0.65) return Math.max(0.025, Math.cos((u - 0.65) / 0.35 * Math.PI / 2) ** 0.85) * spec.beam / 2;
  return spec.beam / 2;
}

function buildHull(builder, spec, m) {
  const positions = [], uv = [], indices = [];
  const segments = 36, cross = 20;
  const exponent = spec.hull === 'cargo' ? 0.38 : spec.hull === 'fast' ? 0.85 : 0.58;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, z = (u - 0.5) * spec.length;
    const top = spec.freeboard + Math.max(0, u - 0.68) * 0.9;
    for (let j = 0; j <= cross; j++) {
      const angle = j / cross * Math.PI;
      positions.push(Math.cos(angle) * hullWidth(spec, u), top - Math.sin(angle) ** exponent * (top + spec.draft), z);
      uv.push(z / 4, j / cross * 2);
      if (i < segments && j < cross) {
        const a = i * (cross + 1) + j, b = a + cross + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  hull.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  hull.setIndex(indices); hull.computeVertexNormals();
  builder.add(hull, m.paint);

  const deckP = [], deckUv = [], deckI = [];
  const edge = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, x = hullWidth(spec, u), z = (u - 0.5) * spec.length;
    const y = spec.freeboard + Math.max(0, u - 0.68) * 0.9;
    deckP.push(-x, y, z, x, y, z); deckUv.push(-x / 3, z / 3, x / 3, z / 3);
    edge.push([x, y + 0.08, z]);
    if (i < segments) { const a = i * 2; deckI.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const deck = new THREE.BufferGeometry();
  deck.setAttribute('position', new THREE.Float32BufferAttribute(deckP, 3));
  deck.setAttribute('uv', new THREE.Float32BufferAttribute(deckUv, 2));
  deck.setIndex(deckI); deck.computeVertexNormals(); builder.add(deck, m.deck);
  const perimeter = [...edge, ...edge.slice().reverse().map(([x,y,z]) => [-x,y,z])];
  builder.tube(perimeter, 0.055, m.rubber, true);
  const topRail = perimeter.filter((_, i) => i % 2 === 0).map(([x,y,z]) => [x,y + 0.65,z]);
  builder.tube(topRail, 0.025, m.rail, true);
  for (let i = 0; i < perimeter.length; i += 3) {
    const [x,y,z] = perimeter[i]; builder.line([x,y,z], [x,y + 0.65,z], 0.023, m.rail);
  }
  // Close the transom and add a painted waterline ribbon on each side.
  builder.box(hullWidth(spec, 0) * 2, spec.freeboard + spec.draft, 0.08, [0, (spec.freeboard - spec.draft) / 2, -spec.length / 2], m.paint);
  for (const side of [-1, 1]) {
    const points = edge.map(([x,,z], i) => [side * x * 0.985, spec.freeboard * 0.46 + Math.max(0, i / segments - 0.68) * 0.5, z]);
    builder.tube(points, 0.055, m.stripe);
  }
}

export { VesselGeometry, buildHull, hullWidth };
