// ===== CROKINOLE ARENA — 3D 렌더링 · 입력 · 화면 · 온라인 흐름 =====
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (s, r = document) => r.querySelector(s);
const MOBILE = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 700;
// 실제 프로젝트 폴더에 넣은 에셋 경로 (assets/tex)
const TEX = {
  oak: MOBILE ? 'assets/tex/oak_light_1k.jpg' : 'assets/tex/oak_light_2k.jpg', // 첨부 light-brown-oak-2k.jpg
  walnut: 'assets/tex/walnut_dark_1k.jpg',          // 첨부 checkers.glb의 다크 우드 영역
  walnutN: 'assets/tex/walnut_normal_1k.jpg'        // 같은 영역의 노멀맵
};
const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
const MY_ID = (() => { let v = ls.get('ck_id', ''); if (!v) { v = Math.random().toString(36).slice(2, 12); ls.set('ck_id', v); } return v; })();
let myName = ls.get('ck_name', '') || ('플레이어' + ((Math.random() * 90 + 10) | 0));

// ---------- 렌더러 / 씬 ----------
const canvas = $('#c3d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 2 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x120d09);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 1, 600);
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

// 조명: 따뜻한 키 라이트 + 하늘/바닥 반사광
scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2b1c12, 0.55));
const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
key.position.set(-30, 75, 26);
key.castShadow = true;
key.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -47, right: 47, top: 47, bottom: -47, near: 20, far: 160 });
key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03;
scene.add(key);
const fill = new THREE.DirectionalLight(0xc8d8ff, 0.35); fill.position.set(40, 40, -30); scene.add(fill);

// ---------- 좌표 변환 (물리 x,y → 월드 x,-z) ----------
const W = (x, y, h = 0) => new THREE.Vector3(x, h, -y);

// ---------- 텍스처 ----------
const loader = new THREE.TextureLoader();
function loadTex(url) { return new Promise((res, rej) => loader.load(url, res, undefined, rej)); }
function radialShadowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const SHADOW_TEX = radialShadowTex();

let oakTex, walnutTex, walnutN;
const world = { pegs: [], seatMarks: [], arc: null, aim: null, ghost: null };

// 보드 상판: 밝은 오크 텍스처 1장을 보드 전체에 한 번만 깔고(반복 없음) 9° 돌려 결 방향을 자연스럽게
function makeBoardCanvas(img) {
  const S = MOBILE ? 1024 : 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const R = CK.R_PLAY, px = (x) => (x / (2 * R) + 0.5) * S, py = (y) => (0.5 - y / (2 * R)) * S, pr = (r) => r / (2 * R) * S;
  g.save(); g.translate(S / 2, S / 2); g.rotate(9 * Math.PI / 180); g.scale(1.22, 1.22);
  g.drawImage(img, -S / 2, -S / 2, S, S); g.restore();
  // 살짝 밝게(밝은 오크) + 가장자리 손때
  g.fillStyle = 'rgba(255,236,205,0.10)'; g.fillRect(0, 0, S, S);
  const vg = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,30,10,0.22)'); g.fillStyle = vg; g.fillRect(0, 0, S, S);
  // 점수선
  g.strokeStyle = 'rgba(28,17,9,0.88)'; g.lineWidth = pr(0.16);
  [CK.R15, CK.R10, CK.R5].forEach(r => { g.beginPath(); g.arc(px(0), py(0), pr(r), 0, Math.PI * 2); g.stroke(); });
  // 사분면 선 (중간 원 ~ 바깥 원)
  for (let k = 0; k < 4; k++) {
    const t = (45 + 90 * k) * Math.PI / 180;
    g.beginPath(); g.moveTo(px(CK.R10 * Math.cos(t)), py(CK.R10 * Math.sin(t))); g.lineTo(px(CK.R5 * Math.cos(t)), py(CK.R5 * Math.sin(t))); g.stroke();
  }
  // 20점 홀 테두리 그늘
  const hg = g.createRadialGradient(px(0), py(0), pr(CK.HOLE), px(0), py(0), pr(CK.HOLE + 1.2));
  hg.addColorStop(0, 'rgba(30,15,5,0.55)'); hg.addColorStop(1, 'rgba(30,15,5,0)');
  g.fillStyle = hg; g.beginPath(); g.arc(px(0), py(0), pr(CK.HOLE + 1.2), 0, Math.PI * 2); g.fill();
  // 기둥 밑동의 접지 그늘(AO)
  CK.PEGS.forEach(p => {
    const ag = g.createRadialGradient(px(p.x), py(p.y), pr(CK.PEG_R * 0.9), px(p.x), py(p.y), pr(CK.PEG_R * 2.3));
    ag.addColorStop(0, 'rgba(20,10,4,0.45)'); ag.addColorStop(1, 'rgba(20,10,4,0)');
    g.fillStyle = ag; g.beginPath(); g.arc(px(p.x), py(p.y), pr(CK.PEG_R * 2.3), 0, Math.PI * 2); g.fill();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t;
}

function octagon(apothem) {
  const s = new THREE.Shape(), R = apothem / Math.cos(Math.PI / 8);
  for (let k = 0; k < 8; k++) { const t = (22.5 + 45 * k) * Math.PI / 180; const x = R * Math.cos(t), y = R * Math.sin(t); k ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath(); return s;
}

function buildBoard(oakImg) {
  const R = CK.R_PLAY;
  // 상판(20점 홀 포함)
  const shape = new THREE.Shape(); shape.absarc(0, 0, R, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, CK.HOLE, 0, Math.PI * 2, true); shape.holes.push(hole);
  const topGeo = new THREE.ShapeGeometry(shape, 96);
  const pos = topGeo.attributes.position, uv = topGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * R) + 0.5, pos.getY(i) / (2 * R) + 0.5);
  topGeo.rotateX(-Math.PI / 2);
  const topMat = new THREE.MeshPhysicalMaterial({ map: makeBoardCanvas(oakImg), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const top = new THREE.Mesh(topGeo, topMat); top.receiveShadow = true; scene.add(top);
  // 상판 옆면
  const edgeTex = oakTex.clone(); edgeTex.wrapS = edgeTex.wrapT = THREE.RepeatWrapping; edgeTex.repeat.set(5, 0.04); edgeTex.needsUpdate = true;
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.0, 128, 1, true), new THREE.MeshStandardMaterial({ map: edgeTex, roughness: 0.5, color: 0xd9c2a4 }));
  edge.position.y = -0.5; edge.receiveShadow = true; scene.add(edge);
  // 20점 홀 컵
  const cupMat = new THREE.MeshStandardMaterial({ color: 0x2a190d, roughness: 0.9, side: THREE.BackSide });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(CK.HOLE, CK.HOLE, 1.6, 40, 1, true), cupMat); cup.position.y = -0.8; scene.add(cup);
  const cupB = new THREE.Mesh(new THREE.CircleGeometry(CK.HOLE, 40), new THREE.MeshStandardMaterial({ color: 0x110a05, roughness: 1 }));
  cupB.rotation.x = -Math.PI / 2; cupB.position.y = -1.55; scene.add(cupB);
  // 도랑 바닥(검은 펠트)
  const ditchGeo = new THREE.ShapeGeometry(octagon(37.6)); ditchGeo.rotateX(-Math.PI / 2);
  const ditch = new THREE.Mesh(ditchGeo, new THREE.MeshStandardMaterial({ color: 0x18171a, roughness: 0.95 }));
  ditch.position.y = -1.0; ditch.receiveShadow = true; scene.add(ditch);
  // 외곽 프레임: 다크 월넛 팔각 레일
  const ring = octagon(42.6); ring.holes.push(octagon(37.6));
  const railGeo = new THREE.ExtrudeGeometry(ring, { depth: 3.1, bevelEnabled: true, bevelThickness: 0.28, bevelSize: 0.28, bevelSegments: 3, curveSegments: 1 });
  railGeo.rotateX(-Math.PI / 2);
  const railMat = new THREE.MeshPhysicalMaterial({ map: walnutTex, normalMap: walnutN, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.48, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const rail = new THREE.Mesh(railGeo, railMat); rail.position.y = -1.32; rail.castShadow = true; rail.receiveShadow = true; scene.add(rail);
  // 테이블
  const tableTex = walnutTex.clone(); tableTex.repeat.set(1 / 60, 1 / 120); tableTex.rotation = Math.PI / 2; tableTex.needsUpdate = true;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ map: tableTex, color: 0x6b5848, roughness: 0.8 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -1.62; table.receiveShadow = true; scene.add(table);
  // 중앙 기둥 8개: 낮고 두꺼운 밝은 오크 핀(직접 만든 회전체 메시), 충돌은 원형(CK.PEG_R)
  const pr = CK.PEG_R, ph = CK.PEG_H;
  const prof = [[0, 0], [pr, 0], [pr, ph * 0.78], [pr * 0.96, ph * 0.88], [pr * 0.82, ph * 0.96], [pr * 0.5, ph], [0, ph]].map(p => new THREE.Vector2(p[0], p[1]));
  const pegGeo = new THREE.LatheGeometry(prof, 32);
  const pegTex = oakTex.clone(); pegTex.wrapS = pegTex.wrapT = THREE.RepeatWrapping; pegTex.repeat.set(0.35, 0.12); pegTex.needsUpdate = true;
  const pegMat = new THREE.MeshPhysicalMaterial({ map: pegTex, color: 0xfff0dc, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  CK.PEGS.forEach((p, i) => {
    const m = new THREE.Mesh(pegGeo, pegMat); m.position.copy(W(p.x, p.y)); m.rotation.y = i * 1.3;
    m.castShadow = true; m.receiveShadow = true; scene.add(m); world.pegs.push(m);
  });
}

// ---------- 원반 ----------
// 원본 하키퍽/체커 모델(1만 정점 이상)은 모바일에 과해서, 같은 비율의 베벨 원통을 직접 생성 (정점 ~700)
const DISC_GEO = (() => {
  const r = CK.DISC, h = CK.DISC_H;
  const pts = [[0, 0], [r - 0.16, 0], [r - 0.04, 0.05], [r, 0.17], [r, h - 0.17], [r - 0.04, h - 0.05], [r - 0.16, h], [r * 0.82, h], [r * 0.79, h - 0.035], [r * 0.76, h], [0, h]];
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 44);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.05 + 0.5, pos.getZ(i) * 0.05 + 0.5 + pos.getY(i) * 0.03); // 윗면 평면 UV → 나뭇결
  g.computeVertexNormals(); return g;
})();
const matCache = {};
function discMaterial(colorId, variant) {
  const key = colorId + ':' + variant; if (matCache[key]) return matCache[key];
  const C = colorById(colorId); let m;
  if (!C.wood) { // 검정: 광택 플라스틱/래커
    m = new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.85, clearcoatRoughness: 0.08, envMap: scene.environment, envMapIntensity: 0.12 });
    m.color.setRGB(C.base[0], C.base[1], C.base[2]);
  } else { // 원목(자연색/착색): 오크 결 + 바니시
    const t = oakTex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.center.set(0.5, 0.5);
    t.rotation = (variant * 1.37) % (Math.PI * 2); t.offset.set((variant * 0.173) % 1, (variant * 0.311) % 1); t.needsUpdate = true;
    m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.12 });
    const k = C.id === 'natural' ? 1.25 : 1.55;
    m.color.setRGB(C.base[0] * k, C.base[1] * k, C.base[2] * k);
  }
  return (matCache[key] = m);
}
class DiscView {
  constructor() {
    this.g = new THREE.Group(); this.mesh = new THREE.Mesh(DISC_GEO); this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.g.add(this.mesh); scene.add(this.g);
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: SHADOW_TEX, transparent: true, depthWrite: false, opacity: 0.55 }));
    this.sh.rotation.x = -Math.PI / 2; this.sh.renderOrder = 1; scene.add(this.sh);
    this.reset();
  }
  reset() { this.amp = 0; this.t = 9; this.ax = new THREE.Vector3(1, 0, 0); this.spin = 0; this.ang = Math.random() * 6.28; this.fade = 1; this.y0 = 0; this.anim = null; this.visible = true; }
  setOwner(o, variant) { const col = seatColor(o); this.mesh.material = discMaterial(col, variant); this.o = o; }
  kick(J, nx, ny, tv) { // 충돌: 살짝 흔들리며(로킹) 회전
    const a = Math.min(0.2, J * 0.0026); if (a < 0.004) return;
    this.amp = Math.min(0.24, this.amp * Math.exp(-6 * this.t) + a); this.t = 0;
    this.ax.set(-ny, 0, -nx).normalize(); // 법선 (nx,-ny)에 수직인 축
    this.spin += (tv || 0) * 0.08;
  }
  place(x, y, dt) {
    this.t += dt; this.ang += this.spin * dt; this.spin *= Math.exp(-1.6 * dt);
    const tilt = this.amp * Math.exp(-6 * this.t) * Math.sin(30 * this.t);
    const lift = Math.abs(Math.sin(tilt)) * CK.DISC * 0.9; // 가장자리로 기대며 들림 → 표면에서 떨어지지 않음
    this.g.position.copy(W(x, y, this.y0 + lift));
    this.g.quaternion.setFromAxisAngle(this.ax, tilt);
    this.mesh.rotation.y = this.ang;
    const s = 4.4 * (1 + lift * 0.5);
    this.sh.position.copy(W(x + 0.25, y - 0.15, this.y0 + 0.03)); this.sh.scale.set(s, s, 1);
    this.sh.material.opacity = 0.55 * this.fade * Math.max(0.3, 1 - lift * 1.5) * (this.y0 < -0.5 ? 0.6 : 1);
    this.g.visible = this.sh.visible = this.visible;
  }
  dispose() { scene.remove(this.g); scene.remove(this.sh); this.sh.geometry.dispose(); this.sh.material.dispose(); }
}
let views = [];        // 보드 위 원반 표시
let ditchViews = [];   // 도랑에 떨어진 원반
function seatColor(o) { return (G.st && G.st.seats[o] && G.st.seats[o].color) || ['black', 'natural', 'red'][o] || 'black'; }
function syncViews(board, ditch) {
  views.forEach(v => v.dispose()); ditchViews.forEach(v => v.dispose()); views = []; ditchViews = [];
  board.forEach((b, i) => { const v = new DiscView(); v.setOwner(b.o, i % 7); v.place(b.x, b.y, 0); views.push(v); });
  (ditch || []).forEach((d, i) => { const v = new DiscView(); v.setOwner(d.o, (i + 3) % 7); v.y0 = -1.0; v.ang = d.a * 3; const rr = 34.6 + (i % 2) * 1.3; v.place(rr * Math.cos(d.a), rr * Math.sin(d.a), 0); ditchViews.push(v); });
}

