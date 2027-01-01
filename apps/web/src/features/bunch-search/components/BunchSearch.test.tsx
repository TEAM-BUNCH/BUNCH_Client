import { ApiError } from '@app/api-core';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type { SendFollow } from '../hooks/useBunchSearchFollow';
import { bunchSearchKeys } from '../queries/keys';
import { BunchSearch } from './BunchSearch';

const push = vi.fn();
const toast = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, back: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: (...args: unknown[]) => {
    toast(...args);
  },
}));

const links = { feed: '/feed', bunchHome: '/bunch', otherBunch: (id: string) => `/bunches/${id}` };

// 팔로우 요청은 번치 쪽 기능이 보냄(route가 조합). 여기서는 결과만 정해 화면 처리를 확인(실제 요청 흐름은 BunchSearchRoute 테스트)
const followed: SendFollow = (_targetId, change) =>
  Promise.resolve(change.kind === 'follow' ? 'FOLLOWING' : 'NONE');
const follow = vi.fn<SendFollow>(followed);

// 가짜 서버 시작 데이터: 지금 번치는 여행쥬아(1), 최근 검색은 책방산책(4) → 캠핑러버(3)
const renderSearch = (initialQuery = '', { withMe = true, withBunch = true } = {}) => {
  const client = createTestQueryClient();
  if (withMe) {
    client.setQueryData(sharedKeys.me(), {
      memberId: '5',
      bunch: withBunch ? { id: '1', name: '여행쥬아' } : null,
    });
  }
  const { unmount } = render(
    <BunchSearch initialQuery={initialQuery} links={links} follow={follow} />,
    { wrapper: createQueryWrapper(client) },
  );
  return { user: userEvent.setup(), client, unmount };
};

const searchBox = () => screen.getByRole('searchbox', { name: '번치 이름 검색' });
const recentSection = () => screen.getByRole('region', { name: '최근 검색' });

// 줄(이미지·이름·소개) 버튼. 같은 줄의 팔로우 버튼은 aria-label(「{번치 이름} 팔로우」 등)이 있어 구분
const isRow = (button: HTMLElement) => !button.hasAttribute('aria-label');
const rowOf = (buttons: HTMLElement[], name: string) => {
  const row = buttons.find(isRow);
  if (!row) throw new Error(`${name} 줄이 없음`);
  return row;
};
const findRow = async (name: string, options?: { timeout: number }) =>
  rowOf(await screen.findAllByRole('button', { name: new RegExp(name) }, options), name);
const getRow = (name: string) =>
  rowOf(screen.getAllByRole('button', { name: new RegExp(name) }), name);
const queryRow = (name: string) =>
  screen.queryAllByRole('button', { name: new RegExp(name) }).find(isRow) ?? null;

// 요청한 검색어와 최근 검색 저장(가짜 서버 앞에서 엿봄)
let searched: string[];
let saved: string[];
beforeEach(() => {
  // 앞 테스트가 실패해 정리하지 못한 주소·history 값(pageScroll·검색어)이 넘어오지 않게
  window.history.replaceState(null, '', '/');
  push.mockClear();
  toast.mockClear();
  follow.mockReset();
  follow.mockImplementation(followed);
  searched = [];
  saved = [];
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    if (url.pathname === '/api/bunches/search') searched.push(url.searchParams.get('query') ?? '');
    if (request.method === 'PUT') saved.push(url.pathname);
  });
  return () => server.events.removeAllListeners();
});

