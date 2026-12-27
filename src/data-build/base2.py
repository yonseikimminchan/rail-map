import json,math,pickle,re
from shapely.geometry import box,shape,Polygon,MultiPolygon,LineString
from shapely.ops import unary_union,linemerge
import shapely, numpy as np
KX=111320*math.cos(math.radians(36.8));KY=110950
def S(p): return shapely.transform(p,lambda a:a*[KX,KY])
F=pickle.load(open('muni.pkl','rb'))
# 시군구를 공유 경계 그대로 단순화(coverage simplify)
geo=[S(g) for _,_,g in F]
geo=[shapely.set_precision(g,1.0) for g in geo]
geo=[MultiPolygon([p for p in (g.geoms if hasattr(g,'geoms') else [g]) if p.geom_type=='Polygon' and p.area>60000] ) if g.geom_type!='Polygon' else g for g in geo]
simp=shapely.coverage_simplify(np.array(geo,dtype=object),220)
land=unary_union(simp)
def coords(g):
    n=0
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        n+=len(p.exterior.coords)+sum(len(r.coords) for r in p.interiors)
    return n
print('land pts',coords(land), 'polys',len(land.geoms))
codes=[c for _,c,_ in F]
def lines_between(key):
    groups={}
    for c,g in zip(codes,simp): groups.setdefault(key(c),[]).append(g)
    return {k:unary_union(v) for k,v in groups.items()}
prov=lines_between(lambda c:c[:2])
def inner(polys):
    bl=[p.boundary for p in polys]
    acc=[];
    from shapely.strtree import STRtree
    t=STRtree(bl)
    for i,b in enumerate(bl):
        for j in t.query(b):
            if j>i:
                x=b.intersection(bl[j])
                if x.length>0: acc+= [l for l in (x.geoms if hasattr(x,'geoms') else [x]) if l.geom_type=='LineString']
    m=linemerge(acc); return list(m.geoms) if hasattr(m,'geoms') else [m]
pl=inner(list(prov.values())); al=inner(list(simp))
print('prov lines',len(pl),sum(len(l.coords) for l in pl),'sgg lines',len(al),sum(len(l.coords) for l in al))
# 물
W=pickle.load(open('water.pkl','rb')); cap=S(box(126.35,36.95,127.75,38.05)); landb=land.buffer(300)
out=[]
for p in W:
    inc=p.representative_point().within(cap)
    if p.area<(80000 if inc else 350000): continue
    q=p.simplify(22 if inc else 70)
    q=shapely.make_valid(q)
    for r in (q.geoms if hasattr(q,'geoms') else [q]):
        if r.geom_type!='Polygon' or r.area<50000: continue
        r=Polygon(r.exterior,[i for i in r.interiors if Polygon(i).area>(30000 if inc else 200000)])
        out.append(r)
print('water',len(out),sum(coords(p) for p in out))
# 이웃 땅
import subprocess
topo=json.load(open('/home/claude/src/npm/package/countries-10m.json'))
sc,tl=topo['transform']['scale'],topo['transform']['translate']
arcs=[]
for a in topo['arcs']:
    x=y=0;L=[]
    for d in a: x+=d[0];y+=d[1];L.append((x*sc[0]+tl[0],y*sc[1]+tl[1]))
    arcs.append(L)
def ring(ix):
    r=[]
    for i in ix:
        a=arcs[i] if i>=0 else arcs[~i][::-1]
        r+=a[1:] if r else a
    return r
bb=box(122.5,32.0,133.5,41.5); nb=[]
for g in topo['objects']['countries']['geometries']:
    if g['properties']['name'] in('North Korea','Japan','China','Russia'):
        polys=g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]
        for p in polys:
            q=Polygon(ring(p[0]),[ring(h) for h in p[1:]]).buffer(0).intersection(bb)
            if not q.is_empty: nb+= list(q.geoms) if hasattr(q,'geoms') else [q]
nbu=unary_union([S(p) for p in nb]).difference(land.buffer(400)).simplify(300)
nbp=[p for p in (nbu.geoms if hasattr(nbu,'geoms') else [nbu]) if p.area>1e6]
print('nb',len(nbp),sum(coords(p) for p in nbp))
def enc(cs):
    # 1e-4도(약 10m) 정수 델타 → 바탕은 1e-4, 충분
    r=[];px=py=0
    for x,y in cs:
        a=round(x/KX*2e4);b=round(y/KY*2e4)
        if r and a==px and b==py: continue
        r+=[a-px,b-py];px,py=a,b
    return r
def epoly(p): return [enc(p.exterior.coords)]+[enc(r.coords) for r in p.interiors]
lab=[]
for (n,c,_),g in zip(F,simp):
    q=max(g.geoms,key=lambda p:p.area) if hasattr(g,'geoms') else g
    z=shapely.maximum_inscribed_circle(q,200); cx,cy=z.coords[0]
    lab.append([n,c,round(cx/KX,4),round(cy/KY,4),round(q.area/1e6)])
J=dict(q=2e4,land=[epoly(p) for p in land.geoms],nb=[epoly(p) for p in nbp],water=[epoly(p) for p in out],prov=[enc(l.coords) for l in pl],sgg=[enc(l.coords) for l in al],lab=lab)
s=json.dumps(J,ensure_ascii=False,separators=(',',':')); open('base.json','w').write(s); print(len(s)); print({k:len(json.dumps(v,ensure_ascii=False,separators=(',',':'))) for k,v in J.items()})
