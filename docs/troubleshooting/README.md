# Troubleshooting History

원인을 확인하고 해결한 문제와, 측정으로 확인한 성능 개선을 기록한다. 다음 사람이 같은 증상을 만났을 때 원인과 버린 대안부터 찾게 하려는 것이다.

## 기록 대상

| 분류      | 기록하는 것                                                                       |
| --------- | --------------------------------------------------------------------------------- |
| 장애      | 원인을 확인하고 고친 버그. 실기기·운영·QA에서 제보된 것과 CI에서만 나는 실패 포함 |
| 성능      | 기준선을 재고 고친 뒤 같은 조건으로 다시 잰 개선                                  |
| 환경·도구 | 빌드·CI·측정 도구에서 결과를 잘못 읽게 만드는 함정                                |

- 원인을 확인하지 못한 추측, 오타·문구 수정 같은 일회성 변경은 기록하지 않는다.
- 같은 문제가 기존 기록에 있으면 새로 만들지 않고 그 기록을 갱신한다.

## 쓰는 법

1. `records/YYYY-MM-short-title.md`로 만들고 `.agents/templates/troubleshooting.md`를 쓴다. 날짜는 해결을 머지한 달이다.
2. 증상, 원인, 해결, 검증, 재발 방지를 나눠 쓴다. 해결에는 검토했다가 버린 대안과 이유를 함께 쓴다.
3. 검증에는 측정 조건(빌드, 기기, 네트워크, 횟수)과 전후 값을 쓴다. 재지 않았으면 `미측정`이라고 쓰고 잴 방법을 남긴다.
4. 이슈·PR 번호와 관련 결정 기록을 링크한다. 규칙 문서(`docs/workflows/performance.md` 등)에 남긴 수치는 이 기록을 링크한다.
5. 아래 「기록 목록」에 한 줄을 추가한다.

## 외부 요인으로 아직 풀 수 없는 문제

우리 코드만으로 해결할 수 없는 OS·브라우저 정책, 라이브러리 한계, 백엔드·기획 쪽 계약 불일치는 같은 `records/`에 같은 템플릿으로 남기되, 맨 위에 상태를 적는다.

- 상태는 `open`, `monitoring`, `resolved`, `wontfix` 중 하나다. 외부 조치가 필요하면 담당 주체와 다음 확인 시점을 적는다.
- 재현 절차와 관찰 근거가 있어야 한다. 코드를 더 짜면 우리 힘으로 끝나는 일은 기록하지 않고 issue로 둔다.
- 해결되면 지우지 않고 상태와 해결일을 갱신한다. 같은 문제가 다시 나오면 새 문서를 만들기 전에 기존 기록의 조건과 임시 대응부터 확인한다.
- 증상, 영향, 임시 대응, 해소 조건을 추가로 적는다.

## 기록 목록

| 기록                                                                                            | 분류      | 한 줄 요약                                                                                             |
| ----------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------ |
| [2026-11-maestro-ci-only-failures](./records/2026-11-maestro-ci-only-failures.md)               | 환경·도구 | 쉘 E2E가 CI에서만 실패하거나 시간 상한에 걸리던 원인 다섯 가지                                         |
| [2026-11-persisted-first-page](./records/2026-11-persisted-first-page.md)                       | 성능      | 앱을 다시 열 때 피드·사진함 첫 내용 962→667ms, 966→663ms                                               |
| [2026-11-logged-out-session-check](./records/2026-11-logged-out-session-check.md)               | 성능      | 비로그인 첫 진입 요청 3→2번, 로그인 도착 1268→971ms                                                    |
| [2026-11-web-first-load-weight](./records/2026-11-web-first-load-weight.md)                     | 성능      | 폰트 2,009→1,287KB, 로그인 첫 JS 621→486KB, 화면별 LCP 약 4초 단축                                     |
| [2026-11-signed-photo-url-expiry](./records/2026-11-signed-photo-url-expiry.md)                 | 장애      | 켜 둔 앱에서 만료된 사진 주소로 사진함 칸이 회색으로 굳던 문제                                         |
| [2026-11-ios-swipe-back-replay](./records/2026-11-ios-swipe-back-replay.md)                     | 장애      | iOS 스와이프 뒤로 가기 뒤 웹 전환이 한 번 더 재생되고 흰 화면이 보이던 문제                            |
| [2026-12-per-tab-query-cache](./records/2026-12-per-tab-query-cache.md)                         | 장애      | 다른 탭에서 콕한 장소가 「콕한 장소」 화면에 바로 보이지 않던 문제                                     |
| [2026-12-bundle-metric-across-bundlers](./records/2026-12-bundle-metric-across-bundlers.md)     | 환경·도구 | Turbopack 전환 뒤 공통 첫 로드 JS가 2.4배로 보였지만 실제 전송량은 줄었던 일                           |
| [2026-12-landing-scroll-jank](./records/2026-12-landing-scroll-jank.md)                         | 성능      | 랜딩 01의 프레임 95% 경계 83→33ms, 첫 방문 최장 멈춤 1.1→0.4초(CPU 4배 감속)                           |
| [2026-12-landing-ios-safari-edges](./records/2026-12-landing-ios-safari-edges.md)               | 장애      | iPhone Safari가 고정 장면을 상태 표시줄·주소창 칸에 그리지 않아 가장자리 흐림으로 대응, 끝 스크롤 수정 |
| [2026-12-upload-background-false-failure](./records/2026-12-upload-background-false-failure.md) | 장애      | 백그라운드에 다녀오면 다 올라간 사진을 「올리지 못했어요」로 세던 문제                                 |
| [2026-12-mock-worker-image-csp](./records/2026-12-mock-worker-image-csp.md)                     | 장애      | 웹 미리보기에서 피드백 첨부 사진만 서비스 워커의 CSP에 막히던 문제                                     |
| [2026-12-live-overlay-react-compiler](./records/2026-12-live-overlay-react-compiler.md)         | 장애      | React Compiler가 결과를 굳혀 열린 전환 시트가 목록 변경을 반영하지 않던 문제                           |
| [2026-12-ios26-hidden-tab-warm-up](./records/2026-12-ios26-hidden-tab-warm-up.md)               | 장애      | iOS 26.1 이상에서 숨은 탭을 미리 그리지 않아 처음 누른 탭이 비어 보이던 문제                           |
| [2027-01-shell-upload-first-wait](./records/2027-01-shell-upload-first-wait.md)                 | 성능      | iOS 앱 사진 20장 업로드의 첫 주소 요청 1.65→0.53초, 마지막 주소 요청 2.99→2.24초                       |
