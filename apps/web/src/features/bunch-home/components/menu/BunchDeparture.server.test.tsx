import type * as DesignSystem from '@app/design-system';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, getResponse, http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemberRole } from '@/mocks/db/types';
import type { getMyProfile } from '@/shared/api/myProfile';
import { mockDb } from '@/mocks/db';
import {
  MOCK_BUNCH_ID,
  MOCK_MEMBER_IDS,
  MOCK_MY_MEMBER_ID,
  MOCK_SECOND_BUNCH_ID,
  MOCK_SUSPENDED_BUNCH_IDS,
} from '@/mocks/db/seed';
import { membershipHandlers } from '@/mocks/handlers/memberships';
import { fail } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { getMyBunches } from '@/shared/api/myBunches';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { noAvailableBunch } from '../../lib/noAvailableBunch';
import { bunchHomeQueryOptions } from '../../queries/bunchHome';
import { membershipsQueryOptions } from '../../queries/memberships';
import { BunchHome } from '../home/BunchHome';
import { BunchDelete } from './BunchDelete';
import { BunchLeave } from './BunchLeave';
import { BunchMenu } from './BunchMenu';

const back = vi.fn();
const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ back, replace, push }) }));

const toastAfterNavigation = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/navigation/toastAfterNavigation', () => ({ toastAfterNavigation }));

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
  noAvailableBunch.setConfirmed(null);
});
// 단언이 실패해도 다음 테스트로 listener·spy가 넘어가지 않게
afterEach(() => {
  vi.restoreAllMocks();
  server.events.removeAllListeners();
  onlineManager.setOnline(true);
});

const NEXT_BUNCH_ID = String(MOCK_SECOND_BUNCH_ID);
// 다음 기본 번치(퇴근런클럽)의 홈·멤버를 미리 받아 둠: 고정하지 않았다면 기본 번치가 바뀌는 즉시 그 번치로 그려짐
const preloadNextBunch = (client: QueryClient) =>
  Promise.all([
    client.prefetchQuery(bunchHomeQueryOptions(NEXT_BUNCH_ID)),
    client.prefetchQuery(membershipsQueryOptions(NEXT_BUNCH_ID)),
  ]);
// 기본 번치가 다음 번치로 바뀐 것을 관찰하고 그 갱신의 렌더를 끝냄
const nextBunchObserved = async (client: QueryClient) => {
  await waitFor(() =>
    expect(
      client.getQueryData<Awaited<ReturnType<typeof getMyProfile>>>(sharedKeys.me())?.bunch?.id,
    ).toBe(NEXT_BUNCH_ID),
  );
  await act(async () => {});
};

// 시연 회원(큐시즘)의 기본 번치(여행쥬아) 역할을 바꿈. 메인 관리자로 만들면 원래 메인 관리자(지예)는 일반 멤버
const setMyRole = (role: MemberRole) =>
  mockDb.update((state) => ({
    ...state,
    memberships: state.memberships.map((item) => {
      if (item.bunchId !== MOCK_BUNCH_ID) return item;
      if (item.memberId === MOCK_MY_MEMBER_ID) return { ...item, role };
      if (role === 'OWNER' && item.memberId === MOCK_MEMBER_IDS.admin) {
        return { ...item, role: 'MEMBER' };
      }
      return item;
    }),
  }));
const lift = (bunchId: number) =>
  mockDb.update((state) => ({
    ...state,
    bunches: state.bunches.map(({ suspension, ...bunch }) =>
      bunch.id === bunchId || !suspension ? bunch : { ...bunch, suspension },
    ),
  }));
const renderWithQuery = (ui: React.ReactElement, client = createTestQueryClient()) => ({
  client,
  ...render(ui, { wrapper: createQueryWrapper(client) }),
});
// 들어온 길만큼 기록을 쌓아 「돌아갈 기록이 있음」 상태로 둠
const stackHistory = (count: number) => {
  for (let i = 0; i < count; i += 1) window.history.pushState({}, '', `/step-${i}`);
};
const myMembership = (bunchId = MOCK_BUNCH_ID) =>
  mockDb
    .get()
    .memberships.find((item) => item.bunchId === bunchId && item.memberId === MOCK_MY_MEMBER_ID);

