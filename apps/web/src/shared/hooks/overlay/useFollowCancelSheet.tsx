'use client';

import { toast } from '@app/design-system';
import {
  FollowCancelSheet,
  type FollowCancelTarget,
} from '@/shared/components/follow/FollowCancelSheet';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { useScreenOverlay } from './useScreenOverlay';

/**
 * 「팔로잉」·「요청됨」의 취소 확인 시트(5.10.3, 6.4.5). 시트가 다 닫힌 뒤 `unfollow`를 부르고 성공하면 토스트
 * 실패 안내는 `unfollow`(요청 쪽 공통 토스트)가 맡음. 문구는 연 때의 상태로 그림
 */
export function useFollowCancelSheet() {
  const openOverlay = useScreenOverlay();
  return (
    bunch: FollowCancelTarget,
    status: 'following' | 'requested',
    unfollow: () => Promise<unknown>,
  ) => {
    let confirmed = false;
    openOverlay(
      (rootProps, close) => (
        <FollowCancelSheet
          {...rootProps}
          bunch={bunch}
          status={status}
          onConfirm={() => {
            confirmed = true;
            close();
          }}
        />
      ),
      () => {
        if (!confirmed) return;
        void unfollow().then(
          () =>
            toast(
              status === 'requested'
                ? COMMON_MESSAGES.followRequestCanceled
                : COMMON_MESSAGES.unfollowed(bunch.name),
            ),
          () => {},
        );
      },
    );
  };
}
