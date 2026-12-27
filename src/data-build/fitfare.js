/* 역 사이 거리를 한국철도공사 광역전철 운임표(774×278칸)에 맞춰 다듬고, 그래도 한 단계 어긋나는 쌍은 x에 적는다.
   간선 열차·동해선·대경선 운임표도 함께 data/fare.json에 넣는다. 쓰는 법: node fitfare.js (mkfare.py, mktab.py 다음에) */
const fs=require('fs'),H='/home/claude/',D=H+'rail-map/data/',J=f=>JSON.parse(fs.readFileSync(f));
require(H+'rail-map/route.js');require(H+'rail-map/fare.js');
const net=RailRoute.makeNet(J(D+'rail.json'),J(D+'time.json')),fare=J(D+'fare.json'),tab=J(H+'build/tab.json');for(const k of['x','k','kd','km','s','m','c','h','e'])delete fare[k];
const F=RailFare.make(net,fare),{L,ST,N0}=net,V=N0,NN=N0+1,S=tab.sma,M=S.v,mp=S.m.map(m=>m[0]),isl=new Set(F.ax.s.slice(9));
const E=[],by=new Map(),adj=new Map(),mw=[F.at('광운대','GC'),F.at('망우','GC')];
for(const e of net.E){if(e.tr!=='m'||e.xp!=null||e.pl||e.fw!==1)continue;const k=F.KD[e.l],id=L[e.l].id;if(!'SADU'.includes(k)||id==='GC'&&mw.includes(e.a)&&mw.includes(e.b)||k==='A'&&(isl.has(e.a)||isl.has(e.b)))continue;
  const a=id==='GJ'&&e.a===F.seoul?V:e.a,b=id==='GJ'&&e.b===F.seoul?V:e.b,d=F.fk(e.l,e.a,e.b,e.km),q=F.key(a,b);let i=by.get(q);
  if(i==null){i=E.length;by.set(q,i);E.push({ls:[],a,b,d,d0:d,o:F.OUT.has(a)||F.OUT.has(b)});for(const[x,y]of[[a,b],[b,a]])(adj.get(x)||adj.set(x,[]).get(x)).push([y,i])}
  const w=E[i];w.ls.push([id,e.a,e.b]);if(d<w.d0)w.d=w.d0=d}
const up=(d,n)=>Math.max(0,Math.ceil((d-1e-6)/n)),st=(i,o)=>i<=0&&o>0?st(o,0):(i<=50?up(i-10,5):8+up(i-50,8))+up(o,4);
function sp(a){const D=new Float64Array(NN).fill(1e9),P=new Int32Array(NN).fill(-1),Q=new Int32Array(NN),done=new Uint8Array(NN),I=new Float64Array(NN),O=new Float64Array(NN);D[a]=0;const hp=[[0,a]];
  while(hp.length){let m=0;for(let q=1;q<hp.length;q++)if(hp[q][0]<hp[m][0])m=q;const[d,u]=hp[m];hp[m]=hp[hp.length-1];hp.pop();if(done[u])continue;done[u]=1;for(const[w,i]of adj.get(u)||[]){const e=E[i],n=d+e.d;if(n<D[w]-1e-9){D[w]=n;P[w]=u;Q[w]=i;I[w]=I[u]+(e.o?0:e.d);O[w]=O[u]+(e.o?e.d:0);hp.push([n,w])}}}return{P,Q,I,O}}
