import type { z } from 'zod';
import {
  type InfiniteData,
  type QueryClient,
  infiniteQueryOptions,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import type { FollowState } from '@/shared/lib/followStatus';
import type { RecentSearchBunch } from '../lib/types';
import {
  clearRecentSearches,
  deleteRecentSearch,
  getRecentSearches,
  getRecommendedBunches,
  saveRecentSearch,
  searchBunches,
} from '../api/bunchSearch';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';
import {
  type searchPageSchema,
  toRecentSearches,
  toRecommendedBunches,
  toSearchResultPage,
} from '../model/bunchSearch';
import { bunchSearchKeys } from './keys';

const FIRST_PAGE = 0;

/**
 * 검색 결과(쪽 단위, 목록 끝에서 이어서 받음). 명의를 알기 전(undefined)이나 검색어가 비면 요청하지 않음
 * 프로필에서 돌아오면 받아 둔 결과를 그대로 보여야 해서(6.4.4) 화면에 있는 동안은 다시 받지 않음
 * 검색어가 바뀌어 새 결과를 받는 동안은 이전 결과를 그대로 둠(스켈레톤·결과 없음이 깜빡이지 않게)
 * 이전 결과는 같은 명의일 때만(명의마다 지금 번치 줄이 달라 잘못 번치 메인으로 가거나 저장을 건너뛰지 않게)
 */
export const searchResultsQueryOptions = (viewerId: string | null | undefined, query: string) =>
  infiniteQueryOptions({
    queryKey: bunchSearchKeys.results(viewerId ?? null, query),
    initialPageParam: FIRST_PAGE,
    queryFn:
      viewerId === undefined || query === ''
        ? skipToken
        : ({ pageParam, signal }) => searchBunches(query, pageParam, signal),
    getNextPageParam: (last, _pages, lastPage) => (last.hasNext ? lastPage + 1 : undefined),
    select: (data) => ({ ...data, pages: data.pages.map(toSearchResultPage) }),
    // queryKey[1]은 명의(bunchSearchKeys.viewer 자리). 키 앞쪽이 바뀌면 여기도 함께 고침
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === (viewerId ?? null) ? previous : undefined,
    staleTime: Infinity,
    // 팔로우로 오래됨이 표시돼도 화면에 있는 동안은 다시 받지 않음(돌아올 때 다시 받음, 목록이 밀리지 않게)
    // 예외는 떠난 뒤 끝난 팔로우(useSaveSearchFollow)
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

/** 최근 검색. 들어올 때마다 다시 받음(그사이 다른 기기·번치 이름 변경) */
export const recentSearchesQueryOptions = (viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: bunchSearchKeys.recent(viewerId ?? null),
    queryFn: viewerId === undefined ? skipToken : ({ signal }) => getRecentSearches(signal),
    select: toRecentSearches,
    staleTime: 0,
  });

/**
 * 추천 번치. 들어올 때마다 새로 받고 화면에 있는 동안은 같은 목록(6.4.3)
 * 화면에 있는 동안은 다시 받지 않게 staleTime은 끝없이, 화면을 떠나면(프로필로 이동 포함) 바로 버려 다음에 그릴 때 새로 받음
 */
export const recommendedBunchesQueryOptions = (viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: bunchSearchKeys.recommendations(viewerId ?? null),
    queryFn: viewerId === undefined ? skipToken : ({ signal }) => getRecommendedBunches(signal),
    select: toRecommendedBunches,
    staleTime: Infinity,
    gcTime: 0,
  });

type RecentData = Parameters<typeof toRecentSearches>[0];

/** 최근 검색 쓰기(저장·삭제·모두 지우기)는 차례대로 보냄. 늦은 저장이 뒤의 삭제를 되살리지 않게(화면을 떠나도 QueryClient가 순서를 지킴) */
const recentWriteScope = (viewerId: string | null | undefined) => ({
  id: `bunch-search-recent:${viewerId ?? 'none'}`,
});

/** 최근 검색 한 줄 삭제. 끝나면 목록에서 바로 뺌, 실패하면 오류 토스트와 목록 유지(6.4.2) */
export const useDeleteRecentSearchMutation = (viewerId: string | null | undefined) => {
  const queryClient = useQueryClient();
  const key = bunchSearchKeys.recent(viewerId ?? null);
  return useMutation({
    scope: recentWriteScope(viewerId),
    meta: { errorMessage: text.deleteFailed },
    mutationFn: (bunch: RecentSearchBunch) => deleteRecentSearch(bunch.id),
    onSuccess: async (_data, bunch) => {
      // 진행 중인 재조회가 빼기 전 응답으로 덮지 않게 멈춘 뒤 뺌
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<RecentData>(key, (data) =>
        data
          ? { ...data, items: data.items.filter((item) => String(item.bunch.id) !== bunch.id) }
          : data,
      );
    },
  });
};

/** 최근 검색 모두 지우기(확인 없음). 실패하면 오류 토스트와 목록 유지 */
export const useClearRecentSearchesMutation = (viewerId: string | null | undefined) => {
  const queryClient = useQueryClient();
  const key = bunchSearchKeys.recent(viewerId ?? null);
  return useMutation({
    scope: recentWriteScope(viewerId),
    meta: { errorMessage: text.deleteFailed },
    mutationFn: clearRecentSearches,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<RecentData>(key, (data) => (data ? { ...data, items: [] } : data));
    },
  });
};

