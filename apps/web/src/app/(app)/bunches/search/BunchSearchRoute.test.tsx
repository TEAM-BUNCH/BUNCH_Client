import type * as DesignSystem from '@app/design-system';
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFollowBunchMutation } from '@/features/bunch-home/queries/otherBunch';
import { mockDb } from '@/mocks/db';
import { MOCK_BUNCH_ID } from '@/mocks/db/seed';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { BunchSearchRoute } from './BunchSearchRoute';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, back: vi.fn(), replace: vi.fn() }),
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

  it('그사이 차단 관계가 됐으면 되돌리고 오류 토스트 뒤 그 번치 프로필로 간다', async () => {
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
    expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요');
    expect(screen.getByRole('button', { name: '캠핑러버 팔로우' })).toBeInTheDocument();
    expect(myFollowOf(3)).toBeUndefined();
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