describe('번치 검색: 검색어가 없을 때', () => {
  it('최근 검색과 추천 번치를 보이고, 들어올 때 검색창에 초점을 두지 않는다', async () => {
    renderSearch();
    const recent = await screen.findByRole('region', { name: '최근 검색' });
    expect(
      within(recent)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([expect.stringContaining('책방산책'), expect.stringContaining('캠핑러버')]);
    const recommend = await screen.findByRole('region', { name: '추천 번치' });
    expect(within(recommend).getByText('팔로우한 번치 2곳이 팔로우해요')).toBeInTheDocument();
    expect(searchBox()).not.toHaveFocus();
  });

  it('최근 검색 줄을 누르면 저장 없이 그 번치 프로필로 간다(결과에서 들어갈 때만 저장)', async () => {
    const { user } = renderSearch();
    const recent = await screen.findByRole('region', { name: '최근 검색' });
    // 줄의 첫 버튼이 줄(이미지·이름·소개) 버튼, 다음이 X
    const row = within(recent)
      .getAllByRole('listitem')
      .find((item) => item.textContent?.includes('캠핑러버'));
    if (!row) throw new Error('캠핑러버 줄이 없음');
    const [openButton] = within(row).getAllByRole('button');
    if (!openButton) throw new Error('줄 버튼이 없음');
    await user.click(openButton);
    expect(push).toHaveBeenCalledWith('/bunches/3');
    expect(saved).toEqual([]);
  });

  it('X로 한 줄을 지우면 다음 줄로 초점이 가고, 모두 지우면 영역을 숨긴다', async () => {
    const { user } = renderSearch();
    await user.click(await screen.findByRole('button', { name: '책방산책 최근 검색에서 삭제' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '캠핑러버 최근 검색에서 삭제' })).toHaveFocus(),
    );
    expect(within(recentSection()).getAllByRole('listitem')).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: '최근 검색 모두 지우기' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: '최근 검색' })).toBeNull());
    expect(screen.getByRole('heading', { level: 1, name: '번치 검색' })).toHaveFocus();
    expect(screen.getByRole('region', { name: '추천 번치' })).toBeInTheDocument();
  });

  it('지우기에 실패하면 오류 토스트를 띄우고 목록을 그대로 둔다', async () => {
    server.use(http.delete('/api/bunches/recent-searches/:bunchId', () => fail(500, 'COMMON_999')));
    const { user } = renderSearch();
    await user.click(await screen.findByRole('button', { name: '책방산책 최근 검색에서 삭제' }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
    );
    expect(within(recentSection()).getAllByRole('listitem')).toHaveLength(2);
  });

  it('추천 번치를 받지 못하면 영역을 숨긴다', async () => {
    server.use(http.get('/api/bunches/recommendations', () => fail(500, 'COMMON_999')));
    renderSearch();
    await screen.findByRole('region', { name: '최근 검색' });
    await waitFor(() => expect(screen.queryByRole('region', { name: '추천 번치' })).toBeNull());
  });
});

