import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { makePrize, buildCapsule } from './prizes.js';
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
const ATTACH_Y = 0.3;        // 집게 중심에서 줄이 묶인 지점까지의 높이
const REST_LEN = RAIL_Y - REST_Y - ATTACH_Y;   // 대기 상태의 줄 길이
const MAX_LEN = RAIL_Y - MIN_Y - ATTACH_Y;     // 다 풀었을 때의 줄 길이
const CLAW_MASS = 0.8;
const CARRIAGE_ACCEL = 2.8;
const SWING_DAMP = 3;
const PRIZE_COUNT = 31;
const GRAB_RADIUS = 0.3;
const nextStrongAt = () => 5 + Math.floor(Math.random() * 6);   // 5~10판 실패 후 강한 집게
const MOVE_TIME = 15;        // 조작 제한 시간(초): 첫 조작부터 카운트, 끝나면 자동으로 내려감

const G_STATIC = 1, G_PRIZE = 2, G_CLAW = 4;

const $ = (id) => document.getElementById(id);
const sfx = new Sfx();

// ───────────────────────── 렌더러 / 씬 ─────────────────────────
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const MAX_DPR = Math.min(window.devicePixelRatio, 1.5);
renderer.setPixelRatio(MAX_DPR);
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
  { name: '오른쪽', az: 1.2, pol: 1.3 },
  { name: '왼쪽', az: -1.2, pol: 1.3 },
];
const cam = { az: 0, pol: 1.3, zoom: 1, taz: 0, tpol: 1.3, view: 0, fit: 9 };

// 조명
scene.add(new THREE.HemisphereLight(0xfff0ff, 0x402060, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(0, 9, 0.01);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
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
world.defaultContactMaterial.friction = 0.7;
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
const roof = new THREE.Group();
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
// 집게는 줄에 매달린 실제 강체다. 캐리지가 움직이면 흔들리고,
// 내려가다 인형에 걸리면 기울며, 줄이 느슨해지면 내려앉은 것으로 본다.
const claw = {
  x: HOME.x, z: HOME.z, vx: 0, vz: 0,        // 캐리지(레일 위 이동부)
  rope: REST_LEN, ropeRate: 0, ropeDist: REST_LEN, slackT: 0,
  theta: OPEN, thetaTarget: OPEN, shapeTheta: null,
  group: new THREE.Group(), swings: [], fingers: [], held: null, constraint: null,
};
const SEGS = [
  { len: Math.hypot(0.2, 0.2), w: 0.05, mid: [0.1, -0.1], rot: Math.atan2(-0.2, 0.2) },
  { len: Math.hypot(0.1, 0.28), w: 0.075, mid: [0.15, -0.34], rot: Math.atan2(-0.28, -0.1) },
];
const TIP = [0.1, -0.48];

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
  for (const m of [hub, cap, neck]) g.add(m);   // 집게는 그림자를 드리우지 않음 (조준 힌트 방지)

  const body = new CANNON.Body({
    mass: CLAW_MASS, position: new CANNON.Vec3(HOME.x, REST_Y, HOME.z),
    linearDamping: 0.3, angularDamping: 0.75,
    collisionFilterGroup: G_CLAW, collisionFilterMask: G_PRIZE | G_STATIC,
  });
  body.addShape(new CANNON.Sphere(0.12));
  claw.body = body;

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.08, -0.05, Math.sin(a) * 0.08);
    pivot.rotation.y = -a;                    // 로컬 +X가 바깥쪽을 향하도록
    const swing = new THREE.Group();
    pivot.add(swing);
    g.add(pivot);
    claw.swings.push(swing);
    const finger = { a, pivot: pivot.position.clone(), shapes: [] };
    for (const s of SEGS) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.len, 0.035, s.w), chrome);
      m.position.set(s.mid[0], s.mid[1], 0);
      m.rotation.z = s.rot;
      swing.add(m);
      finger.shapes.push(body.shapes.length);
      body.addShape(new CANNON.Box(new CANNON.Vec3(s.len / 2, 0.028, s.w / 2)));
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), red);
    tip.position.set(TIP[0], TIP[1], 0);
    swing.add(tip);
    finger.shapes.push(body.shapes.length);
    body.addShape(new CANNON.Sphere(0.045));
    claw.fingers.push(finger);
  }
  world.addBody(body);

  // 갠트리 이동부 + 줄
  const dark = mat(0x3a3f55, { roughness: 0.4, metalness: 0.7 });
  claw.bridge = box(HALF * 2 - 0.1, 0.07, 0.1, chrome, 0, RAIL_Y, 0);
  claw.carriage = box(0.26, 0.14, 0.26, dark, 0, RAIL_Y, 0);
  claw.ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6), dark);
  scene.add(claw.ropeMesh);
}
buildClaw();

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _down = new THREE.Vector3(0, -1, 0);
const _qy = new THREE.Quaternion(), _qz = new THREE.Quaternion();
const AXIS_Y = new THREE.Vector3(0, 1, 0), AXIS_Z = new THREE.Vector3(0, 0, 1);