// ---------- 조준 표시 ----------
function buildAimGfx() {
  const arc = new THREE.Mesh(new THREE.RingGeometry(CK.R5 - 0.32, CK.R5 + 0.32, 48, 1, 0, 1), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.55, depthWrite: false }));
  arc.rotation.x = -Math.PI / 2; arc.position.y = 0.04; arc.visible = false; scene.add(arc); world.arc = arc;
  // 조준선: 얇은 평면 띠(모바일에서도 잘 보이도록 메시로)
  const dc = document.createElement('canvas'); dc.width = 64; dc.height = 8; const dg = dc.getContext('2d'); dg.fillStyle = '#fff'; dg.fillRect(0, 0, 40, 8);
  const dash = new THREE.CanvasTexture(dc); dash.wrapS = THREE.RepeatWrapping;
  const lg = new THREE.PlaneGeometry(1, 1); lg.rotateX(-Math.PI / 2); lg.translate(0.5, 0, 0);
  const line = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ map: dash, transparent: true, opacity: 0.9, depthWrite: false }));
  line.visible = false; line.renderOrder = 2; scene.add(line);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 16), new THREE.MeshBasicMaterial({ color: 0xfff1d6 })); head.visible = false; scene.add(head);
  world.aim = { line, head };
  const ring = new THREE.Mesh(new THREE.RingGeometry(CK.DISC + 0.25, CK.DISC + 0.55, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring); world.ring = ring;
}
function setArc(seat) {
  if (seat == null) { world.arc.visible = false; return; }
  const a = seatArc(mode(), seat); scene.remove(world.arc); world.arc.geometry.dispose();
  world.arc.geometry = new THREE.RingGeometry(CK.R5 - 0.32, CK.R5 + 0.32, 48, 1, a.lo * Math.PI / 180, (a.hi - a.lo) * Math.PI / 180);
  world.arc.material.color.set(colorById(seatColor(seat)).css).lerp(new THREE.Color(0xffe8b0), 0.55);
  scene.add(world.arc); world.arc.visible = true;
}
function showAim(x, y, dx, dy, p) {
  const { line, head } = world.aim;
  if (p <= 0.02) { line.visible = head.visible = false; return; }
  const L = 5 + p * 30, a = W(x + dx * (CK.DISC + 0.6), y + dy * (CK.DISC + 0.6), 0.12), b = W(x + dx * L, y + dy * L, 0.12);
  const len = a.distanceTo(b); line.position.copy(a); line.scale.set(len, 1, 0.6); line.rotation.y = Math.atan2(dy, dx);
  line.material.map.repeat.set(len / 1.6, 1); line.visible = true;
  line.material.color.setHSL(0.33 - p * 0.33, 0.95, 0.5);
  head.position.copy(b); head.material.color.copy(line.material.color); head.scale.setScalar(1.2);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, -dy)); head.visible = true;
}
function hideAim() { world.aim.line.visible = world.aim.head.visible = false; world.ring.visible = false; $('#power').classList.remove('on'); $('#turnBan').classList.remove('dim'); }

// ---------- 카메라 ----------
const cam = { pos: new THREE.Vector3(0, 90, 60), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), top: ls.get('ck_top', '0') === '1', seat: 0 };
function viewGoal(seat) {
  const deg = mode().seatAng[seat], t = deg * Math.PI / 180, dir = new THREE.Vector3(Math.cos(t), 0, -Math.sin(t));
  // 위 점수판 + 안내 띠(내 차례/힘 게이지) 아래, 아래 안내문 위의 빈 영역에 보드를 맞춰 배치 → 띠가 보드를 가리지 않음
  const hudOn = !$('#hud').classList.contains('hide'), bb = $('#board').getBoundingClientRect();
  const bandTop = hudOn ? bb.bottom + 6 : 0, topY = hudOn ? bandTop + 44 : 0, botY = innerHeight - (hudOn ? 52 : 0);
  if (hudOn) { $('#turnBan').style.top = bandTop + 'px'; $('#power').style.top = bandTop + 'px'; }
  const frac = Math.max(0.4, (botY - topY) / innerHeight), dy = (topY + botY) / 2 - innerHeight / 2;
  camera.setViewOffset(innerWidth, innerHeight, 0, -dy, innerWidth, innerHeight);
  const asp = innerWidth / innerHeight, vf0 = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf0 / 2) * asp);
  const vf = 2 * Math.atan(Math.tan(vf0 / 2) * frac);
  const wide = asp > 1, fitR = cam.top ? (wide ? 44 : 40) : (wide ? 44 : 41.5);
  const half = Math.min(vf, hf) / 2, D = fitR / Math.tan(half) * (cam.top ? 1 : 0.93);
  const tilt = cam.top ? 89.5 : 57;
  const tr = tilt * Math.PI / 180;
  cam.pos.copy(dir.clone().multiplyScalar(D * Math.cos(tr))).add(new THREE.Vector3(0, D * Math.sin(tr), 0));
  cam.look.copy(dir.clone().multiplyScalar(cam.top ? 0 : (wide ? -2 : 2.5)));
  cam.up.set(0, 1, 0); if (cam.top) cam.up.copy(dir).negate();
  cam.seat = seat;
}
function stepCamera(dt, snap) {
  const k = snap ? 1 : 1 - Math.exp(-dt * 4);
  camera.position.lerp(cam.pos, k); camera.up.lerp(cam.up, k).normalize();
  if (!camera.userData.look) camera.userData.look = cam.look.clone();
  camera.userData.look.lerp(cam.look, k); camera.lookAt(camera.userData.look);
}

