"""시군구 경계선과 이름표를 2026년 7월 개편에 맞춰 다시 만든다 → base.json의 prov·sgg·lab만 바꾼다
 - 구역을 눌렀을 때 칠할 면(gu·ext)도 함께 만든다
 - 일반구(수원시 장안구 등)는 시 하나로 합친다. 인천 중구·동구·서구는 제물포구·영종구·서해구·검단구로, 군위군은 대구로, 광주와 전남은 한 광역으로
 - 이름표 자리는 구역 안에 들어가는 가장 큰 원의 가운데"""
import json,math,pickle,re,sys
import shapely, numpy as np
from shapely.geometry import shape,MultiPolygon
from shapely.ops import unary_union,linemerge
from shapely.strtree import STRtree
KX=111320*math.cos(math.radians(36.8));KY=110950
S=lambda p:shapely.transform(p,lambda a:a*[KX,KY])
F=pickle.load(open('muni.pkl','rb'))
geo=[shapely.set_precision(S(g),1.0) for _,_,g in F]
geo=[MultiPolygon([p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>60000]) if g.geom_type!='Polygon' else g for g in geo]
simp=shapely.coverage_simplify(np.array(geo,dtype=object),60)
sub=json.load(open('/home/claude/src/skmaps/kostat/2018/json/skorea-submunicipalities-2018-geo.json'))['features']
def dong(code,pat): 
    q=[f for f in sub if f['properties']['code'].startswith(code) and re.search(pat,f['properties']['name'])]; print(code,[f['properties']['name'] for f in q],'/ 나머지',[f['properties']['name'] for f in sub if f['properties']['code'].startswith(code) and f not in q]); return S(shapely.make_valid(unary_union([shape(f['geometry']) for f in q]))).simplify(120)
poly=lambda g:MultiPolygon([p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>60000])
M={}   # 이름 → (광역, [도형])
def add(n,pv,g): M.setdefault((pv,n),[]).append(g)
yj=dong('23010','영종|운서|용유'); gd=dong('23080','검단|불로|원당|당하|오류|마전|아라')
for (n,c,_),g in zip(F,simp):
    pv=c[:2]; pv='22' if n=='군위군' else '36' if pv=='24' else pv
    if c=='23030': n='미추홀구'
    if c=='23020': n='제물포구'
    if c=='23010': a=poly(g.intersection(yj.buffer(150))); add('영종구',pv,a); add('제물포구',pv,poly(g.difference(a))); continue
    if c=='23080': b=g.difference(gd).buffer(-160).buffer(160).intersection(g); b=max(shapely.get_parts(b),key=lambda p:p.area); add('검단구',pv,poly(g.difference(b))); add('서해구',pv,b); continue   # 두 자료의 바깥 선이 달라 생기는 얇은 조각은 검단구에 붙인다
    m=re.match(r'^(.+시)(.+구)$',n); add(m[1] if m else n,pv+('g' if c[:2]=='24' else ''),g)
A=[(k[1],k[0][:2],unary_union(v)) for k,v in M.items()]; print('시·군·구',len(A))
# 구역 면: 경계선을 갈림점마다 끊어 두고(prov·sgg), 구역마다 그 선의 번호를 차례로 적는다(gu). 바다 쪽은 1.5km 넓힌 선(ext)으로 막고 화면에서 땅으로 오려 낸다
J=json.load(open('../rail-map/data/base.json'))
land=[shapely.make_valid(S(shapely.Polygon(*(lambda r:(r[0],r[1:]))([np.cumsum(np.array(x).reshape(-1,2),axis=0)/2e4 for x in p])))) for p in J['land']]
NL=lambda gs:(lambda m:list(m.geoms) if hasattr(m,'geoms') else [m])(linemerge(shapely.union_all(gs,grid_size=1.0)))
faces=[f for f in shapely.get_parts(shapely.polygonize([shapely.union_all([g.boundary for _,_,g in A],grid_size=1.0)]))]
T=STRtree([g for _,_,g in A]); own={}
for f in faces:
    c=[(f.intersection(A[i][2]).area,i) for i in T.query(f)]; c=max(c,default=(0,-1))
    if c[0]>f.area*.3: own.setdefault(c[1],[]).append(f)
own0={i:shapely.union_all(v,grid_size=1.0) for i,v in own.items()}; mine_=[f for v in own.values() for f in v]
for f in faces:   # 자료 사이의 빈틈은 맞닿은 구역에 붙인다
    if f.area<1e5 and not any(f is x for x in mine_):   # 큰 빈틈은 시화호 같은 갇힌 물
        c=max(((f.boundary.intersection(own0[i].boundary).length,i) for i in own0),default=(0,-1)); print('빈틈',round(f.area),A[c[1]][0]); own[c[1]].append(f)