describe('BunchMenu 서버 나가기', () => {
  it('기본 번치의 내 역할로 메뉴를 보여 준다', async () => {
    renderWithQuery(<BunchMenu />);

    await screen.findByRole('button', { name: '번치 나가기' });
    expect(screen.getAllByRole('listitem').map((item) => item.textContent?.trim())).toEqual([
      '멤버 관리',
      '멤버 초대',
      '차단 목록',
      '번치 나가기',
    ]);
  });

  it('돌아갈 기록이 없으면 뒤로 가기가 번치 홈으로 바꾼다', async () => {
    const user = userEvent.setup();
    renderWithQuery(<BunchMenu />);

    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));

    expect(back).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.home);
  });

  it('나가기를 확인하면 서버에서 나간 뒤 번치 탭으로 돌아가 토스트를 띄운다', async () => {
    const user = userEvent.setup();
    stackHistory(1);
    const { client } = renderWithQuery(<BunchMenu />);
    await preloadNextBunch(client);

    await user.click(await screen.findByRole('button', { name: '번치 나가기' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(toastAfterNavigation).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.left('여행쥬아'));
    expect(myMembership()).toBeUndefined();
    await nextBunchObserved(client);
    // 나가는 동안 다음 기본 번치(퇴근런클럽)로 화면을 바꾸지 않음
    expect(replace).not.toHaveBeenCalled();
  });

  it('나가지 못하면 안내하고 그 자리에 남는다', async () => {
    server.use(http.post('/api/bunches/:bunchId/leave', () => fail(500, 'COMMON_500')));
    const user = userEvent.setup();
    renderWithQuery(<BunchMenu />);

    await user.click(await screen.findByRole('button', { name: '번치 나가기' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.leaveFailed));
    expect(back).not.toHaveBeenCalled();
    expect(myMembership()).toBeDefined();
  });

  it('마지막 번치에서 나가면 다른 번치로 가지 않고 번치 탭이 번치 없음 화면이다', async () => {
    // 다른 번치(퇴근런클럽·이용 제한된 번치)에서는 미리 빠져 여행쥬아만 남김(남은 번치가 모두 제한인 5.2.7은 #917)
    mockDb.update((state) => ({
      ...state,
      memberships: state.memberships.filter(
        (item) => item.bunchId === MOCK_BUNCH_ID || item.memberId !== MOCK_MY_MEMBER_ID,
      ),
    }));
    const user = userEvent.setup();
    stackHistory(1);
    const { client, unmount } = renderWithQuery(<BunchMenu />);

    await user.click(await screen.findByRole('button', { name: '번치 나가기' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(
      client.getQueryData<Awaited<ReturnType<typeof getMyProfile>>>(sharedKeys.me())?.bunch,
    ).toBeNull();
    expect(replace).not.toHaveBeenCalled();
    // 되돌아간 번치 탭(같은 캐시)
    unmount();
    renderWithQuery(<BunchHome />, client);
    expect(
      await screen.findByRole('heading', { name: '참여 중인 번치가 없어요' }),
    ).toBeInTheDocument();
  });

  it('처음부터 불러오지 못하면 오류 화면에서도 번치 홈으로 돌아갈 수 있다', async () => {
    server.use(http.get('/api/bunches/:bunchId/memberships', () => fail(500, 'COMMON_500')));
    const user = userEvent.setup();
    stackHistory(1);
    renderWithQuery(<BunchMenu />);

    await screen.findByRole('button', { name: '다시 시도' });
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));

    expect(back).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  it('실패 뒤 같은 나가기를 다시 보내면 같은 멱등 키를 쓴다(응답만 못 받은 경우 처음 응답을 받게)', async () => {
    server.use(
      http.post('/api/bunches/:bunchId/leave', () => fail(500, 'COMMON_500'), { once: true }),
    );
    const keys: (string | null)[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/leave')) keys.push(request.headers.get('Idempotency-Key'));
    });
    const user = userEvent.setup();
    stackHistory(1);
    renderWithQuery(<BunchMenu />);
    const leave = async () => {
      await user.click(await screen.findByRole('button', { name: '번치 나가기' }));
      const dialog = await screen.findByRole('alertdialog');
      await user.click(within(dialog).getByRole('button', { name: '나가기' }));
    };

    await leave();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.leaveFailed));
    await leave();

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });
});

describe('BunchLeave 서버 메인 관리자 나가기', () => {
  it('새 관리자를 지정하고 나가면 그 멤버가 메인 관리자가 되고 두 칸 뒤로 돌아간다', async () => {
    setMyRole('OWNER');
    const user = userEvent.setup();
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    stackHistory(2);
    const { client } = renderWithQuery(<BunchLeave />);
    await preloadNextBunch(client);

    // 후보는 나를 뺀 이름순
    await screen.findByRole('radio', { name: '경진' });
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    await user.click(screen.getByRole('radio', { name: '수인' }));
    await user.click(screen.getByRole('button', { name: '관리자로 지정하기' }));
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: '나가기' }));

    await waitFor(() => expect(go).toHaveBeenCalledWith(-2));
    expect(toastAfterNavigation).toHaveBeenCalledWith(
      BUNCH_HOME_MESSAGES.transferredAndLeft('수인'),
    );
    expect(myMembership()).toBeUndefined();
    expect(
      mockDb
        .get()
        .memberships.find(
          (item) => item.bunchId === MOCK_BUNCH_ID && item.memberId === MOCK_MEMBER_IDS.memberC,
        )?.role,
    ).toBe('OWNER');
    await nextBunchObserved(client);
    // 다음 번치에서는 일반 멤버라, 고정하지 않았다면 더보기 메뉴로 돌려보냈을 것
    expect(replace).not.toHaveBeenCalled();
  });

  it('메인 관리자가 아니면 더보기 메뉴로 돌려보낸다', async () => {
    renderWithQuery(<BunchLeave />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.menu));
  });
});

