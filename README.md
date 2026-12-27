# 전국 철도 노선 지도

수도권 전철과 지방 도시철도, KTX·일반열차, 공사·계획 노선을 실제 위치에 그린 지도이자 길찾기 웹앱입니다.

- 앱 주소: https://yonseikimminchan.github.io/rail-map/
- 홈 화면에 추가하면 인터넷 없이도 볼 수 있습니다. 새 판은 바뀐 파일만 받아 자동으로 바뀝니다.
- 내 위치는 기기 안에서 점을 그리는 데만 쓰고, 보내거나 저장하지 않습니다.
- 계정은 없습니다. 켜고 끈 노선과 보던 자리는 그 기기에만 저장합니다.

## 고치는 곳

| 무엇을 | 어디서 |
| --- | --- |
| 지도 그리기, 목록, 길찾기 화면 | `app.js` |
| 길찾기 계산(화면과 무관) | `route.js` |
| 화면 틀과 모양 | `src/page.html` |
| 오프라인·업데이트·설치 안내(웹앱 전용) | `web.js`, `src/web.css`, `sw.js` |
| 요금 계산과 요금 체계표 | `fare.js`, `data/fare.json`(`src/data-build/`의 `mkfare.py` → `mktab.py`(한국철도공사 운임표 엑셀) → `fitfare.js` 순서로 만든다) |
| 내 위치 표시(웹앱 전용) | `loc.js` |
| 노선·역 | `data/rail.json` |
| 역간·환승 시간, 급행 | `data/time.json` |
| 바탕 지도와 시·군·구 이름(누르면 구역 칠하기), 신도시·공공주택지구 | `data/base.json`(시·군·구 경계와 이름은 `src/data-build/base3.py`), `data/zones.json` |
| 아이콘 | `src/icons.py` |

`index.html`, `app.webmanifest`, `files.json`은 자동으로 만들어지므로 직접 고치지 않습니다. `data/time.json`은 `data/rail.json`의 역 순서와 이어져 있어, 역을 더하거나 빼면 함께 새로 만들어야 합니다.
공공데이터포털 연결은 `src/timetable/`(지금은 연결 시험 `check.py`)과 `.github/workflows/timetable.yml`에 있습니다. 인증키는 저장소 비밀값 `DATA_GO_KR_KEY`에만 두고, 코드·이슈·대화에 적지 않습니다.

`src/data-build/`는 자료를 만들 때 쓴 스크립트 기록입니다. 원본 공공데이터가 따로 있어야 돌아갑니다.

## 새 판 내기

```
python3 src/build.py --note "무엇이 바뀌었는지 한 줄"
python3 src/test/offline_update.py
git add -A && git commit -m "…" && git push
```

`main`에 올리면 GitHub Pages가 게시합니다. `--note`에 적은 문장이 앱의 업데이트 알림에 나옵니다. Claude 아티팩트에 올릴 파일은 `--artifact 폴더`를 붙이면 함께 만들어집니다.

처음 한 번은 저장소의 Settings → Pages에서 Deploy from a branch, `main`, `/ (root)`를 고릅니다.

## 자료 출처

- 바탕 지도와 일부 선로·역 위치: © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). 여기서 나온 `data/`의 자료도 같은 조건을 따릅니다.
- 역 위치·선로: 국가철도공단, 서울교통공사 공공데이터
- 행정구역 경계: 통계청 통계지리정보서비스
- 역간 시간과 급행 정차역: 서울시 열차시각표(1~9호선), 나무위키 ‘표정속도’의 구간별 소요시간
- 환승 시간: 서울교통공사 환승역거리 소요시간 정보
- 공사·계획 노선: 제4차 국가철도망 구축계획 고시, 제5차 계획(안) 공청회 자료, 지자체 도시철도망 계획

소요시간은 열차를 기다리는 시간을 뺀 추정값이고, 계획 노선의 위치와 시기는 바뀔 수 있습니다.
