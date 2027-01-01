import { type InfiniteData, useInfiniteQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type { FeedPage } from '../model/feed';
import {
  dropFeedItems,
  dropFromFeed,
  feedQueryOptions,
  useRefreshFeedLists,
  useReleaseJustUploaded,
  useRestartFeed,
} from './feed';
import { feedKeys } from './keys';

const DETAIL_PATH = '/api/bunches/:bunchId/published-bundles/:bundleId';

const bundleItem = (id: number, publishedAt: string, justUploaded = false) => ({
  type: 'BUNDLE',
  segment: 'PUBLIC',
  justUploaded,
  bundle: {
    id,
    bunch: { id: 1, name: '여행가조', characterType: 'TYPE_1', visibility: 'PUBLIC' },
    publishedAt,
    title: `번들 ${id}`,
    photos: [],
    locations: [],
    participants: [],
    likeCount: 0,
    likedByCurrentBunch: false,
    commentCount: 0,
  },
});
const pageOf = (items: unknown[]) => ({
  anchorTime: '2026-12-20T00:00:00Z',
  canInteract: true,
  size: 10,
  bundleCount: items.length,
  items,
  hasNext: false,
  endReached: true,
});
const OLD = bundleItem(1, '2026-12-01T00:00:00Z');
const OLDER = bundleItem(2, '2026-11-30T00:00:00Z');
const MINE = bundleItem(100, '2026-12-19T00:00:00Z', true);
const NEWER = bundleItem(101, '2026-12-20T00:00:00Z', true);
const NEXT_PAGE_FAILED = {
  status: 'error',
  fetchMeta: { fetchMore: { direction: 'forward' } },
};

// 서버처럼 방금 올린 번들은 응답에 한 번만 담음. gate가 있으면 그 응답을 붙잡음
const serveOnce = (...responses: { items: unknown[]; gate?: Promise<void> }[]) => {
  let calls = 0;
  server.use(
    http.get('/api/feed', async () => {
      const response = responses[calls];
      calls += 1;
      await response?.gate;
      return ok(pageOf(response?.items ?? [OLD]) as never);
    }),
  );
  return () => calls;
};
const serveDetail = (overrides: Record<string, unknown> = {}) =>
  server.use(
    http.get(DETAIL_PATH, ({ params }) =>
      ok({
        ...bundleItem(Number(params.bundleId), '2026-12-19T00:00:00Z').bundle,
        bunchId: 1,
        contributors: [],
        comments: [],
        visibility: 'PUBLIC',
        permissions: { canEdit: true, canDelete: true, canReport: false },
        ...overrides,
      } as never),
    ),
  );
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const render = () => {
  const client = createTestQueryClient();
  const view = renderHook(
    () => ({
      feed: useInfiniteQuery(feedQueryOptions('1')),
      release: useReleaseJustUploaded(),
      refreshLists: useRefreshFeedLists(),
      restart: useRestartFeed('1'),
    }),
    { wrapper: createQueryWrapper(client) },
  );
  const bundles = () =>
    (client.getQueryData<InfiniteData<FeedPage>>(feedKeys.list('1'))?.pages ?? []).flatMap((page) =>
      page.items.flatMap((item) => ('bundle' in item ? [item.bundle] : [])),
    );
  const ids = () => bundles().map((bundle) => bundle.id);
  return { client, bundles, ids, ...view };
};

beforeEach(() => serveDetail());

describe('feedQueryOptions', () => {
  it('앱을 다시 열 때 보이도록 첫 쪽만 저장하되, 방금 올린 번들은 저장본에서 뺀다', () => {
    const { meta } = feedQueryOptions('1');
    expect(meta).toMatchObject({ persist: true, persistFirstPageOnly: true });
    expect(meta?.persistPage?.(pageOf([MINE, OLD]))).toMatchObject({ items: [OLD] });
  });
});

describe('방금 올린 번들 카드(6.1.1 로직 7)', () => {
  it('저절로 다시 받을 때 서버가 빼도 맨 위에 남고, 새로 온 번들은 그보다 위에 온다', async () => {
    serveOnce({ items: [MINE, OLD] }, { items: [NEWER, OLD] });
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    await act(async () => void (await result.current.feed.refetch()));

    expect(ids()).toEqual([101, 100, 1]);
  });

  it('남긴 카드는 상세의 최신 값으로 맞추고, 볼 수 없게 됐으면 뺀다', async () => {
    serveOnce({ items: [MINE, OLD] });
    const { result, bundles, ids } = render();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    serveDetail({ title: '고친 제목', commentCount: 3 });
    await act(async () => void (await result.current.feed.refetch()));
    expect(bundles()[0]).toMatchObject({ id: 100, title: '고친 제목', commentCount: 3 });

    server.use(http.get(DETAIL_PATH, () => fail(500, 'COMMON_500')));
    await act(async () => void (await result.current.feed.refetch()));
    expect(ids()).toEqual([100, 1]);

    server.use(http.get(DETAIL_PATH, () => fail(404, 'RESOURCE_001')));
    await act(async () => void (await result.current.feed.refetch()));
    expect(ids()).toEqual([1]);
  });

  it('당겨서 새로고침하면 새로 받은 목록에서 빠진다', async () => {
    serveOnce({ items: [MINE, OLD] });
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    act(() => void result.current.release());
    expect(ids()).toEqual([1]);
    await act(async () => void (await result.current.feed.refetch()));

    expect(ids()).toEqual([1]);
  });

  it('커서를 이어 쓸 수 없어 처음부터 다시 받아도 남는다', async () => {
    serveOnce({ items: [MINE, OLD] });
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    await act(async () => void (await result.current.restart()));

    expect(ids()).toEqual([100, 1]);
  });

  it('커서를 다시 받을 때 멤버 공개로 바뀐 카드는 뺀다', async () => {
    serveOnce({ items: [MINE, OLD] });
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    serveDetail({ visibility: 'PRIVATE' });
    await act(async () => void (await result.current.restart()));

    expect(ids()).toEqual([1]);
  });

  it('당겨서 새로고침 전에 시작한 응답은 늦게 와도 카드를 되살리지 않는다', async () => {
    const oldResponse = deferred();
    const calls = serveOnce({ items: [OLD] }, { items: [MINE, OLD], gate: oldResponse.promise });
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([1]));

    let refetch: Promise<unknown> | undefined;
    act(() => {
      refetch = result.current.feed.refetch();
    });
    await waitFor(() => expect(calls()).toBe(2));

    act(() => void result.current.release());
    oldResponse.resolve();
    await act(async () => void (await refetch));

    expect(ids()).toEqual([1]);
  });

  it.each([100, 101, 1])(
    '상세 갱신 중 지운 번들 %i는 응답이 와도 되살리지 않는다',
    async (removed) => {
      serveOnce({ items: [MINE, OLD] }, { items: [NEWER, OLD] });
      const { client, result, ids } = render();
      await waitFor(() => expect(ids()).toEqual([100, 1]));

      const request = deferred();
      const response = deferred();
      server.use(
        http.get(DETAIL_PATH, async () => {
          request.resolve();
          await response.promise;
          return fail(500, 'COMMON_500');
        }),
      );
      let refetch: Promise<unknown> | undefined;
      act(() => {
        refetch = result.current.feed.refetch();
      });
      await request.promise;
      act(() => void dropFromFeed(client, String(removed)));
      response.resolve();
      await act(async () => void (await refetch));

      expect(ids()).toEqual([101, 100, 1].filter((id) => id !== removed));
    },
  );

  it('첫 피드 응답 전에 제거한 번들은 응답이 와도 나타나지 않는다', async () => {
    const slow = deferred();
    const calls = serveOnce({ items: [NEWER, MINE, OLD], gate: slow.promise });
    const { client, ids } = render();
    await waitFor(() => expect(calls()).toBe(1));

    act(() => void dropFromFeed(client, '100'));
    slow.resolve();
    await waitFor(() => expect(ids()).toEqual([101, 1]));
  });

  it('캐시가 없는 첫 조회를 취소해도 늦게 받은 새 번들을 보존한다', async () => {
    const slow = deferred();
    const calls = serveOnce({ items: [MINE, OLD], gate: slow.promise });
    const { client, result, ids } = render();
    await waitFor(() => expect(calls()).toBe(1));

    await act(async () => void (await client.cancelQueries({ queryKey: feedKeys.lists() })));
    expect(ids()).toEqual([]);
    slow.resolve();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    await act(async () => void (await result.current.feed.refetch()));
    expect(calls()).toBe(2);
    expect(ids()).toEqual([100, 1]);
  });

  it('첫 피드 응답 전에 뺀 광고는 취소한 요청의 응답이 늦게 와도 나타나지 않고, 새 번들은 보존한다', async () => {
    const ad = {
      type: 'ADVERTISEMENT',
      advertisement: {
        id: 71,
        name: '플로디스튜디오',
        introduction: '도자기 원데이 클래스',
        photoUrl: '/ad.jpg',
        tags: [],
        externalLink: 'https://example.com/ad-71',
        place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오' },
        pinned: false,
        pinId: null,
        canPin: true,
        likeCount: 0,
        likedByCurrentBunch: false,
      },
    };
    const slow = deferred();
    const calls = serveOnce({ items: [MINE, ad, OLD], gate: slow.promise });
    const { client } = render();
    await waitFor(() => expect(calls()).toBe(1));

    await act(async () => void (await client.cancelQueries({ queryKey: feedKeys.lists() })));
    act(() => dropFeedItems(client, (item) => 'advertisement' in item));
    slow.resolve();

    const received = () =>
      client
        .getQueriesData<InfiniteData<FeedPage>>({ queryKey: feedKeys.lists() })
        .flatMap(([, data]) => data?.pages.flatMap((page) => page.items) ?? [])
        .map((item) => ('bundle' in item ? item.bundle.id : item.type));
    await waitFor(() => expect(received()).toEqual([100, 1]));
  });

  it('새 번들을 담은 응답이 오는 중에 다시 받아도 잃지 않는다', async () => {
    const slow = deferred();
    const calls = serveOnce({ items: [OLD] }, { items: [MINE, OLD], gate: slow.promise });
    const { client, result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([1]));

    act(() => void result.current.feed.refetch());
    await waitFor(() => expect(calls()).toBe(2));
    // 앞 요청을 취소하고 새로 받음(서버는 이미 본 것으로 기록해 새 응답에는 없음)
    await act(async () => void (await client.invalidateQueries({ queryKey: feedKeys.lists() })));
    expect(ids()).toEqual([1]);
    slow.resolve();

    await waitFor(() => expect(ids()).toEqual([100, 1]));
  });

  it('상세 갱신을 기다리는 중 늦은 첫 쪽 응답에서 받은 새 카드를 유지한다', async () => {
    const olderResponse = deferred();
    const detailRequest = deferred();
    const detailResponse = deferred();
    const calls = serveOnce(
      { items: [MINE, OLD] },
      { items: [NEWER, OLD], gate: olderResponse.promise },
    );
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    server.use(
      http.get(DETAIL_PATH, async () => {
        detailRequest.resolve();
        await detailResponse.promise;
        return fail(500, 'COMMON_500');
      }),
    );
    act(() => void result.current.feed.refetch());
    await waitFor(() => expect(calls()).toBe(2));

    let winningRefetch: Promise<unknown> | undefined;
    act(() => {
      winningRefetch = result.current.feed.refetch();
    });
    await detailRequest.promise;
    olderResponse.resolve();
    await waitFor(() => expect(ids()).toEqual([101, 100, 1]));
    detailResponse.resolve();
    await act(async () => void (await winningRefetch));

    expect(ids()).toEqual([101, 100, 1]);
  });

  it('늦게 받은 새 카드도 뒤 요청이 상세로 볼 수 없음을 확인했으면 되살리지 않는다', async () => {
    const late = deferred();
    const latest = deferred();
    const calls = serveOnce(
      { items: [OLD] },
      { items: [MINE, OLD], gate: late.promise },
      { items: [OLD], gate: latest.promise },
    );
    serveDetail({ visibility: 'PRIVATE' });
    const { result, ids } = render();
    await waitFor(() => expect(ids()).toEqual([1]));
    act(() => void result.current.feed.refetch());
    await waitFor(() => expect(calls()).toBe(2));
    let refetch: Promise<unknown> | undefined;
    act(() => {
      refetch = result.current.feed.refetch();
    });
    await waitFor(() => expect(calls()).toBe(3));
    late.resolve();
    await waitFor(() => expect(ids()).toEqual([100, 1]));

    latest.resolve();
    await act(async () => void (await refetch));

    expect(ids()).toEqual([1]);
  });

  describe('다음 쪽을 받는 중', () => {
    // 첫 쪽을 다시 받다 취소하고(좋아요) 다음 쪽을 부른 상태. 첫 쪽의 늦은 응답에만 새 번들이 있음
    const startNextPage = async (nextFails = false) => {
      const lateFirst = deferred();
      const next = deferred();
      let calls = 0;
      server.use(
        http.get('/api/feed', async ({ request }) => {
          calls += 1;
          if (new URL(request.url).searchParams.has('cursor')) {
            await next.promise;
            return nextFails ? fail(500, 'COMMON_500') : ok(pageOf([OLDER]) as never);
          }
          const late = calls > 1;
          if (late) await lateFirst.promise;
          const first = pageOf(late ? [MINE, OLD] : [OLD]);
          return ok({ ...first, hasNext: true, nextCursor: 'next', endReached: false } as never);
        }),
      );
      const view = render();
      await waitFor(() => expect(view.ids()).toEqual([1]));
      act(() => void view.result.current.feed.refetch());
      await waitFor(() => expect(calls).toBe(2));
      await act(async () => void (await view.client.cancelQueries({ queryKey: feedKeys.lists() })));
      let fetching: Promise<unknown> | undefined;
      act(() => {
        fetching = view.result.current.feed.fetchNextPage();
      });
      await waitFor(() => expect(calls).toBe(3));
      const finishNext = async () => {
        next.resolve();
        await act(async () => void (await fetching));
      };
      return { ...view, lateFirst, finishNext };
    };

    it('늦게 받은 새 카드는 다음 쪽이 와도 남는다', async () => {
      const { ids, lateFirst, finishNext } = await startNextPage();
      lateFirst.resolve();
      await waitFor(() => expect(ids()).toEqual([100, 1]));

      await finishNext();

      expect(ids()).toEqual([100, 1, 2]);
    });

    it('늦게 받은 새 카드를 지웠으면 되살리지 않는다', async () => {
      const { client, ids, lateFirst, finishNext } = await startNextPage();
      lateFirst.resolve();
      await waitFor(() => expect(ids()).toEqual([100, 1]));
      act(() => void dropFromFeed(client, '100'));

      await finishNext();

      expect(ids()).toEqual([1, 2]);
    });

    it('당겨서 새로고침으로 놓은 새 카드는 되살리지 않는다', async () => {
      const { ids, result, lateFirst, finishNext } = await startNextPage();
      lateFirst.resolve();
      await waitFor(() => expect(ids()).toEqual([100, 1]));
      act(() => void result.current.release());

      await finishNext();

      expect(ids()).toEqual([1, 2]);
    });

    it('카드를 지운 뒤 다음 쪽을 받지 못하면 실패 상태를 남긴다', async () => {
      const { client, ids, finishNext } = await startNextPage(true);
      act(() => void dropFromFeed(client, '1'));

      await finishNext();

      expect(client.getQueryState(feedKeys.list('1'))).toMatchObject(NEXT_PAGE_FAILED);
      expect(ids()).toEqual([]);
    });

    it('다음 쪽을 받지 못한 뒤 새 카드가 늦게 와도 실패 상태를 남긴다', async () => {
      const { client, ids, lateFirst, finishNext } = await startNextPage(true);
      await finishNext();
      lateFirst.resolve();

      await waitFor(() => expect(ids()).toEqual([100, 1]));
      expect(client.getQueryState(feedKeys.list('1'))).toMatchObject(NEXT_PAGE_FAILED);
    });

    it('다음 쪽을 받지 못한 뒤 남긴 카드를 볼 수 없다고 늦게 알아도 카드만 빼고 실패 상태를 남긴다', async () => {
      const detailRequest = deferred();
      const detailResponse = deferred();
      let firstCalls = 0;
      server.use(
        http.get('/api/feed', ({ request }) => {
          if (new URL(request.url).searchParams.has('cursor')) return fail(500, 'COMMON_500');
          firstCalls += 1;
          const first = pageOf(firstCalls === 1 ? [MINE, OLD] : [OLD]);
          return ok({ ...first, hasNext: true, nextCursor: 'next', endReached: false } as never);
        }),
        http.get(DETAIL_PATH, async () => {
          detailRequest.resolve();
          await detailResponse.promise;
          return fail(404, 'BUNDLE_001');
        }),
      );
      const { client, result, ids } = render();
      await waitFor(() => expect(ids()).toEqual([100, 1]));
      act(() => void result.current.feed.refetch());
      await detailRequest.promise;
      await act(async () => void (await client.cancelQueries({ queryKey: feedKeys.lists() })));
      await act(async () => void (await result.current.feed.fetchNextPage()));
      expect(client.getQueryState(feedKeys.list('1'))).toMatchObject(NEXT_PAGE_FAILED);

      detailResponse.resolve();

      await waitFor(() => expect(ids()).toEqual([1]));
      expect(client.getQueryState(feedKeys.list('1'))).toMatchObject(NEXT_PAGE_FAILED);
    });

    it('지운 카드는 다음 쪽이 와도 되살리지 않는다', async () => {
      const { client, ids, finishNext } = await startNextPage();
      act(() => void dropFromFeed(client, '1'));

      await finishNext();

      expect(ids()).toEqual([2]);
    });
  });

  it('첫 받기가 끝나기 전에 업로드가 끝나면 그 뒤에 한 번 더 받아 새 번들을 보인다', async () => {
    const slow = deferred();
    const calls = serveOnce({ items: [OLD], gate: slow.promise }, { items: [MINE, OLD] });
    const { result, ids } = render();
    await waitFor(() => expect(calls()).toBe(1));

    let refreshed: Promise<unknown> | undefined;
    act(() => {
      refreshed = result.current.refreshLists();
    });
    slow.resolve();
    await act(async () => void (await refreshed));

    expect(ids()).toEqual([100, 1]);
  });
});
