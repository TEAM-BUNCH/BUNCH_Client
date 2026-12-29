# 페이지: 회원 이용 제한

## 메타데이터

- Route: `/suspended`(`apps/web/src/app/(app)/suspended/page.tsx`)
- Status: UI와 가짜 서버 연동 구현됨(#914), 하단 버튼 동작과 앱을 쓰는 중 받은 제한의 안내 창 연결됨(#916). 실서버 연동은 별도 이슈다. 실기기 검증 전.
- 디자인 출처: Figma `HcZ9GzQSAUuKyTG9L1kayU` 기간제 `13128:48987`, 영구 `13128:49651`, 하단 버튼 `13521:55803`. 기능 spec은 `docs/specs/login-signup.md` 「회원 이용 제한 (1.6.1~1.6.2)」.

## 목적과 범위

### 포함

- 이용 제한된 회원에게 제한 유형(기간제·영구), 다시 이용할 날(기간제), 시작일, 사유, 기간, 제한 내용을 보여 준다. 사유는 서버 코드 5종을 앱 문구로 바꿔 그린다(`constants/suspension.ts`).
- 사유 아래 「서비스 이용약관 보기」는 MY의 서비스 이용약관 원문(`/my/terms/service`)으로 간다.
- 하단 탭·헤더·뒤로가기가 없는 전체 화면이다. 본문만 스크롤하고 하단 버튼 묶음은 고정이다.
- 하단 「문의하기」는 마이페이지와 같은 문의 확인 창(`useContactDialog`), 「로그아웃」은 마이페이지와 같은 로그아웃 확인 창(`shared/hooks/useLogoutDialog.tsx`, 성공하면 로그인 화면을 새로 엶), 「탈퇴하기」는 탈퇴 안내(`/my/withdrawal`)로 간다(1.6.2). 탈퇴 안내의 뒤로가기는 기록을 되돌려 이 화면으로 온다(기록이 없으면 MY로 가려다 가드가 이 화면으로 보냄). 그 뒤 흐름(관리자 권한 넘기기 포함)은 MY와 같다. iOS에서 이 화면은 첫 화면 WebView라, 로그아웃·탈퇴 성공 뒤에는 MY와 달리 「화면을 바꾸는 중」 덮개 없이 로그인 화면을 새로 연다(`nativeShellTab()`이 탭일 때만 덮음). 첫 화면에서 덮으면 화면 맥락이 바뀌지 않아 쉘이 걷지 못하고 6초 상한까지 남기 때문이다(PR #953 리뷰).
- 앱을 쓰는 중 요청이 제한으로 거절되면 지금 화면 위에 「서비스 이용이 제한되었어요」 안내 창을 띄우고 「확인」 뒤 이 화면으로 보낸다(`hooks/useMemberSuspendedNotice.tsx`, 아래 「앱을 쓰는 중 제한」).

### 범위 외

- 실서버 연동과 생성 타입(별도 이슈).

## Route와 접근

- 접근: `AuthGate`(`lib/accessPolicy.ts`). 세션 확인(`GET /members/me/onboarding`)이 403 `USER_008`이면 `SUSPENDED_SESSION`으로 두고 로그아웃하지 않는다. 제한 회원은 `/suspended`, `/my/terms/service`, `/my/withdrawal` 아래(탈퇴 안내·관리자 권한 넘기기)만 열 수 있고, 그 밖의 경로(`/`·초대 보관 포함)는 `/suspended`로 보낸다. 가입 완료 회원이 `/suspended`에 오면 로그인 뒤 도착지로 보낸다.
- 쉘: 뒤로 가기로 웹 기록을 되돌리지 않고(`NO_BACK_PATHS`), 탭 화면이었으면 첫 WebView로 돌아간다(`TAB_EXIT_PATHS`).
- 모션: 약관 원문(`/my/terms/service`, 전환 id `MY_PATHS.transitionIds.terms`)·탈퇴 안내와 오갈 때는 MY 하위 화면과 같은 미는 slide(`pushSlide`)다(`AppTransitions`, 화면설계서에 전환 정의 없음). 그 밖의 화면에서 이 화면으로 올 때(쓰는 중 제한 안내의 「확인」, 로그인 직후)는 전환이 없다. iOS 탭 화면에서는 이 화면에 닿으면 쉘이 탭 화면을 끝내 웹 전환이 보이지 않기 때문이다(사용자 결정 #916, 아래 「앱을 쓰는 중 제한」).

## 상태와 흐름

- Loading: `GET /members/me/suspension`을 받는 동안 숨김 `role="status"`가 「이용 제한 정보를 불러오는 중이에요」를 알리고, 1초(`LATE_OVERLAY_MS`)를 넘기면 `PageLoading`으로 덮는다. 내용은 그리지 않는다.
- Success: 기간제는 「서비스 이용이 제한되었어요」와 「YYYY년 M월 D일 00:00부터 다시 이용할 수 있어요.」, 기간 「N일 (시작 - 끝 23:59)」. 영구는 「서비스 이용이 영구 제한되었어요」와 기간 「영구」. 날짜는 한국 시간 기준이다(서버 `endsAt`은 N일째 23:59:59 KST, 다시 이용은 다음 날 00:00으로 표시해 1초 차이가 있다).
- Error·retry: 실패하면 다른 화면의 조회 실패와 같은 안내(`PageErrorContent`, 「일시적인 오류가 발생했어요. 다시 시도해 주세요」 `role="alert"`)와 「다시 시도」를 본문에 두고, 하단 버튼은 남긴다(실패가 이어져도 로그아웃·탈퇴로 나갈 수 있게). 유형을 몰라 제목을 정할 수 없어 낭독용 제목만 둔다. 다시 시도하는 동안은 덮개 없이 버튼을 그대로 두고 `aria-busy`만 켜며(초점 유지), 받는 중에 또 눌러도 다시 보내지 않는다. 다시 시도에 성공하면 초점을 내용 제목(`h1`)으로 옮긴다(처음 불러올 때는 옮기지 않음). 앱으로 돌아와도(포커스) 다시 받는다. 내용을 그린 뒤 다시 받기만 실패하면 내용을 그대로 둔다. 명세 1.6.1은 토스트만 정했는데, 다른 화면과 맞추기로 했다(사용자 결정 2026-12-25, 토스트 없음).
- 제한 해제: 응답이 null이면 같은 조회(queryFn) 안에서 세션 확인을 다시 읽어 가드가 도착지로 보낸다. 다시 읽기가 실패하거나 세션 확인이 여전히 제한이면 실패와 같게 다룬다(덮개에 갇히지 않게). 이 실패는 던지지 않고 조회 결과 값으로 돌려준다. 던지면 제한 조회째 재시도해 세션 query의 재시도와 곱해지고, 세션 query가 이미 보고한 실패를 Sentry에 또 보고하기 때문이다. 다음에 제한 정보를 다시 받으면(다시 시도·앱 복귀) 또 시도한다.

### 앱을 쓰는 중 제한(1.6.1)

- 어떤 요청이든 403 `USER_008`이면 요청 클라이언트(`bffApi`의 `beforeError`)가 `shared/lib/memberSuspension`에 알린다. Query를 거치지 않는 요청도 같다. 안내 창을 띄울 수 있을 때(회원 화면을 쓰던 중)는 공통 mutation 실패 토스트를 띄우지 않는다. 이미 이용 제한 화면들에서 받은 거절은 안내 창 없이 공통 실패 토스트로 알린다(`queryClient`, 실서버의 관리자 권한 넘기기 거절이 조용히 끝나지 않게).
- `AuthGate`가 이번 방문에서 회원 화면을 쓰던 중이었으면 지금 화면 위에 안내 창(`Dialog`, `alertdialog`)을 띄운다. 「서비스 이용이 제한되었어요」 / 「운영정책 위반으로 서비스 이용이 제한되었어요. 자세한 내용을 확인해 주세요.」 / 「확인」 하나이고, 바깥·ESC·뒤로가기로 닫히지 않는다. 여러 요청이 함께 거절돼도 한 번이다. 열려 있던 시트·대화상자(z-40) 위(z-50)다.
- 「확인」은 세션을 이용 제한으로 바꿔 가드가 `/suspended`로 `replace`한다. 열린 창은 화면을 떠나며 닫히고(`useScreenOverlay`), 겹쳐 띄운 사진 상세는 주소가 바뀌면 사라지며, iOS 탭 WebView는 `TAB_EXIT_PATHS`로 끝난다. 탭 화면에서는 옮기기 전에 쉘이 화면을 덮고(`coverContextSwitch`, 로그아웃·탈퇴와 같은 「화면을 바꾸는 중」 덮개) 이 화면이 제한 정보까지 다 그리면 제자리 페이드 한 번으로 걷는다. 덮개가 잡힐 때까지 안내 창은 그대로 두고 「확인」만 잠근다(먼저 닫으면 덮이기 전 뒤 화면이 잠깐 비침, PR #953 리뷰). 첫 화면 WebView에서는 덮지 않는다(화면 맥락이 바뀌지 않아 걷을 신호가 없음). 옮기는 동안은 다른 가드 이동처럼 로딩이다.
- 세션 확인이 먼저 제한으로 바뀌어도(앱 복귀 때 세션을 다시 읽는 경우) 안내를 띄운 동안과 「확인」 뒤 덮기·세션 변경을 마칠 때까지는 옮기지 않는다. 그사이 다시 거절돼도 안내를 또 띄우지 않는다(신호는 마친 뒤에 지움). 덮기를 기다리는 사이 세션이 끝나 비로그인이 됐으면 이용 제한으로 바꾸지 않아 로그인 화면으로 간다(`useMarkSessionSuspended`, PR #953 리뷰). 이미 끝난 세션 확인만 거른다. 바꾸는 순간 아직 받는 중인 세션 확인은 끊겨 이전 값(회원)으로 돌아가므로 이용 제한 화면으로 가고, 다음 세션 확인에서 로그인 화면으로 바로잡힌다. 받는 중인 확인을 기다리면 늦게 온 회원 응답이 이용 제한을 덮던 문제가 되살아나 기다리지 않는다.
- 앱을 열 때·로그인 직후·이미 이용 제한 화면들(약관 원문·탈퇴 안내 포함)에서 받은 거절에는 띄우지 않는다. 앱을 열 때와 로그인 직후는 바로 이 화면이다(1.6.1·1.2.7).

## 데이터 의존성

- Query: `useMySuspension`(`queries/suspension.ts`, key `authKeys.suspension()`, 저장 캐시 대상 아님). `staleTime` 0이라 화면에 들어올 때와 앱으로 돌아올 때마다 다시 받는다(해제 확인에 실패한 화면도 복귀하면 다시 시도). 응답은 `type`별 모양(`z.discriminatedUnion`)으로 검사해 영구 ⇔ `endsAt` null을 확인하고, 같은 스키마에서 타입을 얻는다(`api/suspension.ts`).
- 세션 query(`sharedKeys.session()`)는 제한 상태면 staleTime 0이라 앱 복귀 때마다 다시 확인한다.

## UI와 접근성

- Component mapping: `PageShell`(bottom slot), `PageLoading`, `PageErrorContent`(실패, `PageErrorState`의 본문), `next/image` 금지 그래픽 72×72(장식, `alt=""`), `TextButtonUnderline`(약관 링크), `TextButton` sm(하단 버튼, 「탈퇴하기」도 디자인 시스템 글자 버튼이라 버튼으로 두고 누르면 `router.push`), 쓰는 중 제한 안내는 `Dialog`(`AppUpdateDialog`의 닫을 수 없는 창과 같은 방식).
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

- [x] 관련 test: `SuspensionScreen.test.tsx`(하단 버튼 포함), `lib/suspensionPeriod.test.ts`, `api/suspension.test.ts`, `lib/accessPolicy.test.ts`, `AuthGate.test.tsx`, `AuthGate.suspendedNotice.test.tsx`(쓰는 중 제한 안내), `queries/session.test.tsx`(로그아웃 뒤 같은 계정 재로그인), `shared/api/client/browserClient.test.ts`, `shared/query/queryClient.test.ts`, `mocks/handlers/suspension.test.ts`
- [x] 헤드리스 Chromium(375×812, 가짜 서버 `suspended-temporary`·`suspended-permanent`)에서 기간제·영구·실패 화면을 Figma 배치와 대조함
- [ ] 실기기: 쉘 뒤로 가기 차단, 탭 WebView 종료, safe area(미검증)

## 확인할 항목

- 글자 대비 (디자인 확인): 하단 버튼과 시작일의 `text-quaternary`(#969AA0)는 흰 바탕 대비 약 2.8:1로 4.5:1에 못 미친다. Figma 값 그대로 두었다.
- 관리자 권한 넘기기 (실서버 연동): 실서버는 제한 회원의 멤버 목록·권한 이전을 아직 403으로 거절한다(BUNCH_Server#337·#343). 가짜 서버만 명세대로 받는다(#916).
- 화면이 직접 띄우는 실패 토스트 (후속, 사용자 결정 #916): 공통 실패 토스트만 안내 창과 함께 띄우지 않는다. MY 프로필 불러오기 실패(`MyRoute`), 작성 중 번들 삭제 권한 없음(`BunchHome`), 번들 사진 고르기 실패(`useDraftPicks`)처럼 화면이 직접 띄우는 토스트는 안내 창과 함께 뜰 수 있다. 안내 창이 위를 덮어 사용은 막지 않아 이번에는 그대로 둔다.
- 쓰는 중 제한 안내 (실기기): 쉘 뒤로 가기로 닫히지 않는지, 탭 WebView에서 「확인」 뒤 첫 WebView로 돌아가는지 확인 전이다.
