'use client';

import { toast } from '@app/design-system';
import { CONTACT_URL } from '@/shared/constants/site';
import { useContactDialog } from '@/shared/hooks/useContactDialog';
import type { BunchSummary, BunchSuspension } from '../lib/types';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';
import {
  useLeaveOtherBunchMutation,
  usePrefetchMemberships,
  useRefreshMyBunches,
} from '../queries/memberships';
import { useSuspendedBunchLeave } from './useSuspendedBunchLeave';
import { useSuspensionDialog } from './useSuspensionDialog';

export type SuspendedBunch = Pick<BunchSummary, 'id' | 'name'> & { suspension: BunchSuspension };

/**
 * 전환 시트에서 고른 이용 제한 번치의 안내(5.2.5). 시트를 닫은 뒤 시트를 연 화면 위에 띄움
 * 「확인」은 목록 다시 받기, 「문의하기」는 문의 창(닫으면 안내로), 「번치 나가기」는 지금 번치를 그대로 두고 나감
 * `sheetOpenCount`: 전환 시트를 연 횟수(멤버 목록을 기다리는 사이 다시 열었는지 비교)
 */
export function useSuspensionNoticeDialog(sheetOpenCount: () => number) {
  const openDialog = useSuspensionDialog();
  const openContact = useContactDialog();
  const refreshMyBunches = useRefreshMyBunches();
  const prefetchMemberships = usePrefetchMemberships();
  const leaveMutation = useLeaveOtherBunchMutation();
  const startLeave = useSuspendedBunchLeave({
    leave: (bunch, base) => leaveMutation.mutateAsync({ bunchId: bunch.id, base }),
    onLeft: (bunch) => toast(BUNCH_HOME_MESSAGES.left(bunch.name)),
    flowVersion: sheetOpenCount,
  });

  const openNotice = (bunch: SuspendedBunch) => {
    // 「번치 나가기」를 누르면 바로 판단하도록 멤버 목록을 미리 받음
    prefetchMemberships(bunch.id);
    openDialog(
      {
        title: BUNCH_HOME_MESSAGES.suspendedTitle,
        description: BUNCH_HOME_MESSAGES.suspendedDescription(bunch.name, bunch.suspension),
      },
      (choice) => {
        if (choice === 'leave') startLeave(bunch);
        else if (choice === 'contact') openContact(CONTACT_URL, () => openNotice(bunch));
        else refreshMyBunches();
      },
    );
  };

  return openNotice;
}
