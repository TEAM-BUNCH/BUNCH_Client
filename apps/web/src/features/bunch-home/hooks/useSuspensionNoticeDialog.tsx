'use client';

import { ConfirmDialog, Dialog, toast } from '@app/design-system';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { CONTACT_URL } from '@/shared/constants/site';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useContactDialog } from '@/shared/hooks/useContactDialog';
import { useMountedRef } from '@/shared/hooks/useMountedRef';
import type { BunchSummary, BunchSuspension } from '../lib/types';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';
import { BUNCH_HOME_PATHS } from '../constants/paths';
import { requestSwitcherReturn } from '../lib/switcherReturn';
import { toManagedMemberships } from '../model/memberships';
import {
  useFetchMemberships,
  useLeaveOtherBunchMutation,
  usePrefetchMemberships,
  useRefreshMyBunches,
} from '../queries/memberships';

export type SuspendedBunch = Pick<BunchSummary, 'id' | 'name'> & { suspension: BunchSuspension };

// 나간 줄이 사라지면 초점을 열린 전환 시트로
const focusOpenSheet = () =>
  document.querySelector<HTMLElement>('[data-bottom-sheet]:not([data-ending-style])')?.focus();

/**
 * 전환 시트의 이용 제한 안내(5.2.5). 「확인」은 목록 다시 받기, 「문의하기」는 안내를 닫고 문의 창(닫으면 안내로),
 * 「번치 나가기」는 멤버 목록으로 흐름 선택
 * (일반 멤버 나가기 확인, 메인 관리자 지정 화면, 혼자면 삭제 안내)
 * `isSheetOpen`: 전환 시트가 열려 있는지(닫거나 다른 번치로 바꾸면 거짓)
 */
export function useSuspensionNoticeDialog(isSheetOpen: () => boolean) {
  const router = useRouter();
  const fetchMemberships = useFetchMemberships();
  const openOverlay = useScreenOverlay();
  const openContact = useContactDialog();
  const refreshMyBunches = useRefreshMyBunches();
  const prefetchMemberships = usePrefetchMemberships();
  const leaveMutation = useLeaveOtherBunchMutation();
  // 멤버 목록 확인·나가기 요청 중에는 다시 시작하지 않음(isPending은 다음 렌더부터라 ref로 막음)
  const busy = useRef(false);
  const mounted = useMountedRef();

  const goWithReturn = (path: string) => {
    requestSwitcherReturn();
    router.push(path);
  };

  const sendLeave = (
    bunch: SuspendedBunch,
    base: Parameters<typeof leaveMutation.mutate>[0]['base'],
  ) => {
    busy.current = true;
    leaveMutation.mutate(
      { bunchId: bunch.id, base },
      {
        onSuccess: () => {
          focusOpenSheet();
          toast(BUNCH_HOME_MESSAGES.left(bunch.name));
        },
        // 목록은 그대로 둠(5.2.5 예외 처리)
        onError: () => toast(BUNCH_HOME_MESSAGES.leaveFailed),
        onSettled: () => {
          busy.current = false;
        },
      },
    );
  };

  const openLeaveConfirm = (bunch: SuspendedBunch, base: Parameters<typeof sendLeave>[1]) => {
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
      // 창이 다 닫힌 뒤 보냄(닫히는 중 목록이 바뀌면 초점 복원이 꼬임)
      () => {
        if (confirmed) sendLeave(bunch, base);
      },
    );
  };

  const openAlone = (bunch: SuspendedBunch) => {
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
      () => {
        if (confirmed) goWithReturn(BUNCH_HOME_PATHS.deleteOf(bunch.id));
      },
    );
  };

  const startLeave = (bunch: SuspendedBunch) => {
    if (busy.current) return;
    busy.current = true;
    void fetchMemberships(bunch.id)
      .then((data) => {
        busy.current = false;
        // 기다리는 사이 화면을 떠났거나 시트를 닫았으면(다른 번치 전환 포함) 창·이동을 하지 않음
        if (!mounted.current || !isSheetOpen()) return;
        const managed = toManagedMemberships(data);
        if (managed.members.length <= 1) openAlone(bunch);
        else if (managed.myRole === 'owner') goWithReturn(BUNCH_HOME_PATHS.leaveOf(bunch.id));
        else
          openLeaveConfirm(bunch, {
            actorMembershipId: managed.myMembershipId,
            expectedMembershipVersion: managed.version,
          });
      })
      .catch(() => {
        busy.current = false;
        if (!mounted.current || !isSheetOpen()) return;
        toast(BUNCH_HOME_MESSAGES.leaveFailed);
      });
  };

  const openNotice = (bunch: SuspendedBunch) => {
    // 「번치 나가기」를 누르면 바로 판단하도록 멤버 목록을 미리 받음
    prefetchMemberships(bunch.id);
    let next: 'leave' | 'contact' | null = null;
    openOverlay(
      (rootProps, close) => (
        <Dialog.Root {...rootProps}>
          <Dialog.Content>
            <Dialog.Title>{BUNCH_HOME_MESSAGES.suspendedTitle}</Dialog.Title>
            <Dialog.Description>
              {BUNCH_HOME_MESSAGES.suspendedDescription(bunch.name, bunch.suspension)}
            </Dialog.Description>
            {/* Figma Text Link 변형: 왼쪽 「번치 나가기」(회색), 오른쪽 「확인」. 「확인」은 닫기만 해 Esc와 같고 첫 초점 */}
            <Dialog.Footer className="pb-s5">
              <Dialog.Confirm
                variant="secondary"
                onClick={() => {
                  next = 'leave';
                  close();
                }}
              >
                {BUNCH_HOME_MESSAGES.suspendedLeave}
              </Dialog.Confirm>
              <Dialog.Cancel variant="primary">
                {BUNCH_HOME_MESSAGES.suspendedConfirm}
              </Dialog.Cancel>
            </Dialog.Footer>
            <Dialog.Link
              onClick={() => {
                next = 'contact';
                close();
              }}
            >
              {BUNCH_HOME_MESSAGES.suspendedContact}
            </Dialog.Link>
          </Dialog.Content>
        </Dialog.Root>
      ),
      // 창이 겹치지 않게 안내가 다 닫힌 뒤 다음 창을 엶
      () => {
        if (next === 'leave') startLeave(bunch);
        else if (next === 'contact') openContact(CONTACT_URL, () => openNotice(bunch));
        else refreshMyBunches();
      },
    );
  };

  return openNotice;
}
