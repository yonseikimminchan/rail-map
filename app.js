{
'use strict';
const $=s=>document.querySelector(s), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cv=$('#map'),g=cv.getContext('2d',{alpha:false}),body=$('#body'),panel=$('#panel'),q=$('#q');
const calm=matchMedia('(prefers-reduced-motion:reduce)'),wide=()=>innerWidth>=760;
const FONT='"Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';

/* ── 투영: 줌 12의 메르카토르 픽셀, 원점은 127.5E 36.5N ── */
const K=256*4096, my=la=>(1-Math.log(Math.tan(la*Math.PI/180)+1/Math.cos(la*Math.PI/180))/Math.PI)/2*K;
const OX=(127.5+180)/360*K, OY=my(36.5);
const PX=lo=>(lo+180)/360*K-OX, PY=la=>my(la)-OY;
const LAT=y=>{const n=Math.PI-2*Math.PI*(y+OY)/K;return 180/Math.PI*Math.atan(.5*(Math.exp(n)-Math.exp(-n)))};

/* ── 상태 ── */
let W=0,H=0,D=1, D1=null, BASE=null;
const V={x:PX(127.0),y:PY(37.53),z:10.4};
const vis={o:true,c:true,p:true,z:true}, off=new Set(), VER=2;
let focus=null, sel=-1, zsel=-1, gsel=-1,  oldVer=0, mapMode='auto', dirty=true, view={t:'home'};
const store={get(){try{return JSON.parse(localStorage.getItem('krrail1')||'{}')}catch{return{}}},set(){try{localStorage.setItem('krrail1',JSON.stringify({ver:VER,x:V.x,y:V.y,z:V.z,vis,off:[...off],mapMode}))}catch{}}};
{const s=store.get(); oldVer=s.ver||0; if(s.vis){Object.assign(vis,s.vis);(s.off||[]).forEach(i=>off.add(i));mapMode=s.mapMode||'auto'; if(isFinite(s.z)){V.x=s.x;V.y=s.y;V.z=s.z}}}

/* ── 색 ── */
const PAL={
 light:{sea:'#c4d9e3',nb:'#e3e6e6',land:'#f6f5f1',water:'#c4d9e3',sgg:'#d9d8d2',prov:'#b3b4b0',ink:'#14202b',halo:'#f9f8f5',city:'#8d938f',con:'#7f8992',plan:'#98a1a8',dot:'#fff',lab:'#6b757d',nc:'#46525c',np:'#5f6b74',gu:['rgba(255,190,30,.34)','#a86a00','#7a4c00'],z:[['rgba(214,96,38,.17)','#c4561f','#9c3f10'],['rgba(20,140,118,.15)','#1f8f7a','#0d6b59'],['rgba(116,84,198,.14)','#7a5cc8','#5a3dab']]},
 dark:{sea:'#1c4853',nb:'#141f23',land:'#1a2a30',water:'#1c4853',sgg:'#2c444b',prov:'#53717a',ink:'#f2f7f7',halo:'#14232a',city:'#7f989e',con:'#a4b0b5',plan:'#87979d',dot:'#fff',lab:'#b4c1c5',nc:'#e2eaec',np:'#bccace',gu:['rgba(255,200,70,.3)','#ffcf5c','#ffdc8a'],z:[['rgba(255,150,90,.2)','#f0925a','#ffc09a'],['rgba(70,205,175,.16)','#4cc3aa','#93e6d3'],['rgba(170,145,255,.18)','#a68cf0','#cdbdff']]}};
let C=PAL.light,dark=false;
function theme(){
  const t=document.documentElement.dataset.theme;
  dark=mapMode==='auto'?(t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches):mapMode==='dark';
  document.documentElement.classList.toggle('dk',dark); C=dark?PAL.dark:PAL.light; dirty=true;
}
new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',theme); theme();
const lum=c=>{const n=parseInt(c.slice(1),16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255};
const ton=c=>lum(c)>.66?'#14202b':'#fff';

/* ── 데이터 불러오기 ── */
const SIZE={'data/base.json':823000,'data/rail.json':878000,'data/zones.json':104000,'data/time.json':49000,'data/fare.json':115000};
let got=0; const total=Object.values(SIZE).reduce((a,b)=>a+b);
async function load(u){
  const r=await fetch(u); if(!r.ok) throw Error(u+' '+r.status);
  const rd=r.body.getReader(),parts=[]; for(;;){const{done,value}=await rd.read(); if(done)break; parts.push(value); got+=value.length; $('#bar i').style.width=Math.min(100,got/total*100)+'%'}
  return JSON.parse(await new Blob(parts).text());
}
function unpackRing(a,k){const x=new Float64Array(a.length/2),y=new Float64Array(a.length/2);let p=0,r=0;for(let i=0;i<a.length;i+=2){p+=a[i];r+=a[i+1];x[i/2]=PX(p/k);y[i/2]=PY(r/k)}return{x,y}}
function toPath(path,r,close){for(let i=0;i<r.x.length;i++)i?path.lineTo(r.x[i],r.y[i]):path.moveTo(r.x[0],r.y[0]);if(close)path.closePath()}
function bb(r){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(let i=0;i<r.x.length;i++){a=Math.min(a,r.x[i]);b=Math.min(b,r.y[i]);c=Math.max(c,r.x[i]);d=Math.max(d,r.y[i])}return[a,b,c,d]}
function prepBase(b){
  const polys=L=>L.map(p=>{const path=new Path2D();let box;p.forEach((r,i)=>{const u=unpackRing(r,b.q);if(!i)box=bb(u);toPath(path,u,true)});return{path,box}});
  const lines=L=>L.map(l=>{const u=unpackRing(l,b.q),path=new Path2D();toPath(path,u,false);return{path,box:bb(u),u}});
  const prov=lines(b.prov),sgg=lines(b.sgg),A=[...prov,...sgg,...lines(b.ext||[])];
  return{land:polys(b.land),nb:polys(b.nb),water:polys(b.water),prov,sgg,
    lab:b.lab.map(([n,lo,la,r],i)=>({i,n,x:PX(lo),y:PY(la),r:r*1000*M2(la),gu:b.gu&&b.gu[i],A,m:prov.length+sgg.length}))};
}
/* 시·군·구 면: 경계선 번호를 차례로 이어 만든다. 바다 쪽은 넉넉히 넓혀 두었으니 땅 모양으로 오려 칠한다 */
function guOf(l){if(!l.path&&l.gu){l.path=new Path2D();l.ln=[];let a=1e9,b=1e9,c=-1e9,d=-1e9;
    for(const ring of l.gu){let st=0;for(const v of ring){const r=v<0,i=r?-v-1:v,q=l.A[i],n=q.u.x.length;for(let j=0;j<n;j++){const m=r?n-1-j:j;st++?l.path.lineTo(q.u.x[m],q.u.y[m]):l.path.moveTo(q.u.x[m],q.u.y[m])}
      if(i<l.m)l.ln.push(q.path);a=Math.min(a,q.box[0]);b=Math.min(b,q.box[1]);c=Math.max(c,q.box[2]);d=Math.max(d,q.box[3])}l.path.closePath()}l.box=[a,b,c,d]}return l}
let L=[],ST=[],SK=[],SV=[],ORDER=[],NORD=[],ZN=[];
const CH=40;
/* 급행전철(1·9호선): 열차별 보기와 같은 방식으로 다룬다. s.t에 한 글자 부호를 더하고, 실제로 역을 건너뛰는 구간의 급행역은 xg로 표시 */
function prepXp(){
  for(const q of(TM&&TM.n===ST.length&&TM.xp)||[]){const l=L.findIndex(v=>v.id===q.l),r=[],rs=[];
    q.hop.forEach(([,,pc],j)=>{for(const[a,f,t]of pc){const v=[a,Math.min(f,t),Math.max(f,t)];r.push(v);if(j>=q.sk[0]&&j<q.sk[1])rs.push(v)}});
    const mg=v=>{const o=[];for(const[a,f,t]of v.sort((p,q)=>p[0]-q[0]||p[1]-q[1])){const z=o[o.length-1];if(z&&z[0]===a&&f<=z[2])z[2]=Math.max(z[2],t);else o.push([a,f,t])}return o};
    const t=q.hop.reduce((a,h)=>a+h[0],0);
    SV.push({id:q.id,n:q.n,a:q.a,c:L[l].c,x:true,l,r:mg(r),rs:mg(rs),st:q.st,hop:q.hop,sk:q.sk,off:q.off,cnt:q.c,cnh:q.h,sec:t,km:q.hop.reduce((a,h)=>a+h[1],0)});
    q.st.forEach((g,j)=>{ST[g].t+=q.id;if(j>=q.sk[0]&&j<=q.sk[1])ST[g].xg=true})}
}
function prepRail(d){
  L=d.lines; SV=d.services;
  L.forEach((l,i)=>{l.i=i;l.sk=[];l.lum=l.c?lum(l.c):.5;
    const gx=/^GTX-[A-F]$/.test(l.a); l.t2=gx?l.a:l.n; // 목록에 쓰는 이름
    if(l.s!=='o'){const sec=l.sec||'',full=gx?`${l.n}(${l.a}, ${sec})`:sec&&sec!==l.n?`${l.n}(${sec})`:l.n;
      l.full=full; l.nv=[...new Set([full,gx?`${l.a}(${sec})`:l.a!==l.n&&sec&&sec!==l.a?`${l.a}(${sec})`:l.n,l.a])].sort((a,b)=>b.length-a.length)}});
  NORD=L.filter(l=>l.s!=='o').sort((a,b)=>(b.id==='gtxalink')-(a.id==='gtxalink')||(a.u||0)-(b.u||0)||(a.s==='p')-(b.s==='p')||b.km-a.km);
  SK=d.strokes.map((s,si)=>{
    const n=s.v.length,x=new Float64Array(n),y=new Float64Array(n),ox=new Float32Array(n),oy=new Float32Array(n);
    let a=0,b=0;const lo=[],la=[];for(let i=0;i<n;i++){a+=s.p[2*i];b+=s.p[2*i+1];lo[i]=a;la[i]=b;x[i]=PX(a/1e5);y[i]=PY(b/1e5)}
    let k=0,p=0,r=0;for(let i=0;i<n;i++){while(k<s.o.length&&s.o[k]===i){p=s.o[k+1]/20;r=-s.o[k+2]/20;k+=3}ox[i]=p;oy[i]=r}
    const lod=[0,1,2,3].map(v=>{
      const ix=[];for(let i=0;i<n;i++)if(+s.v[i]>=v||i===0||i===n-1)ix.push(i);
      const ch=[];let len=0;
      for(let c=0;c<ix.length-1;c+=CH){const e=Math.min(ix.length-1,c+CH);let A=1e9,B=1e9,E=-1e9,F=-1e9;const l0=len;
        for(let j=c;j<=e;j++){const i=ix[j];A=Math.min(A,x[i]);B=Math.min(B,y[i]);E=Math.max(E,x[i]);F=Math.max(F,y[i]);if(j>c){const h=ix[j-1];len+=Math.hypot(x[i]-x[h],y[i]-y[h])}}
        ch.push([c,e,A,B,E,F,l0])}
      return{ix,ch}});
    const o={l:s.l,x,y,ox,oy,lod,s:s.s,i:si}; L[s.l].sk.push(o);
    if(s.h){const h=s.h,q=[];for(let j=0;j<h.length;){let i=h[j++],m=h[j++],u=0,v=0,p=0,r=0;for(;m--;i++,j+=4){u+=h[j];v+=h[j+1];p+=h[j+2];r+=h[j+3];q.push([i,x[i],PX((lo[i]+u)/1e5)-x[i],y[i],PY((la[i]+v)/1e5)-y[i],ox[i],p/20,oy[i],-r/20])}}o.nr=q}
    return o;
  });
  ST=d.stations.map((s,i)=>{
    const o={i,xg:false,n:s.n,f:s.f,t:s.t,x:PX(s.x),y:PY(s.y),lo:s.x,la:s.y,
      m:s.m.map(m=>{const o={l:m[0],x:PX(m[1]),y:PY(m[2]),ox:m[3],oy:-m[4],f:m[5]&3,ap:m[5]>>2};if(m.length>6)o.nr=[o.x,PX(m[1]+m[6]/1e5)-o.x,o.y,PY(m[2]+m[7]/1e5)-o.y,o.ox,m[8],o.oy,-m[9]];return o}),ang:0,end:false};
    return o});
  for(const k of SK)for(let j=0;j<k.s.length;j+=2){const s=ST[k.s[j]],p=k.s[j+1],a=Math.max(0,p-2),b=Math.min(k.x.length-1,p+2);
    if(!s.h){s.h=1;s.ang=Math.abs(k.x[b]-k.x[a])>1.15*Math.abs(k.y[b]-k.y[a])?1:0} if(L[k.l].s==='o'&&(j===0||j===k.s.length-2))s.end=true}
  const BIG=new Set('서울 부산 대전 동대구 광주송정 강릉 목포 여수엑스포 포항 진주 울산 경주 안동 춘천 천안아산 오송 익산 전주 순천 원주 수서 인천공항1터미널 청량리 용산 동해 충주 마산'.split(' '));
  for(const s of ST){const op=new Set(s.m.filter(m=>m.f===0).map(m=>m.l)); s.op=op.size;
    s.rank=(BIG.has(s.n)&&s.t.includes('K')||s.n==='춘천'?60:0)+(s.t.includes('K')?14:0)+(s.t.includes('I')?4:0)+op.size*4+(s.end?5:0)-s.f*6;
    s.nat=[...op].some(i=>L[i].t==='rail'||L[i].t==='hsr'); s.met=[...op].some(i=>L[i].t==='metro')}
  ORDER=[...ST].sort((a,b)=>b.rank-a.rank||a.i-b.i);
}

/* 멀리서는 같은 통로의 노선을 묶어 나란히, 가까이서는(줌 13.4부터 14.8까지 옮겨 가며) 실제 선로 자리에. t: 0 묶음 ~ 1 제자리 */
let NR=0;
function near(t){if(t===NR||Math.abs(t-NR)<.01&&t>0&&t<1)return;NR=t;
  for(const o of SK)if(o.nr)for(const q of o.nr){const i=q[0];o.x[i]=q[1]+q[2]*t;o.y[i]=q[3]+q[4]*t;o.ox[i]=q[5]+q[6]*t;o.oy[i]=q[7]+q[8]*t}
  for(const s of ST)for(const m of s.m)if(m.nr){const q=m.nr;m.x=q[0]+q[1]*t;m.y=q[2]+q[3]*t;m.ox=q[4]+q[5]*t;m.oy=q[6]+q[7]*t}}

/* ── 신도시·공공주택지구 ── */
const ZT=['3기 신도시','2기 신도시','공공주택지구'];
function prepZone(d){
  ZN=d.map((q,i)=>{const path=new Path2D(),vx=[];let A=1e9,B=1e9,E=-1e9,F=-1e9;
    for(const p of q.p)for(const r of p){const u=unpackRing(r,1e5);toPath(path,u,true);const b=bb(u);A=Math.min(A,b[0]);B=Math.min(B,b[1]);E=Math.max(E,b[2]);F=Math.max(F,b[3]);for(let j=0;j<u.x.length;j++)vx.push(u.x[j],u.y[j])}
    return{i,n:q.n,c:q.c,k:q.k,s:q.s,a:q.a,e:q.e,x:PX(q.x),y:PY(q.y),r:q.r*M2(q.y),path,vx,box:[A,B,E,F]}}).sort((a,b)=>a.k-b.k||b.a-a.a);
  ZN.forEach((q,i)=>q.i=i);
}
const M2=la=>K/(40075016.7*Math.cos(la*Math.PI/180)); // 1m가 지도 단위로 얼마인지
const zoneOn=q=>vis.z&&!off.has('z'+q.k);
const inZone=(q,x,y)=>{g.save();g.setTransform(1,0,0,1,0,0);const r=g.isPointInPath(q.path,x,y,'evenodd');g.restore();return r};

/* ── 보이는 노선 판단 ── */
const lineOn=i=>vis[L[i].s]&&!off.has(L[i].id);
const pa=(l,z)=>focus?1:l.km>45?lerp(z,5.6,.35,6.6,1):lerp(z,8.6,0,9.4,1); // 계획선은 긴 노선부터 보임
const inFocus=i=>!focus||(focus.t==='line'?focus.i===i:false);

/* ── 그리기 ── */
const lerp=(z,...a)=>{for(let i=0;i<a.length-2;i+=2)if(z<a[i+2])return a[i+1]+(a[i+3]-a[i+1])*Math.max(0,(z-a[i])/(a[i+2]-a[i]));return a[a.length-1]};
let k,cx,cy,w,sp;
const SX=(x,o)=>(x-V.x)*k+cx+o*sp, SY=(y,o)=>(y-V.y)*k+cy+o*sp;
function trace(s,lv,from,to){ // 화면에 걸치는 덩어리만 이어 그림
  const{ix,ch}=s.lod[lv],m=60,x0=V.x-(cx+m)/k,x1=V.x+(W-cx+m)/k,y0=V.y-(cy+m)/k,y1=V.y+(H-cy+m)/k;
  let last=-1;const runs=[];
  for(const c of ch){ if(c[4]<x0||c[2]>x1||c[5]<y0||c[3]>y1)continue;
    if(last===c[0])runs[runs.length-1][1]=c[1];else runs.push([c[0],c[1],c[6]]); last=c[1]}
  return{ix,runs};
}
let rnd=0;const lx=[],ly=[];
function rail(n){ // lx·ly에 담은 점 n개를 잇는다. rnd(px)만큼 앞뒤에서 둥글게 돈다
  if(n<2)return;g.moveTo(lx[0],ly[0]);
  if(rnd>2)for(let j=1;j<n-1;j++){const X=lx[j],Y=ly[j],ax=lx[j-1]-X,ay=ly[j-1]-Y,bx=lx[j+1]-X,by=ly[j+1]-Y,a=Math.hypot(ax,ay)||1,b=Math.hypot(bx,by)||1,r=Math.min(a/2,b/2,rnd);g.lineTo(X+ax/a*r,Y+ay/a*r);g.quadraticCurveTo(X,Y,X+bx/b*r,Y+by/b*r)}
  else for(let j=1;j<n-1;j++)g.lineTo(lx[j],ly[j]);
  g.lineTo(lx[n-1],ly[n-1])}
function strokeLine(s,lv,dash,from,to){
  const{ix,runs}=trace(s,lv);let n=0;const P=i=>{lx[n]=SX(s.x[i],s.ox[i]);ly[n++]=SY(s.y[i],s.oy[i])};
  if(from!=null){ // 일부 구간. 양 끝은 줄인 점에 없어도 정확한 자리에서 자른다
    g.beginPath();
    for(const[a,b]of runs){let on=false;n=0;for(let j=a;j<=b;j++){const i=ix[j];if(i<from)continue;
      if(!on){on=true;if(j>a&&i>from)P(from);else{if(i>to)break;P(i);continue}}
      if(i>=to){P(to);break}P(i)}rail(n)}
    g.stroke();return}
  if(dash){for(const[a,b,l0]of runs){g.lineDashOffset=l0*k;g.beginPath();n=0;for(let j=a;j<=b;j++)P(ix[j]);rail(n);g.stroke()}return}
  g.beginPath();for(const[a,b]of runs){n=0;for(let j=a;j<=b;j++)P(ix[j]);rail(n)}g.stroke();
}
function drawLine(l,a,lv){
  const z=V.z; g.globalAlpha=a; g.setLineDash([]);
  for(const s of l.sk){
    if(l.u){g.strokeStyle=focus&&a===1?C.ink:C.plan;g.lineWidth=Math.max(1,w*.4);g.lineCap='butt';g.setLineDash([2.5,3]);strokeLine(s,lv,true);g.setLineDash([]);g.lineCap='round';continue}
    if(l.s==='p'){g.strokeStyle=focus&&a===1?C.ink:C.plan;g.lineWidth=Math.max(1,w*.55);g.lineCap='butt';g.setLineDash([Math.max(4,w*1.3),Math.max(3,w*.8)]);strokeLine(s,lv,true);g.setLineDash([]);g.lineCap='round';continue}
    if(l.s==='c'){g.strokeStyle=focus&&a===1?C.ink:C.con;g.lineWidth=Math.max(1.2,w*.8);strokeLine(s,lv);continue}
    if(l.t==='metro'){
      if(dark&&l.lum<.34){g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=w+1.6;strokeLine(s,lv)}
      g.strokeStyle=l.c;g.lineWidth=w;strokeLine(s,lv);continue}
    const hs=l.t==='hsr'; g.lineWidth=Math.max(1.3,w*(hs?1:.8));
    if(dark){g.strokeStyle='rgba(255,255,255,.4)';const q=g.lineWidth;g.lineWidth=q+1.4;strokeLine(s,lv);g.lineWidth=q}
    g.strokeStyle=l.c;strokeLine(s,lv);
    if(w>2.6){g.strokeStyle='#fff';g.lineCap='butt';g.lineWidth=Math.max(.9,w*(hs?.26:.4));if(!hs)g.setLineDash([w*2,w*2]);strokeLine(s,lv,!hs);g.setLineDash([]);g.lineCap='round'}
  }
}
const mw=new Map();
function tw(t,f){const key=f+t;let v=mw.get(key);if(v===undefined){g.font=f;v=g.measureText(t).width;mw.set(key,v)}return v}
let hits=[];
function draw(){
  dirty=false; const z=V.z; k=2**(z-12);
  const L0=wide()?360:0,B0=wide()?0:peek(); cx=W/2;cy=H/2;
  w=lerp(z,5.5,1,7,1.5,9,2.3,10.5,3.1,12,4.4,14,6.4,16.5,9); sp=RT&&focus?.t==='route'?0:w+lerp(z,9,.2,12,.9,16,1.6); // 경로를 볼 때는 나란히 벌리지 않는다
  near(lerp(z,13.4,0,14.8,1)); rnd=z>12.6?34*M2(LAT(V.y))*k:0;
  g.setTransform(D,0,0,D,0,0); g.globalAlpha=1; g.fillStyle=C.sea; g.fillRect(0,0,W,H); g.lineJoin='round';g.lineCap='round';
  const x0=V.x-cx/k,x1=V.x+(W-cx)/k,y0=V.y-cy/k,y1=V.y+(H-cy)/k, on=b=>b[2]>=x0&&b[0]<=x1&&b[3]>=y0&&b[1]<=y1;
  g.setTransform(D*k,0,0,D*k,D*(cx-V.x*k),D*(cy-V.y*k));
  g.fillStyle=C.nb; for(const p of BASE.nb)if(on(p.box))g.fill(p.path);
  g.fillStyle=C.land; for(const p of BASE.land)if(on(p.box)&&(p.box[2]-p.box[0])*k>1.2)g.fill(p.path,'evenodd');
  const G=gsel>=0?guOf(BASE.lab[gsel]):null;if(G&&on(G.box)){g.save();g.clip(G.path,'evenodd');g.fillStyle=C.gu[0];for(const p of BASE.land)if(on(p.box))g.fill(p.path,'evenodd');g.restore()}
  g.fillStyle=C.water; for(const p of BASE.water)if(on(p.box)&&Math.max(p.box[2]-p.box[0],p.box[3]-p.box[1])*k>5)g.fill(p.path,'evenodd');
  if(z>8.2){g.globalAlpha=lerp(z,8.2,0,9,1);g.strokeStyle=C.sgg;g.lineWidth=1/k;for(const p of BASE.sgg)if(on(p.box))g.stroke(p.path);g.globalAlpha=1}
  g.strokeStyle=C.prov;g.lineWidth=(z>9?1.4:.9)/k;for(const p of BASE.prov)if(on(p.box))g.stroke(p.path);
  if(G&&on(G.box)){g.strokeStyle=C.gu[1];g.lineWidth=lerp(z,7,1.2,12,2.6)/k;g.save();g.clip(G.path,'evenodd');for(const p of BASE.land)if(on(p.box))g.stroke(p.path);g.restore();for(const p of G.ln)g.stroke(p)}
  if(vis.z&&z>8){const za=(focus?.35:1)*lerp(z,8,0,8.8,1);
    for(const q of ZN)if(zoneOn(q)&&on(q.box)&&(q.box[2]-q.box[0])*k>4){const c=C.z[q.k],hot=q.i===zsel;g.globalAlpha=hot?1:za;g.fillStyle=c[0];g.fill(q.path,'evenodd');if(hot)g.fill(q.path,'evenodd');g.strokeStyle=c[1];g.lineWidth=(hot?3:lerp(z,9,.8,12,1.5,15,2.2))/k;g.stroke(q.path)}
    g.globalAlpha=1}
  g.setTransform(D,0,0,D,0,0);
  // 노선
  const lv=z<7.3?3:z<9?2:z<11?1:0, rest=focus?(dark?.2:.17):1;
  for(const st of['p','c'])for(const l of L)if(l.s===st&&lineOn(l.i)&&!(focus&&inFocus(l.i))){const al=st==='p'?pa(l,z):1;if(al>.02)drawLine(l,rest*al,lv)}
  for(const t of['rail','hsr','metro'])for(const l of L)if(l.t===t&&lineOn(l.i)&&!(focus&&inFocus(l.i)))drawLine(l,rest,lv);
  g.globalAlpha=1;
  if(focus?.t==='line')drawLine(L[focus.i],1,lv);
  if(z>8.6&&(!focus||focus.t==='line')){g.strokeStyle=dark?'#0c171b':'#fff';g.lineWidth=Math.max(.9,w*.3);
    for(const s of SV)if(s.x&&lineOn(s.l)&&(!focus||focus.i===s.l))for(const[a,f,t]of s.rs)strokeLine(SK[a],lv,false,f,t)}
  if(RT&&focus?.t==='route')drawRoute();
  if(focus?.t==='svc'){const s=SV[focus.i];g.strokeStyle=dark?mix(s.c):s.c;g.lineWidth=w*1.25;for(const[a,f,t]of s.r)strokeLine(SK[a],lv,false,f,t)}
  g.globalAlpha=1; const ov=p=>{if(!window.__over)return;g.save();g.setTransform(D,0,0,D,0,0);window.__over(g,(lo,la)=>[(PX(lo)-V.x)*k+cx,(PY(la)-V.y)*k+cy],dark,p);g.restore()};
  ov(0); islands(z); drawStations(z,lv); scaleBar(z);
  ov(1)
}
/* 울릉도·독도: 작아서 안 보이는 축척에서도 늘 자리와 이름을 표시 */
const PLC=[
 {n:'독도',lo:131.8671,la:37.2411,z:14.2,kv:[['주소','경상북도 울릉군 울릉읍 독도리'],['구성','동도·서도와 부속 도서 89개'],['면적','187,554㎡ (동도 73,297㎡ · 서도 88,740㎡)'],['위치','울릉도 동남쪽 87.4km, 우리나라 가장 동쪽']]},
 {n:'울릉도',lo:130.8634,la:37.5006,z:11.2,kv:[['주소','경상북도 울릉군'],['위치','포항에서 217km · 묵호에서 161km']]}];
const ISL=[['서도',131.8648,37.2421],['동도',131.8695,37.2402]];let hitsP=[];
function islands(z){
  hitsP=[];const txt=(t,x,y,fs,wt=700)=>{x=snap(x);y=snap(y);g.font=`${wt} ${fs}px ${FONT}`;g.lineWidth=3.6;g.strokeStyle=C.halo;g.strokeText(t,x,y);g.fillStyle=C.ink;g.fillText(t,x,y)};
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  PLC.forEach((p,i)=>{const X=(PX(p.lo)-V.x)*k+cx,Y=(PY(p.la)-V.y)*k+cy;if(X<-80||X>W+80||Y<-60||Y>H+60)return;const fs=lerp(z,5.6,12,9,13.5,13,15.5);
    if(!i){
      if(z<11.6){for(const d of[-1,1]){g.beginPath();g.arc(X+d*2.7,Y+d*.9,d<0?2.7:2.4,0,7);g.fillStyle=C.land;g.fill();g.lineWidth=1.2;g.strokeStyle=C.ink;g.stroke()}}
      else{g.setTransform(D*k,0,0,D*k,D*(cx-V.x*k),D*(cy-V.y*k));g.strokeStyle=C.prov;g.lineWidth=1.3/k;for(const q of BASE.land)if(q.box[0]>PX(131.5))g.stroke(q.path);g.setTransform(D,0,0,D,0,0);
        if(z>12.8)for(const[t,a,b]of ISL)txt(t,(PX(a)-V.x)*k+cx,(PY(b)-V.y)*k+cy,12,600)}
      const y=Y+Math.max(9,.0041*K/360*k)+fs*.75;txt(p.n,X,y,fs);const w2=tw(p.n,`700 ${fs}px ${FONT}`)/2+8;hitsP.push([i,[X-Math.max(w2,14),Y-14,X+Math.max(w2,14),y+12]])}
    else if(z<13.5){const y=Y+Math.max(7,.06*K/360*k)+fs*.7;txt(p.n,X,y,fs*.95,600);hitsP.push([i,[X-24,Y-12,X+24,y+10]])}});
  g.textAlign='start';
}
function openPlace(i,go=true){
  const p=PLC[i];focus=null;RT=null;sel=-1;zsel=-1;view={t:'place',i};q.value='';$('#qx').hidden=true;selBar();
  body.innerHTML=`<div class="det"><button class="back" data-home>‹ 전체 목록</button><h2>${p.n}</h2><dl class="kv">${p.kv.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}<dt>좌표</dt><dd>북위 ${p.la.toFixed(4)}° · 동경 ${p.lo.toFixed(4)}°</dd></dl>
   <div class="lk"><a href="https://map.naver.com/p/search/${encodeURIComponent(p.n)}" target="_blank" rel="noopener">네이버지도</a><a href="https://map.kakao.com/link/map/${encodeURIComponent(p.n)},${p.la},${p.lo}" target="_blank" rel="noopener">카카오맵</a><a href="https://namu.wiki/w/${encodeURIComponent(p.n)}" target="_blank" rel="noopener">나무위키</a></div></div>`;
  body.scrollTop=0;sheet(!wide());dirty=true;if(go){const z2=2**(p.z-12);fly(PX(p.lo)-(wide()?180:0)/z2,PY(p.la)+(wide()?0:peek()/2)/z2,p.z)}
}
/* 길찾기 경로: 운행 구간은 노선색, 공사·계획 구간은 먹색 선(계획은 끊은 선)으로 구분 */
let RT=null;
function drawRoute(){
  const rw=Math.max(3.4,w*1.5);g.globalAlpha=1;
  for(const p of RT.pc){g.strokeStyle=dark?'#0c171b':'#fff';g.lineWidth=rw+4;strokeLine(SK[p.si],0,false,p.f,p.t)}
  for(const p of RT.pc){const l=L[SK[p.si].l],fu=l.s!=='o';g.lineWidth=fu?rw*.9:rw;g.strokeStyle=fu?C.ink:dark&&lum(p.c)<.34?mix(p.c):p.c;
    if(l.s==='p'){g.lineCap='butt';g.setLineDash([Math.max(6,rw*1.5),Math.max(3.5,rw*.8)])}strokeLine(SK[p.si],0,false,p.f,p.t);g.setLineDash([]);g.lineCap='round'}
}
const nameHot=l=>focus?.t==='line'&&focus.i===l.i||focus?.t==='route'&&!!RT&&RT.ln.has(l.i);
const mix=c=>{const n=parseInt(c.slice(1),16),f=v=>Math.round(v+(255-v)*.4);return`rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`};
/* ── 공사·계획 노선 이름: 선을 따라 놓기 ── */
const NB=`700 100px ${FONT}`, chw=c=>tw(c,NB)/100, ROT=/[()~\-,·]/;
let NC={t:0,z:0,it:[]},nmStale=false;
const bufX=new Float32Array(4096),bufY=new Float32Array(4096),bufS=new Float32Array(4096);
function lineNames(z,lv,put,free){
  const moving=performance.now()-lastMv<170, fs=Math.round(lerp(z,5.6,10,8,10.8,10,11.6,12,12.6,14,13.8,17,15.5)*4)/4;
  if(moving&&NC.it.length&&performance.now()-NC.t<240&&Math.abs(NC.z-z)<.6){nmStale=true;
    for(const q of NC.it){q.p=q.g.map(u=>[(u[0]-V.x)*k+cx+u[4],(u[1]-V.y)*k+cy+u[5],u[2],u[3]]);q.fs=fs;for(const u of q.p)put([u[0]-fs*.5,u[1]-fs*.55,u[0]+fs*.5,u[1]+fs*.55,-5-q.l.i])}
    paintNames(NC.it,fs);return}
  nmStale=false; const it=[], xl=wide()?376:8, yb=H-(wide()?8:peek()+4);
  for(const l of NORD){
    if(!lineOn(l.i)||focus&&!nameHot(l)||l.s==='p'&&pa(l,z)<.5)continue;
    let made=0;
    for(const s of l.sk){
      const{ix,runs}=trace(s,lv);
      for(const[a,b,l0]of runs){
        const n=Math.min(4096,b-a+1); if(n<2)continue; let S=l0*k;
        for(let j=0;j<n;j++){const i=ix[a+j];bufX[j]=SX(s.x[i],s.ox[i]);bufY[j]=SY(s.y[i],s.oy[i]);if(j)S+=Math.hypot(bufX[j]-bufX[j-1],bufY[j]-bufY[j-1]);bufS[j]=S}
        const S0=bufS[0],SE=bufS[n-1]; let got=0;
        const at=v=>{let lo=0,hi=n-1;while(hi-lo>1){const m=lo+hi>>1;bufS[m]>v?hi=m:lo=m}const u=(v-bufS[lo])/(bufS[hi]-bufS[lo]||1);return[bufX[lo]+(bufX[hi]-bufX[lo])*u,bufY[lo]+(bufY[hi]-bufY[lo])*u,bufX[hi]-bufX[lo],bufY[hi]-bufY[lo]]};
        for(const t of l.nv){
          const cs=[...t],last=t===l.nv[l.nv.length-1],ws=cs.map(c=>chw(c)*fs),wt=ws.reduce((p,c)=>p+c,0); if(SE-S0<wt+4)continue;
          const P=Math.max(l.s==='c'||focus?320:380,wt*1.9+70);
          for(let m=Math.floor(S0/P);m<=SE/P&&got<5;m++){
            const cd=[];
            const r0=Math.max(m*P,S0+wt/2+2),r1=Math.min((m+1)*P,SE-wt/2-2); if(r1<r0)continue;
            for(let j=0;j<9;j++){const c=r0+(r1-r0)*(j+.5)/9;
              const p=at(c); if(p[0]<xl+10||p[0]>W-12||p[1]<12||p[1]>yb-8)continue;
              const u=at(c-wt/2),v=at(c+wt/2),q=Math.hypot(v[0]-u[0],v[1]-u[1])/wt; if(q<(last?.88:.94)||it.some(o=>o.l===l&&Math.hypot(o.cx-p[0],o.cy-p[1])<Math.max(P*.62,wt*1.2+170)))continue; cd.push([q-Math.abs(j-4)*.005,c,u,v,p])}
            cd.sort((p,q)=>q[0]-p[0]);
            pick:for(const[,c,u,v,mp]of cd)for(const o of focus?.t==='route'?[1,-1]:[0,1,-1]){
              const dx=v[0]-u[0],dy=v[1]-u[1],vert=Math.abs(dy)>Math.abs(dx)*2.3, rev=vert?dy<0:dx<0;
              const off=o*(fs*.72+(focus?.t==='route'?Math.max(3.4,w*1.5)*.5+3:w*.5+1)), gl=[]; let q=0;const u0=u;
              if(vert){const ad=cs.map((c,i)=>ROT.test(c)?ws[i]*1.05:fs*1.02),T=ad.reduce((p,c)=>p+c,0); if(c-T/2<S0||c+T/2>SE)continue;
                for(let i=0;i<cs.length;i++){const sv=c+(rev?-1:1)*(q+ad[i]/2-T/2);q+=ad[i];const p=at(sv),d=Math.hypot(p[2],p[3])||1;gl.push([p[0]-p[3]/d*off,p[1]+p[2]/d*off,ROT.test(cs[i])?Math.PI/2:0,cs[i]])}}
              else for(let i=0;i<cs.length;i++){const sv=c+(rev?-1:1)*(q+ws[i]/2-wt/2);q+=ws[i];const p=at(sv),A=at(sv-fs*1.3),B=at(sv+fs*1.3),X=(B[0]-A[0])*(rev?-1:1),Y=(B[1]-A[1])*(rev?-1:1),d=Math.hypot(X,Y)||1;gl.push([p[0]-Y/d*off,p[1]+X/d*off,Math.atan2(Y,X),cs[i]])}
              let ok=true; for(let i=1;i<gl.length&&ok;i++)if(Math.abs(gl[i][2]-gl[i-1][2])>(last?.34:.22)&&!vert||vert&&Math.abs(gl[i][1]-gl[i-1][1])<fs*(ROT.test(gl[i][3]+gl[i-1][3])?.3:.93))ok=false;
              if(vert&&ok){const D0=Math.hypot(dx,dy)||1,e=gl.map(u=>((u[0]-u0[0])*dy-(u[1]-u0[1])*dx)/D0);if(Math.max(...e)-Math.min(...e)>fs*.9)ok=false}
              const bs=gl.map(u=>[u[0]-fs*.5,u[1]-fs*.55,u[0]+fs*.5,u[1]+fs*.55,-5-l.i]);
              if(!ok||!bs.every(b=>free(b,-5-l.i,false)))continue;
              bs.forEach(put); it.push({l,cx:mp[0],cy:mp[1],p:gl,fs,vert,wt,g:gl.map(u=>[(u[0]-cx)/k+V.x,(u[1]-cy)/k+V.y,u[2],u[3],0,0])}); got++;made++; break pick}
          }
          if(got)break;
        }
      }
    }
  }
  NC={t:performance.now(),z,it}; paintNames(it,fs);
}
function paintNames(it,fs){
  g.font=`700 ${fs}px ${FONT}`;g.textBaseline='middle';g.lineJoin='round';
  for(const q of it){const hot=nameHot(q.l); g.fillStyle=hot?C.ink:q.l.s==='c'?C.nc:C.np; g.strokeStyle=C.halo; g.lineWidth=3.8; g.globalAlpha=1;
    const p=q.p,a=p[0],b=p[p.length-1]; let one=!q.vert&&p.length>1;
    if(one){const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;let e0=0,e1=0;for(const u of p){const e=((u[0]-a[0])*dy-(u[1]-a[1])*dx)/d;e0=Math.min(e0,e);e1=Math.max(e1,e)}
      if(e1-e0>fs*.62)one=false;
      if(one){const t=p.map(u=>u[3]).join(''),e=(e0+e1)/2;g.save();g.translate((a[0]+b[0])/2+dy/d*e,(a[1]+b[1])/2-dx/d*e);g.rotate(Math.atan2(dy,dx));g.textAlign='center';g.strokeText(t,0,0);g.fillText(t,0,0);g.restore()}}
    if(!one){g.textAlign='center';for(const f of['strokeText','fillText'])for(const u of p){if(!u[2]){g[f](u[3],u[0],u[1]);continue}const c=Math.cos(u[2])*D,s=Math.sin(u[2])*D;g.setTransform(c,s,-s,c,u[0]*D,u[1]*D);g[f](u[3],0,0);g.setTransform(D,0,0,D,0,0)}}
    hitsL.push([q.l.i,p.map(u=>[u[0],u[1]]),fs]);
  }
  g.textAlign='start';
}
/* 시·군·구 이름: 구역 가운데. 큰 역이나 선에 가리면 구역 안에서 조금 비켜 놓는다 */
function sggNames(z,put,free){
  if(z<8&&gsel<0||focus)return;const fs=Math.round(lerp(z,8,10.5,10,12,12,13,14,14)*4)/4,f=`600 ${fs}px ${FONT}`;
  g.font=f;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.fillStyle=C.city;g.strokeStyle=C.land;g.lineWidth=3;g.globalAlpha=lerp(z,8,0,8.4,1,14.6,1,15.4,0);
  if(gsel>=0){const l=BASE.lab[gsel],s2=Math.max(14,fs+2.5),f2=`800 ${s2}px ${FONT}`,X=(l.x-V.x)*k+cx,Y=(l.y-V.y)*k+cy,ww=tw(l.n,f2)/2,R1=Math.max(0,Math.min(l.r*k*.8,190));let ok=null; // 고른 구역은 이름을 늘 크게
    for(const q of[0,.2,.4,.6,.8,1]){for(let j=0;j<(q?12:1);j++){const a=j*Math.PI/6,x=snap(X+Math.cos(a)*R1*q),y=snap(Y+Math.sin(a)*R1*q),b=[x-ww-3,y-s2*.7,x+ww+3,y+s2*.7,-9];if(free(b,-9,false)){ok=[x,y,b];break}}if(ok||!R1)break}
    if(!ok)ok=[snap(X),snap(Y),[X-ww-3,Y-s2*.7,X+ww+3,Y+s2*.7,-9]];
    if(ok[0]>-ww&&ok[0]<W+ww&&ok[1]>-20&&ok[1]<H+20){g.globalAlpha=1;g.font=f2;g.lineWidth=3.8;g.strokeStyle=C.halo;g.fillStyle=C.gu[2];g.strokeText(l.n,ok[0],ok[1]);g.fillText(l.n,ok[0],ok[1]);put(ok[2]);hitsG.push([gsel,ok[2]])}
    g.font=f;g.lineWidth=3;g.fillStyle=C.city;g.strokeStyle=C.land;g.globalAlpha=lerp(z,8,0,8.4,1,14.6,1,15.4,0)}
  for(const l of BASE.lab){if(l.i===gsel)continue;const r=l.r*k,ww=tw(l.n,f)/2;if(z<8||r<ww*.62)continue;const X=(l.x-V.x)*k+cx,Y=(l.y-V.y)*k+cy;if(X<-r||X>W+r||Y<-r||Y>H+r)continue;
    const R1=Math.max(0,Math.min(r-ww*.5,r*.62,150));let ok=null;
    for(const q of[0,.25,.5,.75,1]){for(let j=0;j<(q?12:1);j++){const a=j*Math.PI/6,x=snap(X+Math.cos(a)*R1*q),y=snap(Y+Math.sin(a)*R1*q),b=[x-ww-3,y-fs*.7,x+ww+3,y+fs*.7,-9];if(free(b,-9,false)){ok=[x,y,b];break}}if(ok||!R1)break}
    if(!ok)continue;put(ok[2]);hitsG.push([l.i,ok[2]]);g.strokeText(l.n,ok[0],ok[1]);g.fillText(l.n,ok[0],ok[1])}
  g.globalAlpha=1;g.textAlign='start';
}
function zoneNames(z,put,free){
  if(!vis.z||z<8.8||focus&&(focus.t==='line'||focus.t==='route'))return;
  for(const q of ZN){ if(!zoneOn(q))continue; const r=q.r*k,hot=q.i===zsel, wpx=(q.box[2]-q.box[0])*k; if(!hot&&(r<7&&wpx<34))continue;
    const X=(q.x-V.x)*k+cx,Y=(q.y-V.y)*k+cy; if(X<-60||X>W+60||Y<-20||Y>H+20)continue;
    const fs=Math.round((hot?14:lerp(z,9,10.5,12,12,15,14))*4)/4,f=`700 ${fs}px ${FONT}`,f2=`500 ${fs*.84}px ${FONT}`,t2=(q.k<2?ZT[q.k]:q.c)+' · '+q.a.toFixed(q.a<1?2:1)+'㎢';
    const w1=tw(q.n,NB)/100*fs,w2=tw(t2,`500 100px ${FONT}`)/100*fs*.84,two=r>30||hot;
    for(const[dx,dy]of[[0,0],[0,-r*.6],[0,r*.6],[-r*.6,0],[r*.6,0],[0,-r-10],[0,r+10]]){
      const ww=(two?Math.max(w1,w2):w1)/2+3,h=two?fs*1.25:fs*.65,b=[X+dx-ww,Y+dy-h,X+dx+ww,Y+dy+h,-7]; if(!hot&&!free(b,-8,false))continue; put(b);
      g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=3.6;g.strokeStyle=C.halo;g.fillStyle=C.z[q.k][2];const y1=Y+dy-(two?fs*.58:0);
      g.font=f;g.strokeText(q.n,X+dx,y1);g.fillText(q.n,X+dx,y1);if(two){g.font=f2;g.strokeText(t2,X+dx,y1+fs*1.16);g.fillText(t2,X+dx,y1+fs*1.16)}g.textAlign='start';hitsZ.push([q.i,b]);break}
  }
}
let hitsL=[],hitsZ=[],hitsG=[];
function drawStations(z,lv){
  const boxes=new Map(),cell=70, put=b=>{for(let i=b[0]/cell|0;i<=(b[2]/cell|0);i++)for(let j=b[1]/cell|0;j<=(b[3]/cell|0);j++){const q=i*4096+j;(boxes.get(q)||boxes.set(q,[]).get(q)).push(b)}},
   free=(b,own,hard)=>{for(let i=b[0]/cell|0;i<=(b[2]/cell|0);i++)for(let j=b[1]/cell|0;j<=(b[3]/cell|0);j++)for(const o of boxes.get(i*4096+j)||[])if(o[4]!==own&&b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]&&!(hard&&o[5]))return false;return true};
  hits=[];hitsL=[];hitsZ=[];hitsG=[]; const r0=Math.max(1.8,w*.62), list=[];
  const code=focus?.t==='svc'?SV[focus.i].id:'', rt=focus?.t==='route'?RT:null;
  for(const s of ORDER){
    const ro=rt&&rt.on.has(s.i), rk=ro&&rt.key.has(s.i);
    let ms=ro?s.m.filter(m=>rt.ln.has(m.l)):s.m.filter(m=>lineOn(m.l)); if(ro&&!ms.length)ms=s.m.slice(0,1); if(!ms.length)continue;
    let hot=true;
    if(focus){hot=rt?ro:focus.t==='line'?s.m.some(m=>m.l===focus.i):s.t.includes(code)}
    if(s.i===sel)hot=true;
    const op=new Set(ms.filter(m=>m.f===0).map(m=>m.l)).size;
    // 줌에 따라 표시할 역
    let lim; if(ro)lim=rk?0:rt.far&&s.t.includes('K')?7.4:10; else if(focus&&hot)lim=focus.t==='svc'?6:s.end?6:8.2;
    else if(s.t.includes('K')&&s.nat&&op)lim=s.rank>50?5:7.2; else if(op>1)lim=9.4; else if(op)lim=s.nat&&!s.met?8.4:10.2; else lim=ms.some(m=>m.f===1)?10.2:ms.some(m=>!L[m.l].u)?10.7:99;
    if(z<lim&&s.i!==sel)continue; if(focus&&!hot&&z<10.6)continue;
    const p=[];let A=1e9,B=1e9,E=-1e9,F=-1e9;
    for(const m of ms){const X=SX(m.x,m.ox),Y=SY(m.y,m.oy);if(p.some(u=>Math.abs(u[0]-X)<.7&&Math.abs(u[1]-Y)<.7))continue;p.push([X,Y,m]);A=Math.min(A,X);B=Math.min(B,Y);E=Math.max(E,X);F=Math.max(F,Y)}
    if(E<-90||A>W+90||F<-40||B>H+40)continue;
    list.push({s,p,op,hot,A,B,E,F,z:lim});
  }
  // 점: 한 노선 역은 색별로 모아 한 번에, 환승역은 그 위에
  const bat=new Map(),sp1=[];
  for(const{s,p,op,hot}of list)if(p.length===1){const col=op?L[p.find(u=>u[2].f===0)[2].l].c:C.con,key=col+(op?1:0)+(focus&&!hot?0:1);
    let o=bat.get(key);if(!o)bat.set(key,o={col,op,al:focus&&!hot?.28:1,path:new Path2D()});const r=op?r0:r0*.9;o.path.moveTo(p[0][0]+r,p[0][1]);o.path.arc(p[0][0],p[0][1],r,0,7)}
  for(const o of[...bat.values()].sort((a,b)=>a.op-b.op)){g.globalAlpha=o.al;g.fillStyle=o.op?'#fff':(dark?'#cdd6d9':'#fff');g.fill(o.path);g.strokeStyle=o.col;g.lineWidth=Math.max(1.1,r0*.45);g.stroke(o.path)}
  for(let q=list.length-1;q>=0;q--){const{s,p,op,hot,A,B,E,F}=list[q]; g.globalAlpha=focus&&!hot?.28:1;
    const big=op>1, r=big?r0*1.12:r0, ring=op>1?C.ink:op===1?(()=>{const l=L[p.find(u=>u[2].f===0)[2].l];return l.c})():C.con;
    const fill=op?'#fff':(dark?'#cdd6d9':'#fff');
    if(p.length>1){
      const h=E-A>=F-B; p.sort((a,b)=>h?a[0]-b[0]:a[1]-b[1]); const long=Math.hypot(E-A,F-B)>r*7+16;
      const path=()=>{g.beginPath();p.forEach((u,i)=>i?g.lineTo(u[0],u[1]):g.moveTo(u[0],u[1]));};
      const rc=big?(dark?'#0c171b':C.ink):ring;
      if(long&&z>13.4&&!focus){const u=[p[0]],v=p.slice(1);g.beginPath();while(v.length){let m=[1e9];for(const a of u)for(const b of v){const d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(d<m[0])m=[d,a,b]}g.moveTo(m[1][0],m[1][1]);g.lineTo(m[2][0],m[2][1]);u.push(m[2]);v.splice(v.indexOf(m[2]),1)}
        g.setLineDash([1,4]);g.strokeStyle=dark?'rgba(255,255,255,.6)':'rgba(20,32,43,.5)';g.lineWidth=2;g.stroke();g.setLineDash([]);
        for(const u of p){const fu=u[2].f,c=fu?C.con:L[u[2].l].c;g.beginPath();g.arc(u[0],u[1],fu?r*.85:r,0,7);g.fillStyle=fill;g.fill();g.strokeStyle=c;g.lineWidth=Math.max(1.6,r*.5);g.stroke()}
        if(z>14.1)sp1.push([s,p,r])}
      else if(long){path();g.strokeStyle=rc;g.lineWidth=r*1.1;g.stroke();path();g.strokeStyle=fill;g.lineWidth=Math.max(.6,r*1.1-2.4);g.stroke();
        for(const u of p){g.beginPath();g.arc(u[0],u[1],u[2].f?r*.85:r,0,7);g.fillStyle=fill;g.fill();g.strokeStyle=u[2].f?C.con:rc;g.lineWidth=Math.max(1.2,r*.42);g.stroke()}}
      else{path();g.strokeStyle=rc;g.lineWidth=2*r+Math.max(1.4,r*.5);g.stroke();path();g.strokeStyle=fill;g.lineWidth=Math.max(1,2*r-Math.max(1,r*.45));g.stroke()}}

    if(s.i===sel){g.beginPath();g.arc((A+E)/2,(B+F)/2,Math.max(14,Math.hypot(E-A,F-B)/2+r+7),0,7);g.strokeStyle=dark?'#7db4ff':'#0b57c2';g.lineWidth=3;g.stroke()}
    const b=[A-r,B-r,E+r,F+r,s.i,1]; if(!focus||hot)put(b); hits.push([s.i,(A+E)/2,(B+F)/2,b]);
  }
  g.globalAlpha=1; if(sel>=0)list.sort((a,b)=>(b.s.i===sel)-(a.s.i===sel));
  if(rt){list.sort((a,b)=>rt.key.has(b.s.i)-rt.key.has(a.s.i));g.textBaseline='middle';g.textAlign='center'; // 출발·도착 표시
    for(const[i,t]of[[rt.a,'출발'],[rt.b,'도착'],[rt.v,'경유']]){const o=list.find(v=>v.s.i===i);if(!o)continue;const X=(o.A+o.E)/2,Y=o.B-r0-17,f=`700 12.5px ${FONT}`,ww=tw(t,f)/2+9,b=[X-ww,Y-11,X+ww,Y+11,-20];put(b);put([o.A-r0-3,o.B-r0-3,o.E+r0+3,o.F+r0+3,-20]);
      g.beginPath();g.arc((o.A+o.E)/2,(o.B+o.F)/2,Math.max(6,r0*1.35),0,7);g.fillStyle='#fff';g.fill();g.lineWidth=4;g.strokeStyle=dark?'#7db4ff':'#0b57c2';g.stroke();
      g.fillStyle=dark?'#7db4ff':'#0b57c2';g.beginPath();g.roundRect?g.roundRect(b[0],b[1],ww*2,22,11):g.rect(b[0],b[1],ww*2,22);g.fill();g.beginPath();g.moveTo(X-5,Y+10);g.lineTo(X+5,Y+10);g.lineTo(X,Y+16);g.fill();g.fillStyle=dark?'#0b1a22':'#fff';g.font=f;g.fillText(t,X,Y+.5)}
    g.textAlign='start'}
  // 이름
  g.textBaseline='middle';g.lineJoin='round';for(const[s]of sp1)s.nb=null;
  let stage=0; const next=()=>{stage++;sggNames(z,put,free);lineNames(z,lv,put,free);zoneNames(z,put,free);g.globalAlpha=1;g.textBaseline='middle'};
  for(const{s,op,hot,A,B,E,F}of list){
    const rk=rt&&rt.key.has(s.i); if(!stage&&!rk&&s.rank<44&&s.i!==sel)next();
    if(focus&&!hot)continue; const big=rk||s.i===sel||op>1&&!rt||s.rank>50&&!rt, foc=focus&&hot;
    if(!foc&&s.i!==sel){if(op===1&&!s.nat&&z<11.1)continue;if(!op&&z<11.3)continue}
    const fs=s.i===sel?16:big?lerp(z,6,11.5,10,12,14,14.5):lerp(z,8,10.5,12,11.5,15,13.5), f=`${big?700:op?600:500} ${fs}px ${FONT}`;
    const xt=s.xg&&z>11.6&&(!focus||focus.t==='line'&&SV.some(v=>v.x&&v.l===focus.i&&v.st.includes(s.i)))&&SV.some(v=>v.x&&lineOn(v.l)&&v.st.includes(s.i)),tag=!focus&&s.t.includes('K')&&s.nat&&z>8.8?xt?'KTX·급행':'KTX':xt?'급행':'', tf=`800 ${fs*.68}px ${FONT}`;
    const wt=tw(s.n,f),W2=wt+(tag?tw(tag,tf)+4:0),h=fs*1.18,gp=4+w*.5;
    const mx=(A+E)/2,yy=(B+F)/2, R=[E+gp,yy],Lf=[A-gp-W2,yy],Bt=[mx-W2/2,F+gp+h/2],Tp=[mx-W2/2,B-gp-h/2];
    for(const[x,y]of s.ang?[Bt,Tp,R,Lf]:[R,Lf,Bt,Tp]){
      const b=[x-2,y-h/2,x+W2+2,y+h/2,s.i]; if(!free(b,s.i,s.rank>=17||z>13)&&s.i!==sel)continue; put(b);s.nb=b;
      const tx=snap(x),ty=snap(y+fs*.355);g.textBaseline='alphabetic';g.font=f;g.lineWidth=3.2;g.strokeStyle=C.halo;g.strokeText(s.n,tx,ty);g.fillStyle=op||rk?C.ink:C.lab;g.fillText(s.n,tx,ty);
      if(tag){const gx=snap(x+wt+4);g.font=tf;g.strokeText(tag,gx,ty);g.fillStyle=dark?'#8fbcff':'#0b57c2';g.fillText(tag,gx,ty)}g.textBaseline='middle';
      hits.push([s.i,x+W2/2,y,b]);break}
  }
  if(!stage)next();
  // 승강장이 떨어진 환승역은 점마다 어느 노선인지 적는다
  for(const[s,p,r]of sp1){const seen=[];for(const u of p){const l=L[u[2].l],t=l.t==='hsr'?'KTX':l.t2.replace(/^수도권 전철 |^서울 /,''),X=u[0],Y=u[1];if(X<-20||X>W+20||Y<-20||Y>H+20||seen.some(q=>q[0]===t&&Math.hypot(q[1]-X,q[2]-Y)<90))continue;
    const f=`700 11px ${FONT}`,ww=tw(t,f)+12;for(const[a,b,h]of[1,0].flatMap(h=>[[r+5,-8,h],[-r-5-ww,-8,h],[-ww/2,-r-21,h],[-ww/2,r+5,h]])){const q=[X+a,Y+b,X+a+ww,Y+b+16,-30],m=s.nb;if(!free(q,s.i,false)||h&&p.some(o=>o!==u&&Math.hypot(o[0]-X,o[1]-Y)>r&&o[0]>q[0]-r&&o[0]<q[2]+r&&o[1]>q[1]-r&&o[1]<q[3]+r)||m&&q[0]<m[2]&&q[2]>m[0]&&q[1]<m[3]&&q[3]>m[1])continue;put(q);seen.push([t,X,Y]);const fu=u[2].f;
      g.beginPath();g.roundRect?g.roundRect(q[0],q[1],ww,16,8):g.rect(q[0],q[1],ww,16);g.fillStyle=fu?C.land:l.c;g.fill();if(fu||dark&&l.lum<.34){g.strokeStyle=fu?C.con:'rgba(255,255,255,.55)';g.lineWidth=1.2;g.stroke()}
      g.font=f;g.fillStyle=fu?C.nc:ton(l.c);g.textBaseline='middle';g.fillText(t,snap(q[0]+6),snap(Y+b+8.5));break}}}
}
let lastS='';
function scaleBar(z){const mpp=40075016.7*Math.cos(LAT(V.y)*Math.PI/180)/(256*2**z);let m=mpp*90;const p=10**Math.floor(Math.log10(m)),n=[5,2,1].find(v=>v*p<=m)*p,t=n>=1000?n/1000+' km':n+' m',px=Math.round(n/mpp);if(t+px!==lastS){lastS=t+px;$('#scale').style.width=px+'px';$('#scale span').textContent=t}}
let lastMv=0,lastF=0,slow=0,low=false;
/* 화면의 실제 화소에 맞춰 그린다(휴대폰은 대개 3배). 너무 큰 화면만 2배에서 멈춘다 */
let PW=0,PH=0,wasMv=false;
const fullD=()=>{const r=devicePixelRatio||1;return Math.min(r,Math.max(2,Math.sqrt(7e6/Math.max(1,W*H))))};
const res=d=>{const f=d===devicePixelRatio&&PW,w=f?PW:Math.round(W*d),h=f?PH:Math.round(H*d);if(cv.width===w&&cv.height===h)return;D=w/W;cv.width=w;cv.height=h;dirty=true};
const snap=v=>wasMv?v:Math.round(v*D)/D; // 멈췄을 때 글자를 화소에 맞춘다
function loop(t){
  const mv=t-lastMv<170,full=fullD();
  if(dirty&&mv&&lastF){slow=slow*.85+(Math.min(200,t-lastF))*.15;if(slow>30)low=true;else if(slow<17)low=false}
  if(!mv&&nmStale||wasMv&&!mv)dirty=true;wasMv=mv;
  if(BASE&&W){res(mv&&low&&full>1?Math.max(1.2,full*.5):full);if(dirty){draw();lastF=t}else if(!mv){lastF=0;slow=slow||16}}
  requestAnimationFrame(loop)}

/* ── 이동 ── */
const ZMIN=5.6,ZMAX=17; let anim=0,saveT;
function clamp(){V.z=Math.max(ZMIN,Math.min(ZMAX,V.z));V.x=Math.max(PX(123.5),Math.min(PX(132.2),V.x));V.y=Math.max(PY(39.2),Math.min(PY(32.8),V.y));dirty=true;lastMv=performance.now();clearTimeout(saveT);saveT=setTimeout(store.set,400)}
function zoomAt(z,px,py){const k0=2**(V.z-12);z=Math.max(ZMIN,Math.min(ZMAX,z));const k1=2**(z-12);V.x+=(px-W/2)*(1/k0-1/k1);V.y+=(py-H/2)*(1/k0-1/k1);V.z=z;clamp()}
function fly(x,y,z,ms=520,me){cancelAnimationFrame(anim);if(!me&&Math.hypot(x-V.x,y-V.y)*2**(V.z-12)>3)window.__pan?.();if(calm.matches||document.hidden){V.x=x;V.y=y;V.z=z;clamp();return}
  const a={...V},t0=performance.now(),d=Math.hypot(x-a.x,y-a.y)*2**(Math.min(a.z,z)-12)/Math.max(W,H),dip=Math.min(2.2,Math.max(0,d-1)*.7);
  const step=t=>{const u=Math.min(1,(t-t0)/ms),e=u<.5?4*u*u*u:1-(-2*u+2)**3/2;V.z=a.z+(z-a.z)*e-dip*4*e*(1-e);V.x=a.x+(x-a.x)*e;V.y=a.y+(y-a.y)*e;clamp();if(u<1)anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)}
let SAB=0;const safe=()=>{const e=document.createElement('div');e.style.cssText='position:fixed;bottom:0;width:1px;visibility:hidden;height:env(safe-area-inset-bottom,0px)';document.body.append(e);SAB=e.offsetHeight;e.remove();document.documentElement.style.setProperty('--peek',128+SAB+'px')};safe();addEventListener('resize',safe);
const peek=()=>wide()?0:panel.classList.contains('open')?panel.offsetHeight:128+SAB;
function fit(b,maxZ=14,pad=0){ // 패널을 피해 화면에 맞춤
  const l=(wide()?372:16)+pad,r=70+pad*.6,t=70+pad*(wide()?.3:1.2),bt=(wide()?40:peek()+16)+pad*.5,aw=Math.max(120,W-l-r),ah=Math.max(120,H-t-bt);
  const z=Math.min(maxZ,12+Math.log2(Math.min(aw/Math.max(1,b[2]-b[0]),ah/Math.max(1,b[3]-b[1]))));const kk=2**(z-12);
  fly((b[0]+b[2])/2-(l+aw/2-W/2)/kk,(b[1]+b[3])/2-(t+ah/2-H/2)/kk,z)}
const box=(a,b,c,d)=>[PX(a),PY(d),PX(c),PY(b)];
function lineBox(l){let A=1e9,B=1e9,E=-1e9,F=-1e9;for(const s of l.sk)for(const c of s.lod[3].ch){A=Math.min(A,c[2]);B=Math.min(B,c[3]);E=Math.max(E,c[4]);F=Math.max(F,c[5])}return[A,B,E,F]}
const ptr=new Map();let moved=0,vel=[0,0],lastT=0,tapT=0,pinch=null;
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);cancelAnimationFrame(anim);if(ptr.size===1)moved=0;vel=[0,0];pinch=null;cv.classList.add('drag')});
cv.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const n=[e.clientX,e.clientY];
  if(ptr.size===1){const kk=2**(V.z-12),dx=n[0]-p[0],dy=n[1]-p[1];moved+=Math.hypot(dx,dy);if(moved>4){window.__pan?.();V.x-=dx/kk;V.y-=dy/kk;const t=performance.now(),dt=Math.max(1,t-lastT);vel=[.7*vel[0]+.3*dx/dt,.7*vel[1]+.3*dy/dt];lastT=t;clamp()}ptr.set(e.pointerId,n)}
  else{ptr.set(e.pointerId,n);const[a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];moved=99;
    if(pinch){const kk=2**(V.z-12);V.x-=(m[0]-pinch[1][0])/kk;V.y-=(m[1]-pinch[1][1])/kk;zoomAt(V.z+Math.log2(d/pinch[0]),m[0],m[1])}pinch=[d,m]}});
