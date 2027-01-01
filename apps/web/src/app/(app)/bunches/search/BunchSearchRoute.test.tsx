import type * as DesignSystem from '@app/design-system';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noAvailableBunch } from '@/features/bunch-home/lib/noAvailableBunch';
import { useFollowBunchMutation } from '@/features/bunch-home/queries/otherBunch';
import { mockDb } from '@/mocks/db';
import { createSeedFor, MOCK_BUNCH_ID } from '@/mocks/db/seed';
import { fail } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { BunchSearchRoute } from './BunchSearchRoute';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, back: vi.fn(), replace }),
}));
type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

// 내 번치(여행쥬아)가 캠핑러버(3, 공개)·책방산책(4, 비공개)을 팔로우한 관계
const myFollowOf = (targetId: number) =>
  mockDb
    .get()
    .follows.find(
      (follow) => follow.followerBunchId === MOCK_BUNCH_ID && follow.targetBunchId === targetId,
    );

const renderRoute = (initialQuery: string, client = createTestQueryClient()) => {
  client.setQueryData(sharedKeys.me(), { memberId: '5', bunch: { id: '1', name: '여행쥬아' } });
  const view = render(<BunchSearchRoute initialQuery={initialQuery} />, {
    wrapper: createQueryWrapper(client),
  });
  return Object.assign(userEvent.setup(), { unmount: view.unmount });
};

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  push.mockClear();
  replace.mockClear();
  toast.mockClear();
  return () => server.events.removeAllListeners();
});

// 팔로우 요청은 route가 번치 쪽 기능(useFollowBunchMutation)으로 조합: 실제 요청·캐시·실패 안내까지 가짜 서버로 확인
describe('BunchSearchRoute 팔로우(가짜 서버)', () => {
  it('공개 번치를 팔로우하고, 시트에서 팔로우를 취소한다', async () => {
    const user = renderRoute('캠핑');
    await user.click(await screen.findByRole('button', { name: '캠핑러버 팔로우' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('캠핑러버 번치를 팔로우했어요.'));
    expect(myFollowOf(3)?.status).toBe('FOLLOWING');

    await user.click(screen.getByRole('button', { name: '캠핑러버 팔로잉, 누르면 팔로우 취소' }));
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: '팔로우 취소' }));
    await waitFor(() =>
      expect(toast).toHaveBeenLastCalledWith('캠핑러버 번치 팔로우를 취소했어요.'),
    );
    expect(myFollowOf(3)).toBeUndefined();
    expect(screen.getByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
  });

  it('비공개 번치는 요청하고, 시트에서 요청을 취소한다', async () => {
    const user = renderRoute('책방');
    await user.click(await screen.findByRole('button', { name: '책방산책 팔로우' }));
    await waitFor(() => expect(myFollowOf(4)?.status).toBe('REQUESTED'));
    expect(toast).not.toHaveBeenCalled();

    await user.click(
      await screen.findByRole('button', { name: '책방산책 요청됨, 누르면 요청 취소' }),
    );
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: '팔로우 요청 취소' }));
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith('팔로우 요청을 취소했어요.'));
    expect(myFollowOf(4)).toBeUndefined();
  });

  it('그사이 차단 관계가 됐으면 오류 토스트 없이 그 번치의 접근 제한 화면으로 보낸다', async () => {
    const user = renderRoute('캠핑');
    const button = await screen.findByRole('button', { name: '캠핑러버 팔로우' });
    // 결과를 받은 뒤 상대가 나를 차단
    mockDb.update((state) => ({
      ...state,
      blocks: [
        ...state.blocks,
        {
          id: 99,
          blockerBunchId: 3,
          targetBunchId: MOCK_BUNCH_ID,
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
    }));
    await user.click(button);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunches/3'));
    expect(toast).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    expect(myFollowOf(3)).toBeUndefined();
  });

  it('그사이 삭제된 번치면 옮기지 않고 되돌린 뒤 오류 토스트를 띄운다', async () => {
    const user = renderRoute('캠핑');
    const button = await screen.findByRole('button', { name: '캠핑러버 팔로우' });
    server.use(
      http.put('/api/bunches/:viewerId/following/:targetId', () => fail(404, 'BUNCH_014')),
    );
    await user.click(button);
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
    );
    expect(push).not.toHaveBeenCalled();
  });

  it('번치 프로필에서 팔로우하고 돌아오면 받아 둔 결과를 다시 받아 버튼 상태를 맞춘다', async () => {
    const client = createTestQueryClient();
    const first = renderRoute('캠핑', client);
    await screen.findByRole('button', { name: '캠핑러버 팔로우' });
    // 결과 줄을 눌러 프로필로 간 것처럼 검색 화면을 떠나고, 프로필 화면이 같은 요청으로 팔로우
    first.unmount();
    const { result } = renderHook(() => useFollowBunchMutation('1'), {
      wrapper: createQueryWrapper(client),
    });
    await act(() => result.current.mutateAsync({ targetId: '3', change: { kind: 'follow' } }));
    // 돌아오면 받아 둔 결과를 먼저 보이고(검색어·스크롤 유지), 뒤에서 다시 받아 서버 상태로 맞춤
    renderRoute('캠핑', client);
    expect(
      await screen.findByRole('button', { name: '캠핑러버 팔로잉, 누르면 팔로우 취소' }),
    ).toBeInTheDocument();
  });
});

