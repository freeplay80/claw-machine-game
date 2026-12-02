import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { randomPrizeType, buildPrizeMesh } from './prizes.js';
import { Sfx } from './audio.js';

// ───────────────────────── 상수 ─────────────────────────
const HALF = 1.5;            // 캐비닛 내부 반폭 (x, z)
const HEIGHT = 3.0;          // 내부 높이
const CHUTE = 0.6;           // 배출구: x < -CHUTE && z > CHUTE (왼쪽 앞)
const HOME = { x: -1.05, z: 1.05 };
const LIMIT = 1.2;           // 집게 이동 한계
const RAIL_Y = 2.85;
const REST_Y = 2.3;          // 집게 대기 높이
const MIN_Y = 0.52;          // 집게 최저 높이
const OPEN = 0.5, CLOSED = -0.4;
const HOLD_DEPTH = 0.36;     // 잡힌 인형이 매달리는 깊이
const START_COINS = 10;
const STEP = 1 / 60;
const SWAY_GAIN = 0.4, SWAY_W2 = 30, SWAY_DAMP = 1.0;
const GRAB_RADIUS = 0.27;
const nextStrongAt = () => 5 + Math.floor(Math.random() * 6);   // 5~10판 실패 후 강한 집게
const MOVE_TIME = 15;        // 조작 제한 시간(초): 첫 조작부터 카운트, 끝나면 자동으로 내려감

const G_STATIC = 1, G_PRIZE = 2, G_CLAW = 4;

const $ = (id) => document.getElementById(id);
const sfx = new Sfx();

// ───────────────────────── 렌더러 / 씬 ─────────────────────────
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x140a2a);
scene.fog = new THREE.Fog(0x140a2a, 12, 30);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
const camTarget = new THREE.Vector3(0, 1.25, 0);
const VIEWS = [
  { name: '정면', az: 0, pol: 1.3 },
  { name: '측면', az: 1.2, pol: 1.3 },
  { name: '위', az: 0, pol: 0.3 },
];
const cam = { az: 0, pol: 1.3, zoom: 1, taz: 0, tpol: 1.3, view: 0, fit: 9 };