function up(e){if(!ptr.delete(e.pointerId))return;pinch=null;if(ptr.size)return;cv.classList.remove('drag');
  if(e.type==='pointerup'&&moved<=6){const t=performance.now();if(t-tapT<300){fly(V.x+(e.clientX-W/2)/2**(V.z-12)/2,V.y+(e.clientY-H/2)/2**(V.z-12)/2,Math.min(ZMAX,V.z+1),260);tapT=0}else{tapT=t;tap(e.clientX,e.clientY)}return}
  if(performance.now()-lastT<60&&!calm.matches&&Math.hypot(...vel)>.15){let v=[...vel],t0=performance.now();const s=t=>{const dt=Math.min(40,t-t0);t0=t;const kk=2**(V.z-12);V.x-=v[0]*dt/kk;V.y-=v[1]*dt/kk;const f=Math.exp(-dt/260);v[0]*=f;v[1]*=f;clamp();if(Math.hypot(...v)>.02)anim=requestAnimationFrame(s)};anim=requestAnimationFrame(s)}}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();cancelAnimationFrame(anim);const d=e.deltaY*(e.deltaMode?18:1);zoomAt(V.z-d*(e.ctrlKey?.012:.0028),e.clientX,e.clientY)},{passive:false});
cv.addEventListener('keydown',e=>{const s=80/2**(V.z-12),m={ArrowLeft:[-s,0],ArrowRight:[s,0],ArrowUp:[0,-s],ArrowDown:[0,s]}[e.key];if(m){window.__pan?.();V.x+=m[0];V.y+=m[1];clamp();e.preventDefault()}else if(e.key==='+'||e.key==='=')zoomAt(V.z+.5,W/2,H/2);else if(e.key==='-')zoomAt(V.z-.5,W/2,H/2);else if(e.key==='Escape')clear()});
$('#zi').onclick=()=>fly(V.x,V.y,Math.min(ZMAX,V.z+1),220);$('#zo').onclick=()=>fly(V.x,V.y,Math.max(ZMIN,V.z-1),220);
$('#bg').onclick=()=>{mapMode=dark?'light':'dark';theme();store.set()};
function tap(x,y){
  let best=null;for(const[i,X,Y,b]of hits){const dx=Math.max(b[0]-x,0,x-b[2]),dy=Math.max(b[1]-y,0,y-b[3]),d=Math.hypot(dx,dy)+Math.hypot(X-x,Y-y)*.05;if(d<20&&(!best||d<best[0]))best=[d,i]}
  if(view.t==='route'&&gapR()){if(best)pickSt(best[1]);return} // 역을 고르는 중
  if(focus?.t==='route'){if(best&&best[0]<11){openStation(best[1],false);return} // 경로를 보는 동안에는 역과 경로만 누를 수 있다
    let bl=null;k=2**(V.z-12);cx=W/2;cy=H/2;for(const p of RT.pc){const s=SK[p.si],{ix,runs}=trace(s,V.z<9?2:1);for(const[a,b]of runs)for(let j=a+1;j<=b;j++){const i=ix[j-1],h=ix[j];if(h<=p.f||i>=p.t)continue;const ax=SX(s.x[i],s.ox[i]),ay=SY(s.y[i],s.oy[i]),vx=SX(s.x[h],s.ox[h])-ax,vy=SY(s.y[h],s.oy[h])-ay,t=Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy||1))),d=Math.hypot(ax+t*vx-x,ay+t*vy-y);if(d<16&&(!bl||d<bl[0]))bl=[d,p.j]}}
    if(bl)openFare({leg:bl[1]});else if(best)openStation(best[1],false);return}
  if(best&&best[0]>7)for(const[i,p,f]of hitsL)if(p.some(u=>Math.abs(u[0]-x)<f*.7&&Math.abs(u[1]-y)<f*.7)){openLine(i,false);return}
  if(!best||best[0]>7){const h=hitsG.find(([,b])=>x>b[0]-6&&x<b[2]+6&&y>b[1]-10&&y<b[3]+10);if(h){openGu(h[0]);return}}
  if(best){openStation(best[1],false);return}
  for(const[i,p,f]of hitsL)if(p.some(u=>Math.abs(u[0]-x)<f*.8&&Math.abs(u[1]-y)<f*.8)){openLine(i,false);return}
  for(const[i,b]of hitsZ)if(x>b[0]&&x<b[2]&&y>b[1]&&y<b[3]){openZone(i,false);return}
  for(const[i,b]of hitsP)if(x>b[0]&&x<b[2]&&y>b[1]&&y<b[3]){openPlace(i);return}
  let bl=null;k=2**(V.z-12);const lv=V.z<9?2:1;
  for(const l of L){if(!lineOn(l.i)||(l.s==='p'&&pa(l,V.z)<.3))continue;for(const s of l.sk){const{ix,runs}=trace(s,lv);for(const[a,b]of runs)for(let j=a+1;j<=b;j++){const i=ix[j-1],h=ix[j],ax=SX(s.x[i],s.ox[i]),ay=SY(s.y[i],s.oy[i]),bx=SX(s.x[h],s.ox[h]),by=SY(s.y[h],s.oy[h]),vx=bx-ax,vy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy||1))),d=Math.hypot(ax+t*vx-x,ay+t*vy-y);if(d<13&&(!bl||d<bl[0]))bl=[d,l.i]}}}
  if(bl){openLine(bl[1],false);return}
  if(V.z>8.8){const wx=V.x+(x-W/2)/k,wy=V.y+(y-H/2)/k;let bz=null;for(const q of ZN)if(zoneOn(q)&&inZone(q,wx,wy)&&(!bz||q.a<bz.a))bz=q;if(bz&&bz.i!==zsel){openZone(bz.i,false);return}}
  if(focus||sel>=0||zsel>=0||gsel>=0)clear();
}
/* 시·군·구 이름을 누르면 그 구역을 칠한다. 다시 누르거나 빈 곳을 누르면 풀린다 */
function openGu(i){const on=gsel!==i;clear();if(on){gsel=i;selBar()}}

