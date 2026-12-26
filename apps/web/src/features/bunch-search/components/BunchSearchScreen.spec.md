# 페이지: 번치 검색

## 메타데이터

- Route: `/bunches/search?q=`(`apps/web/src/app/(app)/bunches/search/page.tsx`, #907). 하단 탭 없음, 검색 엔진 제외(noindex)
- 접근: 로그인 필요(authenticated, `(app)` 그룹). 페이지 guard는 없다
- 소유: `features/bunch-search`. 피드·번치 홈 주소는 route-local `BunchSearchRoute`가 조합해 넘긴다
- Status: 가짜 서버 기준 화면 완성. 실서버 연동, 팔로우 버튼, 피드 헤더 연결은 후속
- 기능명세: 피드 6.4(`docs/specs/feed.md`)
- 디자인 출처: Figma 번치 검색 `13139:57840`(최근 검색), `13145:58681`(결과 없음), `13177:52657`(실패)

## 목적과 범위

### 포함

- 번치 이름 검색: 입력 400ms 뒤 자동 검색(기획에 값이 없어 위치 검색 시트와 맞춤), 엔터·검색 키는 바로 검색하고 키보드를 내린다
- 검색어를 바꿔 새 결과를 받는 동안은 이전 결과(또는 결과 없음)를 그대로 둔다(스켈레톤이 깜빡이지 않게. 지금 번치(명의)가 바뀌면 이전 결과를 두지 않고 새로 받는다). 그동안 스크린 리더에는 「검색하고 있어요」를 알린다. 검색어가 바뀌면 맨 위부터 보이고, 이전 결과에서 저장한 스크롤 위치(`pageScroll`)는 지운다. 처음 그릴 때와 뒤로 돌아올 때는 저장한 위치로 복원한다
- 검색어는 앞뒤 공백을 뺀 NFC 기준 코드포인트 12자까지(서버 규칙과 같음). 넘는 입력은 잘라 낸다. 한글 조합 중에는 입력창을 자르지 않고 조합이 끝날 때 자르며, 그사이 요청은 12자까지만 보낸다
- 검색어를 주소 `?q=`와 history 항목에 함께 적어(기록 교체) 다른 화면에 갔다 돌아와도 검색어·결과·스크롤을 유지한다. 주소만 바꾸므로 route의 `q`는 처음 진입한 값으로 남아, 돌아올 때는 history 항목의 값을 먼저 읽는다(`usePhotoAddress`와 같은 방식)
- 결과: 이름이 같은 번치 → 이름으로 시작 → 포함 순(서버 순서 그대로), 20개씩 이어 받기. 이름은 검색어와 처음 일치하는 글자만 SemiBold, 나머지는 Regular(Figma 번치 검색-5 화면 `13161:50357`, 결과 줄 `13161:51474`, 영문 대소문자 무시)
- 입력이 비었을 때: 「최근 검색」(개별 삭제, 모두 지우기)과 「추천 번치」
- 결과 없음: 안내와 「이런 번치는 어때요?」 추천
- 결과 줄을 누르면 최근 검색에 저장하고 그 번치 프로필로 이동. 최근 검색·추천 줄은 저장 없이 이동(6.4.2 서버 규칙: 결과에서 들어갈 때만 저장). 내 지금 번치면 번치 메인 탭으로(결과 줄은 서버 `current`, 그 밖은 내 번치 id로 판단)
- 실패: 위쪽 오류 띠와 「재시도」, 본문에 안내

### 범위 외

- 결과·추천 줄의 팔로우 버튼과 확인 Dialog(6.4.5): 후속. 붙일 때 팔로우 mutation이 `bunchSearchKeys.viewer(viewerId)`를 무효화하거나 고쳐 써야 한다(검색 결과는 `staleTime` 끝없음)
- 피드 헤더 검색 아이콘 연결: 피드 헤더 교체 때
- 최근 검색에 있는 번치가 삭제된 경우의 토스트: 서버 계약 확인 뒤

## Route와 접근

- Path·params·search: `q`(첫 값만). 서버 규칙으로 정리한 뒤 입력 초기값이 된다. page가 `searchParams`를 읽어 요청마다 그리는 route다(`(main)/bunch`·`follows`와 같음, 성능 목표가 걸린 화면이 아니라 유지)
- 접근 권한·guard: 로그인 세션. 소속 번치가 없어도 검색은 된다(팔로우 상태는 NONE)
- Layout·redirect·navigation: 헤더 뒤로 가기는 기록이 없으면 피드로. 피드↔검색, 검색↔번치 프로필·번치 메인은 drill 전환

## 상태와 흐름

- 초기 진입: `q`가 있으면 바로 검색, 없으면 최근 검색·추천
- Loading: 받아 둔 이전 결과가 없으면(첫 검색) 결과 자리에 스켈레톤, 있으면 이전 결과를 둔 채 받는다. 이어 받기는 목록 끝 표시와 상태 문구
- Empty: 결과 없음 그래픽(72px) + 안내 + 추천
- Error·retry: 내 프로필(명의)을 못 받으면 같은 실패 화면과 「재시도」. 첫 페이지 실패는 오류 띠와 본문 안내, 「재시도」로 다시 받는다. 이어 받기 실패는 목록 끝 안내, 다시 스크롤하면 재시도
- Disabled·invalid: 정리 뒤 빈 검색어는 보내지 않는다
- Success·완료 후 이동: 줄을 누르면 최근 검색 저장(실패해도 이동) 뒤 프로필로

## 데이터 의존성

- Query와 enabled 조건: 검색 결과 `bunchSearchKeys.results(viewer, query)`(검색어 있을 때만), 최근 검색(`staleTime` 0), 추천(화면에 있는 동안 같은 목록, 화면을 떠나면 버려 프로필에서 돌아와도 새로 받음). 모두 내 프로필을 받은 뒤에만 요청
- Mutation·cache 영향: 최근 검색 저장 뒤 최근 검색 다시 받기, 삭제·모두 지우기는 성공 시 캐시를 바로 바꾸고 실패하면 토스트. 저장·삭제·모두 지우기는 같은 `scope`로 차례대로 보내 늦은 저장이 뒤의 삭제를 되살리지 않게 한다(프로필 이동은 저장을 기다리지 않음)
- API 계약 확인 항목: 검색은 명세 있음. 최근 검색·추천은 서버 머지 전(`docs/workflows/mock-server-backend-gaps.md`)이라 응답을 변환 함수(`model/bunchSearch.ts`)로만 받는다

## UI와 접근성

- Component mapping: `Header`, `SearchField`(지우기 버튼 포함), `RecentSearchListItem`, `FollowListItem`(`metaStyle="description"`, 결과 줄은 `highlight`로 검색어 강조), `ErrorBanner`, `GraphicNoResultInversedIcon`
- Keyboard·focus·accessible name: 숨긴 페이지 제목(h1), 각 목록은 제목으로 이름 붙인 section. 최근 검색 삭제 버튼은 「<번치 이름> 최근 검색에서 삭제」, 삭제 뒤 다음 삭제 버튼(없으면 제목)으로 초점. 검색 상태와 결과 수는 항상 있는 상태 영역으로 읽어 준다. 목록을 끌면 키보드를 내린다
- Responsive·긴 텍스트·overflow: 긴 번치 이름은 줄임표

## 검증

- [x] direct URL·params/search: `?q=` 진입, 검색 뒤 주소 갱신
- [ ] 권한·redirect: 해당 없음(로그인 그룹 공통)
- [x] 상태별 UI: 최근 검색, 결과, 결과 없음, 실패를 가짜 서버로 확인
- [x] 관련 test: `BunchSearch.test.tsx`, `model/bunchSearch.test.ts`, `lib/searchQuery.test.ts`, `mocks/handlers/bunchSearch.test.ts`
- [ ] 이어 받기·스크롤 복원·키보드 내리기 실기기 확인

## 확인할 항목

- 최근 검색·추천 서버 API가 머지되면 응답 모양을 다시 대조한다
