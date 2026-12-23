# 컴포넌트: RecentSearchListItem

## 메타데이터

- 소유 경계: design-system `web` 구역
- Status: 구현됨(Storybook 렌더를 Figma 값과 대조함, 실기기·스크린 리더 미검증)
- Figma: `BUNCH - 작업파일`의 `Profile List - 8`(set `13358:61066`: Default `13145:58626`, Hover `13358:61067`, Pressed `13358:61079`)
- 이슈: #906, 화면 스펙: `docs/specs/feed.md` 「번치 검색 (6.4)」의 최근 검색(6.4.2)

## 목적과 범위

### 제공하는 동작

- 번치 검색의 최근 검색 한 줄: 40px 번치 이미지, 이름, 비공개면 자물쇠(회색 원 안), 한 줄 소개, 오른쪽 X(지우기).
- 줄을 누르면 `onSelect`(번치 프로필로 이동), X를 누르면 `onRemove`(그 줄 지우기). 두 버튼은 겹치지 않는 형제다.
- Pressed(누르는 동안)와 Hover(마우스처럼 hover 가능한 기기에서만) 모양.

### 제공하지 않는 동작

- 이동 주소·지우기 요청·실패 토스트·목록 의미(`ul`·`li`)·「모두 지우기」는 호출자가 맡는다.
- 이름 옆 팔로우 버튼 같은 오른쪽 동작 슬롯은 없다(검색 결과·추천 줄은 `FollowListItem`).

## Public API

- `name`(필수): 번치 이름. 한 줄 말줄임, `title`로 전체.
- `imageSrc?`: 번치 이미지 주소(없으면 기본 배경색 원). 장식 이미지다.
- `isPrivate?`, `privateLabel?`(기본 `비공개 번치`, 빈 글자도 기본값): 자물쇠와 숨은 글자.
- `description?`: 한 줄 소개. 없으면 줄을 그리지 않는다. 한 줄 말줄임.
- `onSelect`: 줄(이미지·이름·소개)을 눌렀을 때.
- `onRemove`: X를 눌렀을 때.
- `removeLabel?`: X의 접근성 이름. 기본 `{name} 최근 검색에서 지우기`(번치 이름 포함).
- native `div` 속성과 `className`(바깥 줄에 적용).

## 상태와 동작

- Default: 흰 바탕.
- Hover(`@media (hover: hover)`에서 줄 버튼에 마우스가 올라갔을 때): 줄 배경·이미지·자물쇠 원 위에 `overlay-hover`(검정 10%). 글자와 X는 그대로.
- Pressed(줄 버튼 `:active`, 터치 스크롤 중 제외): 같은 자리에 `overlay-pressed`(검정 20%). Hover보다 우선.
- X를 누를 때는 줄 모양을 바꾸지 않는다(Figma에 X 눌림 시안 없음). X 포커스는 `focus-visible` 윤곽선.
- 긴 이름·소개는 말줄임, 자물쇠·X는 줄어들지 않는다.

## 접근성

- 줄 버튼(`button`)의 이름은 내용에서 나온다: 이름 → 「, 비공개 번치」 → 한 줄 소개. 이미지·자물쇠·X 아이콘은 장식(`aria-hidden`).
- X 버튼 이름에 번치 이름을 넣어 목록에서 줄끼리 구분된다.
- 줄 버튼과 X 버튼은 따로 Tab으로 이동한다. 두 버튼의 누르는 영역은 겹치지 않는다(X 터치 영역 40×40, Medium 기준).

## Styling과 의존성

| Figma                                                              | 구현                                                                                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 흰 바탕, 패딩 8                                                    | 바깥 줄 `bg-surface-primary pr-padding-p4`, 줄 버튼 `py-padding-p4 pl-padding-p4`(패딩까지 누르는 영역)                        |
| 이미지·글자 간격 6, 이름·자물쇠 4, 이름 줄·소개 2                  | `gap-s3`, `gap-s2`, `gap-s1`                                                                                                   |
| 이미지 40, 테두리 `border-tertiary`                                | `ProfileImage size="S"` + `border border-border-tertiary`                                                                      |
| 이름 Body-3-Semibold `text-secondary`                              | `typography-body-3-semibold text-text-secondary`                                                                               |
| 자물쇠 원 24 `surface-secondary`, `Line/Icon-S/Lock` 16            | `size-6 rounded-full bg-surface-secondary` + `LineLockSmallIcon text-icon-tertiary`                                            |
| 소개 Caption-1-Regular `text-tertiary`                             | `typography-caption-1-regular text-text-tertiary`                                                                              |
| X `Line/Icon-M/Close` 20, #BCBEC2                                  | `LineCloseMediumIcon` + `text-icon-quaternary`                                                                                 |
| Hover·Pressed `overlay-hover`·`overlay-pressed`를 배경·이미지·원에 | 셋 모두 `press-overlay` + `before:bg-overlay-hover`/`before:bg-overlay-pressed`(줄·원은 `isolate` 안 `-z-10`, 이미지는 `z-10`) |

- dependency 추가 없음.

## 확인할 항목

- 줄 높이 (디자이너 확인): Figma 줄은 56px로 고정인데 안의 글자 묶음이 42px(자물쇠 원 24 + 2 + 16)라 패딩 8을 더하면 58px이다. 구현은 내용 높이(58px)를 따른다.
- X 눌림 모양 (제안): Figma에 없어 따로 그리지 않았다.
- 소개 대비: `text-tertiary`(#535a61)는 흰 바탕에서 4.5:1 이상이다.
- X 아이콘 대비 (디자이너 확인): Figma 값 `icon-quaternary`(#bcbec2)는 흰 바탕에서 약 1.9:1로 비텍스트 기준 3:1에 못 미친다. X가 한 줄 지우기의 유일한 수단이라 대비 개선을 요청한다.
- 지운 뒤 포커스 (호출자): 줄이 사라지면 포커스가 갈 곳이 없어지므로 화면이 다음 줄이나 검색창으로 포커스를 옮긴다.

## 검증

- [x] 사용자 관찰 동작 test(`RecentSearchListItem.test.tsx`): 줄 버튼 이름(이름·비공개·소개), 장식 처리, 줄·X 따로 호출, 형제 버튼·Tab 순서, 라벨 바꾸기·빈 글자 대체, 소개·자물쇠 없음, 이미지
- [x] Story: Default, Public, NoDescription, LongText
- [x] Storybook 치수·색 대조(폭 343): 패딩 8, 이미지 40, 자물쇠 원 24 #f5f5f5, 이름 600 14/21 -0.5px #25282d, 소개 12/16 #535a61, X 20px #bcbec2·오른쪽 8, X 터치 영역 40×40, 줄 높이 58
- [x] Hover·Pressed CSS 규칙 생성 확인(Hover는 `@media (hover: hover)` 안). 실제 마우스 올림·누름 화면은 캡처하지 않았다
- [ ] 실기기·스크린 리더
