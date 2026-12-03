import { THREE } from '../engine/three.js';

function createWakeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const fade = ctx.createLinearGradient(0, 0, 0, 128);
  fade.addColorStop(0, 'rgba(218,244,235,0.7)');
  fade.addColorStop(0.5, 'rgba(218,244,235,0.3)');
  fade.addColorStop(1, 'rgba(218,244,235,0)');
  ctx.strokeStyle = fade;
  for (let index = 0; index < 5; index++) {
    ctx.lineWidth = 2.0 + index * 0.6;
    ctx.beginPath();
    ctx.moveTo(64, index * 9);
    ctx.lineTo(8 + index * 4, 128);
    ctx.moveTo(64, index * 9);
    ctx.lineTo(120 - index * 4, 128);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.userData.levelOwned = true;
  return texture;
}

function createBoat(type, wakeTexture) {
  const group = new THREE.Group();
  group.name = type === 'cargo' ? '货运驳船' : type === 'ferry' ? '通勤渡轮' : '港口拖船';
  const length = type === 'cargo' ? 13 : type === 'ferry' ? 9 : 6.4;
  const width = type === 'cargo' ? 3.8 : 2.8;
  const hull = new THREE.Shape();
  hull.moveTo(-width / 2, -length / 2);
  hull.lineTo(width / 2, -length / 2);
  hull.lineTo(width / 2, length / 2 - 1.7);
  hull.lineTo(0, length / 2);
  hull.lineTo(-width / 2, length / 2 - 1.7);
  hull.closePath();
  const geometry = new THREE.ExtrudeGeometry(hull, { depth: 0.85, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.12, bevelThickness: 0.12 });
  geometry.rotateX(Math.PI / 2);
  const dark = new THREE.MeshStandardMaterial({ color: type === 'ferry' ? '#A8BDB5' : type === 'tug' ? '#A34833' : '#344B50', roughness: 0.64, metalness: 0.2, envMapIntensity: 0.25 });
  const pale = new THREE.MeshStandardMaterial({ color: '#BBC8C1', roughness: 0.68, envMapIntensity: 0.25 });
  const glass = new THREE.MeshStandardMaterial({ color: '#29424D', roughness: 0.18, metalness: 0.25, envMapIntensity: 0.4 });
  for (const material of [dark, pale, glass]) material.color.convertSRGBToLinear();
  const body = new THREE.Mesh(geometry, dark);
  body.position.y = 0.5;
  group.add(body);
  function box(w, h, d, x, y, z, material) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    part.position.set(x, y, z);
    group.add(part);
    return part;
  }
  box(width * 0.9, 0.2, length * 0.7, 0, 0.6, -0.3, pale);
  const cabinZ = type === 'cargo' ? -length * 0.3 : 0;
  box(width * 0.68, 1.25, type === 'ferry' ? 5.2 : 2.5, 0, 1.22, cabinZ, pale);
  box(width * 0.7, 0.42, type === 'ferry' ? 5.25 : 2.55, 0, 1.5, cabinZ, glass);
  box(width * 0.82, 0.16, type === 'ferry' ? 5.5 : 2.8, 0, 1.95, cabinZ, pale);
  box(0.12, 1.6, 0.12, 0, 2.7, cabinZ, dark);
  if (type === 'cargo') {
    for (let index = 0; index < 3; index++) {
      const material = new THREE.MeshStandardMaterial({ color: ['#97664C', '#557E7A', '#A58D60'][index], roughness: 0.75, envMapIntensity: 0.25 });
      material.color.convertSRGBToLinear();
      box(width * 0.8, 1.35, 2.1, 0, 1.35, 0.2 + index * 2.3, material);
    }
  }
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(width * 3.2, 17), new THREE.MeshBasicMaterial({ map: wakeTexture, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(0, 0.01, -length / 2 - 6.2);
  group.add(wake);
  return { group, wake, length };
}

export { createBoat, createWakeTexture };