// 맞출 칸: 두 역이 다르고 공항철도 영종도 쪽이 아닌 것. 공항철도 운임표(서울역~청라국제도시)도 함께
const cell=new Map();for(let j=0;j<S.nc;j++)for(let i=0;i<M.length;i++)if(!isl.has(mp[i])&&mp[i]!==mp[j]){const k=mp[j]*4000+mp[i],w=(M[i][j]-1550)/100;if(cell.has(k)&&cell.get(k)!==w)throw'운임표 안에서 어긋남 '+S.r[i]+' '+S.r[j];cell.set(k,w)}
const both=[];for(const[k,w]of cell){const r=(k%4000)*4000+Math.floor(k/4000);if(cell.has(r)&&cell.get(r)!==w)both.push(k)}if(both.length)throw'오가는 값이 다름 '+both.length;
for(let i=1;i<9;i++)for(let j=0;j<i;j++){const k=F.ax.s[j]*4000+F.ax.s[i],w=(F.ax.f[i-1][j]-1550)/100,o=cell.get(k)??cell.get(F.ax.s[i]*4000+F.ax.s[j]);if(o!=null&&o!==w)console.log('공항철도 표와 광역전철 표가 다름',ST[F.ax.s[j]].n,ST[F.ax.s[i]].n,w,o);else cell.set(k,w)}
const src=new Map();for(const[k,w]of cell){const a=Math.floor(k/4000);(src.get(a)||src.set(a,[]).get(a)).push([k%4000,w])}
function pass(lr,out){let ok=0;const num=new Float64Array(E.length),cnt=new Float64Array(E.length);
  for(const[a,q]of src){const r=sp(a);for(const[t,w]of q){const I=r.I[t],O=r.O[t],u=st(I,O);let g=0;if(u===w)ok++;else{if(out)out.push([a,t,w-u]);
      if(O<1e-9){const hi=w<=0?10:w<=8?10+5*w:50+8*(w-8),lo=w<=0?0:w<=8?10+5*(w-1):50+8*(w-9);g=I>hi?hi-I-.03:lo-I+.03}else{const s=u>w?-1:1;for(;Math.abs(g)<12;g+=s*.05)if(st(I,O+g)===w)break;g=Math.abs(g)>=12?0:g+s*.03}}
    if(!lr)continue;let c=t,len=0;while(c!==a){len+=E[r.Q[c]].d;c=r.P[c]}for(c=t;c!==a;c=r.P[c]){const e=r.Q[c];num[e]+=g*E[e].d/len;cnt[e]+=g?1:.08}}}
  if(lr)E.forEach((e,i)=>{if(cnt[i])e.d=Math.max(.2,e.d+lr*num[i]/cnt[i]);e.d+=.001*(e.d0-e.d)});return ok}
let best=[0];const Z=+(process.argv[2]||260);for(let z=0;z<Z;z++){const d=E.map(e=>e.d),ok=pass(z<40?.8:z<120?.5:.25);if(z===0)console.log('다듬기 전',(ok/cell.size*100).toFixed(2)+'%');if(ok>best[0])best=[ok,d]}
E.forEach((e,i)=>e.d=Math.round(best[1][i]*100)/100);const x=[];const ok=pass(0,x);
console.log('다듬은 뒤',ok,'/',cell.size,(ok/cell.size*100).toFixed(2)+'%','가장 크게 바뀐 거리',Math.max(...E.map(e=>Math.abs(e.d-e.d0))).toFixed(2)+'km','예외',x.length);
// 거리 되써넣기
const nd=new Map();for(const e of E)for(const[l,a,b]of e.ls)nd.set(l+'|'+F.key(a,b),e.d);for(const l in fare.d){const q=fare.d[l];for(let i=0;i<q.length;i+=3){const v=nd.get(l+'|'+F.key(q[i],q[i+1]));if(v!=null)q[i+2]=Math.round(v*100)}}
const X={};for(const[a,b,v]of x){const p=Math.min(a,b),q=Math.max(a,b);((X[v]=X[v]||{})[p]=X[v][p]||new Set()).add(q)}for(const v in X)for(const a in X[v]){let p=0;X[v][a]=[...X[v][a]].sort((a,b)=>a-b).map(b=>{const g=b-p;p=b;return g})}
fare.x=X;for(const k of['k','kd','km','s','m','c','h','e']){const o={};for(const[a,b,...w]of tab[k])for(const v of w)(o[Math.min(a,b)]=o[Math.min(a,b)]||[]).push(Math.max(a,b),v/100);fare[k]=o}
fs.writeFileSync(D+'fare.json',JSON.stringify(fare));console.log('fare.json',fs.statSync(D+'fare.json').size);
