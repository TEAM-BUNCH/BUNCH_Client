import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StompConnectionOptions } from '../realtime/stompConnection';
import { useLivePollMs } from '../realtime/liveStatus';
import { sharedKeys } from './keys';
import { LiveRefresh, SIGNAL_INTERVAL_MS } from './LiveRefresh';
import { useClearPersistedQueriesWhen, usePersistedOwnerReady } from './persistence';
import { createQueryWrapper, createTestQueryClient } from './testing';

type FakeConnection = {
  options: StompConnectionOptions;
  handlers: Map<string, (_body: unknown) => void>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
};
const connections = vi.hoisted(() => [] as FakeConnection[]);
vi.mock('../realtime/stompConnection', () => ({
  createStompConnection: (options: StompConnectionOptions) => {
    const handlers: FakeConnection['handlers'] = new Map();
    const fake = { options, handlers, start: vi.fn(), stop: vi.fn() };
    connections.push(fake);
    return {
      ...fake,
      resume: vi.fn(),
      refresh: vi.fn(),
      subscribe: (destination: string, handler: (_body: unknown) => void) => {
        handlers.set(destination, handler);
        return () => undefined;
      },
    };
  },
}));
// 경로가 바뀌면 usePathname을 부른 컴포넌트만 다시 렌더
const pathname = vi.hoisted(() => ({ current: '/bunch', notify: () => {} }));
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  const subscribe = (notify: () => void) => {
    pathname.notify = notify;
    return () => {};
  };
  return { usePathname: () => useSyncExternalStore(subscribe, () => pathname.current) };
});
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

const TOPIC = '/topic/bunches/1';
const NOTIFICATIONS = '/user/queue/notifications';
let visibility: DocumentVisibilityState = 'visible';
const show = (next: DocumentVisibilityState) => {
  visibility = next;
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
};

// AuthGate처럼 서버가 확인한 회원을 알림(null이면 비로그인)
function App({ member }: { member: string | null }) {
  usePersistedOwnerReady(member ?? undefined);
  useClearPersistedQueriesWhen(member === null);
  return (
    <>
      <LiveRefresh />
      <output>{useLivePollMs()}</output>
    </>
  );
}