describe('BunchSearchRoute 지금 번치의 이용 제한(5.2.6)', () => {
  const NOTICE = { name: '번치 이용이 제한되었어요' };
  const suspend = (suspended: boolean) =>
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map(({ suspension, ...bunch }) => ({
        ...bunch,
        ...(bunch.id === MOCK_BUNCH_ID
          ? suspended && { suspension: { permanent: true } }
          : suspension && { suspension }),
      })),
    }));
  const search = async (user: ReturnType<typeof renderRoute>, query: string) =>
    user.type(screen.getByRole('searchbox', { name: '번치 이름 검색' }), `${query}{Enter}`);

  beforeEach(() => noAvailableBunch.setConfirmed(null));
  afterEach(() => act(() => noAvailableBunch.setConfirmed(null)));

  it('검색이 거절되면 연결 오류 대신 안내하고, 「확인」이면 이용할 수 있는 번치의 번치 탭으로 간다', async () => {
    const user = renderRoute('');
    await screen.findByRole('region', { name: '최근 검색' });
    suspend(true);
    await search(user, '캠핑');

    const notice = await screen.findByRole('alertdialog', NOTICE);
    expect(screen.queryByText('연결이 끊겼어요. 다시 시도해주세요.')).toBeNull();
    expect(screen.queryByText('검색하지 못했어요.')).toBeNull();
    await user.click(within(notice).getByRole('button', { name: '확인' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/bunch'));
    expect(replace).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('안내에서 번치를 나간 뒤 남은 번치가 모두 제한이어도 번치 탭으로 한 번만 간다', async () => {
    mockDb.update(() => createSeedFor('all-bunches-suspended'));
    const user = renderRoute('캠핑');
    const notice = await screen.findByRole('alertdialog', NOTICE);
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    const leave = await screen.findByRole('alertdialog', { name: '여행쥬아 번치를 나갈까요?' });
    await user.click(within(leave).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/bunch'));
    // 나간 뒤의 렌더에서 한 번 더 옮기지 않음
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it('소속 번치가 모두 제한이면 「확인」 뒤 이용할 수 있는 번치 없음 화면이 있는 번치 탭으로 간다', async () => {
    mockDb.update(() => createSeedFor('all-bunches-suspended'));
    const user = renderRoute('캠핑');
    const notice = await screen.findByRole('alertdialog', NOTICE);
    expect(replace).not.toHaveBeenCalled();
    await user.click(within(notice).getByRole('button', { name: '확인' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/bunch'));
    expect(replace).toHaveBeenCalledTimes(1);
    // 탭 막대가 없는 화면이라 여기에는 그리지 않음
    expect(screen.queryByRole('heading', { name: '이용할 수 있는 번치가 없어요' })).toBeNull();
  });

  it('제한 여부를 확인하지 못해 안내 창이 없으면 화면에서 다시 시도할 수 있다', async () => {
    server.use(http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')));
    suspend(true);
    const user = renderRoute('캠핑');
    const retry = await screen.findByRole('button', { name: '재시도' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // 안내 창이 없을 때는 상태 영역이 알림
    expect(screen.getAllByRole('status').some((status) => status.textContent === NOTICE.name)).toBe(
      true,
    );
    expect(screen.queryByText('연결이 끊겼어요. 다시 시도해주세요.')).toBeNull();

    suspend(false);
    await user.click(retry);
    expect(screen.getByRole('heading', { level: 1, name: '번치 검색' })).toHaveFocus();
    expect(await screen.findByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    // 함께 거절됐던 최근 검색도 다시 받음
    await user.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(await screen.findByRole('region', { name: '최근 검색' })).toBeInTheDocument();
  });

  it('검색어 없이 들어와 제한 여부를 확인하지 못해도 안내하고, 재시도하면 최근 검색·추천이 나온다', async () => {
    server.use(http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')));
    suspend(true);
    const user = renderRoute('');
    const retry = await screen.findByRole('button', { name: '재시도' });
    expect(screen.getByText(NOTICE.name, { selector: 'p:not(.sr-only)' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();

    suspend(false);
    const paths: string[] = [];
    server.events.on('request:start', ({ request }) => paths.push(new URL(request.url).pathname));
    await user.click(retry);
    expect(screen.getByRole('heading', { level: 1, name: '번치 검색' })).toHaveFocus();
    expect(await screen.findByRole('region', { name: '최근 검색' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: '추천 번치' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '재시도' })).toBeNull();
    expect(paths).not.toContain('/api/bunches/search');
  });

  it('검색어가 없을 때 추천만 제한으로 거절돼도 안내한다', async () => {
    server.use(
      http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')),
      http.get('/api/bunches/recommendations', () => fail(403, 'BUNCH_012')),
    );
    renderRoute('');
    expect(await screen.findByRole('button', { name: '재시도' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '최근 검색' })).toBeNull();
  });

  // 받아 둔 결과가 있는 채로 다시 받기(프로필에서 팔로우하고 돌아온 때와 같음)
  const refetchResults = async (client: ReturnType<typeof createTestQueryClient>) =>
    act(() => client.invalidateQueries({ queryKey: sharedKeys.bunchSearchResults('1') }));

  it('받아 둔 결과가 있어도 다시 받기가 제한으로 거절되면 안내하고, 재시도하면 결과로 돌아온다', async () => {
    const client = createTestQueryClient();
    const user = renderRoute('캠핑', client);
    await screen.findByRole('button', { name: '캠핑러버 팔로우' });
    server.use(http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')));
    suspend(true);
    await refetchResults(client);
    const retry = await screen.findByRole('button', { name: '재시도' });
    expect(screen.queryByRole('button', { name: '캠핑러버 팔로우' })).toBeNull();

    suspend(false);
    await user.click(retry);
    expect(await screen.findByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '재시도' })).toBeNull();
  });

  it('제한이 아닌 다시 받기 실패는 받아 둔 결과를 그대로 둔다', async () => {
    const client = createTestQueryClient();
    renderRoute('캠핑', client);
    await screen.findByRole('button', { name: '캠핑러버 팔로우' });
    server.use(http.get('/api/bunches/search', () => fail(400, 'COMMON_001')));
    await refetchResults(client);
    const [entry] = client
      .getQueryCache()
      .findAll({ queryKey: sharedKeys.bunchSearchResults('1') });
    expect(entry?.state.status).toBe('error');
    expect(screen.getByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '재시도' })).toBeNull();
  });
});
