/* 길찾기 계산. 화면과 무관한 순수 계산만 둔다(앱으로 옮길 때 그대로 쓸 수 있게).
   RailRoute.makeNet(rail.json, time.json) → 연결망
   RailRoute.find(net, 출발, 도착, {plan, metro, nox, via}) → {list, fast, few, near}  (list는 서로 다른 노선 조합의 경로들)
   - 거리는 지도에 그린 선로를 따라 잰 값, 시간은 역간 이동시간 + 환승 소요시간(기다리는 시간 없음)
   - plan 공사·계획 노선 포함, metro 전철만, nox 급행전철 빼기, via 경유역
   - 직결 운행은 환승으로 세지 않고, 방향을 되돌려야 하는 갈림길은 환승으로 센다 */
(function(root){
'use strict';
/* 이어서 운행하는 노선끼리 묶기(연장선은 본선과 같은 묶음) */
const FAM={seohaelink:'SH',wolpan:'GG',yeojuwonju:'GG',suseogwangju:'GG',l9p4:'9',l9namyangju:'9',l7cheongna:'7',l7okjeong:'7',uiext:'UI',sbdhomaesil:'SBD',sbdyongsan:'SBD',sbdbongdam:'SBD',
 l1dongtan:'1',gtxaext:'GA',gtxalink:'GA',l2gimpo:'2k',l6namyangju:'6',l8uijeongbu:'8',l3paju:'3',songpahanam:'3',i2goyang:'I2',l5gimpo:'5',bundangext:'SB',i1songdo8:'I1',everext:'EV',bukulsan:'DH',
 daegu3s:'D3',daegu1w:'D1',daegu1e:'D1',daegu2e:'D2',daegu2nd:'DG',gtxbext:'gtxb',gtxcext:'gtxc',hadannoksan:'sasanghadan',goyangilsan:'goyangeunpyeong',seobu:'goyangeunpyeong',
 wghanam:'wiryesinsa',wgeuiwang:'wiryegwacheon',ctxsdj:'ctx',chungcheong2:'chungcheong1',chungcheong3:'chungcheong1',okcheon:'chungcheong1',nangok:'SL'};
/* 갈림길에서 직결 여부를 방향만으로 알 수 없는 곳: [묶음, 역, 한쪽 역들, 다른 쪽 역들, 환승 여부]. '노선:역'처럼 노선까지 정할 수 있다 */
const FORK=[
 ['1','구로',['구일'],['가산디지털단지'],1],['1','금천구청',['광명'],['석수'],1],['1','병점',['서동탄'],['세마'],1],
 ['5','강동',['길동'],['둔촌동'],1],['5','강동',['천호'],['길동','둔촌동'],0],
 ['GJ','가좌',['홍대입구'],['신촌(경의중앙선)'],1],['GJ','가좌',['디지털미디어시티'],['신촌(경의중앙선)','홍대입구'],0],
 ['GC','망우',['광운대'],['상봉'],1],['GC','망우',['광운대'],['신내'],0],
 ['6','응암',['역촌'],['구산'],1],['6','응암',['새절'],['역촌','구산'],0],
 ['K','경주',['동대구'],['포항'],0],['K','경주',['동대구'],['북울산'],1],['K','경주',['울산'],['포항','영천'],1],
 ['K','경주',['영천'],['포항'],1],['K','경주',['영천'],['북울산'],0],['K','강릉',['진부'],['정동진'],0],['K','서원주',['원주'],['만종'],1],['K','삼랑진',['물금','구포'],['진영'],1],['K','삼랑진',['밀양'],['진영'],0],['N','삼랑진',['밀양'],['한림정'],0],
 /* 선로는 이어져도 그쪽으로 이어서 다니는 열차가 없는 곳 */
 ['N','조치원',['전의','부강'],['오송'],0],['N','광주송정',['장성','백양사'],['서광주'],0],['N','보성분기',['득량'],['신보성'],0],['N','보성분기',['보성'],['신보성'],1],['N','보성분기',['득량'],['보성'],0],
 ['N','사상',['부전'],['화명','구포'],0],['N','사상',['부전'],['부산'],1],
 ['N','영천',['하양'],['북영천','군위','의성','아화'],0],['N','경주',['아화'],['서경주'],0],
 ['N','동대구',['하양','영천'],['대구'],1],['N','김천',['옥산'],['추풍령','구미'],1],
 ['N','영주',['예천'],['봉화','풍기','안동'],1],['N','익산',['군산'],['함열','김제','삼례'],1],['N','충주',['앙성온천','살미'],['주덕','삼탄'],1],
 ['N','순천',['구례구','여천'],['광양','벌교'],1],['N','홍성',['내포','합덕','화성시청'],['광천','삽교'],1],
 ['N','제천',['CB:봉양'],['쌍용(영월)','단양'],1],['N','봉양',['JA:제천'],['삼탄'],1],
 ['N','대전조차장',['서대전'],['신탄진'],0],['K','대전조차장',['서대전'],['신탄진','오송'],0],['N','대전조차장',['서대전'],['대전'],1],['K','대전조차장',['서대전'],['대전'],1]];
/* KTX는 계통이 다르면 바로 이어 타지 못한다(한국철도공사 KTX 운임표의 구간 기준). no 서지 않는 역, l 다니는 선로
   K 경부·경전·동해(포항)와 서울·수서발 호남·전라, Ks 수원을 지나는 경부, Kh 용산·영등포에 서는 호남·전라, Ke KTX-이음(강릉선·중앙선·중부내륙선), Kd 동해선 KTX-이음(강릉~부전) */
const KFAM={K:{no:['용산','영등포'],l:['HG','HS','HH','KB','HN','JL','GJL','DHL']},Ks:{no:['용산','서대구'],l:['HG','KB']},Kh:{no:[],l:['HG','HH','HN','JL']},Ke:{no:['용산','영등포'],l:['HG','JA','GN','YD','JBN','GG','DHL']},Kd:{no:['센텀','신해운대','기장','남창'],l:['YD','DHL']}};
const KCUT={'K DHL':['경주','포항'],'K KB':['대전','부산'],'Ks KB':['서울','대전'],'Ks HG':['대전','부산'],'Kh HG':['서울','대전조차장'],'Ke HG':['서울','용산'],'Ke DHL':['부전','경주']};
/* 일반열차가 다니지 않는 노선과 서지 않는 역(무궁화호·ITX 운임표에 없음) */
const NOGEN={l:new Set(['GN','JBN']),s:new Set(['서대구','상봉'])};
const WALK=[['아산','천안아산'],['부전','부전',1]]; // 걸어서 이어지는 곳. 1이면 이름이 같은 두 역(1호선 부전역과 국철 부전역)이고 일반열차를 탈 때만 잇는다
const ONEWAY6=['응암','역촌','불광','독바위','연신내','구산','응암']; // 6호선 응암 순환은 한 방향
const XI=new Set(['개봉','역곡','부천','송내','부평','동암','주안','제물포','동인천']); // 경인선 급행과 일반이 같은 승강장을 쓰는 역
const LA0=36.8*Math.PI/180;
function makeNet(d,tm){
  const L=d.lines,ST=d.stations,N0=ST.length,node=ST.map(s=>[s.x,s.y]);
  const SK=d.strokes.map(s=>{const n=s.v.length,x=new Float64Array(n),y=new Float64Array(n),c=new Float64Array(n);let a=0,b=0;
    for(let i=0;i<n;i++){a+=s.p[2*i];b+=s.p[2*i+1];x[i]=a/1e5;y[i]=b/1e5;if(i){const k=Math.cos((y[i]+y[i-1])/2*Math.PI/180);c[i]=c[i-1]+Math.hypot((x[i]-x[i-1])*111.32*k,(y[i]-y[i-1])*110.99)}}
    const st=[];for(let j=0;j<s.s.length;j+=2)st.push([s.s[j],s.s[j+1]]);return{l:s.l,x,y,c,st}});
  const id=k=>L.findIndex(l=>l.id===k), of=k=>{const i=id(k);return SK.map((s,j)=>s.l===i?j:-1).filter(j=>j>=0)};
  const byN={};ST.forEach((s,i)=>(byN[s.n]=byN[s.n]||[]).push(i));
  const nearest=(si,x,y)=>{const s=SK[si];let b=[1e9,0];for(let i=0;i<s.x.length;i++){const q=Math.hypot((s.x[i]-x)*88.8,(s.y[i]-y)*111);if(q<b[0])b=[q,i]}return b};
  const flag=new Map();ST.forEach((s,i)=>s.m.forEach(m=>{const k=i*1000+m[0],f=m[5]&3;if(!flag.has(k)||flag.get(k)>f)flag.set(k,f)}));
  const E=[],out=[],pn={}; const name=g=>g<N0?ST[g].n:pn[g]||'';
  const dirAt=(s,i,sg)=>{ // i에서 sg 방향으로 0.25km 앞을 본 방향
    let j=i;while(j+sg>=0&&j+sg<s.x.length&&Math.abs(s.c[j]-s.c[i])<.25)j+=sg;const X=(s.x[j]-s.x[i])*88.8,Y=(s.y[j]-s.y[i])*111,q=Math.hypot(X,Y)||1;return[X/q,Y/q]};
  /* 운행 종류: m 전철·도시철도, n 일반열차, K KTX, C ITX-청춘 */
  function addRun(tr,si,stops,fam,okay,oneway,pl){
    const s=SK[si],l=s.l;
    for(let j=0;j<stops.length-1;j++){const[a,i]=stops[j],[b,h]=stops[j+1];if(a===b||i===h)continue;
      const km=Math.abs(s.c[h]-s.c[i]),sg=h>i?1:-1,dA=dirAt(s,i,sg),dB=dirAt(s,h,-sg),n=E.length,ow=oneway&&oneway(j);
      if(L[l].id==='dgcwgd'&&[a,b].map(name).sort().join()==='경산,동대구')continue; // 기존 경부선과 같은 선로
      const base={tr,l,si,j,km,fam,bf:tr==='K'?'K':0,loop:stops[0][0]===stops[stops.length-1][0]?stops.length-1:0,oa:okay(a),ob:okay(b),pl:!!pl||L[l].s!=='o'};
      E.push({...base,a,b,f:i,t:h,d:dA,e:[-dB[0],-dB[1]],fw:1,rv:n+1,ban:false});
      E.push({...base,a:b,b:a,f:h,t:i,oa:base.ob,ob:base.oa,d:dB,e:[-dA[0],-dA[1]],fw:0,rv:n,ban:!!ow});
      for(const e of[n,n+1])(out[E[e].a]=out[E[e].a]||[]).push(e)}
  }
  const isR=l=>l.t==='rail'||l.t==='hsr'||l.t==='plan'&&(l.hk==='k'||l.hk==='r')&&l.id!=='suseogwangju';
  // 1) 전철·도시철도(광역 계획 포함)
  SK.forEach((s,si)=>{const l=L[s.l];if(l.u||isR(l)||s.st.length<2)return;
    let ow=null;if(l.id==='6'){const nm=s.st.map(v=>ST[v[0]].n),k=nm.indexOf('역촌');if(k>0&&nm[k-1]==='응암')ow=j=>j>=k-1&&j<k+5;else if(k>=0&&nm[k+1]==='응암')ow=null}
    let fam=FAM[l.id]||l.id;if(l.id==='2')fam='2'+(ST[s.st[0][0]].n==='신도림'?'k':ST[s.st[0][0]].n==='성수'?'s':'');
    addRun('m',si,s.st,fam,g=>flag.get(g*1000+s.l)||0,ow)});
  // 분기점(역이 아닌 곳)
  const pseudo=(x,y)=>{node.push([x,y]);return node.length-1};
  const extra=new Map(),inj=(si,g,pos)=>{(extra.get(si)||extra.set(si,[]).get(si)).push([g,pos])};
  const HG=of('HG')[0],KB=of('KB')[0],HN=of('HN').find(i=>SK[i].st.length>5);
  {const s=SK[HN],a=s.st.find(v=>ST[v[0]].n==='대전')[1],b=s.st.find(v=>ST[v[0]].n==='서대전')[1];let p=a;for(let i=Math.min(a,b);i<=Math.max(a,b);i++)if(nearest(KB,s.x[i],s.y[i])[0]<.12&&s.y[i]>s.y[p])p=i;
    const J=pseudo(s.x[p],s.y[p]);pn[J]='대전조차장';inj(HN,J,p);inj(KB,J,nearest(KB,s.x[p],s.y[p])[1]);const h=nearest(HG,s.x[p],s.y[p]);if(h[0]<.4)inj(HG,J,h[1]);s.st=s.st.filter(v=>ST[v[0]].n!=='대전')}
  for(const n of['용산','영등포']){const y=byN[n].find(i=>ST[i].t.includes('K'));if(y!=null)inj(HG,y,nearest(HG,ST[y].x,ST[y].y)[1])}
  const IK=of('incheonktx')[0];let JK=-1;if(IK!=null){const s=SK[IK],e=s.x.length-1;JK=pseudo(s.x[e],s.y[e]);inj(IK,JK,e);inj(HG,JK,nearest(HG,s.x[e],s.y[e])[1])}
  // 목포보성선은 역이 아닌 곳에서 경전선과 갈라진다
  const MB=of('MB')[0],GJ2=of('GJL')[0];if(MB!=null){const s=SK[MB],J=pseudo(s.x[0],s.y[0]);pn[J]='보성분기';inj(MB,J,0);inj(GJ2,J,nearest(GJ2,s.x[0],s.y[0])[1])}
  const stopsOf=(si,keep,lo=0,hi=1e9)=>[...SK[si].st,...(extra.get(si)||[])].filter(([g,p])=>p>=lo&&p<=hi&&(g>=N0||keep(g))).sort((a,b)=>a[1]-b[1]);
  // 2) 일반열차
  SK.forEach((s,si)=>{const l=L[s.l];if(!(l.t==='rail'||l.t==='plan'&&isR(l)&&l.hk==='r')||l.u||NOGEN.l.has(l.id))return;
    addRun('n',si,stopsOf(si,g=>l.s!=='o'||!NOGEN.s.has(ST[g].n)).filter(v=>v[0]<N0||si===KB||si===HN||si===MB||si===GJ2),'N',g=>g>=N0?9:flag.get(g*1000+s.l)||0)});
  // 3) KTX: 실제 운행 구간만
  //    서지 않아도 선로가 갈라지는 역은 지나는 점으로 넣는다
  const K=d.services.find(s=>s.id==='K'),Cc=d.services.find(s=>s.id==='C'),cnt=new Map(),span=[...K.r];
  SK.forEach((s,si)=>{const l=L[s.l];if(l.t==='plan'&&!l.u&&isR(l))span.push([si,0,1e9])});
  for(const[si,f,t]of span)for(const g of new Set(SK[si].st.filter(v=>v[1]>=Math.min(f,t)&&v[1]<=Math.max(f,t)).map(v=>v[0])))cnt.set(g,(cnt.get(g)||0)+1);
  const okK=fm=>g=>g>=N0||!ST[g].t.includes('K')||KFAM[fm].no.includes(ST[g].n)?9:0,posN=(si,n)=>{const v=SK[si].st.find(v=>ST[v[0]].n===n)||(extra.get(si)||[]).find(v=>name(v[0])===n);return v&&v[1]};
  for(const[si,f0,t0]of K.r)for(const fm in KFAM){let f=Math.min(f0,t0),t=Math.max(f0,t0);const i=L[SK[si].l].id,c=KCUT[fm+' '+i],east=SK[si].st.some(v=>ST[v[0]].n==='청량리'&&v[1]>=f&&v[1]<=t);
    if(i==='GJ'?fm==='Ks'||fm==='Kd'||east&&fm!=='Ke':!KFAM[fm].l.includes(i))continue; // 경의중앙선: 행신~서울은 함께, 용산~청량리는 KTX-이음만
    if(c){const p=posN(si,c[0]),q=posN(si,c[1]);if(p==null||q==null)continue;f=Math.max(f,Math.min(p,q));t=Math.min(t,Math.max(p,q));if(f>=t)continue}
    addRun('K',si,stopsOf(si,g=>ST[g].t.includes('K')||cnt.get(g)>1,f,t),fm,okK(fm))}
  SK.forEach((s,si)=>{const l=L[s.l];if(l.t!=='plan'||l.u||!isR(l))return;if(l.id==='suwonktx')return;for(const fm in KFAM)if(fm!=='Ks'||l.id==='honam2')addRun('K',si,stopsOf(si,()=>true),fm,g=>g>=N0?9:flag.get(g*1000+s.l)||0)});
  // 수원발 KTX: 열리면 수원을 지나는 KTX가 서정리~평택지제 연결선으로 고속선에 올라 부산·호남으로 간다(서정리에는 서지 않는다)
  {const SU=of('suwonktx')[0];if(SU!=null){addRun('K',SU,stopsOf(SU,()=>true),'Ks',g=>g>=N0||ST[g].n==='서정리'?9:0);
    for(const[si,f0,t0]of K.r){const i=L[SK[si].l].id,cut={HS:['평택지제','천안아산'],HG:['천안아산','대전'],HH:0,HN:0}[i];if(cut==null)continue;let f=Math.min(f0,t0),t=Math.max(f0,t0);
      if(cut){const p=posN(si,cut[0]),q=posN(si,cut[1]);if(p==null||q==null)continue;f=Math.max(f,Math.min(p,q));t=Math.min(t,Math.max(p,q));if(f>=t)continue}
      addRun('K',si,stopsOf(si,g=>ST[g].t.includes('K')||cnt.get(g)>1,f,t),'Ks',okK('K'),null,true)}}}
  for(const[si,f,t]of Cc.r)if(L[SK[si].l].id==='GC')addRun('K',si,stopsOf(si,g=>ST[g].n==='청량리'||ST[g].n==='춘천',Math.min(f,t),Math.max(f,t)),'Ke',g=>0,null,true); // 춘천속초선이 열리면 서울에서 바로 이어진다
  // 4) ITX-청춘
  for(const[si,f,t]of Cc.r)addRun('C',si,stopsOf(si,g=>ST[g].t.includes('C'),Math.min(f,t),Math.max(f,t)),'C',g=>g>=N0?9:0);
  // 5) 급행전철(1·9호선): 급행역끼리 바로 잇는다. 같은 노선의 일반열차와는 갈아타야 한다
  if(tm&&tm.n===N0)(tm.xp||[]).forEach((q,xi)=>{if(q.off)return;const l=id(q.l),fam='x'+q.id;
    q.hop.forEach(([sec,km,pc],j)=>{const a=q.st[j],b=q.st[j+1],n=E.length,r=[...pc].reverse().map(([s,f,t])=>[s,t,f]),base={tr:'m',l,j,km,fam,bf:q.l,xp:xi,xsec:sec,loop:0,oa:0,ob:0,pl:false,d:[0,0],e:[0,0],ban:false};
      E.push({...base,a,b,pcs:pc,si:pc[0][0],f:pc[0][1],t:pc[pc.length-1][2],fw:1,rv:n+1});
      E.push({...base,a:b,b:a,pcs:r,si:r[0][0],f:r[0][1],t:r[r.length-1][2],fw:0,rv:n});
      for(const e of[n,n+1])(out[E[e].a]=out[E[e].a]||[]).push(e)})});
  for(const e of E)if(!e.bf)e.bf=e.fam;
  const walk=new Map(),walkN=new Set();for(const[a,b,o]of WALK){const x=byN[a]&&byN[a][0],y=byN[b]&&byN[b][o||0];if(x!=null&&y!=null){walk.set(x,y);walk.set(y,x);if(o){walkN.add(x);walkN.add(y)}}}
  const forks=FORK.map(f=>({k:f[0],s:f[1],a:new Set(f[2]),b:new Set(f[3]),v:f[4]}));
  const net={L,ST,SK,E,out,N0,walk,walkN,forks,name,id};
  net.turn=(e,f)=>turn(net,e,f);
  times(net,tm&&tm.n===N0?tm:null);
  return net;
}
/* 역간·환승 소요시간(초) 붙이기 */
function times(net,tm){
  const{E,L}=net,seg=new Map(),x=new Map(),k3=(a,b,c)=>a+'|'+b+'|'+c,D=net.xd=tm?tm.d:{mm:120,same:60,mr:240,rr:180,walk:300};
  if(tm){for(const l in tm.m){const q=tm.m[l];for(let i=0;i<q.length;i+=3){seg.set(k3(l,q[i],q[i+1]),q[i+2]);seg.set(k3(l,q[i+1],q[i]),q[i+2])}}
    for(const[tr,l,a,b,t]of tm.o){seg.set(k3(tr+l,a,b),t);seg.set(k3(tr+l,b,a),t)}
    for(const[g,a,b,t,o]of tm.x){x.set(k3(g,a,b),[t,o]);x.set(k3(g,b,a),[t,o])}}
  for(const e of E){const l=L[e.l].id;let t;
    if(e.xp!=null)t=e.xsec;
    else if(e.tr==='m')t=seg.get(k3(l,e.a,e.b))||60+e.km*50;
    else{const v=(tm&&tm.v[e.tr])||{};t=seg.get(k3(e.tr+l,e.a,e.b))||e.km/(v[l]||v._||90)*3600}
    e.sec=t}
  // 연장선은 본선의 환승 시간을 쓴다
  const par=l=>{const f=FAM[l.id];return f&&L.some(o=>o.id===f)?f:l.id},P=L.map(par);
  net.xt=(e,f)=>{ // [초, 공식 자료 여부]
    if(e.b!==f.a)return[D.walk,0];
    if(e.tr!=='m'||f.tr!=='m')return[e.tr==='m'||f.tr==='m'?D.mr:D.rr,0];
    const g=e.b,a=L[e.l].id,b=L[f.l].id;let r=null;
    if(e.bf===f.bf&&e.fam!==f.fam)return[e.bf==='9'?20:e.fam!=='xi'&&f.fam!=='xi'?60:XI.has(net.name(g))?20:120,0]; // 급행↔일반: 같은 승강장이면 바로, 아니면 건너간다
    for(const[p,q]of[[a,b],[P[e.l],b],[a,P[f.l]],[P[e.l],P[f.l]]]){const v=x.get(k3(g,p,q));if(v&&(!r||v[1]>r[1]))r=v}
    return r||[e.fam===f.fam?D.same:D.mm,0]};
}
/* e로 들어와 f로 나갈 때 갈아타야 하면 1 */
function turn(net,e,f){
  if(e.tr!==f.tr||e.fam!==f.fam)return 1;
  if(e.xp!=null)return e.fw===f.fw&&(e.fw?f.j-e.j:e.j-f.j)===1?0:1;
  if(e.si===f.si&&e.fw===f.fw){const q=e.fw?f.j-e.j:e.j-f.j;if(q===1||e.loop&&q===1-e.loop)return 0}
  const s=net.name(e.b);
  for(const k of net.forks)if(k.k===(e.tr==='K'?'K':e.fam)&&k.s===s){
    const x=net.name(e.a),y=net.name(f.b),x2=net.L[e.l].id+':'+x,y2=net.L[f.l].id+':'+y,h=(q,u,v)=>q.has(u)||q.has(v);
    if(h(k.a,x,x2)&&h(k.b,y,y2)||h(k.b,x,x2)&&h(k.a,y,y2))return k.v}
  return e.e[0]*f.d[0]+e.e[1]*f.d[1]>.05?0:1;
}
class Heap{constructor(){this.a=[]}push(k,v){const a=this.a;let i=a.length;a.push([k,v]);while(i){const p=i-1>>1;if(a[p][0]<=k)break;a[i]=a[p];i=p}a[i]=[k,v]}
  pop(){const a=this.a,t=a[0],q=a.pop();if(a.length){let i=0;for(;;){let c=2*i+1;if(c>=a.length)break;if(c+1<a.length&&a[c+1][0]<a[c][0])c++;if(a[c][0]>=q[0])break;a[i]=a[c];i=c}a[i]=q}return t}get size(){return this.a.length}}
/* mode: 'fast' 빠른 시간, 'few' 환승 적게(같으면 빠른 쪽), 'near' 짧은 거리
   pen: fast에서 환승 1회에 더하는 초(경로를 고를 때만 쓰고 표시 시간에는 넣지 않음)
   u: near에서 거리가 비슷할 때 환승 적은 쪽을 고르는 세기(0이면 거리만)
   V: 경유역. 상태를 둘(경유 전·후)로 나눠, 같은 열차로 지나가면 갈아타지 않은 것으로 센다
   ban: 쓰지 않을 노선 묶음('3')이나 환승('3>6') */
const RIDE=300; // 열차를 타러 가는 몫(고를 때만)
function run(net,A,B,o,mode,{pen=0,u=1,ban=null}={}){
  const{E,out}=net,n=E.length,V=o.via!=null&&o.via>=0?o.via:-1,near=mode==='near';
  const T=mode==='few'?1e6:near?.3*u+.001:pen,RF=near?1+.002*u:1,RB=near?1.5*u:mode==='few'?1200:RIDE,PB=near?.5*u:0,PF=near?1+.005*u:1.0001,mx=o.plan?3:0;
  const can=e=>!e.ban&&(o.plan||!e.pl)&&!(o.metro&&e.tr!=='m')&&!(o.nox&&e.xp!=null)&&!(ban&&ban.has(e.bf)), ok=f=>f<=mx;
  // 비슷하면 전철·운행 노선 우선
  const w=near?e=>e.km*(e.tr==='m'?1:RF)*(e.pl?PF:1)+1e-4:e=>e.sec*(e.pl?PF:1)+e.km*1e-3+(e.xp!=null?.5:0), bd=e=>e.tr==='m'?0:RB, tc=near?()=>T:(e,f)=>T+net.xt(e,f)[0];
  const N=V<0?n:2*n,best=new Float64Array(N).fill(Infinity),from=new Int32Array(N).fill(-1),done=new Uint8Array(N),h=new Heap();
  for(const i of out[A]||[]){const e=E[i];if(can(e)&&ok(e.oa)){best[i]=w(e)+bd(e);h.push(best[i],i)}}
  while(h.size){const[c,q]=h.pop();if(done[q])continue;done[q]=1;const i=q%n,e=E[i];let y=q>=n?n:0;
    if(e.b===B&&ok(e.ob)&&(V<0||y)){const p=[];for(let j=q;j>=0;j=from[j])p.push(j);p.reverse();const r=p.map(j=>j%n);r.vi=V<0?-1:p.findIndex(j=>j>=n)-1;return r}
    const at=V>=0&&!y&&e.b===V&&ok(e.ob);if(at)y=n;
    const go=(j,t)=>{const f=E[j],k=j+y;if(done[k])return;const v=c+(t?tc(e,f)+bd(f):0)+w(f)+(f.l!==e.l&&near?.03+(f.pl&&!e.pl?PB:0):0);if(v<best[k]-1e-9){best[k]=v;from[k]=q;h.push(v,k)}};
    for(const j of out[e.b]||[]){if(j===e.rv&&!at)continue;const f=E[j];if(!can(f))continue;const t=j===e.rv?1:turn(net,e,f);if(t&&(!(ok(e.ob)&&ok(f.oa))||ban&&ban.has(e.bf+'>'+f.bf)))continue;go(j,t)}
    const g2=net.walk.get(e.b);if(g2!=null&&ok(e.ob))for(const j of out[g2]||[]){const f=E[j];if(can(f)&&ok(f.oa)&&(!net.walkN.has(g2)||(e.tr==='n')!==(f.tr==='n')))go(j,1)}
  }
  return null;
}
/* 열차 한 번으로 묶인 구간이 운임표에 없으면(그렇게 다니는 열차가 없으면) 운임표에 있는 구간 둘이나 셋으로 나눈다 → 갈아타는 자리(p의 순서) */
function cuts(net,p){
  const{E}=net,D=net.dir,out=new Set();if(!D)return out;
  for(let i=0;i<p.length;){const e=E[p[i]];let j=i+1;if(e.tr==='m'){i++;continue}
    while(j<p.length&&p[j]!==E[p[j-1]].rv&&E[p[j]].a===E[p[j-1]].b&&!turn(net,E[p[j-1]],E[p[j]]))j++;
    const a=e.a,b=E[p[j-1]].b;if(!p.slice(i,j).some(k=>E[k].pl)&&!D.has(e.tr,a,b)){
      const mid=[];for(let k=i+1;k<j;k++)if(!E[p[k]].oa)mid.push([k,E[p[k]].a]);let best=[0];
      for(const[k,s]of mid)if(D.has(e.tr,a,s)){if(D.has(e.tr,s,b)){const v=1e6+D.deg(e.tr,s);if(v>best[0])best=[v,k]}
        else for(const[m,t]of mid)if(m>k&&D.has(e.tr,s,t)&&D.has(e.tr,t,b)){const v=Math.min(D.deg(e.tr,s),D.deg(e.tr,t));if(v>best[0])best=[v,k,m]}}
      best.slice(1).forEach(k=>out.add(k))}
    i=j}
  return out;
}
function describe(net,p,o){
  const{E,L,ST,N0}=net,cut=cuts(net,p),legs=[],vi=p.vi==null?-1:p.vi;let km=0,sec=0,ride=0;
  p.forEach((i,n)=>{const e=E[i],q=n?E[p[n-1]]:null;km+=e.km;ride+=e.sec;
    const back=q&&p[n-1]===e.rv,ch=!q||q.b!==e.a||back||turn(net,q,e)||cut.has(n);
    if(ch){const x=q?net.xt(q,e):null;if(x)sec+=x[0];legs.push({tr:e.tr,fam:e.fam,bf:e.bf,xp:e.xp==null?-1:e.xp,fw:e.loop?e.fw:-1,ls:[],a:e.a,st:[e.a],km:0,sec:0,pc:[],walk:!!q&&q.b!==e.a,xs:x?x[0]:0,xo:x?x[1]:0,via:!!q&&n-1===vi,es:[]})}
    const g=legs[legs.length-1];if(!ch&&n-1===vi)g.mid=q.b; // 타고 지나가는 경유역
    if(g.ls[g.ls.length-1]!==e.l)g.ls.push(e.l);g.km+=e.km;g.sec+=e.sec;g.b=e.b;g.es.push(e);
    if(e.b<N0)g.st.push(e.b);for(const[si,f,t]of e.pcs||[[e.si,e.f,e.t]]){const z=g.pc[g.pc.length-1];if(z&&z[0]===si&&z[2]===f)z[2]=t;else g.pc.push([si,f,t])}});
  sec+=ride;const mx=o.plan?3:0;let n=0;
  for(const g of legs){g.ls=[...new Set(g.ls)];g.fu=[...new Set(g.es.filter(e=>L[e.l].s!=='o').map(e=>e.l))];g.ed=g.es.map(e=>[e.l,e.a,e.b,e.km]);delete g.es;
    const l=g.ls,ends=(s,j)=>j===0||j===g.st.length-1||s===g.mid;g.st=g.st.filter((s,j)=>ends(s,j)||g.tr!=='m'||ST[s].m.some(m=>l.includes(m[0])&&(m[5]&3)<=mx));n+=g.st.length-1}
  for(const g of legs)if(g.tr==='K')g.st=g.st.filter((s,j)=>j===0||j===g.st.length-1||s===g.mid||ST[s].t.includes('K')||g.fu.length);
  return{km,sec,tf:legs.length-1,n:legs.every(g=>g.tr==='m')?n:0,legs,fu:[...new Set(legs.flatMap(g=>g.fu))],key:p.join(),
    sig:legs.map(g=>(g.tr==='m'?g.fam:g.tr)+(g.fw<0?'':g.fw?'+':'-')),rail:legs.some(g=>g.tr!=='m'),
    cs:legs.map(g=>(g.tr==='m'?g.bf:g.tr)+(g.fw<0?'':g.fw?'+':'-')).filter((x,i,a)=>x!==a[i-1])}; // cs: 급행·일반을 한 노선으로 본 순서
}
const LIM=10;
const now=()=>typeof performance!=='undefined'?performance.now():Date.now();
/* 서로 다른 노선 조합의 경로를 모은다: 찾은 경로의 노선이나 환승을 하나씩 막고 다시 찾기 */
function find(net,A,B,o){
  const t0=now(),D=p=>p&&describe(net,p,o),len=q=>q.reduce((s,i)=>s+net.E[i].km,0);
  const p0=run(net,A,B,o,'fast');if(!p0)return null;
  const fast0=D(p0),few0=D(run(net,A,B,o,'few'));
  // 짧은 거리: 가장 짧은 거리의 1% 안에서 환승이 적은 쪽
  let q0=run(net,A,B,o,'near',{u:0});const lim=len(q0)*1.01+.1;for(const u of[1,.5,.2]){const x=run(net,A,B,o,'near',{u});if(len(x)<=lim){q0=x;break}}
  const near0=D(q0),pool=new Map(),add=v=>{const k=v.sig.join('>'),w=pool.get(k);if(!w||v.sec<w.sec-1)pool.set(k,v)};
  add(fast0);add(few0);
  // 두 갈래로 번갈아 찾는다: 빠른 쪽(fast)과 환승이 적은 쪽(few)
  const seen={fast:new Set(['']),few:new Set([''])},Q=[['fast',[]],['few',[]]];let c=0;const cap=o.quick?6:64,ms=o.ms||650;
  while(Q.length&&c<cap&&now()-t0<ms){const[m,b]=Q.shift(),p=b.length||m==='fast'?run(net,A,B,o,m,{pen:150,ban:b.length?new Set(b):null}):run(net,A,B,o,'few');c++;if(!p)continue;const v=D(p);
    if(v.sec>Math.max(fast0.sec*1.6,few0.sec*1.3)+900||v.tf>few0.tf+5)continue;add(v);if(b.length>=3)continue;
    const nx=v.legs.map(g=>g.bf);v.legs.slice(1).forEach((g,i)=>{if(v.legs[i].bf!==g.bf)nx.push(v.legs[i].bf+'>'+g.bf)});
    for(const x of new Set(nx)){const z=[...b,x].sort(),k=z.join();if(!seen[m].has(k)){seen[m].add(k);Q.push([m,z])}}}
  const all=[...pool.values()];
  // 열차는 전철보다 5분 넘게 빠를 때만 앞세운다
  const mt=all.filter(v=>!v.rail),good=v=>!v.rail||!mt.some(m=>m.sec<=v.sec+RIDE&&m.tf<=v.tf);
  let ls=all.filter(good);if(!ls.length)ls=all;
  const sm=(v,w)=>Math.round(v.sec/60)===Math.round(w.sec/60);
  let fast=ls.reduce((a,b)=>b.sec<a.sec-1&&!(sm(a,b)&&a.tf<b.tf)||sm(a,b)&&b.tf<a.tf?b:a);
  const mtf=Math.min(...ls.map(v=>v.tf)),few=ls.filter(v=>v.tf===mtf).reduce((a,b)=>b.sec<a.sec?b:a);
  let near=ls.filter(v=>v.km<=lim).sort((a,b)=>a.tf-b.tf||a.sec-b.sec)[0];if(!near||near.tf>near0.tf)near=near0;
  // 거리 차이가 선로를 잰 오차(약 1%) 안이면 이미 고른 경로를 짧은 경로로 본다
  for(const v of[few,fast])if(v!==near&&v.tf<=near.tf&&v.km<=near.km*(near.rail&&!v.rail?1.03:1.012)+.1){near=v;break}
  for(const v of[few,near])if(v.sec<fast.sec-30)fast=v;
  const top=[...new Set([fast,few,near])],sub=(a,b)=>{let i=0;for(const x of b)if(x===a[i])i++;return i===a.length}; // a의 노선이 b에 차례로 다 들어 있나
  const keep=[...top];
  // 환승이 가장 적은 경로들을 먼저 채우고, 나머지는 환승 1회를 5분으로 쳐서 고른다
  const rk=v=>v.sec+v.tf*300-(v.tf===mtf?1e5:0);
  for(const v of ls.filter(v=>!top.includes(v)).sort((a,b)=>rk(a)-rk(b))){
    if(keep.length>=LIM)break;
    if(v.sec>Math.max(fast.sec*1.4,fast.sec+900,few.sec*1.2)||v.tf>mtf+2)continue;
    const sm2=keep.filter(k=>k.cs.join()===v.cs.join());if(sm2.length>1||sm2.some(k=>k.sec<=v.sec+60&&k.tf<=v.tf||v.sec>k.sec-120&&v.tf>=k.tf))continue; // 급행·일반만 다른 것은 나은 쪽 위주로 둘까지
    if(keep.some(k=>k.sec<=v.sec+60&&(k.sig.join()===v.sig.join()||k.cs.length<v.cs.length&&sub(k.cs,v.cs))))continue; // 같은 길에 군더더기 환승만 더한 것
    if(keep.some(k=>k.sec<=v.sec*.8&&k.tf<v.tf&&k.km<v.km))continue;
    keep.push(v)}
  const rest=keep.filter(v=>!top.includes(v)).sort((a,b)=>a.sec-b.sec);
  return{list:[...top,...rest],fast,few,near,runs:c,ms:now()-t0};
}
root.RailRoute={makeNet,find,turn};
})(typeof window==='undefined'?globalThis:window);
