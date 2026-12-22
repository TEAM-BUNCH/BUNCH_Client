import { useInfiniteQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { clearHiddenAds, readHiddenAds } from '../lib/hiddenAds';
import { toFeedEntries } from '../model/feed';
import { feedQueryOptions } from '../queries/feed';
import { feedKeys } from '../queries/keys';
import { FeedAdCard } from './FeedAdCard';

const toast = vi.fn();
const onGone = vi.fn();
const onOpen = vi.fn();
const onPrefetch = vi.fn();
const onLinkOpen = vi.fn();
const shell = { inShell: false };
vi.mock('@/shared/bridge/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isNativeShell: () => shell.inShell,
}));
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: (...args: unknown[]) => {
    toast(...args);
  },
}));

// 서버의 광고 콕·좋아요 상태와 받은 요청
let kok: { pinned: boolean; pinId: number | null };
let like: { likedByCurrentBunch: boolean; likeCount: number };
let link: string | null;
let requests: string[];
const serveAd = () =>
  server.use(
    http.get('/api/feed', () =>
      ok({
        anchorTime: '2026-11-15T00:00:00Z',
        canInteract: true,
        size: 20,
        bundleCount: 0,
        items: [
          {
            type: 'ADVERTISEMENT',
            advertisement: {
              id: 71,
              name: '플로디스튜디오',
              introduction: '도자기 원데이 클래스',
              photoUrl: '/ad.jpg',
              tags: [],
              externalLink: link,
              place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오' },
              ...kok,
              ...like,
              canPin: true,
            },
          },
        ],
        nextCursor: null,
        hasNext: false,
        endReached: true,
      }),
    ),
    http.put('/api/feed/advertisements/:id/pin', () => {
      requests.push('pin');
      kok = { pinned: true, pinId: 500 };
      return ok({ id: 500 });
    }),
    http.delete('/api/pinned-places/:pinId', ({ params }) => {
      requests.push(`unpin ${String(params.pinId)}`);
      kok = { pinned: false, pinId: null };
      return ok(null);
    }),
    http.put('/api/feed/advertisements/:id/hide', () => {
      requests.push('hide');
      return ok(null);
    }),
    ...(['put', 'delete'] as const).map((method) =>
      http[method]('/api/feed/advertisements/:id/like', () => {
        const liked = method === 'put';
        requests.push(liked ? 'like' : 'unlike');
        if (like.likedByCurrentBunch !== liked) {
          like = { likedByCurrentBunch: liked, likeCount: like.likeCount + (liked ? 1 : -1) };
        }
        return ok({ advertisementId: 71, currentBunchId: 98, ...like });
      }),
    ),
  );

// 피드 화면처럼 피드 캐시의 광고를 카드에 넘김
function Harness({
  viewerId,
  detailEnabled,
  likeEnabled,
}: {
  viewerId: string | null;
  detailEnabled?: boolean | undefined;
  likeEnabled?: boolean | undefined;
}) {
  const { data } = useInfiniteQuery(feedQueryOptions(viewerId));
  const entry = data && toFeedEntries(data.pages)[0];
  return (
    <ul>
      {entry?.kind === 'ad' ? (
        <FeedAdCard
          ad={entry.ad}
          heroKey="spot-photo-slot-1"
          onGone={onGone}
          onOpen={onOpen}
          onPrefetch={onPrefetch}
          detailEnabled={detailEnabled}
          likeEnabled={likeEnabled}
          onLinkOpen={onLinkOpen}
        />
      ) : null}
    </ul>
  );
}

const render$ = (bunch: { id: string; name: string } | null, detailEnabled?: boolean) => {
  const client = createTestQueryClient();
  client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch });
  render(<Harness viewerId={bunch?.id ?? null} detailEnabled={detailEnabled} />, {
    wrapper: createQueryWrapper(client),
  });
  return client;
};

const setup = async (
  bunch: { id: string; name: string } | null = { id: 'b', name: '여행가조' },
) => {
  render$(bunch);
  await screen.findByRole('button', { name: /더보기/ });
  return userEvent.setup();
};

// 3초·400ms 타이머를 직접 넘기는 테스트용
const setupWithTimers = async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  render$({ id: 'b', name: '여행가조' });
  await screen.findByRole('button', { name: /더보기/ });
  return user;
};

