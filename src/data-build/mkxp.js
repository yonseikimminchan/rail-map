// 급행 정차역 사이를 실제 선로 조각으로 바꿔 time.json에 넣는다. mktime.py → mkxp.py → mkxp.js 순서
const fs=require('fs');require('/home/claude/site/route.js');const P='/home/claude/site/data/';
const d=JSON.parse(fs.readFileSync(P+'rail.json')),tm=JSON.parse(fs.readFileSync(P+'time.json'));delete tm.xp;const net=RailRoute.makeNet(d,tm);
const base=n=>n.replace(/\(.*?\)/g,'').trim(),src=JSON.parse(fs.readFileSync('/home/claude/build/xp_src.json')),out=[];
for(const x of src){const li=net.id(x.l),adj=new Map();for(const e of net.E)if(e.tr==='m'&&e.l===li&&!e.ban)(adj.get(e.a)||adj.set(e.a,[]).get(e.a)).push(e);
  const find=n=>{const c=[...adj.keys()].filter(g=>g<net.N0&&base(d.stations[g].n)===n);if(c.length!==1)throw Error(x.n+' '+n+' '+c.length);return c[0]};
  const st=x.st.map(find),set=new Set(st),hop=[],sk=[];
  for(let j=0;j<st.length-1;j++){const D=new Map([[st[j],[0,null]]]),Q=[st[j]];
    while(Q.length){Q.sort((a,b)=>D.get(a)[0]-D.get(b)[0]);const a=Q.shift();if(a===st[j+1])break;for(const e of adj.get(a)||[]){const c=D.get(a)[0]+e.km;if(!D.has(e.b)||D.get(e.b)[0]>c){D.set(e.b,[c,e]);Q.push(e.b)}}}
    const p=[];for(let g=st[j+1];g!==st[j];){const e=D.get(g)[1];p.push(e);g=e.a}p.reverse();
    const pc=[];for(const e of p){const z=pc[pc.length-1];if(z&&z[0]===e.si&&z[2]===e.f)z[2]=e.t;else pc.push([e.si,e.f,e.t])}
    const through=p.slice(0,-1).filter(e=>set.has(e.b));if(through.length)throw Error('다른 급행역을 지남 '+x.st[j]);
    // 건너뛰는 역이 없으면 일반열차 시간보다 빠르게 치지 않는다
    const loc=p.reduce((q,e)=>q+e.sec,0),sec=p.length>1?x.t[j]:x.id==='i'?Math.max(x.t[j],loc):loc;
    hop.push([Math.round(sec),+p.reduce((s,e)=>s+e.km,0).toFixed(3),pc]);sk.push(p.length-1)}
  const a=sk.findIndex(v=>v>0),b=sk.length-1-[...sk].reverse().findIndex(v=>v>0);   // 역을 건너뛰는 구간
  const km=hop.reduce((s,h)=>s+h[1],0),t=hop.reduce((s,h)=>s+h[0],0);
  console.log(x.n,st.length,'역',km.toFixed(1)+'km',(t/60).toFixed(1)+'분','표정',(km/t*3600).toFixed(1),'건너뛰는 구간',x.st[a],'~',x.st[b+1],'지나치는 역',sk.reduce((s,v)=>s+v,0));
  out.push({id:x.id,l:x.l,n:x.n,a:x.a,c:x.cnt['평일'],h:x.cnt['휴일'],off:x.off,st,hop,sk:[a,b+1]})}
tm.xp=out;fs.writeFileSync(P+'time.json',JSON.stringify(tm));console.log(fs.statSync(P+'time.json').size);
