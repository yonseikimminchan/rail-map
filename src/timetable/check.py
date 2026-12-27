"""공공데이터포털 연결 시험. GitHub Actions에서 돌고, 결과를 check.json에 적는다.
인증키는 저장소 비밀값 DATA_GO_KR_KEY로만 받는다. 키가 든 주소나 오류 글은 어디에도 남기지 않는다."""
import datetime, json, os, pathlib, sys, time, urllib.error, urllib.parse, urllib.request
OUT = pathlib.Path(__file__).with_name('check.json')
BASE = os.environ.get('API_BASE', 'https://apis.data.go.kr')
raw = os.environ.get('DATA_GO_KR_KEY', '').strip()
KEY = urllib.parse.unquote(raw)                      # 'Encoding' 키를 넣어도 되게
FORMS = sorted({f for f in (raw, KEY, urllib.parse.quote(KEY, safe=''), urllib.parse.quote_plus(KEY), urllib.parse.quote(KEY)) if len(f) > 5}, key=len, reverse=True)
def scrub(s):
    s = str(s)
    for f in FORMS: s = s.replace(f, '***')
    return s[:400]
def call(path, **q):
    url = f'{BASE}/{path}?' + urllib.parse.urlencode({'serviceKey': KEY, **q})
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'rail-map'}), timeout=30) as r: code, body = r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e: code, body = e.code, e.read().decode('utf-8', 'replace')
    except Exception as e: return {'ok': False, 'error': scrub(type(e).__name__ + ': ' + str(getattr(e, 'reason', '')))}
    res = {'http': code, 'sec': round(time.time() - t, 1)}
    try: d = json.loads(body)
    except ValueError: return {**res, 'ok': False, 'body': scrub(' '.join(body.split()))}
    d = d.get('response', d); head, b = d.get('header') or {}, d.get('body') or {}
    items = b.get('items') or {}; items = items.get('item', []) if isinstance(items, dict) else items; items = items if isinstance(items, list) else [items]
    return {**res, 'ok': bool(items), 'result': scrub(head.get('resultMsg', '')), 'code': scrub(head.get('resultCode', '')), 'total': b.get('totalCount'), 'sample': json.loads(scrub(json.dumps(items[0], ensure_ascii=False))) if items and len(json.dumps(items[0], ensure_ascii=False)) < 390 else [scrub(k) for k in (items[0] if items else {})]}
def main():
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).date(); ymd = lambda n: (today - datetime.timedelta(days=n)).strftime('%Y%m%d')
    if not KEY: res = {'키': '없음. 저장소 비밀값 DATA_GO_KR_KEY가 비어 있습니다.'}
    else:
        res = {'코레일 운행계획': call('B551457/run/v2/travelerTrainRunPlan2', returnType='JSON', pageNo=1, numOfRows=2, **{'cond[run_ymd::EQ]': ymd(0)}),
               '코레일 운행정보': call('B551457/run/v2/travelerTrainRunInfo2', returnType='JSON', pageNo=1, numOfRows=2, **{'cond[run_ymd::EQ]': ymd(2)})}
        for svc, op in (('SubwayInfo', 'GetKwrdFndSubwaySttnList'), ('SubwayInfoService', 'getKwrdFndSubwaySttnList')):
            r = res['지하철 역 찾기'] = {**call(f'1613000/{svc}/{op}', _type='json', pageNo=1, numOfRows=5, subwayStationName='서면'), 'service': svc}
            if r['ok']:
                sid = r['sample'].get('subwayStationId') if isinstance(r['sample'], dict) else None
                if sid: res['지하철 시간표'] = call(f"1613000/{svc}/{'Get' if op[0] == 'G' else 'get'}SubwaySttnAcctoSchdulList", _type='json', pageNo=1, numOfRows=2, subwayStationId=sid, dailyTypeCode='01', upDownTypeCode='U')
                break
    OUT.write_text(json.dumps({'시각': datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).isoformat(timespec='seconds'), **res}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    assert not any(f in OUT.read_text(encoding='utf-8') for f in FORMS)
    for k, v in res.items(): print(k, '→', '정상' if isinstance(v, dict) and v.get('ok') else '확인 필요')
if __name__ == '__main__': main()
