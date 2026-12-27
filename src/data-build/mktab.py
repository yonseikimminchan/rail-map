"""한국철도공사 누리집에서 내려받은 운임표(엑셀)를 역 번호로 바꿔 build/tab.json으로 둔다. fitfare.js가 이어서 쓴다.
 sma: 수도권 광역전철 운임표(2026. 12. 31.) 774×278   h: 동해선  e: 대경선
 k/kd: KTX 일반실(kd는 서대구에 서는 열차)  km: KTX-이음  s: ITX-새마을·마음  m: 무궁화호·누리로  c: ITX-청춘
 쓰는 법: python3 -I mktab.py 엑셀이_있는_폴더"""
import sys,os,glob,re,json,collections
import openpyxl,xlrd
U=sys.argv[1].rstrip('/')+'/'; H='/home/claude/'
F={'new':'202612241a2a597375f190','old':'2026022019c79966ce8760','s':'202608191a018b939e5970','m':'202608191a018b9f3fe230','k':'202610211a15d850ef5260','c':'2025041819647674665130'}
def load(k):
    f=glob.glob(U+'*'+F[k]+'*')[0]
    if f.endswith('xlsx'): return {s.title:[list(r) for r in s.iter_rows(values_only=True)] for s in openpyxl.load_workbook(f,data_only=True)}
    w=xlrd.open_workbook(f); return {s.name:[s.row_values(i) for i in range(s.nrows)] for s in w.sheets()}
rail=json.load(open(H+'rail-map/data/rail.json')); L=[l['id'] for l in rail['lines']]; ST=rail['stations']; N0=len(ST)
N=json.load(open(H+'build/net.json')); ON=collections.defaultdict(set)
for tr,l,a,b,km,f in N['ed']: ON[tr]|={a,b}
base=lambda n: re.sub(r'\(.*?\)|[\s·.]','',str(n))
# ── 수도권: 역 이름 → (역, 노선)
OPS={l['id'] for l in rail['lines'] if l['s']=='o' and l['t']=='metro'}
by=collections.defaultdict(list)
for i,s in enumerate(ST):
    ls=[L[m[0]] for m in s['m'] if L[m[0]] in OPS and not m[5]&3]
    if ls: by[base(s['n'])].append((i,ls))
AL={'디엠시':'디지털미디어시티','미아삼거리':'미아사거리','뚝섬유원지':'자양','당고개':'불암산','이수':'총신대입구','서구청':'서해구청'}
SUF={'경의선':'GJ','분당':'SB','경강선':'GG','소시':'SH','수인':'SB','9호선':'9','6호선':'6','공항':'AX','신분당선':'SBD','신분당':'SBD','우이':'UI','신림':'SL','의정부경전철':'UJ','인천2호선':'I2','인천':'I1',**{str(i):str(i) for i in range(1,10)}}
A=load('new')['수도권 운임표']; rows=[x[0] for x in A[2:]]; nc=len(A[1])-1
assert rows[:nc]==A[1][1:]
ix=rows.index
SEG=[('서울(1)','동묘앞(1)','1'),('시청(2)','용두','2'),('지축(3)','오금(3)','3'),('진접','남태령','4'),('방화','하남검단산','5'),('응암','신내(6)','6'),('장암','산곡','7'),('별내(8)','남위례','8'),('검단호수공원','송도달빛축제공원','I1'),('검단오류','운연(서창)','I2'),('북한산우이','신설동(우이)','UI'),('샛강(신림)','관악산(서울대)','SL'),('양촌','고촌','GP'),('개화','중앙보훈병원','9'),('서울(공항)','영종','AX'),('강남(신분당선)','신논현(신분당)','SBD'),('기흥(백남준 아트 센터)','전대.에버랜드','EV'),('발곡','탑석','UJ')]
SEG=[(ix(a),ix(b),l) for a,b,l in SEG]; KR={'1','GJ','GC','SB','4','3','GG','SH'}
mp=[]
for i,n in enumerate(rows):
    m=re.search(r'\(([^)]*)\)$',n); l=SUF.get(m[1]) if m else None
    l=l or next((l for a,b,l in SEG if a<=i<=b+(l in('7','GP'))),None)
    b=base(n); c=by.get(AL.get(b,b),[])
    q=[x for x in c if (l in x[1] if l else set(x[1])&KR)]
    if len(q)>1 and n in('양평','신촌'): q=[x for x in q if 'GJ' in x[1]]
    assert len(q)==1,(n,l,[(ST[x[0]]['n'],x[1]) for x in c])
    mp.append([N0 if n=='서울(경의선)' else q[0][0],l or 'K'])   # 경의선 서울역은 따로 매긴다