const setup = () => {
  const client = createTestQueryClient();
  client.setQueryData(sharedKeys.me(), { memberId: '7', bunch: { id: '1' } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const view = render(<App member="7" />, { wrapper: createQueryWrapper(client) });
  const refetched = () =>
    invalidate.mock.calls
      .filter(([filters]) => filters?.refetchType === 'active')
      .map(([filters]) => filters?.queryKey);
  const signal = (type: string, { bunchId = 1, destination = TOPIC } = {}) =>
    connections.at(-1)?.handlers.get(destination)?.({ type, bunchId });
  const setMe = (me: object) =>
    act(() => {
      client.setQueryData(sharedKeys.me(), me);
      vi.advanceTimersByTime(0);
    });
  return { ...view, client, invalidate, refetched, signal, setMe };
};

beforeEach(() => {
  vi.useFakeTimers();
  connections.length = 0;
  pathname.current = '/bunch';
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.stubEnv('NEXT_PUBLIC_WS_URL', 'wss://api.example.com/ws');
  vi.stubEnv('NEXT_PUBLIC_API_MOCKING', '');
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('LiveRefresh 연결', () => {
  it('지금 번치와 내 알림을 구독하고, 번치가 바뀌면 새로 연결하며, 사라지면 닫는다', () => {
    const { setMe, unmount } = setup();
    expect([...connections[0]!.handlers.keys()]).toEqual([TOPIC, NOTIFICATIONS]);
    expect(connections[0]!.start).toHaveBeenCalled();

    setMe({ memberId: '7', bunch: { id: '2' } });
    expect(connections[0]!.stop).toHaveBeenCalled();
    expect([...connections[1]!.handlers.keys()][0]).toBe('/topic/bunches/2');

    unmount();
    expect(connections[1]!.stop).toHaveBeenCalled();
  });

  it('비로그인이 되면 닫고, 같은 번치의 다른 회원이면 그 회원의 값으로 새로 연결한다', () => {
    const { rerender, setMe } = setup();

    rerender(<App member={null} />);
    expect(connections[0]!.stop).toHaveBeenCalled();

    // 이전 회원의 내 정보가 남아 있는 동안에는 연결하지 않음
    rerender(<App member="8" />);
    expect(connections).toHaveLength(1);
    setMe({ memberId: '8', bunch: { id: '1' } });
    expect(connections).toHaveLength(2);
  });

  it('내 정보를 지웠다 새로 받아도 화면을 옮기면 새 번치로 연결한다', () => {
    const { client, setMe } = setup();
    client.removeQueries({ queryKey: sharedKeys.me() });

    act(() => {
      pathname.current = '/feed';
      pathname.notify();
    });
    setMe({ memberId: '7', bunch: { id: '2' } });

    expect([...connections.at(-1)!.handlers.keys()][0]).toBe('/topic/bunches/2');
  });

  it('숨은 탭은 처음 보일 때 연결하고, 숨은 동안의 신호는 오래됨 표시만 한다', () => {
    visibility = 'hidden';
    const { invalidate, signal } = setup();
    expect(connections[0]!.start).not.toHaveBeenCalled();

    show('visible');
    expect(connections[0]!.start).toHaveBeenCalled();

    show('hidden');
    signal('PHOTO_CHANGED');
    expect(invalidate).toHaveBeenLastCalledWith({
      queryKey: sharedKeys.photoListPoll('1'),
      refetchType: 'none',
    });
  });

  it('연결된 동안만 확인 주기를 늘린다', () => {
    const { container } = setup();
    const pollMs = () => container.querySelector('output')?.textContent;
    expect(pollMs()).toBe('60000');

    act(() => connections[0]!.options.onStatus?.('connected'));
    expect(pollMs()).toBe('300000');
    act(() => connections[0]!.options.onStatus?.('reconnecting'));
    expect(pollMs()).toBe('60000');
  });
});

describe('LiveRefresh 신호', () => {
  it('연결되면 놓친 변경을 맞추려고 가벼운 조회를 다시 받는다', () => {
    const { refetched } = setup();

    connections[0]!.options.onConnected?.(false);

    expect(refetched()).toEqual([
      sharedKeys.bunchNotifications('1'),
      sharedKeys.bunchHome('1'),
      sharedKeys.myBunches(),
      sharedKeys.draftBundles('1'),
      sharedKeys.bunchMemberships('1'),
      sharedKeys.bunchMembers('1'),
      sharedKeys.photoListPoll('1'),
    ]);
  });

  const members = [
    sharedKeys.bunchHome('1'),
    sharedKeys.bunchMemberships('1'),
    sharedKeys.bunchMembers('1'),
  ];
  it.each([
    ['BUNCH_HOME_CHANGED', [sharedKeys.bunchHome('1'), sharedKeys.draftBundles('1')]],
    ['BUNDLE_PUBLISHED', [sharedKeys.bunchHome('1'), sharedKeys.draftBundles('1')]],
    ['MEMBER_JOINED', members],
    ['MEMBER_LEFT', members],
    ['PHOTO_CHANGED', [sharedKeys.photoListPoll('1')]],
    ['UNKNOWN', []],
  ])('%s 신호는 관련 조회만 다시 받는다', (type, expected) => {
    const { refetched, signal } = setup();

    signal(type);

    expect(refetched()).toEqual(expected);
  });

  it('완성된 번들과 전환 목록은 오래됨 표시만 하고, 지금 번치를 정하는 내 정보는 건드리지 않는다', () => {
    const { client, signal } = setup();
    client.setQueryData(sharedKeys.publishedBundles('1'), []);
    client.setQueryData(sharedKeys.myBunches(), {});

    signal('BUNCH_HOME_CHANGED');

    const invalidated = (queryKey: readonly unknown[]) =>
      client.getQueryState(queryKey)?.isInvalidated;
    expect(invalidated(sharedKeys.publishedBundles('1'))).toBe(true);
    expect(invalidated(sharedKeys.myBunches())).toBe(true);
    expect(invalidated(sharedKeys.me())).toBe(false);
  });

  it('알림 신호는 알림과 읽지 않은 수를 다시 받고, 번치가 여럿이어도 전환 목록은 한 번만 받는다', () => {
    const { refetched, signal } = setup();

    signal('NOTIFICATION_CREATED', { destination: NOTIFICATIONS });
    signal('NOTIFICATION_CREATED', { destination: NOTIFICATIONS, bunchId: 2 });

    expect(refetched()).toEqual([
      sharedKeys.bunchNotifications('1'),
      sharedKeys.bunchHome('1'),
      sharedKeys.myBunches(),
      sharedKeys.bunchNotifications('2'),
      sharedKeys.bunchHome('2'),
    ]);
  });

  it('다른 번치의 신호는 무시하고, 모양이 다르면 던져 연결이 보고하게 한다', () => {
    const { invalidate, signal } = setup();

    signal('PHOTO_CHANGED', { bunchId: 2 });
    expect(() => connections[0]!.handlers.get(TOPIC)?.({ type: 'PHOTO_CHANGED' })).toThrow();

    expect(invalidate).not.toHaveBeenCalled();
  });

  it('같은 데이터의 신호가 이어지면 바로 한 번, 간격이 끝날 때 한 번만 다시 받는다', () => {
    const { refetched, signal } = setup();

    signal('PHOTO_CHANGED');
    signal('PHOTO_CHANGED');
    signal('PHOTO_CHANGED');
    expect(refetched()).toHaveLength(1);

    vi.advanceTimersByTime(SIGNAL_INTERVAL_MS);
    expect(refetched()).toHaveLength(2);
    vi.advanceTimersByTime(SIGNAL_INTERVAL_MS * 2);
    expect(refetched()).toHaveLength(2);
  });

  it('첫 받기 중에 온 신호는 간격이 끝날 때 한 번 더 받는다', async () => {
    const { client, refetched, signal } = setup();
    let finish = (_drafts: string[]) => {};
    const first = client.fetchQuery({
      queryKey: [...sharedKeys.draftBundles('1'), 'list'],
      queryFn: () => new Promise<string[]>((resolve) => (finish = resolve)),
    });
    await vi.advanceTimersByTimeAsync(0);

    signal('BUNCH_HOME_CHANGED');
    finish([]);
    await first;
    vi.advanceTimersByTime(SIGNAL_INTERVAL_MS * 2);

    const drafts = refetched().filter((key) => key?.join() === sharedKeys.draftBundles('1').join());
    expect(drafts).toHaveLength(2);
  });

  it('사라지면 대기 중이던 다시 받기도 멈춘다', () => {
    const { refetched, signal, unmount } = setup();
    signal('PHOTO_CHANGED');
    signal('PHOTO_CHANGED');

    unmount();
    vi.advanceTimersByTime(SIGNAL_INTERVAL_MS);

    expect(refetched()).toHaveLength(1);
  });

  it('번치를 전환하는 중의 신호는 전환이 끝난 뒤 다시 받는다', async () => {
    const { client, refetched, signal } = setup();
    let finish = () => {};
    const switching = client
      .getMutationCache()
      .build(client, {
        mutationKey: sharedKeys.switchBunch(),
        mutationFn: () => new Promise<void>((resolve) => (finish = resolve)),
      })
      .execute(undefined);
    await vi.advanceTimersByTimeAsync(0);

    signal('PHOTO_CHANGED');
    vi.advanceTimersByTime(SIGNAL_INTERVAL_MS);
    expect(refetched()).toEqual([]);

    finish();
    await switching;
    vi.advanceTimersByTime(SIGNAL_INTERVAL_MS);
    expect(refetched()).toEqual([sharedKeys.photoListPoll('1')]);
  });
});
