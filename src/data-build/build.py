import json,pickle,math,re,sys
import numpy as np
from bundle import *
from seqs import METRO,RAIL
from plan import PLAN,NEWST
import omap
m=pickle.load(open('metro.pkl','rb')); r=pickle.load(open('rail.pkl','rb'))
XY=lambda c:(c[0]*KX,c[1]*KY)
for v in m.values():
    for q in v: q['names']=[{'대구역':'대구','동대구역':'동대구','대전역':'대전'}.get(n,n) for n in q['names']]
def P(ll): return np.array(ll,float)*[KX,KY]
def LL(p): return [(float(a/KX),float(b/KY)) for a,b in p]
# ── GTX-A: 운정중앙~서울역, 수서~동탄 두 구간으로 나뉘어 운행 중(2026.12 기준)
ga=m['GA']; A,B=ga
def catmull(pts,n=14,alpha=.5):
    q=np.array(pts,float)
    if len(q)<3: return q
    q=np.vstack([2*q[0]-q[1],q,2*q[-1]-q[-2]]); out=[]
    for i in range(1,len(q)-2):
        p0,p1,p2,p3=q[i-1:i+3]; t0=0;t1=t0+max(1,np.hypot(*(p1-p0)))**alpha;t2=t1+max(1,np.hypot(*(p2-p1)))**alpha;t3=t2+max(1,np.hypot(*(p3-p2)))**alpha
        t=np.linspace(t1,t2,n,endpoint=False)[:,None]
        a1=(t1-t)/(t1-t0)*p0+(t-t0)/(t1-t0)*p1;a2=(t2-t)/(t2-t1)*p1+(t-t1)/(t2-t1)*p2;a3=(t3-t)/(t3-t2)*p2+(t-t2)/(t3-t2)*p3
        b1=(t2-t)/(t2-t0)*a1+(t-t0)/(t2-t0)*a2;b2=(t3-t)/(t3-t1)*a2+(t-t1)/(t3-t1)*a3
        out.append((t2-t)/(t2-t1)*b1+(t-t1)/(t2-t1)*b2)
    return np.vstack(out+[q[-2:-1]])
# 서울역~수서는 아직 개통 전이라 운행 노선에서 떼어 두고, 공사 중 노선(gtxalink)으로 따로 그린다
# ── 기존역 색인
norm=lambda n:re.sub(r'\(.*?\)','',n)
ST=[]
for D,rail in((m,0),(r,1)):
    for k,v in D.items():
        for s in v:
            for n,c in zip(s['names'],s['st']): ST.append((n,k,rail,c))
def find(name,near=None,maxd=None):
    c=[s for s in ST if s[0]==name] or [s for s in ST if norm(s[0])==name]
    if not c: return None
    c.sort(key=lambda s:(math.dist(XY(s[3]),near) if near is not None else 0)+s[2]*150)
    return c[0]
def stroke_near(key,a,b):
    best=None
    for s in (m.get(key) or r.get(key)):
        p=P(s['path']); da=np.hypot(*(p-a).T); db=np.hypot(*(p-b).T); v=da.min()+db.min()
        if best is None or v<best[0]: best=(v,p,int(da.argmin()),int(db.argmin()))
    _,p,i,j=best; q=p[i:j+1] if i<=j else p[j:i+1][::-1]
    return q