/* ── 패널 ── */
const SN={o:'운행 중',c:'공사 중',p:'계획'};
const ends=l=>{if(l.sec)return l.sec;const s=l.st[0],a=ST[s[0][0]].n,b=ST[s[s.length-1][0]].n;return a===b?a+' 순환':a+' ~ '+b};
const badge=i=>{const l=L[i];return l.s==='o'?`<span class="bdg" style="--c:${l.c};--t:${ton(l.c)}">${esc(l.a)}</span>`:`<span class="bdg g ${l.s}">${esc(l.t2)}</span>`};
const sw=l=>`<i class="sw ${l.s}" style="--c:${l.c||'var(--grey)'}"></i>`;
const REG=[['수도권',126.55,37.2,127.3,37.8],['서울',126.8,37.45,127.16,37.68],['인천',126.4,37.36,126.8,37.62],['부산',128.78,35.0,129.3,35.36],['울산',129.08,35.44,129.46,35.67],['대구',128.4,35.72,128.86,36.0],['대전',127.28,36.24,127.5,36.48],['광주',126.74,35.07,126.96,35.24],['울릉도·독도',130.72,37.16,131.95,37.6],['전국',125.9,33.1,131.98,38.6]];
const GR=['수도권','부산','울산','대구','대전','광주','국가철도'],GT={'대전':'대전·충청','국가철도':'국가철도(전국)'},SUB=[['o','운행 중'],['c','공사 중'],['p','계획'],['u','기존선 개량 계획']];
/* 묶음 스위치: 켜짐 / 일부만 켜짐 / 꺼짐. 기존선 개량은 겹쳐 보여서 따로 켠다 */
const pickL=key=>{const[a,b]=key.split('|');return L.filter(l=>l.g.includes(a)&&(b?(b==='u'?l.u:!l.u&&l.s===b):!l.u))};
const stOf=key=>{const ids=key[0]==='z'?(key==='z'?['z0','z1','z2']:[key]):pickL(key).map(l=>l.id),n=ids.filter(i=>!off.has(i)).length,v=key[0]==='z'&&!vis.z;return v||!n?'false':n===ids.length?'true':'mixed'};
const allTg=(key,name)=>`<button class="tg" role="checkbox" aria-checked="${stOf(key)}" data-all="${key}" aria-label="${esc(name)} 전체 표시"><i></i></button>`;
const lineRow=l=>`<div class="ln"><button class="go" data-line="${l.i}">${sw(l)}<span><b>${esc(l.t2)}${l.s==='o'?`<code>${l.c}</code>`:''}</b><span class="s">${l.t2!==l.n?esc(l.n)+' · ':''}${esc(ends(l))}${l.d?' · '+esc(l.d):''}</span></span></button><button class="tg" role="switch" aria-checked="${!off.has(l.id)}" data-tog="${l.i}" aria-label="${esc(l.t2)} 표시"><i></i></button></div>`;
/* 노선색: 운행 노선은 l.c, 공사·계획 노선은 l.h(상세 화면에서만 쓰고 지도에는 회색 유지) */
const hexBtn=(c,big)=>`<button class="hex" data-hex="${c}" aria-label="${c} 복사">${big?`<i style="background:${c}"></i>`:''}<code>${c}</code><span>복사</span></button>`;
function colorRow(l){
  const op=l.s==='o',c=op?l.c:l.h,nt=[];
  if(l.hk==='k')nt.push(op?'고속철도(KTX) 대표색입니다. 고속선마다 따로 정한 색은 없습니다.':'고속철도(KTX) 대표색입니다. 노선에 따로 정한 색은 없습니다.');
  if(l.hk==='r')nt.push('노선별로 정한 색이 없어 이 지도에서 일반철도에 쓰는 색입니다.');
  if(l.hk==='a')nt.push('개통 전이라 바뀔 수 있습니다.');
  if(l.hk==='n')nt.push('아직 정해지거나 알려진 색이 없습니다.');
  if(l.hn)nt.push(esc(l.hn));
  if(l.ha)nt.push(`자료에 따라 ${l.ha}로도 적습니다.`);
  if(!op)nt.push('지도에는 개통 전까지 회색으로 표시합니다.');
  return`<dt${c?' class="top"':''}>노선색</dt><dd>${c?hexBtn(c,true):'미정'}${nt.length?`<small>${nt.join(' ')}</small>`:''}</dd>`;
}
async function copyHex(b){
  const t=b.dataset.hex;let ok=false;
  try{await navigator.clipboard.writeText(t);ok=true}catch{const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.append(a);a.select();try{ok=document.execCommand('copy')}catch{}a.remove()}
  const s=b.lastElementChild;s.textContent=ok?'복사됨':'길게 눌러 복사';clearTimeout(b._t);b._t=setTimeout(()=>{s.textContent='복사'},1600);
}
const opened=new Set();
function frame(key,name,cnt,inner){const o=opened.has(key);return`<div class="grp"><div class="gh"><button class="gt" data-open="${key}" aria-expanded="${o}"><b>${esc(name)}</b><small>${cnt}</small></button>${allTg(key,name)}</div>${o?inner():''}</div>`}
const subHead=(key,name,n,full)=>`<div class="sh"><span>${name}<small>${n}개</small></span>${allTg(key,full)}</div>`;
function lineGroup(n){
  const subs=SUB.map(([s,t])=>[s,t,pickL(n+'|'+s)]).filter(v=>v[2].length),nm=GT[n]||n;
  return frame(n,nm,subs.filter(v=>v[0]!=='u').map(v=>v[1].replace(' 중','')+' '+v[2].length).join(' · '),()=>subs.map(([s,t,ls])=>subHead(n+'|'+s,t,ls.length,nm+' '+t)+ls.map(lineRow).join('')).join(''));
}
const zoneRow=q=>`<div class="ln"><button class="go" data-zone="${q.i}"><i class="zs" style="--f:${C.z[q.k][0]};--s:${C.z[q.k][1]}"></i><span><b>${esc(q.n)}</b><span class="s">${q.k===2&&q.c!==ZT[2]?esc(q.c)+' · ':''}${esc(q.s)} · ${q.a.toFixed(2)}㎢</span></span></button></div>`;
function home(){
  view={t:'home'}; const top=body.scrollTop;
  body.innerHTML=`<section><h2>지도에 표시</h2><div class="row">${['o','c','p','z'].map(s=>`<button class="chip" data-vis="${s}" aria-pressed="${vis[s]}">${s==='z'?`<svg width="16" height="14" aria-hidden="true"><path d="M2 3l7-2 6 4-2 7-9 1z" fill="${C.z[0][0]}" stroke="${C.z[0][1]}" stroke-width="1.6"/></svg>신도시·지구`:`<svg width="20" height="6" aria-hidden="true"><path d="M0 3h20" stroke="${s==='o'?'#00A84D':'#8a939b'}" stroke-width="${s==='p'?3:5}" ${s==='p'?'stroke-dasharray="5 3"':''}/></svg>${SN[s]}`}</button>`).join('')}</div></section>
  <section><h2>열차별로 보기</h2><div class="row">${SV.map((s,i)=>s.x?'':`<button class="chip" data-svc="${i}" aria-pressed="${focus?.t==='svc'&&focus.i===i}"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="${s.c}"/></svg>${s.n}<code>${s.c}</code></button>`).join('')}</div></section>
  ${SV.some(s=>s.x)?`<section><h2>급행전철</h2><div class="row">${SV.map((s,i)=>s.x?`<button class="chip" data-xp="${i}"><svg width="20" height="8" aria-hidden="true"><path d="M0 4h20" stroke="${s.c}" stroke-width="7"/><path d="M0 4h20" stroke="#fff" stroke-width="2"/></svg>${s.n}</button>`:'').join('')}</div><p class="sub xh">노선 가운데 흰 줄이 급행이 역을 건너뛰는 구간입니다.</p></section>`:''}
  <section><h2>지역으로 이동</h2><div class="row">${REG.map((r,i)=>`<button class="chip" data-reg="${i}">${r[0]}</button>`).join('')}</div></section>
  <h2 class="gl">묶음별로 켜고 끄기</h2>
  ${GR.map(lineGroup).join('')}
  ${frame('z','신도시·공공주택지구',ZT.map((t,i)=>t.replace(' 신도시','')+' '+ZN.filter(q=>q.k===i).length).join(' · '),()=>ZT.map((t,i)=>{const ls=ZN.filter(q=>q.k===i);return subHead('z'+i,t,ls.length,t)+ls.map(zoneRow).join('')}).join(''))}
  <div class="foot"><p>운행 노선의 역 위치와 선로는 국가철도공단·서울교통공사 공공데이터와 OpenStreetMap(2026년 9월)을 썼습니다. 여러 노선이 같은 선로를 쓰는 곳은 나란히 벌려 그렸고, 크게 확대하면 실제 자리에 가깝게 모입니다. 석불·북영천·추암·삼척해변·신보성·대야역은 운임표의 거리로 자리를 구해 수백 m 다를 수 있습니다.</p><p>공사·계획 노선은 제4차 국가철도망 구축계획 고시(2021-936호)와 제5차 계획(안) 공청회 자료, 지자체 도시철도망 계획을 바탕으로 2026년 12월 27일까지 확인한 내용입니다. 제5차 계획은 아직 고시 전이라 바뀔 수 있습니다. 국가철도망 노선은 공청회 자료의 축척이 작은 노선도를 따라 그려 실제와 수백 m 차이 날 수 있고, 그 밖의 계획선은 역을 이은 추정선입니다.</p><p>길찾기 시간은 열차를 기다리는 시간을 빼고 역간 이동시간과 환승 시간만 더한 값입니다. 1~9호선과 급행은 서울시 열차시각표에서 뽑은 역간 시간, 그 밖의 운행 노선은 나무위키의 구간별 소요시간(표정속도)을 역간 거리로 나눈 값, KTX·일반열차는 노선별 평균 속도로 어림한 값입니다. 환승 시간은 서울교통공사 환승역거리 소요시간 자료(걷는 속도 1.2m/s)를 쓰고, 자료가 없는 역은 어림했습니다. ‘짧은 거리’는 거리 차이가 1% 안팎이면 환승이 적은 경로를 고릅니다. 이어서 운행하는 연장선은 환승으로 세지 않습니다. 급행은 1·9호선만 넣었고, 같은 노선의 급행과 일반을 갈아타면 환승으로 셉니다.</p><p>요금은 한국철도공사 운임표(광역전철 2026년 12월 31일, KTX 10월 21일, ITX-새마을·마음과 무궁화호·누리로 8월 19일, ITX-청춘 2025년 4월 18일 기준)와 신분당선·GTX-A·공항철도·각 도시철도 운임표를 따랐습니다. 광역전철 운임표에 없는 지하철역끼리는 두 역 사이 최단거리로 계산하고, 역 사이 거리는 공개된 역간거리 자료를 그 운임표에 맞게 0.15km 안에서 다듬어 씁니다.</p><p>노선색 코드는 위키백과의 한국 철도 노선색 표(한국철도공사 사인류 매뉴얼과 운영사 자료를 정리한 값)와 나무위키 노선 문서를 견주어 적었습니다. 두 자료가 다르면 노선 상세에 함께 적었고, 공사·계획 노선의 색은 상세 화면에만 보입니다.</p><p>신도시·공공주택지구 경계는 국토교통부 택지정보시스템의 사업지구경계(2026년 11월 25일 반영분)를 화면에서 따라 그린 것으로 10~20m 정도 어긋날 수 있습니다. 부동산 거래나 인허가 판단에는 고시 도면을 확인하세요.</p><p>노선·역 자료 © OpenStreetMap contributors (ODbL), 행정경계 통계청(2026년 7월 개편 반영), 해외 윤곽 Natural Earth.</p></div>`;
  window.__home?.(body); // 웹앱에서 설치·업데이트 안내를 덧붙이는 자리
  body.scrollTop=top;
}
function syncTg(){body.querySelectorAll('[data-all]').forEach(b=>b.setAttribute('aria-checked',stOf(b.dataset.all)));body.querySelectorAll('[data-tog]').forEach(b=>b.setAttribute('aria-checked',!off.has(L[b.dataset.tog].id)));body.querySelectorAll('[data-vis]').forEach(b=>b.setAttribute('aria-pressed',vis[b.dataset.vis]))}
function openZone(i,go=true){
  const q0=ZN[i];focus=null;sel=-1;zsel=i;view={t:'zone',i};q.value='';$('#qx').hidden=true;off.delete('z'+q0.k);vis.z=true;selBar();
  const lim=1000*M2(LAT(q0.y)),near=ST.map(s=>{if(s.x<q0.box[0]-lim||s.x>q0.box[2]+lim||s.y<q0.box[1]-lim||s.y>q0.box[3]+lim)return null;if(s.m.every(m=>L[m.l].u))return null;if(inZone(q0,s.x,s.y))return[0,s];let d=1e9;for(let j=0;j<q0.vx.length;j+=2)d=Math.min(d,Math.hypot(q0.vx[j]-s.x,q0.vx[j+1]-s.y));return d<lim?[d/lim*1000,s]:null}).filter(Boolean).sort((a,b)=>a[0]-b[0]||a[1].f-b[1].f);
  const row=([d,s])=>`<button data-st="${s.i}"><b>${esc(s.n)}</b>${d?`<em>${Math.max(50,Math.round(d/50)*50)}m</em>`:''}${[...new Set(s.m.filter(m=>s.op?m.f===0:!L[m.l].u).map(m=>m.l))].slice(0,6).map(badge).join('')}</button>`;
  const a=near.filter(v=>!v[0]),b=near.filter(v=>v[0]);
  body.innerHTML=`<div class="det"><button class="back" data-home>‹ 전체 목록</button><h2>${esc(q0.n)}</h2>
   <dl class="kv"><dt>구분</dt><dd>${esc(q0.c)}</dd><dt>단계</dt><dd>${esc(q0.s)}</dd><dt>면적</dt><dd>${q0.e?'약 ':''}${q0.a.toFixed(2)}㎢ (${Math.round(q0.a*30.25).toLocaleString()}만 평)</dd></dl>
   ${a.length?`<h3 class="seg">지구 안의 역</h3><div class="res z">${a.map(row).join('')}</div>`:''}${b.length?`<h3 class="seg">경계에서 1km 안의 역</h3><div class="res z">${b.slice(0,14).map(row).join('')}</div>`:''}${near.length?'':'<p class="sub">1km 안에 표시된 역이 없습니다.</p>'}</div>`;
  body.scrollTop=0;sheet(!wide()&&!go);if(go){sheet(false);fit(q0.box,14.2)}dirty=true;store.set();
}
function selBar(){const b=$('#sel');b.classList.toggle('on',!!focus||gsel>=0);if(!focus&&gsel>=0)b.firstElementChild.textContent=BASE.lab[gsel].n;if(focus)b.firstElementChild.textContent=focus.t==='route'?[R.a,R.vo?R.v:-1,R.b].filter(i=>i>=0).map(i=>ST[i].n).join(' → '):focus.t==='svc'?SV[focus.i].n+' 운행 구간':L[focus.i].t2}
function openLine(i,go=true){
  const l=L[i];focus={t:'line',i};sel=-1;zsel=-1;off.delete(l.id);vis[l.s]=true;view={t:'line',i};q.value='';$('#qx').hidden=true;
  const XL=SV.filter(v=>v.x&&v.l===i),n=new Set(l.st.flat().map(s=>s[0])).size,c=l.s==='o'?l.c:'var(--grey)';
  const names=l.st.map(sg=>{const a=ST[sg[0][0]].n,b=ST[sg[sg.length-1][0]].n;return a===b?a+' 순환':a+' ~ '+b});
  body.innerHTML=`<div class="det"><button class="back" data-home>‹ 전체 목록</button><h2>${esc(l.t2)}</h2>${l.t2!==l.n?`<p class="sub">${esc(l.n)}</p>`:''}
   <dl class="kv"><dt>상태</dt><dd>${l.u?'기존선 개량 계획':SN[l.s]}${l.d?' · '+esc(l.d):''}</dd><dt>구간</dt><dd>${l.sec?esc(l.sec):names.map(esc).join('<br>')}</dd><dt>${l.s==='o'?'정차역':'표시한 역'}</dt><dd>${n}개</dd><dt>${l.s==='o'?'선로 길이':'추정 길이'}</dt><dd>약 ${Math.round(l.km)}km</dd>${colorRow(l)}</dl>
   ${l.note?`<p class="sub">${esc(l.note)}</p>`:''}
   ${l.u?'':`<button class="fbt" data-fk="${i}">요금 체계표</button>`}
   ${XL.length?`<p class="row">${XL.map(v=>`<button class="bdg xb" data-xp="${SV.indexOf(v)}" style="--c:${v.c};--t:${ton(v.c)}">${esc(v.n)}</button>`).join('')}</p>`:''}
   ${l.st.map((sg,j)=>`${l.st.length>1?`<h3 class="seg">${esc(names[j])}</h3>`:''}<ol class="stl" style="--c:${c}">${sg.map(([s,f])=>{const S=ST[s],o=[...new Set(S.m.filter(m=>m.l!==i&&m.f===0).map(m=>m.l))],nt=l.ns&&l.ns[s];
     return`<li class="${f&3?'f':o.length?'x':''}"><button data-st="${s}">${esc(S.n)}${S.xg&&XL.some(v=>v.st.includes(s))?'<em class="xe">급행</em>':''}${nt?`<em>${esc(nt)}</em>`:''}${f&4?'<em>위치 추정</em>':''}${o.map(badge).join('')}</button></li>`}).join('')}</ol>`).join('')}</div>`;
  body.scrollTop=0;selBar();if(go){sheet(false);fit(lineBox(l))}else sheet(false);dirty=true;store.set();
}
const XD={x:'김포공항~중앙보훈병원을 오가며, 큰 역에서 일반열차를 앞지릅니다.',i:'용산~구로는 모든 역에 서고, 구로~동인천에서 역을 건너뜁니다. 2026년 5월 26일부터 특급을 없애고 대방·신길·개봉·동암·제물포에도 섭니다.',k:'청량리~구로와 천안~신창은 모든 역에 섭니다. 출퇴근 시간 일부 열차는 금천구청·의왕에도 섭니다.',n:'동두천~광운대에서만 역을 건너뛰고, 광운대부터는 모든 역에 섭니다.',s:'지상 서울역에서 떠납니다. 신창 방면 열차는 영등포를 지나칩니다. 하루 운행이 매우 적어 길찾기에는 넣지 않았습니다.'};
function openX(i,go=true){
  const x=SV[i],b=x.l,nm=x.st.map(g=>ST[g].n),al=new Set(L[b].st.flat().map(v=>v[0]));focus={t:'svc',i};sel=-1;zsel=-1;off.delete(L[b].id);vis.o=true;view={t:'xp',i};q.value='';$('#qx').hidden=true;
  const ct=(a)=>a[0]+a[1]?`${a[0]}·${a[1]}회`:'운행 안 함';let t=0;
  body.innerHTML=`<div class="det"><button class="back" data-home>‹ 전체 목록</button><h2>${esc(x.n)}</h2>
   <dl class="kv"><dt>구간</dt><dd>${esc(nm[0])} ~ ${esc(nm[nm.length-1])}</dd><dt>건너뛰는 구간</dt><dd>${esc(nm[x.sk[0]])} ~ ${esc(nm[x.sk[1]])}</dd><dt>정차역</dt><dd>${x.st.length}개</dd><dt>소요시간</dt><dd>약 ${mnT(x.sec)} · ${kmT(x.km)}</dd><dt>평일 운행</dt><dd>방향별 ${ct(x.cnt)}</dd><dt>휴일 운행</dt><dd>${x.cnh[0]+x.cnh[1]?'방향별 ':''}${ct(x.cnh)}</dd></dl>
   <p class="sub">${XD[x.id]||''}</p><button class="cta" data-line="${b}">${esc(L[b].n)} 전체 보기</button>
   <ol class="stl" style="--c:${x.c}">${x.st.map((s,j)=>{const S=ST[s],o=[...new Set(S.m.filter(m=>m.l!==b&&m.f===0).map(m=>m.l))];if(j)t+=x.hop[j-1][0];
     return`<li class="${o.length?'x':''}"><button data-st="${s}">${esc(S.n)}<em>${j?mnT(t):'출발'}</em>${o.map(badge).join('')}</button></li>`}).join('')}</ol></div>`;
  body.scrollTop=0;selBar();sheet(false);if(go){let v=[1e9,1e9,-1e9,-1e9];for(const[a,f,t]of x.r){const s=SK[a];for(let j=f;j<=t;j++){v[0]=Math.min(v[0],s.x[j]);v[1]=Math.min(v[1],s.y[j]);v[2]=Math.max(v[2],s.x[j]);v[3]=Math.max(v[3],s.y[j])}}fit(v)}dirty=true;store.set();
}
function openStation(i,go=true){
  if(view.t==='route')R.y=body.scrollTop;
  const s=ST[i];sel=i;zsel=-1;view={t:'st',i};q.value='';$('#qx').hidden=true;
  const rv=focus?.t==='route';
  if(focus&&!rv&&!(focus.t==='line'?s.m.some(m=>m.l===focus.i):s.t.includes(SV[focus.i].id)))focus=null;
  const ls=[...new Set(s.m.map(m=>m.l))],op=ls.filter(x=>s.m.some(m=>m.l===x&&m.f===0)),fu=ls.filter(x=>!op.includes(x));
  const nm=s.n.replace(/\(.*?\)/g,''),ko=nm+'역',ap=s.m.every(m=>m.ap)&&s.f>0;
  const adj=x=>{const l=L[x],r=[];for(const sg of l.st)sg.forEach(([a],j)=>{if(a===i)r.push([sg[j-1],sg[j+1]])});
    const pr=[...new Set(r.map(v=>v[0]&&v[0][0]).filter(v=>v!=null&&v!==i))],nx=[...new Set(r.map(v=>v[1]&&v[1][0]).filter(v=>v!=null&&v!==i&&!pr.includes(v)))];
    const fut=a=>l.s==='o'&&ST[a].m.some(m=>m.l===x&&m.f)?'(공사 중)':'';
    const bt=(v,d)=>v.map(a=>`<button data-st="${a}">${d<0?'‹ ':''}${esc(ST[a].n)}${fut(a)}${d>0?' ›':''}</button>`).join('');
    const nt=l.ns&&l.ns[i];
    return`<div><button data-line="${x}" style="justify-self:start">${badge(x)}</button>${nt?`<span class="sub">${esc(nt)}</span>`:l.s!=='o'&&l.d?`<span class="sub">${SN[l.s]} · ${esc(l.d)}</span>`:l.s!=='o'?`<span class="sub">${SN[l.s]}</span>`:''}<div class="nx"><span>${bt(pr,-1)}</span><span>${bt(nx,1)}</span></div></div>`};
  const tr=[...s.t].map(c=>SV.find(v=>v.id===c)).filter(v=>!v.x),xs=SV.map((v,j)=>[v,j]).filter(([v])=>v.x&&v.st.includes(i));
  body.innerHTML=`<div class="det">${rv?'<button class="back" data-route>‹ 길찾기 결과</button>':'<button class="back" data-home>‹ 전체 목록</button>'}<h2>${esc(s.n)}</h2>
   <p class="sub">${op.length>1?`${op.length}개 노선이 만나는 역`:op.length?'운행 중':s.f===1?'공사 중인 역':'계획된 역'}${ap?' · 위치 추정':''}</p>
   ${tr.length?`<p class="row">${tr.map(v=>`<button class="bdg" data-svc="${SV.indexOf(v)}" style="--c:${v.c};--t:${ton(v.c)}">${v.n}</button>`).join('')}</p><p class="sub">열차마다 서는 역이 달라 예매 전에 시간표를 확인하세요.</p>`:s.nat&&!s.met?'<p class="sub">무궁화호·누리로 등 일반열차 노선의 역</p>':''}
   ${xs.length?`<p class="row">${xs.map(([v,j])=>`<button class="bdg xb" data-xp="${j}" style="--c:${v.c};--t:${ton(v.c)}">${esc(v.n)}</button>`).join('')}</p>`:''}
   <div class="ft"><button data-from="${i}">여기서 출발</button><button data-via="${i}">여기 경유</button><button data-to="${i}">여기로 도착</button></div>
   <div class="adj">${op.map(adj).join('')}${fu.map(adj).join('')}</div>
   <div class="lk"><a href="https://map.naver.com/p/search/${encodeURIComponent(ko)}" target="_blank" rel="noopener">네이버지도</a><a href="https://map.kakao.com/link/map/${encodeURIComponent(ko)},${s.la},${s.lo}" target="_blank" rel="noopener">카카오맵</a><a href="https://namu.wiki/w/${encodeURIComponent(ko)}" target="_blank" rel="noopener">나무위키</a></div>
   <p class="sub">${s.la.toFixed(5)}, ${s.lo.toFixed(5)}</p></div>`;
  body.scrollTop=0;selBar();sheet(!wide());dirty=true;
  const kk=2**(V.z-12),X=(s.x-V.x)*kk+W/2,Y=(s.y-V.y)*kk+H/2,bad=X<(wide()?390:30)||X>W-70||Y<70||Y>H-(wide()?40:peek()+30);
  if(go||bad){const z=go?Math.max(V.z,13.2):V.z,z2=2**(z-12);fly(s.x-(wide()?180:0)/z2,s.y+(wide()?0:peek()/2)/z2,z)}
}
function svc(i){zsel=-1;focus=focus?.t==='svc'&&focus.i===i&&view.t==='home'?null:{t:'svc',i};sel=-1;selBar();home();dirty=true;if(focus){for(const l of L)if(l.t!=='plan'&&l.s==='o')off.delete(l.id);vis.o=true;sheet(false);
  let b=[1e9,1e9,-1e9,-1e9];for(const[a,f,t]of SV[i].r){const s=SK[a];for(let j=f;j<=t;j++){b[0]=Math.min(b[0],s.x[j]);b[1]=Math.min(b[1],s.y[j]);b[2]=Math.max(b[2],s.x[j]);b[3]=Math.max(b[3],s.y[j])}}fit(b);home()}}