// ---------- 화면 투영 / 팝업 ----------
function toScreen(x, y, h = 1) { const v = W(x, y, h).project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }
function popup(x, y, text, color) {
  const p = toScreen(x, y, 2), d = document.createElement('div'); d.className = 'pop'; d.textContent = text; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; d.style.color = color || '#ffe7a8';
  $('#pops').appendChild(d); setTimeout(() => d.remove(), 1500);
}
let toastT = 0;
function toast(msg, bad, ms) { const t = $('#toast'); t.textContent = msg; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = '', ms || 1900); }

// ---------- 게임 상태 ----------
const G = { st: null, kind: null, room: null, code: null, lastSeen: {}, anim: null, pending: null, animatedK: -1, aiTimer: 0, aimLocal: null, saved: {} };
const mode = () => MODES[(G.st && G.st.mode) || 'ffa3'];
const isOnline = () => G.kind === 'online';
function seatIsMine(i) { const s = G.st.seats[i]; if (!s) return false; if (G.kind === 'hotseat') return s.type === 'human'; return s.type === 'human' && s.id === MY_ID; }
function mySeat() { if (!G.st) return 0; if (G.kind === 'hotseat') return G.st.turn; const i = G.st.seats.findIndex(s => s.id === MY_ID); return i < 0 ? 0 : i; }
function alive(id) { return id === MY_ID || (G.lastSeen[id] && Date.now() - G.lastSeen[id] < 20000); }
function actingHost() { // AI 차례·입장 처리·끊김 처리를 맡는 사람
  if (!isOnline()) return true;
  const hs = G.st.seats.filter(s => s.id && (s.type === 'human' || s.dropped));
  const host = G.st.host;
  if (host && alive(host)) return host === MY_ID;
  const a = hs.find(s => alive(s.id)); return a ? a.id === MY_ID : false;
}
function liveScores() { return roundScores(G.st); }

// ---------- HUD ----------
function renderHUD() {
  const st = G.st; if (!st) return; const m = mode(), live = liveScores();
  const html = st.seats.map((s, i) => {
    const C = colorById(s.color), on = st.phase === 'play' && st.turn === i;
    const dots = []; for (let k = 0; k < m.discs; k++) dots.push(`<i class="${k < st.left[i] ? '' : 'u'}" style="background:${C.css}"></i>`);
    const netDot = isOnline() && s.type === 'human' ? `<span class="net ${alive(s.id) ? '' : 'off'}"></span>` : '';
    const main = m.scoring === 'rankPoints' ? `<span>승점</span><b>${st.mp[i]}</b><span>이번 ${live[i]}</span>` : `<span>총점</span><b>${st.total[i]}</b><span>이번 ${live[i]}</span>`;
    return `<div class="pc ${on ? 'on' : ''}">${on ? '<span class="tag">발사 차례</span>' : ''}<div class="nm"><span class="dot" style="background:${C.css}"></span>${esc(s.name || '')}${s.type === 'ai' ? ' 🤖' : ''}${netDot}</div><div class="sc">${main}</div><div class="left">${dots.join('')}</div></div>`;
  }).join('');
  $('#board').innerHTML = html;
  const rt = m.scoring === 'rankPoints' ? `R${st.round}/${m.rounds}` : `R${st.round} · ${m.target}점`;
  $('#roundTag').textContent = rt;
  world.seatMarks.forEach((mk, i) => { mk.material.emissiveIntensity = st.phase === 'play' && st.turn === i ? 0.9 : 0.05; });
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function buildSeatMarks() {
  world.seatMarks.forEach(m => scene.remove(m)); world.seatMarks = [];
  mode().seatAng.forEach((deg, i) => {
    const C = colorById(seatColor(i)), t = deg * Math.PI / 180;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.25, 32), new THREE.MeshStandardMaterial({ color: C.css, emissive: C.css, emissiveIntensity: 0.05, roughness: 0.35 }));
    m.position.copy(W(40.1 * Math.cos(t), 40.1 * Math.sin(t), 2.02)); m.castShadow = true; scene.add(m); world.seatMarks.push(m);
  });
}
function setHint(t) { $('#hint').textContent = t; $('#hint').style.display = t ? '' : 'none'; }
function setBanner() {
  const st = G.st, b = $('#turnBan'); if (!st || st.phase !== 'play') { b.style.opacity = 0; return; }
  const s = st.seats[st.turn], C = colorById(s.color);
  b.innerHTML = seatIsMine(st.turn) ? `<span style="color:${C.css === '#1b1e24' ? '#fff' : C.css}">●</span> ${G.kind === 'hotseat' ? esc(s.name) + ' 차례' : '내 차례!'}` : `<span style="color:${C.css === '#1b1e24' ? '#999' : C.css}">●</span> ${esc(s.name)} ${s.type === 'ai' ? '생각 중…' : '차례'}`;
  b.style.opacity = 1;
}

// ---------- 상태 반영 ----------
function applyState(st) {
  const prev = G.st; G.st = st;
  if (!prev || prev.mode !== st.mode || JSON.stringify(prev.seats.map(s => s.color)) !== JSON.stringify(st.seats.map(s => s.color))) { buildSeatMarks(); Object.keys(matCache).forEach(k => delete matCache[k]); }
  if (st.phase === 'lobby') { syncViews([], []); setArc(null); $('#hud').classList.add('hide'); renderLobby(); return; }
  syncViews(st.board, st.ditch);
  $('#hud').classList.remove('hide');
  if (st.phase === 'play') SFX.musicStart();
  renderHUD(); setBanner();
  const look = G.kind === 'hotseat' ? st.turn : mySeat();
  viewGoal(look);
  clearTimeout(G.aiTimer); hideAim();
  if (G.aimLocal) G.aimLocal.view.dispose(); G.aimLocal = null;
  if (G.ghost) G.ghost.view.dispose(); G.ghost = null;
  if (st.phase === 'play') {
    if (seatIsMine(st.turn)) beginMyTurn();
    else { setArc(st.turn); setHint(st.seats[st.turn].type === 'ai' ? 'AI가 조준하고 있어요…' : `${st.seats[st.turn].name} 님이 조준 중…`); }
    if (st.seats[st.turn].type === 'ai' && actingHost()) { const k = st.shotNo; G.aiK = k; G.aiTimer = setTimeout(() => runAI(k), 700); }
    if (isOnline() && st.seats[st.turn].type === 'human' && !seatIsMine(st.turn)) watchDrop(st.turn);
  } else if (st.phase === 'roundEnd') { setArc(null); setHint(''); showRoundEnd(); }
  else if (st.phase === 'over') { setArc(null); setHint(''); saveResult(); showFinal(); }
}
function commit(st) {
  if (isOnline()) G.room.setState(st); // net.js가 onState를 바로 호출
  else applyState(st);
}