// 조명
scene.add(new THREE.HemisphereLight(0xfff0ff, 0x402060, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(0, 9, 0.01);   // 수직 조명 → 집게 그림자가 바로 아래에 떨어져 조준에 도움
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 12 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);
const front = new THREE.DirectionalLight(0xffe8f4, 0.9);
front.position.set(2, 4, 7);
scene.add(front);
const pinkLight = new THREE.PointLight(0xff5fb0, 14, 7);
pinkLight.position.set(-1.2, 2.7, 1.2);
scene.add(pinkLight);
const cyanLight = new THREE.PointLight(0x4fd8ff, 14, 7);
cyanLight.position.set(1.2, 2.7, -1.0);
scene.add(cyanLight);

// ───────────────────────── 물리 월드 ─────────────────────────
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
world.broadphase = new CANNON.SAPBroadphase(world);
world.solver.iterations = 14;
world.defaultContactMaterial.friction = 0.55;
world.defaultContactMaterial.restitution = 0.12;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...opts });
}
function box(w, h, d, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function staticBox(w, h, d, x, y, z) {
  const b = new CANNON.Body({
    type: CANNON.Body.STATIC,
    shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
    position: new CANNON.Vec3(x, y, z),
    collisionFilterGroup: G_STATIC,
  });
  world.addBody(b);
  return b;
}

// ───────────────────────── 캐비닛 ─────────────────────────
const leds = [];
const roof = new THREE.Group();   // 위에서 볼 때 숨기는 지붕
scene.add(roof);
function buildCabinet() {
  const bodyMat = mat(0xff4f9e, { roughness: 0.35, metalness: 0.1 });
  const trimMat = mat(0x6a2bd9, { roughness: 0.3, metalness: 0.3 });
  const darkMat = mat(0x130a22, { roughness: 0.9 });
  const chrome = mat(0xdfe4f0, { roughness: 0.2, metalness: 0.9 });
  const O = HALF + 0.1;         // 외곽 반폭

  // 하단 본체
  box(O * 2, 0.8, O * 2, bodyMat, 0, -1.0, 0);
  // 바닥 높이의 테두리 (배출구 구멍이 보이도록 속은 비워 둠)
  for (const s of [-1, 1]) {
    box(O * 2, 0.6, 0.1, bodyMat, 0, -0.3, s * (O - 0.05));
    box(0.1, 0.6, O * 2, bodyMat, s * (O - 0.05), -0.3, 0);
  }
  box(O * 2 + 0.06, 0.12, O * 2 + 0.06, trimMat, 0, -1.34, 0);
  box(O * 2 + 0.06, 0.08, O * 2 + 0.06, trimMat, 0, -0.04, 0);
  // 경품 배출문
  box(0.8, 0.62, 0.04, darkMat, HOME.x, -0.72, O + 0.01);
  box(0.9, 0.06, 0.08, chrome, HOME.x, -0.38, O + 0.03);
  const flap = box(0.74, 0.5, 0.02, new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.25, roughness: 0.1 }), HOME.x, -0.7, O + 0.04);
  flap.rotation.x = 0.12;

  // 내부 바닥 (배출구를 뺀 L자) – 시각 + 물리
  const floorMat = mat(0xffe3f1, { roughness: 0.85 });
  const fa = box(HALF + CHUTE, 0.6, HALF * 2, floorMat, (HALF - CHUTE) / 2, -0.3, 0);
  const fb = box(HALF - CHUTE, 0.6, HALF + CHUTE, floorMat, -(HALF + CHUTE) / 2, -0.3, -(HALF - CHUTE) / 2);
  fa.receiveShadow = fb.receiveShadow = true;
  staticBox(HALF + CHUTE, 0.6, HALF * 2, (HALF - CHUTE) / 2, -0.3, 0);
  staticBox(HALF - CHUTE, 0.6, HALF + CHUTE, -(HALF + CHUTE) / 2, -0.3, -(HALF - CHUTE) / 2);
  // 배출구 안쪽 (어두운 구멍)
  const cs = HALF - CHUTE;
  box(cs, 0.02, cs, darkMat, HOME.x, -0.59, HOME.z);
  // 배출구 칸막이 (투명 아크릴)
  const acrylic = new THREE.MeshStandardMaterial({ color: 0xaef2ff, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false });
  box(0.04, 0.5, cs, acrylic, -CHUTE, 0.25, HOME.z);
  box(cs, 0.5, 0.04, acrylic, HOME.x, 0.25, CHUTE);
  staticBox(0.06, 0.5, cs, -CHUTE, 0.25, HOME.z);
  staticBox(cs + 0.06, 0.5, 0.06, HOME.x, 0.25, CHUTE);
  // 배출구 표시
  const arrow = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 32), new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide }));
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(HOME.x, -0.57, HOME.z);
  scene.add(arrow);

  // 외벽 물리 (구멍 아래까지 이어짐) + 천장
  const wh = HEIGHT + 1.2, wy = (HEIGHT - 1.2) / 2;
  staticBox(0.2, wh, HALF * 2 + 0.4, -HALF - 0.1, wy, 0);
  staticBox(0.2, wh, HALF * 2 + 0.4, HALF + 0.1, wy, 0);
  staticBox(HALF * 2 + 0.4, wh, 0.2, 0, wy, -HALF - 0.1);
  staticBox(HALF * 2 + 0.4, wh, 0.2, 0, wy, HALF + 0.1);
  staticBox(HALF * 2, 0.2, HALF * 2, 0, HEIGHT + 0.1, 0);

  // 유리
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.1, roughness: 0.03, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  box(HALF * 2, HEIGHT, 0.02, glass, 0, HEIGHT / 2, HALF + 0.04);
  box(0.02, HEIGHT, HALF * 2, glass, -HALF - 0.04, HEIGHT / 2, 0);
  box(0.02, HEIGHT, HALF * 2, glass, HALF + 0.04, HEIGHT / 2, 0);
  // 뒷벽 (별무늬 패널)
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#5a2bd0'); grad.addColorStop(1, '#ff7ac8');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, s = 4 + Math.random() * 14;
    g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.6})`;
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const rr = k % 2 ? s * 0.45 : s, a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.fill();
  }
  const backTex = new THREE.CanvasTexture(c);
  backTex.colorSpace = THREE.SRGBColorSpace;
  const back = box(HALF * 2, HEIGHT, 0.04, new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.7 }), 0, HEIGHT / 2, -HALF - 0.04);
  back.receiveShadow = true;

  // 기둥
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(0.14, HEIGHT, 0.14, trimMat, sx * (O - 0.05), HEIGHT / 2, sz * (O - 0.05));
  }
  // 상단 박스 + 간판
  box(O * 2, 0.7, O * 2, bodyMat, 0, HEIGHT + 0.35, 0, roof);
  box(O * 2 + 0.06, 0.08, O * 2 + 0.06, trimMat, 0, HEIGHT + 0.04, 0, roof);
  box(O * 2 + 0.06, 0.08, O * 2 + 0.06, trimMat, 0, HEIGHT + 0.7, 0, roof);
  const sc = document.createElement('canvas');
  sc.width = 1024; sc.height = 200;
  const sg = sc.getContext('2d');
  const g2 = sg.createLinearGradient(0, 0, 1024, 0);
  g2.addColorStop(0, '#2a0f5e'); g2.addColorStop(0.5, '#4a1fa0'); g2.addColorStop(1, '#2a0f5e');
  sg.fillStyle = g2; sg.fillRect(0, 0, 1024, 200);
  sg.font = '900 120px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
  sg.textAlign = 'center'; sg.textBaseline = 'middle';
  sg.shadowColor = '#ff7ac8'; sg.shadowBlur = 30;
  sg.fillStyle = '#ffe14a';
  sg.fillText('★ 인형뽑기 ★', 512, 106);
  const signTex = new THREE.CanvasTexture(sc);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.56), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, HEIGHT + 0.37, O + 0.011);
  roof.add(sign);
  // LED 전구
  const bulbGeo = new THREE.SphereGeometry(0.035, 10, 8);
  for (let i = 0; i < 16; i++) {
    for (const y of [HEIGHT + 0.04, HEIGHT + 0.7]) {
      const m = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.position.set(-O + 0.1 + (i / 15) * (O * 2 - 0.2), y, O + 0.05);
      roof.add(m);
      leds.push(m);
    }
  }

  // 조작 패널
  const panel = box(1.9, 0.16, 0.6, trimMat, 0.6, -0.12, O + 0.28);
  panel.rotation.x = 0.18;
  box(1.9, 0.5, 0.5, bodyMat, 0.6, -0.42, O + 0.22);
  const stickBase = new THREE.Group();
  stickBase.position.set(0.15, -0.02, O + 0.3);
  scene.add(stickBase);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 10), chrome);
  stick.position.y = 0.13;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), mat(0xe0193f, { roughness: 0.2 }));
  knob.position.y = 0.28;
  stickBase.add(stick, knob);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20), mat(0xffd84a, { roughness: 0.25, emissive: 0x6b4a00 }));
  btn.position.set(1.15, -0.02, O + 0.3);
  btn.rotation.x = 0.18;
  scene.add(btn);

  // 갠트리 고정 레일
  for (const sx of [-1, 1]) box(0.06, 0.06, HALF * 2, chrome, sx * (HALF - 0.05), RAIL_Y, 0);

  return { stickBase, btn };
}

function buildRoom() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#241245'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2e1858'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(26, 48), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.4;
  scene.add(floor);
  // 뒤쪽 네온
  const colors = [0xff4f9e, 0x4fd8ff, 0xffd84a, 0x9b6bff];
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5 + Math.random() * 3.5, 0.08), new THREE.MeshBasicMaterial({ color: colors[i % 4] }));
    m.position.set(-11 + i * 2.75, 1.5 + Math.random() * 1.5, -9 - Math.random() * 3);
    m.rotation.z = (Math.random() - 0.5) * 0.9;
    scene.add(m);
  }
}

const deco = buildCabinet();
buildRoom();

// ───────────────────────── 집게 ─────────────────────────
const claw = {
  x: HOME.x, z: HOME.z, y: REST_Y, theta: OPEN, thetaTarget: OPEN,
  px: HOME.x, pz: HOME.z,          // 흔들림이 반영된 실제 집게 위치
  sway: { x: 0, z: 0, vx: 0, vz: 0, lx: HOME.x, lz: HOME.z, lvx: 0, lvz: 0 },
  group: new THREE.Group(), swings: [], parts: [], held: null, constraint: null,
};

function buildClaw() {
  const chrome = mat(0xe8ecf5, { roughness: 0.18, metalness: 0.95 });
  const red = mat(0xe0193f, { roughness: 0.3, metalness: 0.2 });
  const g = claw.group;
  scene.add(g);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 20), red);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), chrome);
  cap.position.y = 0.07;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), chrome);
  neck.position.y = 0.2;
  for (const m of [hub, cap, neck]) { m.castShadow = true; g.add(m); }

  const hubBody = new CANNON.Body({
    type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(0.12),
    collisionFilterGroup: G_CLAW, collisionFilterMask: G_PRIZE,
  });
  world.addBody(hubBody);
  claw.hubBody = hubBody;

  const segs = [
    { len: Math.hypot(0.2, 0.2), w: 0.05, mid: [0.1, -0.1], rot: Math.atan2(-0.2, 0.2) },
    { len: Math.hypot(0.1, 0.28), w: 0.075, mid: [0.15, -0.34], rot: Math.atan2(-0.28, -0.1) },
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08);
    pivot.rotation.y = -a;                    // 로컬 +X가 바깥쪽을 향하도록
    const swing = new THREE.Group();
    pivot.add(swing);
    g.add(pivot);
    claw.swings.push(swing);
    for (const s of segs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.len, 0.035, s.w), chrome);
      m.position.set(s.mid[0], s.mid[1], 0);
      m.rotation.z = s.rot;
      m.castShadow = true;
      swing.add(m);
      const body = new CANNON.Body({
        type: CANNON.Body.KINEMATIC,
        shape: new CANNON.Box(new CANNON.Vec3(s.len / 2, 0.0175, s.w / 2)),
        collisionFilterGroup: G_CLAW, collisionFilterMask: G_PRIZE,
      });
      world.addBody(body);
      claw.parts.push({ mesh: m, body });
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), red);
    tip.position.set(0.1, -0.48, 0);
    tip.castShadow = true;
    swing.add(tip);
  }

  // 갠트리 이동부 + 줄
  const dark = mat(0x3a3f55, { roughness: 0.4, metalness: 0.7 });
  claw.bridge = box(HALF * 2 - 0.1, 0.07, 0.1, chrome, 0, RAIL_Y, 0);
  claw.carriage = box(0.26, 0.14, 0.26, dark, 0, RAIL_Y, 0);
  claw.carriage.castShadow = true;
  claw.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), dark);
  scene.add(claw.rope);
}
buildClaw();

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _down = new THREE.Vector3(0, -1, 0);
// 집게 메시 → 키네마틱 바디. teleport=false면 속도로 이동시켜 접촉이 자연스럽게 풀림.
function syncClaw(teleport) {
  claw.group.position.set(claw.px, claw.y, claw.pz);
  for (const s of claw.swings) s.rotation.z = claw.theta;
  claw.group.updateMatrixWorld(true);
  const move = (body, p) => {
    if (teleport) { body.position.set(p.x, p.y, p.z); body.velocity.set(0, 0, 0); }
    else body.velocity.set((p.x - body.position.x) / STEP, (p.y - body.position.y) / STEP, (p.z - body.position.z) / STEP);
  };
  move(claw.hubBody, claw.group.position);
  for (const { mesh, body } of claw.parts) {
    mesh.getWorldPosition(_v);
    mesh.getWorldQuaternion(_q);
    move(body, _v);
    body.quaternion.set(_q.x, _q.y, _q.z, _q.w);
  }
  claw.bridge.position.z = claw.z;
  claw.carriage.position.set(claw.x, RAIL_Y, claw.z);
  const top = RAIL_Y - 0.05, bottom = claw.y + 0.28;
  _v.set(claw.px - claw.x, bottom - top, claw.pz - claw.z);
  claw.rope.position.set((claw.x + claw.px) / 2, (top + bottom) / 2, (claw.z + claw.pz) / 2);
  claw.rope.scale.y = Math.max(0.001, _v.length());
  claw.rope.quaternion.setFromUnitVectors(_down, _v.normalize());
}

// ───────────────────────── 인형 ─────────────────────────
const prizes = [];
let settling = false;

function spawnPoint(y) {
  for (;;) {
    const x = (Math.random() * 2 - 1) * 1.15, z = (Math.random() * 2 - 1) * 1.15;
    if (x < -CHUTE + 0.35 && z > CHUTE - 0.35) continue;   // 배출구 근처 제외
    return new CANNON.Vec3(x, y, z);
  }
}

function spawnPrize(y) {
  const type = randomPrizeType();
  const r = type.r[0] + Math.random() * (type.r[1] - type.r[0]);
  const mesh = buildPrizeMesh(type, r);
  scene.add(mesh);
  const body = new CANNON.Body({
    mass: type.single ? 0.35 : 0.25,
    position: spawnPoint(y),
    linearDamping: 0.12, angularDamping: 0.55,
    collisionFilterGroup: G_PRIZE, collisionFilterMask: G_STATIC | G_PRIZE | G_CLAW,
  });
  body.addShape(new CANNON.Sphere(r));
  if (!type.single) body.addShape(new CANNON.Sphere(r * 0.72), new CANNON.Vec3(0, r * 1.05, 0));
  body.quaternion.setFromEuler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
  world.addBody(body);
  const p = { type, r, mesh, body, grip: new CANNON.Vec3(0, type.single ? 0 : r * 0.35, 0) };
  prizes.push(p);
  return p;
}

function removePrize(p) {
  world.removeBody(p.body);
  scene.remove(p.mesh);
  prizes.splice(prizes.indexOf(p), 1);
}

function fillMachine(count) {
  for (let i = 0; i < count; i++) spawnPrize(0.5 + (i % 9) * 0.23 + Math.random() * 0.15);
}

// ───────────────────────── 게임 상태 ─────────────────────────
const game = {
  state: 'MENU', t: 0, coins: START_COINS, score: 0,
  best: Number(localStorage.getItem('claw-best') || 0),
  wonThisRound: 0, sinceWin: 0, strongAt: nextStrongAt(), timeLeft: MOVE_TIME, timing: false, slipAt: Infinity, grabTime: 0, grabTried: false,
  pendingMask: [], collected: [],
};
const input = { up: false, down: false, left: false, right: false };

function updateHud() {
  $('coins').textContent = game.coins;
  $('score').textContent = game.score;
  $('best').textContent = game.best;
  $('dropBtn').disabled = game.state !== 'IDLE' || game.coins <= 0;
}

let toastTimer = 0;
function toast(text, win = false, ms = 1600) {
  const el = $('toast');
  el.textContent = text;
  el.className = 'show' + (win ? ' win' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, ms);
}

function setState(s) { game.state = s; game.t = 0; updateHud(); }

function startGame() {
  while (prizes.length) removePrize(prizes[0]);
  releaseHeld();
  Object.assign(claw, { x: HOME.x, z: HOME.z, px: HOME.x, pz: HOME.z, y: REST_Y, theta: OPEN, thetaTarget: OPEN });
  Object.assign(claw.sway, { x: 0, z: 0, vx: 0, vz: 0, lx: HOME.x, lz: HOME.z, lvx: 0, lvz: 0 });
  syncClaw(true);
  fillMachine(30);
  settling = true;
  for (let i = 0; i < 240; i++) physicsStep();
  settling = false;
  Object.assign(game, { coins: START_COINS, score: 0, wonThisRound: 0, collected: [], sinceWin: 0, strongAt: nextStrongAt(), timing: false });
  $('collection').innerHTML = '';
  $('overlay').classList.add('hidden');
  setView(0);
  setState('IDLE');
}

function tryDrop() {
  if (game.state !== 'IDLE' || game.coins <= 0) return;
  game.coins--;
  game.sinceWin++;
  game.timing = false;
  $('timer').classList.remove('show');
  game.wonThisRound = 0;
  game.grabTried = false;
  game.slipAt = Infinity;
  sfx.coin();
  btnPress = 1;
  setState('DROP');
}

const ray = new CANNON.Ray();
const rayResult = new CANNON.RaycastResult();
function rayDown(x, y, z, len) {
  rayResult.reset();
  ray.from.set(x, y, z);
  ray.to.set(x, y - len, z);
  ray.intersectWorld(world, { mode: CANNON.Ray.CLOSEST, result: rayResult, skipBackfaces: true, collisionFilterMask: G_PRIZE | G_STATIC });
  return rayResult.hasHit ? rayResult.distance : Infinity;
}
// 허브 바로 아래에 인형이 닿았는지 (중앙 + 주변 4점)
function hubTouching() {
  const pts = [[0, 0], [0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]];
  return pts.some(([dx, dz]) => rayDown(claw.px + dx, claw.y, claw.pz + dz, 0.24) < 0.24);
}

function gripAngle(r) {
  return Math.asin(THREE.MathUtils.clamp((0.8 * r - 0.18) / 0.48, -0.6, 0.6));
}

function tryGrab() {
  let best = null, bestScore = Infinity;
  for (const p of prizes) {
    const dx = p.body.position.x - claw.px, dz = p.body.position.z - claw.pz;
    const d = Math.hypot(dx, dz), dy = claw.y - p.body.position.y;
    if (d > GRAB_RADIUS || dy < 0.12 || dy > 0.8) continue;
    const score = d + Math.abs(dy - 0.45) * 0.3;
    if (score < bestScore) { bestScore = score; best = { p, d }; }
  }
  if (!best) return;
  const { p, d } = best;
  // 실제 기계처럼: 평소엔 집게 힘이 약해 들어 올리다 놓치고,
  // 일정 횟수 실패가 쌓이면(확률 주기) 힘이 세져 제대로 잡힌다.
  const q = 1 - d / GRAB_RADIUS;
  const strong = game.sinceWin >= game.strongAt;
  let hold = strong ? (q > 0.3 ? 0.93 : 0.3) : 0.14 * q;
  if (p.type.single) hold *= 0.7;

  // 현재 위치 그대로 붙잡은 뒤 집게 중심으로 서서히 끌어당김
  const wp = p.body.pointToWorldFrame(p.grip);
  const pivotA = new CANNON.Vec3(wp.x - claw.px, wp.y - claw.y, wp.z - claw.pz);
  claw.constraint = new CANNON.PointToPointConstraint(claw.hubBody, pivotA, p.body, p.grip, 60);
  world.addConstraint(claw.constraint);
  p.body.collisionFilterMask = G_STATIC | G_PRIZE;
  claw.held = p;
  claw.thetaTarget = gripAngle(p.r);
  game.grabTime = 0;
  // 놓칠 때는 들어 올리는 도중이거나, 꼭대기에서 덜컹하며 출발한 직후
  game.slipAt = Math.random() < hold ? Infinity : (Math.random() < 0.45 ? 0.5 + Math.random() * 1.0 : 1.75 + Math.random() * 0.9);
  sfx.grab();
}

function releaseHeld() {
  if (!claw.held) return;
  world.removeConstraint(claw.constraint);
  game.pendingMask.push({ body: claw.held.body, t: 0.45 });
  claw.held = null;
  claw.constraint = null;
}

function onWin(p) {
  const bonus = 1 + (p.type.bonusCoins || 0);
  game.score += p.type.points;
  game.coins += bonus;
  game.wonThisRound++;
  game.sinceWin = 0;
  game.strongAt = nextStrongAt();
  game.collected.push(p.type.emoji);
  const s = document.createElement('span');
  s.textContent = p.type.emoji;
  $('collection').appendChild(s);
  if (game.score > game.best) { game.best = game.score; localStorage.setItem('claw-best', game.best); }
  toast(`${p.type.emoji} ${p.type.name} 획득! +${p.type.points}점 · 코인 +${bonus}`, true, 2200);
  p.type.single ? sfx.jackpot() : sfx.win();
  burstConfetti();
  flash = 2.2;
  updateHud();
}

function physicsStep() {
  syncClaw(false);
  world.step(STEP);
  for (let i = prizes.length - 1; i >= 0; i--) {
    const p = prizes[i], b = p.body;
    const sp = b.velocity.length();
    if (sp > 7) b.velocity.scale(7 / sp, b.velocity);   // 끼임으로 인한 튕김 방지
    if (b.position.y < -0.5 || b.position.y > HEIGHT + 1) {
      if (settling || game.state === 'MENU' || b.position.y > 0) {                // 초기 배치 중이거나 이탈 → 다시 떨어뜨림
        b.position.copy(spawnPoint(1.5));
        b.velocity.setZero();
      } else {
        if (claw.held === p) releaseHeld();
        removePrize(p);
        onWin(p);
      }
    }
  }
}

function gameStep(h) {
  game.t += h;
  const moving = { v: false, freq: 70 };

  switch (game.state) {
    case 'IDLE': {
      const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const dz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (dx || dz) {
        const n = 1.25 * h / Math.hypot(dx, dz);
        claw.x = THREE.MathUtils.clamp(claw.x + dx * n, -LIMIT, LIMIT);
        claw.z = THREE.MathUtils.clamp(claw.z + dz * n, -LIMIT, LIMIT);
        moving.v = true;
        if (!game.timing) { game.timing = true; game.timeLeft = MOVE_TIME; $('timer').classList.add('show'); }
      }
      if (game.timing) {
        game.timeLeft -= h;
        const sec = Math.max(0, Math.ceil(game.timeLeft));
        if ($('timer').textContent !== String(sec)) {
          $('timer').textContent = sec;
          $('timer').classList.toggle('hurry', sec <= 5);
          if (sec <= 5 && sec > 0) sfx.tone(880, 0.06, { vol: 0.12 });
        }
        if (game.timeLeft <= 0) tryDrop();
      }
      break;
    }
    case 'DROP':
      claw.y -= 1.1 * h;
      moving.v = true; moving.freq = 95;
      if (claw.y <= MIN_Y || hubTouching()) {
        claw.y = Math.max(claw.y, MIN_Y);
        claw.thetaTarget = CLOSED;
        sfx.clamp();
        setState('CLOSE');
      }
      break;
    case 'CLOSE':
      if (!game.grabTried && game.t >= 0.28) { game.grabTried = true; tryGrab(); }
      if (game.t >= 0.75) setState('LIFT');
      break;
    case 'LIFT':
      claw.y = Math.min(REST_Y, claw.y + 1.0 * h);
      moving.v = true; moving.freq = 110;
      if (claw.y >= REST_Y) setState('RETURN');
      break;
    case 'RETURN': {
      const dx = HOME.x - claw.x, dz = HOME.z - claw.z, d = Math.hypot(dx, dz);
      const s = 1.3 * h;
      moving.v = true;
      if (d <= s) { claw.x = HOME.x; claw.z = HOME.z; setState('RELEASE'); claw.thetaTarget = OPEN; releaseHeld(); }
      else { claw.x += dx / d * s; claw.z += dz / d * s; }
      break;
    }
    case 'RELEASE':
      if (game.t >= 1.5) {
        if (!game.wonThisRound) { toast('아쉬워요… 다시 도전!'); sfx.miss(); }
        if (prizes.length < 8) { fillMachine(14); toast('인형이 보충되었습니다!'); }
        if (game.coins <= 0) gameOver(); else setState('IDLE');
      }
      break;
  }

  // 잡은 인형: 집게 중심으로 당기기 + 미끄러짐 판정
  if (claw.held) {
    game.grabTime += h;
    const a = claw.constraint.pivotA, k = Math.min(1, 5 * h);
    a.x += (0 - a.x) * k; a.z += (0 - a.z) * k; a.y += (-HOLD_DEPTH - a.y) * k;
    if (game.grabTime >= game.slipAt && (game.state === 'LIFT' || game.state === 'RETURN')) {
      releaseHeld();
      claw.thetaTarget = -0.05;
      game.slipAt = Infinity;
      sfx.slip();
      toast('앗, 미끄러졌어요!');
    }
  }
  for (let i = game.pendingMask.length - 1; i >= 0; i--) {
    const m = game.pendingMask[i];
    if ((m.t -= h) <= 0) { m.body.collisionFilterMask = G_STATIC | G_PRIZE | G_CLAW; game.pendingMask.splice(i, 1); }
  }

  // 집게 손가락 각도
  const dth = claw.thetaTarget - claw.theta, ms = 2.6 * h;
  claw.theta += THREE.MathUtils.clamp(dth, -ms, ms);

  // 줄에 매달린 집게의 흔들림: 캐리지가 가속·정지할 때 반대로 출렁임
  const w = claw.sway;
  const cvx = (claw.x - w.lx) / h, cvz = (claw.z - w.lz) / h;
  const ax = (cvx - w.lvx) / h, az = (cvz - w.lvz) / h;
  w.vx += (-ax * SWAY_GAIN - SWAY_W2 * w.x - SWAY_DAMP * w.vx) * h;
  w.vz += (-az * SWAY_GAIN - SWAY_W2 * w.z - SWAY_DAMP * w.vz) * h;
  w.x += w.vx * h; w.z += w.vz * h;
  Object.assign(w, { lx: claw.x, lz: claw.z, lvx: cvx, lvz: cvz });
  const depth = (RAIL_Y - claw.y) / (RAIL_Y - REST_Y);   // 줄이 길수록 크게 흔들림
  const lim = HALF - 0.3;
  claw.px = THREE.MathUtils.clamp(claw.x + w.x * Math.min(depth, 2.5), -lim, lim);
  claw.pz = THREE.MathUtils.clamp(claw.z + w.z * Math.min(depth, 2.5), -lim, lim);

  sfx.setMotor(moving.v, moving.freq);
  physicsStep();
}

function gameOver() {
  setState('OVER');
  sfx.over();
  sfx.setMotor(false);
  $('overlayText').innerHTML =
    `코인을 모두 사용했습니다.<br><b>점수 ${game.score}점</b> · 최고 ${game.best}점<br>` +
    (game.collected.length ? `획득: ${game.collected.join(' ')}` : '이번엔 아무것도 못 뽑았어요 😢');
  $('startBtn').textContent = '다시 하기';
  $('overlay').classList.remove('hidden');
}

// ───────────────────────── 연출 ─────────────────────────
let flash = 0, btnPress = 0;
const CONFETTI = 160;
const conf = { pos: new Float32Array(CONFETTI * 3), vel: new Float32Array(CONFETTI * 3), life: 0 };
const confGeo = new THREE.BufferGeometry();
confGeo.setAttribute('position', new THREE.BufferAttribute(conf.pos, 3));
const confCol = new Float32Array(CONFETTI * 3);
const tmpC = new THREE.Color();
for (let i = 0; i < CONFETTI; i++) { tmpC.setHSL(Math.random(), 1, 0.6); tmpC.toArray(confCol, i * 3); }
confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, transparent: true, depthWrite: false }));
confetti.visible = false;
confetti.frustumCulled = false;
scene.add(confetti);

function burstConfetti() {
  for (let i = 0; i < CONFETTI; i++) {
    conf.pos.set([HOME.x + (Math.random() - 0.5) * 0.4, -0.3, HALF + 0.3], i * 3);
    conf.vel.set([(Math.random() - 0.3) * 4, 3 + Math.random() * 5, (Math.random() - 0.2) * 3], i * 3);
  }
  conf.life = 2.4;
  confetti.visible = true;
}

function updateEffects(dt, time) {
  if (conf.life > 0) {
    conf.life -= dt;
    for (let i = 0; i < CONFETTI; i++) {
      conf.vel[i * 3 + 1] -= 7 * dt;
      for (let k = 0; k < 3; k++) conf.pos[i * 3 + k] += conf.vel[i * 3 + k] * dt;
    }
    confGeo.attributes.position.needsUpdate = true;
    confetti.material.opacity = Math.min(1, conf.life);
    if (conf.life <= 0) confetti.visible = false;
  }
  flash = Math.max(0, flash - dt);
  const fast = flash > 0;
  leds.forEach((m, i) => {
    const on = fast ? Math.floor(time * 14 + i) % 2 === 0 : Math.floor(time * 2.5 + i * 0.5) % 3 === 0;
    m.material.color.setHex(on ? (fast ? 0xfff27a : 0xffffff) : 0x5a3a70);
  });
  pinkLight.intensity = fast ? 14 + Math.sin(time * 30) * 10 : 14;
  cyanLight.intensity = fast ? 14 + Math.cos(time * 30) * 10 : 14;

  // 조이스틱 / 버튼
  const idle = game.state === 'IDLE';
  const tx = idle ? ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 0.4 : 0;
  const tz = idle ? ((input.left ? 1 : 0) - (input.right ? 1 : 0)) * 0.4 : 0;
  deco.stickBase.rotation.x += (tx - deco.stickBase.rotation.x) * Math.min(1, dt * 14);
  deco.stickBase.rotation.z += (tz - deco.stickBase.rotation.z) * Math.min(1, dt * 14);
  btnPress = Math.max(0, btnPress - dt * 4);
  deco.btn.position.y = -0.02 - Math.min(1, btnPress) * 0.035;
}

function updateCamera(dt) {
  const k = Math.min(1, dt * 6);
  cam.az += (cam.taz - cam.az) * k;
  cam.pol += (cam.tpol - cam.pol) * k;
  const d = cam.fit * cam.zoom;
  camera.position.set(
    camTarget.x + d * Math.sin(cam.pol) * Math.sin(cam.az),
    camTarget.y + d * Math.cos(cam.pol),
    camTarget.z + d * Math.sin(cam.pol) * Math.cos(cam.az),
  );
  camera.lookAt(camTarget);
  roof.visible = cam.pol > 0.8;
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  cam.fit = Math.max(2.75 / t, 2.0 / (t * camera.aspect)) + 1.6;
  camTarget.y = camera.aspect < 0.8 ? 0.6 : 1.25;   // 세로 화면에서는 조작 버튼 위로 올림
}
window.addEventListener('resize', resize);
resize();

// ───────────────────────── 입력 ─────────────────────────
const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
function setView(i) {
  cam.view = i % VIEWS.length;
  cam.taz = VIEWS[cam.view].az;
  cam.tpol = VIEWS[cam.view].pol;
  $('viewBtn').textContent = `🎥 ${VIEWS[cam.view].name}`;
}
function toggleMute() {
  sfx.setMuted(!sfx.muted);
  $('muteBtn').textContent = sfx.muted ? '🔇' : '🔊';
}
window.addEventListener('keydown', (e) => {
  if (KEYS[e.code]) { input[KEYS[e.code]] = true; e.preventDefault(); }
  else if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    sfx.unlock();
    if (game.state === 'MENU' || game.state === 'OVER') startGame(); else tryDrop();
  } else if (e.code === 'KeyV') setView(cam.view + 1);
  else if (e.code === 'KeyM') toggleMute();
});
window.addEventListener('keyup', (e) => { if (KEYS[e.code]) input[KEYS[e.code]] = false; });
window.addEventListener('blur', () => { for (const k in input) input[k] = false; });

for (const b of document.querySelectorAll('#pad button')) {
  const dir = b.dataset.dir;
  const set = (v) => (e) => { e.preventDefault(); input[dir] = v; b.classList.toggle('on', v); if (v) sfx.unlock(); };
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true)(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, set(false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
$('dropBtn').addEventListener('click', () => { sfx.unlock(); tryDrop(); });
$('startBtn').addEventListener('click', () => { sfx.unlock(); startGame(); });
$('viewBtn').addEventListener('click', () => setView(cam.view + 1));
$('muteBtn').addEventListener('click', toggleMute);

// 화면 드래그로 시점 회전, 휠/핀치로 줌
const pointers = new Map();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pointers.size === 1) {
    cam.taz = THREE.MathUtils.clamp(cam.taz - dx * 0.006, -1.35, 1.35);
    cam.tpol = THREE.MathUtils.clamp(cam.tpol - dy * 0.005, 0.3, 1.5);
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) cam.zoom = THREE.MathUtils.clamp(cam.zoom * pinch / d, 0.55, 1.5);
    pinch = d;
  }
});
for (const ev of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(ev, (e) => { pointers.delete(e.pointerId); pinch = 0; });
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.zoom = THREE.MathUtils.clamp(cam.zoom * (1 + Math.sign(e.deltaY) * 0.08), 0.55, 1.5);
}, { passive: false });

// ───────────────────────── 메인 루프 ─────────────────────────
// 메뉴 뒤에 보일 초기 배치
syncClaw(true);
fillMachine(30);
settling = true;
for (let i = 0; i < 240; i++) physicsStep();
settling = false;
updateHud();

const clock = new THREE.Clock();
let acc = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  acc += dt;
  while (acc >= STEP) {
    if (game.state === 'MENU' || game.state === 'OVER') physicsStep(); else gameStep(STEP);
    acc -= STEP;
  }
  for (const p of prizes) {
    p.mesh.position.copy(p.body.position);
    p.mesh.quaternion.copy(p.body.quaternion);
  }
  if (game.state === 'MENU') cam.taz = Math.sin(clock.elapsedTime * 0.3) * 0.5;
  updateEffects(dt, clock.elapsedTime);
  updateCamera(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

// 디버그/테스트용
window.__game = { game, claw, prizes, input, tryDrop, startGame, cam };
