// 절차적으로 만드는 경품들: 동물 인형(몸통 r + 머리 0.72r)과 여러 모양의 쿠션·소품.
// 각 종류는 보이는 모델과, 물리 엔진에 넣을 충돌 모양(구·상자 조합)을 함께 정의한다.
import * as THREE from 'three';

const sphereGeo = new THREE.SphereGeometry(1, 16, 12);
const sphereLo = new THREE.SphereGeometry(1, 9, 6);    // 눈·귀 같은 작은 부품용
const coneGeo = new THREE.ConeGeometry(1, 1, 10);
const capsuleGeo = new THREE.CapsuleGeometry(1, 2.6, 3, 8);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

const matCache = new Map();
function plush(color) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }));
  }
  return matCache.get(color);
}
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x15121c, roughness: 0.25 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.25, metalness: 0.85, emissive: 0x4a3200 });
const shiny = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.2, ...extra });

function part(parent, geo, mat, x, y, z, sx, sy = sx, sz = sx) {
  const small = geo === sphereGeo && Math.max(sx, sy, sz) < 0.09;
  const m = new THREE.Mesh(small ? sphereLo : geo, mat);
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
};

// ── 동물 인형 외의 모양들 ──
const lighten = (c, k = 0.35) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();

Object.assign(builders, {
  // 애벌레: 공 다섯 개가 이어진 긴 모양
  caterpillar(r, c) {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const head = i === 4;
      part(g, sphereGeo, plush(i % 2 ? lighten(c) : c), (i - 2) * 1.45 * r, 0, 0, head ? 1.25 * r : r);
    }
    const hx = 2 * 1.45 * r;
    for (const s of [-1, 1]) {
      part(g, sphereGeo, eyeMat, hx + 1.0 * r, 0.3 * r, s * 0.5 * r, 0.16 * r);
      const a = part(g, capsuleGeo, plush(c), hx + 0.2 * r, 1.45 * r, s * 0.45 * r, 0.06 * r, 0.14 * r, 0.06 * r);
      a.rotation.x = s * 0.3;
      part(g, sphereGeo, plush(0xffd84a), hx + 0.2 * r, 1.8 * r, s * 0.6 * r, 0.14 * r);
    }
    return g;
  },
  // 선물 상자
  gift(r, c) {
    const g = new THREE.Group();
    const ribbon = plush(0xffe14a);
    part(g, boxGeo, plush(c), 0, 0, 0, 2 * r, 1.6 * r, 2 * r);
    part(g, boxGeo, ribbon, 0, 0, 0, 0.36 * r, 1.63 * r, 2.03 * r);
    part(g, boxGeo, ribbon, 0, 0, 0, 2.03 * r, 1.63 * r, 0.36 * r);
    for (const s of [-1, 1]) part(g, sphereGeo, ribbon, s * 0.28 * r, 0.95 * r, 0, 0.3 * r, 0.2 * r, 0.2 * r);
    return g;
  },
  // 도넛 쿠션: 가운데가 뚫려 있어 집게 발이 걸리기도 한다
  donut(r, c) {
    const g = new THREE.Group();
    const t = 0.42 * r;
    const dough = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 20), plush(0xe2a55c));
    dough.rotation.x = Math.PI / 2;
    dough.castShadow = true;
    const icing = new THREE.Mesh(new THREE.TorusGeometry(r, t * 0.86, 8, 20), plush(c));
    icing.rotation.x = Math.PI / 2;
    icing.position.y = t * 0.34;
    icing.scale.set(1, 1, 0.7);
    g.add(dough, icing);
    const cols = [0xffffff, 0xffe14a, 0x6fd8ff, 0xff6f9f, 0x8fe07a];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3, rr = r * (0.85 + Math.random() * 0.3);
      const sp = part(g, capsuleGeo, plush(cols[i % 5]), Math.cos(a) * rr, t * 0.93, Math.sin(a) * rr, 0.035 * r, 0.035 * r, 0.035 * r);
      sp.rotation.set(Math.PI / 2, 0, Math.random() * 3);
    }
    return g;
  },
  // 별 쿠션: 납작한 모양
  star(r, c) {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? 0.52 * r : r, a = (k / 10) * Math.PI * 2 + Math.PI / 2;
      shape[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const d = 0.22 * r;
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.1 * r, bevelThickness: 0.1 * r, bevelSegments: 3 });
    geo.translate(0, 0, -d / 2);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, plush(c));
    m.castShadow = true;
    g.add(m);
    for (const s of [-1, 1]) {
      part(g, sphereGeo, eyeMat, s * 0.2 * r, 0.2 * r, 0.02 * r, 0.07 * r, 0.03 * r, 0.07 * r);
      part(g, sphereGeo, plush(0xff8fb8), s * 0.36 * r, 0.2 * r, 0.14 * r, 0.08 * r, 0.02 * r, 0.06 * r);
    }
    return g;
  },
  // 두부 인형: 네모난 모양
  tofu(r, c) {
    const g = new THREE.Group();
    part(g, boxGeo, plush(c), 0, 0, 0, 2 * r, 2 * r, 2 * r);
    for (const s of [-1, 1]) {
      part(g, sphereGeo, eyeMat, s * 0.4 * r, 0.15 * r, r, 0.12 * r, 0.12 * r, 0.05 * r);
      part(g, sphereGeo, plush(0xff9fbf), s * 0.62 * r, -0.15 * r, r, 0.16 * r, 0.1 * r, 0.03 * r);
      part(g, sphereGeo, plush(c), s * 0.5 * r, -1.02 * r, 0.2 * r, 0.26 * r, 0.16 * r, 0.32 * r);
      part(g, sphereGeo, plush(c), s * 1.05 * r, 0, 0, 0.16 * r, 0.3 * r, 0.22 * r);
    }
    const mouth = part(g, capsuleGeo, eyeMat, 0, -0.12 * r, r, 0.03 * r, 0.05 * r, 0.02 * r);
    mouth.rotation.z = Math.PI / 2;
    return g;
  },
  // 당근: 한쪽이 가는 긴 모양
  carrot(r, c) {
    const g = new THREE.Group();
    const body = part(g, coneGeo, plush(c), 0, -0.3 * r, 0, r, 3.6 * r, r);
    body.rotation.z = Math.PI;
    part(g, sphereGeo, plush(c), 0, 1.5 * r, 0, r, 0.55 * r, r);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leaf = part(g, capsuleGeo, plush(0x4fae4a), Math.cos(a) * 0.3 * r, 2.3 * r, Math.sin(a) * 0.3 * r, 0.16 * r, 0.22 * r, 0.1 * r);
      leaf.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
    }
    for (const s of [-1, 1]) part(g, sphereGeo, eyeMat, s * 0.3 * r, 0.9 * r, 0.82 * r, 0.1 * r);
    return g;
  },
});

