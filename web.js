/* 웹앱 전용: 오프라인 저장, 자동 업데이트, 설치 안내, 뒤로 가기. 지도와 길찾기는 app.js·route.js에 있다 */
(() => {
'use strict';
const HOME = new URL('./', location.href.split('#')[0].split('?')[0]).href, V = window.RAIL_V || '';
const MIME = {json:'application/json', html:'text/html; charset=utf-8', js:'text/javascript', png:'image/png', webmanifest:'application/manifest+json'};
const APP = {ok:'serviceWorker' in navigator && 'caches' in window && !!(window.crypto && crypto.subtle), act:null, next:null, busy:false, pc:0, err:'', at:0, say:''};
const $ = s => document.querySelector(s), esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const inst = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
let ask = null, how = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; bar(); paint(); });
addEventListener('appinstalled', () => { ask = null; bar(); paint(); });

/* ── 오프라인 저장과 업데이트: files.json의 파일별 해시를 보고 바뀐 파일만 받는다 ── */
const mC = () => caches.open('rail-meta'), fC = () => caches.open('rail-files');
const readM = async n => { const r = await (await mC()).match(HOME + n); return r ? r.json() : null; };
const writeM = async (n, j) => (await mC()).put(HOME + n, new Response(JSON.stringify(j)));
const hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
const mb = n => (n / 1048576).toFixed(1) + 'MB', size = m => Object.values(m.f).reduce((a, x) => a + x[1], 0);
async function useNow(m){ // 지금 화면에 떠 있는 판을 오프라인에서 쓸 판으로 정한다
  if (!APP.act || APP.act.v !== m.v){ await writeM('__active', m); APP.act = m; navigator.serviceWorker.controller?.postMessage('fresh'); }
  if (APP.next){ await (await mC()).delete(HOME + '__next'); APP.next = null; }
}
async function start(){
  if (!APP.ok) return paint();
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).catch(async () => { if (!(await navigator.serviceWorker.getRegistration().catch(() => null))){ APP.ok = false; paint(); } });
  APP.act = await readM('__active').catch(() => null); APP.next = await readM('__next').catch(() => null);
  if (APP.next && APP.next.v === V) await useNow(APP.next); bar(); paint();
  const save = navigator.connection && navigator.connection.saveData;
  if (APP.act || inst() || !save) setTimeout(() => get(), 1500);
  addEventListener('online', () => get());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - APP.at > 6e5) get(); });
  setInterval(() => { if (document.visibilityState === 'visible') get(); }, 18e5);
}
async function get(say){
  if (!APP.ok || APP.busy) return; if (!navigator.onLine){ if (say){ APP.say = '인터넷에 연결한 뒤 다시 눌러 주세요.'; paint(); } return; }
  APP.busy = true; APP.err = ''; APP.say = ''; APP.pc = 0; APP.at = Date.now(); paint();
  try {
    const r = await fetch('files.json?t=' + Date.now(), {cache:'no-store'}); if (!r.ok) throw Error(r.status);
    const m = await r.json(), c = await fC(), have = new Set((await c.keys()).map(q => q.url)), url = (p, x) => HOME + p + '?h=' + x[0];
    const want = Object.entries(m.f).filter(([p, x]) => !have.has(url(p, x))), all = want.reduce((a, [, x]) => a + x[1], 0); let got = 0, i = 0;
    const one = async () => { while (i < want.length){ const [p, x] = want[i++], q = await fetch(url(p, x), {cache:'no-cache'}); if (!q.ok) throw Error(p + ' ' + q.status); const b = await q.arrayBuffer(); if (await hex(b) !== x[0]) throw Error('spread'); await c.put(url(p, x), new Response(b, {headers:{'Content-Type':MIME[p.split('.').pop()] || 'application/octet-stream'}})); got += x[1]; APP.pc = Math.floor(got / all * 100); paint(); } };
    await Promise.all(Array.from({length:4}, one));
    if (V === m.v) await useNow(m); else if (!APP.next || APP.next.v !== m.v){ await writeM('__next', m); APP.next = m; }
    const keep = new Set([APP.act, APP.next].filter(Boolean).flatMap(q => Object.entries(q.f).map(([p, x]) => url(p, x)))); for (const q of await c.keys()) if (!keep.has(q.url)) await c.delete(q);
    navigator.storage?.persist?.().catch(() => {});
    if (say) APP.say = APP.next ? '' : '이미 최신입니다.';
  } catch(e){ console.warn(e); APP.err = e.message === 'spread' ? '새 자료가 아직 퍼지는 중입니다. 몇 분 뒤 다시 받습니다.' : '내려받기가 끊겼습니다. 다음에 이어서 받습니다.'; clearTimeout(APP.rt); APP.rt = setTimeout(() => get(), 18e4); }
  APP.busy = false; paint(); bar();
}

