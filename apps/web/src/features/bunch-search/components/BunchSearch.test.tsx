import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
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

// 가짜 서버 시작 데이터: 지금 번치는 여행쥬아(1), 최근 검색은 책방산책(4) → 캠핑러버(3)
const renderSearch = (initialQuery = '', { withMe = true } = {}) => {
  const client = createTestQueryClient();
  if (withMe) {
    client.setQueryData(sharedKeys.me(), { memberId: '5', bunch: { id: '1', name: '여행쥬아' } });
  }
  render(<BunchSearch initialQuery={initialQuery} links={links} />, {
    wrapper: createQueryWrapper(client),
  });
  return { user: userEvent.setup(), client };
};

const searchBox = () => screen.getByRole('searchbox', { name: '번치 이름 검색' });
const recentSection = () => screen.getByRole('region', { name: '최근 검색' });

// 요청한 검색어와 최근 검색 저장(가짜 서버 앞에서 엿봄)
let searched: string[];
let saved: string[];
beforeEach(() => {
  // 앞 테스트가 실패해 정리하지 못한 주소·history 값(pageScroll·검색어)이 넘어오지 않게
  window.history.replaceState(null, '', '/');
  push.mockClear();
  toast.mockClear();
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
    expect(await screen.findByRole('button', { name: /산책클럽/ })).toBeInTheDocument();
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
    expect(await screen.findByRole('button', { name: /캠핑러버/ })).toBeInTheDocument();
    window.history.replaceState(null, '', '/');
  });

  it('결과 줄 이름은 검색어와 일치하는 글자만 굵고 나머지는 Regular다', async () => {
    renderSearch('캠핑');
    const row = await screen.findByRole('button', { name: /캠핑러버/ });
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
    await screen.findByRole('button', { name: /캠핑러버/ });
    await user.clear(searchBox());
    await user.type(searchBox(), '산책');
    // 입력이 멈춰 새 검색을 보낸 뒤에도 응답 전까지는 이전 결과
    await waitFor(() => expect(searched).toEqual(['캠핑', '산책']));
    expect(screen.getByRole('button', { name: /캠핑러버/ })).toBeInTheDocument();
    expect(screen.queryByText('검색 결과가 없어요')).toBeNull();
    // 화면은 이전 결과여도 스크린 리더에는 새로 검색 중이라고 알림
    expect(screen.getByRole('status')).toHaveTextContent('검색하고 있어요');
    expect(await screen.findByRole('button', { name: /산책클럽/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /캠핑러버/ })).toBeNull();
  });

  it('검색어가 바뀌면 맨 위로 올리고 저장된 스크롤 위치를 지운다(첫 그림은 그대로)', async () => {
    window.history.replaceState({ pageScroll: 300 }, '', '/bunches/search?q=캠핑');
    const { user } = renderSearch('캠핑');
    const main = (await screen.findByRole('button', { name: /캠핑러버/ })).closest('main');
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
    await screen.findByRole('button', { name: /여행쥬아/ }, { timeout: 2000 });
    // 다른 기기에서 번치를 바꿔 내 정보를 다시 받은 상황
    client.setQueryData(sharedKeys.me(), { memberId: '5', bunch: { id: '2', name: '산책클럽' } });
    // 이전 명의 기준의 줄(지금 번치 판단이 다름)을 남기지 않음
    await waitFor(() => expect(screen.queryByRole('button', { name: /여행쥬아/ })).toBeNull());
    expect(await screen.findByRole('button', { name: /여행쥬아/ })).toBeInTheDocument();
  });

  it('지금 번치 줄은 저장 없이 번치 메인으로 간다', async () => {
    const { user } = renderSearch('여행');
    await user.click(await screen.findByRole('button', { name: /여행쥬아/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunch'));
    expect(saved).toEqual([]);
  });

  it('입력이 멈추기 전에 결과 줄을 누르면 기다리던 검색어를 버려 돌아올 검색어가 바뀌지 않는다', async () => {
    const { user } = renderSearch('캠핑');
    const row = await screen.findByRole('button', { name: /캠핑러버/ });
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
    await user.click(await screen.findByRole('button', { name: /캠핑러버/ }));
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
    await user.click(await screen.findByRole('button', { name: /캠핑러버/ }));
    expect(push).toHaveBeenCalledWith('/bunches/3');
    await waitFor(() => expect(saved).toEqual(['/api/bunches/recent-searches/3']));
  });

  it('지우기 버튼은 검색어를 비우고 최근 검색으로 돌아가며 검색창 초점을 유지한다', async () => {
    const { user } = renderSearch('산책');
    await screen.findByRole('button', { name: /산책클럽/ });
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
    expect(await screen.findByRole('button', { name: /캠핑러버/ })).toBeInTheDocument();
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
