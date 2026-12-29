import { useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { describe, expect, it } from 'vitest';
import { mockDb } from '@/mocks/db';
import {
  MOCK_BUNCH_ID,
  MOCK_EXTERNAL_BUNCH_IDS,
  MOCK_MY_MEMBER_ID,
  MOCK_SECOND_BUNCH_ID,
  MOCK_SUSPENDED_BUNCH_IDS,
} from '@/mocks/db/seed';
import { fail } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { getMemberships } from '@/shared/api/bunchMemberships';
import { getMyBunches } from '@/shared/api/myBunches';
import { sharedKeys } from '@/shared/query/keys';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { toManagedMemberships } from '../model/memberships';
import { useRefreshCurrentBunch, useSwitchBunchMutation } from './bunchHome';
import { useChangeMembershipMutation, useDepartBunchMutation } from './memberships';

const transfer = {
  change: { kind: 'transfer', membershipId: '2' },
  base: { actorMembershipId: '1', expectedMembershipVersion: 3 },
} as const;

// 관리자 넘기기 요청마다 보낸 멱등 키를 모으고, 정한 응답을 차례로 돌려줌
const recordTransfers = (...responses: (() => Response)[]) => {
  const keys: (string | null)[] = [];
  server.use(
    http.post('/api/bunches/:bunchId/owner-transfer', ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'));
      return (responses[keys.length - 1] ?? responses.at(-1)!)();
    }),
  );
  return keys;
};

const renderMutation = () =>
  renderHook(() => useChangeMembershipMutation('1'), {
    wrapper: createQueryWrapper(createTestQueryClient()),
  });

