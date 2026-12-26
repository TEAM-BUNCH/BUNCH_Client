# 페이지: 회원 이용 제한

## 메타데이터

- Route: `/suspended`(`apps/web/src/app/(app)/suspended/page.tsx`)
- Status: UI와 가짜 서버 연동 구현됨(#914). 하단 「문의하기 | 로그아웃 | 탈퇴하기」는 배치만 있고 동작은 #916이다. 실서버 연동은 별도 이슈다. 실기기 검증 전.
- 디자인 출처: Figma `HcZ9GzQSAUuKyTG9L1kayU` 기간제 `13128:48987`, 영구 `13128:49651`, 하단 버튼 `13521:55803`. 기능 spec은 `docs/specs/login-signup.md` 「회원 이용 제한 (1.6.1~1.6.2)」.

## 목적과 범위

### 포함

- 이용 제한된 회원에게 제한 유형(기간제·영구), 다시 이용할 날(기간제), 시작일, 사유, 기간, 제한 내용을 보여 준다. 사유는 서버 코드 5종을 앱 문구로 바꿔 그린다(`constants/suspension.ts`).
- 사유 아래 「서비스 이용약관 보기」는 MY의 서비스 이용약관 원문(`/my/terms/service`)으로 간다.
- 하단 탭·헤더·뒤로가기가 없는 전체 화면이다. 본문만 스크롤하고 하단 버튼 묶음은 고정이다.

### 범위 외

- 하단 버튼 동작과 사용 중 제한 Dialog(#916). 지금은 누를 수 있지만 아무 일도 하지 않는다.
- 실서버 연동과 생성 타입(별도 이슈).

## Route와 접근

- 접근: `AuthGate`(`lib/accessPolicy.ts`). 세션 확인(`GET /members/me/onboarding`)이 403 `USER_008`이면 `SUSPENDED_SESSION`으로 두고 로그아웃하지 않는다. 제한 회원은 `/suspended`와 `/my/terms/service`만 열 수 있고, 그 밖의 경로(`/`·초대 보관 포함)는 `/suspended`로 보낸다. 가입 완료 회원이 `/suspended`에 오면 로그인 뒤 도착지로 보낸다.
- 쉘: 뒤로 가기로 웹 기록을 되돌리지 않고(`NO_BACK_PATHS`), 탭 화면이었으면 첫 WebView로 돌아간다(`TAB_EXIT_PATHS`).
- 모션: 약관 원문(`/my/terms/service`, 전환 id `MY_PATHS.transitionIds.terms`)과 오갈 때는 MY에서 약관 원문으로 갈 때와 같은 미는 slide(`pushSlide`)다(`AppTransitions`, 화면설계서에 전환 정의 없음). 그 밖의 진입은 규칙이 없어 기본 전환이다.

## 상태와 흐름

- Loading: `GET /members/me/suspension`을 받는 동안 숨김 `role="status"`가 「이용 제한 정보를 불러오는 중이에요」를 알리고, 1초(`LATE_OVERLAY_MS`)를 넘기면 `PageLoading`으로 덮는다. 내용은 그리지 않는다.
- Success: 기간제는 「서비스 이용이 제한되었어요」와 「YYYY년 M월 D일 00:00부터 다시 이용할 수 있어요.」, 기간 「N일 (시작 - 끝 23:59)」. 영구는 「서비스 이용이 영구 제한되었어요」와 기간 「영구」. 날짜는 한국 시간 기준이다(서버 `endsAt`은 N일째 23:59:59 KST, 다시 이용은 다음 날 00:00으로 표시해 1초 차이가 있다).
- Error·retry: 실패하면 다른 화면의 조회 실패와 같은 안내(`PageErrorContent`, 「일시적인 오류가 발생했어요. 다시 시도해 주세요」 `role="alert"`)와 「다시 시도」를 본문에 두고, 하단 버튼은 남긴다(실패가 이어져도 로그아웃·탈퇴로 나갈 수 있게). 유형을 몰라 제목을 정할 수 없어 낭독용 제목만 둔다. 다시 시도하는 동안은 덮개 없이 버튼을 그대로 두고 `aria-busy`만 켜며(초점 유지), 받는 중에 또 눌러도 다시 보내지 않는다. 다시 시도에 성공하면 초점을 내용 제목(`h1`)으로 옮긴다(처음 불러올 때는 옮기지 않음). 앱으로 돌아와도(포커스) 다시 받는다. 내용을 그린 뒤 다시 받기만 실패하면 내용을 그대로 둔다. 명세 1.6.1은 토스트만 정했는데, 다른 화면과 맞추기로 했다(사용자 결정 2026-12-25, 토스트 없음).
- 제한 해제: 응답이 null이면 같은 조회(queryFn) 안에서 세션 확인을 다시 읽어 가드가 도착지로 보낸다. 다시 읽기가 실패하거나 세션 확인이 여전히 제한이면 실패와 같게 다룬다(덮개에 갇히지 않게). 이 실패는 던지지 않고 조회 결과 값으로 돌려준다. 던지면 제한 조회째 재시도해 세션 query의 재시도와 곱해지고, 세션 query가 이미 보고한 실패를 Sentry에 또 보고하기 때문이다. 다음에 제한 정보를 다시 받으면(다시 시도·앱 복귀) 또 시도한다.

## 데이터 의존성

- Query: `useMySuspension`(`queries/suspension.ts`, key `authKeys.suspension()`, 저장 캐시 대상 아님). `staleTime` 0이라 화면에 들어올 때와 앱으로 돌아올 때마다 다시 받는다(해제 확인에 실패한 화면도 복귀하면 다시 시도). 응답은 `type`별 모양(`z.discriminatedUnion`)으로 검사해 영구 ⇔ `endsAt` null을 확인하고, 같은 스키마에서 타입을 얻는다(`api/suspension.ts`).
- 세션 query(`sharedKeys.session()`)는 제한 상태면 staleTime 0이라 앱 복귀 때마다 다시 확인한다.

## UI와 접근성

- Component mapping: `PageShell`(bottom slot), `PageLoading`, `PageErrorContent`(실패, `PageErrorState`의 본문), `next/image` 금지 그래픽 72×72(장식, `alt=""`), `TextButtonUnderline`(약관 링크), `TextButton` sm(하단 버튼).
- 제목: 보이는 `h1`(실패 시 숨김 `h1` 「서비스 이용 제한」)에 `tabIndex={-1}`로 화면 이동 초점을 받는다. 상세 세 칸은 `h2`. 하단 버튼은 `role="group"`(이름 「계정」)이고 구분선은 낭독에서 뺀다.
- 긴 텍스트: 본문 `break-keep`, 좌우 16px. 375px에서 가로 넘침 없음.

| Figma            | 값                                 | 사용한 토큰·utility                                          |
| ---------------- | ---------------------------------- | ------------------------------------------------------------ |
| 상단·묶음 간격   | 위 12, 아래 28, 묶음 사이 28       | `pt-s6 pb-s13 gap-s13`                                       |
| 제목·설명·시작일 | Title-1-Bold, Body-2-Medium, 12/16 | `typography-title-1-bold`·`body-2-medium`·`caption-1-medium` |
| 구분 띠          | 높이 8                             | `bg-surface-secondary h-2`                                   |
| 상세 칸          | Body-1-SemiBold, Body-3-Regular    | `typography-body-1-semi-bold`·`body-3-regular`, `gap-s3`     |
| 하단 버튼        | 버튼 사이 8, 세로선 1×16, 위아래 8 | `gap-s4 pt-s4 pb-s4`, `h-4 w-px`                             |

## 검증

- [x] 관련 test: `SuspensionScreen.test.tsx`, `lib/suspensionPeriod.test.ts`, `api/suspension.test.ts`, `lib/accessPolicy.test.ts`, `AuthGate.test.tsx`, `mocks/handlers/suspension.test.ts`
- [x] 헤드리스 Chromium(375×812, 가짜 서버 `suspended-temporary`·`suspended-permanent`)에서 기간제·영구·실패 화면을 Figma 배치와 대조함
- [ ] 실기기: 쉘 뒤로 가기 차단, 탭 WebView 종료, safe area(미검증)

## 확인할 항목

- 글자 대비 (디자인 확인): 하단 버튼과 시작일의 `text-quaternary`(#969AA0)는 흰 바탕 대비 약 2.8:1로 4.5:1에 못 미친다. Figma 값 그대로 두었다.
- 하단 버튼 (#916): 동작이 없어 이 화면만으로는 출시할 수 없다.
