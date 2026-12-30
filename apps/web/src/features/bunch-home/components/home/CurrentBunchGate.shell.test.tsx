import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as BridgeClient from '@/shared/bridge/client';
import { mockDb } from '@/mocks/db';
import { createSeedFor, MOCK_BUNCH_ID } from '@/mocks/db/seed';
import { fail } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { noAvailableBunch } from '../../lib/noAvailableBunch';
import { CurrentBunchGate } from './CurrentBunchGate';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

// iOS 앱의 피드 탭 WebView: 화면 전체는 쉘이 움직이고, 새 번치는 번치 탭 WebView가 그림
const calls = vi.hoisted((): string[] => []);
vi.mock('@/shared/bridge/client', async (importOriginal) => ({
  ...(await importOriginal<typeof BridgeClient>()),
  hasNativeMethod: () => true,
  nativeShellTab: () => 'feed',
  appBridge: {
    beginScreenSwitch: () => {
      calls.push('덮기');
      return Promise.resolve(true);
    },
    finishScreenSwitch: () => {
      calls.push('움직이기');
      return Promise.resolve();
    },
    cancelScreenSwitch: () => {
      calls.push('치우기');
      return Promise.resolve();
    },
  },
  replaceTabPath: (
    path: string,
    _replace: unknown,
    { onTabSelected }: { onTabSelected?: () => void } = {},
  ) => {
    calls.push(`탭 이동 ${path}`);
    onTabSelected?.();
    // 쉘이 탭을 바꿔 이 WebView가 가려짐
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  },
}));

const NOTICE = { name: '번치 이용이 제한되었어요' };
const confirmNotice = async () => {
  mockDb.update((state) => ({
    ...state,
    bunches: state.bunches.map((bunch) =>
      bunch.id === MOCK_BUNCH_ID ? { ...bunch, suspension: { permanent: true } } : bunch,
    ),
  }));
  render(
    <CurrentBunchGate>
      <p>탭 내용</p>
    </CurrentBunchGate>,
    { wrapper: createQueryWrapper(createTestQueryClient()) },
  );
  const notice = await screen.findByRole('alertdialog', NOTICE);
  await userEvent.click(within(notice).getByRole('button', { name: '확인' }));
};

describe('CurrentBunchGate(iOS 앱의 번치 탭 밖)', () => {
  beforeEach(() => {
    calls.length = 0;
    noAvailableBunch.setConfirmed(null);
    window.history.replaceState(null, '', '/feed');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('「확인」하면 화면을 덮은 채 번치 탭으로 옮긴 뒤 한 번만 움직인다', async () => {
    await confirmNotice();

    await waitFor(() => expect(calls).toContain('움직이기'));
    // 지금 번치가 바뀐 뒤의 프레임에서 한 번 더 움직이지 않음
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    expect(calls).toEqual(['덮기', '탭 이동 /bunch', '움직이기']);
  });

  it('전환에 실패하면 덮은 화면을 치우고 안내를 다시 띄운다', async () => {
    server.use(http.put('/api/bunches/:id/last-used', () => fail(500, 'COMMON_500')));
    await confirmNotice();

    await waitFor(() => expect(calls).toEqual(['덮기', '치우기']));
    expect(await screen.findByRole('alertdialog', NOTICE)).toBeInTheDocument();
  });

  it('탭 밖 화면(번치 검색)은 가려진 동안 옮기지 않고, 다시 보이면 번치 탭으로 간다', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    mockDb.update(() => createSeedFor('all-bunches-suspended'));
    noAvailableBunch.setConfirmed(String(MOCK_BUNCH_ID));
    const client = createTestQueryClient();
    render(
      <CurrentBunchGate outsideTabs>
        <p>검색</p>
      </CurrentBunchGate>,
      { wrapper: createQueryWrapper(client) },
    );
    await waitFor(() => expect(client.getQueryData(sharedKeys.myBunches())).toBeDefined());
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(calls).toEqual([]);

    visibility.mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    });
    await waitFor(() => expect(calls).toEqual(['탭 이동 /bunch']));
    expect(screen.getByText('검색')).toBeInTheDocument();
  });
});