// 손가락 각도(theta)에 맞춰 집게 강체 안의 충돌 모양들을 옮긴다
function updateClawShapes() {
  if (claw.shapeTheta === claw.theta) return;
  claw.shapeTheta = claw.theta;
  const b = claw.body;
  _qz.setFromAxisAngle(AXIS_Z, claw.theta);
  for (const f of claw.fingers) {
    _qy.setFromAxisAngle(AXIS_Y, -f.a);
    SEGS.forEach((s, k) => {
      const idx = f.shapes[k];
      _v.set(s.mid[0], s.mid[1], 0).applyQuaternion(_qz).applyQuaternion(_qy).add(f.pivot);
      b.shapeOffsets[idx].set(_v.x, _v.y, _v.z);
      _q.setFromAxisAngle(AXIS_Z, claw.theta + s.rot).premultiply(_qy);
      b.shapeOrientations[idx].set(_q.x, _q.y, _q.z, _q.w);
    });
    _v.set(TIP[0], TIP[1], 0).applyQuaternion(_qz).applyQuaternion(_qy).add(f.pivot);
    b.shapeOffsets[f.shapes[2]].set(_v.x, _v.y, _v.z);
  }
  b.updateBoundingRadius();
  b.aabbNeedsUpdate = true;
}

// 줄: 캐리지와 집게 꼭대기를 잇는, 당겨질 때만 힘을 주는 구속 (느슨해질 수 있음)
const ATTACH = new CANNON.Vec3(0, ATTACH_Y, 0);
const _r = new CANNON.Vec3(), _n = new CANNON.Vec3(), _t = new CANNON.Vec3(), _t2 = new CANNON.Vec3(), _imp = new CANNON.Vec3();
function applyRope() {
  const b = claw.body;
  b.quaternion.vmult(ATTACH, _r);
  _n.set(b.position.x + _r.x - claw.x, b.position.y + _r.y - RAIL_Y, b.position.z + _r.z - claw.z);
  const dist = _n.length();
  claw.ropeDist = dist;
  if (dist <= claw.rope || dist < 1e-6) return;
  _n.scale(1 / dist, _n);
  // 줄 방향으로 멀어지는 속도 (캐리지 속도 기준)
  b.angularVelocity.cross(_r, _t);
  const vn = (b.velocity.x + _t.x - claw.vx) * _n.x + (b.velocity.y + _t.y) * _n.y + (b.velocity.z + _t.z - claw.vz) * _n.z;
  // 줄이 풀리거나 감기는 속도(ropeRate)만큼은 따라 움직이도록 허용
  const target = claw.ropeRate - Math.min(0.3 * (dist - claw.rope) / STEP, 3);
  if (vn <= target) return;
  _r.cross(_n, _t);
  b.invInertiaWorld.vmult(_t, _t2);
  _t2.cross(_r, _t);
  const k = b.invMass + _t.dot(_n);
  _n.scale((target - vn) / k, _imp);
  b.applyImpulse(_imp, _r);
}

function resetClaw() {
  const b = claw.body;
  Object.assign(claw, { x: HOME.x, z: HOME.z, vx: 0, vz: 0, rope: REST_LEN, slackT: 0, theta: OPEN, thetaTarget: OPEN });
  b.position.set(HOME.x, REST_Y, HOME.z);
  b.quaternion.set(0, 0, 0, 1);
  b.velocity.setZero();
  b.angularVelocity.setZero();
  updateClawShapes();
}

