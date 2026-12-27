/* 웹앱 전용: 내 위치. 파란 점(정확도 원, 방향)을 그리고, 따라가기를 켜면 움직일 때 지도가 함께 움직인다.
   위치는 이 기기 안에서만 쓰고 보내거나 저장하지 않는다(켜 두었는지만 기억한다) */
(() => {
'use strict';
const G = navigator.geolocation; if (!G || !isSecureContext) return;
const $ = s => document.querySelector(s), now = () => performance.now();
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let id = null, on = false, follow = false, fix = null, cur = null, at = 0, dir = null, dirAt = 0, raf = 0, wait = 0, cen = 0, tt = 0, own = false, first = false;
const M = () => window.__map;

const b = document.createElement('button'); b.id = 'loc'; b.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M18.5 3.5 3.5 9.8l6.4 2.3 2.3 6.4z"/></svg>';
const paint = () => { const s = !on ? 'off' : !fix ? 'wait' : follow ? 'follow' : 'on'; b.dataset.s = s; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', {off:'내 위치 보기', wait:'위치를 찾는 중, 누르면 취소', follow:'내 위치 끄기', on:'내 위치로 이동'}[s]); };
$('#ctl').prepend(b); paint();
const ts = document.createElement('div'); ts.id = 'toast'; ts.setAttribute('role', 'status'); ts.hidden = true; document.body.append(ts);
const say = (t, ms = 5000) => { ts.textContent = t; ts.hidden = false; clearTimeout(tt); tt = setTimeout(() => ts.hidden = true, ms); }; ts.onclick = () => ts.hidden = true;

b.onclick = () => { if (!on) start(true); else if (fix && !follow){ follow = true; center(true); } else stop(); paint(); };
function start(f){ on = true; follow = f; first = f; fix = cur = null; ls('rail-loc', '1'); watch(); compass(true); }
function stop(){ on = follow = false; fix = cur = dir = null; if (id != null) G.clearWatch(id); id = null; clearTimeout(wait); compass(false); ls('rail-loc', null); paint(); M().redraw(); }
function watch(){ if (id != null) G.clearWatch(id); clearTimeout(wait); wait = setTimeout(() => { if (on && !fix) say('위치를 찾는 중입니다. 지하에서는 오래 걸리거나 잡히지 않을 수 있습니다.'); }, 8000);
  id = G.watchPosition(got, fail, {enableHighAccuracy:true, maximumAge:5000, timeout:30000}); }
function fail(e){
  if (e.code === 1){ stop(); say(IOS ? '위치 권한이 꺼져 있습니다. 설정 앱의 위치 서비스에서 Safari(또는 철도 지도)를 허용한 뒤 다시 눌러 주세요.' : '위치 권한이 꺼져 있습니다. 휴대폰의 위치를 켜고, 브라우저의 사이트 설정에서 이 주소의 위치를 허용한 뒤 다시 눌러 주세요.', 12000); return; }
  if (!fix) say(e.code === 3 ? '아직 위치를 찾지 못했습니다. 하늘이 보이는 곳에서 더 잘 잡힙니다.' : '위치를 알 수 없습니다. 휴대폰의 위치가 켜져 있는지 확인해 주세요.', 7000);
  M().redraw();
}
function got(p){
  if (!on) return; const c = p.coords, n = {lo:c.longitude, la:c.latitude, acc:Math.max(3, c.accuracy || 50)};
  if (n.lo < 123.5 || n.lo > 132.2 || n.la < 32.8 || n.la > 39.2){ stop(); say('지금 위치가 이 지도의 범위(대한민국) 밖입니다.', 7000); return; }
  if (fix && n.acc > fix.acc * 4 && n.acc > 200 && now() - at < 15000) return; // 갑자기 크게 흐려진 값은 잠깐 무시
  if (c.speed > 1 && c.heading != null && isFinite(c.heading) && now() - dirAt > 1500) dir = c.heading; else if (!own && !(c.speed > 1)) dir = null; // 나침반이 없으면 움직이는 방향
  const was = cur; fix = n; at = now(); clearTimeout(wait); if (!ts.hidden && was == null) ts.hidden = true; paint();
  if (!was || M().calm.matches || document.hidden){ cur = {...n}; M().redraw(); if (first && follow){ first = false; center(true, true); } return; }
  cancelAnimationFrame(raf); const a = {...was}, t0 = now(); // 다음 자리로 부드럽게
  const step = t => { const u = Math.max(0, Math.min(1, (t - t0) / 700)); cur = {lo:a.lo + (n.lo - a.lo) * u, la:a.la + (n.la - a.la) * u, acc:a.acc + (n.acc - a.acc) * u}; M().redraw(); if (u < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step);
}
/* 내 위치를 보이는 지도의 가운데로. 처음에는 정확도에 맞춰 확대한다 */
const goal = () => M().wide() ? [innerWidth / 2 + 180, innerHeight / 2] : [innerWidth / 2, (innerHeight - M().peek()) / 2];
function center(fast, zoom){ const m = M(), p = fix; if (!p) return; let z = m.V.z; const far = z < 11; if (zoom || far){ const mpp = r => 40075016.7 * Math.cos(p.la * Math.PI / 180) / (256 * 2 ** r); z = Math.max(zoom ? z : 0, 14.6); while (z > 9 && p.acc / mpp(z) > 110) z -= .2; }
  const k = 2 ** (z - 12), [gx, gy] = goal(); m.fly(m.PX(p.lo) - (gx - innerWidth / 2) / k, m.PY(p.la) - (gy - innerHeight / 2) / k, z, fast ? 600 : 450, true); }
window.__pan = () => { if (follow){ follow = false; first = false; paint(); } };

window.__over = (g, at2, dark, top) => { // 정확도 원은 역과 이름 아래, 점은 맨 위
  if (!on || !cur) return; const [x, y] = at2(cur.lo, cur.la), old = now() - at > 45000, c = old ? '#8a939b' : '#1a73ff', r = Math.abs(at2(cur.lo, cur.la + cur.acc / 111320)[1] - y);
  if (!top){ if (r > 13){ g.beginPath(); g.arc(x, y, Math.min(r, 4000), 0, 7); g.fillStyle = old ? 'rgba(138,147,155,.14)' : dark ? 'rgba(90,160,255,.2)' : 'rgba(26,115,255,.13)'; g.fill(); g.lineWidth = 1; g.strokeStyle = old ? 'rgba(138,147,155,.5)' : 'rgba(26,115,255,.45)'; g.stroke(); } return; }
  if (dir != null && !old){ const a = (dir - 90) * Math.PI / 180, q = g.createRadialGradient(x, y, 6, x, y, 40); q.addColorStop(0, 'rgba(26,115,255,.6)'); q.addColorStop(1, 'rgba(26,115,255,0)'); g.beginPath(); g.moveTo(x, y); g.arc(x, y, 40, a - .52, a + .52); g.closePath(); g.fillStyle = q; g.fill(); }
  g.beginPath(); g.arc(x, y + 1, 12, 0, 7); g.fillStyle = 'rgba(0,0,0,.22)'; g.fill(); g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x, y, 7.6, 0, 7); g.fillStyle = c; g.fill();
  if (follow && !first){ const [gx, gy] = goal(); clearTimeout(cen); if (Math.hypot(x - gx, y - gy) > 4) cen = setTimeout(() => { if (follow && !M().busy()) center(false); else if (follow) M().redraw(); }, 180); }
};

/* 방향: 안드로이드는 나침반, 그 밖에는 움직이는 방향(coords.heading) */
function turn(e){ if (!e.absolute || e.alpha == null) return; const s = (screen.orientation && screen.orientation.angle) || 0, h = (720 - e.alpha + s) % 360, d = dir == null ? 99 : Math.abs((h - dir + 540) % 360 - 180); if (d < 3 || now() - dirAt < 70) return; own = true; dir = dir == null ? h : (dir + ((h - dir + 540) % 360 - 180) * .5 + 360) % 360; dirAt = now(); if (fix) M().redraw(); }
const compass = v => { if ('ondeviceorientationabsolute' in window) window[v ? 'addEventListener' : 'removeEventListener']('deviceorientationabsolute', turn); if (!v) own = false; };

document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden){ G.clearWatch(id); id = null; } else watch(); }); // 화면을 끄면 위치 찾기도 멈춘다
setInterval(() => { if (on && fix && now() - at > 45000 && !document.hidden) M().redraw(); }, 15000);
// 지난번에 켜 두었고 권한이 그대로면, 지도는 움직이지 않고 점만 다시 보여 준다
addEventListener('load', async () => { if (ls('rail-loc') !== '1') return; const p = await navigator.permissions?.query({name:'geolocation'}).catch(() => null); if (p?.state !== 'granted') return; const t = setInterval(() => { if (!$('#load')){ clearInterval(t); if (!on){ start(false); paint(); } } }, 150); });
window.__loc = () => ({on, follow, fix, dir});
})();