function clear(){focus=null;RT=null;sel=-1;zsel=-1;gsel=-1;selBar();home();dirty=true}
function sheet(o){panel.classList.toggle('open',o);$('#grab').setAttribute('aria-expanded',o);$('#grab').setAttribute('aria-label',o?'목록 접기':'목록 펼치기')}
$('#sel button').onclick=clear;$('#sel span').onclick=()=>{if(focus?.t==='route')openRoute()};$('#rt').onclick=()=>openRoute();
body.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.hex){copyHex(b);return}
  if(d.pick){const same=b.getAttribute('aria-checked')==='true';R.more=same?b.getAttribute('aria-expanded')!=='true':true;R.pick=isNaN(d.pick)?d.pick:+d.pick;showRoute(!same);const c=body.querySelector('.rc.on');if(c){const y=c.getBoundingClientRect().top-body.getBoundingClientRect().top;if(y<0||y>body.clientHeight*.5)body.scrollTop+=y-10;c.querySelector('button').focus({preventScroll:true})}return}
  if('addvia'in d){R.vo=true;R.v=-1;R.act='v';fieldsR();calcRoute();$('#rv').focus();return}
  if('delvia'in d){R.vo=false;R.v=-1;R.act=gapR()||'b';fieldsR();calcRoute();return}
  if(d.plan){R.plan=d.plan==='1';calcRoute();return}
  if('metro'in d){R.metro=!R.metro;calcRoute();return}
  if('nox'in d){R.nox=!R.nox;calcRoute();return}
  if('swap'in d){[R.a,R.b]=[R.b,R.a];calcRoute();return}
  if(d.pst){pickSt(+d.pst,true);return}
  if('route'in d){backRoute();return}
  if(d.fl){openFare({leg:+d.fl});return}
  if(d.fk){openFare({line:+d.fk});return}
  if(d.lb){openLine(+d.lb,false);sheet(true);return}
  if(d.from){openRoute(+d.from,null);return}
  if(d.to){openRoute(null,+d.to);return}
  if(d.via){openRoute(null,null,+d.via);return}
  if('home'in d){focus=null;RT=null;sel=-1;zsel=-1;gsel=-1;selBar();home();dirty=true;body.scrollTop=0}
  else if(d.line)openLine(+d.line);else if(d.st)openStation(+d.st);else if(d.xp)openX(+d.xp);else if(d.svc)svc(+d.svc);
  else if(d.reg){const r=REG[d.reg];sheet(false);fit(box(r[1],r[2],r[3],r[4]),13)}
  else if(d.zone)openZone(+d.zone);else if(d.place)openPlace(+d.place);
  else if(d.open){opened.has(d.open)?opened.delete(d.open):opened.add(d.open);home();body.querySelector(`[data-open="${d.open}"]`)?.focus({preventScroll:true})}
  else if(d.all){const on=stOf(d.all)!=='true',z=d.all[0]==='z';
    if(z){const ks=d.all==='z'?['z0','z1','z2']:[d.all];if(on&&!vis.z){vis.z=true;if(d.all!=='z')['z0','z1','z2'].forEach(i=>off.add(i))}ks.forEach(i=>on?off.delete(i):off.add(i))}
    else{const ls=pickL(d.all);ls.forEach(l=>on?off.delete(l.id):off.add(l.id));if(on)ls.forEach(l=>vis[l.s]=true);if(!on&&!d.all.includes('|'))pickL(d.all+'|u').forEach(l=>off.add(l.id))}
    syncTg();dirty=true;store.set()}
  else if(d.vis){vis[d.vis]=!vis[d.vis];if(d.vis==='z'&&vis.z&&stOf('z')==='false')['z0','z1','z2'].forEach(i=>off.delete(i));syncTg();dirty=true;store.set()}
  else if(d.tog){const l=L[d.tog];if(off.has(l.id)){off.delete(l.id);vis[l.s]=true}else off.add(l.id);syncTg();dirty=true;store.set()}});
