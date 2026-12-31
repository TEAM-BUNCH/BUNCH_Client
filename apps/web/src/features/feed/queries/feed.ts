import {
  type InfiniteData,
  infiniteQueryOptions,
  type Query,
  type QueryClient,
  skipToken,
  useQueryClient,
} from '@tanstack/react-query';
import { isUnavailableTarget } from '@/shared/api/client/errorStatus';
import { toDomainId } from '@/shared/api/client/ids';
import { persistedFirstPage } from '@/shared/query/persistence';
import { getBundleDetail } from '../api/bundleDetail';
import { getFeedPage } from '../api/feed';
import {
  type FeedPage,
  justUploadedOf,
  keepJustUploaded,
  withoutJustUploaded,
} from '../model/feed';
import { feedKeys } from './keys';

type FeedData = InfiniteData<FeedPage, string | undefined>;
type ShouldDrop = (_item: FeedPage['items'][number]) => boolean;
type JustUploaded = ReturnType<typeof justUploadedOf>[number];
const releaseVersions = new WeakMap<Query, number>();
const pendingRemovals = new WeakMap<QueryClient, Set<Set<ShouldDrop>>>();

const withoutItems = (page: FeedPage, removed: ReadonlySet<ShouldDrop>) =>
  removed.size === 0
    ? page
    : {
        ...page,
        items: page.items.filter((item) => ![...removed].some((shouldDrop) => shouldDrop(item))),
      };

/**
 * 캐시를 바로 바꾸고, 받는 중이면 끝난 뒤 한 번 더 바꿈(진행 중인 요청은 시작할 때의 쪽으로 결과를 덮음)
 * 실패하면 덮지 않으므로 그대로 둠
 */
const applyThroughFetch = (client: QueryClient, query: Query, apply: () => void) => {
  const { data, status, error, isInvalidated } = query.state;
  apply();
  // 캐시를 바꾸면 성공 상태가 돼 「다시 시도」가 사라지므로, 보이던 목록의 실패 상태는 되돌림
  if (status === 'error' && data !== undefined) query.setState({ status, error, isInvalidated });
  if (query.state.fetchStatus === 'idle') return;
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.query !== query) return;
    if (event.type === 'removed') unsubscribe();
    else if (query.state.fetchStatus === 'idle') {
      unsubscribe();
      if (query.state.status !== 'error') apply();
    }
  });
};

const dropFromList = (client: QueryClient, query: Query, removed: ReadonlySet<ShouldDrop>) =>
  applyThroughFetch(client, query, () =>
    client.setQueryData<FeedData>(
      query.queryKey,
      (data) => data && { ...data, pages: data.pages.map((page) => withoutItems(page, removed)) },
    ),
  );

const isBundle =
  (bundleId: string): ShouldDrop =>
  (item) =>
    'bundle' in item && toDomainId(item.bundle.id) === bundleId;

/** 조건에 맞는 자리를 받은 페이지와 아직 도착하지 않은 첫 응답에서 뺌(번들·광고 공용) */
export const dropFeedItems = (client: QueryClient, shouldDrop: ShouldDrop) => {
  for (const removed of pendingRemovals.get(client) ?? []) removed.add(shouldDrop);
  const removed = new Set([shouldDrop]);
  for (const query of client.getQueryCache().findAll({ queryKey: feedKeys.lists() })) {
    dropFromList(client, query, removed);
  }
};

/** 지운·멤버 공개·신고한 번들 카드를 피드에서 뺌 */
export const dropFromFeed = (client: QueryClient, bundleId: string) =>
  dropFeedItems(client, isBundle(bundleId));

const trackFirstPageRemovals = (client: QueryClient) => {
  const pending = pendingRemovals.get(client) ?? new Set<Set<ShouldDrop>>();
  pendingRemovals.set(client, pending);
  const removed = new Set<ShouldDrop>();
  pending.add(removed);
  return {
    removed,
    stop: () => {
      pending.delete(removed);
      if (pending.size === 0) pendingRemovals.delete(client);
    },
  };
};