describe('BunchDelete 서버 삭제', () => {
  it('메인 관리자가 아니면 더보기 메뉴로 돌려보낸다', async () => {
    renderWithQuery(<BunchDelete step="info" />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.menu));
  });

  it('안내의 「다음」은 확인 문구 입력 화면으로 간다', async () => {
    setMyRole('OWNER');
    renderWithQuery(<BunchDelete step="info" />);

    await userEvent.click(await screen.findByRole('button', { name: '다음' }));

    expect(push).toHaveBeenCalledWith(BUNCH_HOME_PATHS.deleteConfirmOf(String(MOCK_BUNCH_ID)));
  });

  it('소속 멤버는 나를 맨 앞에 「(나)」로 보여 준다', async () => {
    setMyRole('OWNER');
    renderWithQuery(<BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />);

    expect(await screen.findByText(/^큐시즘\(나\), /)).toBeInTheDocument();
  });

  it('확인 문구를 넣고 삭제하면 한 번만 보내고 세 칸 뒤로 돌아가 토스트를 띄운다', async () => {
    setMyRole('OWNER');
    const requests = vi.fn();
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/deletion')) requests();
    });
    const user = userEvent.setup();
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    stackHistory(3);
    const { client } = renderWithQuery(
      <BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />,
    );
    await preloadNextBunch(client);

    // 처리 중의 연타
    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    const deleteButton = screen.getByRole('button', { name: '삭제하기' });
    await user.click(deleteButton);
    await user.click(deleteButton);

    await waitFor(() => expect(go).toHaveBeenCalledWith(-3));
    expect(go).toHaveBeenCalledTimes(1);
    expect(requests).toHaveBeenCalledTimes(1);
    expect(toastAfterNavigation).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleted('여행쥬아'));
    expect(mockDb.get().bunches.some((bunch) => bunch.id === MOCK_BUNCH_ID)).toBe(false);
    await nextBunchObserved(client);
    // 빠지는 화면은 다음 번치가 아니라 삭제한 번치를 그대로 보여 줌
    expect(screen.getByText('여행쥬아')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('확인 화면의 대상이 지금 번치와 다르면 삭제하지 않고 안내로 돌려보낸다', async () => {
    setMyRole('OWNER');
    // 안내를 연 뒤 다른 번치로 바뀐 경우(삭제 뒤 앞으로 가기 포함)
    renderWithQuery(<BunchDelete step="confirm" targetId={NEXT_BUNCH_ID} />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.delete));
    expect(screen.queryByRole('textbox', { name: '확인 문구 입력' })).toBeNull();
  });

  // 삭제 요청마다 보낸 멱등 키를 모음
  const recordDeletionKeys = () => {
    const keys: (string | null)[] = [];
    server.events.on('request:start', ({ request }) => {
      if (request.url.endsWith('/deletion')) keys.push(request.headers.get('Idempotency-Key'));
    });
    return keys;
  };

  it('지워졌는데 응답을 못 받으면(BFF 502) 같은 멱등 키로 한 번 더 보내 결과를 받는다(#1016)', async () => {
    setMyRole('OWNER');
    server.use(
      http.post(
        '/api/bunches/:bunchId/deletion',
        async ({ request }) => {
          // 서버는 삭제를 마쳤고 응답만 시간 초과
          const handled = await getResponse(membershipHandlers, request);
          expect(handled?.status).toBe(200);
          return fail(502, 'BFF_UPSTREAM_UNAVAILABLE');
        },
        { once: true },
      ),
    );
    const keys = recordDeletionKeys();
    const user = userEvent.setup();
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    stackHistory(3);
    renderWithQuery(<BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />);

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(go).toHaveBeenCalledWith(-3));
    // 화면이 빠질 때까지 덮개 유지
    expect(document.querySelector('[data-page-loading]')).not.toBeNull();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(toast).not.toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleteFailed);
    expect(toastAfterNavigation).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleted('여행쥬아'));
  });

  it('기다리는 동안 누르기를 막고 삭제 중임을 알린다', async () => {
    setMyRole('OWNER');
    server.use(
      http.post('/api/bunches/:bunchId/deletion', async () => {
        await delay(200);
        return fail(403, 'AUTH_001');
      }),
    );
    const user = userEvent.setup();
    renderWithQuery(<BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />);

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    expect(await screen.findByText(BUNCH_HOME_MESSAGES.deleting)).toHaveAttribute('role', 'status');
    // 1초 전에는 보이지 않게 막기만 함
    expect(document.querySelector('[data-page-loading="blocking"]')).toHaveFocus();
    expect(screen.getByRole('button', { name: '삭제하기' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await waitFor(() => expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleteFailed));
    expect(document.querySelector('[data-page-loading]')).toBeNull();
    expect(screen.queryByText(BUNCH_HOME_MESSAGES.deleting)).toBeNull();
    expect(screen.getByRole('button', { name: '삭제하기' })).toHaveFocus();
  });

  it('연결이 끊겨 있으면 삭제를 보류하지 않고 바로 실패를 안내한다', async () => {
    setMyRole('OWNER');
    server.use(http.post('/api/bunches/:bunchId/deletion', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderWithQuery(<BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />);

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    act(() => onlineManager.setOnline(false));
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleteFailed));
    expect(document.querySelector('[data-page-loading]')).toBeNull();
  });

  it('다시 보내도 삭제하지 못하면 더 보내지 않고 안내한 뒤 그 자리에 남는다', async () => {
    setMyRole('OWNER');
    server.use(http.post('/api/bunches/:bunchId/deletion', () => fail(500, 'COMMON_500')));
    const keys = recordDeletionKeys();
    const user = userEvent.setup();
    renderWithQuery(<BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />);

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleteFailed));
    expect(keys).toHaveLength(2);
    expect(mockDb.get().bunches.some((bunch) => bunch.id === MOCK_BUNCH_ID)).toBe(true);
  });

  it('삭제하는 사이 메인 관리자가 아니게 됐으면(AUTH_002) 더보기로 돌아가 권한 변경 안내를 보인다', async () => {
    setMyRole('OWNER');
    server.use(
      http.post('/api/bunches/:bunchId/deletion', () => {
        // 그 사이 다른 기기에서 메인 관리자를 넘긴 경우
        setMyRole('MEMBER');
        return fail(403, 'AUTH_002');
      }),
    );
    const keys = recordDeletionKeys();
    const user = userEvent.setup();
    renderWithQuery(<BunchDelete step="confirm" targetId={String(MOCK_BUNCH_ID)} />);

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    await waitFor(() =>
      expect(toastAfterNavigation).toHaveBeenCalledWith(
        BUNCH_HOME_MESSAGES.memberManagePermissionChanged,
      ),
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.menu));
    expect(toast).not.toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleteFailed);
    // 확정 거절은 다시 보내지 않음
    expect(keys).toHaveLength(1);
  });
});