// ── 캡슐과 그 내용물 ──
// 캡슐은 위쪽이 투명해서 안의 내용물이 비쳐 보이고, 뽑으면 열어서 꺼낸다.
export const CONTENTS = [
  { id: 'sticker', name: '별 스티커', emoji: '⭐', points: 100, weight: 30, rarity: '흔함' },
  { id: 'keyring', name: '하트 열쇠고리', emoji: '🔑', points: 200, weight: 25, rarity: '흔함' },
  { id: 'robot', name: '미니 로봇', emoji: '🤖', points: 300, weight: 20, rarity: '희귀' },
  { id: 'ring', name: '보석 반지', emoji: '💍', points: 500, weight: 13, rarity: '희귀' },
  { id: 'diamond', name: '다이아몬드', emoji: '💎', points: 800, weight: 8, rarity: '초희귀' },
  { id: 'crown', name: '황금 왕관', emoji: '👑', points: 1500, weight: 4, rarity: '전설' },
];
const CAPSULE_COLORS = [0xff5f8f, 0x4fa8ff, 0x52c96a, 0xffb52e, 0x9b6bff];

const octaGeo = new THREE.OctahedronGeometry(1);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 20);
const hemiTop = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const hemiBottom = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const torus = (R, t) => new THREE.TorusGeometry(R, t, 8, 20);

