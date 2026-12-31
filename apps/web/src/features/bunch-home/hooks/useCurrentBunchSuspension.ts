'use client';

import { toast } from '@app/design-system';
import { useIsMutating, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { toDomainId } from '@/shared/api/client/ids';
import {
  hasNativeMethod,
  isHandedOffToNativeTabs,
  nativeShellTab,
  replaceTabPath,
} from '@/shared/bridge/client';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { CONTACT_URL } from '@/shared/constants/site';
import { useContactDialog } from '@/shared/hooks/useContactDialog';
import { useIdempotencyKeys } from '@/shared/hooks/useIdempotencyKeys';
import { useMountedRef } from '@/shared/hooks/useMountedRef';
import { bunchSuspension } from '@/shared/lib/memberSuspension';
import { myBunchesQueryOptions } from '@/shared/query/myBunches';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';
import { BUNCH_HOME_PATHS } from '../constants/paths';
import { recentBunchIdOf } from '../lib/bunchSwitch';
import { noAvailableBunch } from '../lib/noAvailableBunch';
import { toBunchSummaries } from '../model/bunchHome';
import { useSwitchBunchMutation } from '../queries/bunchHome';
import { bunchHomeKeys } from '../queries/keys';
import {
  useDepartBunchMutation,
  useForgetBunchCache,
  usePrefetchMemberships,
  useRefreshMyBunches,
} from '../queries/memberships';
import { useBunchSwitchMotion } from './useBunchSwitchMotion';
import { useSuspendedBunchLeave } from './useSuspendedBunchLeave';
import { useSuspensionDialog } from './useSuspensionDialog';

// 화면이 마지막으로 다시 보인 시각
let shownAt = 0;
const subscribeVisibility = (listener: () => void) => {
  const onChange = () => {
    if (document.visibilityState === 'visible') shownAt = Date.now();
    listener();
  };
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};
const getShownAt = () => shownAt;
const neverShown = () => 0;
// iOS 앱의 가려진 탭 WebView와 탭 화면에 넘긴 첫 WebView는 안내하지 않음
const isOnScreen = () => document.visibilityState === 'visible' && !isHandedOffToNativeTabs();
const onServer = () => false;
const unconfirmedOnServer = () => null;
const onBunchTab = () => window.location.pathname === BUNCH_HOME_PATHS.home;
// iOS 앱에서 새 번치를 번치 탭 WebView가 그리는지. 탭 전환에 실패해 이 WebView가 번치 탭 주소로 간 뒤면 여기서 그림
const inOtherShellTab = () => ![null, 'bunch'].includes(nativeShellTab()) && !onBunchTab();
// 번치 탭은 그 자리에서, 다른 탭은 쉘이 화면 전체를 덮을 수 있을 때만 움직임(브라우저는 주소가 바뀌며 붙잡은 화면이 사라짐)
const canMoveScreen = () =>
  onBunchTab() || (inOtherShellTab() && hasNativeMethod('beginScreenSwitch'));

/**
 * 지금 번치의 이용 제한(5.2.6·5.2.7). 탭에 들어올 때·돌아올 때·요청이 제한으로 거절될 때 소속 번치 목록을 다시 받아 판단
 * 번치 검색도 `outsideTabs`로 같은 판단을 씀(6.4)
 * 피드 목록 조회는 서버가 막지 않고 거절 응답에는 번치 ID가 없어, 목록의 제한 정보만 기준으로 삼음
 */
export function useCurrentBunchSuspension(
  /** 「확인」으로 바뀌는 모션이 움직일 화면을 찾는 기준(탭 내용을 감싼 요소) */
  screenRef: RefObject<HTMLElement | null>,
  /** 탭 막대가 없는 화면인지. 이용할 수 있는 번치가 없으면 5.2.7 화면을 그리는 번치 탭으로 감 */
  { outsideTabs = false }: { outsideTabs?: boolean } = {},
) {
  const router = useRouter();
  const mounted = useMountedRef();
  const { data: profile, isFetching: profileFetching } = useQuery(myProfileQueryOptions());
  const current = profile?.bunch ?? undefined;
  const myBunches = useQuery({
    ...myBunchesQueryOptions(),
    enabled: current !== undefined,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const refreshMyBunches = useRefreshMyBunches();
  const prefetchMemberships = usePrefetchMemberships();
  const forgetBunchCache = useForgetBunchCache();
  const switchBunch = useSwitchBunchMutation();
  const switching = useIsMutating({ mutationKey: bunchHomeKeys.switchBunch() }) > 0;
  const departBunch = useDepartBunchMutation();
  const idempotency = useIdempotencyKeys();
  const openDialog = useSuspensionDialog();
  const openContact = useContactDialog();

  const onScreen = useSyncExternalStore(subscribeVisibility, isOnScreen, onServer);
  const confirmedId = useSyncExternalStore(
    noAvailableBunch.subscribe,
    noAvailableBunch.confirmedBunchId,
    unconfirmedOnServer,
  );
  const confirmed = confirmedId !== null;
  useEffect(() => noAvailableBunch.forgetLastLaunch(), []);

  const bunches =
    current && myBunches.data
      ? toBunchSummaries(myBunches.data, {
          id: current.id,
          name: current.name,
          alertCount: 0,
          access: 'active',
        })
      : [];
  const currentId = current?.id;
  const suspension = bunches[0]?.suspension;
  const nextId = currentId === undefined ? undefined : recentBunchIdOf(bunches, currentId);

  // 저장해 둔 옛 목록이나 가려진 사이 낡은 목록으로 판단하지 않게, 들어오거나 다시 보인 뒤 받은 목록만 씀
  const [mountedAt] = useState(() => Date.now());
  const enteredAt = Math.max(
    mountedAt,
    useSyncExternalStore(subscribeVisibility, getShownAt, neverShown),
  );
  const checked = myBunches.dataUpdatedAt >= enteredAt;
  // 들어오기 전의 실패는 이번 조회 결과가 아님
  const { errorUpdatedAt, dataUpdatedAt, isError } = myBunches;
  const checkFailed = isError && errorUpdatedAt >= enteredAt;
  const confirmedCurrent = currentId !== undefined && confirmedId === currentId;
  const noAvailable =
    (suspension !== undefined && confirmed) ||
    // 다른 탭에서 확인한 번치면 목록을 기다리는 동안 탭 내용이 비쳤다 바뀌지 않게 먼저 그림
    (confirmedCurrent && !checked && !checkFailed);
  // 「확인」으로 바뀔 때만 번치 전환처럼 옆에서 들어옴. 「확인」을 누르지 않은 탭은 `begin`을 부르지 않아 모션 없이 그려짐
  // iOS 앱의 다른 탭에서는 지금 번치가 바뀌어도 움직이지 않고, 번치 탭으로 옮긴 뒤 움직임
  const screenMotion = useBunchSwitchMotion(
    screenRef,
    noAvailable ? 'none' : inOtherShellTab() ? 'bunch' : (currentId ?? ''),
  );
  // 한 번 안내한 번치는 목록을 다시 받는 중이어도(전환·나가기 실패 뒤) 바로 다시 안내
  const [noticedId, setNoticedId] = useState<string>();
  // 다른 탭에서 전환했으면 내 정보가 목록보다 늦을 수 있어 함께 기다림
  const fresh = checked && !profileFetching && (!myBunches.isFetching || noticedId === currentId);

  // 안내부터 전환·나가기가 끝날 때까지. state는 다음 렌더부터라 ref로 중복 시작을 막음
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState<'switch' | 'leave' | null>(null);
  const begin = () => {
    busyRef.current = true;
    setBusy(true);
  };
  const end = () => {
    busyRef.current = false;
    setBusy(false);
    setProcessing(null);
  };

  // 나간 뒤처럼 결과를 알리며 이미 옮겼으면 아래 `leaveForBunchTab`이 다시 옮기지 않게
  const movedToBunchTab = useRef(false);
  /** 번치 탭으로 가며 결과를 알림. 이미 번치 탭이거나 화면을 떠났으면 알리기만 함 */
  const showBunchTab = (message: string) => {
    if (!mounted.current || document.visibilityState !== 'visible' || onBunchTab()) {
      // 다른 탭에서 옮겨 가지 않으면 덮은 화면이 남지 않게
      if (!onBunchTab()) screenMotion.cancel();
      toast(message);
      return;
    }
    movedToBunchTab.current = true;
    replaceTabPath(BUNCH_HOME_PATHS.home, (path) => router.replace(path), {
      toast: message,
      onTabSelected: screenMotion.finishInOtherTab,
    });
  };

  const switchTo = (bunchId: string, onSwitched: (_message: string) => void) => {
    const name = bunches.find(({ id }) => id === bunchId)?.name ?? '';
    setProcessing('switch');
    void switchBunch
      .mutateAsync(bunchId)
      .then(
        () => onSwitched(BUNCH_HOME_MESSAGES.switched(name)),
        () => {
          screenMotion.cancel();
          toast(BUNCH_HOME_MESSAGES.switchFailed);
          // 확인한 뒤 다시 들어와 시도한 전환이면 안내부터 다시 시작
          noAvailableBunch.setConfirmed(null);
        },
      )
      .finally(end);
  };

  const startLeave = useSuspendedBunchLeave({
    leave: async (bunch, base) => {
      setProcessing('leave');
      const signature = JSON.stringify([bunch.id, base]);
      try {
        await departBunch.mutateAsync({
          bunchId: bunch.id,
          departure: { kind: 'leave' },
          base,
          idempotencyKey: idempotency.keyFor(signature),
        });
        idempotency.settle(signature);
        // 요청 중 화면을 떠났어도 떠난 번치의 캐시를 지움
        forgetBunchCache(bunch.id);
      } catch (error) {
        idempotency.settle(signature, error);
        refreshMyBunches();
        throw error;
      }
    },
    onLeft: (bunch) => {
      showBunchTab(BUNCH_HOME_MESSAGES.left(bunch.name));
      end();
    },
    onStopped: end,
  });

  // 제한이 풀렸거나 다른 탭에서 처리해 앱이 닫은 안내인지(사용자가 누른 「확인」과 구분)
  const closedByApp = useRef(false);

  // 화면을 덮는 사이 제한이 풀렸거나 번치·옮겨 갈 번치가 바뀌었으면 바꾸지 않고 덮개를 치움
  const leaveSuspended = usePreservedCallback(
    (bunchId: string | undefined, targetId: string | undefined) => {
      const unchanged =
        bunchId !== undefined && bunchId === currentId && suspension && nextId === targetId;
      if (unchanged && targetId !== undefined) {
        switchTo(targetId, showBunchTab);
        return;
      }
      if (unchanged) noAvailableBunch.setConfirmed(bunchId);
      else screenMotion.cancel();
      end();
    },
  );
  const confirm = usePreservedCallback(() => {
    // 지금 화면을 붙잡은 뒤 바꿔야 모션이 빠지지 않음
    const moves = nextId === undefined ? !outsideTabs : canMoveScreen();
    const covered = moves ? screenMotion.begin() : Promise.resolve();
    void covered.then(() => leaveSuspended(currentId, nextId));
  });

  const openNotice = usePreservedCallback(() => {
    if (busyRef.current || !current || !suspension) return;
    begin();
    closedByApp.current = false;
    setNoticedId(current.id);
    prefetchMemberships(current.id);
    const bunch = { id: current.id, name: bunches[0]?.name ?? current.name };
    openDialog(
      {
        title: BUNCH_HOME_MESSAGES.currentSuspendedTitle,
        description: BUNCH_HOME_MESSAGES.currentSuspendedDescription(bunch.name, suspension),
      },
      (choice) => {
        if (closedByApp.current) end();
        else if (choice === 'leave') startLeave(bunch);
        else if (choice === 'contact') openContact(CONTACT_URL, end);
        else confirm();
      },
    );
  });

  // 이동은 되돌릴 수 없어 `noAvailable`과 달리, 보이는 화면에서 새로 받은 목록으로 확인됐을 때만
  const leaveForBunchTab =
    outsideTabs &&
    onScreen &&
    checked &&
    suspension !== undefined &&
    confirmed &&
    nextId === undefined &&
    !busy;
  useEffect(() => {
    if (leaveForBunchTab && !movedToBunchTab.current)
      replaceTabPath(BUNCH_HOME_PATHS.home, (path) => router.replace(path));
  }, [leaveForBunchTab, router]);

  const switchBack = usePreservedCallback(() => {
    if (busyRef.current || nextId === undefined) return;
    begin();
    switchTo(nextId, (message) => toast(message));
  });

  const resolved = !suspension || (confirmed && nextId === undefined);
  const ready = !resolved && fresh && onScreen && !busy && !switching;
  // 확인한 뒤 제한이 풀린 번치가 생기면 다시 들어올 때 안내 없이 전환(5.2.7)
  const action = !ready ? null : confirmed ? 'switch' : 'notice';
  useEffect(() => {
    if (action === 'notice') openNotice();
    else if (action === 'switch') switchBack();
  }, [action, openNotice, switchBack]);

  const closeNotice = usePreservedCallback(() => {
    closedByApp.current = true;
    openDialog.closeAll();
  });
  useEffect(() => {
    if (resolved) closeNotice();
  }, [resolved, closeNotice]);

  // 이용할 수 있는 번치를 쓰는 중이면 다음 제한 때 다시 안내. 다시 받는 중에는 옛 목록이라 판단을 미룸
  const usable =
    checked &&
    !myBunches.isFetching &&
    onScreen &&
    !suspension &&
    myBunches.data?.activeBunches.some(({ bunch }) => toDomainId(bunch.id) === currentId) === true;
  useEffect(() => {
    if (!usable) return;
    noAvailableBunch.setConfirmed(null);
  }, [usable, currentId]);

  const rejected = useRef(false);
  useEffect(
    () =>
      bunchSuspension.subscribe(() => {
        rejected.current = true;
        refreshMyBunches();
      }),
    [refreshMyBunches],
  );
  // 제한됐을 수 있는데 목록을 못 받으면 알림. 탭에 다시 들어오면 다시 받음(5.2.7 예외 처리)
  const reportCheck = usePreservedCallback(() => {
    if (checkFailed && (rejected.current || suspension || confirmedCurrent))
      toast(COMMON_MESSAGES.temporaryFailure);
    if (!isError) rejected.current = false;
  });
  useEffect(() => reportCheck(), [errorUpdatedAt, dataUpdatedAt, reportCheck]);

  return {
    /** 이용할 수 있는 번치가 없음을 확인함(5.2.7 화면) */
    noAvailable,
    /** 전환·나가기를 기다리는 중 */
    processing: processing !== null,
    /** 안내 창부터 전환·나가기까지 진행 중 */
    busy,
    /** 화면이 바뀔 때까지 네이티브 「+」·탭 바를 다시 띄우지 않음. 번치 전환은 이용할 수 있는 번치의 탭으로 가므로 제외 */
    holdNativeUi: busy && processing !== 'switch',
    atBunchLimit: myBunches.data
      ? myBunches.data.activeCount >= myBunches.data.maxActiveCount
      : false,
  };
}