describe('번치 검색: 검색', () => {
  it('입력이 멈추면 마지막 검색어로만 요청하고 주소에 검색어를 둔다', async () => {
    const { user } = renderSearch();
    await user.type(searchBox(), '산책');
    expect(await findRow('산책클럽')).toBeInTheDocument();
    expect(searched).toEqual(['산책']);
    expect(window.location.search).toBe(`?q=${encodeURIComponent('산책')}`);
  });

  it('공백만이면 검색하지 않고 최근 검색을 그대로 보인다', async () => {
    const { user } = renderSearch();
    await screen.findByRole('region', { name: '최근 검색' });
    await user.type(searchBox(), '   ');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(searched).toEqual([]);
    expect(recentSection()).toBeInTheDocument();
  });

  it('코드포인트 12자까지만 받는다(이모지는 한 글자)', async () => {
    const { user } = renderSearch();
    await user.type(searchBox(), '가나다라마바사아자차카타파하');
    expect(searchBox()).toHaveValue('가나다라마바사아자차카타');
    await user.clear(searchBox());
    await user.type(searchBox(), '😀'.repeat(13));
    expect(searchBox()).toHaveValue('😀'.repeat(12));
  });

  it('프로필에서 뒤로 돌아오면 history 항목에 적어 둔 검색어로 결과를 다시 그린다', async () => {
    // 처음 진입은 q 없이 했고(route의 q는 ''), 검색하며 적어 둔 검색어가 history 항목에 남은 상태
    window.history.replaceState({ bunchSearchQuery: '캠핑' }, '', '/bunches/search?q=캠핑');
    renderSearch('');
    expect(searchBox()).toHaveValue('캠핑');
    expect(await findRow('캠핑러버')).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });

  it('결과 줄 이름은 검색어와 일치하는 글자만 굵고 나머지는 Regular다', async () => {
    renderSearch('캠핑');
    const row = await findRow('캠핑러버');
    const name = within(row).getByTitle('캠핑러버');
    expect([...name.querySelectorAll('.font-normal')].map((node) => node.textContent)).toEqual([
      '러버',
    ]);
  });

  it('검색어를 바꾸면 새 결과가 올 때까지 이전 결과를 그대로 둔다', async () => {
    // 새 검색의 응답을 늦춤(아무것도 돌려주지 않으면 가짜 서버의 원래 처리로 넘어감)
    server.use(
      http.get('/api/bunches/search', async () => {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }),
    );
    const { user } = renderSearch('캠핑');
    await findRow('캠핑러버');
    await user.clear(searchBox());
    await user.type(searchBox(), '산책');
    // 입력이 멈춰 새 검색을 보낸 뒤에도 응답 전까지는 이전 결과
    await waitFor(() => expect(searched).toEqual(['캠핑', '산책']));
    expect(getRow('캠핑러버')).toBeInTheDocument();
    expect(screen.queryByText('검색 결과가 없어요')).toBeNull();
    // 화면은 이전 결과여도 스크린 리더에는 새로 검색 중이라고 알림
    expect(screen.getByText('검색하고 있어요')).toHaveAttribute('role', 'status');
    expect(await findRow('산책클럽')).toBeInTheDocument();
    expect(queryRow('캠핑러버')).toBeNull();
  });

  it('검색어가 바뀌면 맨 위로 올리고 저장된 스크롤 위치를 지운다(첫 그림은 그대로)', async () => {
    window.history.replaceState({ pageScroll: 300 }, '', '/bunches/search?q=캠핑');
    const { user } = renderSearch('캠핑');
    const main = (await findRow('캠핑러버')).closest('main');
    if (!main) throw new Error('main이 없음');
    main.scrollTop = 300;
    expect(window.history.state).toMatchObject({ pageScroll: 300 });
    await user.clear(searchBox());
    await user.type(searchBox(), '산책');
    await waitFor(() => expect(searched).toEqual(['캠핑', '산책']));
    expect(main.scrollTop).toBe(0);
    expect(window.history.state).not.toHaveProperty('pageScroll', 300);
    window.history.replaceState(null, '', '/');
  });

  it('지금 번치(명의)가 바뀌면 이전 명의의 결과를 두지 않고 새로 받는다', async () => {
    // 새 명의의 응답을 늦춤(아무것도 돌려주지 않으면 가짜 서버의 원래 처리로 넘어감)
    server.use(
      http.get('/api/bunches/search', async () => {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }),
    );
    const { client } = renderSearch('여행');
    // 여행쥬아(1)는 지금 번치 줄
    await findRow('여행쥬아', { timeout: 2000 });
    // 다른 기기에서 번치를 바꿔 내 정보를 다시 받은 상황
    client.setQueryData(sharedKeys.me(), { memberId: '5', bunch: { id: '2', name: '산책클럽' } });
    // 이전 명의 기준의 줄(지금 번치 판단이 다름)을 남기지 않음
    await waitFor(() => expect(queryRow('여행쥬아')).toBeNull());
    expect(await findRow('여행쥬아')).toBeInTheDocument();
  });

  it('지금 번치 줄은 저장 없이 번치 메인으로 간다', async () => {
    const { user } = renderSearch('여행');
    await user.click(await findRow('여행쥬아'));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunch'));
    expect(saved).toEqual([]);
  });

  it('입력이 멈추기 전에 결과 줄을 누르면 기다리던 검색어를 버려 돌아올 검색어가 바뀌지 않는다', async () => {
    const { user } = renderSearch('캠핑');
    const row = await findRow('캠핑러버');
    await user.type(searchBox(), '장');
    await user.click(row);
    expect(push).toHaveBeenCalledWith('/bunches/3');
    // 기다리던 시간(0.4초)이 지나도 history 항목의 검색어는 누를 때의 검색어
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(window.history.state).toMatchObject({ bunchSearchQuery: '캠핑' });
    expect(searched).toEqual(['캠핑']);
    window.history.replaceState(null, '', '/');
  });

  it('저장이 늦어도 뒤의 삭제는 앞의 저장이 끝난 뒤에 보낸다', async () => {
    // 요청 순서: 저장 시작 → (늦게) 저장 끝 → 삭제 시작이어야 함
    const order: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'DELETE') order.push('delete:start');
    });
    server.use(
      http.put('/api/bunches/recent-searches/:bunchId', async () => {
        order.push('save:start');
        await new Promise((resolve) => setTimeout(resolve, 200));
        order.push('save:end');
        return ok(null);
      }),
    );
    const { user } = renderSearch('캠핑');
    await user.click(await findRow('캠핑러버'));
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    await user.click(
      await within(await screen.findByRole('region', { name: '최근 검색' })).findByRole('button', {
        name: '책방산책 최근 검색에서 삭제',
      }),
    );
    await waitFor(() => expect(order).toContain('delete:start'));
    expect(order).toEqual(['save:start', 'save:end', 'delete:start']);
  });

  it('다른 줄은 최근 검색에 저장하고 그 번치 프로필로 간다', async () => {
    const { user } = renderSearch('캠핑');
    await user.click(await findRow('캠핑러버'));
    expect(push).toHaveBeenCalledWith('/bunches/3');
    await waitFor(() => expect(saved).toEqual(['/api/bunches/recent-searches/3']));
  });

  it('지우기 버튼은 검색어를 비우고 최근 검색으로 돌아가며 검색창 초점을 유지한다', async () => {
    const { user } = renderSearch('산책');
    await findRow('산책클럽');
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(searchBox()).toHaveValue('');
    expect(searchBox()).toHaveFocus();
    expect(await screen.findByRole('region', { name: '최근 검색' })).toBeInTheDocument();
  });

  it('결과가 없으면 안내와 「이런 번치는 어때요?」 추천을 보인다', async () => {
    renderSearch('없는번치');
    // 화면 문구(상태 안내 영역에도 같은 글자가 있어 그쪽은 뺌)
    expect(
      await screen.findByText('검색 결과가 없어요', { ignore: '[role="status"]' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: '이런 번치는 어때요?' })).toBeInTheDocument();
  });

  it('검색에 실패하면 배너를 보이고 「재시도」로 지금 검색어를 다시 검색한다', async () => {
    let failing = true;
    server.use(
      http.get('/api/bunches/search', () => (failing ? fail(500, 'COMMON_999') : undefined)),
    );
    const { user } = renderSearch('캠핑');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '연결이 끊겼어요. 다시 시도해주세요.',
    );
    expect(screen.getByText('검색하지 못했어요.')).toBeInTheDocument();
    failing = false;
    await user.click(screen.getByRole('button', { name: '재시도' }));
    expect(await findRow('캠핑러버')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('내 프로필을 받지 못하면 실패 안내를 보이고 「재시도」로 다시 받는다', async () => {
    let failing = true;
    server.use(http.get('/api/members/me', () => (failing ? fail(500, 'COMMON_999') : undefined)));
    const { user } = renderSearch('', { withMe: false });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '연결이 끊겼어요. 다시 시도해주세요.',
    );
    failing = false;
    await user.click(screen.getByRole('button', { name: '재시도' }));
    expect(await screen.findByRole('region', { name: '최근 검색' })).toBeInTheDocument();
  });
});