// ---------- 내 차례 / 입력 ----------
function beginMyTurn() {
  const seat = G.st.turn, a = seatArc(mode(), seat);
  setArc(seat);
  let deg = G.lastDeg && G.lastDeg[seat] != null ? G.lastDeg[seat] : a.c, p = arcPos(deg);
  if (placeBlocked(G.st.board, p.x, p.y)) { for (let k = 0; k < 40; k++) { const d2 = a.lo + (a.hi - a.lo) * Math.random(), q = arcPos(d2); if (!placeBlocked(G.st.board, q.x, q.y)) { deg = d2; p = q; break; } } }
  G.aimLocal = { deg, x: p.x, y: p.y, dx: 0, dy: 0, p: 0, view: new DiscView() };
  G.aimLocal.view.setOwner(seat, 5); G.aimLocal.view.place(p.x, p.y, 0);
  setHint('원반을 끌어 위치 조정 · 빈 곳을 뒤로 당겼다 놓으면 발사');
  SFX.play('select', 0.5);
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), tmpV = new THREE.Vector3();
function boardPt(cx, cy) {
  ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  if (!ray.ray.intersectPlane(plane, tmpV)) return null; return { x: tmpV.x, y: -tmpV.z };
}
let drag = null;
canvas.addEventListener('pointerdown', e => {
  const A = G.aimLocal; if (!A || G.anim) return;
  const p = boardPt(e.clientX, e.clientY); if (!p) return;
  canvas.setPointerCapture(e.pointerId);
  if (Math.hypot(p.x - A.x, p.y - A.y) < 4.2) drag = { kind: 'place' };
  else drag = { kind: 'aim', sx: e.clientX, sy: e.clientY };
});
canvas.addEventListener('pointermove', e => {
  const A = G.aimLocal; if (!A || !drag) return;
  if (drag.kind === 'place') {
    const p = boardPt(e.clientX, e.clientY); if (!p) return;
    const a = seatArc(mode(), G.st.turn); let d = Math.atan2(p.y, p.x) * 180 / Math.PI;
    while (d < a.c - 180) d += 360; while (d >= a.c + 180) d -= 360;
    d = Math.max(a.lo, Math.min(a.hi, d)); const q = arcPos(d);
    if (Math.abs(d - A.deg) > 0.6) SFX.play('click', 0.25, 1.4, 0.06);
    A.deg = d; A.x = q.x; A.y = q.y; sendAim();
  } else {
    const px = drag.sx - e.clientX, py = drag.sy - e.clientY, L = Math.hypot(px, py);
    const p = Math.min(1, L / (Math.min(innerWidth, innerHeight) * 0.42));
    // 당겼다가 처음 누른 자리(출발점)로 손가락을 되돌리면 취소
    if (L > 24) drag.moved = true;
    const back = drag.moved && L < 22;
    if (back || L < 6) { A.p = 0; A.cancel = drag.moved; showPower(0, A.cancel); return; }
    A.cancel = false;
    // 화면에서 당긴 방향 → 보드 위 방향
    const s0 = toScreen(A.x, A.y, 0), b0 = boardPt(s0.x, s0.y), b1 = boardPt(s0.x + px / L * 60, s0.y + py / L * 60);
    if (!b0 || !b1) return; let dx = b1.x - b0.x, dy = b1.y - b0.y; const l2 = Math.hypot(dx, dy); dx /= l2; dy /= l2;
    A.dx = dx; A.dy = dy; A.p = p; showPower(p, false); sendAim();
  }
});
function discScreenR(A) { const a = toScreen(A.x, A.y, 0), b = toScreen(A.x + CK.DISC, A.y, 0); return Math.max(14, Math.hypot(a.x - b.x, a.y - b.y)); }
function showPower(p, cancel) {
  const el = $('#power'); el.classList.add('on'); $('#turnBan').classList.add('dim'); el.classList.toggle('cancel', !!cancel);
  $('#power i').style.width = (cancel ? 100 : p * 100) + '%';
  $('#powTxt').textContent = cancel ? '취소' : Math.round(p * 100) + '%';
  setHint(cancel ? '여기서 손을 떼면 발사하지 않아요' : '처음 누른 곳으로 되돌리면 취소');
}
function endDrag(e) {
  const A = G.aimLocal; if (!A || !drag) return; const k = drag.kind; drag = null;
  if (k === 'aim') { $('#power').classList.remove('on'); $('#turnBan').classList.remove('dim'); }
  if (k === 'aim') setHint('원반을 끌어 위치 조정 · 빈 곳을 뒤로 당겼다 놓으면 발사');
  if (k === 'place') { SFX.play('place', 0.6); return; }
  $('#power').classList.remove('on');
  if (A.cancel || A.p < 0.06) { if (A.cancel) { toast('발사 취소', false, 900); SFX.play('click', 0.5); } A.p = 0; A.cancel = false; sendAim(); return; }
  if (placeBlocked(G.st.board, A.x, A.y)) { toast('다른 원반과 겹쳐요. 위치를 옮겨 주세요', true); SFX.play('foul', 0.6); A.p = 0; hideAim(); return; }
  const v = CK.VMAX * Math.pow(A.p, 1.12);
  fire({ x: +A.x.toFixed(3), y: +A.y.toFixed(3), vx: +(A.dx * v).toFixed(3), vy: +(A.dy * v).toFixed(3) });
}
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
let aimSendT = 0;
function sendAim() {
  if (!isOnline() || !G.room) return; const now = Date.now(); if (now - aimSendT < 120) return; aimSendT = now;
  const A = G.aimLocal; G.room.send({ t: 'aim', id: MY_ID, k: G.st.shotNo, x: +A.x.toFixed(2), y: +A.y.toFixed(2), dx: +A.dx.toFixed(3), dy: +A.dy.toFixed(3), p: +A.p.toFixed(2) });
}

// ---------- 발사 / 애니메이션 ----------
function fire(shot) {
  const k = G.st.shotNo, seat = G.st.turn;
  G.lastDeg = G.lastDeg || {}; if (G.aimLocal) G.lastDeg[seat] = G.aimLocal.deg;
  if (isOnline()) G.room.send({ t: 'shot', id: MY_ID, k, shot });
  startAnim(shot, seat, k, true);
}
function startAnim(shot, seat, k, author) {
  if (G.aimLocal) G.aimLocal.view.dispose(); G.aimLocal = null;
  if (G.ghost) G.ghost.view.dispose(); G.ghost = null;
  hideAim(); setArc(null); clearTimeout(G.aiTimer);
  const st = G.st, m = mode();
  const sim = new Sim(st.board, { x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, o: seat }, (a, b) => isOpp(m, a, b));
  // 시뮬레이션 원반 ↔ 화면 원반 연결 (보드 위 원반은 그대로, 발사 원반 추가)
  const sv = new DiscView(); sv.setOwner(seat, (st.shotNo * 3) % 7); views.push(sv);
  G.anim = { sim, shot, seat, k, author, views: views.slice(), drops: [], post: 0, res: null };
  // 온라인: 결과를 즉시 계산해 바로 확정 상태로 올림 (화면을 내려 애니메이션이 멈춰도 다른 사람은 기다리지 않음)
  if (author && isOnline()) {
    const hs = new Sim(st.board, { x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, o: seat }, (a, b) => isOpp(m, a, b)).runAll();
    G.anim.committed = true; G.room.setState(applyShot(st, shot, hs).st);
  }
  SFX.play('shoot', 0.8); SFX.play('hit1', Math.min(1, 0.3 + Math.hypot(shot.vx, shot.vy) / 200), 1.25);
  G.pairT = {};
  setHint('');
}
function stepAnim(dt) {
  const A = G.anim; if (!A) return;
  const sim = A.sim;
  if (!A.res) {
    const ev = sim.advance(dt);
    for (const e of ev) {
      if (e.t === 'hit') {
        // 같은 두 원반의 접촉이 이어지는 동안(80ms 안) 반복 재생하지 않음
        const pk = e.i + ':' + e.j, nowT = sim.t;
        if (!(G.pairT[pk] > nowT - 0.08)) SFX.impact(2 * e.J / (1 + CK.E_DISC));
        G.pairT[pk] = nowT;
        A.views[e.i].kick(e.J, e.nx, e.ny, e.tv); A.views[e.j].kick(e.J, -e.nx, -e.ny, -e.tv); }
      else if (e.t === 'peg') { SFX.play(e.j % 2 ? 'peg1' : 'peg2', Math.min(1, 0.2 + e.J / 80), 1 + Math.random() * 0.2, 0.04); A.views[e.i].kick(e.J * 0.8, e.nx, e.ny, e.J * 0.3); }
      else if (e.t === 'hole') { SFX.play('hole', 1); A.drops.push({ v: A.views[e.i], kind: 'hole', t: 0, x: sim.d[e.i].x, y: sim.d[e.i].y, o: sim.d[e.i].o }); }
      else if (e.t === 'ditch') { SFX.play('ditch', 0.8); const a = Math.atan2(e.y, e.x); A.drops.push({ v: A.views[e.i], kind: 'ditch', t: 0, x: e.x, y: e.y, a }); }
    }
    sim.d.forEach((d, i) => { if (d.st === 0) A.views[i].place(d.x, d.y, dt); });
    // 스르륵 미끄러지는 소리: 보드 위에서 움직이는 원반들의 속도로 음량 결정
    let sp2 = 0, mx = 0; for (const d of sim.d) if (d.st === 0) { const q = d.vx * d.vx + d.vy * d.vy; sp2 += q; if (q > mx) mx = q; }
    const spd = Math.sqrt(sp2), lvl = spd < 3 ? 0 : Math.min(0.85, Math.pow(spd / 110, 0.7) * 0.75);
    SFX.slide(sim.done ? 0 : lvl, Math.sqrt(mx));
    if (sim.done) {
      const r = applyShot(G.st, A.shot, sim); A.res = r.res; A.next = r.st; A.post = 0;
      const removed = Object.keys(r.res.remove).map(Number);
      if (r.res.foul) { SFX.play('foul', 0.8); toast('무효! ' + r.res.foul, true, 2600); removed.forEach(i => { const d = sim.d[i]; if (d.st === 0) popup(d.x, d.y, '무효', '#ff8d7a'); }); }
      if (r.res.hole.length) { const o = sim.d[r.res.hole[0]].o; popup(0, 0, '+20 ' + G.st.seats[o].name, colorById(seatColor(o)).css === '#1b1e24' ? '#fff' : colorById(seatColor(o)).css); }
      A.removed = removed;
    }
  } else {
    A.post += dt;
    (A.removed || []).forEach(i => { const v = A.views[i]; if (sim.d[i].st === 0) { v.fade = Math.max(0, 1 - A.post * 2); v.mesh.scale.setScalar(Math.max(0.01, 1 - A.post * 1.6)); v.place(sim.d[i].x, sim.d[i].y, dt); } });
    sim.d.forEach((d, i) => { if (d.st === 0 && !(A.removed || []).includes(i)) A.views[i].place(d.x, d.y, dt); });
  }
  // 낙하 애니메이션 (홀 / 도랑)
  for (const D of A.drops) {
    D.t += dt; const v = D.v;
    if (D.kind === 'hole') { v.y0 = -Math.min(1.6, D.t * D.t * 30); v.fade = Math.max(0, 1 - D.t * 2); v.place(D.x * (1 - Math.min(1, D.t * 5)), D.y * (1 - Math.min(1, D.t * 5)), dt); if (D.t > 0.5) v.visible = false; }
    else { const k = Math.min(1, D.t / 0.3), r = CK.R_PLAY + (35.2 - CK.R_PLAY) * k; v.y0 = -1.0 * Math.min(1, k * k); v.place(r * Math.cos(D.a), r * Math.sin(D.a), dt); }
  }
  if (A.res && A.post > (A.removed && A.removed.length ? 0.7 : 0.25)) finishAnim();
}
function finishAnim() {
  const A = G.anim; G.anim = null; G.animatedK = A.k;
  if (A.author && !A.committed) { commit(A.next); return; }
  // 관전자: 방장/발사자의 확정 상태를 기다렸다가 반영
  if (G.pending && G.pending.shotNo === A.k + 1) { const p = G.pending; G.pending = null; applyState(p); }
  else { G.waitFor = A.k + 1; G.local = A.next; setTimeout(() => { if (G.waitFor === A.k + 1 && G.st.shotNo === A.k) { applyState(G.local); } }, 6000); }
}

