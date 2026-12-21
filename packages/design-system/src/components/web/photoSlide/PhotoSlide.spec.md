# 컴포넌트: PhotoSlide

## 메타데이터

- 소유 경계: design-system (`web`)
- Status: 구현됨
- 디자인 출처: Figma `Bunch Spot Photo Card`(`13128:1114`)의 `Photo`, `Bundle Photo Card`·`Bundle Photo`의 사진 한 장
- 이슈: #869 (PR #876 리뷰에서 `.internal` 공유를 정식 컴포넌트로 분리)

## 목적과 범위

### 제공하는 동작

- 사진 넘김 목록의 한 장: 4:5 칸에 사진을 채운다(`object-cover`, 가로 스크롤 스냅 `snap-center`).
- 사진을 받기 전·받지 못한 칸은 `surface-secondary`(회색). `placeholderSrc`가 있으면 그 이미지를 칸 배경으로 깔고 `data-hero-placeholder`로 앱의 화면 전환에 알린다.
- 불러오지 못한 주소는 사진을 투명하게 해 iOS 깨진 이미지 표시 대신 칸 바탕을 보인다. 실패한 주소는 목록으로 기억해 다른 주소를 거쳐 다시 와도 숨긴다. 새 주소면 다시 보인다.
- 받는 순서: `first`면 바로(`priority` true면 `fetchPriority="high"`, false면 lazy), 나머지는 lazy.
- `heroKey`가 있는 첫 사진은 `decoding` 없이 그리고, lazy였으면 받은 뒤 lazy를 뗀다(#573, #763).
- `children`을 사진 위에 그린다(순번, pick 얼굴, 제목 등).

### 제공하지 않는 동작

- 넘김 목록·순번·모서리·태블릿 비율. 쓰는 컴포넌트(`PhotoCarousel`, `BundlePhoto` thumbnail)가 정한다.
- 눌렀을 때 동작. 필요하면 `children`으로 버튼을 얹는다.

## Public API

- Props: `photo`(`{ src, alt?, placeholderSrc? }`, 필수), `first`(필수), `heroKey`, `priority`, `children`, native `<div>` 속성(`style` 제외, `className`·`data-*`는 칸에 붙음).
- 호출자 소유 책임: 사진 `alt`, 칸 모양, 목록 배치, `data-hero-exit-key` 같은 공유 요소 키 위치.

## 접근성

- 사진은 `img`이고 `alt`가 이름이다(기본 빈 글자 = 장식). 실패해도 투명하게만 해서 이름은 스크린 리더에 남는다.

## Styling과 의존성

- 토큰: `surface-secondary`. 의존성: `cn`.
- Storybook: `Default`, `WithOverlay`, `LoadFailed`.

## 확인할 항목

- 없음. 시각·동작은 `PhotoCarousel`·`BundlePhoto`에서 확인한 그대로다.

## 검증

- [x] 사용자 관찰 동작 test: 칸 바탕, 대체 이미지, 실패 숨김과 복구·재방문, 받는 순서, hero decode·lazy 해제, 얹을 내용·속성 전달
- [x] story
- [x] public export(`@app/design-system/web`에 `PhotoSlide` 추가)
