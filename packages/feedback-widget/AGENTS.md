# Feedback Widget Workspace

Root `AGENTS.md`와 `docs/workflows/admin-feedback.md`를 먼저 따른다. 이 패키지는 미리보기 앱(어드민·랜딩)에 붙이는 팀원 화면 피드백 로더만 소유한다.

- 위젯 본체는 비공개 저장소 `TEAM-BUNCH/bunch-team-tools`에 있다. 여기에는 참여 폼, 위젯 받기·해시 확인(`WIDGET_SHA256`), 붙이기만 둔다.
- 앱마다 토큰이 달라(랜딩은 디자인 시스템 토큰을 쓰지 않음, 결정 042) 디자인 시스템·앱 토큰에 의존하지 않는다. 스타일은 고정 값 Tailwind 클래스로 쓰고, 쓰는 앱의 전역 CSS에 이 패키지 `@source`를 둔다.
- 서버 주소는 쓰는 앱이 `endpoint` prop으로 넘긴다. 주소가 없으면 아무것도 그리지 않는다.
- 검증은 `pnpm --filter @app/feedback-widget test`, `typecheck`, `lint`를 선택한다.
