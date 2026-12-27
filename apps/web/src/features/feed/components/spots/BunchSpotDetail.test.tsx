import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type { FeedAd } from '../../lib/types';
import { clearSpotPreviews, rememberSpotPreview } from '../../lib/spotPreview';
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

const serve = (handler: Parameters<typeof http.get>[1]) =>
  server.use(http.get('/api/feed/advertisements/:id', handler));

const renderDetail = (
  bunch: { id: string; name: string } | null = { id: 'b', name: '여행가조' },
) => {
  const client = createTestQueryClient();
  client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch });
  render(<BunchSpotDetail adId="71" />, { wrapper: createQueryWrapper(client) });
  return client;
};

beforeEach(() => {
  back.mockClear();
  replace.mockClear();
  toast.mockClear();
  toastAfterNavigation.mockClear();
  clearSpotPreviews();
});

describe('BunchSpotDetail', () => {
  it('피드 카드로 열면 받는 동안 카드 데이터로 윗부분과 첫 사진(hero 도착 자리)을 먼저 그린다', async () => {
    let resolve: (() => void) | undefined;
    serve(() => new Promise((done) => (resolve = () => done(ok(response())))));
    rememberSpotPreview(card, 'spot-photo-slot-1', 'b');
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
    rememberSpotPreview({ ...card, picked: true, pinId: 9 }, 'spot-photo-slot-1', 'other');
    renderDetail();

    expect(screen.queryByRole('heading', { name: '플로디스튜디오', hidden: true })).toBeNull();
    expect(await screen.findByRole('heading', { name: '플로디스튜디오' })).toBeTruthy();
  });

  it('받는 동안 명의가 바뀌면 이전 명의의 카드 데이터를 거두고 스켈레톤을 보여 준다', async () => {
    serve(() => new Promise(() => undefined));
    rememberSpotPreview({ ...card, picked: true, pinId: 9 }, 'spot-photo-slot-1', 'b');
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
    expect(screen.getByText('여기서 뭉쳐봐요!')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '플로디스튜디오' })).toBeTruthy();
    expect(screen.getByText('도자기 원데이 클래스')).toBeTruthy();
    const photos = screen.getByRole('group', { name: '장소 사진' });
    expect(within(photos).getAllByRole('img', { hidden: true })).toHaveLength(2);
    // 줄바꿈을 그대로 둠
    expect(screen.getByRole('region', { name: '장소 소개' }).textContent).toBe('첫 줄\n둘째 줄');
    // 헤더는 뒤로가기만
    expect(screen.getByRole('button', { name: '뒤로 가기' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /더보기/ })).toBeNull();
  });

  it('좋아요를 꺼 두면(실서버, API 없음) 받은 뒤에도 하트를 그리지 않는다', async () => {
    serve(() => ok(response()));
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch: { id: 'b', name: '여행가조' } });
    render(<BunchSpotDetail adId="71" likeEnabled={false} />, {
      wrapper: createQueryWrapper(client),
    });

    await screen.findByRole('link', { name: /^길찾기/ });
    expect(screen.queryByRole('button', { name: /좋아요/ })).toBeNull();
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
                currentBunchId: 98,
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
    rememberSpotPreview(card, 'spot-photo-slot-1', 'b');
    renderDetail();

    await waitFor(() =>
      expect(toastAfterNavigation).toHaveBeenCalledWith('삭제되었거나 볼 수 없는 내용이에요'),
    );
    expect(back.mock.calls.length + replace.mock.calls.length).toBe(1);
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
});
