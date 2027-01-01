// 여러 feature가 함께 쓰는 query key(응답을 바꾸는 입력은 모두 key에 포함, docs/architecture/data-layer.md)
export const sharedKeys = {
  me: () => ['me'] as const,
  // 내 소속 번치 목록(번치 전환 시트). 전환·접근 불가 안내 삭제·번치 만들기 뒤 무효화(참여·나가기·삭제 연결 때 추가)
  myBunches: () => ['my-bunches'] as const,
  // 로그인·가입 상태(가입 단계 이동·접근 제어의 기준). 로그인·약관 저장·가입 완료로 상태가 바뀌면 무효화
  session: () => ['session'] as const,
  // 번치를 아직 모르면 undefined(요청하지 않는 skipToken 상태의 key)
  bunchMembers: (bunchId: string | undefined) => ['bunch-members', bunchId] as const,
  // 번치의 초대 링크(번치당 1개). 응답을 바꾸는 입력은 번치 하나뿐
  bunchInvitation: (bunchId: string | undefined) => ['bunch-invitation', bunchId] as const,
  // 그 번치의 번들 상세 전체: 사진이 지워지면 서버가 작성 중인 번들에서도 사진을 빼므로 사진함이 번들 상세를 다시 받게 함(번들 feature의 `bundleKeys.detailsOf`와 같은 key)
  bundleDetailsOf: (bunchId: string | undefined) => ['bundle', 'detail', bunchId] as const,
  // 그 명의의 번치 검색 결과 전체(검색어별, 번치 검색 feature의 `bunchSearchKeys.allResults`와 같은 key)
  // 다른 화면(번치 프로필 등)에서 팔로우를 바꾸면 무효화해 검색으로 돌아왔을 때 버튼 상태를 다시 받게 함
  bunchSearchResults: (viewerId: string | null) => ['bunch-search', viewerId, 'results'] as const,
  // 번치 홈 데이터 전체: 번들 발행 뒤 한 번에 무효화해 번치 홈의 개수·목록이 함께 갱신되게 함
  bunchHomeScope: (bunchId: string | undefined) => ['bunch-home', bunchId] as const,
  bunchHome: (bunchId: string | undefined) =>
    [...sharedKeys.bunchHomeScope(bunchId), 'profile'] as const,
  publishedBundles: (bunchId: string | undefined) =>
    [...sharedKeys.bunchHomeScope(bunchId), 'published'] as const,
  draftBundles: (bunchId: string | undefined) =>
    [...sharedKeys.bunchHomeScope(bunchId), 'drafts'] as const,
  // 멤버 관리 목록(역할·관리 동작). 번치 홈 key 아래라 번치 홈 무효화에 함께 갱신됨
  bunchMemberships: (bunchId: string | undefined) =>
    [...sharedKeys.bunchHomeScope(bunchId), 'memberships'] as const,
  // 내 번치의 알림 목록. 열기·모두 읽음·새 알림 신호 뒤 무효화(읽지 않은 수는 번치 홈·전환 목록도 함께)
  bunchNotifications: (bunchId: string | undefined) =>
    ['bunch-home', 'notifications', bunchId] as const,
  // 번치 전환 mutation(저장 전 번치 홈 다시 받기를 멈출 때)
  switchBunch: () => ['bunch-home', 'switch'] as const,
  // 사진함 첫 쪽 확인(usePhotoListPoll). 삭제 뒤 무효화에 휩쓸려 바로 확인하지 않게 사진 목록 key 밖에 둠
  photoListPoll: (bunchId: string | undefined) => ['photo-box', 'list-poll', bunchId] as const,
};
