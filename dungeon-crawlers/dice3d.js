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
 // 깔끔한 펠트 테이블
 function feltTex(theme){
  const key='felt'+theme;if(TEX[key])return TEX[key];const n=512;const c=mkCanvas(n),g=c.getContext('2d');
  const col=theme==='m'?['#5a1c18','#3a0f0c']:theme==='n'?['#2e2a4a','#1a1730']:['#1f5a36','#103a22'];
  const gr=g.createRadialGradient(n/2,n/2,n*.05,n/2,n/2,n*.72);gr.addColorStop(0,col[0]);gr.addColorStop(1,col[1]);g.fillStyle=gr;g.fillRect(0,0,n,n);
  const im=g.getImageData(0,0,n,n),d=im.data;for(let k=0;k<d.length;k+=4){const r=(Math.random()-.5)*14;d[k]+=r;d[k+1]+=r;d[k+2]+=r}g.putImageData(im,0,0);
  return TEX[key]=c;
 }
 // 숫자 면 (일반 정육면체에 숫자)
 function numTex(v,theme){
  const key='n'+v+theme;if(TEX[key])return TEX[key];const t=THEMES[theme];const n=256;
  const c=mkCanvas(n),g=c.getContext('2d');baseFace(g,n,t);const hc=mkCanvas(n),hg=hc.getContext('2d');hg.fillStyle='#fff';hg.fillRect(0,0,n,n);
  [g,hg].forEach((cx,k)=>{cx.font=`900 ${String(v).length>1?118:140}px "Jua","Apple SD Gothic Neo",Arial,sans-serif`;cx.textAlign='center';cx.textBaseline='middle';
   if(k===0){cx.fillStyle=shade(t.ink,.25);cx.fillText(v,n/2+3,n/2+8);cx.fillStyle=t.ink;cx.fillText(v,n/2,n/2+5)}else{cx.fillStyle='#000';cx.fillText(v,n/2,n/2+5)}
   if(v===6||v===9){cx.fillRect(n*.36,n*.82,n*.28,n*.04)}});
  return TEX[key]={c,n:normalFromHeight(hc,5)};
 }
 let R=null;// 렌더러는 하나만 만들어 계속 재사용 (휴대폰 부담 줄이기)
 function getR(){
  const T=L.THREE;if(R)return R;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  const scene=new T.Scene();
  scene.add(new T.HemisphereLight(0xfff4e6,0x1a1208,.7));
  const key=new T.DirectionalLight(0xfff0dc,2.2);key.position.set(-3.5,10,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  const sc=key.shadow.camera;sc.left=-8;sc.right=8;sc.top=8;sc.bottom=-8;sc.near=1;sc.far=30;key.shadow.radius=5;key.shadow.bias=-.0006;scene.add(key);
  const fill=new T.PointLight(0xffc89a,10,25,1.6);fill.position.set(4,5,-3);scene.add(fill);
  const floorMat=new T.MeshStandardMaterial({roughness:.95,metalness:0});
  const floor=new T.Mesh(new T.PlaneGeometry(40,40),floorMat);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const cam=new T.PerspectiveCamera(36,1,.1,100);
  const geo=new L.RoundedBoxGeometry(1,1,1,5,.15);
  return R={renderer,scene,cam,floor,floorMat,geo};
 }
 const D6V=[1,6,2,5,3,4];// 면 순서: +x,-x,+y,-y,+z,-z (마주보는 면 합 7)
 const NRM=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 function faceValues(d){
  if(d.s===6)return D6V.slice();
  if(d.s===4){const o=[1,2,3,4].filter(x=>x!==d.v);return [d.v,o[0],o[1],o[2],o[0],o[1]]}
  const pool=[];for(let k=1;k<=d.s;k++)if(k!==d.v)pool.push(k);for(let k=pool.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[pool[k],pool[j]]=[pool[j],pool[k]]}
  return [d.v,...pool.slice(0,5)];
 }
 const ease3=t=>1-Math.pow(1-t,3),smooth=t=>t*t*(3-2*t);
 function throwDice(box,dice,opt){
  return load().then(()=>new Promise(resolve=>{
   const T=L.THREE;const theme=opt.side||'n';const {renderer,scene,cam,floorMat,geo}=getR();
   const W=box.clientWidth,H=box.clientHeight;renderer.setSize(W,H);box.appendChild(renderer.domElement);
   const ft=new T.CanvasTexture(feltTex(theme));ft.colorSpace=T.SRGBColorSpace;floorMat.map=ft;floorMat.needsUpdate=true;
   cam.aspect=W/H;cam.position.set(0,10.5,4.6);cam.lookAt(0,0,-.7);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
   const n=dice.length;const per=n>4?Math.ceil(n/2):n;const rows=n>4?2:1;
   const portrait=H>W;const sz=n<=2?1.55:n<=4?1.3:1.05;const gap=sz*1.45;
   const DUR=opt.dur||2000;
   const items=dice.map((d,i)=>{
    const r=Math.floor(i/per),c=i%per,cnt=r===rows-1?n-per*(rows-1):per;
    const tx=(c-(cnt-1)/2)*gap,tz=rows>1?(r-.5)*gap*1.05:0;
    const vals=faceValues(d);const pip=d.s===6||d.s===4;
    const mats=vals.map(v=>mat(T,pip?d6Tex(v,theme):numTex(v,theme)));
    const mesh=new T.Mesh(geo,mats);mesh.scale.setScalar(sz);mesh.castShadow=true;scene.add(mesh);
    // 마지막 자세: 결과 면(0번)이 위를 향하도록 + 무작위 회전
    const fi=vals.indexOf(d.v);const nn=new T.Vector3(...NRM[fi]);
    const qF=new T.Quaternion().setFromUnitVectors(nn,new T.Vector3(0,1,0));qF.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),(Math.random()-.5)*.9));
    const from=theme==='m'?-1:1;
    const sx=tx+(Math.random()-.5)*3,sz0=from*(5.5+Math.random());
    // 굴러가는 방향에 맞춘 회전축 (앞으로 구르는 느낌) + 약간의 비틀림
    const dir=new T.Vector3(tx-sx,0,tz-sz0).normalize();
    const axis=new T.Vector3(0,1,0).cross(dir).add(new T.Vector3((Math.random()-.5)*.5,(Math.random()-.5)*.6,(Math.random()-.5)*.5)).normalize();
    const turns=(2.5+Math.random()*1.2)*Math.PI*2;const yaw=(.5+Math.random()*.7)*Math.PI*2*(Math.random()<.5?-1:1);
    const wob=new T.Vector3(Math.random()-.5,0,Math.random()-.5).normalize();const q0=null;
    const delay=i*70+Math.random()*60;
    // 튀는 높이와 시간 (점점 낮고 짧게)
    const B=[[2.6,.34],[1.15,.24],[.45,.16],[.14,.1]];
    return {mesh,tx,tz,axis,turns,wob,yaw,qF,sx,sz0,delay,B,d,sz,vals};
   });
   const qS=new T.Quaternion(),qA=new T.Quaternion(),UP=new T.Vector3(0,1,0);let t0=null,done=false,lastBounce=items.map(()=>-1);
   const pose=(it,el)=>{
    const t=Math.max(0,Math.min(1,(el-it.delay)/DUR));
    // 이동: 던져서 가운데 자리로 (마지막엔 살짝 미끄러짐)
    const mv=ease3(Math.min(1,t/.62));const slide=t>.62?ease3((t-.62)/.38):0;
    const x=it.sx+(it.tx-it.sx)*mv+(1-slide)*(t>.62?(it.tx-it.sx)*.04:0);
    const z=it.sz0+(it.tz-it.sz0)*mv;
    // 튀기기
    let y=it.sz*.5,acc=0,tot=it.B.reduce((a,b)=>a+b[1],0),bi=-1;const u=Math.min(1,t/.78)*tot;
    for(let k=0;k<it.B.length;k++){const [h,d]=it.B[k];if(u<acc+d){const p=(u-acc)/d;y+=h*4*p*(1-p)*(k===0?1:1);bi=k;break}acc+=d}
    // 회전: 빠르게 돌다가 감속, 끝에 결과 면으로
    // 회전: 마지막 자세(결과 면)에서 거꾸로 계산 → 남은 회전각이 0이 되는 순간 정확히 결과 면.
    // 중간에 다른 면에서 멈췄다가 바뀌는 일이 없음.
    // ① 빠르게 데굴데굴 → 세 번째로 바닥에 닿는 순간(t=.69) 결과 면으로 '탁' 착지 (속도 거의 그대로)
    const tr=Math.min(1,t/.687);const rem=it.turns*Math.pow(1-tr,1.12);
    qA.setFromAxisAngle(it.axis,rem);qS.copy(qA).multiply(it.qF);
    // ② 착지 후엔 윗면이 바뀌지 않는 납작한 회전(제자리 팽이)만 하며 미끄러져 멈춤
    const ty=Math.min(1,Math.max(0,(t-.45)/.5));const yaw=it.yaw*Math.pow(1-ty,2);
    qA.setFromAxisAngle(UP,yaw);qS.premultiply(qA);
    // ③ 착지 충격으로 살짝 흔들림 (면이 바뀔 정도 아님)
    if(t>.687){const w=Math.min(1,(t-.687)/.3);const amp=.09*(1-w)*Math.sin(w*Math.PI*3);qA.setFromAxisAngle(it.wob,amp);qS.premultiply(qA)}
    it.mesh.position.set(x,y,z);it.mesh.quaternion.copy(qS);
    return {t,bi};
   };
   items.forEach(it=>pose(it,0));renderer.render(scene,cam);
   const loop=ts=>{if(done)return;if(t0==null)t0=ts;const el=ts-t0;let all=true;
    items.forEach((it,k)=>{const r=pose(it,el);if(opt.trace){let best=0,bv=-9;NRM.forEach((a,j)=>{const y=new T.Vector3(...a).applyQuaternion(it.mesh.quaternion).y;if(y>bv){bv=y;best=j}});opt.trace.push([k,r.t,it.vals[best],it.mesh.position.y])}if(r.t<1)all=false;if(r.bi>lastBounce[k]){if(r.bi>0&&opt.onHit)opt.onHit({kind:'floor',v:14/(r.bi+1)});lastBounce[k]=r.bi}});
    renderer.render(scene,cam);
    if(all){finish();return}requestAnimationFrame(loop)};
   requestAnimationFrame(loop);
   function finish(){if(done)return;done=true;items.forEach(it=>pose(it,DUR+it.delay+1));renderer.render(scene,cam);
    const marks=items.map(it=>{const p=it.mesh.position.clone();p.y+=it.sz*.95;p.project(cam);let best=0,bv=-9;NRM.forEach((a,k)=>{const y=new T.Vector3(...a).applyQuaternion(it.mesh.quaternion).y;if(y>bv){bv=y;best=k}});return {x:(p.x*.5+.5)*W,y:(-p.y*.5+.5)*H,v:it.d.v,top:it.vals[best]}});
    resolve({marks,dispose:()=>{items.forEach(it=>{scene.remove(it.mesh);it.mesh.material.forEach(m=>{m.map&&m.map.dispose();m.normalMap&&m.normalMap.dispose();m.dispose()})});ft.dispose();renderer.domElement.remove()}});
   }
   setTimeout(finish,DUR+800);
  }));
 }
 function warm(){return load().then(()=>{getR()})}
 return {load,canGL,throwDice,warm,_shapeOf:shapeOf};
})();
