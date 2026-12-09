import { THREE } from '../engine/three.js';
import { createContactShadow } from './entity-resources.js';
import { createCrateLabelTexture } from './textures.js';

// Procedural silhouettes keep new pickups crisp and inexpensive without extra textures.
function buildSupportItem(group, spec) {
  const material = new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.color, emissiveIntensity: 0.3, metalness: 0.45, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: '#23394E', metalness: 0.6, roughness: 0.4 });
  const core = new THREE.Group();
  core.position.y = 0.9;
  const mesh = (geometry, mat = material, x = 0, y = 0, z = 0) => {
    const part = new THREE.Mesh(geometry, mat);
    part.position.set(x, y, z);
    core.add(part);
    return part;
  };
  if (spec.shape === 'battery') {
    mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.86, 12));
    mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10), dark, 0, 0.48);
    for (const y of [-0.28, 0, 0.28]) mesh(new THREE.TorusGeometry(0.31, 0.035, 6, 18), dark, 0, y).rotation.x = Math.PI / 2;
  } else if (spec.shape === 'radio') {
    mesh(new THREE.BoxGeometry(0.65, 0.75, 0.4), dark);
    mesh(new THREE.BoxGeometry(0.42, 0.24, 0.43), material, 0, 0.12);
    mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), material, 0.2, 0.6);
  } else if (spec.shape === 'shield') {
    mesh(new THREE.OctahedronGeometry(0.57, 0)).scale.set(0.9, 1.2, 0.35);
    mesh(new THREE.OctahedronGeometry(0.39, 0), dark, 0, 0, -0.16).scale.set(0.9, 1.2, 0.35);
  } else if (spec.shape === 'chip') {
    mesh(new THREE.BoxGeometry(0.65, 0.65, 0.22), dark);
    mesh(new THREE.BoxGeometry(0.36, 0.36, 0.28));
    for (const x of [-0.4, 0.4]) for (const y of [-0.23, 0, 0.23]) mesh(new THREE.BoxGeometry(0.18, 0.065, 0.12), material, x, y);
  } else if (spec.shape === 'ammo') {
    for (const x of [-0.26, 0, 0.26]) {
      mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.58, 8), material, x);
      mesh(new THREE.ConeGeometry(0.09, 0.2, 8), material, x, 0.39);
    }
    mesh(new THREE.BoxGeometry(0.87, 0.15, 0.3), dark, 0, -0.25);
  } else if (spec.shape === 'drone') {
    mesh(new THREE.BoxGeometry(.77,.37,.57),dark);
    mesh(new THREE.BoxGeometry(.72,.055,.54),material,0,.19,0);
    mesh(new THREE.BoxGeometry(.29,.115,.038),material,0,.025,-.295);
    for(const x of [-.29,.29]) mesh(new THREE.BoxGeometry(.084,.395,.59),dark,x,0,0);
    mesh(new THREE.CylinderGeometry(.07,.082,.064,10),dark,.25,.249,.12);
    mesh(new THREE.CylinderGeometry(.018,.027,.39,8),dark,.285,.452,.12).rotation.z=-.17;
    mesh(new THREE.CylinderGeometry(.031,.031,.029,8),material,.318,.646,.12);
  } else if (spec.shape === 'cryo') {
    mesh(new THREE.IcosahedronGeometry(0.46, 0)).scale.y = 1.35;
    for (const y of [-0.48, 0.48]) mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10), dark, 0, y);
  } else {
    mesh(new THREE.BoxGeometry(0.88, 0.62, 0.62), dark);
    mesh(new THREE.BoxGeometry(0.16, 0.7, 0.68));
    mesh(new THREE.BoxGeometry(0.95, 0.14, 0.68));
  }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.035, 6, 28), new THREE.MeshBasicMaterial({ color: spec.color }));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.16;
  const label = createCrateLabelTexture(spec.name, spec.color);
  label.userData.levelOwned = true;
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.44), new THREE.MeshBasicMaterial({ map: label, transparent: true }));
  badge.rotation.y = Math.PI;
  badge.position.y = 1.85;
  group.add(createContactShadow(0.65), core, halo, badge);
  return { material, core, halo };
}

export { buildSupportItem };