// 바닥 시트 끌기
{let y0=null,t0=0;const gr=$('#grab');gr.addEventListener('pointerdown',e=>{y0=e.clientY;t0=e.timeStamp;gr.setPointerCapture(e.pointerId)});
 gr.addEventListener('pointerup',e=>{if(y0==null)return;const d=e.clientY-y0;y0=null;sheet(Math.abs(d)<8?!panel.classList.contains('open'):d<0)});gr.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sheet(!panel.classList.contains('open'))}})}

/* ── 검색(초성 포함) ── */
const CHO='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ',cho=t=>[...t].map(c=>{const n=c.charCodeAt(0)-44032;return n>=0&&n<11172?CHO[n/588|0]:c}).join('');
const nrm=t=>t.replace(/[\s·.()~-]/g,'').toLowerCase();
const scorer=t=>{const only=/^[ㄱ-ㅎ0-9a-z]+$/.test(t)&&/[ㄱ-ㅎ]/.test(t),t2=t.length>1?t.replace(/역$/,''):t;
  return n=>{const a=nrm(n),b=only?cho(a):a;for(const u of[t,t2]){if(b===u)return 0;if(b.startsWith(u))return 1;if(b.includes(u))return 2}return 9}};
const findSt=(sc,n)=>ORDER.map(s=>[sc(s.n),s]).filter(v=>v[0]<9).sort((a,b)=>a[0]-b[0]||b[1].rank-a[1].rank).slice(0,n);
function search(){
  const t=nrm(q.value);$('#qx').hidden=!q.value;if(!t){if(view.t==='search')home();return}
  const sc=scorer(t);
  const ln=L.map(l=>[Math.min(sc(l.n),l.a?sc(l.a):9,l.full?sc(l.full)+1:9),l]).filter(v=>v[0]<9).sort((a,b)=>a[0]-b[0]||'ocp'.indexOf(a[1].s)-'ocp'.indexOf(b[1].s)).slice(0,8);
  const st=findSt(sc,40);
  const zn=ZN.map(v=>[Math.min(sc(v.n),v.k<2?sc(v.n.replace(/^(남양주|고양|부천|하남|인천|화성|파주|김포|양주|성남|평택|대전|아산|광명|서울|안산)/,'')):9),v]).filter(v=>v[0]<9).sort((a,b)=>a[0]-b[0]).slice(0,12);
  view={t:'search'};
  const pl=PLC.map((p,i)=>[sc(p.n),i]).filter(v=>v[0]<2).map(([,i])=>`<button data-place="${i}"><b>${PLC[i].n}</b><span class="sub" style="color:var(--sub);font-size:13px">${PLC[i].kv[0][1]}</span></button>`).join('');
  const xh=SV.map((v,i)=>[v.x?Math.min(sc(v.n),sc(v.a)):9,i]).filter(v=>v[0]<9).map(([,i])=>`<button data-xp="${i}"><b>${esc(SV[i].n)}</b><span class="sub" style="color:var(--sub);font-size:13px">${esc(ST[SV[i].st[0]].n)} ~ ${esc(ST[SV[i].st[SV[i].st.length-1]].n)}</span></button>`).join('');
  const zh=zn.map(([,v])=>`<button data-zone="${v.i}"><i class="zs" style="--f:${C.z[v.k][0]};--s:${C.z[v.k][1]}"></i><b>${esc(v.n)}</b><span class="sub" style="color:var(--sub);font-size:13px">${esc(v.c)}</span></button>`).join('');
  body.innerHTML=!ln.length&&!st.length&&!zn.length&&!pl&&!xh?`<p class="empty">‘${esc(q.value)}’에 맞는 역·노선·지구가 없습니다. 이름 일부나 초성으로 다시 찾아보세요.</p>`:
   `<div class="res">${pl}${xh}${st.length&&st[0][0]<2?'':ln.map(([,l])=>`<button data-line="${l.i}">${sw(l)}<b>${esc(l.t2)}</b><span class="sub" style="color:var(--sub);font-size:13px">${esc(ends(l))}</span></button>`).join('')}${zn.length&&zn[0][0]<2?zh:''}${st.map(([,s])=>`<button data-st="${s.i}"><b>${esc(s.n)}</b>${[...new Set(s.m.filter(m=>s.op?m.f===0:true).map(m=>m.l))].slice(0,7).map(badge).join('')}</button>`).join('')}${st.length&&st[0][0]<2?ln.map(([,l])=>`<button data-line="${l.i}">${sw(l)}<b>${esc(l.t2)}</b></button>`).join(''):''}${zn.length&&zn[0][0]<2?'':zh}</div>`;
  body.scrollTop=0;sheet(true)}