// ---------- AI ----------
function runAI(k) {
  if (!G.st || G.st.phase !== 'play' || G.st.shotNo !== k || G.anim) return;
  const seat = G.st.turn, s = G.st.seats[seat]; if (s.type !== 'ai') return;
  const shot = aiChooseShot(mode(), G.st.board, seat, s.level || 'normal', (G.st.matchId.charCodeAt(0) * 7919 + k * 104729) >>> 0);
  // 조준하는 모습을 잠깐 보여 줌
  if (G.ghost) G.ghost.view.dispose();
  const v = new DiscView(); v.setOwner(seat, 2); v.place(shot.x, shot.y, 0);
  const sp = Math.hypot(shot.vx, shot.vy); G.ghost = { view: v, x: shot.x, y: shot.y, dx: shot.vx / sp, dy: shot.vy / sp, p: Math.pow(sp / CK.VMAX, 1 / 1.12), t: 0 };
  if (isOnline()) G.room.send({ t: 'aim', id: MY_ID, k, x: shot.x, y: shot.y, dx: G.ghost.dx, dy: G.ghost.dy, p: G.ghost.p });
  const sh = { x: +shot.x.toFixed(3), y: +shot.y.toFixed(3), vx: +shot.vx.toFixed(3), vy: +shot.vy.toFixed(3) };
  setTimeout(() => {
    if (G.st.shotNo !== k || G.anim) return;
    if (isOnline()) G.room.send({ t: 'shot', id: MY_ID, k, shot: sh });
    startAnim(sh, seat, k, true);
  }, 850);
}

// ---------- 라운드/경기 결과 ----------
function medal(r) { return ['🥇', '🥈', '🥉'][r - 1] || ''; }
function scoreTable() {
  const st = G.st, m = mode(), h = st.history;
  const head = '<tr><th>선수</th>' + h.map(x => `<th>R${x.round}</th>`).join('') + (m.scoring === 'rankPoints' ? '<th>승점</th><th>총점</th>' : '<th>총점</th>') + '</tr>';
  const rows = st.seats.map((s, i) => {
    const C = colorById(s.color);
    const cells = h.map(x => m.scoring === 'rankPoints' ? `<td>${x.scores[i]}<br><small class="muted">+${x.rp[i]}</small></td>` : `<td>${x.scores[i]}<br><small class="muted">+${x.gain[i]}</small></td>`).join('');
    return `<tr><td style="text-align:left"><span class="dot" style="display:inline-block;vertical-align:middle;background:${C.css}"></span> ${esc(s.name)}</td>${cells}${m.scoring === 'rankPoints' ? `<td><b>${st.mp[i]}</b></td><td>${st.total[i]}</td>` : `<td><b>${st.total[i]}</b></td>`}</tr>`;
  }).join('');
  return `<table class="res">${head}${rows}</table>`;
}
function showRoundEnd() {
  const st = G.st, m = mode(), h = st.history[st.history.length - 1];
  SFX.play('confirm', 0.7); G.roundEndAt = Date.now();
  const rk = ranksOf(h.scores);
  const lines = st.seats.map((s, i) => `<div class="seat"><span class="dot" style="background:${colorById(s.color).css}"></span><div class="who">${m.scoring === 'rankPoints' ? rk[i] + '위 · ' : ''}${esc(s.name)}<small>이번 라운드 ${h.scores[i]}점 ${m.scoring === 'rankPoints' ? '→ 승점 +' + h.rp[i] : '→ +' + h.gain[i] + '점'}</small></div></div>`).join('');
  const canGo = !isOnline() || actingHost();
  openPanel(`<h2>라운드 ${h.round} 종료</h2>${lines}<h3>점수판</h3>${scoreTable()}
    ${canGo ? '<button class="btn" id="goNext">다음 라운드</button>' : '<p class="muted" style="margin-top:10px">방장이 다음 라운드를 시작해요… (자동 8초)</p>'}`);
  if (canGo) $('#goNext').onclick = () => { closePanel(); SFX.play('click'); commit(continueRound(G.st)); };
  if (isOnline()) { const r = st.round; setTimeout(() => { if (G.st.phase === 'roundEnd' && G.st.round === r && actingHost()) { closePanel(); commit(continueRound(G.st)); } }, 8000); }
}
function showFinal() {
  const st = G.st, m = mode(), sd = st.standings;
  SFX.play('win', 0.9);
  const lines = sd.map(x => { const s = st.seats[x.seat]; return `<div class="seat"><span class="medal">${medal(x.rank)}</span><span class="dot" style="background:${colorById(s.color).css}"></span><div class="who">${x.rank}위 · ${esc(s.name)}<small>${m.scoring === 'rankPoints' ? `승점 ${st.mp[x.seat]} · 총점 ${st.total[x.seat]}` : `총점 ${st.total[x.seat]}`}</small></div></div>`; }).join('');
  const win = sd.filter(x => x.rank === 1).map(x => st.seats[x.seat].name).join(', ');
  openPanel(`<h1>🏆 ${esc(win)}<small>${m.name} 최종 우승${sd.filter(x => x.rank === 1).length > 1 ? ' (공동)' : ''}</small></h1>${lines}<h3>라운드별 점수</h3>${scoreTable()}
    <p class="muted" style="margin-top:8px">경기 결과가 이 기기의 '전적'에 저장됐어요.</p>
    <button class="btn" id="fAgain">${isOnline() ? '대기실로' : '다시 하기'}</button><button class="btn sub" id="fHome">처음 화면</button>`);
  $('#fAgain').onclick = () => { closePanel(); if (isOnline()) { if (actingHost()) commit(lobbyFrom(G.st)); } else startLocal(G.kind, G.st.mode, G.lastLocalOpts); };
  $('#fHome').onclick = () => leave();
}
function saveResult() {
  const st = G.st; if (G.saved[st.matchId]) return; G.saved[st.matchId] = 1;
  const list = JSON.parse(ls.get('ck_results', '[]'));
  list.unshift({ at: Date.now(), mode: st.mode, online: isOnline(), rounds: st.history.length, players: st.seats.map((s, i) => ({ name: s.name, color: s.color, ai: s.type === 'ai', me: seatIsMine(i) && G.kind !== 'hotseat', total: st.total[i], mp: st.mp[i], rank: (st.standings.find(x => x.seat === i) || {}).rank })) });
  ls.set('ck_results', JSON.stringify(list.slice(0, 40)));
}

// ---------- 패널 ----------
function openPanel(html) { $('#panel').innerHTML = html; $('#ov').classList.remove('hide'); }
function closePanel() { $('#ov').classList.add('hide'); }

