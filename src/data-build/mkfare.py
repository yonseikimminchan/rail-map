"""요금 계산용 자료 만들기 → data/fare.json
 d  : 도시철도·광역전철 역 사이 거리(0.1km 단위). 공개된 역간거리표에서 가져오고, 두 자료가 어긋나면 지도에서 잰 값에 가까운 쪽을 쓴다
 k  : KTX 일반실 운임(한국철도공사 KTX 운임표 2026. 9. 1. 기준)
 kr : 운임표에 없는 구간을 어림할 때 쓰는 km당 값(운임표로 맞춘 값)
 ax : 공항철도 일반열차 역간 운임(공항철도, 어른 교통카드)"""
import json,re,glob,collections,os
H=os.path.expanduser('~/'); N=json.load(open(H+'build/net.json')); nm=N['names']; N0=N['N0']
rail=json.load(open(H+'rail-map/data/rail.json')); L={l['id']:l for l in rail['lines']}
norm=lambda n: re.sub(r'\(.*?\)|역$|[\s·.]','',n)
AL={'당고개':'불암산','이수':'총신대입구'}
g=collections.OrderedDict()
for r in json.load(open(H+'woomchi/onjourney/data/지하철_통합_역간거리.json'))['DATA']: g.setdefault(r['sbwy_rout_ln'],[]).append((r['sbwy_stns_nm'],r['dist_km']))
M={'1':'1','2':'2','3':'3','4':'4','5':'5','6':'6','7':'7','8':'8','9':'9','1001_경부':'1','1001_경인':'1','1001_경원':'1','1063':'GJ','1003_일산':'3','1004_과천안산':'4','1075':'SB','1067':'GC','1081':'GG','1093':'SH','신분당선':'SBD','공항철도':'AX','우이신설선':'UI','에버라인':'EV','의정부경전철':'UJ','인천1호선':'I1','인천2호선':'I2','부산1호선':'B1','부산2호선':'B2','부산3호선':'B3','부산4호선':'B4','대구1호선':'D1','대구2호선':'D2','대구3호선':'D3','대전1호선':'DJ1','광주1호선':'KJ1'}
A=collections.defaultdict(lambda:collections.defaultdict(list))
def put(l,seq):
    for (a,_),(b,k) in zip(seq,seq[1:]):
        k=float(k or 0)
        if k>0: A[l][tuple(sorted((norm(AL.get(norm(a),a)),norm(AL.get(norm(b),b)))))].append(k)
for k,l in M.items(): put(l,g[k])
F={'1호선':'1','2호선':'2','3호선':'3','4호선':'4','5호선':'5','6호선':'6','7호선':'7','8호선':'8','9호선':'9','경강선':'GG','경의중앙선':'GJ','경춘선':'GC','공항철도':'AX','수인분당선':'SB','신림선':'SL','신분당선':'SBD','에버라인':'EV','우의신설선':'UI','의정부경전철':'UJ','인천1호선':'I1','인천2호선':'I2'}
for f in glob.glob(H+'fresh-route/freshroute_be/SubwayData/Json/*.json'):
    n=f.split('/')[-1].split(' ')[0]
    if n in F:
        j=json.load(open(f)); a=j if isinstance(j,list) else next(iter(j.values())); put(F[n],[(x['name'],x['distance']) for x in a])
# 공항철도·신분당선은 앞 자료가 한 칸씩 밀려 있어 뒤 자료만 쓴다(공항철도 서울~청라국제도시 37.3km로 확인)
for l,f in(('AX','공항철도'),('SBD','신분당선')):
    A[l].clear(); j=json.load(open(glob.glob(H+f'fresh-route/freshroute_be/SubwayData/Json/{f} *.json')[0])); a=j if isinstance(j,list) else next(iter(j.values())); put(l,[(x['name'],x['distance']) for x in a])