/* ── 길찾기 ── */
const R={a:-1,v:-1,b:-1,vo:false,plan:false,metro:false,nox:false,pick:'fast',more:false,act:'a',res:null,op:null,ok:''};let NET=null,RAW=null,TM=null,FR=null,FN2=null;
const netR=()=>NET=NET||RailRoute.makeNet(RAW,TM), fareF=()=>FN2=FN2||RailFare.make(netR(),FR);
const FN={a:'출발',v:'경유',b:'도착'};
const kmT=v=>v<100?v.toFixed(1)+'km':Math.round(v).toLocaleString()+'km', tfT=n=>n?`환승 ${n}회`:'환승 없음';
const mnT=s=>{const m=Math.max(1,Math.round(s/60));return m<60?m+'분':`${m/60|0}시간${m%60?` ${m%60}분`:''}`};
const xsT=(s,o)=>o?(s<60?`${s}초`:`${s/60|0}분${s%60?` ${s%60}초`:''}`):`약 ${Math.max(1,Math.round(s/60))}분`;
const wn=v=>v.toLocaleString(), wonT=f=>`${f.est?'약 ':''}${wn(f.lo)}${f.hi>f.lo?'~'+wn(f.hi):''}원`, fareOf=v=>RailFare.of(fareF(),v), whoT=ts=>ts.some(t=>'KCN'.includes(t.k))?ts.every(t=>'KCN'.includes(t.k))?'어른':'어른 · 전철은 교통카드':'어른 교통카드';
const keysR=()=>R.vo?['a','v','b']:['a','b'], gapR=()=>keysR().find(k=>R[k]<0);
function openRoute(a,b,v,still){
  if(!RT&&view.t!=='route')R.plan=false; // 새로 찾을 때는 늘 운행 노선부터
  if(a!=null)setSt('a',a);if(b!=null)setSt('b',b);if(v!=null){R.vo=true;setSt('v',v)}
  if(R.vo&&R.v<0&&v==null)R.vo=false;
  R.act=gapR()||'b';sel=-1;zsel=-1;q.value='';$('#qx').hidden=true;view={t:'route'};
  body.innerHTML=`<div class="det rt"><button class="back" data-home>‹ 전체 목록</button><div class="od" id="od"></div>
   <div class="two" role="radiogroup" aria-label="이용할 노선"><button role="radio" data-plan="0">운행 노선만</button><button role="radio" data-plan="1">공사·계획 노선 포함</button></div>
   <div class="tr2" role="group" aria-label="이용할 열차"><button class="only" role="switch" data-metro><span>KTX·일반열차</span><i></i></button><button class="only" role="switch" data-nox><span>급행전철</span><i></i></button></div>
   <div id="rout"></div></div>`;
  fieldsR();body.scrollTop=0;sheet(true);calcRoute(still);
}
/* 역이나 요금표를 보고 돌아오면 보던 경로를 그대로 편다 */
function backRoute(){const{pick,more,y}=R;openRoute(null,null,null,true);if(R.res){if(typeof pick==='number'?R.res.list[pick]:pick)R.pick=pick;R.more=more;showRoute(false);body.scrollTop=y||0}}
function setSt(k,i){for(const o of'avb')if(o!==k&&R[o]===i)R[o]=-1;R[k]=i}
function fieldsR(){
  const fld=k=>`<label><span>${FN[k]}</span><input id="r${k}" type="text" autocomplete="off" enterkeyhint="done" placeholder="${k==='v'?'경유할 역 이름':'역 이름'}">${k==='v'?'<button class="vx" data-delvia aria-label="경유지 빼기">×</button>':''}</label>`;
  $('#od').innerHTML=`<div>${keysR().map(fld).join('')}</div><div class="oa"><button data-swap aria-label="출발과 도착 바꾸기"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3v14M3 14l3 3 3-3M14 17V3M11 6l3-3 3 3"/></svg></button>${R.vo?'':'<button class="av" data-addvia>경유지 추가</button>'}</div>`;
  for(const k of keysR()){const e=$('#r'+k);
    e.addEventListener('focus',()=>{R.act=k;e.select();sheet(true)});e.addEventListener('input',()=>{R.act=k;suggest(e.value)});
    e.addEventListener('keydown',v=>{if(v.isComposing)return;if(v.key==='Enter'){const b=$('#rout [data-pst]');if(b)b.click()}else if(v.key==='Escape'){e.blur();calcRoute()}})}
}
function suggest(v){
  const t=nrm(v),o=$('#rout');if(!t){o.innerHTML='<p class="sub">역 이름이나 초성을 입력하세요.</p>';return}
  const st=findSt(scorer(t),20);
  o.innerHTML=st.length?`<div class="res z">${st.map(([,s])=>`<button data-pst="${s.i}"><b>${esc(s.n)}</b>${[...new Set(s.m.filter(m=>s.op?m.f===0:!L[m.l].u).map(m=>m.l))].slice(0,6).map(badge).join('')}${s.f?'<em>개통 전</em>':''}</button>`).join('')}</div>`:`<p class="sub">‘${esc(v)}’에 맞는 역이 없습니다.</p>`;
}
function pickSt(i,typed){
  const k=typed||R[R.act]<0&&keysR().includes(R.act)?R.act:gapR()||R.act;setSt(k,i);R.act=gapR()||k;calcRoute();
  const n=gapR();if(typed&&n)$('#r'+n).focus();else document.activeElement?.blur?.();
}
const findR=q=>fareF()&&RailRoute.find(NET,R.a,R.b,{metro:R.metro,nox:R.nox,via:R.vo?R.v:-1,...q});
function calcRoute(still){
  for(const k of keysR()){const e=$('#r'+k);if(e)e.value=R[k]<0?'':ST[R[k]].n}
  body.querySelectorAll('[data-plan]').forEach(b=>b.setAttribute('aria-checked',(b.dataset.plan==='1')===R.plan));$('.tr2 [data-metro]')?.setAttribute('aria-checked',!R.metro);$('.tr2 [data-nox]')?.setAttribute('aria-checked',!R.nox);
  R.res=null;R.more=false;if(typeof R.pick==='number')R.pick='fast';
  if(R.a>=0&&R.b>=0){netR();const k=[R.a,R.vo?R.v:-1,R.b,R.metro,R.nox].join();if(R.ok!==k){R.ok=k;R.op=findR({plan:false})}R.res=R.plan?findR({plan:true}):R.op}else{R.op=null;R.ok=''}
  showRoute(still!==true);
}
const legC=v=>v.tr==='K'?SV.find(s=>s.id==='K').c:v.tr==='C'?SV.find(s=>s.id==='C').c:'';
const KIND=[['fast','최단시간'],['few','환승 적게'],['near','짧은 거리']];
function showRoute(go){
  const o=$('#rout');if(!o)return;const V0=R.vo?R.v:-1;
  const wait=R.vo&&V0<0?'<p class="sub ask">경유할 역을 입력하거나 지도에서 역을 누르세요.</p>':'';
  if(!R.res){RT=null;focus=null;selBar();dirty=true;
    const ask=(t,...b)=>`<div class="none"><p>${t}</p>${b.join('')}</div>`,bp='<button class="cta" data-plan="1">공사·계획 노선 포함해서 찾기</button>',bm='<button class="cta" data-metro>KTX·일반열차도 이용하기</button>',bv='<button class="cta" data-delvia>경유지 빼고 찾기</button>';
    if(R.a<0||R.b<0){o.innerHTML=`<p class="sub">${FN[R.a<0?'a':'b']}역을 입력하거나 지도에서 역을 누르세요.</p>`;return}
    const f=[R.a,V0,R.b].filter(i=>i>=0).map(i=>ST[i]).find(s=>s.f),can=q=>findR({plan:R.plan,quick:true,...q});
    o.innerHTML=!R.plan&&f?ask(`${esc(f.n)}역은 아직 개통 전입니다.`,bp):R.metro&&can({metro:false})?ask('전철만으로는 이어지지 않습니다.',bm):!R.plan&&can({plan:true})?ask('지금 운행하는 노선만으로는 이어지지 않습니다.',bp):V0>=0&&can({via:-1})?ask(`${esc(ST[V0].n)}역을 거쳐 가는 경로가 없습니다.`,bv):ask('두 역을 잇는 선로가 없습니다.');return}
  const res=R.res,ls=res.list,tag=v=>KIND.filter(([k])=>res[k]===v),p=typeof R.pick==='number'?ls[R.pick]||ls[0]:res[R.pick];
  // 지도에 그릴 내용
  const pc=[],on=new Set(),key=new Set([R.a,R.b]),ln=new Set();let far=false;if(V0>=0)key.add(V0);
  p.legs.forEach((v,j)=>{key.add(v.a);key.add(v.b);v.st.forEach(i=>on.add(i));if(v.tr!=='m')far=true;for(const[si,f,t]of v.pc){ln.add(SK[si].l);pc.push({j,si,f:Math.min(f,t),t:Math.max(f,t),c:legC(v)||L[SK[si].l].c})}});
  RT={pc,on,key,ln,a:R.a,b:R.b,v:V0,far};focus={t:'route'};selBar();dirty=true;
  const lb=v=>v.tr==='K'||v.tr==='C'?`<span class="bdg" style="--c:${legC(v)};--t:${ton(legC(v))}">${v.tr==='K'?'KTX':'ITX-청춘'}</span>`+v.ls.filter(i=>L[i].s!=='o').map(badge).join(''):v.xp>=0?`<span class="bdg xb" style="--c:${L[v.ls[0]].c};--t:${ton(L[v.ls[0]].c)}">${esc(TM.xp[v.xp].a)}</span>`:v.ls.map(badge).join('');
  const dl=(n,m)=>{const a=Math.round(n.sec/60)-Math.round(m.sec/60),b=n.tf-m.tf,c=n.km-m.km,w=fareOf(n).lo-fareOf(m).lo,t=[];if(a)t.push((a<0?'−':'+')+mnT(Math.abs(a)*60));if(b)t.push(`환승 ${b<0?'−':'+'}${Math.abs(b)}`);if(Math.abs(c)>=.1)t.push((c<0?'−':'+')+kmT(Math.abs(c)));if(w)t.push((w<0?'−':'+')+wn(Math.abs(w))+'원');return t.length?'지금보다 '+t.join(' · '):'지금과 같음'};
  const cmp=()=>{ if(!R.plan)return'';if(!R.op)return'<p class="gain">지금 운행하는 노선만으로는 갈 수 없는 구간입니다.</p>';
    if(!p.fu.length)return'<p class="gain no">공사·계획 노선을 쓰지 않는 경로입니다.</p>';
    const k=(tag(p)[0]||KIND[0])[0],m=R.op[k],nm={fast:'가장 빠른',few:'환승이 가장 적은',near:'가장 짧은'}[k],a=Math.round(p.sec/60)-Math.round(m.sec/60),b=p.tf-m.tf,x=Math.sign(a),y=Math.sign(b);
    const u=x?`${mnT(Math.abs(a)*60)} ${x<0?(y>0?'빠르지만':'빠르고'):(y<0?'느리지만':'느리고')}`:'시간은 같고',w2=y?`환승이 ${Math.abs(b)}회 ${y<0?'적습니다':'많습니다'}`:'환승 횟수는 같습니다';
    return`<p class="gain">지금 ${nm} 경로(${mnT(m.sec)}, ${tfT(m.tf)})보다 ${u} ${w2}.</p>`};
  const xpT=v=>{const x=TM.xp[v.xp],lo=Math.min(...x.c);return lo>=60?'급행역에만 섭니다.':`급행역에만 섭니다. 평일 방향별 ${x.c[0]}·${x.c[1]}회${x.h[0]+x.h[1]?'':', 휴일 없음'}이라 시간을 맞춰야 합니다.`};
  const leg=(v,j)=>{const mid=v.st.slice(1,-1),nx=ST[v.st[1]].n,ro=v.ls.find(i=>L[i].s==='o'),c=ro==null?'var(--grey)':legC(v)||L[ro].c,pv=p.legs[j-1],vw=v.walk&&pv.b===V0;
    const op=v.tr==='K'?[...new Set(v.ls.filter(i=>L[i].s==='o').map(i=>L[i].n))]:[],ch=v.walk?'':j?`${v.via?'경유 · ':''}환승 ${xsT(v.xs,v.xo)}`:'출발';
    return`${v.walk?`<li class="wk"><button data-st="${pv.b}"><b>${esc(ST[pv.b].n)}</b><em>${vw?'경유 · ':''}내려서 걷기 ${xsT(v.xs,0)}</em></button></li>`:''}<li style="--c:${c}"${ro==null?' class="fu"':''}><button data-st="${v.a}"><b>${esc(ST[v.a].n)}</b><em>${ch}</em></button>
     <div><button class="bs" data-fl="${j}">${lb(v)}<strong>${mnT(v.sec)}</strong><u>요금표</u></button><p class="sub">${mid.length?`${esc(nx)} 방향 · `:''}${v.tr==='m'?`${v.st.length-1}개 역 · `:''}${kmT(v.km)}</p>${v.xp>=0?`<p class="sub st">${xpT(v)}</p>`:''}${v.mid!=null?`<p class="sub st">경유역인 ${esc(ST[v.mid].n)}역은 내리지 않고 지나갑니다.</p>`:''}${op.length?`<p class="sub">${op.map(esc).join(' → ')}</p>`:''}${v.fu.map(i=>`<p class="sub st">${esc(L[i].t2)}${L[i].sec&&L.some(o=>o.s==='o'&&o.a===L[i].a)?`(${esc(L[i].sec)})`:''}: ${SN[L[i].s]}${L[i].d?' · '+esc(L[i].d):''}</p>`).join('')}
     ${[...new Set(v.st)].map(i=>[i,v.ls.map(x=>L[x].ns&&L[x].ns[i]).find(Boolean)]).filter(t=>t[1]).map(([i,t])=>`<p class="sub st">${esc(ST[i].n)}역: ${esc(t)}</p>`).join('')}${mid.length?`<details><summary>지나는 ${v.tr==='m'?'역':'주요 역'} ${mid.length}개</summary><p>${mid.map(i=>i===v.mid?`<b>${esc(ST[i].n)}</b>`:esc(ST[i].n)).join(' · ')}</p></details>`:''}</div></li>`};
  const fare=v=>{const f=fareOf(v),m=f.tk.length>1,row=t=>t.rows.map((r,i)=>`<dt>${t.or&&i?'또는 ':''}${esc(r[0])}${r[2]?`<small>${esc(r[2])}</small>`:''}</dt><dd>${r[1]<0?'−':''}${wn(Math.abs(r[1]))}원</dd>`).join('');
    return`<div class="fr"><p class="ft0"><b>요금 ${wonT(f)}</b><span>${whoT(f.tk)}</span></p>${f.tk.map(t=>`${m?`<p class="ft1"><b>${esc(t.t)}</b><span>${wonT(t)}</span></p>`:''}${m&&t.rows.length===1&&!t.rows[0][2]?'':`<dl>${row(t)}</dl>`}`).join('')}${f.plan?'<p class="sub">공사·계획 노선의 요금은 정해지지 않아 지금 요금 체계로 추정했습니다.</p>':''}</div>`};
  if(ls.length===1)R.more=true;
  const card=(v,i)=>{const t=tag(v),k=t[0]&&t[0][0],x=v===p,w=x&&R.more,m=R.plan&&R.op&&k&&R.op[k],cg=v.legs.slice(1).map(g=>ST[g.a].n);
    return`<div class="rc${x?' on':''}"><button role="radio" aria-checked="${x}" aria-expanded="${w}" data-pick="${k||i}">${t.length?`<small>${t.map(q=>q[1]).join(' · ')}</small>`:''}<span class="tm"><b>${mnT(v.sec)}</b><strong>${wonT(fareOf(v))}</strong><span>${tfT(v.tf)} · ${kmT(v.km)}${v.n?` · ${v.n}개 역`:''}</span></span>
     <span class="ch">${v.legs.map(lb).join('<i>›</i>')}</span>${cg.length?`<span class="cg">${cg.map(esc).join(' · ')}에서 환승</span>`:''}${m&&v.fu.length&&!w?`<em>${dl(v,m)}</em>`:''}${ls.length>1?`<svg class="cv" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${w?'M4 11l5-5 5 5':'M4 7l5 5 5-5'}"/></svg>`:''}</button>
     ${w?`${cmp()}${fare(v)}<ol class="rs">${v.legs.map(leg).join('')}<li class="fin"><button data-st="${R.b}"><b>${esc(ST[R.b].n)}</b><em>도착</em></button></li></ol>`:''}</div>`};
  const n0=new Set([res.fast,res.few,res.near]).size,rest=ls.length-n0,any=ls.some(v=>v.legs.some(g=>g.tr!=='m')),fu=ls.some(v=>v.fu.length);
  o.innerHTML=`${wait}${R.plan&&!fu?'<p class="gain no">공사·계획 노선을 넣어도 지금 운행하는 노선이 가장 낫습니다.</p>':''}${ls.length>1?`<p class="sub cnt">경로 ${ls.length}개 · 누르면 자세히 나옵니다</p>`:''}<div class="rcs" role="radiogroup" aria-label="경로 고르기">${ls.map((v,i)=>(i===n0?`<p class="seg">다른 경로 ${rest}개</p>`:'')+card(v,i)).join('')}</div>
   <p class="note">요금은 어른 기준이고 전철은 교통카드 요금입니다. 코레일 전철·열차는 한국철도공사 운임표 값이고, 그 운임표에 없는 지하철역끼리는 같은 방식으로 계산해 드물게 100원 다를 수 있습니다. ‘약’은 운임표에 없어 어림한 금액입니다. 정기권·정액권과 환급은 넣지 않았습니다.</p>
   <p class="note">시간은 역간 이동시간과 환승 시간을 더한 값이고, 열차를 기다리는 시간은 넣지 않았습니다. 급행은 1·9호선만 넣었고, 급행이 자주 오지 않는 시간에는 일반열차가 더 빠를 수 있습니다. ‘약’이 붙은 환승 시간은 공식 자료가 없어 어림한 값입니다.${any?' KTX·일반열차는 코레일 운임표에 있는 직통 구간만 한 번에 가는 것으로 칩니다. 하루 몇 번만 다니는 구간도 있으니 타기 전에 시각표를 확인하세요.':''}${fu?' 공사·계획 구간의 시간은 비슷한 노선으로 추정했고, 역 위치와 운행 방식이 바뀔 수 있습니다.':''}</p>`;
  if(go){let b=[1e9,1e9,-1e9,-1e9];for(const q of pc){const s=SK[q.si];for(let j=q.f;j<=q.t;j++){b[0]=Math.min(b[0],s.x[j]);b[1]=Math.min(b[1],s.y[j]);b[2]=Math.max(b[2],s.x[j]);b[3]=Math.max(b[3],s.y[j])}}fit(b,14,28)}
}
/* ── 요금 체계표 ── */
const kindL=l=>l.t==='hsr'||l.hk==='k'&&l.t==='plan'?'K':l.t==='rail'||l.t==='plan'&&l.hk==='r'&&l.id!=='suseogwangju'?'N':RailFare.kind(l);
function openFare({leg,line}){
  const F=fareF();let k,c={},nm,sub,back,plan,tt='';
  if(leg!=null){
    if(view.t==='route')R.y=body.scrollTop;const ls=R.res.list,p=typeof R.pick==='number'?ls[R.pick]||ls[0]:R.res[R.pick],v=p.legs[leg],f=fareOf(p),t=f.tk.filter(t=>t.legs.includes(leg)),q=t.length>1?t.find(t=>t.k===v.k)||t[0]:t[0];R.more=true;
    k=v.k;c={a:v.a,b:v.b,t:q};plan=v.fu.length>0&&q.plan;nm=v.tr==='K'?'KTX':v.tr==='C'?'ITX-청춘':v.tr==='n'?'일반열차':v.xp>=0?`${L[v.ls[0]].n} 급행`:[...new Set(v.ls.map(i=>L[i].t2))].filter((n,i,a)=>!a.some((m,j)=>j!==i&&n.startsWith(m))).join('·');
    sub=`${ST[v.a].n} → ${ST[v.b].n}`;back='data-route>‹ 길찾기 결과';
    const mix=q.legs.length>1;tt=`<div class="fr z"><p class="ft0"><b>${mix?'갈아탄 노선까지 합쳐':'이 구간'} ${wonT(q)}</b><span>${whoT([q])}</span></p><dl>${q.rows.map((r,i)=>`<dt>${q.or&&i?'또는 ':''}${esc(r[0])}${r[2]?`<small>${esc(r[2])}</small>`:''}</dt><dd>${r[1]<0?'−':''}${wn(Math.abs(r[1]))}원</dd>`).join('')}</dl></div>`;
  }else{const l=L[line];k=kindL(l);nm=l.t2;plan=l.s!=='o';sub='';back=`data-lb="${line}">‹ ${esc(l.t2)}`;const M={K:[F.K,F.KM],N:[F.RM,F.RS],C:[F.RC],H:[F.TH],E:[F.TE]}[k];c={a:M?RailFare.from(F,M,line,l.id==='bukulsan'?'북울산':{HS:'수서',HH:'용산'}[l.id]):k==='A'?F.ax&&F.ax.s[0]:null};if(l.id==='bukulsan'){plan=false;sub='2026년 12월 31일 개통 예정'}}
  const T=RailFare.table(F,k,c),same=T.n===nm||T.n.startsWith(nm);view={t:'fare'};q.value='';$('#qx').hidden=true;
  body.innerHTML=`<div class="det fare"><button class="back" ${back}</button><h2>${esc(nm)} 요금</h2>${sub?`<p class="sub">${esc(sub)}</p>`:''}
   ${plan?`<p class="gain">${k==='R'||k==='Z'?'':`아직 개통하지 않아 요금이 정해지지 않았습니다. ${esc(T.n)} 체계로 추정합니다.`}</p>`:k==='S'&&!same?'<p class="sub">수도권 통합요금을 따르고, 별도운임은 없습니다.</p>':''}${tt}
   ${T.s.map(s=>`<h3 class="seg">${esc(s.h)}</h3>${s.rows?`<table class="ftb c${s.cols.length}"><thead><tr>${s.cols.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r=>`<tr${r.on?' class="on"':''}>${r.c.map((t,i)=>i?`<td>${esc(t)}</td>`:`<th scope="row">${esc(t)}</th>`).join('')}</tr>`).join('')}</tbody></table>`:''}${(s.p||[]).map(t=>`<p class="sub">${esc(t)}</p>`).join('')}`).join('')}
   <p class="note">2026년 12월 27일까지 확인한 요금입니다.</p></div>`.replace('<p class="gain"></p>','');
  body.scrollTop=0;sheet(true);
}
q.addEventListener('input',search);q.addEventListener('focus',()=>{if(q.value)search();else sheet(true)});
q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){const b=body.querySelector('.res button');if(b){b.click();q.blur()}}if(e.key==='Escape'){q.value='';search();q.blur()}});
$('#qx').onclick=()=>{q.value='';search();q.focus()};

document.addEventListener('gesturestart',e=>e.preventDefault());
/* ── 시작 ── */
function size(){const a=cv.clientWidth||innerWidth,b=cv.clientHeight||innerHeight;if(a!==W||b!==H)PW=0;W=a;H=b;res(fullD());dirty=true}
const ro=new ResizeObserver(size);ro.observe(document.documentElement);addEventListener('resize',size);size();
try{new ResizeObserver(e=>{const b=e[0].devicePixelContentBoxSize?.[0];if(b){size();const r=devicePixelRatio,ok=Math.abs(b.inlineSize-W*r)<2&&Math.abs(b.blockSize-H*r)<2;PW=ok?b.inlineSize:0;PH=ok?b.blockSize:0;res(fullD());dirty=true}}).observe(cv,{box:'device-pixel-content-box'})}catch{}
Promise.all(Object.keys(SIZE).map(load)).then(([b,r,zz,tm,fr])=>{
  RAW=r;TM=tm;FR=fr;prepRail(r);prepXp();prepZone(zz);BASE=prepBase(b);if(oldVer<2)L.forEach(l=>l.u&&off.add(l.id));home();$('#load').remove();
  if(!('z'in store.get()))fit(box(126.62,37.28,127.22,37.72),12);
  requestAnimationFrame(loop);
}).catch(e=>{$('#lmsg').textContent='지도 데이터를 불러오지 못했습니다. 페이지를 새로고침해 주세요.';console.error(e)});
window.__map={openGu,get gu(){return hitsG},get base(){return BASE},fly,PX,PY,peek,wide,calm,clamp,busy:()=>ptr.size>0||performance.now()-lastMv<60,openPlace,get hits(){return hits},isl:()=>{const b=hitsP.find(q=>!q[0]);return b&&[(b[1][0]+b[1][2])/2,b[1][3]-8]},V,get st(){return ST},get lines(){return L},get zones(){return ZN},get names(){return NC.it},openZone,off,vis,home,openStation,openLine,svc,clear,zoomAt,redraw(){dirty=true},draw,route:R,openRoute,calcRoute,showRoute};
}