// 내용물 모델. s는 대략적인 반지름.
const contentBuilders = {
  sticker(s) {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const rr = (k % 2 ? 0.48 : 1) * s, a = (k / 10) * Math.PI * 2 + Math.PI / 2;
      shape[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12 * s, bevelEnabled: true, bevelSize: 0.05 * s, bevelThickness: 0.05 * s, bevelSegments: 2 });
    geo.translate(0, 0, -0.06 * s);
    g.add(new THREE.Mesh(geo, shiny(0xffd83a, { emissive: 0x5a4300 })));
    for (const x of [-1, 1]) part(g, sphereGeo, eyeMat, x * 0.2 * s, 0.08 * s, 0.14 * s, 0.07 * s);
    return g;
  },
  keyring(s) {
    const g = new THREE.Group();
    const metal = shiny(0xd8dde8, { metalness: 0.9, roughness: 0.2 });
    const ring = new THREE.Mesh(torus(0.38 * s, 0.05 * s), metal);
    ring.position.y = 0.55 * s;
    g.add(ring);
    part(g, cylGeo, metal, 0, 0.12 * s, 0, 0.03 * s, 0.3 * s, 0.03 * s);
    const heart = shiny(0xff4f7f, { emissive: 0x4a0018 });
    for (const x of [-1, 1]) part(g, sphereGeo, heart, x * 0.2 * s, -0.25 * s, 0, 0.27 * s, 0.27 * s, 0.18 * s);
    const tip = part(g, coneGeo, heart, 0, -0.55 * s, 0, 0.4 * s, 0.5 * s, 0.17 * s);
    tip.rotation.z = Math.PI;
    return g;
  },
  robot(s) {
    const g = new THREE.Group();
    const steel = shiny(0x8fa8c8, { metalness: 0.6 }), dark = shiny(0x3a4a66);
    part(g, boxGeo, steel, 0, -0.2 * s, 0, 0.9 * s, 0.8 * s, 0.6 * s);
    part(g, boxGeo, steel, 0, 0.55 * s, 0, 0.7 * s, 0.55 * s, 0.55 * s);
    const glow = new THREE.MeshBasicMaterial({ color: 0x6ff0ff });
    for (const x of [-1, 1]) {
      part(g, sphereGeo, glow, x * 0.17 * s, 0.58 * s, 0.28 * s, 0.09 * s);
      part(g, boxGeo, dark, x * 0.6 * s, -0.15 * s, 0, 0.2 * s, 0.6 * s, 0.25 * s);
      part(g, boxGeo, dark, x * 0.24 * s, -0.8 * s, 0, 0.28 * s, 0.4 * s, 0.35 * s);
    }
    part(g, cylGeo, dark, 0, 0.95 * s, 0, 0.03 * s, 0.25 * s, 0.03 * s);
    part(g, sphereGeo, new THREE.MeshBasicMaterial({ color: 0xff5f5f }), 0, 1.1 * s, 0, 0.09 * s);
    part(g, boxGeo, new THREE.MeshBasicMaterial({ color: 0xffd84a }), 0, -0.15 * s, 0.31 * s, 0.4 * s, 0.25 * s, 0.02 * s);
    return g;
  },
  ring(s) {
    const g = new THREE.Group();
    const band = new THREE.Mesh(torus(0.55 * s, 0.1 * s), goldMat);
    band.position.y = -0.2 * s;
    g.add(band);
    part(g, cylGeo, goldMat, 0, 0.4 * s, 0, 0.2 * s, 0.12 * s, 0.2 * s);
    part(g, octaGeo, shiny(0xff5fb8, { emissive: 0x7a1050, roughness: 0.05, metalness: 0.4 }), 0, 0.68 * s, 0, 0.3 * s);
    return g;
  },
  diamond(s) {
    const g = new THREE.Group();
    const gem = new THREE.MeshStandardMaterial({ color: 0x9ff4ff, emissive: 0x1f7a9a, roughness: 0.02, metalness: 0.6, flatShading: true });
    const top = part(g, coneGeo, gem, 0, 0.42 * s, 0, 0.85 * s, 0.4 * s, 0.85 * s);
    top.geometry = new THREE.CylinderGeometry(0.55, 1, 1, 8);
    const bottom = part(g, coneGeo, gem, 0, -0.28 * s, 0, 0.85 * s, 1.0 * s, 0.85 * s);
    bottom.geometry = new THREE.ConeGeometry(1, 1, 8);
    bottom.rotation.z = Math.PI;
    return g;
  },
  crown(s) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7 * s, 0.62 * s, 0.6 * s, 24, 1, true), goldMat);
    base.material.side = THREE.DoubleSide;
    base.position.y = -0.2 * s;
    g.add(base);
    const gems = [0xff4f7f, 0x4fa8ff, 0x52c96a, 0xff4f7f, 0x4fa8ff, 0x52c96a];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      part(g, coneGeo, goldMat, Math.cos(a) * 0.66 * s, 0.35 * s, Math.sin(a) * 0.66 * s, 0.17 * s, 0.55 * s, 0.17 * s);
      part(g, sphereGeo, shiny(0xffffff, { emissive: 0x888888 }), Math.cos(a) * 0.66 * s, 0.66 * s, Math.sin(a) * 0.66 * s, 0.08 * s);
      part(g, octaGeo, shiny(gems[i], { emissive: gems[i], emissiveIntensity: 0.4, roughness: 0.1 }), Math.cos(a + 0.52) * 0.69 * s, -0.2 * s, Math.sin(a + 0.52) * 0.69 * s, 0.1 * s);
    }
    return g;
  },
};