// 물리 → 화면
function renderClaw() {
  const b = claw.body;
  claw.group.position.copy(b.position);
  claw.group.quaternion.copy(b.quaternion);
  for (const s of claw.swings) s.rotation.z = claw.theta;
  claw.bridge.position.z = claw.z;
  claw.carriage.position.set(claw.x, RAIL_Y, claw.z);
  b.quaternion.vmult(ATTACH, _r);
  const top = RAIL_Y - 0.05;
  _v.set(b.position.x + _r.x - claw.x, b.position.y + _r.y - top, b.position.z + _r.z - claw.z);
  claw.ropeMesh.position.set(claw.x + _v.x / 2, top + _v.y / 2, claw.z + _v.z / 2);
  claw.ropeMesh.scale.y = Math.max(0.001, _v.length());
  claw.ropeMesh.quaternion.setFromUnitVectors(_down, _v.normalize());
}

// ───────────────────────── 경품 ─────────────────────────
const prizes = [];
let settleT = 0;      // 경품을 쏟아부은 뒤 자리 잡는 시간(초). 이 동안 배출구로 빠진 것은 다시 떨어뜨린다
let pileFresh = true; // 아직 아무도 건드리지 않은 더미인지
let heap = { x: 0.55, z: -0.55 };
let pendingSpawns = 0, spawnTick = 0;

// 일부는 한곳에 몰아서 떨어뜨려 더미가 생기게 한다
function spawnPoint(y) {
  for (;;) {
    // 배출구(왼쪽 앞)의 반대편인 오른쪽 뒤를 중심으로 뿌린다: 대부분은 더미에, 나머지는 그 주변에 넓게
    const a = Math.random() * 6.283, d = Math.random() * (Math.random() < 0.65 ? 0.4 : 0.7);
    const x = heap.x + Math.cos(a) * d, z = heap.z + Math.sin(a) * d;
    if (Math.abs(x) > 1.1 || Math.abs(z) > 1.1) continue;
    if (x < -0.1 && z > 0.1) continue;                   // 배출구가 있는 왼쪽 앞 구역에는 뿌리지 않음
    return new CANNON.Vec3(x, y, z);
  }
}

function spawnPrize(y) {
  const def = makePrize();
  scene.add(def.mesh);
  const body = new CANNON.Body({
    mass: def.mass,
    position: spawnPoint(y),
    linearDamping: 0.15, angularDamping: 0.8,   // 봉제 인형은 잘 구르지 않는다
    collisionFilterGroup: G_PRIZE, collisionFilterMask: G_STATIC | G_PRIZE | G_CLAW,
  });
  for (const s of def.shapes) {
    const shape = s.kind === 'box' ? new CANNON.Box(new CANNON.Vec3(...s.half)) : new CANNON.Sphere(s.r);
    body.addShape(shape, new CANNON.Vec3(...s.pos));
  }
  body.quaternion.setFromEuler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
  world.addBody(body);
  const p = { ...def, body, grip: new CANNON.Vec3(...def.grip) };
  prizes.push(p);
  return p;
}

function removePrize(p) {
  world.removeBody(p.body);
  scene.remove(p.mesh);
  p.mesh.traverse((o) => { if (o.isMesh && o.geometry.attributes.color) o.geometry.dispose(); });   // 합쳐 만든 전용 지오메트리 해제
  prizes.splice(prizes.indexOf(p), 1);
}

function fillMachine(count) {
  heap = { x: 0.5 + Math.random() * 0.25, z: -0.5 - Math.random() * 0.25 };
  // 한꺼번에 겹쳐 만들면 서로 밀어내며 사방으로 튀므로, 위에서 하나씩 떨어뜨린다
  pendingSpawns += count;
  settleT = 3.5;
}