// 전환 시트의 이용 제한 안내에서 온 지금 번치가 아닌 번치(기능명세 5.2.5): 큐시즘 밋업(메인 관리자)·홍대 먹짱(혼자)
describe('전환 시트에서 온 이용 제한된 번치의 지정·삭제', () => {
  const OWNED = String(MOCK_SUSPENDED_BUNCH_IDS.owner);
  const ALONE = String(MOCK_SUSPENDED_BUNCH_IDS.alone);
  /** 전환 시트를 연 화면(기록 `steps`칸)에서 안내를 거쳐 들어옴 */
  const enterFromSwitcher = (steps: number) => stackHistory(steps);

  it('관리자 지정 화면은 그 번치의 멤버를 후보로 보이고, 뒤로 가면 시트 없이 들어온 화면으로 돌아간다', async () => {
    enterFromSwitcher(1);
    renderWithQuery(<BunchLeave targetId={OWNED} />);

    await screen.findByRole('radio', { name: '수인' });
    // 큐시즘 밋업의 다른 멤버 은우·수인만(지금 번치 여행쥬아의 멤버가 아님)
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByRole('radio', { name: '경진' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }));

    expect(back).toHaveBeenCalledTimes(1);
  });

  it('지정하고 나가면 들어온 화면으로 한 칸 돌아가 토스트를 띄우고, 지금 번치는 그대로다', async () => {
    const user = userEvent.setup();
    enterFromSwitcher(1);
    const { client } = renderWithQuery(<BunchLeave targetId={OWNED} />);

    await user.click(await screen.findByRole('radio', { name: '수인' }));
    await user.click(screen.getByRole('button', { name: '관리자로 지정하기' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: '나가기' }),
    );

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(toastAfterNavigation).toHaveBeenCalledWith(
      BUNCH_HOME_MESSAGES.transferredAndLeft('수인'),
    );
    expect(myMembership(MOCK_SUSPENDED_BUNCH_IDS.owner)).toBeUndefined();
    await waitFor(() =>
      expect(
        client.getQueryData<Awaited<ReturnType<typeof getMyProfile>>>(sharedKeys.me())?.bunch?.id,
      ).toBe(String(MOCK_BUNCH_ID)),
    );
  });

  it('그사이 지금 번치도 제한됐어도 지금 번치를 바꾸지 않는다(탭의 안내 5.2.6이 맡음)', async () => {
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map((bunch) =>
        bunch.id === MOCK_BUNCH_ID ? { ...bunch, suspension: { permanent: true } } : bunch,
      ),
    }));
    const user = userEvent.setup();
    enterFromSwitcher(1);
    renderWithQuery(<BunchLeave targetId={OWNED} />);

    await user.click(await screen.findByRole('radio', { name: '수인' }));
    await user.click(screen.getByRole('button', { name: '관리자로 지정하기' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: '나가기' }),
    );

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect((await getMyBunches()).defaultBunchId).toBe(MOCK_BUNCH_ID);
    expect(noAvailableBunch.confirmedBunchId()).toBeNull();
  });

  it('다음 번치를 저장한 뒤 내 정보를 못 받으면 제한된 번치를 남기지 않고 다시 받게 한다', async () => {
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map((bunch) =>
        bunch.id === MOCK_SECOND_BUNCH_ID ? { ...bunch, suspension: { permanent: true } } : bunch,
      ),
    }));
    // 여행쥬아 다음 최근 번치가 제한됨: 그다음 번치를 저장한 뒤의 내 정보 조회만 실패
    const [, , third] = (await getMyBunches()).activeBunches;
    lift(Number(third?.bunch.id));
    server.use(
      http.put('/api/bunches/:id/last-used', () => {
        server.use(http.get('/api/members/me', () => fail(400, 'COMMON_001')));
      }),
    );
    const user = userEvent.setup();
    const { client } = renderWithQuery(<BunchMenu />);
    await user.click(await screen.findByRole('button', { name: '번치 나가기' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '나가기' }),
    );

    await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalled());
    expect(
      client.getQueryData<Awaited<ReturnType<typeof getMyProfile>>>(sharedKeys.me())?.bunch?.id,
    ).not.toBe(NEXT_BUNCH_ID);
  });

  it('삭제 안내는 그 번치 이름을 보이고 「다음」은 전환 시트 표시를 단 확인 화면으로 간다', async () => {
    enterFromSwitcher(0);
    renderWithQuery(<BunchDelete step="info" targetId={ALONE} fromSwitcher />);

    expect(await screen.findByText(/홍대 먹짱/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '다음' }));

    expect(push).toHaveBeenCalledWith(
      BUNCH_HOME_PATHS.deleteConfirmOf(ALONE, { fromSwitcher: true }),
    );
  });

  it('확인 문구를 넣고 삭제하면 두 칸 뒤(시트를 연 화면)로 돌아가 토스트를 띄운다', async () => {
    const user = userEvent.setup();
    const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
    enterFromSwitcher(2);
    renderWithQuery(<BunchDelete step="confirm" targetId={ALONE} fromSwitcher />);

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(go).toHaveBeenCalledWith(-2));
    expect(toastAfterNavigation).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleted('홍대 먹짱'));
    expect(mockDb.get().bunches.some((bunch) => bunch.id === MOCK_SUSPENDED_BUNCH_IDS.alone)).toBe(
      false,
    );
    // 지금 번치와 다른 대상이어도 안내로 돌려보내지 않음
    expect(replace).not.toHaveBeenCalled();
  });

  it('삭제한 뒤 목록 다시 받기가 실패해도 삭제한 번치는 목록 캐시에 남지 않는다', async () => {
    const user = userEvent.setup();
    vi.spyOn(window.history, 'go').mockImplementation(() => {});
    enterFromSwitcher(2);
    const { client } = renderWithQuery(
      <BunchDelete step="confirm" targetId={ALONE} fromSwitcher />,
    );

    await user.type(await screen.findByRole('textbox', { name: '확인 문구 입력' }), '삭제하기');
    server.use(http.get('/api/members/me/bunches', () => fail(500, 'COMMON_500')));
    await user.click(screen.getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalled());
    const names = client
      .getQueryData<Awaited<ReturnType<typeof getMyBunches>>>(sharedKeys.myBunches())
      ?.activeBunches.map(({ bunch }) => bunch.name);
    expect(names).not.toContain('홍대 먹짱');
  });

  it('메인 관리자가 아니면 들어온 화면으로 돌려보낸다', async () => {
    enterFromSwitcher(1);
    renderWithQuery(
      <BunchDelete step="info" targetId={String(MOCK_SUSPENDED_BUNCH_IDS.member)} fromSwitcher />,
    );

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(replace).not.toHaveBeenCalled();
  });

  it('주소의 번치가 이용 제한된 번치가 아니면(소속인 보통 번치) 들어온 화면으로 돌려보낸다', async () => {
    enterFromSwitcher(1);
    renderWithQuery(<BunchLeave targetId={NEXT_BUNCH_ID} />);

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('전환 목록으로 이용 제한된 번치임을 확인하기 전에는 멤버 목록이 와도 후보를 보이지 않는다', async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(
      http.get('/api/members/me/bunches', async () => {
        await gate;
      }),
    );
    enterFromSwitcher(1);
    const { client } = renderWithQuery(<BunchLeave targetId={OWNED} />);

    await waitFor(() =>
      expect(client.getQueryData(membershipsQueryOptions(OWNED).queryKey)).toBeDefined(),
    );
    expect(screen.queryByRole('radio')).toBeNull();

    act(() => release());
    await screen.findByRole('radio', { name: '수인' });
  });

  it('저장된 옛 목록에 이용 제한이 없어도 다시 받는 동안 떠나지 않고, 제한으로 오면 그린다', async () => {
    const client = createTestQueryClient();
    const saved = await getMyBunches();
    client.setQueryData(
      sharedKeys.myBunches(),
      {
        ...saved,
        activeBunches: saved.activeBunches.map((item) =>
          String(item.bunch.id) === OWNED ? { ...item, suspension: null } : item,
        ),
      },
      { updatedAt: 0 },
    );
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // 응답 없이 끝나면 기본 처리기로 넘어감
    server.use(
      http.get('/api/members/me/bunches', async () => {
        await gate;
      }),
    );
    enterFromSwitcher(1);
    renderWithQuery(<BunchLeave targetId={OWNED} />, client);

    await waitFor(() =>
      expect(client.getQueryData(membershipsQueryOptions(OWNED).queryKey)).toBeDefined(),
    );
    expect(back).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();

    act(() => release());
    await screen.findByRole('radio', { name: '수인' });
    expect(back).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it('저장된 옛 목록에 이용 제한이 없고 다시 받기도 실패하면 오류 화면을 보이고, 다시 시도하면 그린다', async () => {
    const client = createTestQueryClient();
    const saved = await getMyBunches();
    client.setQueryData(
      sharedKeys.myBunches(),
      {
        ...saved,
        activeBunches: saved.activeBunches.map((item) =>
          String(item.bunch.id) === OWNED ? { ...item, suspension: null } : item,
        ),
      },
      { updatedAt: 0 },
    );
    server.use(http.get('/api/members/me/bunches', () => fail(500, 'COMMON_500'), { once: true }));
    enterFromSwitcher(1);
    renderWithQuery(<BunchLeave targetId={OWNED} />, client);

    await userEvent.click(await screen.findByRole('button', { name: '다시 시도' }));

    await screen.findByRole('radio', { name: '수인' });
    expect(back).not.toHaveBeenCalled();
  });

  it('전환 목록을 받지 못하면 오류 화면을 보이고, 다시 시도하면 그린다', async () => {
    server.use(http.get('/api/members/me/bunches', () => fail(500, 'COMMON_500'), { once: true }));
    enterFromSwitcher(1);
    renderWithQuery(<BunchLeave targetId={OWNED} />);

    await userEvent.click(await screen.findByRole('button', { name: '다시 시도' }));

    await screen.findByRole('radio', { name: '수인' });
  });

  it('주소의 번치가 소속 번치 목록에 없으면 삭제 안내를 그리지 않고 돌려보낸다', async () => {
    enterFromSwitcher(1);
    renderWithQuery(<BunchDelete step="info" targetId="999999" fromSwitcher />);

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: '다음' })).toBeNull();
  });

  it('이용 제한된 번치라도 다른 멤버가 있으면 삭제 안내를 그리지 않고 돌려보낸다(기능명세 5.9.1)', async () => {
    enterFromSwitcher(1);
    renderWithQuery(<BunchDelete step="info" targetId={OWNED} fromSwitcher />);

    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/큐시즘 밋업/)).toBeNull();
  });
});