// 캡슐 모델. userData에 위·아래 반쪽과 내용물을 담아 두어 개봉 연출에서 따로 움직인다.
export function buildCapsule(r, color, contentId) {
  const g = new THREE.Group();
  const bottom = new THREE.Mesh(hemiBottom, shiny(color, { side: THREE.DoubleSide }));
  const top = new THREE.Mesh(hemiTop, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }));
  const band = new THREE.Mesh(torus(1, 0.045), shiny(0xffffff));
  band.rotation.x = Math.PI / 2;
  for (const m of [bottom, top, band]) m.scale.setScalar(r);
  bottom.castShadow = true;
  const content = contentBuilders[contentId](r * 0.5);
  content.traverse((o) => { o.castShadow = false; });
  g.add(bottom, band, content, top);
  g.userData = { top, bottom, band, content };
  return g;
}

Object.assign(builders, {
  capsule(r, c, extra) { return buildCapsule(r, c, extra.content.id); },
});

// ── 성능: 부품 합치기 ──
// 경품 하나는 부품이 15개 안팎이라 그대로 두면 그리기 호출이 수백 번이 된다.
// 불투명한 부품을 꼭짓점 색을 가진 메시 하나로 합쳐 경품당 한 번만 그리게 한다.
const bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
const _c = new THREE.Color();

export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const pos = [], nor = [], col = [], idx = [];
  const keep = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material.transparent) { keep.push(o); return; }
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const base = pos.length / 3, p = g.attributes.position, n = g.attributes.normal;
    _c.copy(o.material.color);
    if (o.material.emissive) _c.lerp(o.material.emissive, 0.25);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(_c.r, _c.g, _c.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
    g.dispose();
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  const out = new THREE.Group();
  const mesh = new THREE.Mesh(geo, bakedMat);
  mesh.castShadow = true;
  out.add(mesh);
  for (const o of keep) {           // 투명한 부품(캡슐 뚜껑)은 그대로 둔다
    o.matrix.multiplyMatrices(inv, o.matrixWorld).decompose(o.position, o.quaternion, o.scale);
    out.add(o);
  }
  return out;
}

// ── 충돌 모양 (구·상자 조합) ──
const sph = (r, x = 0, y = 0, z = 0) => ({ kind: 'sphere', r, pos: [x, y, z] });
const dollShapes = (r) => [sph(r), sph(0.72 * r, 0, 1.05 * r, 0)];

const doll = (id, name, emoji, points, colors) => ({
  id, name, emoji, points, colors, weight: 3, r: 0.24, mass: 0.25,
  shapes: dollShapes, grip: (r) => [0, 0.35 * r, 0], gripR: (r) => r,
});

