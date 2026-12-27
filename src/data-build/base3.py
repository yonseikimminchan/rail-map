"""시군구 경계선과 이름표를 2026년 7월 개편에 맞춰 다시 만든다 → base.json의 prov·sgg·lab만 바꾼다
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
simp=shapely.coverage_simplify(np.array(geo,dtype=object),220)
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
    if c=='23080': a=poly(g.intersection(gd)); add('검단구',pv,a); add('서해구',pv,poly(g.difference(a))); continue
    m=re.match(r'^(.+시)(.+구)$',n); add(m[1] if m else n,pv+('g' if c[:2]=='24' else ''),g)
A=[(k[1],k[0][:2],unary_union(v)) for k,v in M.items()]; print('시·군·구',len(A))
def inner(polys):
    bl=[p.boundary for p in polys]; acc=[]; t=STRtree(bl)
    for i,b in enumerate(bl):
        for j in t.query(b):
            if j>i:
                x=b.intersection(bl[j]); 
                if x.length>0: acc+=[l for l in (x.geoms if hasattr(x,'geoms') else [x]) if l.geom_type=='LineString']
    m=linemerge(acc); return list(m.geoms) if hasattr(m,'geoms') else [m]
G={}
for n,pv,g in A: G.setdefault(pv,[]).append(g)
pl=inner([unary_union(v) for v in G.values()]); al=inner([g for _,_,g in A])
def enc(cs):
    r=[];px=py=0
    for x,y in cs:
        a=round(x/KX*2e4);b=round(y/KY*2e4)
        if r and a==px and b==py: continue
        r+=[a-px,b-py];px,py=a,b
    return r
lab=[]
for n,pv,g in sorted(A,key=lambda a:-a[2].area):
    q=max(g.geoms,key=lambda p:p.area) if hasattr(g,'geoms') else g; z=shapely.maximum_inscribed_circle(q,100); x,y=z.coords[0]
    lab.append([n,round(x/KX,4),round(y/KY,4),round(z.length/100)/10])
J=json.load(open('../rail-map/data/base.json')); print('선',len(J['prov']),'→',len(pl),'|',len(J['sgg']),'→',len(al))
J['prov']=[enc(l.coords) for l in pl]; J['sgg']=[enc(l.coords) for l in al]; J['lab']=lab
s=json.dumps(J,ensure_ascii=False,separators=(',',':')); open('base.json','w').write(s); print(len(s)); print([l for l in lab if l[0] in('고양시','용인시','강남구','동작구','영동군','검단구','서해구','영종구','제물포구','미추홀구','군위군','울릉군','옹진군','신안군')])