describe('떠난 뒤 옮길 번치에서 이용 제한된 번치를 뺌(기능명세 5.8.3·5.9.3)', () => {
  const suspendBunches = (ids: readonly number[]) =>
    mockDb.update((state) => ({
      ...state,
      bunches: state.bunches.map((bunch) =>
        ids.includes(bunch.id) ? { ...bunch, suspension: { permanent: true } } : bunch,
      ),
    }));
  // 「빵순이들」을 여행쥬아 다음으로 최근에 쓴 번치로 만듦(서버는 제한과 상관없이 이 번치를 고름)
  const makeSuspendedRecent = () =>
    mockDb.update((state) => ({
      ...state,
      memberships: state.memberships.map((item) =>
        item.bunchId === MOCK_SUSPENDED_BUNCH_IDS.member && item.memberId === MOCK_MY_MEMBER_ID
          ? { ...item, lastUsedAt: '2026-10-15T09:00:00.000Z' }
          : item,
      ),
    }));
  const leaveFromMenu = async () => {
    const { client } = renderWithQuery(<BunchMenu />);
    await userEvent.click(await screen.findByRole('button', { name: '번치 나가기' }));
    await userEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '나가기' }),
    );
    await waitFor(() => expect(myMembership(MOCK_BUNCH_ID)).toBeUndefined());
    await waitFor(() => expect(toastAfterNavigation).toHaveBeenCalled());
    return client.getQueryData<Awaited<ReturnType<typeof getMyProfile>>>(sharedKeys.me())?.bunch
      ?.id;
  };

  it('나간 뒤 가장 최근 번치가 제한이면 이용할 수 있는 최근 번치로 옮기고 저장한다', async () => {
    makeSuspendedRecent();

    expect(await leaveFromMenu()).toBe(NEXT_BUNCH_ID);
    expect((await getMyBunches()).defaultBunchId).toBe(MOCK_SECOND_BUNCH_ID);
    expect(noAvailableBunch.confirmedBunchId()).toBeNull();
  });

  it('남은 번치가 모두 제한이면 안내 없이 이용할 수 있는 번치 없음 화면이 되게 한다', async () => {
    suspendBunches([MOCK_SECOND_BUNCH_ID]);

    expect(await leaveFromMenu()).toBe(NEXT_BUNCH_ID);
    expect(noAvailableBunch.confirmedBunchId()).not.toBeNull();
  });

  it('5.2.6 안내에서 온 관리자 지정·삭제가 끝나면 들어온 화면 대신 번치 탭으로 간다', async () => {
    const makeCurrent = (bunchId: number) =>
      mockDb.update((state) => ({
        ...state,
        memberships: state.memberships.map((item) =>
          item.bunchId === bunchId && item.memberId === MOCK_MY_MEMBER_ID
            ? { ...item, lastUsedAt: '2027-01-01T00:00:00.000Z' }
            : item,
        ),
      }));
    makeCurrent(MOCK_SUSPENDED_BUNCH_IDS.owner);
    const user = userEvent.setup();
    const { unmount } = renderWithQuery(
      <BunchLeave targetId={String(MOCK_SUSPENDED_BUNCH_IDS.owner)} />,
    );
    await user.click(await screen.findByRole('radio', { name: '수인' }));
    await user.click(screen.getByRole('button', { name: '관리자로 지정하기' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: '나가기' }),
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.home));
    expect(toastAfterNavigation).toHaveBeenCalledWith(
      BUNCH_HOME_MESSAGES.transferredAndLeft('수인'),
    );
    expect(back).not.toHaveBeenCalled();
    unmount();

    replace.mockClear();
    makeCurrent(MOCK_SUSPENDED_BUNCH_IDS.alone);
    renderWithQuery(
      <BunchDelete step="confirm" targetId={String(MOCK_SUSPENDED_BUNCH_IDS.alone)} fromSwitcher />,
    );
    await user.type(await screen.findByRole('textbox'), '삭제하기');
    await user.click(screen.getByRole('button', { name: /삭제/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(BUNCH_HOME_PATHS.home));
    expect(toastAfterNavigation).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.deleted('홍대 먹짱'));
  });
});
