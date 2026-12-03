import { THREE } from '../engine/three.js';
import { cabin, mast, lifering, fenders, winch, bollards, container } from './vessel-details.js';

function cargo(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,4.2,2.3,4.2,y,-7.6);
  cabin(b,m,3.8,1.8,3.0,y + 2.5,-7.7);
  mast(b,m,y + 4.5,-7.9,3.0);
  for (let row = 0; row < 3; row++) for (const side of [-1,1]) {
    container(b, [m.orange,m.blue,m.sand][(row + (side + 1) / 2) % 3], m.trim, side * 1.08, y + 0.12, -2.7 + row * 3.25, 1.95, 3.0);
  }
  b.cylinder(0.16, 2.8, [2.1,y + 1.4,6.7], m.orange);
  b.line([2.1,y + 2.8,6.7], [0.2,y + 4.5,3.4], 0.14, m.orange);
  b.line([0.2,y + 4.5,3.4], [0.2,y + 2.2,3.4], 0.025, m.rope);
  b.ring(0.16,0.035,[0.2,y + 2.1,3.4],m.rail);
  lifering(b,m,-2.2,y + 1.3,-7.6); lifering(b,m,2.2,y + 1.3,-7.6);
}

function tug(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,2.65,1.4,3.1,y,0.2);
  cabin(b,m,2.4,1.2,2.1,y + 1.6,0.5);
  b.cylinder(0.32,1.8,[0.65,y + 2.0,-1.2],m.orange);
  b.cylinder(0.34,0.18,[0.65,y + 2.97,-1.2],m.rubber);
  mast(b,m,y + 3.0,0.25,2.8);
  winch(b,m,y + 0.15,-3.0,1.1);
  fenders(b,m,s,5);
  lifering(b,m,1.4,y + 1.2,0); lifering(b,m,-1.4,y + 1.2,0);
}

function ferry(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,4.1,1.8,10.5,y,0);
  cabin(b,m,3.6,1.65,8.8,y + 2.05,0.5);
  b.box(3.9,0.15,10.0,[0,y + 4.0,0.2],m.blue,[0,0,0],true);
  mast(b,m,y + 4.15,1.8,2.3);
  for (const side of [-1,1]) for (const z of [-3.6,0,3.6]) lifering(b,m,side * 2.15,y + 1.0,z);
  for (const side of [-1,1]) b.box(1.1,0.4,2.8,[side * 1.1,y + 0.3,-6.8],m.wood);
}

function fishing(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,3.0,1.7,3.0,y,2.2);
  mast(b,m,y + 1.95,2.2,3.4);
  for (const side of [-1,1]) {
    b.line([side * 1.8,y,-3.5],[side * 1.8,y + 4.3,-3.5],0.09,m.orange);
    b.line([side * 1.8,y + 4.3,-3.5],[side * 3.7,y + 2.5,-1.2],0.065,m.rail);
    b.line([side * 3.7,y + 2.5,-1.2],[side * 1.3,y + 0.3,-4.4],0.018,m.rope);
  }
  b.line([-1.8,y + 4.3,-3.5],[1.8,y + 4.3,-3.5],0.09,m.orange);
  winch(b,m,y + 0.2,-2.5,1.2);
  for (let i = 0; i < 4; i++) b.box(0.7,0.5,0.8,[(i % 2 ? 1 : -1) * 0.9,y + 0.27,-4.4 + Math.floor(i / 2)],m.blue);
  fenders(b,m,s,4);
}

function rescue(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,2.9,1.65,4.1,y,-0.3);
  b.box(2.5,0.3,0.5,[0,y + 2.0,0.6],m.blue,[0,0,0],true);
  b.sphere(0.14,[-0.85,y + 2.3,0.6],m.beacon);
  b.sphere(0.14,[0.85,y + 2.3,0.6],m.beacon);
  mast(b,m,y + 1.95,-1.0,2.6);
  for (const side of [-1,1]) {
    b.cylinder(0.22,7.0,[side * 1.85,y + 0.2,-0.3],m.rubber,[Math.PI / 2,0,0]);
    lifering(b,m,side * 1.55,y + 0.8,-0.5);
  }
  b.box(2.2,0.25,2.3,[0,y + 0.2,-3.9],m.wood);
}

