export type FollowState = 'NONE' | 'REQUESTED' | 'FOLLOWING';

export type FollowStatus = 'none' | 'requested' | 'following';

export const FOLLOW_STATUS: Readonly<Record<FollowState, FollowStatus>> = {
  NONE: 'none',
  REQUESTED: 'requested',
  FOLLOWING: 'following',
};

/** 취소의 `followId`가 없으면 요청하는 쪽이 다시 얻음 */
export type FollowChange = { kind: 'follow' } | { kind: 'unfollow'; followId: string | undefined };

export const expectedFollowState = (isPrivate: boolean): FollowState =>
  isPrivate ? 'REQUESTED' : 'FOLLOWING';
