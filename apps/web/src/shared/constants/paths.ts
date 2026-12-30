/** 둘 이상의 feature가 이동 위치로 쓰는 route 경로. 각 feature의 경로 상수는 자기 이름을 두고 값만 여기서 가져옴 */
export const APP_PATHS = {
  /** 하단 탭 첫 화면 */
  feed: '/feed',
  photos: '/photos',
  bunch: '/bunch',
  /** 번치 홈의 「작성 중인 번들」 탭 */
  bunchDrafts: '/bunch?tab=drafts',
  /** 번치 검색(기능명세서 6.4). 피드 헤더의 검색 아이콘에서 들어감 */
  bunchSearch: '/bunches/search',
  my: '/my',
  login: '/login',
  createBunch: '/onboarding/create',
  joinBunch: '/onboarding/join',
  /** 번들 만들기 첫 단계(함께 만들 멤버 고르기) */
  createBundle: '/bunch/bundles/new/members',
  memberInvite: '/bunch/members/invite',
  notificationSettings: '/my/notifications',
  /** 회원 탈퇴 안내(7.6.1). MY 메뉴와 회원 이용 제한 화면에서 들어감 */
  withdrawal: '/my/withdrawal',
} as const;