APPROX=[];LOG=[]
def parse(tokstr,lid):
    toks=[t for t in re.findall(r'\S+',tokstr) if t!='!']; items=[];prev=None;pend=None
    # 1차: 좌표 해석(가까운 역 기준을 위해 확정 좌표를 먼저 모음)
    fixed=[]
    for t in toks:
        mm=re.match(r'^(.*?)([:~])([\d.]+),([\d.]+)$',t)
        if mm and not t.startswith('H:'): fixed.append((float(mm[4])*KX,float(mm[3])*KY))
    single=[]
    for t in toks:
        if ':' in t or '~' in t or '%' in t or t[0]=='@' or t.startswith('T:'): continue
        c={tuple(np.round(XY(s[3]),-4)) for s in ST if s[0]==t or norm(s[0])==t}
        if len(c)==1: single.append(np.array(list(c)[0],float))
    ref=np.mean(fixed+single,axis=0) if fixed or single else None
    out=[]
    for t in toks:
        if t.startswith('T:') or t.startswith('@'): pend=t[2:] if t[0]=='T' else t; continue
        mq=re.match(r'^(.*?)%([cn])([\d.]+),([\d.]+)$',t)
        if mq:
            M=omap.get(mq[2]); p=M.to([[float(mq[3])*M.k,float(mq[4])*M.k]])[0]; q,dd=M.snap(p,'rb')
            if dd<2500: p=q
            out.append((mq[1],p,pend,1)); pend=None; prev=p; continue
        mm=re.match(r'^(.*?)([:~])([\d.]+),([\d.]+)$',t)
        if t.startswith('H:'):
            c=np.array([float(mm[4])*KX,float(mm[3])*KY]); hp=P(r['HG'][0]['path']); p=hp[np.hypot(*(hp-c).T).argmin()]; out.append(('',p,pend,0)); pend=None; prev=p; continue
        if mm:
            p=np.array([float(mm[4])*KX,float(mm[3])*KY]); nm=mm[1]; ap=1 if mm[2]=='~' and nm else 0
            if ap and pend and pend[0]=='@':
                q,dd=omap.get(pend[1]).snap(p,pend[2:])
                if dd<4000: p=q
                else: print('   맵과 멂',lid,nm,round(dd))
        else:
            near=prev if prev is not None else ref
            f=find(t,near)
            if f is None: print('!! 역 없음',lid,t); continue
            p=np.array(XY(f[3])); nm=t; ap=0
            if prev is not None and np.hypot(*(p-prev))>45000 and pend is None and lid not in('nambu','dalbit','chuncheonsokcho','honam2','gangneungjejin'): print('?? 멀다',lid,t,f[1],round(np.hypot(*(p-prev))/1000))
        out.append((nm,p,pend,ap)); pend=None; prev=p
    # 선형
    path=[];cur=[out[0][1]]
    def flush():
        nonlocal path,cur
        if len(cur)>1:
            q=catmull(cur); path=list(path)+list(q if not len(path) else q[1:])
        cur=[]
    for a,b in zip(out,out[1:]):
        if b[2]:
            flush()
            if b[2][0]=='@':
                q,on,d1,d2=omap.get(b[2][1]).route(a[1],b[1],b[2][2:]); LOG.append((lid,a[0],b[0],round(on,2),round(d1),round(d2),round(np.hypot(*np.diff(q,axis=0).T).sum()/1000,1),round(np.hypot(*(b[1]-a[1]))/1000,1)))
            else: q=stroke_near(b[2],a[1],b[1])
            path=list(path)+list(q); cur=[b[1]] if False else [q[-1]]
        else: cur.append(b[1])
    flush()
    return dict(names=[o[0] for o in out if o[0]],pts=[o[1] for o in out if o[0]],ap=[o[3] for o in out if o[0]],p=np.array(path))
LINES=[];S=[]
GM=dict(B1=['부산'],B2=['부산'],B3=['부산'],B4=['부산'],BG=['부산'],DH=['부산','울산'],D1=['대구'],D2=['대구'],D3=['대구'],DG=['대구'],DJ1=['대전'],KJ1=['광주'])
RC={'고속선':'#1B4FA0','일반선':'#8A5A3C'}
for k,(nm,ab,c,g,ids,segs) in METRO.items():
    LINES.append(dict(id=k,n=nm,a=ab,c=c,g=GM.get(k,['수도권']),t='metro',s='o'))
for k,(nm,ty,ids,segs) in RAIL.items(): LINES.append(dict(id=k,n=nm,a=nm,c=RC[ty],g=['국가철도'],t='hsr' if ty=='고속선' else 'rail',s='o'))
for p in PLAN: LINES.append(dict(id=p[0],n=p[1],a=p[7],c='',g=p[3],t='plan',s=p[2],d=p[4],note=p[5],sec=p[8],**({'u':1} if p[9] else {})))
import colors; colors.apply(LINES)
idx={l['id']:i for i,l in enumerate(LINES)}
for l in LINES:
    k=l['id']; o=idx[k]
    if l['t']!='plan':
        for i,s in enumerate((m if k in m else r)[k]):
            S.append(dict(key=k,order=o,lv=0 if l['t']=='metro' else 1,p=resample(s['path']),names=s['names'],pts=[np.array(XY(c)) for c in s['st']],ap=[0]*len(s['names'])))
    else:
        for t in [p for p in PLAN if p[0]==k][0][6]:
            q=parse(t,k); S.append(dict(key=k,order=o,lv=2 if l['s']=='c' else 3,p=resample(LL(q['p'])),names=q['names'],pts=q['pts'],ap=q['ap'],free=t[0]=='!',soft=k in('susaekgm','gtxb')))
print('strokes',len(S))
for x in LOG:
    if x[3]<.72 or x[4]>1500 or x[5]>1500 or x[6]>x[7]*1.5+1.5: print('확인',x)
pickle.dump((LINES,S),open('strokes.pkl','wb'))
