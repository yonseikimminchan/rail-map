import pickle,json,math,re,collections
import numpy as np
from bundle import *
from plan import NEWST
LINES,S=pickle.load(open('strokes.pkl','rb'))
idx={l['id']:i for i,l in enumerate(LINES)}
XY=lambda lon,lat:np.array([lon*KX,lat*KY])
# ── 레벨별 오프셋: 도시철도 기준, 국가철도→공사→계획 순으로 바깥쪽에 덧붙임
SOFT=12
# 두 벌을 만든다. 넓게(85m): 멀리서 볼 때 같은 통로의 노선을 한 묶음으로 나란히. 좁게(22m): 가까이 볼 때 정말 같은 선로를 쓰는 곳만 묶고 나머지는 제자리에
def bundle_lv(strokes,D=85,minrun=9,gap=14,key='p'):
    allp=np.vstack([s[key] for s in strokes]); tans=np.vstack([tangents(s[key]) for s in strokes])
    sid=np.concatenate([np.full(len(s['p']),i) for i,s in enumerate(strokes)]); start=np.r_[0,np.cumsum([len(s['p']) for s in strokes])]
    okey=np.array([s['order'] for s in strokes]); lvl={s['order']:s['lv'] for s in strokes}
    nbr=cKDTree(allp).query_ball_point(allp,D); comp=[{} for _ in range(len(allp))]
    for i,L in enumerate(nbr):
        k0=okey[sid[i]]
        if strokes[sid[i]].get('free'): continue   # 연결선 가지는 나란히 벌리지 않고 제 위치에
        for j in L:
            k=okey[sid[j]]
            if strokes[sid[j]].get('free'): continue
            if k==k0 or abs(tans[i]@tans[j])<0.9: continue
            d=np.hypot(*(allp[i]-allp[j]))
            if k not in comp[i] or d<comp[i][k][0]: comp[i][k]=(d,j)
    grp=[()]*len(allp)
    for si,s in enumerate(strokes):
        a,b=start[si],start[si+1]; n=b-a; act={}
        for k in set(k for i in range(a,b) for k in comp[i]):
            mk=np.array([k in comp[i] for i in range(a,b)])
            for u,v in runs(~mk):
                if v-u<gap and u>0 and v<n: mk[u:v]=True
            for u,v in runs(mk):
                if v-u<min(minrun,max(3,n//3)): mk[u:v]=False
            act[k]=mk
        for i in range(n): grp[a+i]=[k for k in act if act[k][i]]
    out=[]
    for si,s in enumerate(strokes):
        a,b=start[si],start[si+1]; n=b-a; k0=s['order']; base=allp[a:b].copy(); off=np.zeros((n,2))
        for i in range(n):
            g=grp[a+i]
            if not g: continue
            G=set(g)|{k0}
            for k in g:
                if k in comp[a+i]: G|=set(grp[comp[a+i][k][1]])
            G=sorted(G); l0=min(lvl[k] for k in G); core=[k for k in G if lvl[k]==l0]
            r=G.index(k0); c=(len(core)-1)/2; slot=r-c
            mk=G[0]; tm=tans[a+i] if mk==k0 or mk not in comp[a+i] else tans[comp[a+i][mk][1]]
            off[i]=np.array([-tm[1],tm[0]])*slot
            pts=[allp[comp[a+i][k][1]] for k in core if k!=k0 and k in comp[a+i]]
            if k0 in core: pts.append(allp[a+i])
            if pts: base[i]=np.mean(pts,axis=0)
        # 모아진 양과 벌리는 양만 천천히 바꾸고, 선 모양은 자료 그대로 둔다
        sm=lambda v,q:gaussian_filter1d(v,q,axis=0,mode='nearest'); d=base-allp[a:b]
        if s.get('soft') and key=='p': d=sm(sm(d,SOFT),SOFT/2); off=sm(sm(off,SOFT),SOFT/2)
        elif n>12: d=sm(d,3.0); off=sm(off,3.0)
        base=s['fine']+d
        out.append((base,off))
    return out
B=bundle_lv(S); TB=bundle_lv(S,D=22,minrun=5,gap=8,key='fine')
W=45.0
def rdp(Q,eps,force=()):
    n=len(Q); keep=np.zeros(n,bool); keep[[0,-1]]=True
    for f in force: keep[f]=True
    ks=list(np.where(keep)[0]); st=[(a,b) for a,b in zip(ks,ks[1:])]
    while st:
        a,b=st.pop()
        if b-a<2: continue
        v=Q[b]-Q[a]; L=v@v; w=Q[a+1:b]-Q[a]
        t=np.clip(w@v/L,0,1)[:,None] if L>0 else np.zeros((b-a-1,1))
        d=np.sqrt(((w-t*v)**2).sum(1)); j=int(d.argmax())
        if d[j]>eps: c=a+1+j; keep[c]=True; st+=[(a,c),(c,b)]
    return keep
strokes=[];ent=[]   # ent: (stroke, 이름, line, 점, 오프셋, 상태, 추정)
newst=collections.defaultdict(list)
for k,n,la,lo,why in NEWST: newst[k].append((n,XY(lo,la),why))
NOTE={}
for si,(s,(base,off),(tb,to)) in enumerate(zip(S,B,TB)):
    k=s['key']; li=idx[k]; st=LINES[li]['s']; raw=s['p']
    # 역 → 표본 인덱스(순서 유지)
    last=0; loc=[]
    for j,(n,p,ap) in enumerate(zip(s['names'],s['pts'],s['ap'])):
        d=np.hypot(*(raw-p).T)
        if j==0: i=int(d[:max(3,len(d)//3)].argmin())
        else:
            i=last+int(d[last:].argmin()) 
            # 순환선처럼 다시 지나는 곳은 가까운 쪽을 우선
            near=[q for q in range(last,len(d)) if d[q]<60]
            if near: 
                q0=near[0]; q=q0
                while q+1<len(d) and d[q+1]<=d[q]: q+=1
                i=q
        last=i; loc.append((i,n,{'o':0,'c':1,'p':2}[st],ap))
    for n,p,why in newst.get(k,[]):
        d=np.hypot(*(raw-p).T); i=int(d.argmin())
        if d[i]<900: loc.append((i,n,1,0)); NOTE[(li,n)]=why
    loc.sort(key=lambda t:t[0])
    Q=np.c_[base,off*W]; force=sorted({i for i,*_ in loc})
    k0=rdp(Q,1.5 if k=='incheonktx' else 4,force)|rdp(np.c_[tb,to*20],3,force); k1=rdp(Q,35); k2=rdp(Q,140); k3=rdp(Q,520)
    lev=np.zeros(len(Q),int); lev[k1]=1; lev[k2]=2; lev[k3]=3; keep=k0|k1|k2|k3
    ii=np.where(keep)[0]; pos={int(i):n for n,i in enumerate(ii)}
    X=np.round(base[ii,0]/KX*1e5).astype(int); Y=np.round(base[ii,1]/KY*1e5).astype(int)
    d=[];px=py=0
    for x,y in zip(X,Y): d+=[int(x-px),int(y-py)];px,py=x,y
    o=[];pr=(0,0)
    for n,i in enumerate(ii):
        c=(int(round(off[i,0]*20)),int(round(off[i,1]*20)))
        if c!=pr: o+=[n,c[0],c[1]];pr=c
    # 가까이 볼 때의 자리: 넓게 묶은 자리와의 차이를 구간별로 [시작, 개수, (경도 위도 벌림x 벌림y 변화)…]
    TX=np.round(tb[ii,0]/KX*1e5).astype(int)-X; TY=np.round(tb[ii,1]/KY*1e5).astype(int)-Y; TO=np.round((to[ii]-off[ii])*20).astype(int)
    nz=(np.abs(TX)+np.abs(TY)>3)|(np.abs(TO).sum(1)>1); h=[]
    for u,v in runs(~nz):
        if u>0 and v<len(nz) and v-u<4: nz[u:v]=True
    for u,v in runs(nz):
        h+=[int(u),int(v-u)]; q=(0,0,0,0)
        for n in range(u,v): c=(int(TX[n]),int(TY[n]),int(TO[n,0]),int(TO[n,1])); h+=[c[z]-q[z] for z in range(4)]; q=c
    strokes.append(dict(l=li,p=d,o=o,v=''.join(str(lev[i]) for i in ii),**({'h':h} if h else {})))
    for i,n,f,ap in loc: ent.append((si,pos[i],n,li,base[i],off[i],f,ap,tb[i],to[i]))
print('strokes',len(strokes),'pts',sum(len(s['v']) for s in strokes))
# ── 환승 묶음
norm=lambda n:re.sub(r'\(.*?\)','',n)
SPLIT={'부전'}
CITY={'광주','충청권','산업선'}
show=lambda n:re.sub(r'\((.*?)\)$',lambda m:'' if m[1] in CITY else m[0],n)
par=list(range(len(ent)))
def fd(a):
    while par[a]!=a: par[a]=par[par[a]]; a=par[a]
    return a
byn=collections.defaultdict(list)
for i,e in enumerate(ent): byn[norm(e[2])].append(i)
for n,L in byn.items():
    for a in L:
        for b in L:
            if a<b:
                d=np.hypot(*(ent[a][4]-ent[b][4])); lim=750 if n not in SPLIT else 150
                if ent[a][2]!=ent[b][2] and '(' in ent[a][2]+ent[b][2] and n in('신촌','판교','장흥','쌍용','양원'): continue
                if d<lim: par[fd(a)]=fd(b)
G=collections.defaultdict(list)
for i in range(len(ent)): G[fd(i)].append(i)
KTX=set('행신 서울 수서 영등포 동탄 수원 광명 평택지제 천안아산 오송 대전 김천구미 서대구 동대구 경산 경주 포항 밀양 진영 물금 울산 창원중앙 구포 창원 부산 마산 진주 용산 공주 서대전 계룡 논산 익산 김제 전주 정읍 남원 장성 곡성 광주송정 구례구 나주 순천 목포 여천 여수엑스포 부전 태화강 청량리 상봉 덕소 양평 서원주 영덕 원주 만종 울진 제천 횡성 삼척 단양 둔내 동해 풍기 평창 묵호 영주 진부 정동진 안동 강릉 의성 영천 북울산 남창 기장 신해운대 센텀 판교 부발 가남 감곡장호원 앙성온천 충주 살미 수안보온천 연풍 문경'.split())
ITX=set('서울 용산 영등포 안양 수원 오산 서정리 평택 천안 조치원 부강 신탄진 대전 옥천 이원 영동 황간 김천 구미 왜관 대구 동대구 경산 청도 상동 밀양 삼랑진 물금 구포 부산 진영 창원중앙 창원 마산 함안 진주 서대전 계룡 논산 강경 익산 김제 신태인 정읍 백양사 장성 광주송정 나주 함평 무안 몽탄 일로 목포 광주 극락강 삼례 전주 임실 오수 남원 곡성 구례구 순천 여천 여수엑스포 아산 온양온천 신창 신례원 예산 홍성 서화성 화성시청 향남 안중 인주 합덕 청량리 덕소 양평 용문 양동 서원주 원주 제천 단양 풍기 영주 안동 의성 군위 영천 아화 경주 북울산 태화강 남창 기장 신해운대 센텀 부전 하양 서경주 포항 월포 영덕 영해 고래불 후포 평해 기성 매화 울진 죽변 흥부 옥원 임원 근덕 삼척 동해 묵호 정동진 강릉 영월 민둥산 사북 고한 태백 도계 석불 북영천 추암 삼척해변 신보성'.split())
ITC=set('용산 옥수 왕십리 청량리 상봉 퇴계원 사릉 평내호평 마석 청평 가평 강촌 남춘천 춘천'.split())
RAILSET={i for i,l in enumerate(LINES) if l['t'] in('rail','hsr')}
GJ,GC,GG_,L1=idx['GJ'],idx['GC'],idx['GG'],idx['1']
stations=[];gid={};used=collections.Counter()
for root,L in G.items():
    es=[ent[i] for i in L]; names=collections.Counter()
    for e in es: names[e[2]]+=3 if e[6]==0 else 1
    n=show(names.most_common(1)[0][0]); m=[];seen=set()
    for e in sorted(es,key=lambda e:(e[6],e[3])):
        key=(e[3],round(e[4][0]/120),round(e[4][1]/120))
        if key in seen: continue
        seen.add(key); m.append([e[3],round(float(e[4][0]/KX),5),round(float(e[4][1]/KY),5),round(float(e[5][0]),2),round(float(e[5][1]),2),e[6]+(4 if e[7] else 0)]); z=[round(float((e[8][0]-e[4][0])/KX*1e5)),round(float((e[8][1]-e[4][1])/KY*1e5)),round(float(e[9][0]-e[5][0]),2),round(float(e[9][1]-e[5][1]),2)]; m[-1]+=z if abs(z[0])+abs(z[1])>3 or abs(z[2])+abs(z[3])>.05 else []
    li={e[3] for e in es if e[6]==0}; nn=norm(n); t=''
    hasr=bool(li&RAILSET) 
    if nn in KTX and (hasr or li&{GJ,GG_}) and n!='판교(서천)': t+='K'
    if nn in ITX and (hasr or L1 in li or idx.get('AX') in li): t+='I'
    if nn in ITC and li&{GJ,GC}: t+='C'
    for x in t: used[(x,nn)]+=1
    g=len(stations); [gid.__setitem__(i,g) for i in L]
    f=min(e[6] for e in es)
    c=[np.mean([q[1] for q in m if (q[5]&3)==f]),np.mean([q[2] for q in m if (q[5]&3)==f])]
    stations.append(dict(n=n,x=round(float(c[0]),5),y=round(float(c[1]),5),f=f,m=m,t=t))
for X,nm in((KTX,'K'),(ITX,'I'),(ITC,'C')):
    print(nm,'누락',[s for s in X if used[(nm,s)]==0],'중복',[s for s in X if used[(nm,s)]>1])
# ── 노선별 역 순서
segs=collections.defaultdict(list)
for si in range(len(S)):
    L=[(e[1],gid[i],e[6],e[7]) for i,e in enumerate(ent) if e[0]==si]; L.sort()
    if L: segs[S[si]['order']].append([[g,f+(4 if a else 0)] for _,g,f,a in L])   # 역 없는 가지(연결선)는 목록에 넣지 않음
    strokes[si]['s']=[[g,p] for p,g,_,_ in L]
for i,l in enumerate(LINES):
    l['st']=segs[i]; l['km']=round(sum(float(np.hypot(*np.diff(s['p'],axis=0).T).sum()) for s in S if s['order']==i and s['names'])/1000,1)
    nt={gid[j]:NOTE[(i,e[2])] for j,e in enumerate(ent) if (e[3],e[2]) in NOTE and e[3]==i}
    if nt: l['ns']=nt
# ── 열차 등급이 다니는 구간
def gi(name,line):
    for g,s in enumerate(stations):
        if norm(s['n'])==name and any(q[0]==line for q in s['m']): return g
    raise Exception((name,LINES[line]['n']))
def part(lid,a=None,b=None,seg=None):
    out=[]
    for si,s in enumerate(strokes):
        if s['l']!=idx[lid]: continue
        d={}
        for g,p in s['s']: d.setdefault(g,p)
        if a is None: out.append([si,0,len(s['v'])-1]); continue
        A,Bb=gi(a,idx[lid]),gi(b,idx[lid])
        if A in d and Bb in d: out.append([si,min(d[A],d[Bb]),max(d[A],d[Bb])])
    if not out: raise Exception((lid,a,b))
    return out
sv=[dict(id='K',n='KTX',c='#204080',d='고속열차. 2026년 9월 1일 SRT와 통합돼 수서발 열차도 KTX로 다닙니다.',r=part('HG')+part('HS')+part('HH')+part('KB','서울','대전')+part('KB','동대구','부산')+part('HN')[:1]+part('JL')+part('GJL','삼랑진','진주')+part('DHL')+part('JA')+part('GN')+part('YD','동해','강릉')+part('JBN')+part('GG','판교','부발')+part('GJ','용산','청량리')+part('GJ','행신','가좌')+part('GJ','가좌','서울')),
 dict(id='I',n='ITX-새마을·마음',c='#C30E2F',d='기존선 급행 열차.',r=part('KB')+part('HN')+part('JL')+part('JH','천안','홍성')+part('GJL','삼랑진','진주')+part('JA')+part('DHL')+part('DGL')+part('TB')+part('YD','동백산','강릉')+part('SHL')),
 dict(id='C',n='ITX-청춘',c='#1CAE4C',d='용산·청량리~춘천을 잇는 준고속 열차.',r=part('GJ','용산','청량리')+part('GC','청량리','춘천'))]
for s in strokes: s['s']=[x for y in s['s'] for x in y]
out=dict(asof='2026-12-27',lines=LINES,strokes=strokes,stations=stations,services=sv)
def cv(o):
    if isinstance(o,(np.integer,)): return int(o)
    if isinstance(o,(np.floating,)): return float(o)
    raise TypeError(type(o))
j=json.dumps(out,ensure_ascii=False,separators=(',',':'),default=cv); open('rail.json','w').write(j)
print('stations',len(stations),'op',sum(s['f']==0 for s in stations),'json',len(j.encode()))
print({k:len(json.dumps(v,ensure_ascii=False,default=cv)) for k,v in out.items()})
# 환승 묶음 점검
big=sorted(stations,key=lambda s:-len({q[0] for q in s['m']}))[:14]; print([(s['n'],[LINES[q[0]]['a'] for q in s['m']]) for s in big])