// ───────────────────────── 게임 상태 ─────────────────────────
const game = {
  state: 'MENU', t: 0, coins: START_COINS, score: 0,
  best: Number(localStorage.getItem('claw-best') || 0),
  wonThisRound: 0, sinceWin: 0, strongAt: nextStrongAt(), timeLeft: MOVE_TIME, timing: false,
  slipAt: Infinity, slipAtTop: false, grabTime: 0, grabTried: false,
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
  releaseHeld();
  game.pendingMask.length = 0;
  for (const r of reveals) if (r.model) revealHolder.remove(r.model);
  reveals.length = 0;
  resetClaw();
  // 메뉴 뒤에서 이미 쌓아 둔 더미가 그대로면 다시 만들지 않는다.
  // 다시 만들 때도 미리 계산하느라 멈추지 않고, 눈앞에서 쏟아져 쌓이게 둔다.
  if (!pileFresh) {
    while (prizes.length) removePrize(prizes[0]);
    pendingSpawns = 0;
    fillMachine(PRIZE_COUNT);
  }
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
  claw.slackT = 0;
  pileFresh = false;
  sfx.coin();
  btnPress = 1;
  setState('DROP');
}

function gripAngle(r) {
  return Math.asin(THREE.MathUtils.clamp((0.8 * r - 0.18) / 0.48, -0.6, 0.6));
}

