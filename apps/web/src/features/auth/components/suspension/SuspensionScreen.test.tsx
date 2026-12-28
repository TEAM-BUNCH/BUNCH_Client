import { focusManager } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as BridgeClient from '@/shared/bridge/client';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { reloadTo } from '@/shared/lib/navigation/reloadTo';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type { MemberSuspension } from '../../api/suspension';
import { describeSuspension } from '../../lib/suspensionPeriod';
import { sessionQueryOptions } from '../../queries/session';
import { SuspensionScreen } from './SuspensionScreen';

const push = vi.hoisted(() => vi.fn<(_href: string) => void>());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/shared/lib/navigation/reloadTo', () => ({ reloadTo: vi.fn() }));
// iOS 쉘의 탭 화면 여부와 덮기 요청만 바꿈
const shell = vi.hoisted(() => ({ tab: null as string | null, covered: vi.fn() }));
vi.mock('@/shared/bridge/client', async (importOriginal) => ({
  ...(await importOriginal<typeof BridgeClient>()),
  nativeShellTab: () => shell.tab,
  coverContextSwitch: () => {
    shell.covered();
    return Promise.resolve();
  },
}));

const respondWith = (data: unknown) =>
  server.use(http.get('/api/members/me/suspension', () => ok(data as never)));

const respondOnboarding = (resolver: () => Response) =>
  server.use(http.get('/api/members/me/onboarding', resolver));

/** 실제 세션 query로 이용 제한 상태를 받아 둔 client(다시 읽을 수 있게 queryFn이 등록됨) */
const suspendedSessionClient = async () => {
  const client = createTestQueryClient();
  respondOnboarding(() => fail(403, 'USER_008'));
  await client.prefetchQuery(sessionQueryOptions());
  return client;
};

const renderScreen = (client = createTestQueryClient()) =>
  render(<SuspensionScreen />, { wrapper: createQueryWrapper(client) });

const FAILURE_TEXT = '일시적인 오류가 발생했어요. 다시 시도해 주세요';

const actions = () => within(screen.getByRole('group', { name: '계정' })).getAllByRole('button');

