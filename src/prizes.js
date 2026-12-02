// 절차적으로 만드는 봉제 인형들. 각 인형은 몸통(반지름 r) + 머리(0.72r) 구조.
import * as THREE from 'three';

const sphereGeo = new THREE.SphereGeometry(1, 24, 18);
const coneGeo = new THREE.ConeGeometry(1, 1, 16);
const capsuleGeo = new THREE.CapsuleGeometry(1, 2.6, 6, 12);

const matCache = new Map();
function plush(color) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }));
  }
  return matCache.get(color);
}
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x15121c, roughness: 0.25 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.25, metalness: 0.85, emissive: 0x4a3200 });

function part(parent, geo, mat, x, y, z, sx, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// 몸통·머리·눈·팔다리 공통 뼈대
function base(r, bodyColor, bellyColor) {
  const g = new THREE.Group();
  const body = plush(bodyColor);
  const hy = 1.05 * r, hr = 0.72 * r;
  part(g, sphereGeo, body, 0, 0, 0, r, r * 0.95, r);
  part(g, sphereGeo, plush(bellyColor), 0, -0.02 * r, 0.42 * r, r * 0.68, r * 0.7, r * 0.62);
  part(g, sphereGeo, body, 0, hy, 0, hr);
  for (const s of [-1, 1]) {
    part(g, sphereGeo, eyeMat, s * 0.27 * r, hy + 0.1 * r, 0.63 * r, 0.085 * r);
    part(g, sphereGeo, body, s * 0.92 * r, 0.25 * r, 0.15 * r, 0.3 * r, 0.42 * r, 0.3 * r).rotation.z = s * 0.6;
    part(g, sphereGeo, body, s * 0.45 * r, -0.85 * r, 0.3 * r, 0.34 * r, 0.28 * r, 0.42 * r);
  }
  return { g, hy, hr, body };
}

const builders = {
  bear(r, c) {
    const { g, hy, body } = base(r, c, 0xf3dcb8);
    for (const s of [-1, 1]) {
      part(g, sphereGeo, body, s * 0.52 * r, hy + 0.55 * r, 0, 0.24 * r, 0.24 * r, 0.14 * r);
      part(g, sphereGeo, plush(0xf3dcb8), s * 0.52 * r, hy + 0.55 * r, 0.06 * r, 0.13 * r, 0.13 * r, 0.1 * r);
    }
    part(g, sphereGeo, plush(0xf3dcb8), 0, hy - 0.14 * r, 0.6 * r, 0.26 * r, 0.2 * r, 0.2 * r);
    part(g, sphereGeo, eyeMat, 0, hy - 0.08 * r, 0.8 * r, 0.075 * r, 0.055 * r, 0.05 * r);
    return g;
  },
  bunny(r, c) {
    const { g, hy, body } = base(r, c, 0xffffff);
    for (const s of [-1, 1]) {
      const ear = part(g, capsuleGeo, body, s * 0.3 * r, hy + 1.0 * r, -0.05 * r, 0.13 * r, 0.2 * r, 0.09 * r);
      ear.rotation.z = -s * 0.22;
      const inner = part(g, capsuleGeo, plush(0xffa6c9), s * 0.3 * r, hy + 1.0 * r, 0.02 * r, 0.07 * r, 0.16 * r, 0.06 * r);
      inner.rotation.z = -s * 0.22;
    }
    part(g, sphereGeo, plush(0xff8fb8), 0, hy - 0.08 * r, 0.7 * r, 0.07 * r, 0.055 * r, 0.05 * r);
    part(g, sphereGeo, plush(0xffffff), 0, -0.3 * r, -0.92 * r, 0.24 * r);
    return g;
  },
  cat(r, c) {
    const { g, hy, body } = base(r, c, 0xfff3e0);
    for (const s of [-1, 1]) {
      const ear = part(g, coneGeo, body, s * 0.42 * r, hy + 0.62 * r, 0, 0.24 * r, 0.42 * r, 0.16 * r);
      ear.rotation.z = -s * 0.35;
      // 수염
      const w = part(g, capsuleGeo, plush(0xffffff), s * 0.5 * r, hy - 0.12 * r, 0.55 * r, 0.012 * r, 0.09 * r, 0.012 * r);
      w.rotation.z = Math.PI / 2 + s * 0.15;
    }
    part(g, sphereGeo, plush(0xff8fb8), 0, hy - 0.08 * r, 0.71 * r, 0.06 * r, 0.045 * r, 0.04 * r);
    const tail = part(g, capsuleGeo, body, 0.35 * r, -0.2 * r, -0.95 * r, 0.09 * r, 0.14 * r, 0.09 * r);
    tail.rotation.x = -0.9;
    return g;
  },
  duck(r, c) {
    const { g, hy } = base(r, c, 0xfff6c4);
    part(g, sphereGeo, plush(0xff8a1f), 0, hy - 0.1 * r, 0.72 * r, 0.24 * r, 0.09 * r, 0.22 * r);
    part(g, sphereGeo, plush(c), 0, hy + 0.72 * r, -0.05 * r, 0.12 * r, 0.16 * r, 0.12 * r);
    return g;
  },
  penguin(r, c) {
    const { g, hy } = base(r, c, 0xffffff);
    part(g, sphereGeo, plush(0xffffff), 0, hy - 0.02 * r, 0.3 * r, 0.56 * r, 0.56 * r, 0.5 * r);
    const beak = part(g, coneGeo, plush(0xffa21f), 0, hy - 0.1 * r, 0.8 * r, 0.1 * r, 0.24 * r, 0.1 * r);
    beak.rotation.x = Math.PI / 2;
    return g;
  },
  frog(r, c) {
    const { g, hy } = base(r, c, 0xe6ffb0);
    for (const s of [-1, 1]) {
      part(g, sphereGeo, plush(c), s * 0.38 * r, hy + 0.6 * r, 0.25 * r, 0.24 * r);
      part(g, sphereGeo, plush(0xffffff), s * 0.38 * r, hy + 0.63 * r, 0.36 * r, 0.17 * r);
      part(g, sphereGeo, eyeMat, s * 0.38 * r, hy + 0.65 * r, 0.5 * r, 0.085 * r);
    }
    const mouth = part(g, capsuleGeo, plush(0x2d6b1e), 0, hy - 0.2 * r, 0.64 * r, 0.02 * r, 0.1 * r, 0.02 * r);
    mouth.rotation.z = Math.PI / 2;
    return g;
  },
  capsule(r) {
    const g = new THREE.Group();
    part(g, sphereGeo, goldMat, 0, 0, 0, r);
    const band = part(g, sphereGeo, plush(0xffffff), 0, 0, 0, r * 1.02, r * 0.12, r * 1.02);
    band.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const star = part(g, sphereGeo, new THREE.MeshStandardMaterial({ color: 0xff4f9e, emissive: 0xff4f9e, emissiveIntensity: 0.5 }), 0, 0, r * 0.93, r * 0.28, r * 0.28, r * 0.08);
    star.castShadow = false;
    return g;
  },
};

export const PRIZE_TYPES = [
  { id: 'bear', name: '곰돌이', emoji: '🧸', points: 100, weight: 5, r: [0.23, 0.27], colors: [0x9a6a3c, 0xc98f58, 0xf2b8c6, 0x8fb7e8] },
  { id: 'bunny', name: '토끼', emoji: '🐰', points: 120, weight: 4, r: [0.21, 0.25], colors: [0xfdf6f0, 0xffc4dc, 0xcdb9ff] },
  { id: 'cat', name: '고양이', emoji: '🐱', points: 120, weight: 4, r: [0.22, 0.25], colors: [0xf59a3c, 0x8a8f9c, 0x3b3a45, 0xfff1dc] },
  { id: 'duck', name: '오리', emoji: '🐥', points: 100, weight: 4, r: [0.21, 0.24], colors: [0xffd83a] },
  { id: 'penguin', name: '펭귄', emoji: '🐧', points: 150, weight: 3, r: [0.23, 0.27], colors: [0x232a45, 0x35508a] },
  { id: 'frog', name: '개구리', emoji: '🐸', points: 150, weight: 3, r: [0.22, 0.25], colors: [0x62c24a, 0x3fae8a] },
  { id: 'capsule', name: '황금 캡슐', emoji: '🌟', points: 500, weight: 1.2, r: [0.17, 0.19], colors: [0xffc928], single: true, bonusCoins: 2 },
];

const totalWeight = PRIZE_TYPES.reduce((s, t) => s + t.weight, 0);

export function randomPrizeType() {
  let w = Math.random() * totalWeight;
  for (const t of PRIZE_TYPES) { w -= t.weight; if (w <= 0) return t; }
  return PRIZE_TYPES[0];
}

export function buildPrizeMesh(type, r) {
  const color = type.colors[Math.floor(Math.random() * type.colors.length)];
  return builders[type.id](r, color);
}
