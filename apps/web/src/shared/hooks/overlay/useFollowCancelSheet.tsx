'use client';

import { toast } from '@app/design-system';
import {
  FollowCancelSheet,
  type FollowCancelTarget,
} from '@/shared/components/follow/FollowCancelSheet';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { useScreenOverlay } from './useScreenOverlay';

// 닫히는 중 화면·토스트가 바뀌면 초점 복원과 낭독이 꼬여, 시트가 다 닫힌 뒤 `unfollow` 호출
// 실패 안내는 요청 쪽 공통 토스트 담당(중복 방지)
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
