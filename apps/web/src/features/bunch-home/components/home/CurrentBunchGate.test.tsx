import type * as DesignSystem from '@app/design-system';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockDbState } from '@/mocks/db/types';
import { mockDb } from '@/mocks/db';
import {
  createSeedFor,
  MOCK_BUNCH_ID,
  MOCK_MY_MEMBER_ID,
  MOCK_SECOND_BUNCH_ID,
  MOCK_SUSPENDED_BUNCH_IDS,
} from '@/mocks/db/seed';
import { fail } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { bffApi } from '@/shared/api/client/bffApi';
import { getMyBunches } from '@/shared/api/myBunches';
import { getMyProfile } from '@/shared/api/myProfile';
import { openExternal } from '@/shared/lib/navigation/openExternal';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type * as SwitchMotion from '../../hooks/useBunchSwitchMotion';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { noAvailableBunch } from '../../lib/noAvailableBunch';
import { BunchHome } from './BunchHome';
import { CurrentBunchGate } from './CurrentBunchGate';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));

const toastAfterNavigation = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/navigation/toastAfterNavigation', () => ({ toastAfterNavigation }));

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));
vi.mock('@/shared/lib/lottieLight', () => ({ LottieLight: () => <span data-testid="lottie" /> }));
vi.mock('@/shared/lib/navigation/openExternal', () => ({ openExternal: vi.fn(() => true) }));