function sailCloth(b, material, vertices, bulge) {
  const [a, endB, endC] = vertices.map(p => new THREE.Vector3(...p));
  const p = [], uv = [], idx = [], n = 12;
  for (let row = 0; row <= n; row++) for (let col = 0; col <= n; col++) {
    const u = col / n, v = row / n;
    const point = a.clone().lerp(endB,u).lerp(endC,v);
    point.x += Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * bulge;
    p.push(point.x,point.y,point.z); uv.push(u,v);
    if (row < n && col < n) { const x = row * (n + 1) + col; idx.push(x,x + n + 1,x + 1,x + 1,x + n + 1,x + n + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals(); b.add(g,material);
}

function sail(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,2.6,0.85,4.5,y,-0.6);
  b.cylinder(0.075,11.8,[0,y + 5.9,0.5],m.rail,[0,0,0],12);
  b.line([0,y + 2.0,0.5],[0.3,y + 2.1,-5.0],0.06,m.rail);
  sailCloth(b,m.cloth,[[0,y + 11.5,0.5],[0,y + 2.1,0.5],[0.3,y + 2.1,-5.0]],0.65);
  sailCloth(b,m.cloth,[[0,y + 10.0,0.5],[0.1,y + 1.0,5.9],[0,y + 1.0,0.5]],0.45);
  for (const z of [-6.0,6.1]) b.line([0,y + 11.6,0.5],[0,y + 0.4,z],0.014,m.rope);
  for (const side of [-1,1]) b.line([0,y + 10.4,0.5],[side * 1.65,y + 0.25,-0.5],0.014,m.rope);
  for (const side of [-1,1]) b.box(0.45,0.2,2.8,[side * 1.1,y + 0.45,-4.7],m.wood);
}

function tanker(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,4.5,2.2,4.0,y,-8.5);
  cabin(b,m,3.8,1.6,2.8,y + 2.4,-8.7);
  mast(b,m,y + 4.2,-8.8,2.4);
  for (let i = 0; i < 3; i++) {
    const z = -3.0 + i * 3.6;
    b.cylinder(1.6,3.1,[0,y + 1.45,z],m.silver,[Math.PI / 2,0,0],24);
    b.cylinder(0.16,0.38,[0,y + 3.25,z],m.orange);
  }
  for (const side of [-1,1]) {
    b.line([side * 2.15,y + 0.5,-5.0],[side * 2.15,y + 0.5,7.8],0.09,m.rail);
    b.box(0.5,0.08,14,[side * 2.5,y + 0.18,0.8],m.silver);
  }
}

function yacht(b, s, m) {
  const y = s.freeboard;
  cabin(b,m,3.55,1.6,7.7,y,-0.7);
  cabin(b,m,2.8,1.2,4.7,y + 1.8,-1.0);
  b.box(3.2,0.18,6.4,[0,y + 3.2,-1.0],m.ivory,[0,0,0],true);
  mast(b,m,y + 3.4,-1.4,1.8);
  for (const side of [-1,1]) b.box(0.95,0.25,2.7,[side * 0.65,y + 0.4,4.5],m.ivory,[0,0,0],true);
  b.box(3.1,0.18,1.8,[0,y + 0.1,-6.6],m.wood,[0,0,0],true);
  b.ring(0.55,0.06,[0,y + 3.6,-1.2],m.ivory,[Math.PI / 2,0,0]);
}

const DESIGNS = { cargo, tug, ferry, fishing, rescue, sail, tanker, yacht };
export { DESIGNS, bollards };
