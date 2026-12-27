from route import *
# 동탄·수서처럼 도시철도와 이름이 같은 역은 국가철도 노선에서만 EXTRA 사용
res={}
def go(k,sg,ids,R=700):
    L=[];prev=None
    for x in sg:
        q=coord(x,ids,prev)
        if q is None: print('!!',k,x); continue
        L.append((x,q)); prev=q
    path,stn,dg,sn=route(L,ids,R=R,other=1.6)
    if dg or sn: print(k,'detour',dg,'snap',sn)
    return dict(names=[a for a,_ in L],orig=[b for _,b in L],path=path,st=stn)
for k,(nm,ty,ids,segs) in RAIL.items():
    res[k]=[]
    for sg in segs:
        try: res[k].append(go(k,sg,ids))
        except Exception as e: print('ERR',k,sg[0],sg[-1],e)
pickle.dump(res,open('rail.pkl','wb')); print({k:[len(s['names']) for s in v] for k,v in res.items()})
