import {
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { isDefiniteRejection } from '@/shared/api/client/errorStatus';
import { toDomainId } from '@/shared/api/client/ids';
import { getMyBunches, type MyBunches } from '@/shared/api/myBunches';
import { getMyProfile } from '@/shared/api/myProfile';
import { useIdempotencyKeys } from '@/shared/hooks/useIdempotencyKeys';
import { sharedKeys } from '@/shared/query/keys';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import type { BunchRole } from '../lib/types';
import { updateLastUsedBunch } from '../api/bunchHome';
import {
  changeMembershipRole,
  deleteBunch,
  getMemberships,
  leaveBunch,
  type MembershipChangeBase,
  removeMembership,
  transferOwner,
} from '../api/memberships';
import { recentBunchIdOf } from '../lib/bunchSwitch';
import { noAvailableBunch } from '../lib/noAvailableBunch';
import { toBunchSummaries } from '../model/bunchHome';
import { bunchHomeKeys } from './keys';

/** 멤버 관리 목록. 번치를 모르면 요청하지 않음. 관리 동작은 버전으로 막으므로 들어올 때마다 새로 받음 */
export const membershipsQueryOptions = (bunchId: string | undefined) =>
  queryOptions({
    queryKey: sharedKeys.bunchMemberships(bunchId),
    queryFn: bunchId ? ({ signal }) => getMemberships(bunchId, signal) : skipToken,
    staleTime: 0,
  });

// 미리 받은 목록을 다시 미리 받지 않는 시간(화면에 들어가면 `staleTime: 0`이라 다시 받아 버전을 맞춤)
const PREFETCH_FRESH_MS = 30_000;

/**
 * 더보기·멤버 관리를 열기 전에 멤버 목록을 미리 받는 함수. 받아 둔 목록으로 화면을 바로 그리고 들어간 뒤 최신으로 맞춤
 * 실패해도 알리지 않음(화면에 들어가면 다시 받고 그때 오류를 보임)
 */
export const usePrefetchMemberships = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (bunchId: string) =>
      void queryClient.prefetchQuery({
        ...membershipsQueryOptions(bunchId),
        staleTime: PREFETCH_FRESH_MS,
      }),
    [queryClient],
  );
};

/** 멤버 목록을 새로 받아 돌려주는 함수. 실패하면 reject */
export const useFetchMemberships = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (bunchId: string) => queryClient.fetchQuery(membershipsQueryOptions(bunchId)),
    [queryClient],
  );
};

export type MembershipChange =
  | { kind: 'role'; membershipId: string; role: Exclude<BunchRole, 'owner'> }
  | { kind: 'remove'; membershipId: string }
  | { kind: 'transfer'; membershipId: string };

/**
 * 역할 지정·해제, 내보내기, 메인 관리자 넘기기
 * 성공하면 번치 홈 전체(개수·내 역할·권한·멤버 관리 목록), 멤버 목록(번치 홈·사진함·번들), 전환 목록을 다시 받은 뒤 끝냄
 */
export const useChangeMembershipMutation = (bunchId: string | undefined) => {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKeys();
  type Variables = { change: MembershipChange; base: MembershipChangeBase };
  const signatureOf = ({ change, base }: Variables) => JSON.stringify([bunchId, change, base]);
  return useMutation({
    mutationFn: ({ change, base }: Variables) => {
      if (bunchId === undefined) throw new Error('번치를 아직 모릅니다.');
      switch (change.kind) {
        case 'role':
          return changeMembershipRole(bunchId, change.membershipId, change.role, base);
        case 'remove':
          return removeMembership(bunchId, change.membershipId, base);
        case 'transfer':
          return transferOwner(
            bunchId,
            change.membershipId,
            base,
            idempotency.keyFor(signatureOf({ change, base })),
          );
      }
    },
    onError: (error, variables) => idempotency.settle(signatureOf(variables), error),
    onSuccess: (_result, variables) => {
      idempotency.settle(signatureOf(variables));
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: sharedKeys.bunchHomeScope(bunchId) }),
        queryClient.invalidateQueries({ queryKey: sharedKeys.bunchMembers(bunchId) }),
        queryClient.invalidateQueries({ queryKey: sharedKeys.myBunches() }),
      ]);
    },
  });
};