export const PRIZE_TYPES = [
  doll('bear', '곰돌이', '🧸', 100, [0x9a6a3c, 0xc98f58, 0xf2b8c6, 0x8fb7e8]),
  doll('bunny', '토끼', '🐰', 120, [0xfdf6f0, 0xffc4dc, 0xcdb9ff]),
  doll('cat', '고양이', '🐱', 120, [0xf59a3c, 0x8a8f9c, 0x3b3a45, 0xfff1dc]),
  doll('duck', '오리', '🐥', 100, [0xffd83a]),
  doll('penguin', '펭귄', '🐧', 150, [0x232a45, 0x35508a]),
  doll('frog', '개구리', '🐸', 150, [0x62c24a, 0x3fae8a]),
  {
    id: 'caterpillar', name: '애벌레', emoji: '🐛', points: 200, weight: 2.5, r: 0.12, mass: 0.22,
    colors: [0x7bd45a, 0xff9f4a, 0x6fb8ff, 0xd88cff],
    shapes: (r) => [0, 1, 2, 3, 4].map((i) => sph(i === 4 ? 1.25 * r : r, (i - 2) * 1.45 * r)),
    grip: () => [0, 0, 0], gripR: (r) => 1.4 * r,
  },
  {
    id: 'gift', name: '선물 상자', emoji: '🎁', points: 180, weight: 2, r: 0.19, mass: 0.28,
    colors: [0xe8344e, 0x3a8fe8, 0x39b86a, 0x9b5be8],
    shapes: (r) => [{ kind: 'box', half: [r, 0.8 * r, r], pos: [0, 0, 0] }],
    grip: () => [0, 0, 0], gripR: (r) => 1.25 * r,
  },
  {
    id: 'donut', name: '도넛 쿠션', emoji: '🍩', points: 250, weight: 2, r: 0.2, mass: 0.2,
    colors: [0xff8fc0, 0x8a5a3c, 0xbfe8ff, 0xfff1a8],
    shapes: (r) => Array.from({ length: 8 }, (_, i) => sph(0.42 * r, Math.cos(i * Math.PI / 4) * r, 0, Math.sin(i * Math.PI / 4) * r)),
    grip: () => [0, 0, 0], gripR: (r) => 1.2 * r,
  },
  {
    id: 'star', name: '별 쿠션', emoji: '⭐', points: 220, weight: 2, r: 0.27, mass: 0.18,
    colors: [0xffd83a, 0xff9fd0, 0x9fe0ff],
    shapes: (r) => [{ kind: 'box', half: [0.6 * r, 0.2 * r, 0.6 * r], pos: [0, 0, 0] }],
    grip: () => [0, 0, 0], gripR: (r) => 0.75 * r,
  },
  {
    id: 'tofu', name: '두부 인형', emoji: '🧊', points: 160, weight: 2, r: 0.18, mass: 0.3,
    colors: [0xfffaf0, 0xffe0ec, 0xdff5ff],
    shapes: (r) => [{ kind: 'box', half: [r, r, r], pos: [0, 0, 0] }],
    grip: () => [0, 0, 0], gripR: (r) => 1.25 * r,
  },
  {
    id: 'carrot', name: '당근', emoji: '🥕', points: 180, weight: 2, r: 0.13, mass: 0.2,
    colors: [0xff8a2a],
    shapes: (r) => [sph(r, 0, 1.2 * r, 0), sph(0.7 * r, 0, -0.1 * r, 0), sph(0.4 * r, 0, -1.3 * r, 0)],
    grip: (r) => [0, 0.8 * r, 0], gripR: (r) => 1.1 * r,
  },
  {
    id: 'capsule', name: '캡슐', emoji: '🔮', points: 0, weight: 3, r: 0.18, mass: 0.3, fixedSize: true, capsule: true,
    colors: CAPSULE_COLORS,
    shapes: (r) => [sph(r)], grip: () => [0, 0, 0], gripR: (r) => r,
  },
];

// 크기 등급: 같은 종류라도 미니·보통·점보가 섞여 나온다
const SIZES = [
  { prefix: '미니 ', scale: 0.68, weight: 3, points: 0.8 },
  { prefix: '', scale: 1.0, weight: 5, points: 1 },
  { prefix: '점보 ', scale: 1.32, weight: 2, points: 1.5 },
];

function pick(list) {
  let w = Math.random() * list.reduce((s, t) => s + t.weight, 0);
  for (const t of list) { w -= t.weight; if (w <= 0) return t; }
  return list[0];
}

// 경품 하나를 무작위로 만든다: 보이는 모델 + 물리 모양 + 점수 정보
export function makePrize() {
  const type = pick(PRIZE_TYPES);
  const size = type.fixedSize ? SIZES[1] : pick(SIZES);
  const scale = size.scale * (type.fixedSize ? 1 : 0.94 + Math.random() * 0.12);
  const r = type.r * scale;
  const color = type.colors[Math.floor(Math.random() * type.colors.length)];
  const extra = type.capsule ? { content: pick(CONTENTS) } : {};
  return {
    ...extra,
    color,
    name: size.prefix + type.name,
    emoji: type.emoji,
    points: Math.round(type.points * size.points / 10) * 10,
    jumbo: size.scale > 1.2,
    mesh: bake(builders[type.id](r, color, extra)),
    shapes: type.shapes(r),
    grip: type.grip(r),
    gripR: type.gripR(r),
    mass: Math.min(0.6, Math.max(0.07, type.mass * scale ** 3)),
  };
}
