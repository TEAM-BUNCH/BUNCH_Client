import { onlineManager, useInfiniteQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type { FeedAd } from '../../lib/types';
import { clearHiddenAds, markAdHidden, readHiddenAds, readHiddenSlot } from '../../lib/hiddenAds';
import { clearSpotPreviews, rememberSpotPreview } from '../../lib/spotPreview';
import { feedQueryOptions } from '../../queries/feed';
import { feedKeys } from '../../queries/keys';
import { spotDetailQueryOptions } from '../../queries/spotDetail';
import { BunchSpotDetail } from './BunchSpotDetail';

const toastAfterNavigation = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/navigation/toastAfterNavigation', () => ({ toastAfterNavigation }));

const back = vi.fn();
const replace = vi.fn();
const toast = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back, replace }),
}));
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: (...args: unknown[]) => {
    toast(...args);
  },
}));

// 광고 조회 응답(Swagger AdvertisementResponse + 상세 값)
const response = (extra: Record<string, unknown> = {}) => ({
  id: 71,
  name: '플로디스튜디오',
  introduction: '도자기 원데이 클래스',
  photoUrl: '/ad.jpg',
  photoUrls: ['/ad.jpg', '/ad-2.jpg'],
  description: '첫 줄\n둘째 줄',
  tags: ['최대 4인'],
  externalLink: 'https://flody.studio/oneday',
  place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오', address: '서울숲역' },
  pinned: false,
  pinId: null,
  canPin: true,
  likeCount: 3,
  likedByCurrentBunch: false,
  ...extra,
});

const card: FeedAd = {
  id: '71',
  title: '플로디스튜디오',
  imageSrc: '/ad.jpg',
  photos: ['/ad.jpg'],
  introduction: '도자기 원데이 클래스',
  location: '서울숲역',
  tags: ['최대 4인'],
  picked: false,
  liked: false,
  likeCount: 3,
};

// 카드를 누른 피드 자리
const slot = { key: 'slot-1', before: ['3'] };

const serve = (handler: Parameters<typeof http.get>[1]) =>
  server.use(http.get('/api/feed/advertisements/:id', handler));

const renderDetail = (
  bunch: { id: string; name: string } | null = { id: 'b', name: '여행가조' },
) => {
  const client = createTestQueryClient();
  client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch });
  const { unmount } = render(<BunchSpotDetail adId="71" />, {
    wrapper: createQueryWrapper(client),
  });
  return Object.assign(client, { leave: unmount });
};

// 일어나지 않아야 하는 이동을 확인하기 전에, 예약된 query 알림과 그 뒤 effect까지 가짜 타이머로 끝냄
const setupSteppedTimers = () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  return userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
};
const settle = () => act(() => vi.advanceTimersByTimeAsync(100));