/** 떠난 번치를 목록 캐시에서 빼고 다시 받음(다시 받기가 실패하거나 늦은 옛 응답이 와도 남지 않게 진행 중인 조회를 먼저 멈춤) */
const dropFromMyBunches = async (queryClient: QueryClient, bunchId: string) => {
  await queryClient.cancelQueries({ queryKey: sharedKeys.myBunches() });
  queryClient.setQueryData<MyBunches>(sharedKeys.myBunches(), (current) => {
    if (!current) return current;
    const activeBunches = current.activeBunches.filter(
      ({ bunch }) => toDomainId(bunch.id) !== bunchId,
    );
    const removed = current.activeBunches.length - activeBunches.length;
    return { ...current, activeBunches, activeCount: current.activeCount - removed };
  });
  return queryClient.invalidateQueries({ queryKey: sharedKeys.myBunches() });
};

// 가장 최근에 시작한 번치 전환(시트·푸시 열기 등 여러 곳에서 겹쳐 불릴 수 있음). 늦게 끝난 이전 전환이나 떠난 뒤 이동이 새 선택을 덮지 않게
let latestSwitch = 0;
export const switchOrder = {
  start: () => ++latestSwitch,
  latest: () => latestSwitch,
};
const isSwitching = (queryClient: QueryClient) =>
  queryClient.isMutating({ mutationKey: bunchHomeKeys.switchBunch() }) > 0;
/** 부른 뒤로 사용자가 번치를 전환했는지 알려 주는 함수를 만듦. 부를 때 이미 진행 중이던 전환도 포함 */
const watchSwitch = (queryClient: QueryClient) => {
  const startedAt = switchOrder.latest();
  const alreadySwitching = isSwitching(queryClient);
  return () => alreadySwitching || startedAt !== switchOrder.latest();
};

/**
 * 서버가 다시 고르는 기본 번치는 이용 제한을 따지지 않아, 제한된 번치면 이용할 수 있는 최근 번치를 저장
 * 모두 제한이면 안내 없이 5.2.7 화면이 보이게 함. 고르지 못하면 기본 번치 그대로(탭의 이용 제한 안내가 다시 처리)
 */
const fetchNextProfile = async (switched: () => boolean) => {
  const [profile, myBunches] = await Promise.all([
    getMyProfile(),
    getMyBunches().catch(() => undefined),
  ]);
  if (switched() || !profile.bunch || !myBunches) return profile;
  const { id, name } = profile.bunch;
  const bunches = toBunchSummaries(myBunches, { id, name, alertCount: 0, access: 'active' });
  if (bunches[0]?.access !== 'suspended') return profile;
  const nextId = recentBunchIdOf(bunches, id);
  if (nextId === undefined) {
    noAvailableBunch.setConfirmed(id);
    return profile;
  }
  const saved = await updateLastUsedBunch(nextId).then(
    () => true,
    () => false,
  );
  // 저장한 뒤 못 받으면 reject: 제한된 번치를 캐시에 두면 서버의 지금 번치와 어긋남
  return saved ? getMyProfile() : profile;
};

/**
 * 지금 번치에서 나가거나 내보내진 뒤 다음 번치로 `members/me`를 맞춤(5.2.3·5.8.3·5.9.3). 내 정보를 못 받으면 reject
 * 그사이 사용자가 번치를 전환했으면(`switched`) 그 선택을 덮지 않고, 실패해도 reject하지 않음
 */
export const moveToNextBunch = async (
  queryClient: QueryClient,
  switched = watchSwitch(queryClient),
) => {
  const profile = await fetchNextProfile(switched).catch((error: unknown) => {
    if (switched()) return undefined;
    throw error;
  });
  if (!profile || switched()) {
    // 전환이 이미 실패로 끝났으면 떠난 번치로 되돌려져 있을 수 있음. 진행 중이면 그 전환이 맞춤
    if (!isSwitching(queryClient)) {
      await queryClient.invalidateQueries({ queryKey: sharedKeys.me() });
    }
    return;
  }
  // 떠나기 전에 시작한 members/me 응답(떠난 번치)이 덮지 않게 멈춤
  await queryClient.cancelQueries({ queryKey: sharedKeys.me() });
  queryClient.setQueryData(sharedKeys.me(), profile);
};

/**
 * 사진이 많은 번치는 서버가 지운 뒤에도 파일을 정리하느라 응답이 10초를 넘겨 실패로 옴(#1016)
 * 확정 거절이 아니면 같은 멱등 키로 한 번만 다시 보내, 이미 지워졌으면 그 결과를 받음
 */
const deleteBunchOrConfirm = (...request: Parameters<typeof deleteBunch>) =>
  deleteBunch(...request).catch((error: unknown) => {
    if (isDefiniteRejection(error)) throw error;
    return deleteBunch(...request);
  });

