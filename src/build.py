#!/usr/bin/env python3
"""전국 철도 노선 지도 빌드.
  python3 src/build.py --note "무엇이 바뀌었는지 한 줄"   → 웹앱 파일(index.html, app.webmanifest, files.json)을 새로 만든다
  python3 src/build.py --artifact 폴더                   → Claude 아티팩트에 올릴 파일도 함께 만든다
화면은 src/page.html, 지도는 app.js, 길찾기 계산은 route.js, 자료는 data/ 에서 고친다."""
import json,os,re,hashlib,argparse,datetime,shutil
SRC=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(SRC)
ap=argparse.ArgumentParser(); ap.add_argument('--note',default=''); ap.add_argument('--artifact',default=''); A=ap.parse_args()
rd=lambda *p:open(os.path.join(*p),encoding='utf-8').read()
def wr(t,*p): open(os.path.join(*p),'w',encoding='utf-8').write(t)
NAME='전국 철도 노선 지도'
page=rd(SRC,'page.html')
wr(json.dumps({'id':'./','name':NAME,'short_name':'철도 지도','description':'수도권 전철부터 KTX, 공사·계획 노선까지 실제 위치에 그린 지도와 길찾기','lang':'ko','start_url':'./','scope':'./','display':'standalone','background_color':'#0a2c5e','theme_color':'#0a2c5e','categories':['travel','navigation'],
 'icons':[{'src':'icons/192.png','sizes':'192x192','type':'image/png'},{'src':'icons/512.png','sizes':'512x512','type':'image/png'},{'src':'icons/mask.png','sizes':'512x512','type':'image/png','purpose':'maskable'}],
 'shortcuts':[{'name':'길찾기','url':'./?go=route','icons':[{'src':'icons/192.png','sizes':'192x192','type':'image/png'}]}]},ensure_ascii=False,indent=1),ROOT,'app.webmanifest')
# 웹앱용 쪽: 아티팩트 전용 표시를 걷어내고, 설치·업데이트에 필요한 것을 넣는다
desc=re.search(r'<meta name="claude:search" content="([^"]*)">',page); assert desc
w=page.replace(desc[0],f'<meta name="description" content="{NAME}. 운행 노선과 공사·계획 노선을 실제 위치에서 보고, 최단시간·환승 적게·짧은 거리로 길을 찾습니다.">').replace('<claude-comment></claude-comment><claude-share></claude-share>','')
def R(a,b):
    global w; assert w.count(a)==1,(a,w.count(a)); w=w.replace(a,b)
R('content="width=device-width,initial-scale=1,maximum-scale=1"','content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover"')
R('</head>','''<link rel="manifest" href="app.webmanifest">
<link rel="icon" href="icons/192.png"><link rel="apple-touch-icon" href="icons/180.png">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="철도 지도">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#152229" media="(prefers-color-scheme: dark)">
<style>
'''+rd(SRC,'web.css')+'''</style>
</head>''')
R('  <div id="body"></div>','  <div id="appbar" role="status" hidden></div>\n  <div id="body"></div>')
# 첫 화면이 그려지기 전에 밝기를 정하고, 상태바 띠(#sb, web.css)를 둔다. 밝기가 바뀌면 띠를 새로 만들어 iOS가 색을 다시 읽게 하고, 안드로이드의 theme-color도 맞춘다
R('</title>',"""</title>
<script>(()=>{const r=document.documentElement;let m='auto';try{m=JSON.parse(localStorage.getItem('krrail1')||'{}').mapMode||'auto'}catch{}if(m==='dark'||m==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches)r.classList.add('dk');if(navigator.standalone)r.classList.add('ios')})()</script>""")
R('<body>\n',"""<body>
<div id="sb" aria-hidden="true"></div><script>(()=>{const r=document.documentElement,c=()=>getComputedStyle(r).getPropertyValue('--map').trim();let b=document.getElementById('sb'),o='';const f=()=>{const n=c();if(n===o)return;if(o){const x=b.cloneNode();b.replaceWith(x);b=x}o=n;document.querySelectorAll('meta[name=theme-color]').forEach(m=>m.content=n)};f();new MutationObserver(f).observe(r,{attributes:true,attributeFilter:['class']})})()</script>
""")
R('<script src="route.js"></script>','<script>window.RAIL_V="@V@"</script>\n<script src="route.js"></script>'); R('<script src="app.js"></script>','<script src="web.js"></script>\n<script src="app.js"></script>\n<script src="loc.js"></script>')
assert 'claude' not in w.lower(),re.findall(r'.{30}claude.{30}',w,re.I)
files=['app.js','route.js','fare.js','web.js','loc.js','app.webmanifest']+sorted('data/'+f for f in os.listdir(os.path.join(ROOT,'data')))+sorted('icons/'+f for f in os.listdir(os.path.join(ROOT,'icons')))
h=lambda b:hashlib.sha256(b).hexdigest()[:16]; F={}
for f in files: b=open(os.path.join(ROOT,f),'rb').read(); F[f]=[h(b),len(b)]
v=h(json.dumps([F,h(w.encode())]).encode())[:10]; w=w.replace('@V@',v); wr(w,ROOT,'index.html'); b=w.encode(); F={'index.html':[h(b),len(b)],**F}
old=json.load(open(os.path.join(ROOT,'files.json'))) if os.path.exists(os.path.join(ROOT,'files.json')) else {}
if old.get('v')==v and not A.note: print('바뀐 것이 없습니다',v)
else:
    now=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))); stamp=f'{now.year}. {now.month}. {now.day}. {now:%H:%M}'
    wr(json.dumps({'v':v,'b':stamp,'note':A.note,'f':F},ensure_ascii=False,separators=(',',':')),ROOT,'files.json')
    print('판',v,stamp,'파일',len(F),f'{sum(x[1] for x in F.values())/1048576:.2f}MB','바뀐 파일',[f for f in F if old.get('f',{}).get(f,[0])[0]!=F[f][0]])
if A.artifact:
    os.makedirs(os.path.join(A.artifact,'data'),exist_ok=True); shutil.copy(os.path.join(SRC,'page.html'),os.path.join(A.artifact,'index.html'))
    for f in ['app.js','route.js','fare.js']+[f for f in files if f.startswith('data/')]: shutil.copy(os.path.join(ROOT,f),os.path.join(A.artifact,f))
    print('아티팩트 파일 →',A.artifact)
