import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as BridgeClient from '@/shared/bridge/client';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { bffApi } from '@/shared/api/client/bffApi';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { AuthGate } from './AuthGate';

const replace = vi.fn();
const navigation = vi.hoisted(() => ({ pathname: '/bunch' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, prefetch: vi.fn() }),
  usePathname: () => navigation.pathname,
}));

const shell = vi.hoisted(() => ({
  tab: null as string | null,
  covered: vi.fn(),
  // 덮기가 끝나는 시점(기본은 바로)
  coverDone: (): Promise<void> => Promise.resolve(),
}));
vi.mock('@/shared/bridge/client', async (importOriginal) => ({
  ...(await importOriginal<typeof BridgeClient>()),
  nativeShellTab: () => shell.tab,
  coverContextSwitch: () => {
    shell.covered();
    return shell.coverDone();
  },
}));

const DESTINATIONS = {
  bunchHome: '/bunch',
  bunchStart: '/onboarding',
  inviteEntry: '/onboarding/join/enter',
};

const respondMember = () =>
  server.use(
    http.get('/api/members/me/onboarding', () =>
      ok({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true, defaultBunchId: 7 }),
    ),
  );
const respondSuspended = () =>
  server.use(
    http.get('/api/members/me/onboarding', () =>
      fail(403, 'USER_008', { reason: 'SPAM', endsAt: null }),
    ),
  );

/** 화면이 보내는 아무 요청(이용 제한이면 서버가 거절) */
function RequestProbe() {
  return (
    <button onClick={() => void bffApi.get('members/me').catch(() => undefined)}>
      요청 보내기
    </button>
  );
}

const renderGate = (client = createTestQueryClient()) => {
  render(
    <AuthGate destinations={DESTINATIONS}>
      <p>보호된 화면</p>
      <RequestProbe />
    </AuthGate>,
    { wrapper: createQueryWrapper(client) },
  );
  return client;
};

const notice = () => screen.queryByRole('alertdialog', { name: '서비스 이용이 제한되었어요' });