out={'n':N0,'sma':{'r':rows,'nc':nc,'m':mp,'v':[[int(v) for v in x[1:]] for x in A[2:]]}}
# ── 동해선·대경선
def mat(s,line):
    h=[x for x in s[1][1:] if x]; f=lambda n: next(i for i,t in enumerate(ST) if base(t['n'])==base(n) and any(L[m[0]] in line for m in t['m']))
    I=[f(n) for n in h]; r=[]
    for x in s[2:]:
        if not x[0]: continue
        a=h.index(x[0]); r+=[[I[a],I[j],int(x[1+j])] for j in range(a)]; assert all(x[1+j]==s[2+j][1+a] for j in range(a))
    return r
out['h']=mat(load('new')['동해선 운임표'],{'DH','bukulsan'})
dn,do=mat(load('new')['대경선 운임표'],{'DG'}),mat(load('old')['대경선 운임표'],{'DG'})
assert {tuple(x) for x in dn}<={tuple(x) for x in do}; out['e']=do   # 새 표에 빠진 북삼은 2026년 2월 표에서
# ── 간선 열차
idx=collections.defaultdict(list)
for i,s in enumerate(ST): idx[base(s['n'])].append(i)
AL2={'여수EXPO':'여수엑스포','여수expo':'여수엑스포','서울역':'서울','쌍룡':'쌍용(영월)','전남장흥':'장흥','장흥':'장흥(양주)'}
miss=collections.Counter()
def pick(n,tr):
    n=n.strip(); a=AL2.get(n,n); c=[i for i in idx[base(a)] if i in ON[tr]]
    if n=='판교(경기)': c=[i for i in c if any(L[m[0]]=='GG' for m in ST[i]['m'])]
    if '(' in a and n!=a or n=='전남장흥': c=[i for i in idx[base(a)] if ST[i]['n']==a]
    if len(c)!=1: miss[n]+=1; return None
    return c[0]
def pairs(s):
    for c in s:
        k=0
        while k<len(c)-2:
            a,b=c[k],c[k+1]
            if isinstance(a,str) and isinstance(b,str) and a.strip() and b.strip():
                w=next((v for v in c[k+2:] if v not in(None,'')),None)
                if isinstance(w,(int,float)) and w>=1000: yield a,b,int(w); k+=3; continue
            k+=1
def grab(sheets,tr):
    T=collections.defaultdict(set)
    for s in sheets:
        for a,b,w in pairs(s):
            i,j=pick(a,tr),pick(b,tr)
            if i is not None and j is not None and i!=j: T[tuple(sorted((i,j)))].add(w)
    return T
K=load('k'); no=lambda t:t.split('.')[0].strip()
k=grab([s for t,s in K.items() if '-' not in no(t) and int(no(t))<19],'K'); kd=grab([s for t,s in K.items() if '-' in no(t)],'K'); km=grab([s for t,s in K.items() if '-' not in no(t) and int(no(t))>=19],'K')
for p in list(kd):
    if p not in k: k[p]=kd.pop(p)
    else:
        kd[p]-=k[p]
        if not kd[p]: del kd[p]
S=grab(load('s').values(),'n'); M=grab(load('m').values(),'n'); C=grab(load('c').values(),'C')
for n,T in dict(k=k,kd=kd,km=km,s=S,m=M,c=C).items(): out[n]=[[a,b,*sorted(w)] for (a,b),w in sorted(T.items())]; print(n,len(T),sum(len(w)>1 for w in T.values()))
print('지도에 없는 역',dict(miss)); print('동해선',len(out['h']),'대경선',len(out['e']))
json.dump(out,open(H+'build/tab.json','w'),ensure_ascii=False,separators=(',',':'))