describe('SuspensionScreen', () => {
  // 포커스 테스트가 중간에 실패해도 다음 테스트에 포커스 상태가 남지 않게 되돌림
  afterEach(() => focusManager.setFocused(undefined));
  beforeEach(() => {
    push.mockClear();
    vi.mocked(reloadTo).mockClear();
    shell.tab = null;
    shell.covered.mockClear();
  });

  describe('하단 버튼(1.6.2)', () => {
    const PERMANENT: MemberSuspension = {
      type: 'PERMANENT',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    };
    const button = (name: string) =>
      within(screen.getByRole('group', { name: '계정' })).getByRole('button', { name });

    it('문의하기는 마이페이지와 같은 문의 확인 창을 연다', async () => {
      respondWith(PERMANENT);
      renderScreen();
      await screen.findByRole('heading', { level: 1 });

      await userEvent.click(button('문의하기'));

      expect(await screen.findByRole('alertdialog', { name: "'카카오톡'에서 열기" })).toBeTruthy();
    });

    it.each([
      ['첫 화면 WebView(이용 제한 화면의 자리)라 덮지 않고', null, 0],
      ['탭 화면이면 덮은 뒤', 'my', 1],
    ])(
      '로그아웃은 마이페이지와 같은 확인 창을 거쳐 로그아웃하고, %s 로그인 화면을 새로 연다',
      async (_case, tab, covers) => {
        shell.tab = tab;
        // 빈 본문(204) 응답은 happy-dom 스트림 오류가 나서(실제 브라우저는 무관, MyScreen.test와 같음) 본문 있는 200으로 대신
        server.use(http.post('/api/auth/logout', () => HttpResponse.json({})));
        respondWith(PERMANENT);
        renderScreen();
        await screen.findByRole('heading', { level: 1 });

        await userEvent.click(button('로그아웃'));
        const dialog = await screen.findByRole('alertdialog', { name: '로그아웃할까요?' });
        await userEvent.click(within(dialog).getByRole('button', { name: '로그아웃' }));

        await waitFor(() => expect(reloadTo).toHaveBeenCalledWith('/login'));
        // 첫 화면에서 덮으면 화면 맥락이 바뀌지 않아 쉘이 걷지 못함(6초 상한까지 남음)
        expect(shell.covered).toHaveBeenCalledTimes(covers);
      },
    );

    it('탈퇴하기는 탈퇴 안내로 이동한다(뒤로가기는 기록을 되돌려 이 화면으로)', async () => {
      respondWith(PERMANENT);
      renderScreen();
      await screen.findByRole('heading', { level: 1 });

      await userEvent.click(button('탈퇴하기'));

      expect(push).toHaveBeenCalledWith('/my/withdrawal');
    });
  });

  // 날짜·문구 계산은 lib/suspensionPeriod.test.ts가 확인. 여기는 화면 배치만
  it('기간제 제한은 제목·상세 칸·약관 링크·하단 버튼을 보여 준다', async () => {
    const temporary: MemberSuspension = {
      type: 'TEMPORARY',
      reason: 'OTHER',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: '2026-12-30T14:59:59Z',
    };
    respondWith(temporary);
    renderScreen();

    expect(
      await screen.findByRole('heading', { level: 1, name: '서비스 이용이 제한되었어요' }),
    ).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['제한 사유', '제한 기간', '제한 내용']);
    // 계산된 문구가 화면에 그려지는지만(값 자체는 suspensionPeriod 테스트)
    const { description, startedLabel, reason, period, scope } = describeSuspension(temporary);
    for (const text of [description, startedLabel, reason, period, scope]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: '서비스 이용약관 보기' }).getAttribute('href')).toBe(
      '/my/terms/service',
    );
    expect(actions().map((button) => button.textContent)).toEqual([
      '문의하기',
      '로그아웃',
      '탈퇴하기',
    ]);
  });

  it('영구 제한은 영구 제목을 보여 준다', async () => {
    respondWith({
      type: 'PERMANENT',
      reason: 'HARASSMENT',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    });
    renderScreen();

    expect(
      await screen.findByRole('heading', { level: 1, name: '서비스 이용이 영구 제한되었어요' }),
    ).toBeTruthy();
  });

  it('불러오는 동안은 상태만 알리고 내용을 그리지 않는다', () => {
    server.use(http.get('/api/members/me/suspension', () => new Promise<never>(() => {})));
    renderScreen();

    expect(screen.getByRole('status').textContent).toBe('이용 제한 정보를 불러오는 중이에요');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });

  it('불러오지 못하면 다른 화면처럼 안내와 다시 시도를 보이고 하단 버튼은 남긴다', async () => {
    server.use(http.get('/api/members/me/suspension', () => fail(503, 'AUTH_018')));
    renderScreen();

    expect((await screen.findByRole('alert')).textContent).toBe(FAILURE_TEXT);
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '서비스 이용 제한' }).className).toContain(
      'sr-only',
    );
    expect(screen.queryByText('제한 사유')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(actions()).toHaveLength(3);
  });

  it('다시 시도해 받으면 제한 내용을 그린다', async () => {
    server.use(http.get('/api/members/me/suspension', () => fail(503, 'AUTH_018')));
    renderScreen();
    const retry = await screen.findByRole('button', { name: '다시 시도' });

    respondWith({
      type: 'PERMANENT',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    });
    await userEvent.click(retry);

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: '서비스 이용이 영구 제한되었어요',
    });
    expect(screen.queryByRole('alert')).toBeNull();
    // 누른 버튼이 사라지므로 초점을 내용 제목으로 옮김
    expect(document.activeElement).toBe(heading);
  });

  it('제한 중이 아니라고(null) 답하면 세션 확인을 다시 읽어 가드가 도착지로 보내게 한다', async () => {
    respondWith(null);
    const client = await suspendedSessionClient();
    respondOnboarding(() => ok({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true }));
    renderScreen(client);

    await waitFor(() =>
      expect(client.getQueryData(sharedKeys.session())).toMatchObject({
        signupStatus: 'COMPLETED',
      }),
    );
    // 다시 읽은 뒤의 판정(queryFn 끝)까지 돈 뒤에 확인
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.getByRole('status').textContent).toBe('이용 제한 정보를 불러오는 중이에요');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('처음 불러오면 초점을 옮기지 않는다(화면 이동 초점은 RouteFocus 담당)', async () => {
    respondWith({
      type: 'PERMANENT',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    });
    renderScreen();

    const heading = await screen.findByRole('heading', { level: 1 });
    expect(document.activeElement).not.toBe(heading);
  });

  it('받는 중에 다시 시도를 또 눌러도 요청을 끊고 다시 보내지 않는다', async () => {
    // 받은 데이터(해제 확인 실패 표시)가 있는 실패라야 TanStack이 진행 중 요청을 끊고 새로 보냄(데이터가 없으면 스스로 합침)
    respondWith(null);
    const client = await suspendedSessionClient();
    respondOnboarding(() => fail(503, 'COMMON_001'));
    renderScreen(client);
    const retry = await screen.findByRole('button', { name: '다시 시도' });

    let calls = 0;
    let release!: () => void;
    server.use(
      http.get('/api/members/me/suspension', async () => {
        calls += 1;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return fail(503, 'AUTH_018');
      }),
    );
    await userEvent.click(retry);
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBe('true'));
    await userEvent.click(retry);
    release();

    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBeNull());
    expect(calls).toBe(1);
  });

  it('제한 해제 확인에 실패한 뒤 다시 시도하면 세션 확인을 다시 읽어 도착지로 보내게 한다', async () => {
    respondWith(null);
    const client = await suspendedSessionClient();
    respondOnboarding(() => fail(503, 'COMMON_001'));
    renderScreen(client);
    const retry = await screen.findByRole('button', { name: '다시 시도' });

    respondOnboarding(() => ok({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true }));
    await userEvent.click(retry);

    await waitFor(() =>
      expect(client.getQueryData(sharedKeys.session())).toMatchObject({
        signupStatus: 'COMPLETED',
      }),
    );
  });

  it('내용을 그린 뒤 다시 받기에서 해제 확인에 실패하면 실패 화면으로 바꾼다', async () => {
    respondWith({
      type: 'PERMANENT',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    });
    const client = await suspendedSessionClient();
    renderScreen(client);
    await screen.findByRole('heading', { level: 1, name: '서비스 이용이 영구 제한되었어요' });

    // 앱 복귀로 다시 받았더니 제한이 풀렸다는데 세션 확인은 다시 읽지 못함
    respondWith(null);
    respondOnboarding(() => fail(503, 'COMMON_001'));
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    expect((await screen.findByRole('alert')).textContent).toBe(FAILURE_TEXT);
    expect(screen.queryByRole('heading', { name: '서비스 이용이 영구 제한되었어요' })).toBeNull();
    expect(actions()).toHaveLength(3);
  });

  it('제한 해제 확인에 실패한 뒤 앱으로 돌아오면 제한 정보를 다시 받는다', async () => {
    let calls = 0;
    server.use(
      http.get('/api/members/me/suspension', () => {
        calls += 1;
        return ok(null as never);
      }),
    );
    const client = await suspendedSessionClient();
    respondOnboarding(() => fail(503, 'COMMON_001'));
    renderScreen(client);
    await screen.findByRole('button', { name: '다시 시도' });
    expect(calls).toBe(1);

    // 앱을 떠났다가 돌아옴(5분 안)
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    await waitFor(() => expect(calls).toBe(2));
  });

  it.each([
    ['다시 읽기가 실패하면', () => fail(503, 'COMMON_001')],
    ['세션 확인이 여전히 제한이면', () => fail(403, 'USER_008')],
  ])('제한이 풀렸다는데 %s 덮개에 갇히지 않고 실패 화면을 보인다', async (_label, onboarding) => {
    respondWith(null);
    const client = await suspendedSessionClient();
    respondOnboarding(onboarding);
    renderScreen(client);

    expect((await screen.findByRole('alert')).textContent).toBe(FAILURE_TEXT);
    expect(screen.getByRole('heading', { level: 1, name: '서비스 이용 제한' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    expect(actions()).toHaveLength(3);
  });
});
