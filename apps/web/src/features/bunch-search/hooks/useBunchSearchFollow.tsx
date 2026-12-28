'use client';

import { ConfirmDialog, toast } from '@app/design-system';
import { useRef, useState } from 'react';
import { apiErrorCode, apiErrorStatus } from '@/shared/api/client/errorStatus';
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

// 차단이 아닌 이유가 알려진 403: 회원 이용 제한(인증 기능이 이용 제한 화면으로 보냄), 지금 번치 이용 제한 중 쓰기 거절
const NOT_BLOCKED_FORBIDDEN = new Set(['USER_008', 'BUNCH_012']);
// ponytail: 팔로우의 차단 관계 응답은 명세에 없어 번치 프로필과 같이 그 밖의 403을 차단으로 봄. 다른 이유면 프로필이 다시 시도를 보임
const isBlockedRejection = (error: unknown) =>
  apiErrorStatus(error) === 403 && !NOT_BLOCKED_FORBIDDEN.has(apiErrorCode(error) ?? '');

const STATE_OF = {
  none: 'NONE',
  requested: 'REQUESTED',
  following: 'FOLLOWING',
} as const satisfies Record<FollowStatus, FollowState>;
const keyOf = (viewerId: string, bunchId: string) => `${viewerId}:${bunchId}`;

/** 팔로우 요청(번치 쪽 기능, route가 조합). 실패 안내는 그쪽 공통 토스트. 결과는 서버의 관계 상태 */
export type SendFollow = (_targetId: string, _change: FollowChange) => Promise<FollowState>;

export function useBunchSearchFollow({
  viewerId,
  send,
  onBlocked,
}: {
  /** 받기 전 undefined, 소속 번치 없음 null */
  viewerId: string | null | undefined;
  send: SendFollow;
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
  // 응답 전에 떠난 화면이면 차단 화면으로 옮기지 않음(지금 보는 화면 유지)
  const mounted = useMountedRef();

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
      setChangedOf(viewer, bunch.id, before);
      saveIfLeft(before ?? STATE_OF[bunch.followStatus]);
      if (isBlockedRejection(error) && mounted.current) onBlocked(bunch.id);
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
      openCancelSheet(bunch, status, () => run(viewerId, bunch, { kind: 'unfollow', followId }));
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