assert len(own)==len(A); A=[(n,pv,shapely.union_all(own[i],grid_size=1.0)) for i,(n,pv,_) in enumerate(A)]
T=STRtree([g for _,_,g in A]); ALL=shapely.union_all([g for _,_,g in A],grid_size=1.0)
at=lambda p:next((int(i) for i in T.query(p) if A[i][2].covers(p)),-1)
arcs=[];side=[]
for l in NL([g.boundary for _,_,g in A]):
    q=l.interpolate(l.length/2); a=l.interpolate(max(0,l.length/2-1)); b=l.interpolate(min(l.length,l.length/2+1)); dx,dy=b.x-a.x,b.y-a.y; d=math.hypot(dx,dy) or 1
    L_,R_=(at(shapely.Point(q.x+e*-dy/d*4,q.y+e*dx/d*4)) for e in(1,-1))
    if L_>=0 and R_>=0 and L_!=R_: arcs.append(l); side.append((L_,R_))
isl={}
for p in land:
    if p.distance(ALL)>1400: isl.setdefault(int(T.nearest(p)),[]).append(p)
print('떨어진 섬',sum(map(len,isl.values())),{A[i][0]:len(v) for i,v in isl.items()})
pi=[i for i,(a,b) in enumerate(side) if A[a][1]!=A[b][1]]; si=[i for i in range(len(arcs)) if i not in set(pi)]
order=pi+si; pos={o:i for i,o in enumerate(order)}; pl=[arcs[i] for i in pi]; al=[arcs[i] for i in si]; ext=[];gu=[]
for i,(n,pv,g) in enumerate(A):
    mine=[k for k,s2 in enumerate(side) if i in s2]; near=[A[j][2] for j in T.query(g.buffer(1600)) if j!=i]; oth=shapely.union_all(near,grid_size=1.0) if near else shapely.Polygon()
    out=shapely.union_all([g.buffer(1500,quad_segs=2)]+[p.buffer(700,quad_segs=1) for p in isl.get(i,[])],grid_size=1.0); E=shapely.difference(out,oth,grid_size=1.0); E=shapely.union_all([E,g],grid_size=1.0)
    E=[p for p in shapely.get_parts(E) if p.area>3000]; bd=shapely.union_all([p.boundary for p in E],grid_size=1.0)
    rest=shapely.difference(bd,shapely.union_all([arcs[k].buffer(1.6) for k in mine]) if mine else shapely.Polygon()); rest=[l for l in ((lambda m:list(m.geoms) if hasattr(m,'geoms') else [m])(linemerge(rest)) if rest.geom_type!='LineString' else [rest]) if l.length>12]
    pc=[(pos[k],np.array(arcs[k].coords)) for k in mine]+[(None,np.array(l.simplify(60).coords)) for l in rest]; rings=[]
    while pc:
        k,c=pc.pop(); ring=[[k,c,0]]; st,en=c[0],c[-1]
        while math.dist(st,en)>9 or (len(ring)==1 and k is None and len(c)<4):
            b=min(((min(math.dist(en,q[0]),math.dist(en,q[-1])),t) for t,(_,q) in enumerate(pc)),default=(9e9,0))
            if b[0]>40: print('안 닫힘',n,round(math.dist(st,en)),b); break
            k2,q=pc.pop(b[1]); rv=math.dist(en,q[-1])<math.dist(en,q[0]); ring.append([k2,q,rv]); en=q[0] if rv else q[-1]
        rings.append(ring)
    rings=[r for r in rings if sum(len(c) for _,c,_ in r)>=4]
    r2=[]
    for ring in rings:
        o=[]
        for k,c,rv in ring:
            if k is None: ext.append(c); k=len(order)+len(ext)-1
            o.append(-k-1 if rv else k)
        r2.append(o)
    gu.append(r2)
    # 되돌려 맞는지 확인
    P=shapely.Polygon()
    for ring in rings: P=P.symmetric_difference(shapely.make_valid(shapely.Polygon(np.concatenate([c[::-1] if rv else c for _,c,rv in ring]))))
    miss=g.difference(P).area/g.area; over=P.intersection(oth).area/g.area
    if miss>.004 or over>.004: print('확인',n,'빠짐 %.3f 넘침 %.3f'%(miss,over))
def enc(cs):
    r=[];px=py=0
    for x,y in cs:
        a=round(x/KX*2e4);b=round(y/KY*2e4)
        if r and a==px and b==py: continue
        r+=[a-px,b-py];px,py=a,b
    return r
lab=[]
so=sorted(range(len(A)),key=lambda i:-A[i][2].area)
for n,pv,g in(A[i] for i in so):
    q=max(g.geoms,key=lambda p:p.area) if hasattr(g,'geoms') else g; z=shapely.maximum_inscribed_circle(q,100); x,y=z.coords[0]
    lab.append([n,round(x/KX,4),round(y/KY,4),round(z.length/100)/10])
print('선',len(J['prov']),'→',len(pl),'|',len(J['sgg']),'→',len(al))
J['prov']=[enc(l.coords) for l in pl]; J['sgg']=[enc(l.coords) for l in al]; J['ext']=[enc(c) for c in ext]; J['gu']=[gu[i] for i in so]; J['lab']=lab
s=json.dumps(J,ensure_ascii=False,separators=(',',':')); open('base.json','w').write(s); print(len(s),'면',len(gu),'바다 쪽 선',len(ext)); print([l for l in lab if l[0] in('고양시','용인시','강남구','동작구','영동군','검단구','서해구','영종구','제물포구','미추홀구','군위군','울릉군','옹진군','신안군')])
