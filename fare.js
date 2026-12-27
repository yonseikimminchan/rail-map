/* 요금 계산. 화면과 무관한 계산과 표만 둔다.
   RailFare.make(net, fare.json) → F,  RailFare.of(F, 경로) → {lo, hi, est, plan, tk:[표 한 장마다 내역]}
   - 어른 교통카드 기준. 수도권은 통합운임: 갈아타도 기본운임은 한 번, 거리는 두 역 사이 최단거리로 센다
   - 근거: 한국철도공사 운임표(광역전철 2026. 12. 31. · KTX 2026. 10. 21. · ITX-새마을·마음, 무궁화호·누리로 2026. 8. 19. · ITX-청춘 2025. 4. 18.),
     광역철도 여객운송 약관 제9조·별표 1(2025. 6.), 신분당선·GTX-A·공항철도·각 도시철도 운임표
   - 수도권 역 사이 거리는 광역전철 운임표에 맞춘 값이고, 그래도 한 단계 어긋나는 쌍만 x에 따로 적는다 */
(function(root){
'use strict';
const id=s=>new Set(s.split(' '));
const GTX=id('GA gtxalink gtxaext gtxb gtxbext gtxc gtxcext gtxd gtxe gtxf'), SBD=id('SBD sbdhomaesil sbdyongsan sbdbongdam');
const BH=id('DH bukulsan bujeonmasan gadeokulsan butx noksanjinhae bujeul dongnam ulsanahwa'), BM=id('B1 B2 B3 B4 yangsan sasanghadan hadannoksan bsport jeonggwan songdo gangseo gijangline y2centum osiria');
const TM=id('D1 D2 D3 daegu4 daegu5 daegu6 daegu3s daegu1w daegu1e daegu2e daegu12'), JM=id('DJ1 daejeon2 daejeon3 daejeon4 daejeon5'), WM=id('KJ1 gwangju2 gwangcheon'), UM=id('ulsan1 ulsan2 ulsan3 ulsan4');
/* 요금 체계: S 수도권 통합, X GTX, D 신분당선, A 공항철도, U 의정부경전철, B 부산 도시철도, G 부산김해경전철, H 동해선, T 대구 도시철도, E 대경선, J 대전, W 광주, R 울산(미정), Z 그 밖의 광역철도(미정), K KTX, C ITX-청춘, N 일반열차 */
const kind=l=>{const i=l.id;return GTX.has(i)?'X':SBD.has(i)?'D':i==='AX'?'A':i==='UJ'?'U':i==='BG'?'G':BH.has(i)?'H':BM.has(i)?'B':i==='DG'||i==='daegu2nd'?'E':TM.has(i)?'T':JM.has(i)?'J':WM.has(i)?'W':UM.has(i)?'R':(l.g||[])[0]==='수도권'?'S':'Z'};
const SMA='SXDAU', GRP=k=>SMA.includes(k)?'S':'BGH'.includes(k)?'B':'TE'.includes(k)?'T':k;
const up=(d,n)=>Math.max(0,Math.ceil((d-1e-6)/n)), won=v=>Math.round(v)+0, h100=v=>Math.round(v/100)*100;
const kmS=d=>(Math.round(d*10)/10).toFixed(1)+'km';
const DZ={a:700,b:1000,c:1000,ab:1700,bc:1500,ac:1700,abc:2200};
const HSR=new Set(['HG','HS','HH']), EUM=new Set(['GN','GG']);

function make(net,d){
  const{E,L,ST,N0}=net, ok=d&&d.n===N0, dk=new Map(), key=(a,b)=>a<b?a*2000+b:b*2000+a;
  if(ok)for(const l in d.d){const q=d.d[l];for(let i=0;i<q.length;i+=3)dk.set(l+'|'+key(q[i],q[i+1]),q[i+2]/100)}
  // 운임표 {a:[b,백원,…]} → Map. 같은 쌍이 여러 번 나오면(지나는 길이 다름) 값도 여러 개
  const tab=o=>{const m=new Map();if(ok&&o)for(const a in o){const q=o[a];for(let i=0;i<q.length;i+=2){const k=key(+a,q[i]),v=m.get(k);v?v.push(q[i+1]*100):m.set(k,[q[i+1]*100])}}return m};
  const D=ok?d:{},K=tab(D.k),KD2=tab(D.kd),KM=tab(D.km),RS=tab(D.s),RM=tab(D.m),RC=tab(D.c),TH=tab(D.h),TE=tab(D.e),X=new Map();
  if(ok)for(const v in D.x)for(const a in D.x[v]){let b=0;for(const g of D.x[v][a])X.set(key(+a,b+=g),+v)}
  const KD=L.map(kind), fk=(l,a,b,km)=>dk.get(L[l].id+'|'+key(a,b))??km;
  const at=(n,l)=>{const q=[];ST.forEach((s,i)=>{if(s.n===n&&(!l||s.m.some(m=>L[m[0]].id===l)))q.push(i)});return q[0]};
  // 수도권 밖(평택~신창, 가평~춘천)
  const OUT=new Set('성환 직산 두정 천안 봉명 쌍용(나사렛대) 쌍용 아산 탕정 배방 온양온천 신창'.split(' ').map(n=>at(n,'1')).concat('굴봉산 백양리 강촌 김유정 남춘천 춘천'.split(' ').map(n=>at(n,'GC'))).filter(v=>v!=null));
  // 갈아타지 않고 갈 수 있는 열차 구간(운임표에 있는 쌍). 길찾기가 쓴다
  if(ok){const S={K:[K,KM],n:[RS,RM],C:[RC]},N={};for(const t in S){N[t]=new Map();for(const m of S[t])for(const k of m.keys())for(const i of[Math.floor(k/2000),k%2000])N[t].set(i,(N[t].get(i)||0)+1)}
    net.dir={has:(t,a,b)=>S[t].some(m=>m.has(key(a,b))),deg:(t,a)=>N[t].get(a)||0}}
  const F={net,L,ST,KD,K,KD2,KM,RS,RM,RC,TH,TE,X,key,fk,OUT,at,ax:ok?d.ax:null,ok,mem:new Map()};
  // 요금 거리를 재는 연결망: 신분당선·공항철도·의정부경전철까지 넣는다. 하루 몇 번만 다니는 망우선과 공항철도 영종도 쪽은 뺀다
  // 경의선 서울역(V)은 1·4호선 서울역과 따로 매긴다
  F.adj=new Map();const mw=[at('광운대','GC'),at('망우','GC')],isl=new Set(F.ax?F.ax.s.slice(9):[]),V=F.V=N0,seoul=F.seoul=at('서울','GJ');
  for(const e of E){if(e.tr!=='m'||e.xp!=null||e.pl||e.fw!==1)continue;const k=KD[e.l],g='SADU'.includes(k)?'S':k==='B'?'B':k==='J'?'J':'';if(!g||L[e.l].id==='GC'&&mw.includes(e.a)&&mw.includes(e.b)||k==='A'&&(isl.has(e.a)||isl.has(e.b)))continue;
    const v=fk(e.l,e.a,e.b,e.km),gj=L[e.l].id==='GJ',a=gj&&e.a===seoul?V:e.a,b=gj&&e.b===seoul?V:e.b;for(const[x,y]of[[a,b],[b,a]]){const q=g+x;(F.adj.get(q)||F.adj.set(q,[]).get(q)).push([y,v])}}
  // 신분당선: 강남·정자를 경계로 세 구간
  F.dz=new Map();{const s=net.SK.find(s=>L[s.l].id==='SBD');if(s){const n=s.st.map(v=>ST[v[0]].n),r=n[0]==='신사'?s.st:[...s.st].reverse(),m=r.map(v=>ST[v[0]].n),g=m.indexOf('강남'),j=m.indexOf('정자');for(let i=1;i<r.length;i++)F.dz.set(key(r[i-1][0],r[i][0]),i<=g?'a':i<=j?'b':'c')}}
  return F;
}
/* 두 역 사이 최단거리 [수도권 안, 수도권 밖]. more: 경로에 든 공사·계획 노선처럼 덧붙일 구간 */
function short(F,g,A,B,more){
  const k=g+A+'>'+B;if(!more.length&&F.mem.has(k))return F.mem.get(k);
  const ex=new Map();for(const[a,b,v]of more){(ex.get(a)||ex.set(a,[]).get(a)).push([b,v]);(ex.get(b)||ex.set(b,[]).get(b)).push([a,v])}
  const D=new Map([[A,[0,0,0]]]),done=new Set();let r=null;
  for(;;){let u=-1,b=1e9;for(const[i,v]of D)if(!done.has(i)&&v[0]<b){b=v[0];u=i}if(u<0)break;const c=D.get(u);if(u===B){r=[c[1],c[2]];break}done.add(u);
    for(const[w,v]of[...(F.adj.get(g+u)||[]),...(ex.get(u)||[])]){const o=F.OUT.has(u)||F.OUT.has(w),n=c[0]+v,p=D.get(w);if(!p||n<p[0]-1e-9)D.set(w,[n,c[1]+(o?0:v),c[2]+(o?v:0)])}}
  if(!more.length)F.mem.set(k,r);return r;
}
/* 기본운임에 얹는 단계 수 [50km까지·그 뒤, 수도권 밖] */
const steps=(i,o)=>i<=0&&o>0?steps(o,0):[i<=50?up(i-10,5):8+up(i-50,8),up(o,4)];
/* 두 역의 통합운임. 운임표와 한 단계 어긋나는 쌍은 x로 바로잡는다 */
function base(F,A,B){const q=short(F,'S',A,B,[]);if(!q)return null;const s=steps(...q),x=F.X.get(F.key(A,B))||0;return{din:q[0],dout:q[1],n:s[0]+s[1]+x,n1:s[0],n2:s[1],x}}
const sum=(F,ed)=>ed.reduce((s,[l,a,b,km])=>{const v=F.fk(l,a,b,km);s[F.OUT.has(a)||F.OUT.has(b)?1:0]+=v;return s},[0,0]);
const nU=l=>l.s!=='o';
/* 수도권 통합운임 한 장 */
function sma(F,legs){
  const{L,KD,ST}=F,ed=legs.flatMap(g=>g.ed),plan=ed.some(e=>nU(L[e[0]])),rows=[],ax=F.ax?F.ax.s:[];
  const ind=e=>KD[e[0]]==='A'&&ax.indexOf(e[1])>=8&&ax.indexOf(e[2])>=8, cls=e=>KD[e[0]]==='X'?'X':ind(e)?'I':'S';
  // 공항철도만 탄 경우는 공항철도 운임표 그대로
  if(ax.length&&ed.every(e=>KD[e[0]]==='A')&&ed.some(ind)){const i=ax.indexOf(ed[0][1]),j=ax.indexOf(ed[ed.length-1][2]),w=F.ax.f[Math.max(i,j)-1][Math.min(i,j)],lo=Math.min(i,j);
    if(lo<8&&lo!==7&&lo!==6){const a=F.ax.f[7][lo],b=F.ax.f[Math.max(i,j)-1][8];if(a+b===w)rows.push(['통합운임',a,`${ST[ax[lo]].n}~청라국제도시`],['공항철도 독립운임',b,`청라국제도시~${ST[ax[Math.max(i,j)]].n}`])}
    if(!rows.length)rows.push(['공항철도 운임',w,'공항철도 운임표']);return{k:'A',t:'공항철도',lo:w,hi:w,rows,est:false,plan:false}}
  // 종류가 같은 구간끼리 묶는다. 일반 구간과 신분당선은 최단거리로 바꿔 센다
  const run=[];for(const e of ed){const c=cls(e),r=run[run.length-1];r&&r.c===c?r.e.push(e):run.push({c,e:[e]})}
  let din=0,dout=0,gx=0,bs=null;const more=ed.filter(e=>nU(L[e[0]])&&cls(e)==='S').map(([l,a,b,km])=>[a,b,F.fk(l,a,b,km)]),dz=new Set(),sb=run.filter(r=>r.c==='S'),reg=!plan&&run.every(r=>r.c!=='X');let ie=null;
  for(const e of ed)if(KD[e[0]]==='D')dz.add(F.dz.get(F.key(e[1],e[2]))||(L[e[0]].id==='sbdyongsan'?'a':'c'));
  // 경의선을 타고 서울역에서 나고 들 때는 경의선 서울역 운임을 쓴다
  const gj=(e,v)=>v===F.seoul&&L[e[0]].id==='GJ'?F.V:v;
  for(const r of run){const A=r.e[0],Z=r.e[r.e.length-1],a=gj(A,A[1]),b=gj(Z,Z[2]),own=sum(F,r.e);
    if(r.c==='S'){if(reg&&sb.length===1&&a!==b)bs=base(F,a,b);const q=bs?[bs.din,bs.dout]:a===b?[0,0]:short(F,'S',a,b,more)||own;din+=q[0];dout+=q[1]}
    else if(r.c==='I')ie=[A[1],Z[2]];
    else{din+=own[0];dout+=own[1];gx+=own[0]+own[1]}}
  const all=ie&&run.length===1; // 영종도 안에서만 다닐 때는 위에서 끝난다
  if(din<=0&&dout>0){din=dout;dout=0;var pure=true} // 수도권 밖에서만 탈 때도 같은 식
  let[n1,n2]=gx?[up(din-10,5),up(dout,4)]:steps(din,dout),w=0;const tb=bs&&bs.x;if(tb)n1+=bs.x;
  const add=(t,v,s)=>{rows.push([t,v,s]);w+=v};
  if(!all){add('기본운임',1550,'10km까지');if(n1)add('거리 추가',n1*100,tb?`운임표 기준, 100원 × ${n1}`:`${kmS(din)}, ${!gx&&din>50?'50km까지 5km마다, 그 뒤 8km마다':'10km를 넘어 5km마다'} 100원 × ${n1}`);if(n2)add('수도권 밖 추가',n2*100,`${kmS(dout)}, 4km마다 100원 × ${n2}`)}
  if(gx){add('GTX 별도 기본운임',1650,'평일. 주말·공휴일은 1,300원');const n=up(gx-10,5);if(n)add('GTX 별도 거리 추가',n*150,`GTX ${kmS(gx)}, 5km마다 150원 × ${n}`)}
  if(dz.size){const z=[...dz].sort().join(''),nm={a:'신사~강남',b:'강남~정자',c:'정자~광교',ab:'신사~정자',bc:'강남~광교',ac:'두 구간',abc:'신사~광교'}[z];add('신분당선 별도운임',DZ[z],nm)}
  if(ed.some(e=>KD[e[0]]==='U'))add('의정부경전철 별도운임',200,'한 번만');
  if(ie){const i=ax.indexOf(ie[0]),j=ax.indexOf(ie[1]),v=F.ax.f[Math.max(i,j)-1][Math.min(i,j)];add('공항철도 독립운임',v,`${ST[ie[0]].n}~${ST[ie[1]].n}`)}
  return{k:gx?'X':dz.size?'D':ie?'A':'S',t:'수도권 전철',lo:w,hi:w,rows,est:plan,plan,din:gx||pure||tb?null:din,step:gx||pure?null:n1};
}
const BGO='사상 괘법르네시떼 서부산유통지구 공항 덕두 등구 대저 평강 대사 불암 지내 김해대학 인제대 김해시청 부원 봉황 수로왕릉 박물관 연지공원 장신대 가야대'.split(' ');
/* 부산: 탄 수단 가운데 가장 비싼 운임 하나. 같은 수단을 다시 타거나 네 번째부터는 새로 낸다 */
function one(F,k,ed){
  const{L,ST}=F,a=ed[0][1],b=ed[ed.length-1][2],nm=i=>ST[i]?ST[i].n.replace(/\(.*/,''):'',plan=ed.some(e=>nU(L[e[0]])),own=sum(F,ed),D=own[0]+own[1];
  if(k==='B'||k==='J'){const s=short(F,k,a,b,ed.filter(e=>nU(L[e[0]])).map(([l,x,y,km])=>[x,y,F.fk(l,x,y,km)])),d=s?s[0]+s[1]:D,z=d>10?2:1,w=k==='B'?z>1?1800:1600:z>1?1650:1550;return{w,base:w,n:`${k==='B'?'부산':'대전'} 도시철도 ${z}구간`,s:`${kmS(d)}, 10km ${z>1?'초과':'이하'}`,plan}}
  if(k==='G'){const g=i=>{const j=BGO.indexOf(nm(i));return j<0?1:j<7?0:j<12?1:2},z=Math.abs(g(a)-g(b))>1?2:1;return{w:z>1?1800:1600,base:1600,n:`부산김해경전철 ${z}구간`,s:z>1?'대저~사상과 인제대~가야대 사이':'',plan}}
  const TB=k==='H'?F.TH:k==='E'?F.TE:null,tv=TB&&TB.get(F.key(a,b));if(tv)return{w:tv[0],base:k==='H'?1600:1500,n:k==='H'?'동해선':'대경선',s:'',plan:false,h:k==='H'?1:0};
  if(k==='H'){let u=0,c=0,seen=false;const bus=new Set('부전 거제해맞이 거제 교대 동래 안락 부산원동 재송 센텀 벡스코 신해운대 송정 오시리아 기장 일광 좌천 월내'.split(' ')),inB=i=>bus.has(nm(i));for(const[l,x,y,km]of ed){const v=F.fk(l,x,y,km);if(inB(x)&&inB(y))c+=v;else u+=v}
    const d=c+u,two=c>0&&u>0;let w=1600;if(d>10)w+=(up(c-10,10)+up(u-10,10))*200+(two?200:0);return{w,base:1600,n:'동해선',s:`${kmS(d)}${two&&d>10?', 부산·울산 경계를 넘어 200원 포함':''}`,plan,h:1}}
  if(k==='E'||k==='Z'){const sec=i=>{const n=nm(i);return'구미 사곡 북삼 왜관'.includes(n)?0:n==='경산'?2:1},x=k==='E'&&sec(a)!==sec(b)&&D>10&&!plan;return{w:1500+up(D-10,5)*100+(x?200:0),base:1500,n:k==='E'?'대경선':'광역철도',s:`${kmS(D)}${x?', 시·도 경계를 넘어 200원 포함':''}`,plan:plan||k==='Z'}}
  if(k==='T')return{w:1500,base:1500,n:'대구 도시철도',s:'거리와 관계없이',plan};
  if(k==='W')return{w:1250,base:1250,n:'광주 도시철도',s:'거리와 관계없이',plan};
  return{w:1500,base:1500,n:'울산 도시철도',s:'시내버스 요금으로 추정',plan:true};
}
function local(F,g,legs){
  const run=[];for(const v of legs){const k=v.k,r=run[run.length-1];r&&r.k===k?r.ed.push(...v.ed):run.push({k,ed:[...v.ed]})}
  const out=[];let t=null;const T={B:'부산 전철',T:'대구 전철',J:'대전 도시철도',W:'광주 도시철도',R:'울산 도시철도',Z:'광역철도'}[g];
  for(const r of run){const o=one(F,r.k,r.ed);if(!t||t.q.length>=3||g==='B'&&(t.q.some(x=>x.k===r.k)||r.k==='H'&&t.q.some(x=>x.k==='G')||r.k==='G'&&t.q.some(x=>x.k==='H'))||g!=='B'&&g!=='T'){t={q:[]};out.push(t)}t.q.push({k:r.k,...o})}
  return out.map(({q})=>{const s=q.reduce((a,o)=>a+o.w,0),plan=q.some(o=>o.plan);let w=s;if(q.length>1)w=g==='B'?Math.max(...q.map(o=>o.w)):q.reduce((a,o,i)=>a+o.w-(i===1?o.base/2:i===2?o.base:0),0);
    const rows=q.map(o=>[o.n,o.w,o.s]);if(w<s)rows.push(['환승 할인',w-s,g==='B'?'가장 비싼 운임 하나만':'']);return{k:q[0].k,t:T,lo:w,hi:w,rows,est:plan||q.length>1&&q.some(o=>o.h||o.k==='E'),plan}});
}
/* KTX: 운임표에 있으면 그 값(길이 여럿이면 이 경로에 가까운 값), 없으면 km당 값으로 어림 */
const near=(w,e)=>w.reduce((a,b)=>Math.abs(b-e)<=Math.abs(a-e)?b:a);
function ktx(F,v){
  const{L}=F;let h=0,c=0,g=0,m=0;for(const[l,,,km]of v.ed){const i=L[l].id;HSR.has(i)||L[l].hk==='k'?h+=km:EUM.has(i)?g+=km:c+=km;if(EUM.has(i)||i==='JA')m=1}
  const e=h100(Math.max(h>1?7500:8400,h*136.3+c*108.5+g*125)),q=F.key(v.a,v.b),plan=v.ed.some(x=>nU(L[x[0]])),r=F.K.get(q),y=F.KM.get(q),im=y&&(!r||(v.fam?v.fam==='Ke'||v.fam==='Kd':h<=1&&m));
  if(!plan&&(r||y)){if(im)return{lo:y[0],hi:y[0],est:false,plan,t:'KTX-이음',rows:[['KTX-이음 일반실',y[0],'']]};
    const w=near(r,e),d=(F.KD2.get(q)||[]).filter(x=>x<w&&w-x<=600);return{lo:w,hi:w,est:false,plan,rows:[['KTX 일반실',w,d.length?`서대구에 서는 열차는 ${d[0].toLocaleString()}원`:'']]}}
  if(plan&&r){const w=near(r,e);if(Math.abs(w-e)<w*.15)return{lo:w,hi:w,est:true,plan,rows:[['KTX 일반실',w,'지금 다니는 길의 운임']]}}
  return{lo:e,hi:e,est:true,plan,rows:[['KTX 일반실',e,'운임표에 없는 구간이라 거리로 어림']]};
}
function rail(F,v){
  const D=v.ed.reduce((s,e)=>s+e[3],0),plan=v.ed.some(x=>nU(F.L[x[0]])),q=F.key(v.a,v.b),far='운임표에 없는 구간이라 거리로 어림';
  if(v.tr==='K')return{k:'K',t:'KTX',...ktx(F,v)};
  if(v.tr==='C'){const r=!plan&&F.RC.get(q),w=r?r[0]:h100(Math.max(3000,D*100.5));return{k:'C',t:'ITX-청춘',lo:w,hi:w,est:!r,plan,rows:[['ITX-청춘 일반실',w,r?'':far]]}}
  const pm=h100(Math.max(2600,D*64.78)),ps=h100(Math.max(4800,D*96.36)),rm=!plan&&F.RM.get(q),rs=!plan&&F.RS.get(q),est=!rm&&!rs,rows=[];
  if(rm||est)rows.push(['무궁화호·누리로',rm?near(rm,pm):pm,est?far:'']);if(rs||est)rows.push(['ITX-새마을·마음',rs?near(rs,ps):ps,'']);
  return{k:'N',t:rows.length>1?'일반열차':rows[0][0],lo:rows[0][1],hi:rows[rows.length-1][1],est,plan,rows,or:1};
}
function of(F,r){
  if(r.fare)return r.fare;const tk=[];let cur=null;
  r.legs.forEach((v,i)=>{const ks=[...new Set(v.ed.map(e=>F.KD[e[0]]))];v.k=v.tr==='m'?ks[0]:v.tr==='n'?'N':v.tr;const g=v.tr==='m'?GRP(v.k):'';
    if(!g){cur=null;tk.push({...rail(F,v),legs:[i]});return}
    if(!cur||cur.g!==g||v.walk){cur={g,q:[],at:tk.length,legs:[]};tk.push(cur)}cur.q.push(v);cur.legs.push(i)});
  const t=tk.flatMap(c=>c.q?(c.g==='S'?[sma(F,c.q)]:local(F,c.g,c.q)).map(x=>({...x,legs:c.legs})):[c]);
  return r.fare={tk:t,lo:t.reduce((s,x)=>s+x.lo,0),hi:t.reduce((s,x)=>s+x.hi,0),est:t.some(x=>x.est),plan:t.some(x=>x.plan)};
}

/* ── 요금 체계표 ── c: {a: 타는 역, t: 이 경로의 표} */
const W=v=>v.toLocaleString()+'원', AGE=['','어른','청소년','어린이'];
const NM={S:'수도권 통합요금',X:'GTX',D:'신분당선',A:'공항철도 일반열차',U:'의정부경전철',B:'부산 도시철도',G:'부산김해경전철',H:'동해선 광역전철',T:'대구 도시철도',E:'대경선',J:'대전 도시철도',W:'광주 도시철도',R:'울산 도시철도',Z:'광역철도',K:'KTX',C:'ITX-청춘',N:'일반열차'};
function stepRows(on){const r=[];for(let n=0;n<=13;n++)r.push({on:on===n,c:[(n<=8?10+5*n:50+8*(n-8))+'km까지',W(1550+100*n),W(900+80*n),W(550+50*n)]});return r}
/* 노선 상세에서 운임표를 펼칠 기준 역: 그 노선 역 가운데 정해 둔 역, 없으면 이름난 기점, 그것도 없으면 표에 가장 많이 나오는 역 */
function from(F,Ms,line,want){const n=new Map();for(const M of Ms)for(const k of M.keys())for(const i of[Math.floor(k/2000),k%2000])n.set(i,(n.get(i)||0)+1);const q=[...n.keys()].filter(i=>F.ST[i].m.some(m=>m[0]===line));if(!q.length)return null;
  for(const w of[want,'서울','용산','청량리','부전','구미','대전','동대구','부산'])if(w){const i=q.find(i=>F.ST[i].n===w);if(i!=null)return i}return q.reduce((a,b)=>n.get(b)>n.get(a)?b:a)}
/* 운임표에서 한 역을 끼고 있는 쌍, 요금이 적은 순서 */
const near1=(F,M,a)=>{const q=[];for(const[k,v]of M){const x=Math.floor(k/2000),y=k%2000;if(x===a||y===a)q.push([x===a?y:x,v])}return q.sort((x,y)=>x[1][0]-y[1][0])};
function table(F,k,c={}){
  const{ST}=F,t=c.t,o=[],T=(h,cols,rows,p)=>o.push({h,cols,rows:rows.map(r=>Array.isArray(r)?{c:r}:r),p}),S=()=>{
    T('기본운임과 거리 추가',AGE,[['기본(10km까지)','1,550원','900원','550원'],['10~50km, 5km마다','+100원','+80원','+50원'],['50km 넘어 8km마다','+100원','+80원','+50원'],['수도권 밖 4km마다','+100원','+80원','+50원']],['교통카드 요금입니다. 1회용 교통카드는 어른·청소년 1,650원, 어린이 550원부터이고 청소년 할인이 없습니다.','영업 시작부터 아침 6시 30분까지 교통카드로 타면 기본운임을 20% 깎아 줍니다.','수도권 밖은 평택~신창, 가평~춘천입니다.'])},
  S2=()=>T('거리별 요금',AGE,stepRows(t&&t.step),t&&t.din!=null?[`색칠한 줄이 이 경로입니다. 요금을 매기는 거리는 ${kmS(t.din)}입니다${t.rows.length>(t.step?2:1)?'. 별도운임이나 수도권 밖 추가는 여기에 더합니다':''}.`]:['수도권 안에서만 탈 때의 요금입니다.']),
  R=()=>o.push({h:'통합환승 규칙',p:['갈아타도 기본운임은 한 번만 내고, 거리를 모두 합쳐 추가운임을 매깁니다.','실제로 탄 길이 아니라 두 역 사이 최단거리로 계산합니다. 어느 길로 가도 요금이 같습니다.','경의선 서울역은 1·4호선 서울역과 따로 계산해 요금이 다를 수 있습니다.','신분당선·GTX·의정부경전철과 공항철도 영종도 구간은 타면 별도운임이 붙습니다.','버스와 갈아타면 30분(밤 9시~아침 7시는 1시간) 안에 탈 때 4번까지 이어집니다.']});
  if(k==='D'){T('신분당선 별도운임',AGE,[['신사~강남','700원','560원','350원'],['강남~정자','1,000원','800원','500원'],['정자~광교','1,000원','800원','500원'],['신사~정자','1,700원','1,360원','850원'],['강남~광교','1,500원','1,200원','750원'],['신사~광교','2,200원','1,760원','1,100원']],['아래 수도권 통합요금에 이 금액을 더합니다. 구간 일부만 타도 그 구간 요금을 냅니다.']);S();S2();R()}
  else if(k==='X'){T('GTX-A 요금(어른)',['거리','평일','주말·공휴일'],[0,1,2,3,4,5,6,7,8].map(n=>[10+5*n+'km까지',W(3200+250*n),W(2850+250*n)]),['기본 3,200원은 통합 기본운임 1,550원과 GTX 별도 기본운임 1,650원(주말·공휴일 1,300원)을 더한 값입니다.','10km를 넘으면 5km마다 250원(통합 100원, 별도 150원)이 붙습니다.','다른 노선과 갈아타면 전체 거리에 통합 추가운임 100원씩, GTX로 간 거리에만 별도 150원씩 붙고 별도 기본운임은 한 번만 냅니다.','청소년·어린이 요금은 GTX-A 누리집에서 확인하세요.']);S();R()}
  else if(k==='A'){if(F.ax){const s=F.ax.s,a=c.a!=null&&s.includes(c.a)?s.indexOf(c.a):0;T(`${ST[s[a]].n}역에서 탈 때(어른)`,['내리는 역','요금'],s.map((i,j)=>j===a?null:{on:c.b===i,c:[ST[i].n,W(F.ax.f[Math.max(a,j)-1][Math.min(a,j)])]}).filter(Boolean),['서울역~청라국제도시는 수도권 통합요금이고, 영종도 구간은 독립운임이 따로 붙습니다.','독립운임은 10km까지 1,200원이고, 넘으면 1km마다 130원(1터미널~2터미널은 108.02원)입니다.','청소년은 기본 900원에 추가운임 20% 할인, 어린이는 기본 550원에 추가운임 50% 할인입니다.'])}S();R()}
  else if(k==='U'){o.push({h:'의정부경전철 별도운임',p:['수도권 통합요금에 어른 200원을 더합니다. 2025년 6월 28일에 300원에서 내렸습니다.']});S();S2();R()}
  else if(k==='S'){S();S2();R()}
  else if(k==='B'||k==='G'){const g=k==='G';T(g?'부산김해경전철 요금':'부산 도시철도 요금',AGE,[{on:t&&t.lo===1600,c:[g?'1구간':'1구간(10km까지)','1,600원',g?'1,000원':'1,050원','무료']},{on:t&&t.lo===1800,c:[g?'2구간':'2구간(10km 초과)','1,800원',g?'1,150원':'1,200원','무료']}],[g?'2구간은 사상~대저와 인제대~가야대 사이를 오갈 때입니다.':'1~4호선은 갈아타도 거리를 이어서 셉니다.','교통카드 요금입니다. 1회용 승차권은 어른 1,700원·1,900원입니다.']);o.push({h:'환승 규칙',p:['도시철도·경전철·동해선·버스를 30분 안에 갈아타면 두 번까지 이어지고, 탄 것 가운데 가장 비싼 운임을 냅니다.','같은 수단을 다시 타면 새로 냅니다. 동해선과 부산김해경전철 사이에는 환승 할인이 없습니다.']})}
  else if(k==='H'||k==='E'){const h=k==='H',M=h?F.TH:F.TE,q=c.a!=null?near1(F,M,c.a):[];
    if(q.length)T(`${ST[c.a].n}역에서 탈 때(어른)`,['내리는 역','요금'],q.map(([i,v])=>({on:c.b===i,c:[ST[i].n,W(v[0])]})),['2026년 12월 31일 기준 광역전철 운임표의 교통카드 요금입니다.'].concat(h?['북울산역은 12월 31일에 문을 열 예정입니다.']:['북삼역이 드나드는 요금은 2026년 2월 운임표 값입니다.']));
    if(h)T('요금을 매기는 법',AGE,[['기본(10km까지)','1,600원','1,050원','650원'],['10km마다 추가','+200원','+150원','+100원'],['부산·울산 경계 넘을 때','+200원','+150원','+100원']],['부전~월내(부산구간)와 월내~북울산(울산구간)의 거리 추가를 따로 셉니다.','두 구간을 이어 타도 합쳐서 10km 이하면 경계 요금은 없습니다.','도시철도와 30분 안에 갈아타면 환승 할인을 받습니다.']);
    else T('요금을 매기는 법',AGE,[['기본(10km까지)','1,500원','850원','400원'],['5km마다 추가','+100원','+80원','+50원'],['시·도 경계 넘을 때','+200원','+150원','+100원']],['경북 북부(구미~왜관), 대구(서대구~동대구), 경산을 넘나들고 10km를 넘으면 경계 요금이 붙습니다.','도시철도·버스와 갈아타면 나중에 탄 쪽 기본운임을 절반만 냅니다.'])}
  else if(k==='T')T('대구 도시철도 요금',AGE,[['거리와 관계없이','1,500원','850원','400원']],['1회용 승차권은 어른 1,700원입니다.','1·2·3호선은 갈아타도 더 내지 않습니다. 대경선과 갈아타면 나중에 탄 쪽 기본운임을 절반만 냅니다.']);
  else if(k==='J')T('대전 도시철도 요금',AGE,[{on:t&&t.lo===1550,c:['1구간(10km까지)','1,550원','880원','550원']},{on:t&&t.lo===1650,c:['2구간(10km 초과)','1,650원','960원','600원']}],['교통카드 요금입니다. 1회용 승차권은 어른 1,700원·1,800원입니다.']);
  else if(k==='W')T('광주 도시철도 요금',AGE,[['거리와 관계없이','1,250원','900원','500원']],['2026년 8월에 확인한 교통카드 요금입니다. 1,500원으로 올리는 안이 나와 있어 타기 전에 확인하세요.']);
  else if(k==='K'){const a=c.a,rg=w=>w[0]===w[w.length-1]?W(w[0]):`${w[0].toLocaleString()}~${W(w[w.length-1])}`;
    T('좌석별 요금',['좌석','요금'],[['일반실','운임표 값'],['우등실','일반실의 20%를 더함(3,000원부터)'],['특실','일반실의 45%를 더함(3,400원부터)']],['우등실은 KTX-이음과 KTX-청룡에 있습니다.']);
    o.push({h:'KTX 운임',p:['2026년 10월 21일자 한국철도공사 운임표의 어른 요금입니다. 가장 적은 운임은 KTX 7,500원, KTX-이음 8,400원입니다.','고속철도 통합으로 KTX 운임은 3년 동안 평균 10% 내린 값이고, KTX-이음은 해당하지 않습니다.','예매 할인과 다른 열차로 갈아탈 때의 할인은 넣지 않았습니다. 전철과는 통합환승이 되지 않습니다.']});
    if(a!=null){const m=new Map();for(const M of[F.K,F.KD2,F.KM])for(const[i,v]of near1(F,M,a))m.set(i,(m.get(i)||[]).concat(v));const q=[...m].map(([i,v])=>[i,v.sort((x,y)=>x-y)]).sort((x,y)=>x[1][x[1].length-1]-y[1][y[1].length-1]);
      if(q.length)T(`${ST[a].n}역에서 KTX 일반실`,['내리는 역','요금'],q.map(([i,v])=>({on:c.b===i,c:[ST[i].n,rg(v)]})),['값이 둘인 곳은 지나는 길이나 열차(KTX·KTX-이음)에 따라 다릅니다.'])}}
  else if(k==='C'){const q=c.a!=null?near1(F,F.RC,c.a):[];o.push({h:'ITX-청춘 운임',p:['한국철도공사 운임표의 어른 요금입니다. 가장 적은 운임은 3,000원입니다.','예매 할인과 특별 할인은 넣지 않았습니다. 전철과는 통합환승이 되지 않습니다.']});if(q.length)T(`${ST[c.a].n}역에서 ITX-청춘 일반실`,['내리는 역','요금'],q.map(([i,v])=>({on:c.b===i,c:[ST[i].n,W(v[0])]})))}
  else if(k==='N'){const a=c.a,m=new Map();if(a!=null)[F.RM,F.RS].forEach((M,j)=>{for(const[i,v]of near1(F,M,a)){const r=m.get(i)||m.set(i,['–','–']).get(i);r[j]=v.length>1?`${v[0].toLocaleString()}~${W(v[v.length-1])}`:W(v[0]);r[2]=Math.max(r[2]||0,v[0]*(j?1:1.4875))}});
    T('최저 운임(어른)',['열차','최저 운임'],[['무궁화호·누리로','2,600원'],['ITX-새마을·마음','4,800원']],['2026년 8월 19일자 한국철도공사 운임표의 일반실 요금입니다.','예매 할인과 KTX로 갈아탈 때의 할인은 넣지 않았습니다.']);
    if(m.size)T(`${ST[a].n}역에서 탈 때(어른)`,['내리는 역','무궁화호·누리로','ITX-새마을·마음'],[...m].sort((x,y)=>x[1][2]-y[1][2]).map(([i,r])=>({on:c.b===i,c:[ST[i].n,r[0],r[1]]})),['갈아타지 않고 한 번에 가는 구간의 요금입니다. ‘–’는 그 열차 운임표에 없는 구간입니다.']);}
  else o.push({h:'정해지지 않은 요금',p:[k==='R'?'울산 도시철도는 개통 전이라 요금이 없습니다. 울산 시내버스 요금인 1,500원으로 추정했습니다.':'개통 전이라 요금이 없습니다. 대경선처럼 기본 1,500원에 10km를 넘으면 5km마다 100원으로 추정했습니다.']});
  return{n:NM[k],s:o};
}
root.RailFare={make,of,table,kind,base,from,NM};
})(typeof window==='undefined'?globalThis:window);