beforeEach(() => {
  back.mockClear();
  replace.mockClear();
  toast.mockClear();
  toastAfterNavigation.mockClear();
  clearSpotPreviews();
  clearHiddenAds();
  window.history.replaceState(null, '', '/bunch-spots/71');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('BunchSpotDetail', () => {
  it('피드 카드로 열면 받는 동안 카드 데이터로 윗부분과 첫 사진(hero 도착 자리)을 먼저 그린다', async () => {
    let resolve: (() => void) | undefined;
    serve(() => new Promise((done) => (resolve = () => done(ok(response())))));
    rememberSpotPreview(card, slot, 'b');
    renderDetail();

    expect(screen.getByRole('heading', { name: '플로디스튜디오', hidden: true })).toBeTruthy();
    expect(document.querySelector('[data-hero-exit-key="spot-photo-slot-1"] img')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('장소 정보를 불러오는 중이에요');
    expect(screen.queryByRole('link', { name: /길찾기/ })).toBeNull();
    // 하트는 진입 때 받은 최신 수로(받은 뒤에)
    expect(screen.queryByRole('button', { name: /좋아요/, hidden: true })).toBeNull();

    await waitFor(() => expect(resolve).toBeDefined());
    resolve?.();
    expect(await screen.findByRole('link', { name: /길찾기/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /좋아요/ }).textContent).toContain('3');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('다른 명의로 연 카드 데이터는 쓰지 않고 받는 동안 스켈레톤을 보여 준다', async () => {
    serve(() => ok(response({ pinned: true, pinId: 5 })));
    rememberSpotPreview({ ...card, picked: true, pinId: 9 }, slot, 'other');
    renderDetail();

    expect(screen.queryByRole('heading', { name: '플로디스튜디오', hidden: true })).toBeNull();
    expect(await screen.findByRole('heading', { name: '플로디스튜디오' })).toBeTruthy();
  });

  it('받는 동안 명의가 바뀌면 이전 명의의 카드 데이터를 거두고 스켈레톤을 보여 준다', async () => {
    serve(() => new Promise(() => undefined));
    rememberSpotPreview({ ...card, picked: true, pinId: 9 }, slot, 'b');
    const client = renderDetail();
    expect(screen.getByRole('heading', { name: '플로디스튜디오', hidden: true })).toBeTruthy();

    act(() => {
      client.setQueryData(sharedKeys.me(), {
        memberId: 'me',
        bunch: { id: 'c', name: '등산모임' },
      });
    });

    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: '플로디스튜디오', hidden: true })).toBeNull(),
    );
  });

  it('프로필 줄·장소 정보·사진·소개글과 「길찾기」(브라우저는 새 탭)를 보여 준다', async () => {
    serve(() => ok(response()));
    renderDetail();

    const directions = await screen.findByRole('link', { name: /^길찾기.*새 탭에서 열림$/ });
    expect(directions.getAttribute('href')).toBe('https://flody.studio/oneday');
    expect(directions.getAttribute('target')).toBe('_blank');
    expect(screen.getByText('BUNCH SPOT')).toBeTruthy();
    expect(screen.getByText('여기서 모여봐요!')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '플로디스튜디오' })).toBeTruthy();
    expect(screen.getByText('도자기 원데이 클래스')).toBeTruthy();
    const photos = screen.getByRole('group', { name: '장소 사진' });
    expect(within(photos).getAllByRole('img', { hidden: true })).toHaveLength(2);
    // 줄바꿈을 그대로 둠
    expect(screen.getByRole('region', { name: '장소 소개' }).textContent).toBe('첫 줄\n둘째 줄');
    expect(screen.getByRole('button', { name: '뒤로 가기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '장소 더보기' })).toBeTruthy();
  });

  it('연결 링크가 없으면 「길찾기」를, 소개글이 없으면 소개글 카드를 숨긴다', async () => {
    serve(() => ok(response({ externalLink: null, description: null })));
    renderDetail();

    await screen.findByRole('heading', { level: 1, name: '플로디스튜디오' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
    expect(screen.queryByRole('link', { name: /길찾기/ })).toBeNull();
    expect(screen.queryByRole('region', { name: '장소 소개' })).toBeNull();
  });

  it('콕하기를 누르면 보내고 상세와 피드 캐시를 함께 「콕 했어요」로 바꾼다', async () => {
    serve(() => ok(response()));
    server.use(http.put('/api/feed/advertisements/:id/pin', () => ok({ id: 500 })));
    const client = renderDetail();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '콕하기' }));

    expect(await screen.findByRole('button', { name: '콕 했어요' })).toBeTruthy();
    // 버튼은 누르는 순간(낙관적) 바뀌고 pinId는 응답 뒤에 들어와 응답 처리까지 기다림
    await waitFor(() =>
      expect(client.getQueryData(feedKeys.spot('71', 'b'))).toMatchObject({
        pinned: true,
        pinId: 500,
      }),
    );
  });

  it('하트를 누르면 상세와 피드 캐시를 함께 좋아요 +1로 바꾸고, 응답의 수로 확정한다', async () => {
    const requests: string[] = [];
    let finish = () => {};
    serve(() => ok(response()));
    server.use(
      http.put('/api/feed/advertisements/:id/like', () => {
        requests.push('like');
        // 그사이 다른 번치들도 눌러 서버의 수는 9
        return new Promise<Response>((resolve) => {
          finish = () =>
            resolve(
              ok({
                advertisementId: 71,
                likedByCurrentBunch: true,
                likeCount: 9,
              }),
            );
        });
      }),
    );
    const client = renderDetail({ id: '98', name: '여행가조' });
    client.setQueryData(feedKeys.list('98'), {
      pages: [{ items: [{ type: 'ADVERTISEMENT', advertisement: response() }] }],
      pageParams: [null],
    });
    const user = userEvent.setup();
    const heart = await screen.findByRole('button', { name: /좋아요/ });
    expect(heart).toHaveAccessibleDescription('플로디스튜디오');

    await user.click(heart);

    expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(heart.textContent).toContain('4');
    await waitFor(() => expect(requests).toEqual(['like']));
    const feedAd = () =>
      client.getQueryData<{ pages: { items: { advertisement: object }[] }[] }>(feedKeys.list('98'))
        ?.pages[0]?.items[0]?.advertisement;
    // 응답 전에는 두 캐시 모두 누른 값(+1)
    expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
      likedByCurrentBunch: true,
      likeCount: 4,
    });
    expect(feedAd()).toMatchObject({ likedByCurrentBunch: true, likeCount: 4 });

    finish();

    // 응답의 수로 화면과 두 캐시를 확정
    await waitFor(() => expect(heart.textContent).toContain('9'));
    expect(client.getQueryData(feedKeys.spot('71', '98'))).toMatchObject({
      likedByCurrentBunch: true,
      likeCount: 9,
    });
    expect(feedAd()).toMatchObject({ likedByCurrentBunch: true, likeCount: 9 });
  });

  it('소속 번치가 없어도 보고, 콕하기·하트는 보내지 않고 안내하며 「길찾기」는 된다', async () => {
    serve(() => ok(response({ canPin: false })));
    renderDetail(null);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: '콕하기' }));
    expect(toast).toHaveBeenCalledWith('번치에 참여하면 할 수 있어요.');
    toast.mockClear();
    await user.click(screen.getByRole('button', { name: /좋아요/ }));
    expect(toast).toHaveBeenCalledWith('번치에 참여하면 할 수 있어요.');

    expect(screen.getByRole('link', { name: /길찾기/ })).toBeTruthy();
  });

  it('볼 수 없는 스팟이면 피드로 돌아가며 「삭제되었거나 볼 수 없는 내용이에요」', async () => {
    serve(() => fail(404, 'RESOURCE_001'));
    rememberSpotPreview(card, slot, 'b');
    renderDetail();

    await waitFor(() =>
      expect(toastAfterNavigation).toHaveBeenCalledWith('삭제되었거나 볼 수 없는 내용이에요'),
    );
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(1);
  });

  it('뒤로 가기로 주소가 바뀐 뒤 화면이 사라지기 전에 볼 수 없게 돼도 더 이동하지 않는다', async () => {
    setupSteppedTimers();
    let gone = false;
    serve(() => (gone ? fail(404, 'RESOURCE_001') : ok(response())));
    const client = renderDetail();
    await screen.findByRole('link', { name: /길찾기/ });

    gone = true;
    window.history.replaceState(null, '', '/feed');
    await act(() => client.refetchQueries({ queryKey: feedKeys.spotAll('71') }));

    await settle();

    expect(client.getQueryState(feedKeys.spot('71', 'b'))?.status).toBe('error');
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(0);
    expect(toastAfterNavigation).not.toHaveBeenCalled();
  });

  it('전에 받은 상세가 남아 있어도 다시 받을 때 볼 수 없게 됐으면 피드로 돌아간다', async () => {
    serve(() => fail(404, 'RESOURCE_001'));
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch: { id: 'b', name: '여행가조' } });
    // 진입 때 다시 받도록 1초보다 오래전에 받은 값(refetchOnEntry)
    client.setQueryData(feedKeys.spot('71', 'b'), response(), { updatedAt: Date.now() - 5000 });
    render(<BunchSpotDetail adId="71" />, { wrapper: createQueryWrapper(client) });

    await waitFor(() =>
      expect(toastAfterNavigation).toHaveBeenCalledWith('삭제되었거나 볼 수 없는 내용이에요'),
    );
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(1);
  });

  it('지난 다시 받기가 볼 수 없음으로 실패한 채 다시 들어와도 새 응답이 정상이면 그대로 본다', async () => {
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch: { id: 'b', name: '여행가조' } });
    client.setQueryData(feedKeys.spot('71', 'b'), response(), { updatedAt: Date.now() - 5000 });
    // 지난번 다시 받기가 404로 실패(받은 상세와 error가 함께 남음)
    serve(() => fail(404, 'RESOURCE_001'));
    await client
      .fetchQuery({ ...spotDetailQueryOptions('71', 'b'), staleTime: 0 })
      .catch(() => undefined);
    expect(client.getQueryState(feedKeys.spot('71', 'b'))?.status).toBe('error');

    // 그사이 다시 볼 수 있게 됨(뒤로·앞으로로 카드 확인 없이 다시 들어옴)
    serve(() => ok(response()));
    render(<BunchSpotDetail adId="71" />, { wrapper: createQueryWrapper(client) });

    await waitFor(() =>
      expect(client.getQueryState(feedKeys.spot('71', 'b'))?.status).toBe('success'),
    );
    expect(screen.getByRole('heading', { level: 1, name: '플로디스튜디오' })).toBeTruthy();
    expect(toastAfterNavigation).not.toHaveBeenCalled();
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(0);
  });

  it('전에 받은 상세가 있으면 일시적인 다시 받기 실패에는 보던 내용을 그대로 둔다', async () => {
    serve(() => fail(500, 'COMMON_500'));
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch: { id: 'b', name: '여행가조' } });
    client.setQueryData(feedKeys.spot('71', 'b'), response(), { updatedAt: Date.now() - 5000 });
    render(<BunchSpotDetail adId="71" />, { wrapper: createQueryWrapper(client) });

    await waitFor(() =>
      expect(client.getQueryState(feedKeys.spot('71', 'b'))?.status).toBe('error'),
    );
    expect(screen.getByRole('heading', { level: 1, name: '플로디스튜디오' })).toBeTruthy();
    expect(toastAfterNavigation).not.toHaveBeenCalled();
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(0);
  });

  it('불러오지 못하면 오류 안내를 들고 피드로 돌아간다', async () => {
    serve(() => fail(500, 'COMMON_500'));
    renderDetail();

    await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalledTimes(1));
    expect(toastAfterNavigation).not.toHaveBeenCalledWith('삭제되었거나 볼 수 없는 내용이에요');
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(1);
  });

  describe('숨기기', () => {
    const UNAVAILABLE = '삭제되었거나 볼 수 없는 내용이에요';
    const HIDDEN = '장소를 숨김 처리 했어요';
    const serveHide = (handler: Parameters<typeof http.put>[1]) =>
      server.use(http.put('/api/feed/advertisements/:id/hide', handler));
    // 응답 시점을 테스트가 정하는 숨기기
    const deferHide = () => {
      const pending = { count: 0, finish: (_response: Response) => {} };
      serveHide(() => {
        pending.count += 1;
        return new Promise<Response>((resolve) => {
          pending.finish = resolve;
        });
      });
      return pending;
    };
    const openSheet = async (user: ReturnType<typeof userEvent.setup>) => {
      await screen.findByRole('link', { name: /길찾기/ });
      await user.click(screen.getByRole('button', { name: '장소 더보기' }));
      return screen.findByRole('dialog', { name: '이 장소를 숨길까요? 플로디스튜디오' });
    };
    const confirmHide = async (user: ReturnType<typeof userEvent.setup>) =>
      user.click(within(await openSheet(user)).getByRole('button', { name: '숨기기' }));
    const sheetGone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const moves = () => back.mock.calls.length + replace.mock.calls.length;
    const seedFeed = (client: ReturnType<typeof createTestQueryClient>) =>
      client.setQueryData(feedKeys.list('b'), {
        pages: [
          {
            items: [
              { type: 'ADVERTISEMENT', advertisement: response() },
              { type: 'ADVERTISEMENT', advertisement: response({ id: 72 }) },
              { type: 'ADVERTISEMENT', advertisement: response() },
            ],
          },
        ],
        pageParams: [null],
      });
    const feedAdIds = (client: ReturnType<typeof createTestQueryClient>) =>
      client
        .getQueryData<{ pages: { items: { advertisement: { id: number } }[] }[] }>(
          feedKeys.list('b'),
        )
        ?.pages.flatMap(({ items }) => items.map((item) => item.advertisement.id));
    // 피드 응답 한 쪽
    const page = (ids: number[]) => ({
      anchorTime: '2026-11-15T00:00:00Z',
      canInteract: true,
      size: 20,
      bundleCount: 0,
      items: ids.map((id) => ({ type: 'ADVERTISEMENT', advertisement: response({ id }) })),
      nextCursor: null,
      hasNext: false,
      endReached: true,
    });
    // 돌아간 피드 화면(들어올 때 다시 받음)
    const FeedStub = () => {
      useInfiniteQuery(feedQueryOptions('b'));
      return null;
    };

    it('피드 카드로 열었으면 토스트 없이 한 번 돌아가며 누른 자리를 피드에 넘기고, 받아 둔 피드의 모든 자리에서 카드를 뺀다', async () => {
      let hidden = false;
      let gets = 0;
      // 숨긴 뒤의 조회는 서버가 「볼 수 없음」으로 답함
      serve(() => {
        gets += 1;
        return hidden ? fail(404, 'RESOURCE_001') : ok(response());
      });
      serveHide(() => {
        hidden = true;
        return ok(null);
      });
      rememberSpotPreview(card, slot, 'b');
      const client = renderDetail();
      seedFeed(client);
      const user = userEvent.setup();

      await confirmHide(user);

      await waitFor(() => expect(moves()).toBe(1));
      expect(readHiddenSlot()).toEqual({ ...slot, ad: card });
      expect(readHiddenAds().has('71')).toBe(true);
      expect(feedAdIds(client)).toEqual([72]);

      // 떠나기 전에 창 복귀 등으로 다시 받아 404가 와도 안내·이동이 겹치지 않음
      expect(gets).toBe(1);
      await act(() => client.refetchQueries({ queryKey: feedKeys.spotAll('71') }));
      expect(gets).toBe(2);
      expect(screen.getByRole('heading', { level: 1, name: '플로디스튜디오' })).toBeTruthy();
      expect(toastAfterNavigation).not.toHaveBeenCalled();
      expect(moves()).toBe(1);

      // 떠날 때 상세 캐시를 비워 다시 열면 서버에 새로 물음
      client.leave();
      expect(client.getQueryState(feedKeys.spot('71', 'b'))).toBeUndefined();
    });

    it('주소로 바로 열어 돌아갈 자리를 모르면 피드에서 토스트로 알린다', async () => {
      serve(() => ok(response()));
      serveHide(() => ok(null));
      renderDetail();

      await confirmHide(userEvent.setup());

      await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalledWith(HIDDEN));
      expect(readHiddenSlot()).toBeUndefined();
      expect(moves()).toBe(1);
    });

    it('응답 전에 명의가 바뀌면(다른 탭에서 번치 전환) 누른 자리를 넘기지 않고 토스트로 알린다', async () => {
      serve(() => ok(response()));
      const pending = deferHide();
      rememberSpotPreview(card, slot, 'b');
      const client = renderDetail();

      await confirmHide(userEvent.setup());
      await sheetGone();
      act(() => {
        client.setQueryData(sharedKeys.me(), {
          memberId: 'me',
          bunch: { id: 'c', name: '등산모임' },
        });
      });
      // 새 명의로 상세를 받아 화면에 반영된 뒤
      await waitFor(() =>
        expect(client.getQueryState(feedKeys.spot('71', 'c'))?.status).toBe('success'),
      );
      pending.finish(ok(null));

      await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalledWith(HIDDEN));
      expect(readHiddenSlot()).toBeUndefined();
      expect(moves()).toBe(1);
    });

    it('숨기는 중에는 알리고 화면을 막아 다시 누를 수 없으며, 그사이 받은 「볼 수 없음」은 안내하지 않는다', async () => {
      let hidden = false;
      serve(() => (hidden ? fail(404, 'RESOURCE_001') : ok(response())));
      const pending = deferHide();
      const client = renderDetail();
      const user = userEvent.setup();

      await confirmHide(user);
      await sheetGone();

      expect(screen.getByText('장소를 숨기는 중이에요')).toHaveAttribute('role', 'status');
      await user.click(screen.getByRole('button', { name: '장소 더보기' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      // 키보드도 뒤 화면의 버튼으로 가지 못함
      await user.tab();
      expect(document.querySelector('[data-page-loading]')).toHaveFocus();

      hidden = true;
      await act(() => client.refetchQueries({ queryKey: feedKeys.spotAll('71') }));
      expect(moves()).toBe(0);

      pending.finish(ok(null));
      await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalledWith(HIDDEN));
      expect(toastAfterNavigation).not.toHaveBeenCalledWith(UNAVAILABLE);
      expect(moves()).toBe(1);
      expect(pending.count).toBe(1);
    });

    it('실패하면 상세에 남아 오류를 알리고, 다시 숨길 수 있다', async () => {
      serve(() => ok(response()));
      const pending = deferHide();
      const client = renderDetail();
      seedFeed(client);
      const user = userEvent.setup();

      await confirmHide(user);
      await sheetGone();
      pending.finish(fail(500, 'COMMON_999'));

      await waitFor(() =>
        expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
      );
      await waitFor(() => expect(document.querySelector('[data-page-loading]')).toBeNull());
      expect(screen.getByRole('button', { name: '장소 더보기' })).toHaveFocus();
      expect(moves()).toBe(0);
      expect(toastAfterNavigation).not.toHaveBeenCalled();
      expect(readHiddenAds().has('71')).toBe(false);
      expect(feedAdIds(client)).toEqual([71, 72, 71]);

      await openSheet(user);
    });

    describe('연결이 끊겼을 때', () => {
      afterEach(() => onlineManager.setOnline(true));

      it('보류하지 않고 바로 실패를 알려 화면을 풀고, 다시 숨길 수 있다', async () => {
        serve(() => ok(response()));
        serveHide(() => HttpResponse.error());
        const client = renderDetail();
        seedFeed(client);
        const user = userEvent.setup();
        await openSheet(user);
        onlineManager.setOnline(false);

        await user.click(screen.getByRole('button', { name: '숨기기' }));
        await sheetGone();

        await waitFor(() =>
          expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
        );
        await waitFor(() => expect(document.querySelector('[data-page-loading]')).toBeNull());
        expect(moves()).toBe(0);
        expect(readHiddenAds().has('71')).toBe(false);
        expect(feedAdIds(client)).toEqual([71, 72, 71]);

        await openSheet(user);
      });

      it('응답 전에 떠난 피드의 다시 받기가 보류됐어도, 숨긴 뒤 연결이 돌아오면 다시 받는다', async () => {
        serve(() => ok(response()));
        const pending = deferHide();
        let gets = 0;
        server.use(
          http.get('/api/feed', () => {
            gets += 1;
            return ok(page([72, 73]));
          }),
        );
        const client = renderDetail();
        seedFeed(client);
        const user = userEvent.setup();

        await confirmHide(user);
        await sheetGone();
        client.leave();
        onlineManager.setOnline(false);
        render(<FeedStub />, { wrapper: createQueryWrapper(client) });
        expect(client.getQueryState(feedKeys.list('b'))?.fetchStatus).toBe('paused');

        pending.finish(ok(null));
        await waitFor(() => expect(feedAdIds(client)).toEqual([72]));
        await waitFor(() => expect(client.isMutating()).toBe(0));
        expect(gets).toBe(0);

        act(() => onlineManager.setOnline(true));
        await waitFor(() => expect(feedAdIds(client)).toEqual([72, 73]));
        expect(gets).toBe(1);
      });
    });

    it('응답 전에 상세를 떠나도 숨기고, 이미 그려진 피드에서 카드를 뺀다', async () => {
      serve(() => ok(response()));
      const pending = deferHide();
      const client = renderDetail();
      seedFeed(client);
      const user = userEvent.setup();

      await confirmHide(user);
      await sheetGone();
      client.leave();
      pending.finish(ok(null));

      await waitFor(() => expect(feedAdIds(client)).toEqual([72]));
      expect(readHiddenAds().has('71')).toBe(true);
      expect(client.getQueryState(feedKeys.spot('71', 'b'))).toBeUndefined();
      expect(moves()).toBe(0);
    });

    it('뒤로 가기로 주소가 바뀐 뒤 화면이 사라지기 전에 성공해도 더 이동하거나 토스트를 띄우지 않는다', async () => {
      const user = setupSteppedTimers();
      serve(() => ok(response()));
      const pending = deferHide();
      const client = renderDetail();
      seedFeed(client);

      await confirmHide(user);
      await sheetGone();
      window.history.replaceState(null, '', '/feed');
      pending.finish(ok(null));
      await waitFor(() => expect(feedAdIds(client)).toEqual([72]));
      await waitFor(() => expect(client.isMutating()).toBe(0));
      await settle();

      expect(readHiddenAds().has('71')).toBe(true);
      expect(moves()).toBe(0);
      expect(toastAfterNavigation).not.toHaveBeenCalled();
    });

    it.each([
      ['받아 둔 피드를 다시 받는 중', true],
      ['피드 첫 쪽을 받는 중', false],
    ])(
      '응답 전에 떠나 숨기기 전 목록이 늦게 와도 카드가 되살아나지 않는다(%s)',
      async (_, seeded) => {
        serve(() => ok(response()));
        const pending = deferHide();
        // 첫 피드 요청은 붙잡아 두고(숨기기 전 목록), 그 뒤 요청은 숨긴 목록
        const feed = { gets: 0, finishStale: () => {} };
        server.use(
          http.get('/api/feed', () => {
            feed.gets += 1;
            if (feed.gets > 1) return ok(page([72]));
            return new Promise<Response>((resolve) => {
              feed.finishStale = () => resolve(ok(page([71, 72])));
            });
          }),
        );
        const client = renderDetail();
        if (seeded) seedFeed(client);
        const user = userEvent.setup();

        await confirmHide(user);
        await sheetGone();
        client.leave();
        render(<FeedStub />, { wrapper: createQueryWrapper(client) });
        await waitFor(() => expect(feed.gets).toBe(1));

        pending.finish(ok(null));
        await waitFor(() => expect(readHiddenAds().has('71')).toBe(true));
        feed.finishStale();

        await waitFor(() => expect(feed.gets).toBe(2));
        await waitFor(() => expect(client.isFetching()).toBe(0));
        expect(feedAdIds(client)).toEqual([72]);
      },
    );

    it('숨기는 중 「볼 수 없음」을 받고 숨기기도 실패하면 그때 안내하며 피드로 돌아간다', async () => {
      let gone = false;
      serve(() => (gone ? fail(404, 'RESOURCE_001') : ok(response())));
      const pending = deferHide();
      const client = renderDetail();
      const user = userEvent.setup();

      await confirmHide(user);
      await sheetGone();
      gone = true;
      await act(() => client.refetchQueries({ queryKey: feedKeys.spotAll('71') }));
      expect(moves()).toBe(0);
      pending.finish(fail(404, 'RESOURCE_001'));

      await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalledWith(UNAVAILABLE));
      expect(moves()).toBe(1);
    });

    it('카드로 열어 상세를 받는 중에도 숨길 수 있다', async () => {
      serve(() => new Promise(() => undefined));
      serveHide(() => ok(null));
      rememberSpotPreview(card, slot, 'b');
      renderDetail();
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: '장소 더보기' }));
      const sheet = await screen.findByRole('dialog', { name: /^이 장소를 숨길까요/ });
      await user.click(within(sheet).getByRole('button', { name: '숨기기' }));

      await waitFor(() => expect(moves()).toBe(1));
      expect(readHiddenSlot()?.key).toBe('slot-1');
    });

    it('이 화면이 아닌 곳에서 숨긴 스팟도 떠날 때 상세 캐시를 비운다', async () => {
      serve(() => ok(response()));
      const client = renderDetail();
      await screen.findByRole('link', { name: /길찾기/ });

      markAdHidden('71');
      client.leave();

      expect(client.getQueryState(feedKeys.spot('71', 'b'))).toBeUndefined();
    });

    it.each([
      [
        '취소',
        (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement) =>
          user.click(within(sheet).getByRole('button', { name: '취소' })),
      ],
      [
        '바깥 누르기',
        (user: ReturnType<typeof userEvent.setup>, sheet: HTMLElement) =>
          user.click(sheet.parentElement!),
      ],
      ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ])('시트를 %s로 닫으면 보내지 않고 상세에 그대로 있다', async (_, dismiss) => {
      serve(() => ok(response()));
      const pending = deferHide();
      renderDetail();
      const user = userEvent.setup();

      await dismiss(user, await openSheet(user));
      await sheetGone();

      expect(pending.count).toBe(0);
      expect(moves()).toBe(0);
    });

    it('소속 번치가 없어도 숨길 수 있다', async () => {
      serve(() => ok(response({ canPin: false })));
      serveHide(() => ok(null));
      renderDetail(null);

      await confirmHide(userEvent.setup());

      await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalledWith(HIDDEN));
    });
  });
});
