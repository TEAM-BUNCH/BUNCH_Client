# 컴포넌트: PhotoCarousel

## 메타데이터

- 소유 경계: design-system (`web`)
- Status: 구현됨(스크린 리더·실기기 검증 전)
- 디자인 출처: Figma `BUNCH - 작업파일` `Bunch Spot Photo Card`(component `13128:1114`, 화면 배치 `13127:50426`), `Bundle Photo` 상세(`5367:109055`), `Page Counter`
- 기능 명세: `docs/specs/feed.md` 6.1.8 상세 동작 5·로직 1(BUNCH SPOT 상세 사진), 6.2.4(번들 상세 사진)
- 이슈: #869

## 목적과 범위

### 제공하는 동작

- 4:5 둥근 사진 카드(모서리 24)를 좌우로 넘긴다(가로 스크롤 스냅). 좌우 16, 카드 사이 8이라 다음 사진 일부가 오른쪽에 보인다.
- 사진마다 오른쪽·아래 16에 「현재/전체」(`PageCounter`). 사진이 1장이면 숨긴다.
- 사진을 받기 전·받지 못한 칸은 `surface-secondary`(회색)이다. 불러오지 못한 사진은 투명하게 해 iOS 깨진 이미지 표시 대신 칸 바탕을 보이고, 주소가 바뀌면 다시 보인다.
- `placeholderSrc`가 있으면 사진을 받는 동안 그 이미지를 칸 배경으로 깐다.
- `renderOverlay`로 사진마다 내용을 얹는다. `BundlePhoto` `detail`이 pick 얼굴을 얹는 데 쓴다.
- `heroKey`가 있으면 첫 사진 칸에 `data-hero-exit-key`를 붙여 앱의 화면 전환과 잇는다.

### 제공하지 않는 동작

- 두 손가락 확대·축소. 번들 상세처럼 화면이 감싼 요소에 `usePhotoPinchZoom`을 붙인다(#869에서 결정). 루트에 `ref`를 넘기거나 감싼 `div`에 붙인다.
- 사진을 눌렀을 때 동작. BUNCH SPOT 상세와 번들 상세 모두 한 번 눌러도 동작 없음(6.1.8 상세 5).
- 사진 장수 제한(1~4장)은 서버·화면이 정한다. 컴포넌트는 받은 목록을 그대로 그린다.

## Public API

- Props: `photos`(`{ src, alt?, placeholderSrc? }[]`, 필수), `label`(묶음의 접근성 이름, 필수), `renderOverlay(photo, index)`, `heroKey`, `priority`(첫 사진을 받는 순서, `BundlePhoto`와 같음), native `<div>` 속성(`className`은 루트 = 넘기는 목록).
- `photos` 항목 타입은 제네릭이라 `renderOverlay`가 호출자의 추가 필드(예: `pickers`)를 그대로 받는다.
- 이벤트: 없음.
- Controlled / uncontrolled: 넘긴 위치는 브라우저 스크롤이 가진다(상태 없음).
- 호출자 소유 책임: 사진 `alt`(장소 이름 등 문맥), 확대·축소, 화면 폭 배치.

## 상태와 동작

- Default: 2장 이상, 사진마다 순번.
- 1장: 순번 없음.
- 로딩: 칸 회색, `placeholderSrc`가 있으면 그 이미지.
- 오류: 그 사진만 회색 칸(alt는 스크린 리더에 남음).
- 빈 목록: 아무 칸도 그리지 않는다. 사진 0장은 서버가 주지 않는다는 전제(6.1.8 1~4장).

## 접근성

- Semantic element: `role="group"` + `label`. 목록이 초점(`tabIndex=0`)을 받아 방향키로 가로 스크롤한다. 사진마다 Tab이 멈추지 않는다.
- 사진은 `img`이고 `alt`가 이름이다(기본 빈 글자). 순번은 사진마다 `role="img"` 「1 / 2」.
- 초점 테두리는 `border-brand` 2px(안쪽).

## Styling과 의존성

| Figma                                    | 코드                                      |
| ---------------------------------------- | ----------------------------------------- |
| 카드 343×430, 화면 좌우 `padding-p8`(16) | `w-full aspect-4/5`, 목록 `px-padding-p8` |
| 카드 사이 8                              | `gap-s4`                                  |
| 사진 모서리 `radius-r10`(24)             | `rounded-r10`                             |
| 순번 위치 오른쪽·아래 `padding-p8`(16)   | `right-padding-p8 bottom-padding-p8`      |
| `Page Counter`(검정 30%, blur 5, Body-4) | 기존 `PageCounter`                        |

- Figma 인스턴스 바깥 틀은 `radius-r7`(14)이고 안의 사진이 `radius-r10`(24)이다. 겹친 결과 보이는 모서리는 24라 24만 썼다.
- Figma 카드 높이는 430, 4:5(343 폭에서 429)와 1px 다르다. `BundlePhoto`와 같이 비율을 지켰다.
- 허용되는 dependency: `PageCounter`, `cn`.
- 사진 칸 하나(대체 이미지 배경, lazy·decode, 불러오기 실패 숨김)는 내부 전용 `PhotoSlide.internal.tsx`가 맡고, `BundlePhoto` thumbnail도 같은 칸을 쓴다(SonarQube 새 코드 중복률 조건, #876). 실패 표시는 칸마다 마지막으로 실패한 주소 기준이다.
- Storybook: `Default`(2장), `FourPhotos`, `SinglePhoto`, `LoadFailed`.

## 확인할 항목

- 바깥 틀 `radius-r7`(미정): 보이는 모서리에는 영향이 없어 무시했다. 디자이너가 의도한 값인지 확인.
- 사진 1장일 때 순번 숨김(확정): 이슈 #869 작업 목록.
- 사진 로딩 실패 시 회색 칸(확정): 이슈 #869 작업 목록. 별도 아이콘·문구는 Figma에 없다.
- 두 손가락 확대·축소(확정): 화면에서 `usePhotoPinchZoom`을 붙인다. 번들 상세와 같은 방식.

## 검증

- [x] 사용자 관찰 동작 test: 묶음 이름·초점, 사진마다 순번, 1장이면 순번 없음, 실패 사진만 숨김과 새 주소에서 복구, 사진마다 얹는 내용, 공유 요소 키·decode
- [x] 지원 variant·edge state story
- [x] public export 영향 확인(`@app/design-system/web`에 `PhotoCarousel` 추가)
- [x] 실행 command와 결과: `pnpm --filter @app/design-system test`(전체 통과), `lint`, `typecheck`, `pnpm check:generated` 통과. Storybook(Chromium, 폭 375)에서 카드 343×428.75, 카드 사이 8, 모서리 24, 순번 오른쪽·아래 16, 실패 칸 회색·alt 유지, Tab 초점 뒤 → 한 번에 351px 넘김 확인