let sel = { mode: ls.get('ck_mode', 'ffa3'), level: ls.get('ck_level', 'normal'), color: ls.get('ck_color', 'natural') };
function titleScreen() {
  G.kind = null; $('#hud').classList.add('hide');
  const modes = MODE_ORDER.map(id => { const m = MODES[id]; return `<button class="mode ${sel.mode === id ? 'sel' : ''}" data-m="${id}" ${m.ready ? '' : 'disabled'}><b>${m.name}${m.ready ? '' : ' · 준비 중'}</b><span>${m.short}</span></button>`; }).join('');
  openPanel(`<h1>CROKINOLE ARENA<small>원반을 튕겨 중앙을 차지하라</small></h1>
    <h3>닉네임</h3><input class="tx" id="nm" maxlength="10" value="${esc(myName)}">
    <h3>모드 선택</h3><div class="modes">${modes}</div>
    <button class="btn" id="tAI">🤖 AI 대전</button>
    <button class="btn kakao" id="tOn">👥 온라인 방 만들기 (카카오톡 초대)</button>
    <div class="row"><button class="btn sub" id="tJoin">방 코드로 입장</button><button class="btn sub" id="tHot">한 폰으로</button></div>
    <div class="row"><button class="btn sub" id="tRule">게임 방법</button><button class="btn sub" id="tRec">전적</button><button class="btn sub" id="tSnd">소리</button></div>
    <p class="muted" style="margin-top:10px;text-align:center">원목 텍스처·효과음: 첨부 무료 에셋(Kenney CC0)</p>`);
  $('#nm').onchange = e => { myName = e.target.value.trim().slice(0, 10) || myName; ls.set('ck_name', myName); };
  document.querySelectorAll('.mode').forEach(b => b.onclick = () => { sel.mode = b.dataset.m; ls.set('ck_mode', sel.mode); SFX.play('select', 0.5); titleScreen(); });
  $('#tAI').onclick = () => setupAI();
  $('#tHot').onclick = () => setupHot();
  $('#tOn').onclick = () => setupOnline();
  $('#tJoin').onclick = () => joinPrompt();
  $('#tRule').onclick = () => rulesScreen(titleScreen);
  $('#tRec').onclick = () => recordsScreen(); $('#tSnd').onclick = () => soundScreen(titleScreen);
}
function nameSave() { const n = $('#nm'); if (n) { myName = n.value.trim().slice(0, 10) || myName; ls.set('ck_name', myName); } }
function colorPicker(cur, taken) { return `<div class="cols">${DISC_COLORS.map(c => `<button class="col ${c.id === cur ? 'sel' : ''} ${taken.includes(c.id) && c.id !== cur ? 'tk' : ''}" data-c="${c.id}" style="background:${c.css}" title="${c.name}"></button>`).join('')}</div>`; }
function countSeg(cb) {
  const ids = MODE_ORDER.filter(id => MODES[id].ready && !MODES[id].teams);
  return `<h3>인원</h3><div class="seg" id="cnt">${ids.map(id => `<button data-m="${id}" class="${sel.mode === id ? 'sel' : ''}">${MODES[id].players}인 (${MODES[id].name})</button>`).join('')}</div>`;
}
function bindCount(redraw) { document.querySelectorAll('#cnt button').forEach(b => b.onclick = () => { sel.mode = b.dataset.m; ls.set('ck_mode', sel.mode); SFX.play('select', 0.5); redraw(); }); }
function setupAI() {
  nameSave(); if (!MODES[sel.mode].ready) sel.mode = 'ffa3'; const m = MODES[sel.mode];
  openPanel(`<h2>AI 대전</h2>${countSeg()}<p style="margin-top:6px">나 + AI ${m.players - 1}명 · ${m.short}</p>
    <h3>내 원반 색</h3>${colorPicker(sel.color, [])}
    <h3>AI 실력</h3><div class="seg">${Object.keys(AI_LEVELS).map(k => `<button data-l="${k}" class="${sel.level === k ? 'sel' : ''}">${AI_LEVELS[k].name}</button>`).join('')}</div>
    <button class="btn" id="go">시작</button><button class="btn sub" id="back">뒤로</button>`);
  document.querySelectorAll('.col').forEach(b => b.onclick = () => { sel.color = b.dataset.c; ls.set('ck_color', sel.color); setupAI(); });
  document.querySelectorAll('.seg button[data-l]').forEach(b => b.onclick = () => { sel.level = b.dataset.l; ls.set('ck_level', sel.level); setupAI(); });
  bindCount(setupAI);
  $('#go').onclick = () => startLocal('ai', sel.mode, { color: sel.color, level: sel.level });
  $('#back').onclick = titleScreen;
}
function setupHot() {
  nameSave(); if (!MODES[sel.mode].ready) sel.mode = 'ffa3'; const m = MODES[sel.mode];
  openPanel(`<h2>한 폰으로</h2>${countSeg()}<p style="margin-top:6px">한 기기를 돌려 가며 ${m.players}명이 번갈아 쏩니다. 차례마다 시점이 그 사람 자리로 돌아가요.</p>
    <button class="btn" id="go">시작</button><button class="btn sub" id="back">뒤로</button>`);
  $('#go').onclick = () => startLocal('hotseat', sel.mode, {}); $('#back').onclick = titleScreen; bindCount(setupHot);
}
function autoColors(seats) {
  const used = seats.map(s => s.color).filter(Boolean);
  seats.forEach(s => { if (!s.color) { const c = DISC_COLORS.find(c => !used.includes(c.id)); s.color = c.id; used.push(c.id); } });
  return seats;
}
function startLocal(kind, modeId, opts) {
  G.lastLocalOpts = opts; leaveRoom(); G.kind = kind; closePanel();
  const m = MODES[modeId], seats = [];
  for (let i = 0; i < m.players; i++) {
    if (kind === 'ai') seats.push(i === 0 ? { id: MY_ID, name: myName, type: 'human', color: opts.color } : { id: 'ai' + i, name: 'AI ' + i, type: 'ai', level: opts.level });
    else seats.push({ id: 'local' + i, name: i === 0 ? myName : '플레이어 ' + (i + 1), type: 'human' });
  }
  G.st = null; G.animatedK = -1; G.anim = null;
  stepCamera(0, true);
  applyState(newMatch(modeId, autoColors(seats)));
  SFX.musicStart();
  stepCamera(0, true);
  toast(`${m.name} 시작! ${m.rules[1] || ''}`, false, 2600);
}
function rulesScreen(back) {
  const blocks = MODE_ORDER.filter(id => MODES[id].ready).map(id => `<h3>${MODES[id].name}</h3><ul>${MODES[id].rules.map(r => `<li>${r}</li>`).join('')}</ul>`).join('');
  openPanel(`<h2>게임 방법</h2><ul><li><b>위치</b>: 내 발사선(빛나는 호) 위의 원반을 끌어 옮겨요.</li><li><b>발사</b>: 화면 빈 곳을 누르고 <b>쏠 방향의 반대쪽으로 당겼다 놓으면</b> 튕겨 나가요. 많이 당길수록 세게.</li><li>가운데 기둥 8개는 고정돼 있고, 맞으면 튕겨 나와요.</li><li>점수: 홀 20 · 안쪽 15 · 중간 10 · 바깥 5 (선에 걸치면 낮은 점수)</li></ul>${blocks}<button class="btn" id="back">확인</button>`);
  $('#back').onclick = back;
}
function soundScreen(back) {
  SFX.init();
  const row = (id, label, v) => `<h3>${label} <b id="${id}V">${Math.round(v * 100)}%</b></h3><input type="range" class="rng" id="${id}" min="0" max="100" value="${Math.round(v * 100)}">`;
  openPanel(`<h2>소리 설정</h2>
    ${row('vH', '원반 충돌음 (기본 100%)', SFX.hitVol)}${row('vL', '원반 움직이는 소리 (기본 30%)', SFX.slideVol)}
    ${row('vB', '배경음 (기본 16%)', SFX.bgmVol)}${row('vS', '기타 효과음 · 버튼/홀/기둥 (기본 80%)', SFX.sfxVol)}
    <p class="muted" style="margin-top:8px">충돌음은 첨부 stone-on-stone 음원의 1번 '딱' 소리예요(세기에 따라 크기·높이만 달라져요). 충돌 순간 음악이 살짝 작아져 충돌음이 또렷하게 들려요.</p>
    <button class="btn sub" id="sTest">충돌음 들어보기</button><button class="btn sub" id="sDef">기본값으로</button><button class="btn" id="back">확인</button>`);
  const bind = (id, fn, test) => { $('#' + id).oninput = e => { fn(e.target.value / 100); $('#' + id + 'V').textContent = e.target.value + '%'; }; if (test) $('#' + id).onchange = test; };
  bind('vH', v => SFX.setHitVol(v), () => SFX.impact(70));
  bind('vL', v => SFX.setSlideVol(v), () => { SFX.slide(0.7, 90); setTimeout(() => SFX.slide(0, 0), 700); });
  bind('vB', v => SFX.setBgmVol(v)); bind('vS', v => SFX.setSfxVol(v), () => SFX.play('click'));
  $('#sTest').onclick = () => { [20, 55, 110].forEach((r, i) => setTimeout(() => SFX.impact(r), i * 350)); };
  $('#sDef').onclick = () => { SFX.setHitVol(1); SFX.setSlideVol(0.3); SFX.setBgmVol(0.16); SFX.setSfxVol(0.8); soundScreen(back); };
  $('#back').onclick = back;
}
function recordsScreen() {
  const list = JSON.parse(ls.get('ck_results', '[]'));
  const items = list.length ? list.map(r => { const d = new Date(r.at); const ps = r.players.slice().sort((a, b) => (a.rank || 9) - (b.rank || 9)).map(p => `${medal(p.rank)}${esc(p.name)}${p.me ? '(나)' : ''} ${r.mode === 'ffa3' ? '승점 ' + p.mp + '/' : ''}${p.total}점`).join(' · ');
    return `<div class="hist"><b>${MODES[r.mode] ? MODES[r.mode].name : r.mode}</b> ${r.online ? '온라인' : '로컬'} · ${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}<br>${ps}</div>`; }).join('') : '<p>아직 저장된 경기가 없어요.</p>';
  openPanel(`<h2>전적</h2>${items}<button class="btn" id="back">뒤로</button>${list.length ? '<button class="btn sub" id="clr">전적 지우기</button>' : ''}`);
  $('#back').onclick = titleScreen; if (list.length) $('#clr').onclick = () => { ls.set('ck_results', '[]'); recordsScreen(); };
}
function gameMenu() {
  openPanel(`<h2>메뉴</h2>${isOnline() ? `<p>방 코드 <b>${G.code}</b></p><button class="btn kakao" id="mInv">카카오톡으로 초대 링크 보내기</button>` : ''}
    <button class="btn sub" id="mSnd">소리 설정</button><button class="btn sub" id="mRule">게임 방법</button><button class="btn sub" id="mTab">점수판</button><button class="btn sub" id="mExit">나가기</button><button class="btn" id="mClose">계속하기</button>`);
  if (isOnline()) $('#mInv').onclick = invite;
  $('#mRule').onclick = () => rulesScreen(gameMenu); $('#mSnd').onclick = () => soundScreen(gameMenu);
  $('#mTab').onclick = () => { openPanel(`<h2>점수판</h2>${G.st.history.length ? scoreTable() : '<p>아직 끝난 라운드가 없어요.</p>'}<button class="btn" id="b">닫기</button>`); $('#b').onclick = closePanel; };
  $('#mExit').onclick = leave; $('#mClose').onclick = closePanel;
}
$('#bMenu').onclick = () => { SFX.play('click'); gameMenu(); };
$('#bSnd').onclick = () => { $('#bSnd').textContent = SFX.toggle() ? '🔊' : '🔇'; };
$('#bSnd').textContent = SFX.on ? '🔊' : '🔇';
$('#bView').onclick = () => { cam.top = !cam.top; ls.set('ck_top', cam.top ? '1' : '0'); if (G.st) viewGoal(cam.seat); SFX.play('click'); };
function leave() { SFX.slide(0, 0); leaveRoom(); G.st = null; G.anim = null; if (G.aimLocal) G.aimLocal.view.dispose(); G.aimLocal = null; syncViews([], []); setArc(null); hideAim(); history.replaceState(null, '', location.pathname); titleScreen(); }