const patchFirstPage = (data: FeedData | undefined, patch: (_page: FeedPage) => FeedPage) =>
  data && { ...data, pages: data.pages.map((page, index) => (index === 0 ? patch(page) : page)) };

// 붙잡은 카드는 피드 응답에 다시 오지 않아 상세로 최신 값(수정·댓글 수·사진 주소)을 맞춤
// 지워졌거나 멤버 공개로 바뀌었으면 빼고, 일시 오류면 받은 카드를 그대로 둠
const refreshKept = async (item: JustUploaded): Promise<JustUploaded | undefined> => {
  const { bundle } = item;
  try {
    const detail = await getBundleDetail(toDomainId(bundle.bunch.id), toDomainId(bundle.id));
    if (detail.visibility === 'PRIVATE') return undefined;
    const { title, date, photos, locations, likeCount, likedByCurrentBunch, commentCount } = detail;
    return {
      ...item,
      bundle: {
        ...bundle,
        ...{ title, date, photos, locations, likeCount, likedByCurrentBunch, commentCount },
      },
    };
  } catch (error) {
    return isUnavailableTarget(error) ? undefined : item;
  }
};

/**
 * 첫 쪽. 서버는 방금 올린 번들을 응답에 담는 순간 본 것으로 기록해 다음부터 빼므로, 앞서 받은 카드를 이어 붙임(6.1.1 로직 7)
 * 요청이 도중에 취소돼도 받은 카드를 잃지 않게 응답이 오면 캐시에 바로 넣음(그래서 취소 신호도 넘기지 않음)
 */
const getFirstPage = async (client: QueryClient, viewerId: string | null) => {
  const key = feedKeys.list(viewerId);
  const cache = client.getQueryCache();
  const query = cache.find({ queryKey: key });
  const releaseVersion = query && releaseVersions.get(query);
  const wasReleased = () => query && releaseVersions.get(query) !== releaseVersion;
  const tracking = trackFirstPageRemovals(client);
  let page: FeedPage;
  try {
    page = withoutItems(await getFeedPage(undefined), tracking.removed);
  } finally {
    tracking.stop();
  }
  if (cache.find({ queryKey: key }) !== query || wasReleased()) return withoutJustUploaded(page);
  const fresh = justUploadedOf(page);
  if (query && fresh.length > 0) {
    applyThroughFetch(client, query, () => {
      if (wasReleased()) return;
      client.setQueryData<FeedData>(key, (data) =>
        data
          ? patchFirstPage(data, (first) => keepJustUploaded(first, fresh))
          : { pages: [page], pageParams: [undefined] },
      );
    });
  }
  const freshIds = new Set(fresh.map((item) => item.bundle.id));
  const kept = justUploadedOf(client.getQueryData<FeedData>(key)?.pages[0]).filter(
    (item) => !freshIds.has(item.bundle.id),
  );
  if (kept.length === 0) return page;
  const latest = await Promise.all(kept.map(refreshKept));
  if (cache.find({ queryKey: key }) !== query || wasReleased()) return withoutJustUploaded(page);
  // 볼 수 없게 된 카드는 앞 요청이 끝난 뒤 다시 넣지 못하게 지운 카드처럼 뺌
  const gone = kept.filter((_, index) => !latest[index]);
  if (query && gone.length > 0) {
    dropFromList(client, query, new Set(gone.map((item) => isBundle(toDomainId(item.bundle.id)))));
  }
  const refreshed = new Map(kept.map((item, index) => [item.bundle.id, latest[index]]));
  // 상세를 기다리는 사이 추가되거나 제거된 카드는 지금 캐시를 기준으로 삼음
  const stillKept = justUploadedOf(client.getQueryData<FeedData>(key)?.pages[0]).map(
    (item) => refreshed.get(item.bundle.id) ?? item,
  );
  const currentIds = new Set(stillKept.map((item) => item.bundle.id));
  const items = page.items.filter(
    (item) => !('bundle' in item) || !item.justUploaded || currentIds.has(item.bundle.id),
  );
  return keepJustUploaded({ ...page, items }, stillKept);
};

