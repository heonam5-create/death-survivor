// ===== 3D 물리 주사위 (three.js + cannon-es) =====
// 판정 결과는 게임 엔진이 먼저 정하고, 여기서는 물리 시뮬레이션이 끝난 뒤
// 실제로 위를 향한 면에 그 결과 숫자를 붙인다. (애니메이션 때문에 결과가 바뀌지 않음)
'use strict';
const Dice3D=(()=>{
 let L=null,loading=null,failed=false;const TEX={};
 function load(){
  if(L)return Promise.resolve(L);if(failed)return Promise.reject();
  if(!loading)loading=new Promise((res,rej)=>{if(window.D3LIB){L=window.D3LIB;return res(L)}
   const s=document.createElement('script');s.src='lib/d3lib.js?v=1';s.onload=()=>{L=window.D3LIB;L?res(L):(failed=true,rej())};s.onerror=()=>{failed=true;rej()};document.head.appendChild(s)});
  return loading;
 }
 function canGL(){try{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'))}catch(e){return false}}
 // ---------- 텍스처 (입체 눈/숫자: 높이맵 → 노멀맵) ----------
 function normalFromHeight(hc,strength){
  const w=hc.width,h=hc.height,src=hc.getContext('2d').getImageData(0,0,w,h).data;
  const out=document.createElement('canvas');out.width=w;out.height=h;const g=out.getContext('2d');const img=g.createImageData(w,h);const d=img.data;
  const H=(x,y)=>src[((Math.min(h-1,Math.max(0,y)))*w+Math.min(w-1,Math.max(0,x)))*4]/255;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const dx=(H(x+1,y)-H(x-1,y))*strength,dy=(H(x,y+1)-H(x,y-1))*strength;
   let nx=-dx,ny=dy,nz=1;const l=Math.hypot(nx,ny,nz);const i=(y*w+x)*4;d[i]=(nx/l*.5+.5)*255;d[i+1]=(ny/l*.5+.5)*255;d[i+2]=(nz/l*.5+.5)*255;d[i+3]=255}
  g.putImageData(img,0,0);return out;
 }
 const THEMES={p:{body:'#f3ead6',edge:'#d9cbb0',ink:'#2b1a10',one:'#b3201a'},m:{body:'#7d1712',edge:'#5a0f0b',ink:'#f6ecd8',one:'#ffd25a'},n:{body:'#e8e2f2',edge:'#c4b9d8',ink:'#24183a',one:'#5a2aa0'}};
 const PIPS={1:[[.5,.5]],2:[[.27,.27],[.73,.73]],3:[[.27,.27],[.5,.5],[.73,.73]],4:[[.27,.27],[.73,.27],[.27,.73],[.73,.73]],5:[[.27,.27],[.73,.27],[.5,.5],[.27,.73],[.73,.73]],6:[[.27,.25],[.73,.25],[.27,.5],[.73,.5],[.27,.75],[.73,.75]]};
 function mkCanvas(n){const c=document.createElement('canvas');c.width=c.height=n;return c}
 function baseFace(g,n,t,shape){
  const gr=g.createRadialGradient(n*.4,n*.35,n*.05,n*.5,n*.5,n*.75);gr.addColorStop(0,t.body);gr.addColorStop(1,t.edge);g.fillStyle=gr;g.fillRect(0,0,n,n);
 }
 // D6 면
 function d6Tex(v,theme){
  const key='d6'+v+theme;if(TEX[key])return TEX[key];const t=THEMES[theme];const n=256;
  const c=mkCanvas(n),g=c.getContext('2d');baseFace(g,n,t);
  const hc=mkCanvas(n),hg=hc.getContext('2d');hg.fillStyle='#fff';hg.fillRect(0,0,n,n);
  const r=v===1?n*.13:n*.085;
  PIPS[v].forEach(([x,y])=>{const px=x*n,py=y*n;
   // 색: 오목한 눈 (안쪽 어둡게, 윗면 가장자리 밝게)
   const pg=g.createRadialGradient(px+r*.25,py+r*.3,r*.1,px,py,r);const ink=v===1?t.one:t.ink;pg.addColorStop(0,shade(ink,-.35));pg.addColorStop(.75,ink);pg.addColorStop(1,shade(ink,.25));
   g.fillStyle=pg;g.beginPath();g.arc(px,py,r,0,7);g.fill();
   const hh=hg.createRadialGradient(px,py,0,px,py,r*1.08);hh.addColorStop(0,'#000');hh.addColorStop(.8,'#555');hh.addColorStop(1,'#fff');hg.fillStyle=hh;hg.beginPath();hg.arc(px,py,r*1.08,0,7);hg.fill()});
  return TEX[key]={c,n:normalFromHeight(hc,6)};
 }
 // 다면체 면 (숫자 새김)
 function polyTex(label,theme,shape,extra){
  const key='p'+shape+label+theme+(extra||'');if(TEX[key])return TEX[key];const t=THEMES[theme];const n=256;
  const c=mkCanvas(n),g=c.getContext('2d');baseFace(g,n,t);
  const hc=mkCanvas(n),hg=hc.getContext('2d');hg.fillStyle='#fff';hg.fillRect(0,0,n,n);
  const draw=(txt,x,y,size,rot)=>{[g,hg].forEach((cx,k)=>{cx.save();cx.translate(x,y);cx.rotate(rot||0);cx.font=`900 ${size}px "Jua","Apple SD Gothic Neo",Arial,sans-serif`;cx.textAlign='center';cx.textBaseline='middle';
    if(k===0){cx.fillStyle=shade(t.ink,.2);cx.fillText(txt,size*.03,size*.04);cx.fillStyle=t.ink;cx.fillText(txt,0,0)}else{cx.fillStyle='#000';cx.fillText(txt,0,0)}
    if((txt==='6'||txt==='9')&&k===0){cx.fillRect(-size*.22,size*.42,size*.44,size*.07)}cx.restore()})};
  if(shape==='d4'){extra.forEach(([txt,x,y,rot])=>draw(txt,x*n,y*n,n*.2,rot))}
  else{const cy=shape==='d20'?.57:.47;draw(String(label),n*.5,n*cy,shape==='d20'?n*.3:n*.34)}
  return TEX[key]={c,n:normalFromHeight(hc,5)};
 }
 function shade(hex,amt){let c=parseInt(hex.slice(1),16);let r=c>>16,g=(c>>8)&255,b=c&255;const f=amt<0?0:255,p=Math.abs(amt);r=Math.round((f-r)*p+r);g=Math.round((f-g)*p+g);b=Math.round((f-b)*p+b);return '#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1)}
 function texOf(T,tx){const m=new T.CanvasTexture(tx.c);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;const nm=new T.CanvasTexture(tx.n);return {m,nm}}
 function mat(T,tx){const {m,nm}=texOf(T,tx);return new T.MeshStandardMaterial({map:m,normalMap:nm,normalScale:new T.Vector2(1.2,1.2),roughness:.38,metalness:.02})}
 // 테이블 (나무)
 function tableTex(theme){
  const key='tbl'+theme;if(TEX[key])return TEX[key];const n=1024;const c=mkCanvas(n),g=c.getContext('2d');
  const base=theme==='m'?['#5a2219','#6a2a1e','#3e150f']:['#5a3a20','#6b4527','#4a2f19'];
  g.fillStyle=base[1];g.fillRect(0,0,n,n);
  const plank=n/5;
  for(let p=0;p<5;p++){const y0=p*plank;const hue=Math.random()*.12-.06;
   g.fillStyle=shade(base[1],hue);g.fillRect(0,y0,n,plank);
   for(let k=0;k<70;k++){const yy=y0+Math.random()*plank;const amp=2+Math.random()*6,fr=.004+Math.random()*.01,ph=Math.random()*6;
    g.strokeStyle=`rgba(${theme==='m'?'20,5,3':'30,15,5'},${.08+Math.random()*.18})`;g.lineWidth=.8+Math.random()*2.2;g.beginPath();
    for(let x=0;x<=n;x+=8){const y=yy+Math.sin(x*fr+ph)*amp;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()}
   if(Math.random()<.8){const kx=Math.random()*n,ky=y0+plank*(.3+Math.random()*.4);for(let r=18;r>2;r-=3){g.strokeStyle=`rgba(25,10,4,${.25})`;g.lineWidth=1.5;g.beginPath();g.ellipse(kx,ky,r*2.2,r,0,0,7);g.stroke()}}
   g.fillStyle='rgba(0,0,0,.55)';g.fillRect(0,y0,n,3);g.fillStyle='rgba(255,255,255,.06)';g.fillRect(0,y0+3,n,2)}
  const v=g.createRadialGradient(n/2,n/2,n*.2,n/2,n/2,n*.75);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.5)');g.fillStyle=v;g.fillRect(0,0,n,n);
  return TEX[key]=c;
 }
 // ---------- 주사위 모양 ----------
 const SHAPES={};
 function shapeOf(sides){
  const T=L.THREE,C=L.CANNON;if(SHAPES[sides])return SHAPES[sides];
  let geo,body,faces;// faces: [{n:Vector3(local), group}]
  if(sides===6){geo=new L.RoundedBoxGeometry(1,1,1,4,.13);body=new C.Box(new C.Vec3(.5,.5,.5));
   const N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];faces=N.map((v,i)=>({n:new T.Vector3(...v),g:i}));}
  else{
   let verts,polys;
   if(sides===20){const ig=new T.IcosahedronGeometry(.72,0);const P=ig.attributes.position;const pts=[];const idx=[];
    for(let i=0;i<P.count;i++){const v=new T.Vector3().fromBufferAttribute(P,i);let k=pts.findIndex(q=>q.distanceTo(v)<1e-4);if(k<0){pts.push(v);k=pts.length-1}idx.push(k)}
    verts=pts;polys=[];for(let i=0;i<idx.length;i+=3)polys.push([idx[i],idx[i+1],idx[i+2]]);}
   else if(sides===4){const s=.62;verts=[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]].map(a=>new T.Vector3(...a).multiplyScalar(s));polys=[[1,2,3],[0,3,2],[0,1,3],[0,2,1]];}
   else{ // d10 오각 트라페조헤드론
    const R=.62,e=.07;// 평면이 되도록 꼭짓점 높이 계산
    const ring=(k,up)=>{const a=(k*72+(up?0:36))*Math.PI/180;return new T.Vector3(Math.cos(a)*R,up?e:-e,Math.sin(a)*R)};
    const U0=ring(0,1),U1=ring(1,1),L0=ring(0,0);
    let lo=.1,hi=3;for(let it=0;it<60;it++){const h=(lo+hi)/2;const top=new T.Vector3(0,h,0);const nrm=new T.Vector3().subVectors(U0,top).cross(new T.Vector3().subVectors(L0,top));const d=nrm.dot(new T.Vector3().subVectors(U1,top));if(d>0)hi=h;else lo=h}
    const H=(lo+hi)/2;verts=[new T.Vector3(0,H,0),new T.Vector3(0,-H,0)];for(let k=0;k<5;k++)verts.push(ring(k,1));for(let k=0;k<5;k++)verts.push(ring(k,0));
    const U=k=>2+(k%5),Lw=k=>7+(k%5);polys=[];for(let k=0;k<5;k++){polys.push([0,U(k),Lw(k),U(k+1)]);polys.push([1,Lw(k),U(k+1),Lw(k+1)])}
    const s=.95/H;verts.forEach(v=>v.multiplyScalar(s*.72));}
   // 바깥 방향으로 정렬
   polys=polys.map(p=>{const c=new T.Vector3();p.forEach(i=>c.add(verts[i]));c.divideScalar(p.length);const n=new T.Vector3().subVectors(verts[p[1]],verts[p[0]]).cross(new T.Vector3().subVectors(verts[p[2]],verts[p[0]]));return n.dot(c)<0?[p[0]].concat(p.slice(1).reverse()):p});
   body=new C.ConvexPolyhedron({vertices:verts.map(v=>new C.Vec3(v.x,v.y,v.z)),faces:polys});
   // 렌더 지오메트리 (면마다 그룹 + UV)
   const pos=[],uv=[];geo=new T.BufferGeometry();faces=[];let vi=0;
   polys.forEach((p,fi)=>{const n=new T.Vector3().subVectors(verts[p[1]],verts[p[0]]).cross(new T.Vector3().subVectors(verts[p[2]],verts[p[0]])).normalize();
    const start=vi;let tris,uvs;
    if(p.length===3){tris=[[0,1,2]];uvs=[[.5,.95],[.06,.2],[.94,.2]]}
    else{tris=[[0,1,2],[0,2,3]];uvs=[[.5,1],[.08,.58],[.5,.02],[.92,.58]]}
    tris.forEach(t=>t.forEach(k=>{const v=verts[p[k]];pos.push(v.x,v.y,v.z);uv.push(...uvs[k]);vi++}));
    geo.addGroup(start*1,(vi-start),fi);faces.push({n,g:fi,poly:p})});
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
   // 평면 셰이딩
   const nn=[];for(let i=0;i<pos.length;i+=9){const a=new T.Vector3(pos[i],pos[i+1],pos[i+2]),b=new T.Vector3(pos[i+3],pos[i+4],pos[i+5]),c=new T.Vector3(pos[i+6],pos[i+7],pos[i+8]);const n=new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a)).normalize();for(let k=0;k<3;k++)nn.push(n.x,n.y,n.z)}
   geo.setAttribute('normal',new T.Float32BufferAttribute(nn,3));
   SHAPES[sides]={geo,body,faces,verts,polys};return SHAPES[sides];
  }
  return SHAPES[sides]={geo,body,faces};
 }
 // 면 번호 배정 → 재질 목록
 function materials(sides,theme,values,shp){
  const T=L.THREE;
  if(sides===6)return values.map(v=>mat(T,d6Tex(v,theme)));
  if(sides===4){// 각 면: 세 꼭짓점 근처에 '그 꼭짓점 맞은편 면' 숫자
   return shp.polys.map((p,fi)=>{const corner=[[.5,.78],[.22,.3],[.78,.3]];const ex=p.map((vi,k)=>{const opp=shp.polys.findIndex(q=>!q.includes(vi));const [x,y]=corner[k];const rot=[0,-2.09,2.09][k];return [String(values[opp]),x,1-y,rot]});return mat(T,polyTex(values[fi],theme,'d4',ex))});
  }
  return values.map(v=>mat(T,polyTex(v,theme,'d'+sides)));
 }
 // ---------- 던지기 ----------
 function throwDice(box,dice,opt){
  return load().then(()=>new Promise(resolve=>{
   const T=L.THREE,C=L.CANNON;const theme=opt.side||'n';
   const W=box.clientWidth,H=box.clientHeight;
   const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
   renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setSize(W,H);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
   renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
   box.appendChild(renderer.domElement);
   const scene=new T.Scene();
   const cam=new T.PerspectiveCamera(38,W/H,.1,100);cam.position.set(0,11.2,4.9);cam.lookAt(0,0,.4);cam.updateMatrixWorld(true);cam.updateProjectionMatrix();
   // 보이는 바닥 크기
   const vis=(()=>{const ray=new T.Raycaster(),pl=new T.Plane(new T.Vector3(0,1,0),0),pts=[];[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([x,y])=>{ray.setFromCamera(new T.Vector2(x,y),cam);const p=new T.Vector3();ray.ray.intersectPlane(pl,p);pts.push(p)});
    return {xMin:Math.max(pts[2].x,pts[0].x),xMax:Math.min(pts[3].x,pts[1].x),zMin:pts[2].z,zMax:pts[0].z}})();
   const mX=.75,hw=Math.min(-vis.xMin,vis.xMax)-mX,zTop=vis.zMin+mX,zBot=vis.zMax-mX;
   // 테이블
   const tt=new T.CanvasTexture(tableTex(theme==='m'?'m':'p'));tt.colorSpace=T.SRGBColorSpace;tt.anisotropy=4;
   const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({map:tt,roughness:.85,metalness:0}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
   tt.wrapS=tt.wrapT=T.RepeatWrapping;tt.repeat.set(2.2,2.2);
   // 조명
   scene.add(new T.HemisphereLight(0xfff1dc,0x2a1608,.55));
   const key=new T.DirectionalLight(0xffe2b8,2.1);key.position.set(-4,14,7);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
   const sc=key.shadow.camera;sc.left=-12;sc.right=12;sc.top=12;sc.bottom=-12;sc.near=1;sc.far=40;key.shadow.radius=4;key.shadow.bias=-.0008;scene.add(key);
   const rim=new T.PointLight(0xffa860,18,30,1.6);rim.position.set(5,6,-4);scene.add(rim);
   // 물리
   const world=new C.World({gravity:new C.Vec3(0,-34,0)});world.allowSleep=true;world.solver.iterations=14;world.broadphase=new C.NaiveBroadphase();
   const mDie=new C.Material('die'),mFloor=new C.Material('floor'),mWall=new C.Material('wall');
   world.addContactMaterial(new C.ContactMaterial(mDie,mFloor,{friction:.34,restitution:.4}));
   world.addContactMaterial(new C.ContactMaterial(mDie,mWall,{friction:.1,restitution:.6}));
   world.addContactMaterial(new C.ContactMaterial(mDie,mDie,{friction:.18,restitution:.5}));
   const fb=new C.Body({mass:0,material:mFloor,shape:new C.Plane()});fb.quaternion.setFromEuler(-Math.PI/2,0,0);world.addBody(fb);fb.kind='floor';
   const wall=(x,z,ry)=>{const b=new C.Body({mass:0,material:mWall,shape:new C.Plane()});b.position.set(x,0,z);b.quaternion.setFromEuler(0,ry,0);b.kind='wall';world.addBody(b)};
   wall(-hw,0,Math.PI/2);wall(hw,0,-Math.PI/2);wall(0,zTop,0);wall(0,zBot,Math.PI);
   const top=new C.Body({mass:0,material:mWall,shape:new C.Plane()});top.position.set(0,9,0);top.quaternion.setFromEuler(Math.PI/2,0,0);world.addBody(top);top.kind='wall';
   const n=dice.length;const scale=n>5?.8:n>3?.95:1.12;
   const items=dice.map((d,i)=>{
    const sides=[4,6,10,20].includes(d.s)?d.s:6;const shp=shapeOf(sides);
    const body=new C.Body({mass:1,material:mDie,linearDamping:.1,angularDamping:.1,allowSleep:true,sleepSpeedLimit:.2,sleepTimeLimit:.25});
    // 크기 맞추기
    if(sides===6)body.addShape(new C.Box(new C.Vec3(.5*scale,.5*scale,.5*scale)));
    else body.addShape(new C.ConvexPolyhedron({vertices:shp.verts.map(v=>new C.Vec3(v.x*scale,v.y*scale,v.z*scale)),faces:shp.polys}));
    const from=theme==='m'?-1:1;const spread=(i-(n-1)/2)*Math.min(1.25,(2*hw-1)/Math.max(1,n));
    body.position.set(spread+(Math.random()-.5)*.6,2.2+Math.random()*1.6,from>0?zBot-.3:zTop+.3);
    body.velocity.set((Math.random()-.5)*5-spread*.6,3+Math.random()*3,-from*(13+Math.random()*5));
    body.angularVelocity.set((Math.random()-.5)*34,(Math.random()-.5)*22,(Math.random()-.5)*34);
    body.quaternion.setFromEuler(Math.random()*6,Math.random()*6,Math.random()*6);
    body.kind='die';body.idx=i;world.addBody(body);
    return {d,sides,shp,body,frames:[]};
   });
   // 시뮬레이션 미리 계산 (충돌 기록)
   const hits=[];let step=0;
   items.forEach(it=>it.body.addEventListener('collide',e=>{const v=Math.abs(e.contact.getImpactVelocityAlongNormal());if(v<1.2)return;const other=e.body.kind;if(other==='die'&&e.body.idx<it.body.idx)return;hits.push({f:step,v,kind:other==='die'?'die':other==='wall'?'wall':'floor'})}));
   let calm=0;const MAXF=420;
   for(step=0;step<MAXF;step++){world.step(1/60);
    items.forEach(it=>{const p=it.body.position,q=it.body.quaternion;it.frames.push([p.x,p.y,p.z,q.x,q.y,q.z,q.w])});
    const still=items.every(it=>it.body.sleepState===C.Body.SLEEPING||(it.body.velocity.length()<.05&&it.body.angularVelocity.length()<.05));
    if(step>60&&still){if(++calm>8)break}else calm=0;
    if(step===200)items.forEach(it=>{it.body.linearDamping=.45;it.body.angularDamping=.45});
   }
   const frames=items[0].frames.length;
   // 윗면 찾기 → 그 면에 실제 결과 숫자 배정
   items.forEach(it=>{const f=it.frames[frames-1];const q=new T.Quaternion(f[3],f[4],f[5],f[6]);
    let best=-1,bv=-9;it.shp.faces.forEach((fc,k)=>{const y=fc.n.clone().applyQuaternion(q).y*(it.sides===4?-1:1);if(y>bv){bv=y;best=k}});
    const nf=it.shp.faces.length;const lab=[];for(let k=1;k<=nf;k++)lab.push(k);
    // 기본 배치 후 결과가 위로 오도록 교환
    let vals=lab.slice();if(it.sides===6)vals=[1,6,2,5,3,4];
    const want=Math.max(1,Math.min(nf,it.d.v));const cur=vals.indexOf(want);[vals[cur],vals[best]]=[vals[best],vals[cur]];
    if(it.sides===6){const opp=[1,0,3,2,5,4];const o=opp[best];const j=vals.indexOf(7-want);if(j!==o&&j>=0){[vals[j],vals[o]]=[vals[o],vals[j]]}}
    it.vals=vals;it.top=best;
    const mats=materials(it.sides,theme,vals,it.shp);
    const mesh=new T.Mesh(it.shp.geo,mats);mesh.scale.setScalar(scale);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);it.mesh=mesh;
   });
   // 재생
   const cap=opt.cap||2500,speed=Math.max(1,frames/(cap/1000*60));
   const playMs=frames/60/speed*1000;let t0=null,lastF=-1,lastSnd=0,done=false;
   const hitIdx={i:0};hits.sort((a,b)=>a.f-b.f);
   const apply=f=>items.forEach(it=>{const a=it.frames[Math.min(f,frames-1)];it.mesh.position.set(a[0],a[1],a[2]);it.mesh.quaternion.set(a[3],a[4],a[5],a[6])});
   apply(0);renderer.render(scene,cam);
   const loop=ts=>{if(done)return;if(t0==null)t0=ts;const el=ts-t0;const f=Math.min(frames-1,Math.floor(el/1000*60*speed));
    if(f!==lastF){apply(f);
     while(hitIdx.i<hits.length&&hits[hitIdx.i].f<=f){const h=hits[hitIdx.i++];const now=performance.now();if(now-lastSnd>45){lastSnd=now;opt.onHit&&opt.onHit(h)}}
     lastF=f;renderer.render(scene,cam)}
    if(f>=frames-1){finish();return}
    requestAnimationFrame(loop)};
   requestAnimationFrame(loop);
   function finish(){if(done)return;done=true;
    // 결과 표시 위치 (화면 좌표)
    const marks=items.map(it=>{const p=it.mesh.position.clone();p.y+=.9*scale;p.project(cam);return {x:(p.x*.5+.5)*W,y:(-p.y*.5+.5)*H,v:it.d.v,top:it.vals[it.top],pos:it.mesh.position.toArray().map(a=>+a.toFixed(2)),vis:[hw,zTop,zBot].map(a=>+a.toFixed(2))}});
    renderer.render(scene,cam);
    resolve({marks,dispose:()=>{items.forEach(it=>{it.mesh.material.forEach(m=>{m.map&&m.map.dispose();m.normalMap&&m.normalMap.dispose();m.dispose()})});tt.dispose();renderer.dispose();renderer.domElement.remove()}});
   }
   setTimeout(finish,playMs+1500);// 안전장치
  }));
 }
 return {load,canGL,throwDice,_shapeOf:shapeOf};
})();
