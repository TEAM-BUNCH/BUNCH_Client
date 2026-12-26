import type * as DesignSystem from '@app/design-system';
import { act, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '@/mocks/db';
import { MOCK_SECOND_BUNCH_ID, MOCK_SUSPENDED_BUNCH_IDS } from '@/mocks/db/seed';
import { fail } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { getMyBunches } from '@/shared/api/myBunches';
import { openExternal } from '@/shared/lib/navigation/openExternal';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { requestSwitcherReturn, takeSwitcherReturn } from '../../lib/switcherReturn';
import { BunchHome } from './BunchHome';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));
vi.mock('@/shared/lib/lottieLight', () => ({ LottieLight: () => <span data-testid="lottie" /> }));
vi.mock('@/shared/lib/navigation/openExternal', () => ({ openExternal: vi.fn(() => true) }));

// 기간제 빵순이들은 2026-12-30 23:59:59(KST)에 끝남 → 다시 이용할 수 있는 날은 12월 31일
const ENDS_AT = '2026-12-30T14:59:59Z';

beforeEach(() => {
  push.mockClear();
  toast.mockClear();
  vi.mocked(openExternal).mockClear();
  takeSwitcherReturn();
  mockDb.update((state) => ({
    ...state,
    bunches: state.bunches.map((bunch) =>
      bunch.id === MOCK_SUSPENDED_BUNCH_IDS.member
        ? { ...bunch, suspension: { endsAt: ENDS_AT, permanent: false } }
        : bunch,
    ),
  }));
});

const renderHome = () => {
  const client = createTestQueryClient();
  render(<BunchHome />, { wrapper: createQueryWrapper(client) });
  return client;
};

const openSwitcher = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: /여행쥬아/ }));
  return screen.findByRole('dialog', { name: '번치 전환하기' });
};

const openNotice = async (user: ReturnType<typeof userEvent.setup>, bunchName: string) => {
  const sheet = await openSwitcher(user);
  await user.click(await within(sheet).findByRole('button', { name: new RegExp(bunchName) }));
  const notice = await screen.findByRole('alertdialog', { name: '이용이 제한된 번치예요' });
  return { sheet, notice };
};

const myBunchNames = async () =>
  (await getMyBunches()).activeBunches.map(({ bunch }) => bunch.name);