/**
 * 최근 검색에 넣음(프로필로 가는 이동은 기다리지 않음). 실패는 알리지 않음(최근 검색은 보조 기능)
 * 돌아오면 최근 검색을 다시 받게 끝나면 무효화
 */
export const useSaveRecentSearchMutation = (viewerId: string | null | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    scope: recentWriteScope(viewerId),
    mutationFn: saveRecentSearch,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: bunchSearchKeys.recent(viewerId ?? null) }),
  });
};

type ResultsData = InfiniteData<z.infer<typeof searchPageSchema>>;
type FollowItem = {
  bunch: { id: number };
  followState?: FollowState | null | undefined;
  followId?: number | null | undefined;
};

/** 번치 검색 화면에서 바꾼 팔로우 상태(명의별) */
export type SearchFollowChange = { viewerId: string; bunchId: string; followState: FollowState };

// 바꾼 번치의 관계 ID는 옛 값일 수 있어 비움(취소할 때 요청 쪽이 다시 얻음)
const withFollow = <T extends FollowItem>(
  item: T,
  { bunchId, followState }: SearchFollowChange,
): T => (String(item.bunch.id) === bunchId ? { ...item, followState, followId: null } : item);

const saveSearchFollows = (queryClient: QueryClient, changes: readonly SearchFollowChange[]) => {
  for (const change of changes) {
    queryClient.setQueriesData<ResultsData>(
      { queryKey: bunchSearchKeys.allResults(change.viewerId) },
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => withFollow(item, change)),
          })),
        },
    );
  }
  // 쓰기가 오래됨 표시를 지워 다시 표시. 돌아와 있는 화면은 요청 전 응답을 받았을 수 있어 다시 받음
  for (const viewerId of new Set(changes.map((change) => change.viewerId))) {
    void queryClient.invalidateQueries({ queryKey: bunchSearchKeys.allResults(viewerId) });
  }
};

/**
 * 이 화면에서 바꾼 팔로우 상태를 검색 결과 캐시에 씀. 화면에 있는 동안은 버튼 상태로 보여(목록이 밀리지 않게) 떠날 때 씀
 * 성공한 요청의 확정값은 요청 쪽 mutation도 그 행에 씀
 * 떠난 뒤 끝난 요청은 돌려주는 함수로 씀(추천은 떠나면 버려 쓰지 않음)
 */
export const useSaveSearchFollow = (changes: {
  readonly current: ReadonlyMap<string, SearchFollowChange>;
}) => {
  const queryClient = useQueryClient();
  useEffect(
    () => () => saveSearchFollows(queryClient, [...changes.current.values()]),
    [changes, queryClient],
  );
  return (change: SearchFollowChange) => saveSearchFollows(queryClient, [change]);
};
