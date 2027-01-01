import { isApiError } from '@app/api-core';
import {
  infiniteQueryOptions,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { getBunchMembers } from '@/shared/api/bunchMembers';
import { toDomainId } from '@/shared/api/client/ids';
import { expectedFollowState, type FollowChange } from '@/shared/lib/followStatus';
import { DiscardedResponseError } from '@/shared/lib/reportApiError';
import { sharedKeys } from '@/shared/query/keys';
import type { Home } from '../model/bunchHome';
import { getBunchHome, getPublishedBundles } from '../api/bunchHome';
import { followBunch, unfollowBunch } from '../api/follows';
import { BUNCH_HOME_MESSAGES } from '../constants/messages';
import {
  type FollowState,
  listFollowOf,
  listVisibilityOf,
  withHomeFollow,
  withListFollow,
} from '../lib/followCache';
import { FIRST_PAGE, nextPageOf } from '../lib/pages';
import { toBunchMembers } from '../model/memberships';
import { isBlockedBunchError, isDeletedBunchError } from '../model/otherBunch';
import { bunchHomeKeys } from './keys';

/** 다른 번치 홈. 명의(내 기본 번치)를 알기 전에는 요청하지 않음(`undefined`), 번치가 없으면 `null` */
export const otherBunchHomeQueryOptions = (targetId: string, viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: bunchHomeKeys.otherBunchHome(targetId, viewerId ?? null),
    queryFn: viewerId === undefined ? skipToken : ({ signal }) => getBunchHome(targetId, signal),
    // 삭제를 이미 안 번치는 다음 화면이 다시 받지 않고 바로 떠남(안내가 두 번 뜨지 않게)
    retryOnMount: (query) => !isDeletedBunchError(query.state.error),
  });

/** 다른 번치 홈(번치 이름·이미지)을 미리 받음. 피드 → 번들 상세처럼 상세가 바로 그려져야 할 때. 캐시가 있으면 바로 끝남, 실패는 reject */
export function usePrefetchOtherBunchHome() {
  const queryClient = useQueryClient();
  return (targetId: string, viewerId: string | null) =>
    queryClient.ensureQueryData(otherBunchHomeQueryOptions(targetId, viewerId));
}

/**
 * 차단·삭제를 안 번치의 받아 둔 홈을 비우고, 보고 있으면 새로 받음
 * 그전에 시작한 요청은 취소하고, 받기 전에 화면을 떠나도 비운 상태라 다음 화면에 옛 내용이 보이지 않음
 */
export function useResetOtherBunchHome() {
  const queryClient = useQueryClient();
  return (targetId: string, viewerId: string | null | undefined) =>
    queryClient.resetQueries({
      queryKey: bunchHomeKeys.otherBunchHome(targetId, viewerId ?? null),
    });
}

/** 다른 번치의 공개 번들(쪽 단위). 볼 수 있을 때만(비공개는 팔로우 승인 뒤) */
export const otherBunchPublishedQueryOptions = (
  targetId: string,
  viewerId: string | null | undefined,
  canView: boolean,
) =>
  infiniteQueryOptions({
    queryKey: bunchHomeKeys.otherBunchPublishedPages(targetId, viewerId ?? null),
    initialPageParam: FIRST_PAGE,
    queryFn:
      viewerId === undefined || !canView
        ? skipToken
        : ({ pageParam, signal }) => getPublishedBundles(targetId, pageParam, signal),
    getNextPageParam: nextPageOf,
  });

/** 다른 번치의 멤버 명단. 볼 수 있을 때만(비공개는 팔로우 승인 뒤) */
export const otherBunchMembersQueryOptions = (
  targetId: string,
  viewerId: string | null | undefined,
  canView: boolean,
) =>
  queryOptions({
    queryKey: bunchHomeKeys.otherBunchMembers(targetId, viewerId ?? null),
    queryFn:
      viewerId === undefined || !canView
        ? skipToken
        : ({ signal }) => getBunchMembers(targetId, signal),
    select: toBunchMembers,
  });

