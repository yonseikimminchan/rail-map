"""1·9호선 급행: 정차역과 역간 시간(시각표의 급행 편성에서 잰 값) → build/xp_src.json
 정차역은 2026-05-26 경인선 급행 개편(특급 폐지, 대방·신길·개봉·동암·제물포 정차) 뒤 기준"""
import json,collections,re,statistics as S
H='/home/claude/'; T=H+'src/wantaekchoi_seoul-subway/data/'; n=json.load(open(T+'network.json')); ts={s['i']:s['n'] for s in n['stations']}
AL={'서울역':'서울','이수':'총신대입구'}; b=lambda x:re.sub(r'\(.*?\)','',x).strip(); N=lambda i:AL.get(b(ts[i]),b(ts[i]))
d=json.load(open(H+'site/data/rail.json')); nm=[s['n'] for s in d['stations']]; tm=json.load(open(H+'site/data/time.json'))
loc={}
for l in '19':
    q=tm['m'][l]
    for i in range(0,len(q),3): loc[(l,frozenset((b(nm[q[i]]),b(nm[q[i+1]]))))]=q[i+2]
A='청량리 제기동 신설동 동묘앞 동대문 종로5가 종로3가 종각 시청 서울 남영 용산 노량진 대방 신길 영등포 신도림 구로'.split()
JH='두정 천안 봉명 쌍용 아산 탕정 배방 온양온천 신창'.split()
IC='구로 구일 개봉 오류동 온수 역곡 소사 부천 중동 송내 부개 부평 백운 동암 간석 주안 도화 제물포 도원 동인천 인천'.split()
X=[dict(id='x',l='9',n='9호선 급행',a='9 급행',st='김포공항 마곡나루 가양 염창 당산 여의도 노량진 동작 고속터미널 신논현 선정릉 봉은사 종합운동장 석촌 올림픽공원 중앙보훈병원'.split(),key={'마곡나루','가양'}),
 dict(id='i',l='1',n='1호선 경인선 급행',a='1 급행',st=A[A.index('용산'):]+'개봉 역곡 부천 송내 부평 동암 주안 제물포 동인천'.split(),key={'구로','개봉'}),
 dict(id='k',l='1',n='1호선 경부선 급행',a='1 급행',st=A+'가산디지털단지 안양 금정 성균관대 수원 병점 오산 서정리 평택 성환'.split()+JH,key={'안양','금정'}),
 dict(id='n',l='1',n='1호선 경원선 급행',a='1 급행',st='동두천 동두천중앙 지행 덕정 덕계 양주 의정부 회룡 도봉산 창동 광운대 석계 신이문 외대앞 회기'.split()+A+IC[1:],key={'양주','의정부'}),
 dict(id='s',l='1',n='1호선 서울역 급행',a='1 급행',st='서울 영등포 금천구청 안양 군포 의왕 성균관대 수원 병점 오산 서정리 평택 성환'.split()+JH,key={'안양','군포'},off=1)]
for f,day in(('1','평일'),('2','토'),('3','휴일')):
    D=json.load(open(T+f'timetable-{f}.json'))
    for x in X:
        P=collections.defaultdict(list); cnt=collections.Counter(); W=set(map(frozenset,zip(x['st'],x['st'][1:])))
        for t in D:
            if t['l']!=x['l']: continue
            s=[N(i) for i in t['s']]; pr=[frozenset(p) for p in zip(s,s[1:])]
            if frozenset(x['key']) not in pr: continue
            if x['id'] in 'ks' and ('군포' in s)!=(x['id']=='s'): continue
            i=pr.index(frozenset(x['key'])); up=x['st'].index(s[i])>x['st'].index(s[i+1]); cnt[up]+=1
            for p,o,q in zip(pr,t['o'],t['o'][1:]):
                if p in W: P[p].append(q-o)
        x.setdefault('cnt',{})[day]=[cnt[False],cnt[True]]
        if f=='1': x['P']=P
out=[]
for x in X:
    t=[]
    for p in zip(x['st'],x['st'][1:]):
        k=frozenset(p); v=sorted(x['P'].get(k,[]))
        if v: m=S.median(v); lo=v[len(v)//20]; t.append(round(lo+5 if m>lo*1.4 else m))
        elif (x['l'],k) in loc: t.append(loc[(x['l'],k)])
        else: t.append(None)
    # 도봉산~창동~광운대는 시각표 자료에 창동이 빠져 있어 거리로 나눈다
    if x['id']=='n':
        T2=S.median(sorted(q for q in [570])); i=x['st'].index('도봉산'); t[i]=round(30+(T2-60)*.42); t[i+1]=T2-t[i]
    print(x['n'],x['cnt'],len(x['st']),'총',round(sum(v or 0 for v in t)/60,1),'분','빈칸',[p for p,v in zip(zip(x['st'],x['st'][1:]),t) if v is None])
    out.append({k:x[k] for k in('id','l','n','a','st','cnt')}|{'t':t,'off':x.get('off',0)})
json.dump(out,open(H+'build/xp_src.json','w'),ensure_ascii=False)
