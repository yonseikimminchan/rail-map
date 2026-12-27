"""웹앱 시험: 저장 → 서버를 끄고 열기 → 새 판 받기 → 적용 → 다시 오프라인. python3 src/test/offline_update.py (playwright, Chrome 필요)"""
import http.server,functools,os,shutil,subprocess,sys,tempfile,threading,json
from playwright.sync_api import sync_playwright
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); TMP=tempfile.mkdtemp(); S=TMP+'/www'; D=S+'/rail-map'; SH=os.environ.get('SHOTS',TMP); U='http://127.0.0.1:8124/rail-map/'
IG=shutil.ignore_patterns('.git','node_modules','__pycache__')
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.webmanifest':'application/manifest+json','.js':'text/javascript'}
    def end_headers(s): s.send_header('Cache-Control','max-age=600'); super().end_headers()
    def log_message(s,*a): pass
def serve():
    v=http.server.ThreadingHTTPServer(('127.0.0.1',8124),functools.partial(H,directory=S)); threading.Thread(target=v.serve_forever,daemon=True).start(); return v
def deploy(p): shutil.rmtree(D,ignore_errors=True); shutil.copytree(p,D,ignore=IG)
bad=0
def ok(c,t):
    global bad; print('통과' if c else '실패',t); bad+=not c
deploy(R); sv=serve(); errs=[]
RT="(()=>{const m=window.__map,f=n=>m.st.findIndex(s=>s.n===n);m.openRoute(f('김포공항'),f('강남'))})()"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    cx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2); pg=cx.new_page()
    pg.on('pageerror',lambda e:errs.append('E '+str(e))); pg.on('console',lambda m:errs.append(m.type+' '+m.text) if m.type in('error','warning') else None)
    pg.goto(U); pg.wait_for_selector('#load',state='detached'); pg.wait_for_timeout(600); pg.screenshot(path=SH+'/w1.png')
    pg.evaluate("document.querySelector('#panel').classList.add('open')"); pg.wait_for_timeout(400); ok(pg.is_visible('#appbar'),'설치 안내 줄: '+pg.inner_text('#appbar p')); pg.screenshot(path=SH+'/w2.png')
    pg.wait_for_function("document.querySelector('#appst')?.innerText.includes('저장했습니다')",timeout=20000); print(pg.inner_text('#appst').replace('\n',' | '))
    pg.click('#appbar [data-app=how]'); pg.wait_for_timeout(300); pg.screenshot(path=SH+'/w3.png'); ok('홈 화면에 추가' in pg.inner_text('#appst'),'설치 방법')
    pg.click('#appbar [data-app=x]'); ok(not pg.is_visible('#appbar'),'안내 닫기')
    # 뒤로 가기
    pg.click('#rt'); pg.wait_for_timeout(300); pg.go_back(); pg.wait_for_timeout(400); ok(pg.locator('.foot').count()==1 and pg.url.startswith(U),'뒤로 가기로 목록')
    pg.evaluate(RT); pg.wait_for_timeout(500); pg.click('.det .back'); pg.wait_for_timeout(400); ok(pg.locator('.foot').count()==1,'목록 단추'); ok(pg.evaluate('history.state')is None,'기록 정리')
    # 서버를 끄고
    cx.set_offline(True); sv.shutdown(); sv.server_close(); pg.goto(U); pg.wait_for_selector('#load',state='detached'); pg.wait_for_timeout(500); pg.evaluate(RT); pg.wait_for_timeout(600)
    ok('9 급행' in pg.inner_text('.rc'),'오프라인 길찾기: '+pg.inner_text('.rc .tm').replace('\n',' ')); pg.screenshot(path=SH+'/w4.png'); ok(not pg.is_visible('#appbar'),'닫은 안내는 다시 안 뜸')
    pg.goto(U+'?go=route'); pg.wait_for_selector('#od'); ok(True,'바로 가기(길찾기)도 오프라인으로 열림')
    # 새 판
    V=TMP+'/v2'; shutil.copytree(R,V,ignore=IG); f=V+'/app.js'; t=open(f).read(); open(f,'w').write(t.replace('<h2>열차별로 보기</h2>','<h2>열차별로 보기(새 판)</h2>')); print(subprocess.run([sys.executable,V+'/src/build.py','--note','시험용 새 판입니다.'],capture_output=True,text=True).stdout.strip())
    deploy(V); sv=serve(); q=[]; pg.on('request',lambda r:q.append(r.url)); cx.set_offline(False)
    pg.wait_for_selector('#appbar [data-app=go]',timeout=20000,state='attached'); print('알림:',pg.inner_text('#appbar p')); got=[u.split('rail-map/')[1].split('?')[0] for u in q if '?h=' in u]; ok(sorted(got)==['app.js','index.html'],f'바뀐 파일만 받음 {got}')
    ok(pg.locator('#od').count()==1,'알림이 떠도 보던 화면 유지'); pg.evaluate("document.querySelector('#panel').classList.add('open')"); pg.screenshot(path=SH+'/w5.png'); pg.click('#appbar [data-app=go]'); pg.wait_for_selector('#load',state='detached'); pg.goto(U); pg.wait_for_selector('#load',state='detached'); pg.wait_for_timeout(2500)
    ok('새 판' in pg.inner_text('#body'),'새 판 적용'); sv.shutdown(); sv.server_close(); cx.set_offline(True); pg.reload(); pg.wait_for_selector('#load',state='detached'); pg.wait_for_timeout(300); ok('새 판' in pg.inner_text('#body'),'새 판도 오프라인으로 열림')
    print('저장 파일',pg.evaluate("caches.open('rail-files').then(c=>c.keys()).then(k=>k.length)")); b.close()
print('오류',[e for e in errs if 'ERR_INTERNET' not in e and 'ERR_CONN' not in e][:8],'| 실패',bad); sys.exit(bad)