/**
 * 피드를 쪽 단위로 받음. 명의를 알기 전(undefined)에는 요청하지 않음
 * 차단·팔로우·소속 변경이 바로 반영되게 화면에 들어올 때마다 다시 받음
 */
export const feedQueryOptions = (viewerId: string | null | undefined) =>
  infiniteQueryOptions({
    queryKey: feedKeys.list(viewerId ?? null),
    initialPageParam: undefined as string | undefined,
    // signal은 읽는 순간 화면을 떠날 때 취소되므로 다음 쪽에서만 읽음
    queryFn:
      viewerId === undefined
        ? skipToken
        : (context) =>
            context.pageParam === undefined
              ? getFirstPage(context.client, viewerId)
              : getFeedPage(context.pageParam, context.signal),
    refetchOnMount: 'always',
    // 앱을 다시 열면 지난 첫 쪽을 먼저 보이고 다시 받음(차단·팔로우 변경은 다시 받은 뒤 반영)
    ...persistedFirstPage,
    // 방금 올린 번들은 앱을 다시 열면 빠져야 해 저장하지 않음
    meta: {
      ...persistedFirstPage.meta,
      persistPage: (page) => withoutJustUploaded(page as FeedPage),
    },
    // 같은 cursor가 다시 오면 무한 반복하지 않고 거기서 끝냄
    getNextPageParam: (lastPage, _pages, _lastParam, allParams) =>
      lastPage.hasNext && lastPage.nextCursor && !allParams.includes(lastPage.nextCursor)
        ? lastPage.nextCursor
        : undefined,
  });

/** 처음부터 다시 받기(받은 쪽을 버림). 번치·팔로우가 바뀌어 커서를 이어 쓸 수 없을 때. 방금 올린 번들 카드는 남김 */
export const useRestartFeed = (viewerId: string | null | undefined) => {
  const queryClient = useQueryClient();
  return async () => {
    const key = feedKeys.list(viewerId ?? null);
    queryClient.setQueryData<FeedData>(
      key,
      (data) => data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    );
    await queryClient.invalidateQueries({ queryKey: key, exact: true });
  };
};

/** 받은 피드를 다시 받음(내가 올린 번들이 발행돼 목록에 새로 들어올 때, #791) */
export const useRefreshFeedLists = () => {
  const queryClient = useQueryClient();
  return async () => {
    // 첫 받기가 진행 중이면 새 요청이 거기에 합쳐져 발행 전 목록으로 끝날 수 있어, 끝난 뒤 다시 받음
    const loading = {
      queryKey: feedKeys.lists(),
      predicate: ({ state }: { state: { data: unknown } }) => state.data === undefined,
    };
    if (queryClient.isFetching(loading) > 0) {
      await queryClient.refetchQueries(loading, { cancelRefetch: false });
    }
    await queryClient.invalidateQueries({ queryKey: feedKeys.lists() });
  };
};

/** 붙잡아 둔 방금 올린 번들을 놓음(당겨서 새로고침, 6.1.1 로직 7) */
export const useReleaseJustUploaded = () => {
  const queryClient = useQueryClient();
  return () => {
    const filter = { queryKey: feedKeys.lists() };
    for (const query of queryClient.getQueryCache().findAll(filter)) {
      // 갱신 전에 출발한 요청이 늦게 도착해도 카드를 되살리지 않음
      releaseVersions.set(query, (releaseVersions.get(query) ?? 0) + 1);
    }
    queryClient.setQueriesData<FeedData>(filter, (data) =>
      patchFirstPage(data, withoutJustUploaded),
    );
  };
};