describe('AuthGate 앱을 쓰는 중 이용 제한 안내(1.6.1)', () => {
  beforeEach(() => {
    replace.mockClear();
    shell.covered.mockClear();
    shell.tab = null;
    shell.coverDone = () => Promise.resolve();
    navigation.pathname = '/bunch';
    window.localStorage.setItem('bunch:intro-seen', '1');
  });

  it('요청이 이용 제한으로 거절되면 지금 화면 위에 안내를 띄우고, 바깥·ESC로 닫히지 않으며 이동하지 않는다', async () => {
    respondMember();
    renderGate();
    await userEvent.click(await screen.findByRole('button', { name: '요청 보내기' }));

    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    await userEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

    const dialog = await screen.findByRole('alertdialog', { name: '서비스 이용이 제한되었어요' });
    expect(
      within(dialog).getByText(
        '운영정책 위반으로 서비스 이용이 제한되었어요. 자세한 내용을 확인해 주세요.',
      ),
    ).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    expect(notice()).not.toBeNull();
    // 바깥(창 뒤의 지금 화면)을 눌러도 닫히지 않음. 덮인 화면은 눌리지 않아 포인터 검사를 끔
    await userEvent.click(screen.getByText('보호된 화면'), { pointerEventsCheck: 0 });
    expect(notice()).not.toBeNull();
    expect(screen.getByText('보호된 화면')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it('「확인」을 누르면 로딩을 보이며 이용 제한 화면으로 보내고, 탭 화면이 아니면 쉘에 덮기를 요청하지 않는다', async () => {
    respondMember();
    const client = renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });
    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    await userEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

    await userEvent.click(await screen.findByRole('button', { name: '확인' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
    expect(client.getQueryData(sharedKeys.session())).toEqual({ suspended: true });
    expect(screen.queryByText('보호된 화면')).toBeNull();
    await waitFor(() => expect(notice()).toBeNull());
    expect(shell.covered).not.toHaveBeenCalled();
  });

  it('iOS 탭 화면에서는 「확인」 뒤 쉘이 화면을 덮은 다음 이용 제한 화면으로 보낸다(로그아웃과 같은 덮개)', async () => {
    shell.tab = 'bunch';
    respondMember();
    const client = renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });
    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    await userEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

    let sessionWhenCovered: unknown;
    shell.covered.mockImplementation(() => {
      sessionWhenCovered = client.getQueryData(sharedKeys.session());
    });
    await userEvent.click(await screen.findByRole('button', { name: '확인' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
    expect(shell.covered).toHaveBeenCalledTimes(1);
    // 덮은 뒤에 세션을 바꾸고 창을 닫음(덮기 전에 화면이 바뀌거나 뒤 화면이 비치지 않게)
    expect(sessionWhenCovered).not.toEqual({ suspended: true });
    await waitFor(() => expect(notice()).toBeNull());
  });

  it.each(['/my/withdrawal', '/my/terms/service'])(
    '이용 제한에도 열리는 화면(%s)을 쓰던 중이어도 「확인」 뒤 이용 제한 화면으로 보낸다',
    async (pathname) => {
      navigation.pathname = pathname;
      respondMember();
      renderGate();
      await screen.findByRole('button', { name: '요청 보내기' });
      server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
      await userEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

      await userEvent.click(await screen.findByRole('button', { name: '확인' }));

      await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
    },
  );

  it('세션 확인이 먼저 이용 제한으로 바뀌어도 안내를 띄우고 「확인」 전에는 옮기지 않는다', async () => {
    respondMember();
    const client = renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });

    respondSuspended();
    await client.refetchQueries({ queryKey: sharedKeys.session() });

    expect(
      await screen.findByRole('alertdialog', { name: '서비스 이용이 제한되었어요' }),
    ).toBeTruthy();
    expect(screen.getByText('보호된 화면')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
  });

  it('iOS 탭 화면에서 세션 확인이 먼저 제한으로 바뀌었어도 덮기를 마치기 전에는 옮기지 않고, 그사이 다시 거절돼도 안내를 또 띄우지 않는다', async () => {
    shell.tab = 'bunch';
    let finishCover = () => {};
    shell.coverDone = () =>
      new Promise<void>((resolve) => {
        finishCover = resolve;
      });
    respondMember();
    const client = renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });
    respondSuspended();
    await client.refetchQueries({ queryKey: sharedKeys.session() });

    await userEvent.click(await screen.findByRole('button', { name: '확인' }));
    await waitFor(() => expect(shell.covered).toHaveBeenCalledTimes(1));
    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    // 거절 응답까지 받은 뒤 확인
    await bffApi.get('members/me').catch(() => undefined);
    // 덮개가 잡힐 때까지 창은 그대로 두고 「확인」만 잠금(하나만)
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '확인' })).toHaveProperty('disabled', true);
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByText('보호된 화면')).toBeTruthy();

    finishCover();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
    expect(notice()).toBeNull();
  });

  it('iOS 탭 화면에서 덮기를 기다리는 동안 회원 화면의 요청이 다시 거절돼도 안내를 또 띄우지 않는다', async () => {
    shell.tab = 'bunch';
    let finishCover = () => {};
    shell.coverDone = () =>
      new Promise<void>((resolve) => {
        finishCover = resolve;
      });
    respondMember();
    renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });
    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    await userEvent.click(screen.getByRole('button', { name: '요청 보내기' }));
    await userEvent.click(await screen.findByRole('button', { name: '확인' }));
    await waitFor(() => expect(shell.covered).toHaveBeenCalledTimes(1));

    // 세션은 아직 회원(덮기 전). 거절 응답까지 받은 뒤 확인
    await bffApi.get('members/me').catch(() => undefined);
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '확인' })).toHaveProperty('disabled', true);
    expect(replace).not.toHaveBeenCalled();

    finishCover();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
    expect(notice()).toBeNull();
  });

  it('iOS 탭 화면에서 덮기를 기다리는 동안 세션이 끝나(비로그인) 있으면 이용 제한 화면이 아닌 로그인 화면으로 보낸다', async () => {
    shell.tab = 'bunch';
    let finishCover = () => {};
    shell.coverDone = () =>
      new Promise<void>((resolve) => {
        finishCover = resolve;
      });
    respondMember();
    const client = renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });
    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    await userEvent.click(screen.getByRole('button', { name: '요청 보내기' }));
    await userEvent.click(await screen.findByRole('button', { name: '확인' }));
    await waitFor(() => expect(shell.covered).toHaveBeenCalledTimes(1));

    // 덮기를 기다리는 사이 세션 다시 읽기가 401(비로그인)로 끝남
    client.setQueryData(sharedKeys.session(), null);
    finishCover();

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(replace).not.toHaveBeenCalledWith('/suspended');
    expect(client.getQueryData(sharedKeys.session())).toBeNull();

    // 같은 방문에서 다시 로그인한 계정이 이용 제한으로 읽혀도, 제한에 열리는 화면(탈퇴 안내)에서 끌려가지 않음
    replace.mockClear();
    navigation.pathname = '/my/withdrawal';
    client.setQueryData(sharedKeys.session(), { suspended: true });
    await screen.findByText('보호된 화면');
    expect(replace).not.toHaveBeenCalled();
  });

  it('앱을 열 때 이용 제한이면 안내 없이 바로 이용 제한 화면으로 보낸다', async () => {
    respondSuspended();
    renderGate();

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/suspended'));
    expect(notice()).toBeNull();
  });

  it('이미 이용 제한 화면들에 있을 때 받은 거절에는 안내를 띄우지 않는다', async () => {
    navigation.pathname = '/my/withdrawal';
    respondSuspended();
    renderGate();
    await screen.findByRole('button', { name: '요청 보내기' });

    server.use(http.get('/api/members/me', () => fail(403, 'USER_008')));
    // 거절 응답까지 받은 뒤 확인
    await bffApi.get('members/me').catch(() => undefined);

    await waitFor(() => expect(screen.getByText('보호된 화면')).toBeTruthy());
    expect(notice()).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });
});
