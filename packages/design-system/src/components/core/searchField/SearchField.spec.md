# 컴포넌트: SearchField

## 메타데이터

- 소유 경계: design-system `core`
- Status: 구현됨(Storybook 렌더를 Figma 값과 대조함. 실기기·스크린 리더 검증 전)
- 이슈: #906(지우기 버튼·Focused·Editing·Filled 상태 추가)
- 디자인 출처: Figma `BUNCH - 작업파일`의 `SearchField`(node `1782:26092`). 2026-10-22 Figma 변경으로 높이·여백·배경이 바뀌고 검색 아이콘이 왼쪽 장식으로 옮겨졌다. 2026-12 상태 set이 Default·Focused·Editing·Filled·Disabled로 늘었다(Default `127:2366`, Focused `13166:47316`, Editing `13166:47319`, Filled `13166:47322`, Disabled `13166:47325`).

## 목적과 범위

### 제공하는 동작

- `role="search"` form 안의 한 줄 검색 입력창. 왼쪽에 16px 검색 아이콘(장식), 오른쪽에 입력창.
- iOS WebKit에서는 입력 텍스트를 16px로 렌더링하고 0.875배 축소해 14px 디자인을 유지한다(`TextField`와 같은 `inputScale.module.css`, 포커스 확대 방지).
- Enter(모바일 키보드의 검색 키, `enterKeyHint="search"`)를 누르면 `onSearch`를 현재 입력값과 함께 호출한다.
- `onClear`를 넘긴 화면은 입력값이 있을 때 오른쪽에 지우기 버튼(회색 원 안 X)을 보인다. 제어(`value`)·비제어 모두 실제 입력값 기준이다.

### 제공하지 않는 동작

- 검색 버튼이 없다(Figma에 없음). 포인터·음성 제어로 제출할 대상이 없어, 필요한 화면은 호출하는 쪽이 대체 수단을 둔다.
- `onClear`가 없으면 지우기 버튼이 없다(장소 검색 시트). 브라우저 기본 지우기 버튼은 늘 숨긴다.
- Editing·Filled를 고르는 state prop은 없다. 두 상태는 포커스 여부로만 갈린다(Figma Editing의 캐럿은 브라우저 캐럿).

## Public API

- Props: `onSearch`, `inputLabel`(기본 「검색어」, 접근성 이름), `placeholder`(기본 「글, 제목, 내용을 입력해주세요.」), `onClear`, `clearLabel`(기본 「검색어 지우기」), `disabled`, 그 밖의 native `input` 속성(`type`·`ref`·`form` 제외). `form`은 컴포넌트가 자체 `<form role="search">`를 가져서 받지 않는다(바깥 form에 붙이면 Enter가 그 form을 제출해 `onSearch`가 불리지 않고, 그 form의 reset이 지우기 버튼에 반영되지 않음). `aria-label`을 직접 주면 `inputLabel`보다 우선한다.
- 제어·비제어: `value`를 주면 제어 입력이고 지우기 버튼을 누르면 `onClear`만 호출한다(값 비우기는 호출자). 주지 않으면 비제어이고 이 컴포넌트가 입력창을 비운 뒤 `onClear`를 호출한다. 이때 `onChange`는 불리지 않으므로 검색어를 따로 들고 있는 화면은 `onClear`에서 함께 비운다. 누른 뒤 포커스는 입력창으로 돌아간다.
- `className`은 바깥 form에 적용된다.
- 2026-10-22: 검색 버튼과 함께 `searchLabel` prop을 지웠다.

## 상태와 동작

- 안내 문구는 Body-2-Meduim의 굵기·자간(SemiBold, -0.5px)·`text-quinary`, 입력값은 `typography-body-3-regular`·`text-primary`(`fieldText`, TextField와 공유).
- Focused: 안내 문구를 숨기고 캐럿만 보인다(Figma Focused). 바깥에 1px `primitive-gray-700` 윤곽선(TextField의 포커스 테두리 색), 강제 색상 모드에서는 2px. 윤곽선은 Figma에 없어서, 마지막 입력이 터치·마우스면(web `InputModality`의 `html[data-input="pointer"]`) 숨겨 Figma Focused처럼 캐럿만 보인다. Tab·방향키 등 키보드로 왔을 때와 강제 색상 모드에서는 보인다. 이 표시가 없는 앱(지금 admin)은 항상 보인다.
- Editing·Filled: 입력값은 `typography-body-3-regular`·`text-primary`. `onClear`가 있으면 오른쪽에 지우기 버튼. 비활성·읽기 전용이면 버튼을 숨긴다.
- 비활성: 전체 `opacity-disabled`(40%), 입력 불가.

## 접근성

- `role="search"` landmark, 입력창은 `type="search"`(searchbox)이고 `inputLabel`이 이름이다. 아이콘은 `aria-hidden`.
- 지우기 버튼은 native `button`이고 이름은 `clearLabel`. 누를 때 입력창 포커스를 잃지 않고(`mousedown` 기본 동작 막음) 누른 뒤 입력창으로 포커스가 돌아간다.

## Styling과 의존성