describe('번치 검색: 결과·추천에서 팔로우(6.4.5)', () => {
  it('공개 번치는 누르자마자 「팔로잉」이 되고, 서버가 받으면 팔로우 토스트를 띄운다', async () => {
    let finish: (_state: 'FOLLOWING') => void = () => {};
    follow.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { user } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    // 응답 전에 화면부터 바뀌고, 처리 중이라 흐리게
    const button = screen.getByRole('button', { name: '캠핑러버 팔로잉, 누르면 팔로우 취소' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(follow).toHaveBeenCalledWith('3', { kind: 'follow' });
    expect(toast).not.toHaveBeenCalled();
    finish('FOLLOWING');
    await waitFor(() => expect(toast).toHaveBeenCalledWith('캠핑러버 번치를 팔로우했어요.'));
    expect(button).not.toHaveAttribute('aria-busy');
  });

  it('비공개 번치는 「요청됨」이 되고 토스트 없이 스크린 리더에만 알린다', async () => {
    follow.mockResolvedValue('REQUESTED');
    const { user } = renderSearch('책방');
    await user.click(await screen.findByRole('button', { name: '책방산책 팔로우' }));
    expect(
      screen.getByRole('button', { name: '책방산책 요청됨, 누르면 요청 취소' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText('책방산책 번치에 팔로우를 요청했어요.')).toHaveAttribute(
        'role',
        'status',
      ),
    );
    expect(toast).not.toHaveBeenCalled();
  });

  it('늦게 끝난 결과 받기가 캐시를 옛 상태로 덮어도 누른 결과를 유지한다', async () => {
    const { user, client } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    // 다음 쪽 이어 받기처럼 받기 시작할 때의 쪽(「팔로우」)으로 캐시를 덮는 경우
    const key = bunchSearchKeys.results('1', '캠핑');
    const stale = client.getQueryData<{ pages: { items: { followState: string }[] }[] }>(key);
    if (!stale) throw new Error('검색 결과 캐시가 없음');
    client.setQueryData(key, {
      ...stale,
      pages: stale.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => ({ ...item, followState: 'NONE' })),
      })),
    });
    expect(
      await screen.findByRole('button', { name: '캠핑러버 팔로잉, 누르면 팔로우 취소' }),
    ).toBeInTheDocument();
  });

  it('화면을 떠나면 바꾼 상태를 결과 캐시에 쓰고 오래됨으로 표시해 돌아오면 다시 받게 한다', async () => {
    const { user, client, unmount } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    unmount();
    const key = bunchSearchKeys.results('1', '캠핑');
    await waitFor(() => expect(client.getQueryState(key)?.isInvalidated).toBe(true));
    const rows = client.getQueryData<{ pages: { items: { bunch: { id: number } }[] }[] }>(key);
    expect(rows?.pages[0]?.items.find((item) => item.bunch.id === 3)).toMatchObject({
      followState: 'FOLLOWING',
    });
  });

  it('응답 전에 떠나면 끝난 뒤 확정값(실패면 누르기 전 상태)을 결과 캐시에 쓴다', async () => {
    const settle: ((_fail: boolean) => void)[] = [];
    follow.mockImplementation(
      () =>
        new Promise((resolve, reject) =>
          settle.push((fail) => (fail ? reject(new Error('network')) : resolve('FOLLOWING'))),
        ),
    );
    const { user, client, unmount } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    unmount();
    const key = bunchSearchKeys.results('1', '캠핑');
    type Rows = { pages: { items: { bunch: { id: number }; followState: string }[] }[] };
    const camping = () =>
      client.getQueryData<Rows>(key)?.pages[0]?.items.find((item) => item.bunch.id === 3);
    // 떠날 때는 처리 중인 예상값
    await waitFor(() => expect(camping()?.followState).toBe('FOLLOWING'));
    settle[0]?.(true);
    await waitFor(() => expect(camping()?.followState).toBe('NONE'));
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it('응답 전에 떠났다 돌아온 화면은 요청이 끝나면 결과를 다시 받는다(요청 전 응답일 수 있어)', async () => {
    let finish: (_state: 'FOLLOWING') => void = () => {};
    follow.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    const { user, client, unmount } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    unmount();
    render(<BunchSearch initialQuery="캠핑" links={links} follow={follow} />, {
      wrapper: createQueryWrapper(client),
    });
    await findRow('캠핑러버');
    await waitFor(() => expect(client.isFetching()).toBe(0));
    const before = searched.length;
    finish('FOLLOWING');
    await waitFor(() => expect(searched.length).toBe(before + 1));
  });

  it('지금 번치(명의)가 바뀌면 이전 명의에서 바꾼 버튼 상태를 보이지 않는다', async () => {
    const { user, client } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await waitFor(() => expect(toast).toHaveBeenCalled());
    client.setQueryData(sharedKeys.me(), { memberId: '5', bunch: { id: '2', name: '산책클럽' } });
    expect(await screen.findByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
  });

  it('처리 중에 다시 눌러도 첫 번째만 보낸다', async () => {
    follow.mockImplementation(() => new Promise(() => {}));
    const { user } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    // 바뀐 「팔로잉」을 눌러도 취소 시트를 열지 않음
    await user.click(screen.getByRole('button', { name: /캠핑러버 팔로잉/ }));
    expect(follow).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('실패하면 「팔로우」로 되돌리고 토스트를 띄우지 않는다(오류 안내는 요청 쪽 공통 토스트)', async () => {
    follow.mockRejectedValue(new Error('network'));
    const { user } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    expect(await screen.findByRole('button', { name: '캠핑러버 팔로우' })).not.toHaveAttribute(
      'aria-busy',
    );
    expect(toast).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('그사이 차단 관계가 됐으면(BUNCH_009) 되돌리고 그 번치 프로필(접근 제한 화면)로 보낸다', async () => {
    follow.mockRejectedValue(
      new ApiError({ status: 404, code: 'BUNCH_009', category: 'validation', message: '' }),
    );
    const { user } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunches/3'));
    expect(push).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    // 결과에서 들어간 것이 아니라 최근 검색에 저장하지 않음
    expect(saved).toEqual([]);
  });

  it.each(['화면을 떠난', '명의가 바뀐'])(
    '%s 뒤 차단으로 거절되면 옮기지 않고 실패만 알린다',
    async (when) => {
      let reject!: (error: unknown) => void;
      follow.mockImplementation(
        () =>
          new Promise((_resolve, fail) => {
            reject = fail;
          }),
      );
      const { user, client, unmount } = renderSearch('캠핑');
      await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
      if (when === '화면을 떠난') unmount();
      else {
        // 캐시 알림은 다음 틱이라 새 명의로 다시 그려질 때까지 기다림
        await act(async () => {
          client.setQueryData(sharedKeys.me(), {
            memberId: '5',
            bunch: { id: '2', name: '산책클럽' },
          });
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
      }
      await act(async () => {
        reject(
          new ApiError({ status: 404, code: 'BUNCH_009', category: 'validation', message: '' }),
        );
        await Promise.resolve();
      });
      expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요');
      expect(push).not.toHaveBeenCalled();
    },
  );

  it.each([
    [404, 'BUNCH_014'],
    [403, 'AUTH_002'],
  ])('%i(%s)도 다른 실패처럼 되돌리기만 하고 화면·결과는 그대로 둔다', async (status, code) => {
    follow.mockRejectedValue(new ApiError({ status, code, category: 'validation', message: '' }));
    const { user } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    expect(await screen.findByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(searched).toEqual(['캠핑']);
    expect(push).not.toHaveBeenCalled();
  });

  it('「팔로잉」을 누르면 취소 시트를 열고, 확인하면 「팔로우」로 바꾸고 취소 토스트를 띄운다', async () => {
    const { user } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await user.click(
      await screen.findByRole('button', { name: '캠핑러버 팔로잉, 누르면 팔로우 취소' }),
    );
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('공개 번치')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: '팔로우 취소' }));
    expect(await screen.findByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    expect(follow).toHaveBeenLastCalledWith('3', { kind: 'unfollow', followId: undefined });
    await waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith('캠핑러버 번치 팔로우를 취소했어요.'),
    );
  });

  it('시트에서 「취소」를 누르면 아무것도 보내지 않는다', async () => {
    follow.mockResolvedValue('REQUESTED');
    const { user } = renderSearch('책방');
    await user.click(await screen.findByRole('button', { name: '책방산책 팔로우' }));
    await user.click(await screen.findByRole('button', { name: /책방산책 요청됨/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('요청 대기 중인 비공개 번치')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(follow).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /책방산책 요청됨/ })).toBeInTheDocument();
  });

  it('취소가 실패하면 「팔로잉」으로 되돌리고, 다시 취소할 때는 옛 관계 ID를 쓰지 않는다', async () => {
    follow.mockRejectedValueOnce(new Error('relation mismatch'));
    const { user } = renderSearch('주말');
    const cancel = async () => {
      await user.click(
        await screen.findByRole('button', { name: '주말등산 팔로잉, 누르면 팔로우 취소' }),
      );
      const sheet = await screen.findByRole('dialog');
      await user.click(within(sheet).getByRole('button', { name: '팔로우 취소' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };

    await cancel();
    expect(
      await screen.findByRole('button', { name: '주말등산 팔로잉, 누르면 팔로우 취소' }),
    ).not.toHaveAttribute('aria-busy');
    // 처음 취소는 검색 결과의 관계 ID로 보냄
    expect(follow.mock.lastCall?.[1]).toMatchObject({ kind: 'unfollow' });
    expect(follow.mock.lastCall?.[1]).not.toEqual({ kind: 'unfollow', followId: undefined });

    await cancel();
    expect(follow).toHaveBeenLastCalledWith('6', { kind: 'unfollow', followId: undefined });
    expect(await screen.findByRole('button', { name: '주말등산 팔로우' })).toBeInTheDocument();
  });

  it('취소 시트를 연 뒤 명의가 바뀌면 확인해도 취소를 보내지 않는다', async () => {
    const { user, client } = renderSearch('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await user.click(
      await screen.findByRole('button', { name: '캠핑러버 팔로잉, 누르면 팔로우 취소' }),
    );
    const sheet = await screen.findByRole('dialog');
    toast.mockClear();
    act(() => {
      client.setQueryData(sharedKeys.me(), { memberId: '5', bunch: { id: '2', name: '산책클럽' } });
    });
    await user.click(within(sheet).getByRole('button', { name: '팔로우 취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(follow).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('추천 번치는 팔로우해도 목록에 남고 버튼만 바뀐다', async () => {
    const { user } = renderSearch();
    const recommend = await screen.findByRole('region', { name: '추천 번치' });
    const [first] = within(recommend).getAllByRole('button', { name: / 팔로우$/ });
    if (!first) throw new Error('추천 줄의 팔로우 버튼이 없음');
    const name = first.getAttribute('aria-label')?.replace(/ 팔로우$/, '') ?? '';
    const before = within(recommend).getAllByRole('listitem').length;
    await user.click(first);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(`${name} 번치를 팔로우했어요.`));
    expect(
      within(recommend).getByRole('button', { name: `${name} 팔로잉, 누르면 팔로우 취소` }),
    ).toBeInTheDocument();
    expect(within(recommend).getAllByRole('listitem')).toHaveLength(before);
  });

  it('지금 번치 줄에는 팔로우 버튼이 없다', async () => {
    renderSearch('여행');
    await findRow('여행쥬아');
    expect(screen.queryByRole('button', { name: /여행쥬아 팔로우/ })).toBeNull();
  });

  it('소속 번치가 없으면 보내지 않고 「팔로우하려면 번치가 필요해요」 창을 연다', async () => {
    const { user } = renderSearch('캠핑', { withBunch: false });
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('팔로우하려면 번치가 필요해요')).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'BUNCH에서는 번치 단위로 팔로우할 수 있어요. 새 번치를 만들거나 초대받은 번치에 참여해 보세요.',
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(follow).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
  });
});