// ---------- 온라인 ----------
function leaveRoom() { if (G.room) { try { G.room.send({ t: 'bye', id: MY_ID }); } catch (e) { } G.room.stop(); } G.room = null; G.code = null; clearInterval(G.watchT); }
function lobbyFrom(st) {
  const m = MODES[st.mode];
  return { v: 1, phase: 'lobby', mode: st.mode, host: st.host || MY_ID, seats: st.seats.map(s => s.dropped ? { id: s.id, name: s.name, type: 'human', color: s.color } : s), shotNo: 0, round: 0, turn: 0, left: zeros(m.players), twenty: zeros(m.players), board: [], ditch: [], total: zeros(m.players), mp: zeros(m.players), history: [] };
}
function setupOnline() {
  nameSave(); if (!MODES[sel.mode].ready) sel.mode = 'ffa3'; const m = MODES[sel.mode];
  openPanel(`<h2>온라인 방 만들기</h2>${countSeg()}<p style="margin-top:6px">최대 ${m.players}명 · ${m.short}<br><span class="muted">빈자리는 대기실에서 AI로 채울 수 있어요.</span></p>
    <h3>내 원반 색</h3>${colorPicker(sel.color, [])}
    <button class="btn kakao" id="go">방 만들기</button><button class="btn sub" id="back">뒤로</button>`);
  document.querySelectorAll('.col').forEach(b => b.onclick = () => { sel.color = b.dataset.c; ls.set('ck_color', sel.color); setupOnline(); });
  bindCount(setupOnline);
  $('#go').onclick = () => createRoom(); $('#back').onclick = titleScreen;
}
function createRoom() {
  nameSave(); const m = MODES[sel.mode]; leaveRoom();
  G.kind = 'online'; G.code = newRoomCode(); G.st = null;
  const seats = [{ id: MY_ID, name: myName, type: 'human', color: sel.color }];
  for (let i = 1; i < m.players; i++) seats.push({ type: 'open' });
  const st = lobbyFrom({ mode: sel.mode, seats, host: MY_ID });
  history.replaceState(null, '', '?room=' + G.code);
  connect(G.code, () => commit(st));
}
function joinPrompt() {
  nameSave();
  openPanel(`<h2>방 코드로 입장</h2><input class="tx" id="cd" maxlength="6" placeholder="예: K7P2QX" style="text-transform:uppercase;letter-spacing:4px;text-align:center;font-size:22px"><button class="btn" id="go">입장</button><button class="btn sub" id="back">뒤로</button>`);
  $('#go').onclick = () => { const c = $('#cd').value.trim().toUpperCase(); if (c.length < 4) return toast('방 코드를 확인해 주세요', true); joinRoom(c); };
  $('#back').onclick = titleScreen;
}
function joinRoom(code) {
  leaveRoom(); G.kind = 'online'; G.code = code; G.st = null;
  openPanel(`<h2>방 ${code} 입장 중…</h2><p>방 정보를 받아오는 중이에요.</p><button class="btn sub" id="back">취소</button>`);
  $('#back').onclick = leave;
  connect(code, () => {
    G.room.send({ t: 'join', id: MY_ID, name: myName, color: sel.color });
    setTimeout(() => {
      if (G.st || G.code !== code) return;
      openPanel(`<h2>방을 찾지 못했어요</h2><p>코드 <b>${code}</b> 방이 없거나 아직 열리지 않았어요.</p><button class="btn" id="r">다시 시도</button><button class="btn sub" id="b">처음으로</button>`);
      $('#r').onclick = () => joinRoom(code); $('#b').onclick = leave;
    }, 9000);
  });
  history.replaceState(null, '', '?room=' + code);
}
function connect(code, onReady) {
  G.room = new Room(code, null, MY_ID, onNetState, onNetEvent);
  ls.set('ck_lastRoom', code);
  G.room.start().then(() => onReady && onReady()).catch(() => { openPanel(`<h2>연결 실패</h2><p>인터넷 연결을 확인하고 다시 시도해 주세요.</p><button class="btn" id="r">다시 시도</button><button class="btn sub" id="b">처음으로</button>`); $('#r').onclick = () => joinRoom(code); $('#b').onclick = leave; });
  clearInterval(G.watchT); G.watchT = setInterval(netWatch, 3000);
}
function onNetState(st) {
  if (!G.room) return;
  const prev = G.st;
  if (G.anim) { G.pending = st; return; }
  if (prev && st.phase !== 'lobby' && prev.phase === 'play' && st.shotNo === prev.shotNo + 1 && G.animatedK !== prev.shotNo && st.last && st.last.shot) {
    // 발사 이벤트를 놓쳤으면 확정 상태의 샷으로 재생 후 반영
    G.pending = st; startAnim(st.last.shot, st.last.seat, prev.shotNo, false); return;
  }
  if (G.waitFor && st.shotNo >= G.waitFor) G.waitFor = 0;
  if (st.phase === 'lobby' || !prev || prev.phase === 'lobby' || st.shotNo !== (prev && prev.shotNo) || st.phase !== prev.phase || JSON.stringify(st.seats) !== JSON.stringify(prev.seats) || st.round !== prev.round) {
    if (st.phase !== 'lobby' && $('#ov') && !$('#ov').classList.contains('hide') && (!prev || prev.phase === 'lobby')) closePanel();
    if (prev && prev.phase !== 'lobby' && st.phase === 'play' && prev.shotNo === st.shotNo && prev.round === st.round && prev.phase === st.phase && G.aimLocal && seatIsMineIn(st, st.turn)) { G.st = st; renderHUD(); return; } // 좌석 정보만 바뀜 → 조준 유지
    applyState(st);
  }
}
function seatIsMineIn(st, i) { const s = st.seats[i]; return s && s.type === 'human' && s.id === MY_ID; }
function onNetEvent(ev) {
  if (ev.t === 'net') { if (!ev.ok) toast('연결이 끊겼어요. 다시 연결 중…', true, 2500); else if (G.st) { toast('연결됨', false, 900); G.room.send({ t: 'join', id: MY_ID, name: myName, color: sel.color }); } return; }
  if (ev.id) G.lastSeen[ev.id] = Date.now();
  const st = G.st; if (!st) return;
  if (ev.t === 'join' && actingHost()) hostJoin(ev);
  else if (ev.t === 'color' && actingHost() && st.phase === 'lobby') { const s2 = JSON.parse(JSON.stringify(st)); const i = s2.seats.findIndex(s => s.id === ev.id); if (i >= 0 && !s2.seats.some((s, j) => j !== i && s.color === ev.color)) { s2.seats[i].color = ev.color; commit(s2); } }
  else if (ev.t === 'bye' && actingHost() && st.phase === 'lobby') { const s2 = JSON.parse(JSON.stringify(st)); const i = s2.seats.findIndex(s => s.id === ev.id && s.type === 'human'); if (i > 0) { s2.seats[i] = { type: 'open' }; commit(s2); } }
  else if (ev.t === 'shot' && st.phase === 'play' && ev.k === st.shotNo && !G.anim && !seatIsMine(st.turn)) startAnim(ev.shot, st.turn, ev.k, false);
  else if (ev.t === 'aim' && st.phase === 'play' && ev.k === st.shotNo && !G.anim && !seatIsMine(st.turn)) {
    if (!G.ghost) { const v = new DiscView(); v.setOwner(st.turn, 2); G.ghost = { view: v }; }
    Object.assign(G.ghost, { x: ev.x, y: ev.y, dx: ev.dx, dy: ev.dy, p: ev.p });
  }
  if (ev.t === 'hb' || ev.t === 'join') renderHUDSoon();
}
let hudT = 0; function renderHUDSoon() { clearTimeout(hudT); hudT = setTimeout(() => { if (G.st && G.st.phase !== 'lobby') renderHUD(); else if (G.st) renderLobby(); }, 200); }
function hostJoin(ev) {
  const s2 = JSON.parse(JSON.stringify(G.st)); let i = s2.seats.findIndex(s => s.id === ev.id);
  if (i >= 0) { // 재접속: 끊겨서 AI가 대신하던 자리를 돌려줌
    const s = s2.seats[i]; if (s.type === 'ai' && s.dropped) { s.type = 'human'; delete s.dropped; delete s.level; s.name = ev.name || s.name; commit(s2); }
    else if (s.name !== ev.name && ev.name) { s.name = ev.name; commit(s2); }
    return;
  }
  if (s2.phase !== 'lobby') return; // 경기 중 새 참가 불가(관전)
  i = s2.seats.findIndex(s => s.type === 'open'); if (i < 0) return;
  const used = s2.seats.map(s => s.color).filter(Boolean);
  s2.seats[i] = { id: ev.id, name: ev.name || '손님', type: 'human', color: used.includes(ev.color) ? (DISC_COLORS.find(c => !used.includes(c.id)) || {}).id : ev.color };
  SFX.play('confirm', 0.6); commit(s2);
}
function watchDrop(seat) { G.dropSeat = seat; G.dropSince = Date.now(); }
function netWatch() {
  const st = G.st; if (!st || !G.room) return;
  if (st.phase === 'play' && actingHost()) {
    const s = st.seats[st.turn];
    // 차례인 사람이 25초 이상 연결 없음 → AI가 대신 (재접속하면 자리 복귀)
    const seen = Math.max(G.lastSeen[s.id] || 0, G.dropSince || 0);
    if (s.type === 'human' && s.id !== MY_ID && seen && Date.now() - seen > 25000) {
      const s2 = JSON.parse(JSON.stringify(st)); Object.assign(s2.seats[st.turn], { type: 'ai', dropped: true, level: 'normal' }); toast(`${s.name} 님 연결 끊김 — 돌아올 때까지 AI가 대신해요`, true, 2600); commit(s2);
    }
  }
  // 방장이 나가도 멈추지 않게: 새로 맡게 된 사람이 AI 차례·다음 라운드를 이어받음
  if (st.phase === 'play' && !G.anim && st.seats[st.turn].type === 'ai' && actingHost() && G.aiK !== st.shotNo) { G.aiK = st.shotNo; const k = st.shotNo; G.aiTimer = setTimeout(() => runAI(k), 300); }
  if (st.phase === 'roundEnd' && actingHost() && G.roundEndAt && Date.now() - G.roundEndAt > 9000) { G.roundEndAt = 0; closePanel(); commit(continueRound(st)); }
  if (st.phase !== 'lobby') renderHUD(); else renderLobby();
}
function renderLobby() {
  if (!G.st || G.st.phase !== 'lobby') return;
  const st = G.st, m = MODES[st.mode], host = actingHost(), mine = st.seats.findIndex(s => s.id === MY_ID);
  const taken = st.seats.map(s => s.color).filter(Boolean);
  const rows = st.seats.map((s, i) => {
    const C = s.color ? colorById(s.color) : null, seatName = ['아래', '왼쪽', '위'][i === 1 && m.players === 2 ? 2 : i];
    let who, act = '';
    if (s.type === 'open') { who = '<span class="muted">참가 대기 중…</span>'; if (host) act = `<button class="ai" data-ai="${i}">AI로 채우기</button>`; }
    else if (s.type === 'ai') { who = `${esc(s.name)} 🤖<small>${AI_LEVELS[s.level || 'normal'].name}</small>`; if (host) act = `<button class="ai" data-ai="${i}">실력 변경</button><button class="ai" data-open="${i}">비우기</button>`; }
    else who = `${esc(s.name)}${s.id === MY_ID ? ' (나)' : ''}${s.id === st.host ? ' 👑' : ''}<small>${alive(s.id) ? '접속 중' : '연결 끊김'}</small>`;
    return `<div class="seat"><span class="dot" style="background:${C ? C.css : '#555'}"></span><div class="who"><small>${i + 1}번 자리 · ${seatName}</small>${who}</div>${act}</div>`;
  }).join('');
  const full = st.seats.every(s => s.type !== 'open');
  const modeSw = host ? `<div class="seg" id="lMode">${MODE_ORDER.filter(id => MODES[id].ready).map(id => `<button data-m="${id}" class="${st.mode === id ? 'sel' : ''}">${MODES[id].name}</button>`).join('')}</div>` : '';
  openPanel(`<h2>${m.name} 대기실</h2>${modeSw}<p class="muted" style="margin-top:8px">방 코드</p><div class="code">${G.code}</div>
    <button class="btn kakao" id="lK">카카오톡으로 초대</button><div class="row"><button class="btn sub" id="lS">링크 공유</button><button class="btn sub" id="lC">코드 복사</button></div>
    <h3>참가자 ${st.seats.filter(s => s.type !== 'open').length}/${m.players}</h3>${rows}
    ${mine >= 0 ? `<h3>내 원반 색</h3>${colorPicker(st.seats[mine].color, taken)}` : ''}
    ${host ? `<button class="btn" id="lGo" ${full ? '' : 'disabled'}>${full ? '경기 시작' : '자리가 다 차면 시작할 수 있어요'}</button>` : '<p class="muted" style="margin-top:10px">방장이 시작하면 바로 경기가 열려요.</p>'}
    <button class="btn sub" id="lX">나가기</button>`);
  $('#lK').onclick = invite; $('#lS').onclick = () => shareLink(); $('#lC').onclick = () => copyText(G.code);
  $('#lX').onclick = leave;
  document.querySelectorAll('.col').forEach(b => b.onclick = () => {
    const c = b.dataset.c; if (taken.includes(c) && st.seats[mine].color !== c) return toast('다른 사람이 고른 색이에요', true);
    sel.color = c; ls.set('ck_color', c); SFX.play('select', 0.5);
    if (host) { const s2 = JSON.parse(JSON.stringify(st)); s2.seats[mine].color = c; commit(s2); } else G.room.send({ t: 'color', id: MY_ID, color: c });
  });
  document.querySelectorAll('[data-ai]').forEach(b => b.onclick = () => {
    const i = +b.dataset.ai, s2 = JSON.parse(JSON.stringify(st)), cur = s2.seats[i], lv = ['easy', 'normal', 'hard'];
    if (cur.type === 'open') s2.seats[i] = { id: 'ai' + i, name: 'AI ' + i, type: 'ai', level: 'normal' };
    else cur.level = lv[(lv.indexOf(cur.level) + 1) % 3];
    autoColors(s2.seats); commit(s2);
  });
  document.querySelectorAll('#lMode button').forEach(b => b.onclick = () => {
    const id = b.dataset.m; if (id === st.mode) return;
    const n = MODES[id].players, s2 = JSON.parse(JSON.stringify(st));
    let seats = s2.seats.slice(0, n);
    if (s2.seats.length > n) { const extra = s2.seats.slice(n).filter(x => x.type === 'human'); extra.forEach(x => { const i = seats.findIndex(y => y.type !== 'human' && y.id !== st.host); if (i > 0) seats[i] = x; }); }
    while (seats.length < n) seats.push({ type: 'open' });
    s2.seats = seats; s2.mode = id; sel.mode = id; ls.set('ck_mode', id); SFX.play('select', 0.5); commit(lobbyFrom(s2));
  });
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const s2 = JSON.parse(JSON.stringify(st)); s2.seats[+b.dataset.open] = { type: 'open' }; commit(s2); });
  if (host && full) $('#lGo').onclick = () => { closePanel(); const seats = autoColors(JSON.parse(JSON.stringify(st.seats))); const ns = newMatch(st.mode, seats); ns.host = st.host; commit(ns); };
}
function roomLink() { return location.origin + location.pathname + '?room=' + G.code; }
function invite() {
  const link = roomLink(), m = mode();
  try {
    if (window.Kakao && Kakao.isInitialized && Kakao.isInitialized()) {
      const img = new URL('og.jpg', location.href).href;
      Kakao.Share.sendDefault({ objectType: 'feed', content: { title: `CROKINOLE ARENA — ${m.name} 초대`, description: `방 코드 ${G.code} · 링크를 누르면 바로 입장`, imageUrl: img, link: { mobileWebUrl: link, webUrl: link } }, buttons: [{ title: '바로 입장하기', link: { mobileWebUrl: link, webUrl: link } }] });
      return;
    }
  } catch (e) { }
  shareLink();
}
function shareLink() { const link = roomLink(); if (navigator.share) navigator.share({ title: '크로키놀 초대', text: `크로키놀 한 판 해요! 방 코드 ${G.code}`, url: link }).catch(() => { }); else copyText(link); }
function copyText(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('복사했어요')).catch(() => { prompt('복사해서 보내 주세요', t); }); }

