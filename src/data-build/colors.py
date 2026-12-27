# 노선색(대표색) 자료. op: 운행 노선 / plan: 공사·계획 노선(상세 화면에만 표시)
# 근거: 위키백과 「틀:한국 철도 노선색」(코레일 사인류 매뉴얼·운영사 CI 기준), 나무위키 각 노선 문서 상징색. 2026-12-26 확인
KTX='#204080'; GEN='#8A5A3C'
OP={'SB':('#FABE00','#F5A200'),'GC':('#178C72','#0C8E72'),'GG':('#0054A6','#003DA5'),'DH':('#0054A6','#003DA5'),'DG':('#0054A6','#003DA5'),
 'SH':('#8FC31F','#81A914'),'I1':('#759CCE','#7CA8D5'),'I2':('#F5A251','#ED8B00'),'UI':('#B0CE18','#B7C452'),'UJ':('#FDA600','#F39C00'),
 'EV':('#509F22',''),'GP':('#AD8605','#A17800')}
EXT={'seohaelink':'SH','wolpan':'GG','yeojuwonju':'GG','u_gg2':'GG','l9p4':'9','l9namyangju':'9','l7cheongna':'7','l7okjeong':'7','okjeongpocheon':'7','uiext':'UI',
 'sbdhomaesil':'SBD','sbdyongsan':'SBD','sbdbongdam':'SBD','l1dongtan':'1','gtxaext':'GA','gtxalink':'GA','l2gimpo':'2','l6namyangju':'6','l8uijeongbu':'8','l3paju':'3','songpahanam':'3',
 'i2goyang':'I2','l5gimpo':'5','bundangext':'SB','bundangcr':'SB','i1songdo8':'I1','everext':'EV','bukulsan':'DH','daegu3s':'D3','daegu1w':'D1','daegu1e':'D1','daegu2e':'D2',
 'daegu2nd':'DG','u_arex':'AX','gtxbext':'gtxb','gtxcext':'gtxc','hadannoksan':'sasanghadan'}
# 개통 전이지만 알려진 색 (값, 다른 표기)
ANN={'gtxb':('#234699',''),'gtxc':('#306E5B',''),'sinansan':('#F04938',''),'dongbuk':('#B21935','#941E34'),'wirye':('#8089CA','#808080'),
 'yangsan':('#59C3B8',''),'sasanghadan':('#F14C53',''),'daegu4':('#0099CC',''),'daejeon2':('#98C971',''),'gwangju2':('#0471C3','')}
KB='코레일 광역전철 공통색으로 예상됩니다.'
EXP={'chungcheong1':('#0054A6',KB),'chungcheong2':('#0054A6',KB),'chungcheong3':('#0054A6',KB),'okcheon':('#0054A6',KB),'daegusanup':('#0054A6',KB),'bujeonmasan':('#0054A6',KB),
 'nangok':('#6789CA','신림선에서 갈라지는 노선이라 같은 색으로 예상됩니다.'),'gijangline':('#217DCB','부산 4호선에 이어지는 노선이라 같은 색으로 예상됩니다.'),'osiria':('#81BF48','부산 2호선에 이어지는 노선이라 같은 색으로 예상됩니다.')}
HSR={'suwonktx','incheonktx','honam2','susaekgm','icnktx','u_ssr','u_ghs'}
RAILP={'nambu','chuncheonsokcho','gangneungjejin','dalbit','dongseo','chungnae','westcoast','pyeongbu','gamgok','cjgc','djjj','jjgc','gcuiseong','wonju','pcjs','sacheon','goheung','donghaeport',
 'ctxjinhae','dgcwgd','u_gb3','u_jl','u_hn','u_gbk','u_tby','u_gw','suseogwangju','daehap'}
def ga(w):  # 과/와
    c=w[-1]; return w+('과' if '가'<=c<='힣' and (ord(c)-0xAC00)%28 else '와')
def apply(LINES):
    by={l['id']:l for l in LINES}
    for k,(c,a) in OP.items():
        by[k]['c']=c
        if a: by[k]['ha']=a
    seen={}
    for l in LINES:
        k=l['id']
        if l['t']=='hsr': l['c']=KTX; l['hk']='k'
        elif l['t']=='rail': l['c']=GEN; l['hk']='r'
        elif l['t']=='plan':
            n=[k in EXT,k in ANN,k in EXP,k in HSR,k in RAILP]; assert sum(n)<=1,k
            if n[1]: l['h'],a=ANN[k]; l['hk']='a'; l.update({'ha':a} if a else {})
            elif n[2]: l['h'],l['hn']=EXP[k]; l['hk']='e'
            elif n[3]: l['h']=KTX; l['hk']='k'
            elif n[4]: l['h']=GEN; l['hk']='r'
            elif not n[0]: l['h']=''; l['hk']='n'
            seen[k]=1
    for k,p in EXT.items():
        q=by[p]; l=by[k]; l['h']=q.get('h') or q['c']; l['hk']='x'; nm=q['a'] if q['n'].startswith('수도권광역') else q['n']; l['hn']=f'{ga(nm)} 같은 색입니다.'
    for s in (EXT,ANN,EXP): 
        for k in s: assert k in by,k
    for k in HSR|RAILP: assert k in by,k
    import collections; print('색 구분',collections.Counter(l.get('hk','o') for l in LINES)); print('미정',[l['a'] for l in LINES if l.get('hk')=='n'])
