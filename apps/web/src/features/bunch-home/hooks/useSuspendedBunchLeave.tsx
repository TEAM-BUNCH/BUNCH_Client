'use client';

import { ConfirmDialog, toast } from '@app/design-system';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useMountedRef } from '@/shared/hooks/useMountedRef';
import type { MembershipChangeBase } from '../api/memberships';
import type { BunchSummary } from '../lib/types';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';
import { BUNCH_HOME_PATHS } from '../constants/paths';
import { toManagedMemberships } from '../model/memberships';
import { useFetchMemberships } from '../queries/memberships';

type LeavingBunch = Pick<BunchSummary, 'id' | 'name'>;

type UseSuspendedBunchLeaveOptions = {
  leave: (_bunch: LeavingBunch, _base: MembershipChangeBase) => Promise<unknown>;
  /** 나간 뒤(화면을 떠났으면 부르지 않음) */
  onLeft: (_bunch: LeavingBunch) => void;
  /** 「취소」했거나 실패해 나가지 않음(실패 토스트는 이 hook이 띄움) */
  onStopped?: (() => void) | undefined;
  /** 값이 바뀌었으면 멤버 목록을 기다리는 사이 다른 흐름이 시작된 것으로 보고 그만둠 */
  flowVersion?: (() => number) | undefined;
};

/**
 * 이용 제한 안내의 「번치 나가기」: 그 번치의 멤버 목록을 받아 흐름을 고름
 * (일반 멤버 나가기 확인 5.8.1, 메인 관리자 지정 화면 5.8.2, 혼자면 삭제 안내 5.9.1)
 */
export function useSuspendedBunchLeave({
  leave,
  onLeft,
  onStopped,
  flowVersion,
}: UseSuspendedBunchLeaveOptions) {
  const router = useRouter();
  const fetchMemberships = useFetchMemberships();
  const openOverlay = useScreenOverlay();
  // 멤버 목록 확인·나가기 요청 중에는 다시 시작하지 않음(isPending은 다음 렌더부터라 ref로 막음)
  const busy = useRef(false);
  const mounted = useMountedRef();

  const fail = () => {
    toast(BUNCH_HOME_MESSAGES.leaveFailed);
    onStopped?.();
  };

  const sendLeave = (bunch: LeavingBunch, base: MembershipChangeBase) => {
    busy.current = true;
    void leave(bunch, base)
      .then(
        () => {
          if (mounted.current) onLeft(bunch);
        },
        () => {
          if (mounted.current) fail();
        },
      )
      .finally(() => {
        busy.current = false;
      });
  };

  // 창이 다 닫힌 뒤 처리(닫히는 중 목록이 바뀌면 초점 복원이 꼬임)
  const openLeaveConfirm = (bunch: LeavingBunch, base: MembershipChangeBase) => {
    let confirmed = false;
    openOverlay(
      (rootProps, close) => (
        <ConfirmDialog
          {...rootProps}
          title={BUNCH_HOME_MESSAGES.leaveTitle(bunch.name)}
          description={BUNCH_HOME_MESSAGES.leaveDescription}
          cancelLabel={BUNCH_HOME_MESSAGES.leaveCancel}
          confirmLabel={BUNCH_HOME_MESSAGES.leaveConfirm}
          onConfirm={() => {
            confirmed = true;
            close();
          }}
        />
      ),
      () => (confirmed ? sendLeave(bunch, base) : onStopped?.()),
    );
  };

  const openAlone = (bunch: LeavingBunch) => {
    let confirmed = false;
    openOverlay(
      (rootProps, close) => (
        <ConfirmDialog
          {...rootProps}
          title={BUNCH_HOME_MESSAGES.aloneTitle}
          description={BUNCH_HOME_MESSAGES.aloneDescription}
          cancelLabel={BUNCH_HOME_MESSAGES.aloneCancel}
          confirmLabel={BUNCH_HOME_MESSAGES.aloneConfirm}
          onConfirm={() => {
            confirmed = true;
            close();
          }}
        />
      ),
      () => (confirmed ? router.push(BUNCH_HOME_PATHS.deleteOf(bunch.id)) : onStopped?.()),
    );
  };

  return (bunch: LeavingBunch) => {
    if (busy.current) return;
    busy.current = true;
    const versionAtStart = flowVersion?.();
    const stale = () => !mounted.current || flowVersion?.() !== versionAtStart;
    void fetchMemberships(bunch.id)
      .then((data) => {
        busy.current = false;
        if (stale()) return;
        const managed = toManagedMemberships(data);
        if (managed.members.length <= 1) openAlone(bunch);
        else if (managed.myRole === 'owner') router.push(BUNCH_HOME_PATHS.leaveOf(bunch.id));
        else
          openLeaveConfirm(bunch, {
            actorMembershipId: managed.myMembershipId,
            expectedMembershipVersion: managed.version,
          });
      })
      .catch(() => {
        busy.current = false;
        if (!stale()) fail();
      });
  };
}