/**
 * 팔로우·요청·취소. 누르는 즉시 예상 상태(공개는 팔로잉, 비공개는 요청됨, 취소는 없음)를 그 번치 홈과 팔로워·팔로잉 목록에 반영
 * 성공하면 응답 상태로 확정하고 개수·열람 범위는 뒤에서 다시 받음(기다리지 않음). 실패하면 되돌리고 공통 토스트(meta)
 * `silentErrorCodes`는 부르는 화면이 따로 안내해 공통 토스트를 뺄 오류 코드
 */
export const useFollowBunchMutation = (
  viewerId: string | null | undefined,
  silentErrorCodes?: readonly string[],
) => {
  const queryClient = useQueryClient();
  const homeKey = (targetId: string) => bunchHomeKeys.otherBunchHome(targetId, viewerId ?? null);
  // 팔로워·팔로잉 목록 key는 [...follows(), 번치, 명의, ...]라 지금 명의의 목록만 고름(다른 명의의 행 상태는 다름)
  const viewerAt = bunchHomeKeys.follows().length + 1;
  const ownLists = {
    queryKey: bunchHomeKeys.follows(),
    predicate: (query: { queryKey: readonly unknown[] }) =>
      query.queryKey[viewerAt] === (viewerId ?? null),
  };
  const mutationKey = bunchHomeKeys.changeFollow(viewerId);
  // 그 번치 홈과 팔로워·팔로잉 목록을 같은 상태로 바꿈
  const apply = (targetId: string, state: FollowState, followId?: number | null) => {
    queryClient.setQueryData<Home>(homeKey(targetId), (home) =>
      withHomeFollow(home, state, followId),
    );
    queryClient.setQueriesData(ownLists, (data: unknown) =>
      withListFollow(data, targetId, state, followId),
    );
  };
  return useMutation({
    mutationKey,
    meta: { errorMessage: BUNCH_HOME_MESSAGES.followFailed, silentErrorCodes },
    onMutate: async ({ targetId, change }: { targetId: string; change: FollowChange }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: homeKey(targetId) }),
        queryClient.cancelQueries(ownLists),
      ]);
      // 되돌림은 그 번치 항목만 기준값으로(같은 목록에서 동시에 바꾼 다른 번치 행을 덮지 않게)
      const home = queryClient.getQueryData<Home>(homeKey(targetId));
      const lists = queryClient.getQueriesData(ownLists).map(([, data]) => data);
      const before = {
        home: home && { followState: home.followState, followId: home.followId },
        row: lists.map((data) => listFollowOf(data, targetId)).find(Boolean),
      };
      // 공개 여부를 캐시에서 모르면 팔로우는 응답을 기다려 반영
      const visibility =
        home?.bunch.visibility ??
        lists.map((data) => listVisibilityOf(data, targetId)).find(Boolean);
      if (change.kind === 'unfollow') apply(targetId, 'NONE', null);
      else if (visibility) apply(targetId, expectedFollowState(visibility === 'PRIVATE'));
      return before;
    },
    mutationFn: async ({ targetId, change }: { targetId: string; change: FollowChange }) => {
      if (!viewerId) throw new Error('팔로우할 내 번치가 없습니다.');
      const unfollow = async (followId: string | undefined) => {
        // 팔로우 중일 때만 부르므로, 관계 ID가 없는 응답이면 PUT(이미 있으면 같은 관계)으로 ID를 얻음
        const id =
          followId ??
          (await followBunch(viewerId, targetId).then((found) =>
            found.followId ? toDomainId(found.followId) : undefined,
          ));
        if (!id) throw new Error('팔로우 ID가 없습니다.');
        try {
          const response = await unfollowBunch(viewerId, targetId, id);
          // 관계 ID가 지금 관계와 다르면 서버가 지우지 않고 200으로 지금 관계를 돌려줘, 남아 있으면 실패로 봄
          // 코드 결함이 아니라 다시 받기로 맞춰지는 경쟁이라 오류 보고에서 제외
          if (response.cancelled === 'NONE' && response.followState !== 'NONE') {
            throw new DiscardedResponseError('follow cancel relation mismatch');
          }
          return response;
        } catch (error) {
          if (!isApiError(error) || error.status !== 404) throw error;
          // 404는 이미 해제됐거나 오래된 ID라 다시 받아 관계가 없을 때만 성공으로 봄
          const home = await queryClient.fetchQuery({
            ...otherBunchHomeQueryOptions(targetId, viewerId),
            staleTime: 0,
          });
          if (home.followState && home.followState !== 'NONE') throw error;
          return { followState: 'NONE' as const };
        }
      };
      const result =
        change.kind === 'follow'
          ? await followBunch(viewerId, targetId)
          : await unfollow(change.followId);
      // 팔로우 응답에 관계 ID가 없으면 아는 값을 유지(지우면 다음 취소가 ID를 다시 얻으려 PUT을 보냄), 취소는 관계가 없어짐
      const followId =
        change.kind === 'unfollow' ? null : 'followId' in result ? result.followId : undefined;
      apply(targetId, result.followState, followId);
      // 번치 검색 결과는 다시 받지 않는 캐시라 확정값만 그 행에 씀(요청 중에 검색으로 돌아와 이미 마운트된 경우, 순서·스크롤 유지)
      queryClient.setQueriesData(
        { queryKey: sharedKeys.bunchSearchResults(viewerId) },
        (data: unknown) => withListFollow(data, targetId, result.followState, followId),
      );
      return result.followState;
    },
    onError: (_error, { targetId }, before) => {
      const prevHome = before?.home;
      if (prevHome) {
        queryClient.setQueryData<Home>(homeKey(targetId), (home) =>
          withHomeFollow(home, prevHome.followState ?? 'NONE', prevHome.followId ?? null),
        );
      }
      if (before?.row) {
        const { followState, followId } = before.row;
        queryClient.setQueriesData(ownLists, (data: unknown) =>
          withListFollow(data, targetId, followState, followId),
        );
      }
    },
    // 개수·열람 범위·버튼은 서버 값으로 맞춤(그 번치가 들어 있는 모든 목록, 피드 멤버 프로필은 들어올 때마다 다시 받음)
    onSettled: (_result, error, { targetId }) => {
      const target = { queryKey: bunchHomeKeys.otherBunch(targetId) };
      void Promise.all([
        // 차단된 번치는 받아 둔 내용을 비우고 받음(접근 제한 화면 전에 옛 내용이 보이지 않게)
        isBlockedBunchError(error)
          ? queryClient.resetQueries(target)
          : queryClient.invalidateQueries(target),
        // 이 명의의 다른 팔로우가 아직 도는 중이면 목록은 마지막 처리가 다시 받음(서버 반영 전 표시가 되돌아가지 않게)
        ...(queryClient.isMutating({ mutationKey }) > 1
          ? []
          : [queryClient.invalidateQueries({ queryKey: bunchHomeKeys.follows() })]),
        ...(viewerId
          ? [queryClient.invalidateQueries({ queryKey: sharedKeys.bunchHome(viewerId) })]
          : []),
        // 번치 검색 결과는 돌아왔을 때 결과·스크롤을 두려고 다시 받지 않는 캐시라, 오래됨으로만 표시해 돌아오면 뒤에서 다시 받게 함
        // 검색 화면에 있는 동안은 다시 받지 않음(그 화면의 팔로우는 버튼 상태를 따로 두고 떠날 때 캐시에 씀, 목록이 밀리지 않게)
        queryClient.invalidateQueries({
          queryKey: sharedKeys.bunchSearchResults(viewerId ?? null),
          refetchType: 'none',
        }),
      ]);
    },
  });
};
