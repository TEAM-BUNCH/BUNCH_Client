// 번치 사이 팔로우 관계를 여러 기능(번치 홈·피드 멤버 프로필·번치 검색)이 같은 뜻으로 쓰는 값

/** 서버의 팔로우 관계 상태(지금 번치 기준) */
export type FollowState = 'NONE' | 'REQUESTED' | 'FOLLOWING';

/** 화면의 팔로우 상태. 비공개 번치는 요청 뒤 승인까지 「요청됨」 */
export type FollowStatus = 'none' | 'requested' | 'following';

export const FOLLOW_STATUS: Readonly<Record<FollowState, FollowStatus>> = {
  NONE: 'none',
  REQUESTED: 'requested',
  FOLLOWING: 'following',
};

/** 팔로우 바꾸기. 취소의 `followId`는 응답의 관계 ID(없으면 요청하는 쪽이 다시 얻음) */
export type FollowChange = { kind: 'follow' } | { kind: 'unfollow'; followId: string | undefined };

/** 팔로우를 누른 직후 예상 상태: 공개 번치는 바로 팔로잉, 비공개 번치는 요청됨 */
export const expectedFollowState = (isPrivate: boolean): FollowState =>
  isPrivate ? 'REQUESTED' : 'FOLLOWING';