/* ── 알림 줄과 앱 안내 ── */
function bar(){
  const e = $('#appbar'); if (!e) return;
  const v = APP.next ? [`새 내용이 준비됐습니다. ${APP.next.note || ''}`, 'go', '지금 적용'] : !inst() && !ls('rail-noi') ? ['홈 화면에 설치하면 앱처럼 열리고, 인터넷 없이도 볼 수 있습니다.', 'how', ask ? '설치' : '방법 보기'] : null;
  e.hidden = !v || e.dataset.x === v[1]; e.innerHTML = v ? `<p>${esc(v[0])}</p><button data-app="${v[1]}">${v[2]}</button><button data-app="x" aria-label="닫기">×</button>` : '';
}
const steps = () => inst() ? '' : ask ? '<button class="cta" data-app="ins">홈 화면에 설치</button>' :
  `<button class="cta" data-app="how" aria-expanded="${how}">홈 화면에 설치하는 방법</button>${how ? isIOS ? '<ol><li>Safari에서 이 주소를 엽니다.</li><li>아래쪽 <b>공유 버튼</b>(네모에서 화살표가 올라가는 모양)을 누릅니다.</li><li><b>홈 화면에 추가</b>를 누르고 <b>추가</b>를 누릅니다.</li></ol>' : '<ol><li>Chrome 오른쪽 위 <b>점 세 개</b>를 누릅니다.</li><li><b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누릅니다.</li></ol>' : ''}`;
const state = () => !APP.ok ? '이 브라우저는 오프라인 저장을 지원하지 않습니다.' : APP.busy && APP.pc ? `지도를 저장하는 중입니다. ${APP.pc}%` : APP.err || (APP.next ? '새 내용을 받아 두었습니다. 앱을 다시 열면 바뀝니다.' : APP.act ? `인터넷 없이도 열 수 있게 저장했습니다(${mb(size(APP.act))}).` : '지도를 저장하는 중입니다.');
const html = () => `<h2>앱</h2><p>${esc(state())}${APP.act ? `<br>${esc(APP.act.b)} 판` : ''}${'geolocation' in navigator ? '<br>내 위치는 이 기기에서만 쓰고 어디에도 보내지 않습니다.' : ''}${APP.say ? `<br><b>${esc(APP.say)}</b>` : ''}</p>${APP.next ? '<button class="cta" data-app="go">지금 적용</button>' : ''}${steps()}${APP.ok && !APP.next ? '<button class="ck" data-app="get">새 내용 확인</button>' : ''}`;
function paint(){ const e = $('#appst'); if (e) e.innerHTML = html(); }
window.__home = b => { const s = document.createElement('section'); s.id = 'appst'; s.innerHTML = html(); b.querySelector('.foot')?.before(s); };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-app]'); if (!b) return; const k = b.dataset.app, onbar = !!b.closest('#appbar');
  if (k === 'go') location.reload();
  else if (k === 'get') get(true);
  else if (k === 'x'){ if (!APP.next) ls('rail-noi', '1'); const q = $('#appbar'); q.dataset.x = APP.next ? 'go' : 'how'; q.hidden = true; }
  else if (k === 'ins' || k === 'how' && ask){ const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => 0); bar(); paint(); }
  else if (k === 'how'){ how = onbar ? true : !how; if (onbar && !$('#appst')) $('#body .back')?.click(); paint(); $('#panel').classList.add('open'); if (onbar) $('#appst')?.scrollIntoView({block:'start'}); }
});

/* ── 휴대폰의 뒤로 가기: 앱을 닫지 않고 목록으로 돌아간다 ── */
let dep = 0, skip = false; const body = $('#body');
new MutationObserver(() => { const inner = !!body.querySelector('.back'); if (inner && !dep){ dep = 1; history.pushState({d:1}, ''); } else if (!inner && dep && body.querySelector('.foot')){ dep = 0; skip = true; history.back(); } }).observe(body, {childList:true});
addEventListener('popstate', () => { if (skip){ skip = false; return; } dep = 0; body.querySelector('.back')?.click(); });

addEventListener('load', () => {
  start();
  if (new URLSearchParams(location.search).get('go') === 'route'){ const t = setInterval(() => { if (!$('#load')){ clearInterval(t); $('#rt').click(); } }, 150); setTimeout(() => clearInterval(t), 2e4); }
});
})();