export type Departure =
  | { kind: 'leave'; successorMembershipId?: string | undefined }
  | { kind: 'delete'; confirmation: string };

/**
 * 번치 나가기·삭제. 지금 번치가 바뀌므로 `members/me`를 다음 번치로 맞춘 뒤 끝냄(이동한 번치 탭이 새 번치나 번치 없음을 바로 그림)
 * 떠난 번치의 홈·멤버 캐시는 화면이 빠진 뒤 호출하는 쪽이 지움(빠지는 동안 그 번치를 그대로 그림)
 */
export const useDepartBunchMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    // 연결이 끊겨 있으면 보류하지 않고 바로 실패로 끝냄(보류하면 연결된 뒤 되돌릴 수 없는 삭제가 뒤늦게 나감)
    networkMode: 'always',
    mutationFn: async ({
      bunchId,
      departure,
      base,
      idempotencyKey,
    }: {
      bunchId: string;
      departure: Departure;
      base: MembershipChangeBase;
      idempotencyKey: string;
    }) => {
      const switched = watchSwitch(queryClient);
      // 떠난 뒤에는 지금 번치였는지 알 수 없어, 내 정보를 아직 못 받았으면 떠나기 전에 받음
      const me = await queryClient.ensureQueryData(myProfileQueryOptions()).catch(() => undefined);
      await (departure.kind === 'leave'
        ? leaveBunch(bunchId, base, departure.successorMembershipId, idempotencyKey)
        : deleteBunchOrConfirm(bunchId, base, departure.confirmation, idempotencyKey));
      // 다른 번치를 떠났으면(5.2.5) 지금 번치는 그대로. 그사이 지금 번치가 제한됐어도 탭의 안내(5.2.6)가 맡음
      // 내 정보를 끝내 못 받아 지금 번치인지 모를 때도 옮기지 않음(떠난 번치였으면 서버가 다시 고른 번치를 받음)
      if (me?.bunch?.id !== bunchId) {
        await queryClient.invalidateQueries({ queryKey: sharedKeys.me() });
        return;
      }
      // 다시 받기가 실패해도 처리는 끝났으므로 성공으로 봄. 떠난 번치를 가리키는 값은 지워 이동한 화면이 새로 받게 함
      await moveToNextBunch(queryClient, switched).catch(() =>
        queryClient.removeQueries({ queryKey: sharedKeys.me() }),
      );
    },
    onSuccess: (_result, { bunchId }) => dropFromMyBunches(queryClient, bunchId),
  });
};

/** 지금 번치가 아닌 번치 나가기(5.2.5). 지금 번치는 그대로라 전환 목록만 다시 받음 */
export const useLeaveOtherBunchMutation = () => {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKeys();
  type Variables = { bunchId: string; base: MembershipChangeBase };
  const signatureOf = ({ bunchId, base }: Variables) => JSON.stringify([bunchId, base]);
  return useMutation({
    mutationFn: (variables: Variables) =>
      leaveBunch(
        variables.bunchId,
        variables.base,
        undefined,
        idempotency.keyFor(signatureOf(variables)),
      ),
    onError: (error, variables) => idempotency.settle(signatureOf(variables), error),
    onSuccess: (_result, variables) => {
      idempotency.settle(signatureOf(variables));
      queryClient.removeQueries({ queryKey: sharedKeys.bunchHomeScope(variables.bunchId) });
      queryClient.removeQueries({ queryKey: sharedKeys.bunchMembers(variables.bunchId) });
      return dropFromMyBunches(queryClient, variables.bunchId);
    },
  });
};

/** 떠난 번치의 캐시(기기에 저장된 홈·멤버 포함)를 지우는 함수. 다시 들어와도 옛 값이 먼저 보이지 않게 */
export const useForgetBunchCache = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (bunchId: string) => {
      queryClient.removeQueries({ queryKey: sharedKeys.bunchHomeScope(bunchId) });
      queryClient.removeQueries({ queryKey: sharedKeys.bunchMembers(bunchId) });
    },
    [queryClient],
  );
};

/**
 * 내 소속 번치 목록을 다시 받는 함수(번치 전환 시트를 열 때)
 * iOS 앱은 탭마다 캐시가 따로라 다른 탭에서 만들거나 참여한 번치가 빠져 있을 수 있음
 */
export const useRefreshMyBunches = () => {
  const queryClient = useQueryClient();
  return useCallback(
    () => void queryClient.invalidateQueries({ queryKey: sharedKeys.myBunches() }),
    [queryClient],
  );
};