- Token: `bg-surface-secondary`, `rounded-full`, `py-s4`(8), `px-s6`(12), `gap-s2`(4), 입력창 `py-padding-p1`(2), 아이콘 `LineSearchIcon size="sm"`(16)·`text-icon-quaternary`. 높이는 41px(8+2+21+2+8)로 내용이 정한다.
- 오른쪽 여백: 2026-12 Figma가 12px(`spacing-s6`)라 8px에서 바꿨다(장소 검색 시트는 입력 칸이 4px 좁아지고 나머지 모양은 같다).
- 지우기 버튼: 원 16px `bg-overlay-hover`(검정 10%) + `LineCloseIcon size="sm"`·`text-icon-primary`(Figma `Line/Icon-S/Close`, TextField 지우기와 같음). 터치 영역 32×32(`h-s14`, Small 기준): 왼쪽은 간격 4를 상쇄해 입력창과 겹치지 않고 오른쪽은 패딩 12까지 넓혀 원 위치는 Figma(간격 4, 오른쪽 12)와 같다.
- dependency 추가 없음.

## 확인할 항목

- 배경색 (확정): 해소: `surface-secondary`가 가리키는 기본 회색 `gray-100`을 Figma 값 `#f5f5f5`로 맞췄다(2026-10-26 디자이너 확인).
- 포커스 테두리 (확정): Figma Focused에는 테두리가 없어 터치·마우스 포커스에서는 숨기고, 키보드 포커스·강제 색상 모드에서만 보인다(#906). 키보드 사용자용 테두리가 있다는 것만 디자이너에게 공유한다. 한계: 테두리는 Tab·방향키·Home·End·Escape를 누른 뒤에만 다시 보인다. 포인터로 포커스한 뒤(터치 기기는 시작부터 포인터로 본다) 외장 키보드로 글자만 치면 캐럿만 보인다. 테두리 색 `gray-700`(#25282d)은 `surface-secondary`·흰 바탕 모두와 대비가 충분하다. 지우기 버튼은 다른 조작 요소처럼 `border-brand` 2px 링을 쓴다.
- 비활성 모양: Figma Disabled(전체 40%)와 같다.
- 비제어 입력의 표시 한계 (제안): 지우기 버튼은 사용자 입력(`onChange`)·지우기·form 초기화(reset 이벤트 다음 태스크에 실제 입력값 기준, 상위에서 취소하면 기존 값 유지)를 따라간다. ref로 값 바꾸기, 브라우저 자동 채움·뒤로가기 복원처럼 `onChange` 없이 값이 바뀌면 다음 입력 때까지 버튼 표시가 어긋난다. 비제어에서 지우면 `onChange`가 불리지 않으므로 `onChange`로 검색어를 들고 있는 화면은 제어 입력으로 쓰거나 `onClear`에서 함께 비운다. 번치 검색은 제어 입력으로 붙이는 것을 권한다.
- 포커스 없을 때 지우기 (디자이너 확인): Filled(키보드를 내린 뒤)에서 X를 누르면 입력창으로 포커스가 돌아가 모바일 키보드가 다시 올라올 수 있다. 버튼이 사라지므로 포커스를 입력창에 두는 것이 접근성상 맞고 TextField와 같다.
- 지우기 버튼 포커스 윤곽선: 터치 영역이 좌우 비대칭이라 윤곽선은 보이는 원(16px) 바깥 2px에 그린다.
- 안내 문구 대비 (디자이너 확인): `#bcbec2`는 배경 대비 약 1.7:1(계산값)이라 WCAG 1.4.3 기준(4.5:1)에 못 미친다. 보이는 label이 없어 안내 문구가 유일한 시각 힌트다.

## 검증

- [x] 사용자 관찰 동작 test(`SearchField.test.tsx`): landmark·이름·안내 문구, 버튼 없음, 장식 아이콘, Enter 제출, 비활성, 지우기 버튼(`onClear` 없음·비제어·defaultValue·지운 뒤 form reset·reset 취소·제어·비활성·읽기 전용·onChange 전달). 포커스 테두리·안내 문구 숨김은 클래스만 확인(실제 표시는 아래 브라우저 test)
- [x] Storybook 렌더 측정(#906, 폭 343px): 높이 41, 패딩 8/12, 지우기 원 16px 검정 10%·X #121212, 원 오른쪽 12·입력창과 간격 4, 터치 영역 32×32가 입력창과 겹치지 않음. 지우기 후 값 비움·입력창 포커스·안내 문구 숨김(Focused) 확인
- [x] 포커스 테두리 브라우저 test(`e2e/storybook/a11y.spec.ts` 「SearchField 포커스 테두리」): 키보드 포커스 1px solid, `html[data-input="pointer"]`면 none, 강제 색상 모드면 포인터 상태여도 2px
- [x] Storybook 포커스 테두리: 포인터 숨김 규칙은 `not (forced-colors: active)` 안에만 생성
- [x] 장소 검색 시트 Story: 입력해도 지우기 버튼 없음, 높이 41 유지
- [x] Storybook 렌더 측정(폭 319px): 높이 41, padding 8/8/8/12, gap 4, 아이콘 16px·`#bcbec2`, 안내 문구 600/-0.5px
- [ ] 실기기·iOS WebKit·스크린 리더 확인은 하지 않았다
