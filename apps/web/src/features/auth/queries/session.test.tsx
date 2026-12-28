import { renderHook } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockDb } from '@/mocks/db';
import { createSeedFor } from '@/mocks/db/seed';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { clearPendingInvitation, savePendingInvitation } from '@/shared/lib/pendingInvitation';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import {
  SUSPENDED_SESSION,
  type SessionData,
  sessionQueryOptions,
  useMarkSessionSuspended,
  usePostLoginPath,
} from './session';

const DESTINATIONS = {
  bunchHome: '/bunch',
  bunchStart: '/onboarding',
  inviteEntry: '/onboarding/join/enter',
};

const respondWith = (data: unknown) =>
  server.use(http.get('/api/members/me/onboarding', () => ok(data as never)));

const setup = () => {
  const client = createTestQueryClient();
  const { result } = renderHook(() => usePostLoginPath(DESTINATIONS), {
    wrapper: createQueryWrapper(client),
  });
  return { client, resolve: result.current };
};

describe('usePostLoginPath', () => {
  beforeEach(() => clearPendingInvitation());

  it('보관된 초대가 있으면 가입 완료 사용자의 도착 화면이 번치 홈이 아니라 초대 진입이다', async () => {
    savePendingInvitation('ABCD2345');
    respondWith({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true, defaultBunchId: 7 });

    await expect(setup().resolve()).resolves.toEqual({
      path: '/onboarding/join/enter',
      replace: true,
    });
  });

  it('보관된 초대가 있어도 가입 중 사용자는 가입 단계를 먼저 마치게 한다', async () => {
    savePendingInvitation('ABCD2345');
    respondWith({ memberId: 1, signupStatus: 'IN_PROGRESS', termsAccepted: true });

    await expect(setup().resolve()).resolves.toEqual({ path: '/signup/profile', replace: false });
  });
  it('가입 완료 사용자는 도착 화면으로 replace(로그인 화면을 기록에 남기지 않음)', async () => {
    respondWith({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true, defaultBunchId: 7 });

    await expect(setup().resolve()).resolves.toEqual({ path: '/bunch', replace: true });
  });

  it('가입 중 사용자는 약관·프로필로 push(약관의 뒤로가기가 로그인으로 돌아옴)', async () => {
    respondWith({ memberId: 1, signupStatus: 'IN_PROGRESS', termsAccepted: false });
    await expect(setup().resolve()).resolves.toEqual({ path: '/signup/terms', replace: false });

    respondWith({ memberId: 1, signupStatus: 'IN_PROGRESS', termsAccepted: true });
    await expect(setup().resolve()).resolves.toEqual({ path: '/signup/profile', replace: false });
  });

  it('읽은 가입 상태를 세션 캐시에 채워 도착 화면의 가드가 같은 상태로 판단하게 한다', async () => {
    respondWith({ memberId: 1, signupStatus: 'IN_PROGRESS', termsAccepted: true });
    const { client, resolve } = setup();

    await resolve();

    expect(client.getQueryData(sharedKeys.session())).toEqual({
      memberId: 1,
      signupStatus: 'IN_PROGRESS',
      termsAccepted: true,
      hasDefaultBunch: false,
    });
  });

  it('읽지 못하면 던지고 캐시를 채우지 않는다', async () => {
    server.use(http.get('/api/members/me/onboarding', () => fail(500, 'SERVER_ERROR')));
    const { client, resolve } = setup();

    await expect(resolve()).rejects.toThrow();
    expect(client.getQueryData(sharedKeys.session())).toBeUndefined();
  });

  it('이용 제한된 회원(403 USER_008)은 이용 제한 화면으로 replace하고 세션 캐시를 이용 제한으로 채운다', async () => {
    server.use(
      http.get('/api/members/me/onboarding', () =>
        fail(403, 'USER_008', { reason: 'SPAM', endsAt: null }),
      ),
    );
    const { client, resolve } = setup();

    await expect(resolve()).resolves.toEqual({ path: '/suspended', replace: true });
    expect(client.getQueryData(sharedKeys.session())).toBe(SUSPENDED_SESSION);
  });

  it('이용 제한 화면에서 로그아웃한 뒤 같은 계정으로 다시 로그인하면 이용 제한 화면으로 다시 간다(1.6.2)', async () => {
    mockDb.update(() => createSeedFor('suspended-temporary'));
    await fetch('/api/auth/logout', { method: 'POST' });
    // 가짜 서버에는 소셜 로그인이 없어 같은 계정의 로그인 상태만 되돌림(제한 정보는 계정에 남음)
    mockDb.update((state) => ({ ...state, session: { ...state.session, loggedIn: true } }));
    const { client, resolve } = setup();

    await expect(resolve()).resolves.toEqual({ path: '/suspended', replace: true });
    expect(client.getQueryData(sharedKeys.session())).toBe(SUSPENDED_SESSION);
  });

  it('USER_008이 아닌 403은 이용 제한으로 보지 않고 던진다', async () => {
    server.use(http.get('/api/members/me/onboarding', () => fail(403, 'AUTH_002')));
    const { client, resolve } = setup();

    await expect(resolve()).rejects.toThrow();
    expect(client.getQueryData(sharedKeys.session())).toBeUndefined();
  });
});

describe('sessionQueryOptions', () => {
  it('세션 확인이 403 USER_008이면 로그아웃이 아니라 이용 제한 상태로 둔다', async () => {
    server.use(http.get('/api/members/me/onboarding', () => fail(403, 'USER_008')));
    const client = createTestQueryClient();

    await expect(client.fetchQuery(sessionQueryOptions())).resolves.toBe(SUSPENDED_SESSION);
  });

  it('이용 제한 상태는 바로 낡은 값이라 다시 확인할 때마다(앱 복귀) 서버에 묻는다', async () => {
    let calls = 0;
    server.use(
      http.get('/api/members/me/onboarding', () => {
        calls += 1;
        return fail(403, 'USER_008');
      }),
    );
    const client = createTestQueryClient();

    await client.fetchQuery(sessionQueryOptions());
    await client.fetchQuery(sessionQueryOptions());

    expect(calls).toBe(2);
  });
});

describe('useMarkSessionSuspended', () => {
  const MEMBER: SessionData = {
    memberId: 1,
    signupStatus: 'COMPLETED',
    termsAccepted: true,
    hasDefaultBunch: true,
  };
  const mark = async (before: SessionData | undefined) => {
    const client = createTestQueryClient();
    if (before !== undefined) client.setQueryData<SessionData>(sharedKeys.session(), before);
    const { result } = renderHook(() => useMarkSessionSuspended(), {
      wrapper: createQueryWrapper(client),
    });
    await result.current();
    return client.getQueryData<SessionData>(sharedKeys.session());
  };

  it('회원 세션을 이용 제한으로 바꾼다', async () => {
    expect(await mark(MEMBER)).toEqual(SUSPENDED_SESSION);
  });

  it('아직 읽지 않은 세션(undefined)도 이용 제한으로 바꾼다', async () => {
    expect(await mark(undefined)).toEqual(SUSPENDED_SESSION);
  });

  it('그사이 비로그인(null)이 됐으면 이용 제한으로 덮지 않는다(로그인 화면으로 가게)', async () => {
    expect(await mark(null)).toBeNull();
  });
});
