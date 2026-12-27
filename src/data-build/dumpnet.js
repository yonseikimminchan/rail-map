// 연결망에서 노선별 역간 구간과 환승역(노선별 승강장 위치)을 뽑아 소요시간 계산에 쓴다
const fs=require('fs');require('/home/claude/site/route.js');const d=JSON.parse(fs.readFileSync('/home/claude/site/data/rail.json'));const net=RailRoute.makeNet(d);
const ed=net.E.filter(e=>e.fw).map(e=>[e.tr,d.lines[e.l].id,e.a,e.b,+e.km.toFixed(3),e.fam]);
const pos={};for(const e of net.E){const s=net.SK[e.si];if(e.a>=net.N0)continue;(pos[e.a]=pos[e.a]||{})[e.tr+'|'+d.lines[e.l].id]=[s.x[e.f],s.y[e.f]]}
fs.writeFileSync('/home/claude/build/net.json',JSON.stringify({ed,pos,N0:net.N0,names:d.stations.map(s=>s.n),pn:net.E.filter(e=>e.a>=net.N0).reduce((o,e)=>(o[e.a]=net.name(e.a),o),{})}));