const openConfirm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: '플로디스튜디오 광고 더보기' }));
  return screen.findByRole('dialog', { name: /^이 장소를 숨길까요?/ });
};

beforeEach(() => {
  toast.mockClear();
  onGone.mockClear();
  onOpen.mockClear();
  onPrefetch.mockClear();
  onLinkOpen.mockClear();
  shell.inShell = false;
  kok = { pinned: false, pinId: null };
  like = { likedByCurrentBunch: false, likeCount: 4 };
  link = 'https://example.com/ad-71';
  requests = [];
  serveAd();
  clearHiddenAds();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('FeedAdCard', () => {
  it('더보기 → 확인 시트의 숨기기를 누르면 서버에 보내고, 숨김 안내로 바꾸며 초점을 옮긴다', async () => {
    const user = await setup();

    const sheet = await openConfirm(user);
    expect(within(sheet).getByText(/BUNCH 팀이 번치가 모이기 좋은 곳/)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: '숨기기' }));

    const notice = await screen.findByText('장소를 숨김 처리 했어요');
    expect(requests).toEqual(['hide']);
    expect(screen.queryByRole('button', { name: /더보기/ })).toBeNull();
    await waitFor(() => expect(notice.closest('article')).toHaveFocus());
    expect(
      screen.getByRole('article', { name: '광고 플로디스튜디오, 장소를 숨김 처리 했어요' }),
    ).toBeTruthy();
    expect(readHiddenAds().has('71')).toBe(true);
  });

  it('숨기는 동안 상태를 알리고, 더보기를 다시 눌러도 시트를 열지 않는다', async () => {
    let finish = () => {};
    server.use(
      http.put(
        '/api/feed/advertisements/:id/hide',
        () =>
          new Promise<Response>((resolve) => {
            finish = () => resolve(ok(null));
          }),
      ),
    );
    const user = await setup();

    await user.click(within(await openConfirm(user)).getByRole('button', { name: '숨기기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(screen.getByText('장소를 숨기는 중이에요')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('article', { name: '광고 플로디스튜디오' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    await user.click(screen.getByRole('button', { name: /더보기/ }));
    expect(screen.queryByRole('dialog')).toBeNull();

    finish();
    expect(await screen.findByText('장소를 숨김 처리 했어요')).toBeTruthy();
  });

  it('응답을 기다리는 사이 초점을 다른 곳으로 옮겼으면 숨김 안내가 초점을 가져가지 않는다', async () => {
    let finish = () => {};
    server.use(
      http.put(
        '/api/feed/advertisements/:id/hide',
        () =>
          new Promise<Response>((resolve) => {
            finish = () => resolve(ok(null));
          }),
      ),
    );
    const user = await setup();
    const elsewhere = document.body.appendChild(document.createElement('button'));

    await user.click(within(await openConfirm(user)).getByRole('button', { name: '숨기기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    elsewhere.focus();
    finish();

    await screen.findByText('장소를 숨김 처리 했어요');
    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  it('숨기기가 실패하면 숨김 안내 없이 카드를 그대로 둔다', async () => {
    server.use(http.put('/api/feed/advertisements/:id/hide', () => fail(500, 'COMMON_999')));
    const user = await setup();

    const sheet = await openConfirm(user);
    await user.click(within(sheet).getByRole('button', { name: '숨기기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText('장소를 숨김 처리 했어요')).toBeNull();
    expect(screen.getByRole('button', { name: /더보기/ })).toBeTruthy();
    expect(readHiddenAds().has('71')).toBe(false);
  });

  it('숨김 안내를 3초 보여 준 뒤 접히기 시작하고, 끝나면 사라졌다고 알린다', async () => {
    const user = await setupWithTimers();

    const sheet = await openConfirm(user);
    await user.click(within(sheet).getByRole('button', { name: '숨기기' }));
    const notice = await screen.findByText('장소를 숨김 처리 했어요');
    const wrapper = notice.closest('li')!;
    expect(wrapper.classList.contains('opacity-0')).toBe(false);

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(wrapper.classList.contains('opacity-0')).toBe(false);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(wrapper.classList.contains('opacity-0')).toBe(true);
    expect(onGone).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(onGone).toHaveBeenCalledWith('71', true);
  });

  it('확인 시트의 취소는 보내지 않고 카드를 그대로 둔다', async () => {
    const user = await setup();

    const sheet = await openConfirm(user);
    await user.click(within(sheet).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: /더보기/ })).toBeTruthy();
    expect(requests).toEqual([]);
  });

  it('소속 번치가 없어도 숨길 수 있다', async () => {
    const user = await setup(null);

    const sheet = await openConfirm(user);
    await user.click(within(sheet).getByRole('button', { name: '숨기기' }));

    expect(await screen.findByText('장소를 숨김 처리 했어요')).toBeTruthy();
  });

  it('「콕하기」는 토스트 없이 「콕 했어요」로 바꿔 한 번 보내고, 빠른 둘째 탭은 무시한다', async () => {
    const user = await setup();

    await user.dblClick(screen.getByRole('button', { name: '콕하기' }));

    expect(screen.getByRole('button', { name: '콕 했어요' })).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(requests).toEqual(['pin']));
    expect(toast).not.toHaveBeenCalled();
  });

  it('콕하기가 실패하면 「콕하기」로 돌리고 알린다', async () => {
    server.use(http.put('/api/feed/advertisements/:id/pin', () => fail(500, 'COMMON_999')));
    const user = await setup();

    await user.click(screen.getByRole('button', { name: '콕하기' }));

    expect(await screen.findByRole('button', { name: '콕하기' })).toBeTruthy();
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
    );
  });

  it('간격을 두고 다시 누르면 콕 취소 확인 창을 연다', async () => {
    const user = await setupWithTimers();

    await user.click(screen.getByRole('button', { name: '콕하기' }));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    await waitFor(() => expect(requests).toEqual(['pin']));
    await user.click(screen.getByRole('button', { name: '콕 했어요' }));

    expect(await screen.findByRole('alertdialog')).toBeTruthy();
  });

  it('「콕 했어요」는 확인 창을 열고, 「삭제하기」면 콕 ID로 취소해 「콕하기」로 돌린다', async () => {
    kok = { pinned: true, pinId: 42 };
    const user = await setup();

    await user.click(screen.getByRole('button', { name: '콕 했어요' }));
    const dialog = await screen.findByRole('alertdialog', { name: '이 장소의 콕을 삭제할까요?' });
    expect(
      within(dialog).getByText('‘플로디스튜디오’가 번치의 콕한 장소에서 삭제돼요.'),
    ).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: '삭제하기' }));

    expect(await screen.findByRole('button', { name: '콕하기' })).toBeTruthy();
    await waitFor(() => expect(requests).toEqual(['unpin 42']));
  });

  it('취소 응답을 기다리는 사이 피드를 다시 받아 옛 값이 덮어도, 취소가 성공하면 「콕하기」로 확정한다', async () => {
    kok = { pinned: true, pinId: 42 };
    let finish = () => {};
    server.use(
      http.delete(
        '/api/pinned-places/:pinId',
        () =>
          new Promise<Response>((resolve) => {
            finish = () => {
              kok = { pinned: false, pinId: null };
              resolve(ok(null));
            };
          }),
      ),
    );
    const client = render$({ id: 'b', name: '여행가조' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '콕 했어요' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '삭제하기' }));
    expect(await screen.findByRole('button', { name: '콕하기' })).toBeTruthy();

    // 서버는 아직 취소 전이라 다시 받으면 「콕 했어요」
    await act(() => client.refetchQueries({ queryKey: feedKeys.list('b') }));
    expect(await screen.findByRole('button', { name: '콕 했어요' })).toBeTruthy();

    finish();
    expect(await screen.findByRole('button', { name: '콕하기' })).toBeTruthy();
  });

  it('다른 멤버가 이미 뺀 콕을 취소하면 알리지 않고 「콕하기」로 둔다', async () => {
    kok = { pinned: true, pinId: 42 };
    server.use(http.delete('/api/pinned-places/:pinId', () => fail(404, 'RESOURCE_001')));
    const user = await setup();

    await user.click(screen.getByRole('button', { name: '콕 했어요' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('button', { name: '콕하기' })).toBeTruthy();
    expect(toast).not.toHaveBeenCalled();
  });

  it('소속 번치가 없으면 담긴 표시가 없고 눌러도 보내지 않으며 안내한다', async () => {
    kok = { pinned: true, pinId: 42 };
    const user = await setup(null);

    await user.click(screen.getByRole('button', { name: '콕하기' }));

    expect(screen.getByRole('button', { name: '콕하기' })).toBeTruthy();
    expect(toast).toHaveBeenCalledWith('번치에 참여하면 할 수 있어요.');
    expect(requests).toEqual([]);
  });

  it('위쪽은 고정 문구, 한 줄 소개는 장소 이름 아래이고, 카드를 누르면 상세로 가며(닿을 때 미리 받기) 외부 링크는 없다', async () => {
    const user = await setup();
    const card = screen.getByRole('article', { name: '광고 플로디스튜디오' });
    expect(within(card).getByText('여기서 뭉쳐봐요!')).toBeTruthy();
    expect(within(card).getByText('도자기 원데이 클래스')).toBeTruthy();
    expect(card.getAttribute('data-hero-enter-key')).toBe('spot-photo-slot-1');
    expect(screen.queryByRole('link')).toBeNull();

    await user.click(screen.getByRole('button', { name: '플로디스튜디오 자세히 보기' }));

    expect(onPrefetch).toHaveBeenCalledWith(expect.objectContaining({ id: '71' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: '71' }));
  });

  it('콕하기·더보기를 눌러도 상세로 가지 않는다', async () => {
    const user = await setup();
    await user.click(screen.getByRole('button', { name: '콕하기' }));
    await openConfirm(user);
    expect(onOpen).not.toHaveBeenCalled();
    expect(onPrefetch).not.toHaveBeenCalled();
  });

  describe('좋아요', () => {
    // 응답의 지금 번치(98)와 같은 명의라 응답 값으로 확정됨
    const bunch = { id: '98', name: '여행가조' };

    it('하트를 누르면 바로 빨간 하트 +1로 바꿔 한 번 보내고, 빠른 둘째 탭은 무시한다', async () => {
      const user = await setup(bunch);
      const heart = screen.getByRole('button', { name: /^플로디스튜디오 좋아요/ });
      expect(heart).toHaveAttribute('aria-pressed', 'false');
      expect(heart.textContent).toContain('4');

      await user.dblClick(heart);

      expect(heart).toHaveAttribute('aria-pressed', 'true');
      expect(heart.textContent).toContain('5');
      await waitFor(() => expect(requests).toEqual(['like']));
      expect(toast).not.toHaveBeenCalled();
    });

    it('좋아요한 하트를 간격을 두고 다시 누르면 빈 하트 -1로 취소한다', async () => {
      like = { likedByCurrentBunch: true, likeCount: 4 };
      const user = await setup(bunch);
      const heart = screen.getByRole('button', { name: /^플로디스튜디오 좋아요/ });

      await user.click(heart);

      expect(heart).toHaveAttribute('aria-pressed', 'false');
      expect(heart.textContent).toContain('3');
      await waitFor(() => expect(requests).toEqual(['unlike']));
    });

    it('실패하면 되돌리고 알린다', async () => {
      server.use(http.put('/api/feed/advertisements/:id/like', () => fail(500, 'COMMON_999')));
      const user = await setup(bunch);
      const heart = screen.getByRole('button', { name: /^플로디스튜디오 좋아요/ });

      await user.click(heart);

      await waitFor(() =>
        expect(toast).toHaveBeenCalledWith('좋아요를 반영하지 못했어요. 다시 시도해 주세요'),
      );
      expect(heart).toHaveAttribute('aria-pressed', 'false');
      expect(heart.textContent).toContain('4');
    });

    it('같은 번치의 다른 멤버가 그사이 눌렀으면 응답대로 좋아요된 상태로 맞춘다', async () => {
      let finish = () => {};
      server.use(
        http.put(
          '/api/feed/advertisements/:id/like',
          () =>
            new Promise<Response>((resolve) => {
              // 다른 멤버가 먼저 눌렀고 그사이 다른 번치들도 눌러 서버의 수는 7
              finish = () =>
                resolve(
                  ok({
                    advertisementId: 71,
                    currentBunchId: 98,
                    likedByCurrentBunch: true,
                    likeCount: 7,
                  }),
                );
            }),
        ),
      );
      like = { likedByCurrentBunch: false, likeCount: 4 };
      const user = await setup(bunch);
      const heart = screen.getByRole('button', { name: /^플로디스튜디오 좋아요/ });

      await user.click(heart);
      // 응답 전에는 누른 값(+1)
      expect(heart).toHaveAttribute('aria-pressed', 'true');
      expect(heart.textContent).toContain('5');

      finish();

      // 응답의 수로 확정
      await waitFor(() => expect(heart.textContent).toContain('7'));
      expect(heart).toHaveAttribute('aria-pressed', 'true');
    });

    it('소속 번치가 없으면 빈 하트로 보이고, 눌러도 보내지 않으며 안내한다', async () => {
      like = { likedByCurrentBunch: true, likeCount: 4 };
      const user = await setup(null);
      const heart = screen.getByRole('button', { name: /^플로디스튜디오 좋아요/ });
      expect(heart).toHaveAttribute('aria-pressed', 'false');

      await user.click(heart);

      expect(toast).toHaveBeenCalledWith('번치에 참여하면 할 수 있어요.');
      expect(requests).toEqual([]);
    });

    it('좋아요를 꺼 두면(실서버, API 없음) 하트를 그리지 않는다', async () => {
      const client = createTestQueryClient();
      client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch });
      render(<Harness viewerId={bunch.id} likeEnabled={false} />, {
        wrapper: createQueryWrapper(client),
      });
      await screen.findByRole('button', { name: /더보기/ });

      expect(screen.queryByRole('button', { name: /좋아요/ })).toBeNull();
    });

    it('하트를 눌러도 상세로 가지 않고, 숨긴 카드에는 하트가 없다', async () => {
      const user = await setup(bunch);
      await user.click(screen.getByRole('button', { name: /^플로디스튜디오 좋아요/ }));
      expect(onOpen).not.toHaveBeenCalled();
      expect(onPrefetch).not.toHaveBeenCalled();

      await user.click(within(await openConfirm(user)).getByRole('button', { name: '숨기기' }));
      await screen.findByText('장소를 숨김 처리 했어요');
      expect(screen.queryByRole('button', { name: /좋아요/ })).toBeNull();
    });
  });

  it('상세가 꺼져 있으면 카드를 눌러 외부 링크를 새 탭으로 열고 한 번만 세며, 콕하기는 그대로다', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render$({ id: 'b', name: '여행가조' }, false);
    const user = userEvent.setup();
    const link = await screen.findByRole('button', {
      name: '플로디스튜디오 링크 열기, 새 탭에서 열림',
    });
    expect(screen.getByRole('button', { name: '콕하기' })).toBeTruthy();

    await user.dblClick(link);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://example.com/ad-71', '_blank', 'noopener,noreferrer');
    expect(onLinkOpen).toHaveBeenCalledTimes(1);
    expect(onLinkOpen).toHaveBeenCalledWith('71');
    expect(onOpen).not.toHaveBeenCalled();
    expect(onPrefetch).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('상세가 꺼져 있고 쉘이면 같은 창 이동으로 외부 링크를 연다(쉘이 앱 밖으로 넘김)', async () => {
    shell.inShell = true;
    render$({ id: 'b', name: '여행가조' }, false);
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: '플로디스튜디오 링크 열기' });
    // 피드를 받은 뒤에만 바꿈(요청 주소가 location을 씀)
    const assign = vi.fn();
    const location = vi
      .spyOn(window, 'location', 'get')
      .mockReturnValue({ ...window.location, assign });
    try {
      await user.click(button);
    } finally {
      location.mockRestore();
    }

    expect(assign).toHaveBeenCalledWith('https://example.com/ad-71');
    expect(onLinkOpen).toHaveBeenCalledWith('71');
  });

  it('상세가 꺼져 있고 링크가 없으면 카드를 누를 수 없고 세지 않는다', async () => {
    link = null;
    serveAd();
    render$({ id: 'b', name: '여행가조' }, false);
    await screen.findByRole('button', { name: /더보기/ });

    expect(screen.queryByRole('button', { name: /링크 열기|자세히 보기/ })).toBeNull();
    expect(onLinkOpen).not.toHaveBeenCalled();
  });
});
