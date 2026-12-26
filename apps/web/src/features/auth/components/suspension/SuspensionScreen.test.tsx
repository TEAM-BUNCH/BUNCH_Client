import { focusManager } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { sessionQueryOptions } from '../../queries/session';
import { SuspensionScreen } from './SuspensionScreen';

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

  it('기간제 제한은 제목·다시 이용할 날·시작일·사유·기간·내용을 보여 준다', async () => {
    respondWith({
      type: 'TEMPORARY',
      reason: 'OTHER',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: '2026-12-30T14:59:59Z',
    });
    renderScreen();

    expect(
      await screen.findByRole('heading', { level: 1, name: '서비스 이용이 제한되었어요' }),
    ).toBeTruthy();
    expect(screen.getByText('2026년 12월 31일 00:00부터 다시 이용할 수 있어요.')).toBeTruthy();
    expect(screen.getByText('2026.12.01 이용 제한')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: '제한 사유' })).toBeTruthy();
    expect(screen.getByText('운영정책을 위반하는 댓글을 작성했어요.')).toBeTruthy();
    expect(screen.getByText('30일 (2026.12.01 - 2026.12.30 23:59)')).toBeTruthy();
    expect(screen.getByText(/^번치의 모든 기록 및 활동 기능을 이용할 수 없어요/)).toBeTruthy();
    expect(screen.getByRole('link', { name: '서비스 이용약관 보기' }).getAttribute('href')).toBe(
      '/my/terms/service',
    );
    expect(actions().map((button) => button.textContent)).toEqual([
      '문의하기',
      '로그아웃',
      '탈퇴하기',
    ]);
  });

  it('영구 제한은 영구 제목·설명·기간을 보여 준다', async () => {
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
    expect(screen.getByText('운영정책 위반으로 더 이상 번치를 이용할 수 없어요.')).toBeTruthy();
    expect(screen.getByText('영구')).toBeTruthy();
    expect(screen.getByText('다른 사람을 괴롭히거나 욕설이 담긴 댓글을 작성했어요.')).toBeTruthy();
    expect(screen.queryByText(/다시 이용할 수 있어요/)).toBeNull();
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
    // 다시 읽은 뒤의 판정(`.then`)까지 돈 뒤에 확인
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
    // 받은 데이터(null)가 있는 실패라야 TanStack이 진행 중 요청을 끊고 새로 보냄(데이터가 없으면 스스로 합침)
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
