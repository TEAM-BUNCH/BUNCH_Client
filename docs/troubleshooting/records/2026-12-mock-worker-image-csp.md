# 웹 미리보기에서 피드백 첨부 사진만 보이지 않던 문제

- 분류: 장애
- 날짜: 2026-12-21
- 관련: PR #875, `apps/web/src/shared/config/securityHeaders.mjs`(`mockWorkerSecurityHeaders`), `apps/web/next.config.mjs`

## 증상

웹 미리보기의 피드백 수신함에서 글과 완료 상태는 나오고 첨부 사진 자리만 비어 있었다.

## 원인

1. 웹 미리보기는 가짜 서버(MSW)를 켠다. MSW 서비스 워커는 처리하지 않는 이미지 요청도 받아 `fetch`로 다시 보낸다.
2. 워커의 `fetch`에는 페이지의 `img-src`가 아니라 워커 파일 응답의 `connect-src`가 적용된다.
3. `img-src`는 `https:` 전체를 허용하지만 `connect-src`는 정해진 출처만 허용한다. 사진 저장소 출처는 그 목록에 없었다.

미리보기에서 `connect-src`에 없는 외부 이미지를 불러 확인했다. 워커를 거치면 실패하고, 워커가 없는 상태에서는 표시됐다.

## 해결

- 가짜 서버 빌드의 `/mockServiceWorker.js` 응답만 `connect-src`에 `https:`를 허용한다. 페이지와 운영 빌드의 CSP는 그대로다.
- 워커 주소의 버전을 워커 파일의 CSP로 계산한다. 그래서 이 값이 바뀌면 기존 브라우저도 새 워커를 설치한다.

버린 대안:

- 사진 저장소 주소를 `connect-src`에 추가: 페이지 CSP까지 넓어지고, 저장소가 바뀌면 다시 막힌다.
- `mockServiceWorker.js`에서 이미지 요청 건너뛰기: MSW가 생성하는 파일이라 버전을 올릴 때 수정이 사라진다.

## 검증

- 로컬 운영 빌드(가짜 서버)의 Chromium에서 워커를 거친 외부 이미지가 표시됐다. 같은 주소로 페이지가 직접 보낸 `fetch`는 계속 막혔다.
- `securityHeaders.test.ts`와 `e2e/web/security-headers.spec.ts`가 워커 파일에만 `https:`가 붙는지 확인한다.
- 실제 피드백 사진은 미리보기 배포 뒤에 확인한다(미측정).

## 재발 방지 / 후속 작업

- 가짜 서버 빌드에서만 외부 리소스가 막히면 페이지 CSP보다 워커 파일 응답의 CSP를 먼저 확인한다.