// ---------- 메인 루프 ----------
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  stepAnim(dt);
  if (!G.anim) {
    views.forEach((v, i) => { const b = G.st && G.st.board[i]; if (b) v.place(b.x, b.y, dt); });
    if (G.aimLocal) { const A = G.aimLocal, bl = G.st && placeBlocked(G.st.board, A.x, A.y); A.view.place(A.x, A.y, dt); world.ring.visible = true; world.ring.position.copy(W(A.x, A.y, 0.05)); world.ring.material.color.set(bl ? 0xff5a4a : 0xfff1d6); world.ring.material.opacity = 0.5 + 0.35 * Math.sin(now / 220); showAim(A.x, A.y, A.dx, A.dy, A.p); }
    else if (G.ghost && G.ghost.x != null) { const H = G.ghost; H.view.place(H.x, H.y, dt); showAim(H.x, H.y, H.dx, H.dy, H.p); world.ring.visible = false; }
  }
  stepCamera(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (G.st) viewGoal(cam.seat); else viewGoal(0); }
addEventListener('resize', resize);

// ---------- 시작 ----------
(async function boot() {
  try {
    const [oak, wal, waln] = await Promise.all([loadTex(TEX.oak), loadTex(TEX.walnut), loadTex(TEX.walnutN)]);
    oakTex = oak; oakTex.colorSpace = THREE.SRGBColorSpace; oakTex.anisotropy = ANISO;
    walnutTex = wal; walnutTex.colorSpace = THREE.SRGBColorSpace; walnutTex.wrapS = walnutTex.wrapT = THREE.RepeatWrapping; walnutTex.repeat.set(1 / 26, 1 / 52); walnutTex.anisotropy = ANISO;
    walnutN = waln; walnutN.wrapS = walnutN.wrapT = THREE.RepeatWrapping; walnutN.repeat.copy(walnutTex.repeat);
    buildBoard(oak.image); buildAimGfx();
  } catch (e) { $('#ldTxt').textContent = '텍스처를 불러오지 못했어요: ' + e; return; }
  resize(); viewGoal(0); stepCamera(0, true);
  G.st = null; buildSeatMarks();
  requestAnimationFrame(loop);
  $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 450);
  const q = new URLSearchParams(location.search), rc = q.get('room');
  if (rc) joinRoom(rc.toUpperCase()); else titleScreen();
  window.__ck = { G, scene, camera, startLocal, fire, MODES }; // 테스트용
})();
