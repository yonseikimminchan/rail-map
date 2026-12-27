"""역간·환승 소요시간 만들기 → site/data/time.json
 1~9호선: 서울시 열차시각표의 역간 시간(정차 포함, 대피로 오래 서 있는 시간은 뺌)
 그 밖의 운행 노선: 구간별 실제 소요시간을 역간 거리와 정차 횟수로 나눔
 공사·계획 노선: 비슷한 노선의 역간 시간식
 환승: 서울교통공사 환승 소요시간(걷는 속도 1.2m/s), 없는 곳은 승강장 위치로 어림"""
import json,csv,re,math,itertools,collections,statistics as S,numpy as np
H='/home/claude/'; N=json.load(open(H+'build/net.json')); d=json.load(open(H+'site/data/rail.json')); L={l['id']:l for l in d['lines']}; nm=N['names']; N0=N['N0']
base=lambda n:re.sub(r'\(.*?\)','',n).strip()
ed=collections.defaultdict(list)
for tr,l,a,b,km,f in N['ed']: ed[(tr,l)].append((a,b,km))
out={}; src={}
# 1) 시각표
T=H+'src/wantaekchoi_seoul-subway/data/'; tn=json.load(open(T+'network.json')); ts={s['i']:s for s in tn['stations']}
P=collections.defaultdict(list)
for t in json.load(open(T+'timetable-1.json')):
    for a,b,x,y in zip(t['s'],t['s'][1:],t['o'],t['o'][1:]): P[(t['l'],a,b)].append(y-x)