const _local = new CANNON.Vec3();
function tryGrab() {
  // 집게가 기울어 있을 수 있으므로 집게 기준 좌표로 판정
  let best = null, bestScore = Infinity;
  for (const p of prizes) {
    claw.body.pointToLocalFrame(p.body.pointToWorldFrame(p.grip), _local);
    const d = Math.hypot(_local.x, _local.z), dy = -_local.y;
    if (d > GRAB_RADIUS || dy < 0.1 || dy > 0.8) continue;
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
  if (p.jumbo) hold *= 0.75;

  // 현재 위치 그대로 붙잡은 뒤 집게 중심으로 서서히 끌어당김
  const pivotA = new CANNON.Vec3();
  claw.body.pointToLocalFrame(p.body.pointToWorldFrame(p.grip), pivotA);
  claw.constraint = new CANNON.PointToPointConstraint(claw.body, pivotA, p.body, p.grip, 40);
  world.addConstraint(claw.constraint);
  p.body.collisionFilterMask = G_STATIC | G_PRIZE;
  claw.held = p;
  claw.thetaTarget = gripAngle(p.gripR);
  game.grabTime = 0;
  // 놓칠 때는 들어 올리는 도중이거나, 꼭대기에서 덜컹하며 출발한 직후
  // (시간은 들어 올리기 시작한 뒤부터 잰다)
  game.slipAtTop = false;
  if (Math.random() < hold) game.slipAt = Infinity;
  else if (Math.random() < 0.45) game.slipAt = 0.5 + Math.random() * 0.9;
  else { game.slipAt = Infinity; game.slipAtTop = true; }
  sfx.grab();
}

function releaseHeld() {
  if (!claw.held) return;
  world.removeConstraint(claw.constraint);
  game.pendingMask.push({ body: claw.held.body, t: 0.45 });
  claw.held = null;
  claw.constraint = null;
}

// 잡은 경품은 집게 중심 아래로 끌려와 매달린다. 쥐는 힘이 빠지면 점점 처지다가 빠지고,
// 힘이 충분해도 다른 경품에 걸려 크게 벌어지면 뜯겨 나간다.
const _pa = new CANNON.Vec3(), _pb = new CANNON.Vec3();
function updateGrip(h) {
  if (!claw.held) return;
  const p = claw.held, c = claw.constraint;
  const lifting = game.state === 'LIFT' || game.state === 'RETURN';
  if (lifting) game.grabTime += h;
  const fade = THREE.MathUtils.clamp((game.slipAt - game.grabTime) / 0.45, 0, 1);   // 놓치기 직전 0.45초 동안 힘이 빠짐
  const a = c.pivotA, k = Math.min(1, 5 * h);
  a.x += (0 - a.x) * k; a.z += (0 - a.z) * k;
  a.y += (-(HOLD_DEPTH + (1 - fade) * 0.16) - a.y) * k;
  if (fade < 1) claw.thetaTarget = gripAngle(p.gripR) + (1 - fade) * 0.25;         // 손가락이 벌어지며 처진다

  claw.body.pointToWorldFrame(c.pivotA, _pa);
  p.body.pointToWorldFrame(c.pivotB, _pb);
  const snagged = lifting && _pa.distanceTo(_pb) > 0.3;
  if (fade === 0 || snagged) {
    releaseHeld();
    game.slipAt = Infinity;
    sfx.slip();
    toast('앗, 미끄러졌어요!');
  }
}

// 점수·수집 목록 반영과 축하 연출
function award(name, emoji, points, big) {
  game.score += points;
  game.collected.push(emoji);
  const s = document.createElement('span');
  s.textContent = emoji;
  $('collection').appendChild(s);
  if (game.score > game.best) { game.best = game.score; localStorage.setItem('claw-best', game.best); }
  toast(`${emoji} ${name} 획득! +${points}점`, true, big ? 2800 : 2200);
  big ? sfx.jackpot() : sfx.win();
  burstConfetti();
  flash = 2.2;
  updateHud();
}

function onWin(p) {
  game.wonThisRound++;
  game.sinceWin = 0;
  game.strongAt = nextStrongAt();
  if (p.content) {            // 캡슐은 화면 앞으로 가져와 열어 본 뒤에 점수를 준다
    reveals.push({ p, t: 0, opened: false, model: null });
    sfx.grab();
  } else award(p.name, p.emoji, p.points, false);
}

// ── 캡슐 개봉 연출 ──
const reveals = [];
const REVEAL_OPEN = 1.4, REVEAL_END = 4.0;
scene.add(camera);
const revealRig = new THREE.Group();
revealRig.position.set(0, 0.05, -1.6);   // 카메라 바로 앞 (캐비닛보다 가까움)
revealRig.visible = false;
camera.add(revealRig);
const revealBackdrop = new THREE.Mesh(
  new THREE.CircleGeometry(1.0, 48),
  new THREE.MeshBasicMaterial({ color: 0x0a0418, transparent: true, opacity: 0.7, depthWrite: false }),
);
revealBackdrop.position.z = -0.6;
const revealHolder = new THREE.Group();
const revealLight = new THREE.PointLight(0xffffff, 5, 6);
revealLight.position.set(0.4, 0.6, 1.0);
revealRig.add(revealBackdrop, revealHolder, revealLight);

// 시간 진행(물리 스텝마다): 열리는 순간 점수를 주고, 끝나면 다음 캡슐로
function stepReveals(h) {
  const r = reveals[0];
  if (!r) return;
  r.t += h;
  if (!r.opened && r.t >= REVEAL_OPEN) {
    r.opened = true;
    const c = r.p.content;
    award(`[${c.rarity}] ${c.name}`, c.emoji, c.points, c.points >= 500);
  }
  if (r.t >= REVEAL_END) {
    if (r.model) revealHolder.remove(r.model);
    reveals.shift();
  }
}

// 화면 표시(프레임마다): 등장 → 흔들림 → 뚜껑이 열리며 내용물이 튀어나옴
function renderReveal(dt) {
  const r = reveals[0];
  revealRig.visible = !!r;
  if (!r) return;
  const R = 0.2;
  if (!r.model) {
    r.model = buildCapsule(R, r.p.color, r.p.content.id);
    revealHolder.add(r.model);
  }
  const { top, bottom, band, content } = r.model.userData;
  const t = r.t;
  const appear = Math.min(1, t / 0.3), out = THREE.MathUtils.clamp((REVEAL_END - t) / 0.3, 0, 1);
  revealHolder.scale.setScalar((1 - Math.pow(1 - appear, 3)) * out);
  revealBackdrop.material.opacity = 0.7 * appear * out;
  const shake = t < REVEAL_OPEN ? Math.max(0, t - 0.3) : 0;
  r.model.rotation.z = Math.sin(t * 38) * 0.16 * shake;
  r.model.rotation.y = t < REVEAL_OPEN ? t * 1.5 : 0;
  const u = THREE.MathUtils.clamp((t - REVEAL_OPEN) / 0.45, 0, 1), e = 1 - Math.pow(1 - u, 3);
  top.position.set(0, R * 1.5 * e, -R * 0.6 * e);
  top.rotation.x = -1.3 * e;
  bottom.position.y = -R * 1.25 * e;
  band.visible = u === 0;
  content.scale.setScalar(1 + 1.5 * e);
  content.rotation.y += dt * (u > 0 ? 1.8 : 0);
  content.position.y = u > 0 ? Math.sin(t * 3) * 0.02 : 0;
}

function limitSpeed(b, max) {
  const sp = b.velocity.length();
  if (sp > max) b.velocity.scale(max / sp, b.velocity);
}

function physicsStep() {
  stepReveals(STEP);
  if (pendingSpawns > 0) {
    settleT = 3.5;
    if (++spawnTick % 4 === 0) { spawnPrize(1.3); pendingSpawns--; }
  } else settleT = Math.max(0, settleT - STEP);
  updateClawShapes();
  // 줄과 관절의 마찰: 캐리지 기준 흔들림과 회전을 서서히 줄인다
  const cb0 = claw.body, kd = Math.min(1, SWING_DAMP * STEP);
  cb0.velocity.x += (claw.vx - cb0.velocity.x) * kd;
  cb0.velocity.z += (claw.vz - cb0.velocity.z) * kd;
  cb0.angularVelocity.scale(1 - Math.min(1, 2 * SWING_DAMP * STEP), cb0.angularVelocity);
  applyRope();
  world.step(STEP);
  const cb = claw.body;
  limitSpeed(cb, 6);
  if (!(Math.abs(cb.position.x) < 3 && Math.abs(cb.position.z) < 3 && cb.position.y > -1 && cb.position.y < 4)) resetClaw();
  for (let i = prizes.length - 1; i >= 0; i--) {
    const p = prizes[i], b = p.body;
    limitSpeed(b, 7);   // 끼임으로 인한 튕김 방지
    if (b.position.y < -0.5 || b.position.y > HEIGHT + 1) {
      if (settleT > 0 || game.state === 'MENU' || b.position.y > 0) {                // 초기 배치 중이거나 이탈 → 다시 떨어뜨림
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

// 캐리지를 목표 속도로 부드럽게 가속 (급정지하면 집게가 크게 흔들린다)
function driveCarriage(tvx, tvz, h) {
  const step = CARRIAGE_ACCEL * h;
  claw.vx += THREE.MathUtils.clamp(tvx - claw.vx, -step, step);
  claw.vz += THREE.MathUtils.clamp(tvz - claw.vz, -step, step);
  const nx = THREE.MathUtils.clamp(claw.x + claw.vx * h, -LIMIT, LIMIT);
  const nz = THREE.MathUtils.clamp(claw.z + claw.vz * h, -LIMIT, LIMIT);
  claw.vx = (nx - claw.x) / h; claw.vz = (nz - claw.z) / h;
  claw.x = nx; claw.z = nz;
}

function gameStep(h) {
  game.t += h;
  const moving = { v: false, freq: 70 };
  let tvx = 0, tvz = 0;
  claw.ropeRate = 0;

  switch (game.state) {
    case 'IDLE': {
      const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const dz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (dx || dz) {
        const n = 1.2 / Math.hypot(dx, dz);
        tvx = dx * n; tvz = dz * n;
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
      // 줄을 풀어 내린다. 줄이 느슨해지면(=무언가에 얹힘) 멈춘다.
      claw.ropeRate = Math.min(1.1, game.t * 4);
      claw.rope = Math.min(MAX_LEN, claw.rope + claw.ropeRate * h);
      moving.v = true; moving.freq = 95;
      // (내리기 시작한 직후엔 집게가 줄보다 늦게 떨어져 잠깐 느슨해 보이므로 제외)
      claw.slackT = game.t > 0.4 && claw.rope - claw.ropeDist > 0.035 ? claw.slackT + h : 0;
      if (claw.slackT > 0.04 || claw.rope >= MAX_LEN) {
        claw.rope = Math.min(claw.rope, claw.ropeDist + 0.03);   // 남는 줄을 감아 집게가 완전히 쓰러지지 않게 한다
        claw.thetaTarget = CLOSED;
        sfx.clamp();
        setState('CLOSE');
      }
      break;
    case 'CLOSE':
      if (!game.grabTried && game.t >= 0.3) { game.grabTried = true; tryGrab(); }
      if (game.t >= 0.8) setState('LIFT');
      break;
    case 'LIFT':
      claw.ropeRate = -1.0;
      claw.rope = Math.max(REST_LEN, claw.rope - 1.0 * h);
      moving.v = true; moving.freq = 110;
      if (claw.rope <= REST_LEN) {
        if (claw.held && game.slipAtTop) game.slipAt = game.grabTime + 0.5 + Math.random() * 0.3;   // 꼭대기에서 덜컹
        setState('RETURN');
      }
      break;
    case 'RETURN': {
      const dx = HOME.x - claw.x, dz = HOME.z - claw.z, d = Math.hypot(dx, dz);
      moving.v = true;
      if (d < 0.015) {
        // 도착 후 흔들림이 잦아들면(최대 1.2초) 놓는다
        const b = claw.body, off = Math.hypot(b.position.x - claw.x, b.position.z - claw.z);
        claw.slackT += h;
        if (claw.slackT > 1.2 || (off < 0.05 && b.velocity.length() < 0.25)) { setState('RELEASE'); claw.thetaTarget = OPEN; releaseHeld(); }
      } else claw.slackT = 0;
      if (d < 0.015) break;
      { const sp = Math.min(1.3, d * 5 + 0.1); tvx = dx / d * sp; tvz = dz / d * sp; }
      break;
    }
    case 'RELEASE':
      if (game.t >= 1.6 && !reveals.length) {   // 캡슐을 여는 중이면 끝날 때까지 기다림
        if (!game.wonThisRound) { toast('아쉬워요… 다시 도전!'); sfx.miss(); }
        if (prizes.length < 7) { fillMachine(11); toast('경품이 보충되었습니다!'); }
        if (game.coins <= 0) gameOver(); else setState('IDLE');
      }
      break;
  }

  driveCarriage(tvx, tvz, h);
  updateGrip(h);
  for (let i = game.pendingMask.length - 1; i >= 0; i--) {
    const m = game.pendingMask[i];
    if ((m.t -= h) <= 0) { m.body.collisionFilterMask = G_STATIC | G_PRIZE | G_CLAW; game.pendingMask.splice(i, 1); }
  }

  // 집게 손가락 각도
  const dth = claw.thetaTarget - claw.theta, ms = 2.6 * h;
  claw.theta += THREE.MathUtils.clamp(dth, -ms, ms);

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
    cam.tpol = THREE.MathUtils.clamp(cam.tpol - dy * 0.005, 1.0, 1.5);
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
resetClaw();
fillMachine(PRIZE_COUNT);
updateHud();
$('startBtn').disabled = false;
$('startBtn').textContent = '게임 시작';

const clock = new THREE.Clock();
let acc = 0;

// 느린 기기에서는 해상도 → 그림자 순으로 품질을 낮춘다
const quality = { level: 0, frames: 0, time: 0 };
function autoQuality(dt) {
  quality.frames++; quality.time += dt;
  if (quality.frames < 90) return;
  const avg = quality.time / quality.frames;
  quality.frames = 0; quality.time = 0;
  if (avg < 1 / 40 || quality.level >= 2 || document.hidden) return;
  quality.level++;
  if (quality.level === 1) renderer.setPixelRatio(1);
  else { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  resize();
}
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  acc += dt;
  // 프레임이 밀려도 한 번에 3스텝까지만 따라잡는다 (느린 기기에서 더 느려지는 악순환 방지)
  for (let n = 0; acc >= STEP && n < 3; n++) {
    if (game.state === 'MENU' || game.state === 'OVER') physicsStep(); else gameStep(STEP);
    acc -= STEP;
  }
  if (acc > STEP) acc = 0;
  autoQuality(dt);
  for (const p of prizes) {
    p.mesh.position.copy(p.body.position);
    p.mesh.quaternion.copy(p.body.quaternion);
  }
  renderClaw();
  if (game.state === 'MENU') cam.taz = Math.sin(clock.elapsedTime * 0.3) * 0.5;
  renderReveal(dt);
  updateEffects(dt, clock.elapsedTime);
  updateCamera(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

// 디버그/테스트용
window.__game = { renderer, world, game, claw, prizes, input, tryDrop, startGame, cam, gameStep, reveals, onWin, removePrize };
