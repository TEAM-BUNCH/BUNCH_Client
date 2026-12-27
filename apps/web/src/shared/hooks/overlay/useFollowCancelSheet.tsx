'use client';

import { toast } from '@app/design-system';
import { useEffect, useState } from 'react';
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
  // 확인했지만 아직 보내지 않은 취소. 렌더와 무관한 값이라 한 번만 만듦
  const [pending] = useState(() => new Set<() => void>());

  // 닫힘 완료 전에 화면을 떠나면 `onClosed`가 불리지 않아, 확인한 취소를 여기서 마저 보냄
  useEffect(
    () => () => {
      pending.forEach((send) => send());
    },
    [pending],
  );

  return (
    bunch: FollowCancelTarget,
    status: 'following' | 'requested',
    unfollow: () => Promise<unknown>,
  ) => {
    // 목록에서 꺼낸 쪽만 보내 닫힘 완료와 화면 해제가 겹쳐도 한 번만 요청
    const send = () => {
      if (!pending.delete(send)) return;
      void unfollow().then(
        () =>
          toast(
            status === 'requested'
              ? COMMON_MESSAGES.followRequestCanceled
              : COMMON_MESSAGES.unfollowed(bunch.name),
          ),
        () => {},
      );
    };
    openOverlay(
      (rootProps, close) => (
        <FollowCancelSheet
          {...rootProps}
          bunch={bunch}
          status={status}
          onConfirm={() => {
            pending.add(send);
            close();
          }}
        />
      ),
      send,
    );
  };
}