AL={'서울역':'서울','당고개':'불암산','이수':'총신대입구'}
def tv(v):
    v=sorted(v); m=S.median(v); lo=v[len(v)//20]
    return lo+5 if m>lo*1.4 else m           # 뒤 열차를 먼저 보내려고 서 있는 시간은 뺀다
miss=[]
for l in '123456789':
    ix=collections.defaultdict(list)
    for (q,a,b),v in P.items():
        if q!=l: continue
        A,B=[AL.get(ts[i]['n'],ts[i]['n']) for i in(a,b)]; ix[tuple(sorted((base(A),base(B))))].append(tv(v))
    o={}
    for a,b,km in ed[('m',l)]:
        k=tuple(sorted((base(nm[a]),base(nm[b]))))
        if k in ix: o[(a,b)]=S.mean(ix[k])
        else: miss.append((l,nm[a],nm[b],km))
    # 시각표 자료에서 가운데 역 하나가 빠진 곳(창동, 총신대입구 등): 앞뒤 역 사이 시간을 거리로 나눈다
    adj=collections.defaultdict(list)
    for a,b,km in ed[('m',l)]: adj[a].append((b,km,(a,b)));adj[b].append((a,km,(a,b)))
    for c,es in adj.items():
        e2=[x for x in es if x[2] not in o]
        if len(e2)!=2: continue
        k=tuple(sorted((base(nm[e2[0][0]]),base(nm[e2[1][0]]))))
        if k in ix:
            t=S.mean(ix[k]); q=(e2[0][1]+e2[1][1]); t=max(t,2*45+q*45)    # 새로 생긴 역이면 정차 시간을 더한다
            for x in e2: o[x[2]]=30+(t-60)*x[1]/q
            print('나눔',l,nm[e2[0][0]],nm[c],nm[e2[1][0]],[round(o[x[2]]) for x in e2])
    out[l]=o; src[l]='t'
print('시각표에 없는 구간',miss)
X=[(km,out[l][(a,b)]) for l in '2345678' for a,b,km in ed[('m',l)] if (a,b) in out[l]]
bb,aa=np.polyfit([x for x,_ in X],[y for _,y in X],1); print('도시철도 식: %.1f초 + %.1f초/km'%(aa,bb))
# 2) 노선 전체 소요시간(분)을 나눌 구간. 식: 정차·가감속 a초 + 거리 b초/km 의 비율로 나눔
MET=(aa,bb); GW=(55,43); GTX=(90,28); TR=(40,95)
TOT={'SB':[('청량리','왕십리',5),('왕십리','수원',86),('수원','인천',71)],'SBD':[('신사','강남',5),('강남','정자',16),('정자','광교',20)],'GJ':[('임진강','문산',11),('문산','용문',177)],
 'GC':[('상봉','춘천',81)],'GG':[('판교','여주',50)],'SH':[('일산','원시',68)],'AX':[('서울','인천공항2터미널',67)],'GA':[('운정중앙','서울',22),('수서','동탄',21)],'I1':[('검단호수공원','송도달빛축제공원',65)],'I2':[('검단오류','운연',54)],
 'UI':[('북한산우이','신설동',23)],'SL':[('샛강','관악산',17)],'UJ':[('발곡','탑석',24)],'EV':[('기흥','전대·에버랜드',26)],'GP':[('양촌','김포공항',31)],
 'B1':[('다대포해수욕장','노포',79)],'B2':[('장산','양산',86)],'B3':[('수영','대저',34)],'B4':[('미남','안평',25)],'BG':[('사상','가야대',41)],'DH':[('부전','태화강',76)],
 'D1':[('설화명곡','안심',55),('안심','하양',12)],'D2':[('문양','영남대',55)],'D3':[('칠곡경대병원','용지',49)],'DG':[('구미','경산',59)],'DJ1':[('판암','반석',40)],'KJ1':[('녹동','평동',38)]}
def path(l,A,B):   # 노선 안에서 A→B로 가는 구간들
    g=collections.defaultdict(list)
    for i,(a,b,km) in enumerate(ed[('m',l)]): g[a].append((b,i));g[b].append((a,i))
    s=[x for x in g if base(nm[x])==A or nm[x]==A]; e={x for x in g if base(nm[x])==B or nm[x]==B}; assert s and e,(l,A,B,[nm[x] for x in g][:4])
    q=[(s[0],[])];seen={s[0]}
    while q:
        x,p=q.pop(0)
        if x in e: return p
        for y,i in g[x]:
            if y not in seen: seen.add(y); q.append((y,p+[i]))
    assert 0,(l,A,B)
CLS={'SB':GW,'SBD':GW,'GJ':GW,'GC':GW,'GG':GW,'SH':GW,'AX':GW,'GA':GTX,'DH':GW,'DG':GW,'GP':GW}
for l,secs in TOT.items():
    a0,b0=CLS.get(l,MET); o={}
    for A,B,m in secs:
        p=path(l,A,B); w=[a0+b0*ed[('m',l)][i][2] for i in p]; k=(m*60+25)/sum(w)       # 종점 정차 몫을 더해 나눔
        for i,x in zip(p,w): a,b,km=ed[('m',l)][i]; o[(a,b)]=x*k
        print('%-4s %s~%s %d분 %.1fkm 배율 %.2f'%(l,A,B,m,sum(ed[('m',l)][i][2] for i in p),k))
    out[l]=o; src[l]='s'
for (tr,l),es in ed.items():                    # 운행 노선에서 남은 구간은 식으로
    if tr=='m' and L[l]['s']=='o':
        a0,b0=(GW if l=='1' else CLS.get(l,MET))
        for a,b,km in es:
            if (a,b) not in out[l]: out[l][(a,b)]=a0+b0*km; print('식으로 채움',l,nm[a],nm[b],round(a0+b0*km))
# 3) 공사·계획 전철
G=set('gtxalink gtxb gtxc gtxd gtxe gtxf gtxaext gtxbext gtxcext ctx ctxsdj butx'.split()); TRAM=set('wirye bsport ulsan1 ulsan2 ulsan3 ulsan4 daejeon2'.split())
WIDE=set('''sinansan seohaelink wolpan indong suseogwangju l1dongtan yeojuwonju gtxasin goyangsinsa gmsh wgeuiwang wiryesamdong singuro gyeongin2 bundangext sbdhomaesil sbdyongsan sbdbongdam bujeonmasan bukulsan gadeokulsan
 bujeul dongnam ulsanahwa daegusanup sgairport daegu2nd chungcheong1 chungcheong2 chungcheong3 okcheon gwangjunaju gwangjuhwasun dongtancheongju hongcheon noksanjinhae'''.split())
for (tr,l),es in ed.items():
    if tr=='m' and L[l]['s']!='o':
        a0,b0=GTX if l in G else TR if l in TRAM else GW if l in WIDE else (50,86) if l=='gwangju2' else MET
        out[l]={(a,b):a0+b0*km for a,b,km in es}; src[l]='e'
# 4) 열차: 노선별 표정속도(km/h, 정차 포함)
SPD={'n':{'KB':92,'HN':88,'JL':90,'JH':68,'JA':75,'GN':90,'YD':55,'TB':50,'JS':35,'CB':65,'GBK':55,'DGL':70,'DHL':75,'GJL':68,'MB':60,'SHL':90,'JBN':80,'GOE':36,'GYL':45,'_':100},
 'K':{'HG':185,'HS':185,'HH':205,'KB':120,'HN':115,'JL':115,'GJL':95,'DHL':95,'JA':120,'GN':155,'YD':70,'JBN':90,'GG':100,'GJ':40,'GC':105,'suwonktx':110,'incheonktx':110,'icnktx':110,'honam2':185,'susaekgm':135,'_':150},
 'C':{'GJ':40,'GC':90,'_':90}}
slow=[]   # 경부고속선 서울~광명은 기존선이라 느리다(약 15분)
for a,b,km in ed[('K','HG')]:
    if a<N0 and b<N0 and {nm[a],nm[b]}<={'서울','용산','광명'}: slow.append(['K','HG',a,b,round(km/88*3600)])
CAP={'서울','용산','영등포','안양','수원'}         # 서울~수원은 전철과 함께 써서 KTX도 약 30분
for tr in 'Kn':
    for a,b,km in ed[(tr,'KB')]:
        if a<N0 and b<N0 and {nm[a],nm[b]}<=CAP: slow.append([tr,'KB',a,b,round(km/80*3600)])
print('느린 구간',[(x[0],nm[x[2]],nm[x[3]],x[4]) for x in slow])
# 5) 환승
MAP={'1호선':'1','2호선':'2','3호선':'3','4호선':'4','5호선':'5','6호선':'6','7호선':'7','8호선':'8','9호선':'9','공항철도':'AX','경의중앙선':'GJ','GTX-A':'GA','경춘선':'GC','수인분당선':'SB','우이신설선':'UI','신분당선':'SBD','신림선':'SL','김포골드라인':'GP','서해선':'SH','국철':'SB','경원선':'1'}
SN={'서울역':'서울','이수':'총신대입구'}; OFF=collections.defaultdict(list)
for r in csv.DictReader(open(H+'src/dl_tt/jongwoo315_subway-route-agent/data/seoul_metro_transfer_260831.csv',encoding='utf-8-sig')):
    m,s=r['환승소요시간'].split(':'); OFF[(SN.get(r['환승역명'],r['환승역명']),)+tuple(sorted((r['호선'],MAP[r['환승노선']])))].append((int(m)*60+int(s),int(r['환승거리'])))
EST={'한대앞~오이도':0}
same=lambda *n:n
E={} # 공식 자료가 없는 곳의 어림값(초)
for n in('한대앞','중앙','고잔','초지','안산','신길온천','정왕','오이도'): E[(n,'4','SB')]=20
for n in('일산','풍산','백마','곡산','능곡'): E[(n,'GJ','SH')]=20
for n in('중랑','망우','회기'): E[(n,'GC','GJ')]=20
E.update({('회기','1','GJ'):25,('회기','1','GC'):40,('금정','1','4'):15,('김포공항','9','AX'):15,('상봉','GC','GJ'):40,('회룡','1','UJ'):150,('광운대','1','GC'):80,('청량리','GC','GJ'):70,('청량리','GC','SB'):90,('청량리','GJ','SB'):60,
 ('서울','AX','GA'):150,('서울','AX','GJ'):270,('서울','GA','GJ'):240,('용산','1','GJ'):90,('노량진','1','9'):170,('대방','1','SL'):170,('소사','1','SH'):150,('부평','1','I1'):150,('주안','1','I2'):120,('인천','1','SB'):90,('수원','1','SB'):120,
 ('왕십리','GJ','SB'):30,('홍대입구','AX','GJ'):170,('대곡','3','GA'):180,('대곡','3','GJ'):130,('대곡','3','SH'):200,('대곡','GA','GJ'):190,('대곡','GA','SH'):150,('대곡','GJ','SH'):190,('수서','GA','SB'):230,('초지','4','SH'):200,('초지','SB','SH'):200,
 ('김포공항','9','GP'):140,('김포공항','9','SH'):170,('김포공항','AX','GP'):140,('김포공항','AX','SH'):170,('김포공항','GP','SH'):150,('공덕','AX','GJ'):110,('디지털미디어시티','AX','GJ'):190,('부천종합운동장','7','SH'):130,('부평구청','7','I1'):110,('석남','7','I2'):130,
 ('별내','8','GC'):120,('구리','8','GJ'):140,('마곡나루','9','AX'):150,('샛강','9','SL'):90,('신논현','9','SBD'):110,('선정릉','9','SB'):60,('이매','GG','SB'):140,('정자','SB','SBD'):110,('미금','SB','SBD'):100,('구성','GA','SB'):200,('기흥','EV','SB'):140,
 ('원인재','I1','SB'):120,('판교','GG','SBD'):70,('성남','GA','GG'):130,('계양','AX','I1'):60,('검암','AX','I2'):110,('인천시청','I1','I2'):60,('동래','B1','B4'):170,('교대','B1','DH'):180,('연산','B1','B3'):110,('서면','B1','B2'):70,('벡스코','B2','DH'):200,
 ('수영','B2','B3'):70,('사상','B2','BG'):180,('덕천','B2','B3'):160,('거제','B3','DH'):120,('미남','B3','B4'):60,('대저','B3','BG'):80,('명덕','D1','D3'):130,('반월당','D1','D2'):60,('대구','D1','DG'):230,('동대구','D1','DG'):270,('청라언덕','D2','D3'):130})
xf=[];need=[];used=set()
for g,p in N['pos'].items():
    g=int(g); ls=sorted({k.split('|')[1] for k in p if k[0]=='m'})
    for a,b in itertools.combinations(ls,2):
        k=next((k for k in((nm[g],a,b),(base(nm[g]),a,b)) if k in OFF),None)
        A,B=p['m|'+a],p['m|'+b]; q=math.hypot((A[0]-B[0])*88800,(A[1]-B[1])*111000); op=L[a]['s']=='o' and L[b]['s']=='o'
        if k: xf.append([g,a,b,round(S.mean(v[0] for v in OFF[k])),1]); used.add(k)
        elif op:
            e=E.get((nm[g],a,b)); used.add((nm[g],a,b))
            if e is None: need.append((nm[g],a,b,round(q))); e=round(min(300,80+.27*q))
            xf.append([g,a,b,e,0])
        else:
            deep=60 if a in G|{'GA'} or b in G|{'GA'} else 0; tram=a in TRAM or b in TRAM
            xf.append([g,a,b,round(min(300,(60 if tram else 100)+deep+.27*min(q,500))),0])
print('어림값도 없는 운행 환승',need); print('쓰지 않은 어림값',[k for k in E if k not in used]); print('환승 쌍',len(xf),'공식',sum(x[4] for x in xf))
one=lambda n,l:next(int(g) for g,p in N['pos'].items() if nm[int(g)]==n and 'm|'+l in p)
xs=[[one('성수','2'),'2','2',19,1],[one('신도림','2'),'2','2',68,1],[one('강동','5'),'5','5',16,1]]
res={'n':N0,'e':len(d['strokes']),'m':{l:[v for (a,b),t in o.items() for v in(a,b,round(t))] for l,o in out.items()},'k':src,'v':SPD,'o':slow,'x':xf+xs,'d':{'mm':120,'same':60,'mr':240,'rr':180,'walk':300}}
json.dump(res,open(H+'site/data/time.json','w'),ensure_ascii=False,separators=(',',':')); import os; print(os.path.getsize(H+'site/data/time.json'))
for l in '123456789':
    km=sum(k for a,b,k in ed[('m',l)]); t=sum(out[l].values()); print(l,round(km,1),'km',round(t/60,1),'분',round(km/t*3600,1),'km/h',end=' | ')
print()