describe('useChangeMembershipMutation 관리자 넘기기의 멱등 키', () => {
  it('응답을 못 받고 같은 요청을 다시 보내면 같은 키를 보내 서버가 같은 요청으로 알아본다', async () => {
    const keys = recordTransfers(() => HttpResponse.error());
    const { result } = renderMutation();

    await act(() => result.current.mutateAsync(transfer).catch(() => undefined));
    await act(() => result.current.mutateAsync(transfer).catch(() => undefined));

    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it('서버가 확정 거절(4xx)했으면 다음 요청은 새 키로 보낸다', async () => {
    const keys = recordTransfers(() => fail(409, 'MEMBERSHIP_001'));
    const { result } = renderMutation();

    await act(() => result.current.mutateAsync(transfer).catch(() => undefined));
    await act(() => result.current.mutateAsync(transfer).catch(() => undefined));

    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys[1]).not.toBe(keys[0]);
  });
});

const { public: CANDIDATE, private: CHOSEN } = MOCK_EXTERNAL_BUNCH_IDS;

// 서버가 다시 고를 번치는 제한, 이용할 수 있는 최근 번치는 CANDIDATE, 사용자가 고를 번치는 CHOSEN
const seedBunches = () =>
  mockDb.update((state) => {
    const mine = state.memberships.find(
      (item) => item.memberId === MOCK_MY_MEMBER_ID && item.bunchId === MOCK_SECOND_BUNCH_ID,
    )!;
    const join = (bunchId: number, lastUsedAt: string) => ({
      ...mine,
      id: 9000 + bunchId,
      bunchId,
      lastUsedAt,
    });
    return {
      ...state,
      bunches: state.bunches.map((bunch) =>
        bunch.id === MOCK_SECOND_BUNCH_ID ? { ...bunch, suspension: { permanent: true } } : bunch,
      ),
      memberships: [
        ...state.memberships,
        join(CANDIDATE, '2026-09-30T09:00:00.000Z'),
        join(CHOSEN, '2026-09-29T09:00:00.000Z'),
      ],
    };
  });

describe('지금 번치를 떠난 뒤 이동하는 사이 사용자가 번치를 전환', () => {
  // 첫 요청의 응답을 그때 값으로 만들어 두고 `release` 뒤에 보냄(그 뒤 요청은 바로 받음)
  const holdFirst = (path: string, respond: (_url: string) => Response | Promise<Response>) => {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const state = { held: false, release };
    let requested = false;
    server.use(
      http.get(path, async ({ request }) => {
        if (requested) return;
        requested = true;
        const response = await respond(request.url);
        state.held = true;
        await released;
        return response;
      }),
    );
    return state;
  };

  const answerNow = async (url: string) =>
    HttpResponse.json((await (await fetch(url)).json()) as JsonBodyType);

  // 응답을 `release` 뒤에 보냄. 응답 없이 끝나면 기본 처리기로 넘어감
  const holdRequest = (method: 'post' | 'put', path: string) => {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const state = { held: false, release };
    server.use(
      http[method](path, async () => {
        state.held = true;
        await released;
      }),
    );
    return state;
  };

  const renderHooks = async () => {
    const client = createTestQueryClient();
    const { result } = renderHook(
      () => ({
        me: useQuery(myProfileQueryOptions()),
        depart: useDepartBunchMutation(),
        refresh: useRefreshCurrentBunch(),
        switchBunch: useSwitchBunchMutation(),
      }),
      { wrapper: createQueryWrapper(client) },
    );
    const currentId = () =>
      client.getQueryData<{ bunch: { id: string } | null }>(sharedKeys.me())?.bunch?.id;
    await waitFor(() => expect(currentId()).toBe(String(MOCK_BUNCH_ID)));
    const leave = async () => {
      const { myMembershipId, version } = toManagedMemberships(
        await getMemberships(String(MOCK_BUNCH_ID)),
      );
      return result.current.depart.mutateAsync({
        bunchId: String(MOCK_BUNCH_ID),
        departure: { kind: 'leave' },
        base: { actorMembershipId: myMembershipId, expectedMembershipVersion: version },
        idempotencyKey: 'leave-key',
      });
    };
    const removed = () => {
      mockDb.update((state) => ({
        ...state,
        memberships: state.memberships.filter(
          (item) => item.memberId !== MOCK_MY_MEMBER_ID || item.bunchId !== MOCK_BUNCH_ID,
        ),
      }));
      return result.current.refresh(String(MOCK_BUNCH_ID));
    };
    return {
      start: { leave, removed },
      choose: () => result.current.switchBunch.mutateAsync(String(CHOSEN)),
      currentId,
    };
  };

  it.each([
    ['나간', 'leave'],
    ['내보내진', 'removed'],
  ] as const)('%s 뒤 전환하지 않으면 이용할 수 있는 최근 번치로 간다', async (_name, kind) => {
    seedBunches();
    const { start, currentId } = await renderHooks();

    await act(async () => {
      await start[kind]();
    });

    expect(currentId()).toBe(String(CANDIDATE));
    expect((await getMyBunches()).defaultBunchId).toBe(CANDIDATE);
  });

  it.each([
    ['나간', 'leave'],
    ['내보내진', 'removed'],
  ] as const)(
    '%s 뒤 이동이 늦게 끝나도 그사이 고른 번치를 지금 번치로 둔다',
    async (_name, kind) => {
      seedBunches();
      const { start, choose, currentId } = await renderHooks();
      const list = holdFirst('/api/members/me/bunches', answerNow);

      let moving: Promise<unknown> = Promise.resolve();
      act(() => void (moving = start[kind]()));
      await waitFor(() => expect(list.held).toBe(true));
      await act(choose);
      list.release();
      await act(() => moving);

      expect(currentId()).toBe(String(CHOSEN));
      expect((await getMyBunches()).defaultBunchId).toBe(CHOSEN);
    },
  );

  it('나간 뒤 이동이 늦게 실패해도 그사이 고른 번치를 지우지 않는다', async () => {
    seedBunches();
    const { start, choose, currentId } = await renderHooks();
    const profile = holdFirst('/api/members/me', () => fail(400, 'COMMON_400'));

    let moving: Promise<unknown> = Promise.resolve();
    act(() => void (moving = start.leave()));
    await waitFor(() => expect(profile.held).toBe(true));
    await act(choose);
    profile.release();
    await act(() => moving);

    expect(currentId()).toBe(String(CHOSEN));
  });

  it('이동보다 먼저 시작한 전환이 끝나지 않았어도 그 번치를 지금 번치로 둔다', async () => {
    seedBunches();
    const { start, choose, currentId } = await renderHooks();
    const list = holdFirst('/api/members/me/bunches', answerNow);
    const save = holdRequest('put', `/api/bunches/${CHOSEN}/last-used`);

    let choosing: Promise<unknown> = Promise.resolve();
    act(() => void (choosing = choose()));
    await waitFor(() => expect(save.held).toBe(true));
    let moving: Promise<unknown> = Promise.resolve();
    act(() => void (moving = start.removed()));
    await waitFor(() => expect(list.held).toBe(true));
    save.release();
    await act(() => choosing);
    list.release();
    await act(() => moving);

    expect(currentId()).toBe(String(CHOSEN));
    expect((await getMyBunches()).defaultBunchId).toBe(CHOSEN);
  });

  it('나가는 사이 시작한 전환이 실패하면 떠난 번치를 지금 번치로 남기지 않는다', async () => {
    seedBunches();
    const { start, choose, currentId } = await renderHooks();
    const leaving = holdRequest('post', '/api/bunches/:bunchId/leave');
    server.use(http.put(`/api/bunches/${CHOSEN}/last-used`, () => fail(500, 'COMMON_500')));

    let moving: Promise<unknown> = Promise.resolve();
    act(() => void (moving = start.leave()));
    await waitFor(() => expect(leaving.held).toBe(true));
    await act(() => choose().catch(() => undefined));
    expect(currentId()).toBe(String(MOCK_BUNCH_ID));
    leaving.release();
    await act(() => moving);

    await waitFor(() => expect(currentId()).toBe(String(MOCK_SECOND_BUNCH_ID)));
  });
});

describe('내 정보를 아직 못 받은 채 나가기', () => {
  // 내 정보 캐시가 비어 있는 채로 나간 뒤 서버에 남은 소속·기본 번치
  const leaveWithoutProfile = async (bunchId: string) => {
    const { myMembershipId, version } = toManagedMemberships(await getMemberships(bunchId));
    const client = createTestQueryClient();
    const { result } = renderHook(() => useDepartBunchMutation(), {
      wrapper: createQueryWrapper(client),
    });
    expect(client.getQueryData(sharedKeys.me())).toBeUndefined();

    await act(() =>
      result.current.mutateAsync({
        bunchId,
        departure: { kind: 'leave' },
        base: { actorMembershipId: myMembershipId, expectedMembershipVersion: version },
        idempotencyKey: 'leave-key',
      }),
    );

    const { activeBunches, defaultBunchId } = await getMyBunches();
    expect(activeBunches.some(({ bunch }) => String(bunch.id) === bunchId)).toBe(false);
    return defaultBunchId;
  };

  it('지금 번치에서 나갔고 서버가 고른 번치가 제한이면 이용할 수 있는 최근 번치로 옮긴다', async () => {
    seedBunches();

    expect(await leaveWithoutProfile(String(MOCK_BUNCH_ID))).toBe(CANDIDATE);
  });

  it('다른 번치에서 나갔으면 지금 번치를 바꾸지 않는다', async () => {
    // 지금 번치도 제한이면 이용할 수 있는 번치로 자동 이동할 조건이 됨
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map((bunch) =>
        bunch.id === MOCK_BUNCH_ID ? { ...bunch, suspension: { permanent: true } } : bunch,
      ),
    }));

    expect(await leaveWithoutProfile(String(MOCK_SUSPENDED_BUNCH_IDS.member))).toBe(MOCK_BUNCH_ID);
  });
});