describe('BunchHome 이용 제한된 번치(기능명세 5.2.5)', () => {
  it('전환 시트에서 제한된 번치는 흐린 「접근 불가」 줄이고 알림 배지가 없다', async () => {
    mockDb.update((state) => ({
      ...state,
      notifications: state.notifications.map((item) => ({
        ...item,
        bunchId: MOCK_SUSPENDED_BUNCH_IDS.member,
        readAt: null,
      })),
    }));
    const user = userEvent.setup();
    renderHome();

    const sheet = await openSwitcher(user);
    const row = await within(sheet).findByRole('button', { name: /빵순이들/ });
    expect(row).toHaveTextContent('접근 불가');
    expect(row).not.toHaveTextContent(/알림 \d+개/);
    // 제한된 번치도 소속 번치 자리(최근 사용순)에 보임
    expect(within(sheet).getByRole('button', { name: /큐시즘 밋업/ })).toHaveTextContent(
      '접근 불가',
    );
  });

  it('기간제는 다시 이용할 수 있는 날(종료일 다음 날)을 안내하고 전환하지 않는다', async () => {
    const user = userEvent.setup();
    renderHome();

    const { sheet, notice } = await openNotice(user, '빵순이들');
    expect(notice).toHaveTextContent(
      '운영정책 위반으로 빵순이들 번치의 이용이 제한되었어요. 2026년 12월 31일부터 다시 이용할 수 있어요.',
    );
    // 안내는 시트 위에 뜨고, 첫 초점은 닫기만 하는 「확인」
    expect(sheet).toBeInTheDocument();
    await waitFor(() =>
      expect(document.activeElement).toBe(within(notice).getByRole('button', { name: '확인' })),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: /여행쥬아/, hidden: true }),
    ).toBeInTheDocument();
    expect((await getMyBunches()).defaultBunchId).not.toBe(MOCK_SUSPENDED_BUNCH_IDS.member);
  });

  it('영구 제한은 더 이상 이용할 수 없다고 안내한다', async () => {
    const user = userEvent.setup();
    renderHome();

    const { notice } = await openNotice(user, '큐시즘 밋업');
    expect(notice).toHaveTextContent(
      '운영정책 위반으로 큐시즘 밋업 번치를 더 이상 이용할 수 없어요.',
    );
  });

  it('「확인」은 안내만 닫고 시트에 남으며 목록을 다시 받는다(그사이 풀렸으면 보통 번치로 보임)', async () => {
    const user = userEvent.setup();
    renderHome();

    const { sheet, notice } = await openNotice(user, '빵순이들');
    // 안내가 떠 있는 사이 제한이 풀림
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map(({ suspension, ...bunch }) =>
        bunch.id === MOCK_SUSPENDED_BUNCH_IDS.member || !suspension
          ? bunch
          : { ...bunch, suspension },
      ),
    }));
    await user.click(within(notice).getByRole('button', { name: '확인' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() =>
      expect(within(sheet).getByRole('button', { name: /빵순이들/ })).not.toHaveTextContent(
        '접근 불가',
      ),
    );
    // 자동 전환은 하지 않음
    expect(
      screen.getByRole('heading', { level: 1, name: /여행쥬아/, hidden: true }),
    ).toBeInTheDocument();
  });

  it('「문의하기」는 안내를 닫고 마이페이지와 같은 확인 창을 띄우며, 닫으면 안내를 다시 띄운다', async () => {
    const user = userEvent.setup();
    renderHome();
    const noticeName = '이용이 제한된 번치예요';
    const contactName = "'카카오톡'에서 열기";

    const { notice } = await openNotice(user, '빵순이들');
    await user.click(within(notice).getByRole('button', { name: '문의하기' }));
    const contact = await screen.findByRole('alertdialog', { name: contactName });
    // 창을 겹치지 않음
    expect(screen.queryByRole('alertdialog', { name: noticeName })).toBeNull();
    await user.click(within(contact).getByRole('button', { name: '취소' }));

    const reopened = await screen.findByRole('alertdialog', { name: noticeName });
    expect(screen.queryByRole('alertdialog', { name: contactName })).toBeNull();

    await user.click(within(reopened).getByRole('button', { name: '문의하기' }));
    await user.click(
      within(await screen.findByRole('alertdialog', { name: contactName })).getByRole('button', {
        name: '열기',
      }),
    );
    expect(openExternal).toHaveBeenCalledWith('https://pf.kakao.com/_QpxnxeX/friend');
    expect(await screen.findByRole('alertdialog', { name: noticeName })).toBeInTheDocument();
  });

  it('일반 멤버는 나가기 확인 뒤 나가고, 지금 번치는 그대로 두고 목록에서 뺀 뒤 토스트로 알린다', async () => {
    const user = userEvent.setup();
    renderHome();

    const { sheet, notice } = await openNotice(user, '빵순이들');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '빵순이들 번치를 나갈까요?' });
    expect(confirm).toHaveTextContent(
      '사진함에 직접 올린 사진은 삭제되지만, 이미 발행된 번들의 사진은 그대로 남아요.',
    );
    await user.click(within(confirm).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith('빵순이들 번치를 나왔어요.'));
    expect(within(sheet).queryByRole('button', { name: /빵순이들/ })).toBeNull();
    expect(
      screen.getByRole('heading', { level: 1, name: /여행쥬아/, hidden: true }),
    ).toBeInTheDocument();
    expect(await myBunchNames()).not.toContain('빵순이들');
  });

  it('나간 뒤 목록 다시 받기가 실패해도 나간 번치는 시트에 남지 않는다', async () => {
    const user = userEvent.setup();
    renderHome();

    const { sheet, notice } = await openNotice(user, '빵순이들');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '빵순이들 번치를 나갈까요?' });
    server.use(http.get('/api/members/me/bunches', () => fail(500, 'COMMON_500')));
    await user.click(within(confirm).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith('빵순이들 번치를 나왔어요.'));
    expect(within(sheet).queryByRole('button', { name: /빵순이들/ })).toBeNull();
  });

  it('나가기 확인의 「취소」는 나가지 않고 시트로 돌아간다', async () => {
    const user = userEvent.setup();
    renderHome();

    const { sheet, notice } = await openNotice(user, '빵순이들');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '빵순이들 번치를 나갈까요?' });
    await user.click(within(confirm).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(within(sheet).getByRole('button', { name: /빵순이들/ })).toBeInTheDocument();
    expect(await myBunchNames()).toContain('빵순이들');
  });

  it('나가기에 실패하면 공통 실패 토스트를 띄우고 목록을 그대로 둔다', async () => {
    server.use(http.post('/api/bunches/:bunchId/leave', () => fail(500, 'COMMON_500')));
    const user = userEvent.setup();
    renderHome();

    const { sheet, notice } = await openNotice(user, '빵순이들');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    await user.click(
      within(
        await screen.findByRole('alertdialog', { name: '빵순이들 번치를 나갈까요?' }),
      ).getByRole('button', { name: '나가기' }),
    );

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
    );
    expect(within(sheet).getByRole('button', { name: /빵순이들/ })).toBeInTheDocument();
  });

  it('메인 관리자는 그 번치의 새 관리자 지정 화면으로 가고, 돌아오면 시트를 다시 연다', async () => {
    const user = userEvent.setup();
    renderHome();

    const { notice } = await openNotice(user, '큐시즘 밋업');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        BUNCH_HOME_PATHS.leaveOf(String(MOCK_SUSPENDED_BUNCH_IDS.owner)),
      ),
    );
    expect(takeSwitcherReturn()).toBe(true);
  });

  it('혼자 있는 번치는 나갈 수 없다고 안내하고 「삭제하기」면 그 번치의 삭제 안내로, 「취소」면 시트로', async () => {
    const user = userEvent.setup();
    renderHome();

    const { notice } = await openNotice(user, '홍대 먹짱');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    const alone = await screen.findByRole('alertdialog', {
      name: '혼자 있는 번치는 나갈 수 없어요',
    });
    await user.click(within(alone).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: '번치 전환하기' })).toBeInTheDocument();

    const again = await screen.findByRole('button', { name: /홍대 먹짱/ });
    await user.click(again);
    await user.click(
      within(await screen.findByRole('alertdialog', { name: '이용이 제한된 번치예요' })).getByRole(
        'button',
        { name: '번치 나가기' },
      ),
    );
    await user.click(
      within(
        await screen.findByRole('alertdialog', { name: '혼자 있는 번치는 나갈 수 없어요' }),
      ).getByRole('button', { name: '삭제하기' }),
    );

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(
        BUNCH_HOME_PATHS.deleteOf(String(MOCK_SUSPENDED_BUNCH_IDS.alone)),
      ),
    );
    expect(takeSwitcherReturn()).toBe(true);
  });

  it('멤버 목록을 기다리는 사이 화면을 떠나면 늦게 온 응답으로 창을 열거나 이동하지 않는다', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(
      http.get('/api/bunches/:bunchId/memberships', async () => {
        await gate;
      }),
    );
    const user = userEvent.setup();
    const client = createTestQueryClient();
    const { unmount } = render(<BunchHome />, { wrapper: createQueryWrapper(client) });

    // 큐시즘 밋업은 메인 관리자라 응답이 오면 관리자 지정 화면으로 이동하는 번치
    const { notice } = await openNotice(user, '큐시즘 밋업');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    unmount();
    act(() => release());

    // 붙잡아 둔 응답까지 모두 끝난 뒤 확인
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(push).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('멤버 목록을 기다리는 사이 시트를 닫으면 늦게 온 응답으로 창을 열거나 이동하지 않는다', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(
      http.get('/api/bunches/:bunchId/memberships', async () => {
        await gate;
      }),
    );
    const user = userEvent.setup();
    const client = createTestQueryClient();
    render(<BunchHome />, { wrapper: createQueryWrapper(client) });

    const { notice } = await openNotice(user, '큐시즘 밋업');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    act(() => release());

    // 붙잡아 둔 응답까지 모두 끝난 뒤 확인
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(push).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('멤버 목록을 받지 못하면 나가기 흐름을 열지 않고 공통 실패 토스트를 띄운다', async () => {
    server.use(http.get('/api/bunches/:bunchId/memberships', () => fail(500, 'COMMON_500')));
    const user = userEvent.setup();
    renderHome();

    const { notice } = await openNotice(user, '빵순이들');
    await user.click(within(notice).getByRole('button', { name: '번치 나가기' }));

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요'),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('관리자 지정·삭제 안내에서 뒤로 돌아오면 전환 시트가 다시 열린다', async () => {
    requestSwitcherReturn();
    renderHome();

    expect(await screen.findByRole('dialog', { name: '번치 전환하기' })).toBeInTheDocument();
    // 한 번만 엶
    expect(takeSwitcherReturn()).toBe(false);
  });

  it('Strict Mode(효과를 정리했다 다시 실행)에서도 뒤로 돌아오면 전환 시트가 열린 채 남는다', async () => {
    configure({ reactStrictMode: true });
    try {
      requestSwitcherReturn();
      renderHome();

      expect(await screen.findByRole('dialog', { name: '번치 전환하기' })).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.getByRole('dialog', { name: '번치 전환하기' })).toBeInTheDocument();
    } finally {
      configure({ reactStrictMode: false });
    }
  });

  it('시트를 연 사이 다른 번치가 제한되면 그 번치를 눌러도 전환하지 않고 안내한다(5.2.2 예외 처리)', async () => {
    const user = userEvent.setup();
    const client = renderHome();

    const sheet = await openSwitcher(user);
    await within(sheet).findByRole('button', { name: /퇴근런클럽/ });
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map((bunch) =>
        bunch.id === MOCK_SECOND_BUNCH_ID ? { ...bunch, suspension: { permanent: true } } : bunch,
      ),
    }));
    await act(() => client.invalidateQueries({ queryKey: sharedKeys.myBunches() }));
    await user.click(within(sheet).getByRole('button', { name: /퇴근런클럽/ }));

    expect(
      await screen.findByRole('alertdialog', { name: '이용이 제한된 번치예요' }),
    ).toHaveTextContent('퇴근런클럽 번치를 더 이상 이용할 수 없어요.');
    // 안내 뒤의 시트는 접근성 트리에서 숨겨지지만 그대로 열려 있음
    expect(screen.getByRole('dialog', { name: '번치 전환하기', hidden: true })).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalledWith('퇴근런클럽 번치로 전환했어요.');
  });
});
