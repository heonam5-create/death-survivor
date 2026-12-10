// 3D 렌더링 모듈: 원목 보드, 주사위, 조명/그림자, 카메라 연출, 조준 화살표
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../lib/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../lib/RoomEnvironment.js';
import { FACE_VALUES } from './physics.js';
import { zoneAt } from './board.js';

export const PLAYER_COLORS = [
  { name: '크림슨', body: '#8e1a22', pip: '#f3ead8', css: '#c0343d' },
  { name: '네이비', body: '#1b3566', pip: '#f3ead8', css: '#3d6bc4' },
  { name: '포레스트', body: '#1d553a', pip: '#f3ead8', css: '#3f9a6b' },
  { name: '아이보리', body: '#ece3cf', pip: '#1b1b1b', css: '#e8dcc0' },
];

const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

export class Scene3D {
  constructor(container) {
    this.container = container;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.mobile = matchMedia('(pointer: coarse)').matches;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 2)); // 모바일 GPU 부담 줄여 끊김 방지
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.95;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);

    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color('#15110e');
    s.fog = new THREE.Fog('#15110e', 70, 140);
    const pm = new THREE.PMREMGenerator(r);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 300);
    this.hemi = new THREE.HemisphereLight('#fff3e0', '#2a1d14', 0.55); s.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight('#ffe8c8', 2.4);
    key.position.set(-14, 34, -6);
    key.castShadow = true;
    const sm = this.mobile ? 1024 : 2048;
    key.shadow.mapSize.set(sm, sm);
    key.shadow.camera.left = -24; key.shadow.camera.right = 24; key.shadow.camera.top = 24; key.shadow.camera.bottom = -24;
    key.shadow.camera.near = 5; key.shadow.camera.far = 90;
    key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
    s.add(key); s.add(key.target);
    const rim = new THREE.DirectionalLight('#9fb8ff', 0.35); rim.position.set(18, 14, 40); s.add(rim);
    // 테이블 위 따뜻한 스포트
    const spot = this.spot = new THREE.SpotLight('#ffd9a8', 140, 80, 0.7, 0.6, 1.6);
    spot.position.set(4, 30, 8); s.add(spot); s.add(spot.target);

    this.diceMeshes = new Map();
    this.dieGeo = new RoundedBoxGeometry(1, 1, 1, 4, 0.13);
    this.diceMats = [];
    this.camState = { pos: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0, follow: null, followW: 0 };
    this.tmp = new THREE.Vector3();
    this.clock = new THREE.Clock();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  async loadTextures() {
    try { await Promise.race([Promise.all([document.fonts.load('700 40px Cinzel'), document.fonts.load('700 40px "Cormorant Garamond"')]), new Promise(r => setTimeout(r, 2500))]); } catch { }
    const [birch, gold, walnut, ply] = await Promise.all(['birch', 'maple_gold', 'walnut', 'ply_edge'].map(n => loadImg(`assets/textures/${n}.jpg`)));
    this.img = { birch, gold, walnut, ply };
    const tl = (img, rep) => {
      const t = img ? new THREE.Texture(img) : new THREE.Texture();
      t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8; if (rep) t.repeat.set(rep[0], rep[1]);
      return t;
    };
    this.tex = { walnut: tl(walnut, [6, 6]), ply: tl(ply) };
    this.tex.walnut.wrapS = this.tex.walnut.wrapT = THREE.MirroredRepeatWrapping; // 이음새 숨김
    // 테이블
    const table = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshStandardMaterial({ map: this.tex.walnut, roughness: 0.62, metalness: 0.0, color: '#b9a597' }));
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
    this.scene.add(table);
    for (let i = 0; i < 4; i++) this.diceMats.push(this.makeDiceMaterials(PLAYER_COLORS[i]));
  }

  makeDiceMaterials(col) {
    const mats = [], outMats = [];
    for (let f = 0; f < 6; f++) {
      const v = FACE_VALUES[f];
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const g = cv.getContext('2d');
      g.fillStyle = col.body; g.fillRect(0, 0, 256, 256);
      // 은은한 재질 노이즈
      const id = g.getImageData(0, 0, 256, 256);
      for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 6; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
      g.putImageData(id, 0, 0);
      const bump = document.createElement('canvas'); bump.width = bump.height = 128;
      const bg = bump.getContext('2d'); bg.fillStyle = '#fff'; bg.fillRect(0, 0, 128, 128);
      const P = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.27, .23], [.73, .23], [.27, .5], [.73, .5], [.27, .77], [.73, .77]] }[v];
      const pr = v === 1 ? 30 : 22;
      for (const [x, y] of P) {
        const cx = x * 256, cy = y * 256;
        const gr = g.createRadialGradient(cx - pr * 0.25, cy - pr * 0.25, 1, cx, cy, pr);
        gr.addColorStop(0, col.pip); gr.addColorStop(0.75, col.pip); gr.addColorStop(1, shade(col.pip, -0.35));
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, pr, 0, Math.PI * 2); g.fill();
        g.strokeStyle = shade(col.body, -0.45); g.lineWidth = 3; g.stroke();
        bg.fillStyle = '#000'; bg.beginPath(); bg.arc(cx / 2, cy / 2, pr / 2, 0, Math.PI * 2); bg.fill();
      }
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
      const bmap = new THREE.CanvasTexture(bump);
      const m = new THREE.MeshPhysicalMaterial({ map, bumpMap: bmap, bumpScale: 0.6, roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18 });
      mats.push(m);
      const om = m.clone(); om.color = new THREE.Color('#5a5a5a'); om.roughness = 0.7; om.clearcoat = 0; outMats.push(om);
    }
    return { mats, outMats };
  }

  // ── 보드 생성 ──
  buildBoard(board) {
    if (this.boardGroup) { this.scene.remove(this.boardGroup); this.boardGroup.traverse(o => { o.geometry?.dispose?.(); }); }
    const grp = this.boardGroup = new THREE.Group();
    this.board = board;
    const B = board.bounds, W = B.maxX - B.minX, H = B.maxZ - B.minZ;
    // 윗면 텍스처: 보드 전체를 위에서 본 한 장의 캔버스 (나무결 + 구역 칠 + 각인 선 + 배수 표시)
    const S = 80; // px / unit
    const cv = document.createElement('canvas'); cv.width = Math.round(W * S); cv.height = Math.round(H * S);
    const g = cv.getContext('2d');
    const toC = (x, z) => [(B.maxX - x) * S, (B.maxZ - z) * S];
    const pat = {
      birch: this.img.birch ? g.createPattern(this.img.birch, 'repeat') : '#e5cfa6',
      gold: this.img.gold ? g.createPattern(this.img.gold, 'repeat') : '#d4a866',
      pad: this.img.gold ? g.createPattern(this.img.gold, 'repeat') : '#d4a866',
      paintBlue: '#284f86', paintNavy: '#1d3561',
    };
    g.fillStyle = pat.birch; g.fillRect(0, 0, cv.width, cv.height);
    const path = (pts) => { g.beginPath(); pts.forEach((p, i) => { const [cx, cy] = toC(p[0], p[1]); i ? g.lineTo(cx, cy) : g.moveTo(cx, cy); }); g.closePath(); };
    const line = '#5b2015';
    for (const zn of board.zones) {
      const fill = zn.pieces[0].fill;
      // 조각별 채움 (나무결/도색)
      g.save(); path(zn.outline); g.fillStyle = pat[fill] || pat.birch; g.fill();
      if (fill.startsWith('paint')) { // 도색면에도 나무결이 은은히 비치게
        g.globalAlpha = 0.16; g.fillStyle = pat.birch; g.fill(); g.globalAlpha = 1;
      }
      if (fill === 'gold') { g.globalAlpha = 0.12; g.fillStyle = '#7a4a1c'; g.fill(); g.globalAlpha = 1; }
      // 안쪽 각인선 (가장자리에서 0.38 안쪽)
      g.clip();
      g.strokeStyle = fill.startsWith('paint') ? 'rgba(240,230,210,0.75)' : line;
      g.lineWidth = 0.42 * S * 2 + 3; g.stroke();
      g.strokeStyle = pat[fill] || pat.birch; g.lineWidth = 0.42 * S * 2 - 3; g.stroke();
      if (fill.startsWith('paint')) { g.strokeStyle = pat[fill]; g.globalAlpha = 1; g.stroke(); }
      g.restore();
    }
    // 출발선
    g.save(); g.setLineDash([0.3 * S, 0.22 * S]); g.lineWidth = 4; g.strokeStyle = board.id === 'B' ? 'rgba(245,236,214,0.9)' : line;
    if (board.launchLine.z !== undefined) {
      const ll = board.zones.find(z => z.key === 'x0').outline;
      const zz = 6.5; g.beginPath(); const [a1, b1] = toC(-8, zz), [a2, b2] = toC(8, zz); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke(); void ll;
    } else {
      const { arcR, C } = board.launchLine; g.beginPath();
      for (let i = 0; i <= 30; i++) { const t = -0.43 + 0.86 * i / 30; const [cx, cy] = toC(C[0] + arcR * Math.sin(t), C[1] + arcR * Math.cos(t)); i ? g.lineTo(cx, cy) : g.moveTo(cx, cy); }
      g.stroke();
    }
    g.restore();
    // 배수 표시 + 주사위 아이콘
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const zn of board.zones) {
      if (!zn.label) continue;
      const [cx, cy] = toC(zn.labelAt[0], zn.labelAt[1]);
      const paint = zn.pieces[0].fill.startsWith('paint');
      g.fillStyle = paint ? 'rgba(245,236,214,0.95)' : 'rgba(92,30,16,0.92)';
      g.font = `700 ${1.25 * S}px Cinzel, "Times New Roman", serif`;
      g.fillText(zn.label, cx, cy);
      drawDieIcon(g, cx + 1.55 * S, cy, 0.5 * S, g.fillStyle);
    }
    // 각인 타이틀
    g.save();
    const [tx, ty] = toC(board.title.at[0], board.title.at[1]);
    g.translate(tx, ty); g.rotate(board.title.rot);
    g.font = `700 ${0.7 * S}px Cinzel, "Times New Roman", serif`;
    g.fillStyle = 'rgba(80,28,16,0.8)';
    g.fillText("TUMBLIN' DICE", 0, 0);
    g.restore();
    const topTex = new THREE.CanvasTexture(cv); topTex.colorSpace = THREE.SRGBColorSpace; topTex.anisotropy = 8;
    this.boardCanvas = cv;

    // 지오메트리: 윗면(그룹0) + 옆면(그룹1)
    const pos = [], uv = [], nor = [], idxTop = [], idxSide = [];
    let vi = 0;
    const addV = (x, y, z, u, v, n) => { pos.push(x, y, z); uv.push(u, v); nor.push(...n); return vi++; };
    for (const p of board.solids) {
      const n = p.poly.length;
      // 윗면 법선
      const a = [p.poly[0][0], p.tops[0], p.poly[0][1]], b = [p.poly[1][0], p.tops[1], p.poly[1][1]], c = [p.poly[2][0], p.tops[2], p.poly[2][1]];
      let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const flip = ny < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      const L = Math.hypot(nx, ny, nz); const tn = [nx / L, ny / L, nz / L];
      const base = vi;
      for (let i = 0; i < n; i++) addV(p.poly[i][0], p.tops[i], p.poly[i][1], (B.maxX - p.poly[i][0]) / W, (p.poly[i][1] - B.minZ) / H, tn);
      for (let i = 1; i < n - 1; i++) flip ? idxTop.push(base, base + i + 1, base + i) : idxTop.push(base, base + i, base + i + 1);
      // 옆면
      let cxm = 0, czm = 0; p.poly.forEach(q => { cxm += q[0]; czm += q[1]; }); cxm /= n; czm /= n;
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, [x0, z0] = p.poly[i], [x1, z1] = p.poly[j];
        const len = Math.hypot(x1 - x0, z1 - z0);
        let sx = z1 - z0, sz = -(x1 - x0); const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        if (sx * ((x0 + x1) / 2 - cxm) + sz * ((z0 + z1) / 2 - czm) < 0) { sx = -sx; sz = -sz; }
        const sn = [sx, 0, sz];
        const yb = 0.0, y0 = p.tops[i], y1 = p.tops[j];
        const vs = 1 / 1.4;
        const q0 = addV(x0, yb, z0, acc / 4, yb * vs, sn), q1 = addV(x1, yb, z1, (acc + len) / 4, yb * vs, sn);
        const q2 = addV(x1, y1, z1, (acc + len) / 4, y1 * vs, sn), q3 = addV(x0, y0, z0, acc / 4, y0 * vs, sn);
        // 바깥을 향하도록 감기 방향 결정
        const ex = x1 - x0, ez = z1 - z0; // edge
        const cross = ex * sz - ez * sx; // (edge x up) · n 부호
        if (cross > 0) idxSide.push(q0, q1, q2, q0, q2, q3); else idxSide.push(q0, q2, q1, q0, q3, q2);
        acc += len;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex([...idxTop, ...idxSide]);
    geo.addGroup(0, idxTop.length, 0); geo.addGroup(idxTop.length, idxSide.length, 1);
    const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.55, metalness: 0, color: '#d8c6a6' });
    const sideTex = this.tex.ply.clone(); sideTex.needsUpdate = true; sideTex.wrapS = sideTex.wrapT = THREE.RepeatWrapping;
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.75, color: '#e6d2b0' });
    const mesh = new THREE.Mesh(geo, [topMat, sideMat]);
    mesh.castShadow = true; mesh.receiveShadow = true;
    grp.add(mesh);
    // 말뚝 (진한 월넛 버섯 모양)
    const pegMat = new THREE.MeshPhysicalMaterial({ color: '#3b1d12', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    const stem = new THREE.CylinderGeometry(0.26, 0.3, 1.25, 20), cap = new THREE.SphereGeometry(0.4, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
    for (const pg of board.pegs) {
      const m1 = new THREE.Mesh(stem, pegMat); m1.position.set(pg.x, pg.y + 0.6, pg.z);
      const m2 = new THREE.Mesh(cap, pegMat); m2.position.set(pg.x, pg.y + 1.13, pg.z);
      for (const m of [m1, m2]) { m.castShadow = true; m.receiveShadow = true; grp.add(m); }
    }
    // 받침 다리 그림자용 어두운 접지면
    this.scene.add(grp);
    this.fitCamera(true);
  }

  // ── 주사위 ──
  addDie(id, colorIdx) {
    const m = new THREE.Mesh(this.dieGeo, this.diceMats[colorIdx].mats);
    m.castShadow = true; m.receiveShadow = true;
    m.userData = { colorIdx, out: false };
    this.scene.add(m);
    this.diceMeshes.set(id, m);
    return m;
  }
  setDieOut(id, out) {
    const m = this.diceMeshes.get(id); if (!m || m.userData.out === out) return;
    m.userData.out = out;
    m.material = out ? this.diceMats[m.userData.colorIdx].outMats : this.diceMats[m.userData.colorIdx].mats;
  }
  removeDie(id) { const m = this.diceMeshes.get(id); if (m) { this.scene.remove(m); this.diceMeshes.delete(id); } }
  clearDice() { for (const id of [...this.diceMeshes.keys()]) this.removeDie(id); }
  syncDie(id, s) {
    const m = this.diceMeshes.get(id); if (!m) return;
    m.position.set(s.x, s.y, s.z); m.quaternion.set(s.qx, s.qy, s.qz, s.qw);
  }

  // ── 조준 화살표 ──
  showAim(from, dir, power, color) {
    if (!this.arrow) {
      const shape = new THREE.Shape();
      shape.moveTo(-0.16, 0); shape.lineTo(0.16, 0); shape.lineTo(0.16, 1); shape.lineTo(0.5, 1); shape.lineTo(0, 1.6); shape.lineTo(-0.5, 1); shape.lineTo(-0.16, 1); shape.closePath();
      const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI);
      geo.translate(0, 0, 0);
      this.arrowMat = new THREE.MeshBasicMaterial({ color: '#f2c879', transparent: true, opacity: 0.85, depthWrite: false });
      this.arrow = new THREE.Mesh(geo, this.arrowMat);
      this.arrow.renderOrder = 5;
      this.scene.add(this.arrow);
    }
    const a = this.arrow;
    a.visible = true;
    const len = 1.2 + power * 7.5;
    a.scale.set(1, 1, len / 1.6 * 1.6);
    a.position.set(from.x + dir.x * 0.8, from.y - 0.47, from.z + dir.z * 0.8);
    a.rotation.y = Math.atan2(dir.x, dir.z);
    this.arrowMat.color.set(color || '#f2c879').lerp(new THREE.Color('#ff5a3c'), Math.max(0, power - 0.65) * 1.6);
    this.showGuide(from, dir, power);
  }
  // 조준 보조선: 진행 방향을 보드 표면(계단 높이)을 따라 점선으로 표시 → 상대 주사위를 겨냥하기 쉽게
  showGuide(from, dir) {
    if (!this.guide) {
      this.guideGeo = new THREE.BufferGeometry();
      this.guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 160), 3));
      this.guide = new THREE.Points(this.guideGeo, new THREE.PointsMaterial({ color: '#fff3d6', size: 0.24, transparent: true, opacity: 0.85, depthWrite: false }));
      this.guide.renderOrder = 6; this.guide.frustumCulled = false;
      this.scene.add(this.guide);
    }
    const pos = this.guideGeo.attributes.position.array;
    let n = 0;
    for (let d = 1.6; d < 30 && n < 160; d += 0.45) {
      const x = from.x + dir.x * d, z = from.z + dir.z * d;
      const zn = this.board ? zoneAt(this.board, x, 99, z) : null;
      if (!zn) break; // 보드 끝에서 멈춤
      pos[n * 3] = x; pos[n * 3 + 1] = zn.top + 0.04; pos[n * 3 + 2] = z; n++;
    }
    this.guideGeo.setDrawRange(0, n);
    this.guideGeo.attributes.position.needsUpdate = true;
    this.guide.visible = true;
  }
  hideAim() { if (this.arrow) this.arrow.visible = false; if (this.guide) this.guide.visible = false; }

  // ── 카메라 ──
  resize() {
    const w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.fitCamera(true);
  }
  fitCamera(snap) {
    if (!this.board) return;
    const c = this.board.cam, B = this.board.bounds, cam = this.camera;
    const portrait = cam.aspect < 0.9;
    const look = new THREE.Vector3(0, 1.4, (B.minZ + B.maxZ) / 2 + (portrait ? 0.5 : 0.8));
    const dir = new THREE.Vector3(c.pos[0] - c.look[0], c.pos[1] - c.look[1], c.pos[2] - c.look[2]).normalize();
    dir.lerp(new THREE.Vector3(0, 1, -0.32).normalize(), portrait ? 0.45 : 0.18).normalize();
    // HUD(위)·조작부(아래)를 피해 보드 전체가 화면에 들어오는 최소 거리 탐색
    const corners = [];
    for (const p of this.board.solids) p.poly.forEach((q, i) => { corners.push(new THREE.Vector3(q[0], p.tops[i] + 0.6, q[1]), new THREE.Vector3(q[0], 0, q[1])); });
    for (const g of this.board.pegs) corners.push(new THREE.Vector3(g.x, g.y + 1.5, g.z));
    const yTop = portrait ? 0.7 : 0.8, yBot = portrait ? -0.78 : -0.84, xLim = 0.97;
    const fits = (d) => {
      cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let mnY = 9, mxY = -9, okX = true;
      for (const v of corners) { const p = v.clone().project(cam); if (Math.abs(p.x) > xLim || p.z > 1) okX = false; mnY = Math.min(mnY, p.y); mxY = Math.max(mxY, p.y); }
      return [okX && mxY - mnY <= yTop - yBot, mnY, mxY];
    };
    let lo = 8, hi = 160;
    for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (fits(m)[0]) hi = m; else lo = m; }
    // 세로 중앙 맞춤: 화면에서 보드 위아래 여백이 HUD 영역과 맞도록 시선점 이동
    for (let k = 0; k < 4; k++) {
      const r = fits(hi); if (!isFinite(r[1])) break; const mid = (r[1] + r[2]) / 2, want = (yTop + yBot) / 2;
      look.z += (mid - want) * (B.maxZ - B.minZ) * 0.5;
    }
    this.homePos = look.clone().addScaledVector(dir, hi * 1.02);
    this.homeLook = look;
    if (snap) { this.camState.pos.copy(this.homePos); this.camState.look.copy(this.homeLook); }
  }
  shake(amount) { this.camState.shake = Math.min(0.5, this.camState.shake + amount); }
  follow(target, weight = 0.5) { this.camState.follow = target; this.camState.followW = weight; }
  updateCamera(dt) {
    const cs = this.camState, k = 1 - Math.exp(-dt * 3.2);
    let wantLook = this.homeLook, wantPos = this.homePos;
    if (cs.follow) {
      const f = cs.follow;
      const w = cs.followW;
      wantLook = this.tmp.copy(this.homeLook).lerp(new THREE.Vector3(f.x, Math.max(0.5, f.y), f.z), w);
      wantPos = this.homePos.clone();
      wantPos.z += (f.z - this.homeLook.z) * w * 0.55;
      wantPos.x += (f.x - this.homeLook.x) * w * 0.5;
      if (f.y < 1.2) wantPos.y -= 4 * w; // 바닥 추적 시 살짝 낮게
    }
    if (this.idle) { // 메뉴 화면: 보드 주위를 천천히 도는 카메라
      this.idleT = (this.idleT || 0) + dt * 0.18;
      wantPos = this.homePos.clone(); wantPos.x += Math.sin(this.idleT) * 9; wantPos.y -= 3 + Math.cos(this.idleT * 0.7) * 2;
    }
    cs.pos.lerp(wantPos, k); cs.look.lerp(wantLook, k);
    this.camera.position.copy(cs.pos);
    if (cs.shake > 0.002) {
      const s = cs.shake;
      this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s * 0.6;
      cs.shake *= Math.exp(-dt * 11);
    }
    this.camera.lookAt(cs.look);
  }

  render(dt) {
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  // 화면 좌표 → 높이 y 평면 위 월드 좌표
  screenToPlane(cx, cy, y) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2((cx - rect.left) / rect.width * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(plane, p) ? p : null;
  }
  worldToScreen(v) {
    const p = new THREE.Vector3(v.x, v.y, v.z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (p.x + 1) / 2 * rect.width, y: rect.top + (1 - p.y) / 2 * rect.height, behind: p.z > 1 };
  }
}

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + amt)));
  return '#' + c.getHexString();
}

function drawDieIcon(g, cx, cy, s, col) {
  g.save(); g.strokeStyle = col; g.lineWidth = Math.max(2, s * 0.09);
  const r = s * 0.18;
  g.beginPath(); g.roundRect ? g.roundRect(cx - s / 2, cy - s / 2, s, s, r) : g.rect(cx - s / 2, cy - s / 2, s, s); g.stroke();
  g.fillStyle = col;
  for (const [x, y] of [[-.25, -.25], [.25, .25], [0, 0]]) { g.beginPath(); g.arc(cx + x * s, cy + y * s, s * 0.08, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