// 쉘이 화면을 덮기까지 기다리는 시간을 흉내 냄(없으면 원래 모션)
const cover = vi.hoisted(() => ({
  wait: undefined as Promise<void> | undefined,
  begin: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock('../../hooks/useBunchSwitchMotion', async (importOriginal) => {
  const original = await importOriginal<typeof SwitchMotion>();
  return {
    ...original,
    useBunchSwitchMotion: (...args: Parameters<typeof original.useBunchSwitchMotion>) => {
      const motion = original.useBunchSwitchMotion(...args);
      return cover.wait ? { begin: cover.begin, cancel: cover.cancel } : motion;
    },
  };
});

const NOTICE = { name: '번치 이용이 제한되었어요' };
const NO_AVAILABLE = { name: '이용할 수 있는 번치가 없어요' };
const FAILURE = '일시적인 오류가 발생했어요. 다시 시도해 주세요';
const CONFIRMED_KEY = 'bunch-query-cache:no-available-bunch-confirmed';
// 가짜 서버는 지난 제한을 풀린 것으로 봐 먼 미래로 둠
const ENDS_AT = '2099-12-30T14:59:59Z';

const suspend = (ids: readonly number[], suspension: { endsAt?: string; permanent: boolean }) =>
  mockDb.update((state) => ({
    ...state,
    bunches: state.bunches.map((bunch) =>
      ids.includes(bunch.id) ? { ...bunch, suspension } : bunch,
    ),
  }));
const lift = (bunchId: number) =>
  mockDb.update((state) => ({
    ...state,
    bunches: state.bunches.map(({ suspension, ...bunch }) =>
      bunch.id === bunchId || !suspension ? bunch : { ...bunch, suspension },
    ),
  }));
const setMemberships = (
  change: (_items: MockDbState['memberships']) => MockDbState['memberships'],
) => mockDb.update((state) => ({ ...state, memberships: change(state.memberships) }));
const suspendAll = () => mockDb.update(() => createSeedFor('all-bunches-suspended'));
const isMember = (bunchId: number) =>
  mockDb.get().memberships.some((m) => m.bunchId === bunchId && m.memberId === MOCK_MY_MEMBER_ID);

const renderTab = (client = createTestQueryClient()) => ({
  client,
  ...render(
    <CurrentBunchGate>
      <p>탭 내용</p>
    </CurrentBunchGate>,
    { wrapper: createQueryWrapper(client) },
  ),
});
const settled = (client: ReturnType<typeof createTestQueryClient>) =>
  waitFor(() => expect(client.isFetching()).toBe(0));
const press = async (name: string, dialog = NOTICE) => {
  const user = userEvent.setup();
  await user.click(
    within(await screen.findByRole('alertdialog', dialog)).getByRole('button', { name }),
  );
};
const setVisibility = (state: 'visible' | 'hidden') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  cover.wait = undefined;
  noAvailableBunch.setConfirmed(null);
  window.history.replaceState(null, '', '/feed');
});
afterEach(() => {
  // 탭 WebView인 채로 비워야 저장 실패 상태가 다음 테스트로 넘어가지 않음
  act(() => noAvailableBunch.setConfirmed(null));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('CurrentBunchGate 지금 번치의 이용 제한(기능명세 5.2.6)', () => {
  it('지금 번치가 제한되지 않았으면 다른 소속 번치가 제한됐어도 안내하지 않는다', async () => {
    const { client } = renderTab();
    await settled(client);

    expect(screen.getByText('탭 내용')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('기간제는 종료일, 영구는 더 이상 이용할 수 없음을 안내한다', async () => {
    suspend([MOCK_BUNCH_ID], { endsAt: ENDS_AT, permanent: false });
    const { unmount } = renderTab();
    expect(await screen.findByRole('alertdialog', NOTICE)).toHaveTextContent(
      '여행쥬아 번치는 운영정책 위반으로 2099년 12월 30일까지 이용할 수 없어요.',
    );
    unmount();

    suspend([MOCK_BUNCH_ID], { permanent: true });
    renderTab();
    expect(await screen.findByRole('alertdialog', NOTICE)).toHaveTextContent(
      '여행쥬아 번치는 운영정책 위반으로 더 이상 이용할 수 없어요.',
    );
  });

  it('쓰는 중 요청이 403 BUNCH_012로 거절되면 목록을 다시 받아 안내한다', async () => {
    const { client } = renderTab();
    await settled(client);
    suspend([MOCK_BUNCH_ID], { permanent: true });

    await act(async () => {
      await bffApi
        .get(`bunches/${MOCK_BUNCH_ID}/photos`, { throwHttpErrors: true })
        .catch(() => {});
    });

    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
  });

  it('저장해 둔 옛 목록이 제한이어도 다시 받은 목록에서 풀렸으면 안내하지 않는다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.myBunches(), await getMyBunches(), {
      updatedAt: Date.now() - 1000,
    });
    lift(MOCK_BUNCH_ID);
    renderTab(client);
    await settled(client);

    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('「확인」이면 이용할 수 있는 최근 번치로 전환하고 번치 탭으로 가며 알린다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    renderTab();
    await press('확인');

    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.home));
    expect(toastAfterNavigation).toHaveBeenCalledWith('퇴근런클럽 번치로 전환했어요.');
    expect((await getMyBunches()).defaultBunchId).toBe(MOCK_SECOND_BUNCH_ID);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('번치 탭에서 「확인」하면 이동 없이 그 자리에서 전환한다', async () => {
    window.history.replaceState(null, '', '/bunch');
    suspend([MOCK_BUNCH_ID], { permanent: true });
    render(
      <CurrentBunchGate>
        <BunchHome />
      </CurrentBunchGate>,
      { wrapper: createQueryWrapper(createTestQueryClient()) },
    );
    // 안내 뒤로 제한된 번치 홈이 보임(작성 중 목록만 거절됨)
    await screen.findByRole('alertdialog', NOTICE);
    expect(
      await screen.findByRole('heading', { level: 1, name: /여행쥬아/, hidden: true }),
    ).toBeInTheDocument();
    await press('확인');

    expect(await screen.findByRole('heading', { level: 1, name: /퇴근런클럽/ })).toBeTruthy();
    await waitFor(() => expect(toast).toHaveBeenCalledWith('퇴근런클럽 번치로 전환했어요.'));
    expect(replace).not.toHaveBeenCalled();
  });

  it('번치 탭에서 「확인」하면 보던 화면을 밀어내며 새 번치가 한 번 들어온다', async () => {
    const animate = vi.fn((_keyframes: Keyframe[]) => ({
      finished: Promise.resolve(),
      cancel: vi.fn(),
    }));
    // 테스트 DOM에는 Web Animations가 없음
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
    try {
      window.history.replaceState(null, '', '/bunch');
      suspend([MOCK_BUNCH_ID], { permanent: true });
      render(
        <CurrentBunchGate>
          <BunchHome />
        </CurrentBunchGate>,
        { wrapper: createQueryWrapper(createTestQueryClient()) },
      );
      await screen.findByRole('heading', { level: 1, name: /여행쥬아/, hidden: true });
      await press('확인');

      await waitFor(() => expect(toast).toHaveBeenCalledWith('퇴근런클럽 번치로 전환했어요.'));
      const starts = animate.mock.calls.map(([keyframes]) => keyframes[0]?.transform);
      expect(starts.filter((start) => start === 'translateX(100%) scale(0.92)')).toHaveLength(1);
      expect(document.querySelector('[data-bunch-switch-snapshot]')).toBeNull();
    } finally {
      Reflect.deleteProperty(Element.prototype, 'animate');
    }
  });

  it('화면을 덮는 사이 제한이 풀리면 전환하지 않고 덮개를 치운다', async () => {
    let covered = () => {};
    cover.wait = new Promise<void>((resolve) => {
      covered = resolve;
    });
    cover.begin.mockReturnValue(cover.wait);
    window.history.replaceState(null, '', '/bunch');
    suspend([MOCK_BUNCH_ID], { permanent: true });
    const { client } = renderTab();
    await press('확인');
    await waitFor(() => expect(cover.begin).toHaveBeenCalled());
    lift(MOCK_BUNCH_ID);
    await act(() => client.invalidateQueries({ queryKey: sharedKeys.myBunches() }));
    // 다시 받은 목록이 화면에 반영된 뒤 덮기가 끝남
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    await act(() => {
      covered();
      return Promise.resolve();
    });

    expect(cover.cancel).toHaveBeenCalledTimes(1);
    await settled(client);
    expect((await getMyBunches()).defaultBunchId).toBe(MOCK_BUNCH_ID);
  });

  it('브라우저의 다른 탭에서는 화면을 붙잡지 않고 번치 탭으로 간다', async () => {
    cover.wait = Promise.resolve();
    cover.begin.mockReturnValue(cover.wait);
    suspend([MOCK_BUNCH_ID], { permanent: true });
    renderTab();
    await press('확인');

    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.home));
    expect(cover.begin).not.toHaveBeenCalled();
  });

  it('전환에 실패하면 공통 실패 토스트를 띄우고 안내를 다시 띄운다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    server.use(http.put('/api/bunches/:id/last-used', () => fail(500, 'COMMON_500')));
    renderTab();
    await press('확인');

    await waitFor(() => expect(toast).toHaveBeenCalledWith(FAILURE));
    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('안내가 떠 있는 사이 제한이 풀리면 안내를 닫고 전환하지 않는다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    const { client } = renderTab();
    await screen.findByRole('alertdialog', NOTICE);
    lift(MOCK_BUNCH_ID);
    await act(() => client.invalidateQueries({ queryKey: sharedKeys.myBunches() }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect((await getMyBunches()).defaultBunchId).toBe(MOCK_BUNCH_ID);
  });

  it('가려진 화면에서는 안내하지 않고, 보이게 되면 안내한다', async () => {
    setVisibility('hidden');
    suspend([MOCK_BUNCH_ID], { permanent: true });
    const { client } = renderTab();
    await settled(client);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    setVisibility('visible');
    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
  });

  it('다른 탭에서 전환한 뒤 돌아왔을 때 내 정보가 목록보다 늦게 와도 옛 번치를 안내하지 않는다', async () => {
    const { client } = renderTab();
    await settled(client);
    setVisibility('hidden');
    suspend([MOCK_BUNCH_ID], { permanent: true });
    setMemberships((items) =>
      items.map((item) =>
        item.bunchId === MOCK_SECOND_BUNCH_ID && item.memberId === MOCK_MY_MEMBER_ID
          ? { ...item, lastUsedAt: '2027-01-01T00:00:00.000Z' }
          : item,
      ),
    );
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(
      http.get('/api/members/me', async () => {
        await gate;
      }),
    );
    act(() => void client.invalidateQueries({ queryKey: sharedKeys.me() }));
    setVisibility('visible');
    await waitFor(() =>
      expect(client.getQueryState(sharedKeys.myBunches())?.fetchStatus).toBe('idle'),
    );
    await act(async () => {});
    expect(screen.queryByRole('alertdialog')).toBeNull();

    act(() => release());
    await settled(client);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('「문의하기」는 문의 창을 띄우고, 닫으면 안내를 다시 띄운다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    renderTab();
    await press('문의하기');
    await press('열기', { name: "'카카오톡'에서 열기" });

    expect(openExternal).toHaveBeenCalled();
    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
  });
});

describe('CurrentBunchGate 번치 나가기(기능명세 5.2.6)', () => {
  const LEAVE = { name: '여행쥬아 번치를 나갈까요?' };

  it('「취소」하면 안내를 다시 띄우고, 나가면 이용할 수 있는 최근 번치의 번치 탭으로 간다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    renderTab();
    await press('번치 나가기');
    await press('취소', LEAVE);
    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
    expect(isMember(MOCK_BUNCH_ID)).toBe(true);

    await press('번치 나가기');
    await press('나가기', LEAVE);

    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.home));
    expect(toastAfterNavigation).toHaveBeenCalledWith('여행쥬아 번치를 나왔어요.');
    expect(isMember(MOCK_BUNCH_ID)).toBe(false);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('나가기에 실패하면 공통 실패 토스트를 띄우고 안내를 다시 띄운다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    server.use(http.post('/api/bunches/:bunchId/leave', () => fail(500, 'COMMON_500')));
    renderTab();
    await press('번치 나가기');
    await press('나가기', LEAVE);

    await waitFor(() => expect(toast).toHaveBeenCalledWith(FAILURE));
    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
  });

  it('나간 뒤 남은 번치가 모두 제한이면 안내 없이 이용할 수 있는 번치 없음 화면이다', async () => {
    suspendAll();
    renderTab();
    await press('번치 나가기');
    await press('나가기', LEAVE);

    const heading = await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    expect(isMember(MOCK_BUNCH_ID)).toBe(false);
    // 처리 중 덮개가 초점을 놓은 뒤 제목으로
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('나가는 사이 다음 번치도 제한되면 옛 목록으로 되돌리지 않고 안내 없이 이용할 수 있는 번치 없음 화면이다', async () => {
    suspend([MOCK_BUNCH_ID], { permanent: true });
    const { client } = renderTab();
    await press('번치 나가기');
    await screen.findByRole('alertdialog', LEAVE);
    suspend([MOCK_SECOND_BUNCH_ID], { permanent: true });
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(http.get('/api/members/me/bunches', () => delay(80)));
    await press('나가기', LEAVE);

    expect(await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
    await settled(client);
    // 떠난 번치가 아니라 서버가 다시 고른 번치
    expect(noAvailableBunch.confirmedBunchId()).toBe(String((await getMyBunches()).defaultBunchId));
    expect(noAvailableBunch.confirmedBunchId()).not.toBe(String(MOCK_BUNCH_ID));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('메인 관리자는 새 관리자 지정, 혼자면 삭제 안내로 간다', async () => {
    const onlyMine = (bunchId: number) =>
      setMemberships((items) =>
        items.filter((item) => item.memberId !== MOCK_MY_MEMBER_ID || item.bunchId === bunchId),
      );
    const seed = mockDb.get();
    onlyMine(MOCK_SUSPENDED_BUNCH_IDS.owner);
    const { unmount } = renderTab();
    await press('번치 나가기');
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        BUNCH_HOME_PATHS.leaveOf(String(MOCK_SUSPENDED_BUNCH_IDS.owner)),
      ),
    );
    unmount();

    mockDb.update(() => seed);
    onlyMine(MOCK_SUSPENDED_BUNCH_IDS.alone);
    renderTab();
    await press('번치 나가기');
    await press('삭제하기', { name: '혼자 있는 번치는 나갈 수 없어요' });
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        BUNCH_HOME_PATHS.deleteOf(String(MOCK_SUSPENDED_BUNCH_IDS.alone)),
      ),
    );
  });
});

describe('CurrentBunchGate 이용할 수 있는 번치 없음(기능명세 5.2.7)', () => {
  const user = userEvent.setup();

  it('「확인」하면 탭 내용 대신 화면을 보이고 제목으로 초점을 옮기며, 다른 탭에서는 안내 없이 바로 보인다', async () => {
    suspendAll();
    const { client, unmount } = renderTab();
    await press('확인');

    const heading = await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    expect(screen.queryByText('탭 내용')).toBeNull();
    await waitFor(() => expect(heading).toHaveFocus());
    unmount();

    renderTab(client);
    expect(screen.getByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
    await settled(client);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('확인한 때의 지금 번치 ID를 남긴다', async () => {
    suspendAll();
    renderTab();
    await press('확인');

    await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    expect(noAvailableBunch.confirmedBunchId()).toBe(String(MOCK_BUNCH_ID));
  });

  it('화면을 덮는 사이 제한이 풀리면 확인을 남기지 않고 덮개를 치워 탭 내용을 보인다', async () => {
    let covered = () => {};
    cover.wait = new Promise<void>((resolve) => {
      covered = resolve;
    });
    cover.begin.mockReturnValue(cover.wait);
    suspendAll();
    const { client } = renderTab();
    await press('확인');
    await waitFor(() => expect(cover.begin).toHaveBeenCalled());
    lift(MOCK_BUNCH_ID);
    await act(() => client.invalidateQueries({ queryKey: sharedKeys.myBunches() }));
    // 다시 받은 목록이 화면에 반영된 뒤 덮기가 끝남
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    await act(() => {
      covered();
      return Promise.resolve();
    });

    expect(cover.cancel).toHaveBeenCalledTimes(1);
    expect(noAvailableBunch.confirmedBunchId()).toBeNull();
    expect(screen.getByText('탭 내용')).toBeInTheDocument();
    expect(document.querySelector('[data-screen-overlay]')).toBeNull();
  });

  it('번치를 나가는 동안에도 모달이 열린 것으로 표시하고, 끝나면 푼다', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let leaving = false;
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(
      http.post('/api/bunches/:bunchId/leave', async () => {
        leaving = true;
        await gate;
      }),
    );
    suspendAll();
    renderTab();
    await press('번치 나가기');
    await press('나가기', { name: '여행쥬아 번치를 나갈까요?' });
    await waitFor(() => expect(leaving).toBe(true));
    expect(document.querySelector('[data-screen-overlay]')).not.toBeNull();

    act(() => release());
    await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    await waitFor(() => expect(document.querySelector('[data-screen-overlay]')).toBeNull());
  });

  it('안내부터 화면이 바뀔 때까지 모달이 열린 것으로 표시하고, 바뀌면 푼다', async () => {
    suspendAll();
    renderTab();
    await screen.findByRole('alertdialog', NOTICE);
    const overlayMark = () => document.querySelector('[data-screen-overlay]');
    expect(overlayMark()).not.toBeNull();
    // 표식이 탭 내용보다 먼저 빠지면 그 사이 네이티브 「+」가 다시 뜸
    let releasedEarly = false;
    const observer = new MutationObserver(() => {
      if (!overlayMark() && screen.queryByText('탭 내용')) releasedEarly = true;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    await press('확인');

    await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    await waitFor(() => expect(overlayMark()).toBeNull());
    observer.disconnect();
    expect(releasedEarly).toBe(false);
  });

  it('「확인」하면 보던 화면을 밀어내며 들어오고, 다른 탭에서는 움직임 없이 바로 보인다', async () => {
    const animate = vi.fn((_keyframes: Keyframe[]) => ({
      finished: Promise.resolve(),
      cancel: vi.fn(),
    }));
    // 테스트 DOM에는 Web Animations가 없음
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
    try {
      suspendAll();
      const client = createTestQueryClient();
      const { unmount } = render(
        <CurrentBunchGate>
          <div data-page-shell="">탭 내용</div>
        </CurrentBunchGate>,
        { wrapper: createQueryWrapper(client) },
      );
      await press('확인');
      const heading = await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
      await waitFor(() => expect(heading).toHaveFocus());
      const starts = animate.mock.calls.map(([keyframes]) => keyframes[0]?.transform);
      expect(starts).toContain('translateX(100%) scale(0.92)');
      await waitFor(() =>
        expect(document.querySelector('[data-bunch-switch-snapshot]')).toBeNull(),
      );
      unmount();

      animate.mockClear();
      renderTab(client);
      expect(await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
      expect(animate).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(Element.prototype, 'animate');
    }
  });

  it('버튼은 번치 만들기·초대 참여로 가고, 소속이 10개면 한도를 알린다', async () => {
    suspendAll();
    const { client } = renderTab();
    await press('확인');
    await user.click(await screen.findByRole('button', { name: '새 번치 만들기' }));
    expect(push).toHaveBeenCalledWith(BUNCH_HOME_PATHS.createBunch);
    await user.click(screen.getByRole('button', { name: '초대 링크로 참여하기' }));
    expect(push).toHaveBeenCalledWith(BUNCH_HOME_PATHS.joinBunch);

    push.mockClear();
    act(() => {
      client.setQueryData<{ activeCount: number }>(
        sharedKeys.myBunches(),
        (data) => data && { ...data, activeCount: 10 },
      );
    });
    await user.click(screen.getByRole('button', { name: '새 번치 만들기' }));
    expect(toast).toHaveBeenCalledWith('참여할 수 있는 번치는 최대 10개예요.');
    expect(push).not.toHaveBeenCalled();
  });

  it('제한이 풀린 번치가 생기면 다시 들어올 때 안내 없이 그 번치로 전환한다', async () => {
    suspendAll();
    const { client, unmount } = renderTab();
    await press('확인');
    await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    unmount();

    lift(MOCK_SECOND_BUNCH_ID);
    renderTab(client);
    await waitFor(() => expect(toast).toHaveBeenCalledWith('퇴근런클럽 번치로 전환했어요.'));
    expect(await screen.findByText('탭 내용')).toBeInTheDocument();
    expect((await getMyBunches()).defaultBunchId).toBe(MOCK_SECOND_BUNCH_ID);
    // 이용할 수 있는 번치를 쓰다 다시 모두 제한되면 안내부터
    await waitFor(() => expect(noAvailableBunch.confirmedBunchId()).toBeNull());
  });

  it('요청이 거절됐는데 목록을 받지 못하면 화면 대신 공통 실패 토스트를 띄운다', async () => {
    server.use(http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')));
    const { client } = renderTab();
    await settled(client);
    expect(toast).not.toHaveBeenCalled();
    suspend([MOCK_BUNCH_ID], { permanent: true });
    await act(async () => {
      await bffApi.get(`bunches/${MOCK_BUNCH_ID}/photos`).catch(() => {});
    });

    await waitFor(() => expect(toast).toHaveBeenCalledWith(FAILURE));
    expect(screen.getByText('탭 내용')).toBeInTheDocument();
  });

  it('속한 번치가 없으면 탭 내용(각 탭의 번치 없음 화면)을 그대로 둔다', async () => {
    setMemberships((items) => items.filter(({ memberId }) => memberId !== MOCK_MY_MEMBER_ID));
    const { client } = renderTab();
    await settled(client);

    expect(screen.getByText('탭 내용')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('지난 조회가 실패한 채 다시 들어와도 새 결과가 오기 전에는 실패를 알리지 않는다', async () => {
    suspendAll();
    const { client, unmount } = renderTab();
    await press('확인');
    await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE });
    server.use(http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')));
    await act(() => client.invalidateQueries({ queryKey: sharedKeys.myBunches() }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(FAILURE));
    unmount();
    server.resetHandlers();
    toast.mockClear();

    renderTab(client);
    await settled(client);
    expect(toast).not.toHaveBeenCalled();
  });

  it('iOS 앱에서 확인을 저장하지 못해도 화면을 바꾸고 안내를 다시 띄우지 않는다', async () => {
    sessionStorage.setItem('bunch-shell-tab', 'feed');
    suspendAll();
    const setItem = vi.fn(() => {
      throw new Error('QuotaExceededError');
    });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem, removeItem: () => {} });
    const { client } = renderTab();
    await press('확인');

    expect(await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
    expect(setItem).toHaveBeenCalledWith(CONFIRMED_KEY, String(MOCK_BUNCH_ID));
    await act(() => client.invalidateQueries({ queryKey: sharedKeys.myBunches() }));
    await settled(client);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('iOS 앱에서 가려져 있던 탭은 옛 목록으로 다른 탭의 확인을 지우지 않고 바로 화면을 바꾼다', async () => {
    sessionStorage.setItem('bunch-shell-tab', 'feed');
    const { client } = renderTab();
    await settled(client);
    setVisibility('hidden');
    suspendAll();
    localStorage.setItem(CONFIRMED_KEY, String(MOCK_BUNCH_ID));

    setVisibility('visible');
    expect(await screen.findByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
    await settled(client);
    expect(localStorage.getItem(CONFIRMED_KEY)).toBe(String(MOCK_BUNCH_ID));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('iOS 앱에서 처음 연 탭은 다른 탭이 확인한 번치면 목록을 기다리지 않고 탭 내용 대신 화면을 보인다', async () => {
    sessionStorage.setItem('bunch-shell-tab', 'feed');
    suspendAll();
    localStorage.setItem(CONFIRMED_KEY, String(MOCK_BUNCH_ID));
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), await getMyProfile());
    server.use(http.get('/api/members/me/bunches', () => delay(80)));
    renderTab(client);

    expect(client.getQueryData(sharedKeys.myBunches())).toBeUndefined();
    expect(screen.getByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
    expect(screen.queryByText('탭 내용')).toBeNull();
    await settled(client);
    expect(screen.getByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
  });

  it('다른 탭이 확인한 번치라도 목록을 받지 못하면 탭 내용을 보이고 실패를 알린다', async () => {
    sessionStorage.setItem('bunch-shell-tab', 'feed');
    suspendAll();
    localStorage.setItem(CONFIRMED_KEY, String(MOCK_BUNCH_ID));
    server.use(http.get('/api/members/me/bunches', () => fail(400, 'COMMON_001')));
    renderTab();

    await waitFor(() => expect(toast).toHaveBeenCalledWith(FAILURE));
    expect(screen.getByText('탭 내용')).toBeInTheDocument();
  });

  it('확인한 뒤 지금 번치가 바뀌었으면 목록을 기다리는 동안 탭 내용을 보인다', async () => {
    sessionStorage.setItem('bunch-shell-tab', 'feed');
    localStorage.setItem(CONFIRMED_KEY, String(MOCK_SECOND_BUNCH_ID));
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), await getMyProfile());
    renderTab(client);

    expect(screen.getByText('탭 내용')).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(CONFIRMED_KEY)).toBeNull());
  });

  it('iOS 앱의 다른 탭 WebView가 확인하면 이 탭의 안내도 닫고 화면을 바꾼다', async () => {
    sessionStorage.setItem('bunch-shell-tab', 'feed');
    suspendAll();
    renderTab();
    await screen.findByRole('alertdialog', NOTICE);
    act(() => {
      localStorage.setItem(CONFIRMED_KEY, String(MOCK_BUNCH_ID));
      window.dispatchEvent(new Event('storage'));
    });

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('heading', { level: 1, ...NO_AVAILABLE })).toBeInTheDocument();
  });
});
