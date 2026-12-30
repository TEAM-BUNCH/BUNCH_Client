import { useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { useAdKokMutation, useAdLikeMutation, useAdRecords } from './advertisement';
import { feedQueryOptions } from './feed';
import { feedKeys } from './keys';
import { spotDetailQueryOptions } from './spotDetail';

let requests: string[];
beforeEach(() => {
  requests = [];
  server.use(
    http.post('/api/feed/advertisements/:id/:kind', ({ params }) => {
      requests.push(`${String(params.kind)} ${String(params.id)}`);
      return params.id === '404' ? fail(404, 'RESOURCE_001') : ok(null);
    }),
  );
});

const setup = () =>
  renderHook(() => useAdRecords(), { wrapper: createQueryWrapper(createTestQueryClient()) }).result;

describe('useAdRecords', () => {
  it('노출은 같은 화면에서 광고마다 한 번만, 클릭은 누를 때마다 보낸다', async () => {
    const records = setup();
    records.current.seen('71');
    records.current.seen('71');
    records.current.seen('72');
    records.current.clicked('71');
    records.current.clicked('71');

    await waitFor(() => expect(requests).toHaveLength(4));
    expect([...requests].sort()).toEqual([
      'clicks 71',
      'clicks 71',
      'impressions 71',
      'impressions 72',
    ]);
  });

  it('실패해도 한 번만 보내고 다시 보내지 않는다', async () => {
    const records = setup();
    records.current.seen('404');
    await waitFor(() => expect(requests).toEqual(['impressions 404']));
    // 재시도 없이 그대로
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toEqual(['impressions 404']);
  });
});

describe('useAdKokMutation', () => {
  const ad = (kok: { pinned: boolean; pinId: number | null }) => ({
    id: 71,
    name: '플로디스튜디오',
    introduction: '도자기 원데이 클래스',
    photoUrl: '/ad.jpg',
    tags: [],
    place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오' },
    canPin: true,
    ...kok,
  });

  it('실패하면 피드·상세 캐시를 각자 누르기 전 값으로 되돌린다(상세가 더 새 값이어도 콕 ID를 잃지 않음)', async () => {
    server.use(http.delete('/api/pinned-places/:pinId', () => fail(500, 'COMMON_500')));
    const client = createTestQueryClient();
    // 피드는 예전 값(콕 안 함), 상세는 진입 때 새로 받은 값(그사이 콕함)
    client.setQueryData(feedKeys.list('b'), {
      pages: [
        { items: [{ type: 'ADVERTISEMENT', advertisement: ad({ pinned: false, pinId: null }) }] },
      ],
      pageParams: [undefined],
    });
    client.setQueryData(feedKeys.spot('71', 'b'), ad({ pinned: true, pinId: 7 }));
    const { result } = renderHook(() => useAdKokMutation(), {
      wrapper: createQueryWrapper(client),
    });

    act(() => {
      result.current.mutate({ adId: '71', viewerId: 'b', pin: false, pinId: 7 });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(feedKeys.spot('71', 'b'))).toMatchObject({ pinned: true, pinId: 7 });
    const feed = client.getQueryData<{ pages: { items: { advertisement: object }[] }[] }>(
      feedKeys.list('b'),
    );
    expect(feed?.pages[0]?.items[0]?.advertisement).toMatchObject({ pinned: false, pinId: null });
  });

  // 상세 화면처럼 상세 query를 구독한 채 콕함
  const setupDetail = (updatedAt: number) => {
    const client = createTestQueryClient();
    client.setQueryData(feedKeys.spot('71', 'b'), ad({ pinned: false, pinId: null }), {
      updatedAt,
    });
    const { result } = renderHook(
      () => ({ detail: useQuery(spotDetailQueryOptions('71', 'b')), kok: useAdKokMutation() }),
      { wrapper: createQueryWrapper(client) },
    );
    return { client, result };
  };

  it('진입 때 다시 받는 중에 콕하면 멈춘 받기를 콕이 끝난 뒤 다시 받는다', async () => {
    let gets = 0;
    server.use(
      http.get('/api/feed/advertisements/:id', () => {
        gets += 1;
        // 첫 받기는 콕에 멈춰질 때까지 끝나지 않음
        if (gets === 1) return new Promise<never>(() => undefined);
        return ok({ ...ad({ pinned: true, pinId: 500 }), name: '플로디스튜디오 성수' });
      }),
      http.put('/api/feed/advertisements/:id/pin', () => ok({ id: 500 })),
    );
    // 1초보다 오래전에 받은 값이라 들어오면 다시 받음(refetchOnEntry)
    const { client, result } = setupDetail(Date.now() - 5000);
    await waitFor(() => expect(result.current.detail.fetchStatus).toBe('fetching'));

    act(() => {
      result.current.kok.mutate({ adId: '71', viewerId: 'b', pin: true });
    });

    await waitFor(() => expect(gets).toBe(2));
    await waitFor(() =>
      expect(client.getQueryData(feedKeys.spot('71', 'b'))).toMatchObject({
        name: '플로디스튜디오 성수',
        pinned: true,
        pinId: 500,
      }),
    );
  });

  it('받는 중이 아니었으면 콕한 뒤 상세를 더 받지 않는다', async () => {
    let gets = 0;
    server.use(
      http.get('/api/feed/advertisements/:id', () => {
        gets += 1;
        return ok(ad({ pinned: true, pinId: 500 }));
      }),
      http.put('/api/feed/advertisements/:id/pin', () => ok({ id: 500 })),
    );
    // 방금 받은 값이라 들어와도 다시 받지 않음
    const { client, result } = setupDetail(Date.now());

    act(() => {
      result.current.kok.mutate({ adId: '71', viewerId: 'b', pin: true });
    });

    await waitFor(() => expect(result.current.kok.isSuccess).toBe(true));
    expect(client.getQueryData(feedKeys.spot('71', 'b'))).toMatchObject({
      pinned: true,
      pinId: 500,
    });
    // onSettled는 성공 표시 전에 끝나 이 시점에 무효화 여부가 정해져 있음
    const state = client.getQueryState(feedKeys.spot('71', 'b'));
    expect(state?.isInvalidated).toBe(false);
    expect(state?.fetchStatus).toBe('idle');
    expect(gets).toBe(0);
  });
});

describe('useAdLikeMutation', () => {
  const ad = (like: { likedByCurrentBunch: boolean; likeCount: number }) => ({
    id: 71,
    name: '플로디스튜디오',
    introduction: '도자기 원데이 클래스',
    photoUrl: '/ad.jpg',
    tags: [],
    place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오' },
    canPin: true,
    pinned: false,
    pinId: null,
    ...like,
  });
  const feedAd = (client: ReturnType<typeof createTestQueryClient>) =>
    client.getQueryData<{ pages: { items: { advertisement: object }[] }[] }>(feedKeys.list('98'))
      ?.pages[0]?.items[0]?.advertisement;

  const setup = (feed: object, spot: object) => {
    const client = createTestQueryClient();
    client.setQueryData(feedKeys.list('98'), {
      pages: [{ items: [{ type: 'ADVERTISEMENT', advertisement: feed }] }],
      pageParams: [null],
    });
    client.setQueryData(feedKeys.spot('71', '98'), spot);
    const { result } = renderHook(() => useAdLikeMutation(), {
      wrapper: createQueryWrapper(client),
    });
    return { client, result };
  };

  it('누르면 피드·상세를 각자 값에서 바로 바꾸고, 실패하면 각자 누르기 전 값으로 되돌린다', async () => {
    let finish = () => {};
    server.use(
      http.put(
        '/api/feed/advertisements/:id/like',
        () => new Promise<Response>((resolve) => (finish = () => resolve(fail(500, 'COMMON_500')))),
      ),
    );
    // 피드는 예전 수(3), 상세는 진입 때 새로 받은 수(5)
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 5 }),
    );

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));

    await waitFor(() => expect(feedAd(client)).toMatchObject({ likeCount: 4 }));
    expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
      likedByCurrentBunch: true,
      likeCount: 6,
    });

    finish();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(feedAd(client)).toMatchObject({ likedByCurrentBunch: false, likeCount: 3 });
    expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
      likedByCurrentBunch: false,
      likeCount: 5,
    });
  });

  it('연달아 눌러 앞 요청이 성공하고 뒤 요청이 실패하면 앞 응답 값으로 되돌린다', async () => {
    const finishes: (() => void)[] = [];
    server.use(
      http.put(
        '/api/feed/advertisements/:id/like',
        () =>
          new Promise<Response>((resolve) =>
            finishes.push(() =>
              resolve(
                ok({
                  advertisementId: 71,
                  likedByCurrentBunch: true,
                  likeCount: 4,
                }),
              ),
            ),
          ),
      ),
      http.delete(
        '/api/feed/advertisements/:id/like',
        () =>
          new Promise<Response>((resolve) => finishes.push(() => resolve(fail(500, 'COMMON_500')))),
      ),
    );
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));
    act(() => result.current.mutate({ adId: '71', liked: false, viewerId: '98' }));
    // 뒤 요청은 앞 요청이 끝난 뒤에 감(scope)
    await waitFor(() => expect(finishes).toHaveLength(1));
    expect(feedAd(client)).toMatchObject({ likedByCurrentBunch: false, likeCount: 3 });

    finishes[0]?.();
    await waitFor(() => expect(finishes).toHaveLength(2));
    // 앞 응답이 뒤에 누른 값을 덮지 않음
    expect(feedAd(client)).toMatchObject({ likedByCurrentBunch: false, likeCount: 3 });

    finishes[1]?.();
    await waitFor(() => expect(feedAd(client)).toMatchObject({ likedByCurrentBunch: true }));
    expect(feedAd(client)).toMatchObject({ likeCount: 4 });
    expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
      likedByCurrentBunch: true,
      likeCount: 4,
    });
  });

  it('볼 수 없게 된 스팟(404)이면 되돌린 뒤 피드와 상세를 다시 받게 한다', async () => {
    server.use(http.put('/api/feed/advertisements/:id/like', () => fail(404, 'RESOURCE_001')));
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryState(feedKeys.list('98'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(feedKeys.spot('71', '98'))?.isInvalidated).toBe(true);
    expect(feedAd(client)).toMatchObject({ likedByCurrentBunch: false, likeCount: 3 });
  });

  it('상세를 받는 중에 연달아 누르면 마지막 요청이 끝난 뒤에만 상세를 다시 받는다', async () => {
    const finishes: (() => void)[] = [];
    let spotGets = 0;
    const respond = (liked: boolean, likeCount: number) =>
      ok({ advertisementId: 71, likedByCurrentBunch: liked, likeCount });
    server.use(
      // 응답하지 않아 받는 중으로 남음
      http.get('/api/feed/advertisements/:id', () => {
        spotGets += 1;
        return new Promise<Response>(() => undefined);
      }),
      http.put(
        '/api/feed/advertisements/:id/like',
        () => new Promise<Response>((resolve) => finishes.push(() => resolve(respond(true, 4)))),
      ),
      http.delete(
        '/api/feed/advertisements/:id/like',
        () => new Promise<Response>((resolve) => finishes.push(() => resolve(respond(false, 3)))),
      ),
    );
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );
    // 진입 때 상세를 다시 받는 중(누르면 멈춤)
    void client
      .fetchQuery({ ...spotDetailQueryOptions('71', '98'), staleTime: 0 })
      .catch(() => undefined);
    await waitFor(() => expect(spotGets).toBe(1));

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));
    act(() => result.current.mutate({ adId: '71', liked: false, viewerId: '98' }));
    await waitFor(() => expect(finishes).toHaveLength(1));
    finishes[0]?.();
    await waitFor(() => expect(finishes).toHaveLength(2));
    // 앞 요청이 끝나도 아직 다시 받게 하지 않음(옛 서버 값이 뒤에 누른 값을 덮지 않게)
    expect(spotGets).toBe(1);
    expect(client.getQueryState(feedKeys.spot('71', '98'))?.isInvalidated).toBe(false);

    finishes[1]?.();
    await waitFor(() =>
      expect(client.getQueryState(feedKeys.spot('71', '98'))?.isInvalidated).toBe(true),
    );
  });

  it('요청 중에 새로 시작한 상세 받기가 끝나지 않았으면 마지막 요청 뒤 멈추고 다시 받는다', async () => {
    let spotGets = 0;
    let finishLike = () => {};
    server.use(
      http.get('/api/feed/advertisements/:id', () => {
        spotGets += 1;
        // 첫 받기는 좋아요 반영 전 값을 읽은 채 늦어짐
        if (spotGets === 1) return new Promise<never>(() => undefined);
        return ok(ad({ likedByCurrentBunch: true, likeCount: 6 }));
      }),
      http.put(
        '/api/feed/advertisements/:id/like',
        () =>
          new Promise<Response>((resolve) => {
            finishLike = () =>
              resolve(
                ok({
                  advertisementId: 71,
                  likedByCurrentBunch: true,
                  likeCount: 4,
                }),
              );
          }),
      ),
    );
    const client = createTestQueryClient();
    // 방금 받은 상세라 화면에 들어와도 다시 받지 않음
    client.setQueryData(
      feedKeys.spot('71', '98'),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );
    const { result } = renderHook(
      () => ({ detail: useQuery(spotDetailQueryOptions('71', '98')), like: useAdLikeMutation() }),
      { wrapper: createQueryWrapper(client) },
    );

    act(() => result.current.like.mutate({ adId: '71', liked: true, viewerId: '98' }));
    // 좋아요를 보내는 중에 상세를 새로 받기 시작함
    void client
      .fetchQuery({ ...spotDetailQueryOptions('71', '98'), staleTime: 0 })
      .catch(() => undefined);
    await waitFor(() => expect(spotGets).toBe(1));

    finishLike();

    await waitFor(() => expect(spotGets).toBe(2));
    await waitFor(() =>
      expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
        likedByCurrentBunch: true,
        likeCount: 6,
      }),
    );
  });

  it('상세 화면 없이 미리 받는 중이어도 마지막 요청 뒤 멈추고 다시 받는다', async () => {
    let spotGets = 0;
    let finishLike = () => {};
    server.use(
      http.get('/api/feed/advertisements/:id', () => {
        spotGets += 1;
        // 카드에 닿아 시작한 미리 받기가 좋아요 반영 전 값을 읽은 채 늦어짐
        if (spotGets === 1) return new Promise<never>(() => undefined);
        return ok(ad({ likedByCurrentBunch: true, likeCount: 6 }));
      }),
      http.put(
        '/api/feed/advertisements/:id/like',
        () =>
          new Promise<Response>((resolve) => {
            finishLike = () =>
              resolve(
                ok({
                  advertisementId: 71,
                  likedByCurrentBunch: true,
                  likeCount: 4,
                }),
              );
          }),
      ),
    );
    // 상세를 보는 화면이 없음(useQuery 없음)
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));
    void client
      .fetchQuery({ ...spotDetailQueryOptions('71', '98'), staleTime: 0 })
      .catch(() => undefined);
    await waitFor(() => expect(spotGets).toBe(1));

    finishLike();

    await waitFor(() => expect(spotGets).toBe(2));
    await waitFor(() =>
      expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
        likedByCurrentBunch: true,
        likeCount: 6,
      }),
    );
  });

  it('누르기 전에 시작한 피드 받기가 늦게 와도 확정된 좋아요를 덮지 않는다', async () => {
    let feedGets = 0;
    let finishFeed = () => {};
    server.use(
      // 누르기 전의 서버 값(빈 하트 3)을 늦게 돌려줌
      http.get('/api/feed', () => {
        feedGets += 1;
        return new Promise<Response>((resolve) => {
          finishFeed = () =>
            resolve(
              ok({
                anchorTime: '2026-11-15T00:00:00Z',
                canInteract: true,
                size: 20,
                bundleCount: 0,
                items: [
                  {
                    type: 'ADVERTISEMENT',
                    advertisement: ad({ likedByCurrentBunch: false, likeCount: 3 }),
                  },
                ],
                nextCursor: null,
                hasNext: false,
                endReached: true,
              }),
            );
        });
      }),
      http.put('/api/feed/advertisements/:id/like', () =>
        ok({ advertisementId: 71, likedByCurrentBunch: true, likeCount: 4 }),
      ),
    );
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );
    // 피드를 다시 받는 중(당겨서 새로고침 등)
    void client
      .fetchInfiniteQuery({ ...feedQueryOptions('98'), staleTime: 0 })
      .catch(() => undefined);
    await waitFor(() => expect(feedGets).toBe(1));

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    finishFeed();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    expect(feedAd(client)).toMatchObject({ likedByCurrentBunch: true, likeCount: 4 });
    // 멈춘 피드를 다시 받지는 않음(응답 값으로 확정)
    expect(feedGets).toBe(1);
  });

  it('성공하면 응답 값으로 확정하고 명의·피드·상세를 다시 받지 않는다(응답에 지금 번치가 없음)', async () => {
    server.use(
      http.put('/api/feed/advertisements/:id/like', () =>
        ok({ advertisementId: 71, likedByCurrentBunch: true, likeCount: 6 }),
      ),
    );
    const { client, result } = setup(
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
      ad({ likedByCurrentBunch: false, likeCount: 3 }),
    );
    client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch: { id: '98', name: '여행가조' } });

    act(() => result.current.mutate({ adId: '71', liked: true, viewerId: '98' }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const saved = { likedByCurrentBunch: true, likeCount: 6 };
    expect(feedAd(client)).toMatchObject(saved);
    expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject(saved);
    expect(client.getQueryState(sharedKeys.me())?.isInvalidated).toBe(false);
    expect(client.getQueryState(feedKeys.list('98'))?.isInvalidated).toBe(false);
    expect(client.getQueryState(feedKeys.spot('71', '98'))?.isInvalidated).toBe(false);
  });
});