# 경춘선은 한국철도공사 철도운행거리(용산 기점)로 바로잡는다
FX=json.load(open(H+'src/fare/ktx2026.json')); gc=sorted(FX['lines'][0]['km'].items(),key=lambda v:v[1])
for (a,x),(b,y) in zip(gc,gc[1:]): A['GC'][tuple(sorted((a,b)))]=[round(y-x,1)]
ed=collections.defaultdict(list)
for tr,l,a,b,km,f in N['ed']:
    if tr=='m' and L[l]['s']=='o': ed[l].append((a,b,km))
TOTAL={'DH':65.7}   # 노선 전체 거리만 알려진 곳
out={}; tot=used=0; rep=[]
for l,es in ed.items():
    r=[]; ks=[]
    for a,b,km in es:
        c=[x for x in A[l].get(tuple(sorted((norm(nm[a]),norm(nm[b])))),[]) if l in('AX','SBD') or abs(x-km)<=max(.25,km*.09)]
        r.append(min(c,key=lambda x:abs(x-km)) if c else None)
    ka=sum(x for x in r if x); kb=sum(e[2] for e,x in zip(es,r) if x); sc=ka/kb if kb>5 else 1.008
    if l in TOTAL: sc=TOTAL[l]/sum(e[2] for e in es)
    v=[]
    for (a,b,km),x in zip(es,r):
        tot+=1; used+=x is not None; v+= [a,b,round((x if x is not None else km*sc)*100)]
    out[l]=v; rep.append('%s %d/%d %.1f(지도 %.1f)'%(l,sum(x is not None for x in r),len(r),sum(v[2::3])/100,sum(e[2] for e in es)))
print('공식 거리',used,'/',tot); print(' · '.join(rep))
ix=lambda n,l=None: next((i for i,x in enumerate(nm[:N0]) if x==n and (l is None or 'K' in rail['stations'][i]['t'])),None)
K=collections.defaultdict(set); miss=set()
for a,b,w,_ in FX['rows']:
    p,q=[ix(x,1) if ix(x,1) is not None else ix(x) for x in(a,b)]
    if p is None or q is None: miss|={x for x,y in((a,p),(b,q)) if y is None}; continue
    K[tuple(sorted((p,q)))].add(w)
s=ix('서울',1); KE={}   # 강릉선은 2026년 9월 이후 운임을 확인하지 못해 '약'으로 보여 준다
for n,w in FX['gn'].items():
    i=ix(n,1)
    if i is None: miss.add(n)
    else: KE[tuple(sorted((s,i)))]=w
print('KTX 쌍',len(K),'못 찾은 역',miss)
AX=['서울','공덕','홍대입구','디지털미디어시티','마곡나루','김포공항','계양','검암','청라국제도시','영종','운서','공항화물청사','인천공항1터미널','인천공항2터미널']
AT='''1550
1550 1550
1550 1550 1550
1750 1650 1650 1550
1750 1750 1650 1650 1550
1950 1850 1850 1750 1550 1550
2050 1950 1950 1850 1650 1650 1550
2150 2050 2050 1950 1750 1750 1650 1550
3350 3250 3250 3150 2950 2950 2850 2250 1200
3850 3750 3750 3650 3450 3450 3250 2500 1700 1200
4450 4350 4350 4250 4050 4050 3650 2900 2300 1200 1200
4750 4650 4650 4550 4350 4350 3850 3200 2600 1300 1200 1200
5350 5250 5250 5150 4950 4950 4450 3800 3200 1900 1800 1200 1200'''
al={norm(nm[i]):i for e in ed['AX'] for i in e[:2]}; axs=[al[norm(n)] for n in AX]
json.dump({'n':N0,'asof':'2026-12-27','d':out,'k':[[a,b,*sorted(w)] for (a,b),w in sorted(K.items())],'ke':[[a,b,w] for (a,b),w in KE.items()],'ax':{'s':axs,'f':[[int(x) for x in r.split()] for r in AT.split('\n')]}},open(H+'rail-map/data/fare.json','w'),ensure_ascii=False,separators=(',',':'))
import os; print(os.path.getsize(H+'rail-map/data/fare.json'))
