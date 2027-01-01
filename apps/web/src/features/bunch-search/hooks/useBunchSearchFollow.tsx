'use client';

import { ConfirmDialog, toast } from '@app/design-system';
import { useEffect, useRef, useState } from 'react';
import { apiErrorCode } from '@/shared/api/client/errorStatus';
import { useFollowCancelSheet } from '@/shared/hooks/overlay/useFollowCancelSheet';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useMountedRef } from '@/shared/hooks/useMountedRef';
import {
  expectedFollowState,
  FOLLOW_STATUS,
  type FollowChange,
  type FollowState,
  type FollowStatus,
} from '@/shared/lib/followStatus';
import type { FollowableBunch } from '../lib/types';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';
import { type SearchFollowChange, useSaveSearchFollow } from '../queries/bunchSearch';

const STATE_OF = {
  none: 'NONE',
  requested: 'REQUESTED',
  following: 'FOLLOWING',
} as const satisfies Record<FollowStatus, FollowState>;
const keyOf = (viewerId: string, bunchId: string) => `${viewerId}:${bunchId}`;

/** 팔로우 요청(번치 쪽 기능, route가 조합). 실패 안내는 그쪽 공통 토스트(차단 404 `BUNCH_009`는 이 화면이 안내). 결과는 서버의 관계 상태 */
export type SendFollow = (_targetId: string, _change: FollowChange) => Promise<FollowState>;

export function useBunchSearchFollow({
  viewerId,
  send,
  onBlocked,
}: {
  /** 받기 전 undefined, 소속 번치 없음 null */
  viewerId: string | null | undefined;
  send: SendFollow;
  /** 그사이 차단 관계가 된 번치(6.4.5): 접근 제한 화면(그 번치 프로필)으로 보냄 */
  onBlocked: (_bunchId: string) => void;
}) {
  const openOverlay = useScreenOverlay();
  const openCancelSheet = useFollowCancelSheet();
  // 처리 중인 번치(명의·번치별). 다시 누르기는 ref로 막고(상태는 다음 렌더부터 반영), 화면 표시는 상태로
  const pendingRef = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  // 비공개 번치 요청 결과는 화면 토스트가 없어 스크린 리더에만 알림
  const [announcement, setAnnouncement] = useState('');
  // 이 화면에서 바꾼 버튼 상태(명의·번치별). 늦게 끝난 결과 받기가 캐시를 옛 값으로 덮어도 버튼은 이 값을 보임
  const changedRef = useRef<ReadonlyMap<string, SearchFollowChange>>(new Map());
  const [changed, setChanged] = useState<ReadonlyMap<string, SearchFollowChange>>(new Map());
  const save = useSaveSearchFollow(changedRef);
  const setChangedOf = (viewer: string, bunchId: string, followState: FollowState | undefined) => {
    const next = new Map(changedRef.current);
    if (followState) next.set(keyOf(viewer, bunchId), { viewerId: viewer, bunchId, followState });
    else next.delete(keyOf(viewer, bunchId));
    changedRef.current = next;
    setChanged(next);
  };
  const changeOf = (bunch: FollowableBunch) =>
    viewerId ? changed.get(keyOf(viewerId, bunch.id)) : undefined;
  const statusOf = (bunch: FollowableBunch) => {
    const change = changeOf(bunch);
    return change ? FOLLOW_STATUS[change.followState] : bunch.followStatus;
  };
  const mounted = useMountedRef();
  // 요청 쪽은 마지막으로 그린 명의로 보내, 시트를 연 명의와 다르면 취소를 보내지 않음(새 명의 관계 취소 방지)
  const viewerRef = useRef(viewerId);
  useEffect(() => {
    viewerRef.current = viewerId;
  }, [viewerId]);

  const isPending = (bunch: FollowableBunch) =>
    viewerId ? pending.has(keyOf(viewerId, bunch.id)) : false;
  const setPendingOf = (key: string, on: boolean) => {
    if (on) pendingRef.current.add(key);
    else pendingRef.current.delete(key);
    setPending(new Set(pendingRef.current));
  };

  const run = async (viewer: string, bunch: FollowableBunch, change: FollowChange) => {
    const key = keyOf(viewer, bunch.id);
    setPendingOf(key, true);
    const before = changedRef.current.get(key)?.followState;
    // 떠난 뒤 끝나면 확정값을 캐시에 씀(떠날 때는 처리 중인 예상값을 씀)
    const saveIfLeft = (followState: FollowState) => {
      if (!mounted.current) save({ viewerId: viewer, bunchId: bunch.id, followState });
    };
    setChangedOf(
      viewer,
      bunch.id,
      change.kind === 'follow' ? expectedFollowState(bunch.isPrivate) : 'NONE',
    );
    try {
      const result = await send(bunch.id, change);
      setChangedOf(viewer, bunch.id, result);
      saveIfLeft(result);
      return result;
    } catch (error) {
      const restored = before ?? STATE_OF[bunch.followStatus];
      // 취소 실패는 캐시의 관계 ID가 옛 값일 수 있어 화면 상태로 남김(다음 취소는 관계 ID를 다시 얻음)
      setChangedOf(viewer, bunch.id, change.kind === 'unfollow' ? restored : before);
      saveIfLeft(restored);
      // 화면을 떠났거나 명의가 바뀐 뒤 끝났으면 옮기지 않고 실패만 알림
      if (apiErrorCode(error) === 'BUNCH_009') {
        if (mounted.current && viewerRef.current === viewer) onBlocked(bunch.id);
        else toast(text.followFailed);
      }
      throw error;
    } finally {
      setPendingOf(key, false);
    }
  };

  const openNoBunchDialog = () =>
    openOverlay((rootProps, close) => (
      <ConfirmDialog
        {...rootProps}
        title={text.noBunchTitle}
        description={text.noBunchDescription}
        confirmLabel={text.noBunchConfirm}
        onConfirm={close}
      />
    ));

  const toggle = (bunch: FollowableBunch) => {
    if (viewerId === undefined) return;
    if (viewerId === null) {
      openNoBunchDialog();
      return;
    }
    if (pendingRef.current.has(keyOf(viewerId, bunch.id))) return;
    const status = statusOf(bunch);
    if (status !== 'none') {
      setAnnouncement('');
      // 이 화면에서 바꾼 번치는 캐시의 관계 ID가 옛 값일 수 있어 비움(요청 쪽이 다시 얻음)
      const followId = changeOf(bunch) ? undefined : bunch.followId;
      openCancelSheet(bunch, status, () =>
        viewerRef.current === viewerId
          ? run(viewerId, bunch, { kind: 'unfollow', followId })
          : Promise.reject(new Error('취소 시트를 연 명의가 바뀌었습니다.')),
      );
      return;
    }
    // 같은 문구가 이어져도 다시 낭독되게 시작할 때 비움
    setAnnouncement('');
    void run(viewerId, bunch, { kind: 'follow' }).then(
      (result) => {
        if (result === 'FOLLOWING') toast(text.followed(bunch.name));
        else if (result === 'REQUESTED') setAnnouncement(text.followRequested(bunch.name));
      },
      () => {},
    );
  };

  return { isPending, statusOf, announcement, toggle };
}
