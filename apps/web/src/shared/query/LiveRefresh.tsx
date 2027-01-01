'use client';

import { hashKey, type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { z } from 'zod';
import { toDomainId } from '../api/client/ids';
import { isRealtimeEnabled, realtimeUrl } from '../realtime/config';
import { createRealtimeReporter, resumeOnReturn } from '../realtime/connectionSupport';
import { setLiveConnected } from '../realtime/liveStatus';
import { createStompConnection } from '../realtime/stompConnection';
import { fetchWsToken } from '../realtime/wsToken';
import { sharedKeys } from './keys';
import { myProfileQueryOptions } from './myProfile';
import { useConfirmedMemberId } from './persistence';

/** 같은 데이터는 이 간격에 한 번만 다시 받음(자동 저장·사진 여러 장이 신호마다 요청이 되지 않게) */
export const SIGNAL_INTERVAL_MS = 10_000;

const signalSchema = z.object({ type: z.string(), bunchId: z.number().int().positive() });

const notificationKeys = (bunchId: string) => [
  sharedKeys.bunchNotifications(bunchId),
  sharedKeys.bunchHome(bunchId),
  sharedKeys.myBunches(),
];
const memberKeys = (bunchId: string) => [
  sharedKeys.bunchHome(bunchId),
  sharedKeys.bunchMemberships(bunchId),
  sharedKeys.bunchMembers(bunchId),
];

// 지금 번치 topic의 신호. 종류와 번치만 있어 내용은 API로 다시 받음
const KEYS_BY_BUNCH_SIGNAL = new Map<string, (_bunchId: string) => QueryKey[]>([
  ['BUNCH_HOME_CHANGED', (id) => [sharedKeys.bunchHome(id), sharedKeys.draftBundles(id)]],
  ['BUNDLE_PUBLISHED', (id) => [sharedKeys.bunchHome(id), sharedKeys.draftBundles(id)]],
  ['MEMBER_JOINED', memberKeys],
  ['MEMBER_LEFT', memberKeys],
  ['PHOTO_CHANGED', (id) => [sharedKeys.photoListPoll(id)]],
]);

// 연결되기 전의 변경은 신호로 오지 않아 가벼운 조회만 다시 받음(쪽 단위 목록은 홈 개수가 바뀌면 이어서 받음)
const resyncKeys = (bunchId: string) => [
  ...notificationKeys(bunchId),
  sharedKeys.draftBundles(bunchId),
  sharedKeys.bunchMemberships(bunchId),
  sharedKeys.bunchMembers(bunchId),
  sharedKeys.photoListPoll(bunchId),
];

/**
 * 지금 번치의 변경과 내 알림을 실시간 신호로 받아, 보고 있는 화면의 데이터만 다시 받음. 앱 레이아웃에 한 번 둠
 * iOS 쉘은 탭마다 WebView가 따로라 처음 보일 때 연결하고, 숨은 탭은 오래됨 표시만 해 돌아올 때 다시 받음
 */
export function LiveRefresh() {
  const queryClient = useQueryClient();
  // 로그인 전 화면에서 내 정보를 요청하지 않게 다른 화면이 받은 값만 읽음
  const { data: me } = useQuery({ ...myProfileQueryOptions(), enabled: false });
  // 번치를 떠나며 지운 내 정보에 묶이지 않게, 화면을 옮길 때 다시 렌더해 새로 받은 값을 읽음
  usePathname();
  // 서버가 확인한 회원의 값일 때만 연결(세션 만료·계정 전환 뒤 이전 회원의 연결을 닫음)
  const memberId = useConfirmedMemberId();
  const bunchId = memberId !== null && me?.memberId === memberId ? me.bunch?.id : undefined;

  useEffect(() => {
    const url = realtimeUrl();
    if (bunchId === undefined || url === undefined || !isRealtimeEnabled()) return;

    // 데이터별 대기. again이면 대기가 끝날 때 한 번 더 받음
    const waiting = new Map<string, { again: boolean; timer: ReturnType<typeof setTimeout> }>();
    const refresh = (queryKey: QueryKey) => {
      const id = hashKey(queryKey);
      const entry = waiting.get(id);
      if (entry) {
        entry.again = true;
        return;
      }
      // 전환을 저장하기 전의 번치 홈은 소속 없음으로 와 오류 화면이 되므로 전환이 끝난 뒤로 미룸
      const switching = queryClient.isMutating({ mutationKey: sharedKeys.switchBunch() }) > 0;
      if (!switching) {
        const refetchType = document.visibilityState === 'visible' ? 'active' : 'none';
        void queryClient.invalidateQueries({ queryKey, refetchType });
      }
      // 첫 받기 중이면 무효화가 그 요청을 그대로 써 변경 전 값으로 끝날 수 있음. 대기가 끝날 때 한 번 더 받음
      const loading =
        queryClient.isFetching({ queryKey, predicate: ({ state }) => state.data === undefined }) >
        0;
      const timer = setTimeout(() => {
        const again = waiting.get(id)?.again;
        waiting.delete(id);
        if (again) refresh(queryKey);
      }, SIGNAL_INTERVAL_MS);
      waiting.set(id, { again: switching || loading, timer });
    };

    const connection = createStompConnection({
      url,
      getToken: async () => (await fetchWsToken()).token,
      onStatus: (status) => setLiveConnected(status === 'connected'),
      onConnected: () => resyncKeys(bunchId).forEach(refresh),
      onError: createRealtimeReporter(),
    });
    // 모양이 다른 신호는 던져 연결이 보고하게 함(갱신이 조용히 멈추지 않게)
    connection.subscribe(`/topic/bunches/${bunchId}`, (body) => {
      const signal = signalSchema.parse(body);
      if (toDomainId(signal.bunchId) !== bunchId) return;
      KEYS_BY_BUNCH_SIGNAL.get(signal.type)?.(bunchId).forEach(refresh);
      if (signal.type !== 'BUNCH_HOME_CHANGED' && signal.type !== 'BUNDLE_PUBLISHED') return;
      // 쪽 수만큼 요청인 완성된 번들(보는 중에는 홈 개수가 바뀔 때 다시 받음)과 이름·사진만 바뀌는 전환 목록은 표시만 함
      // 내 정보는 받지 않음: 다른 기기에서 전환한 번치로 보던 화면·편집 중인 초안이 바뀜
      for (const queryKey of [sharedKeys.publishedBundles(bunchId), sharedKeys.myBunches()]) {
        void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
      }
    });
    connection.subscribe('/user/queue/notifications', (body) => {
      const signal = signalSchema.parse(body);
      if (!signal.type.startsWith('NOTIFICATION_')) return;
      notificationKeys(toDomainId(signal.bunchId)).forEach(refresh);
    });

    const startWhenVisible = () => {
      if (document.visibilityState === 'visible') connection.start();
    };
    startWhenVisible();
    document.addEventListener('visibilitychange', startWhenVisible);
    const stopResume = resumeOnReturn(connection);
    return () => {
      document.removeEventListener('visibilitychange', startWhenVisible);
      stopResume();
      waiting.forEach(({ timer }) => clearTimeout(timer));
      connection.stop();
    };
  }, [queryClient, bunchId, memberId]);

  return null;
}
