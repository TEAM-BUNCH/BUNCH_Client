import { renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryClient } from '@/shared/query/queryClient';
import { createQueryWrapper } from '@/shared/query/testing';
import { sessionQueryOptions } from './session';
import { useMySuspension } from './suspension';

/** 앱 기본 재시도 정책을 켠 client(대기만 없앰)에 이용 제한 세션을 받아 둠 */
const retryingSuspendedClient = async () => {
  const client = createQueryClient();
  client.setDefaultOptions({
    queries: { ...client.getDefaultOptions().queries, retryDelay: 0 },
  });
  server.use(http.get('/api/members/me/onboarding', () => fail(403, 'USER_008')));
  await client.prefetchQuery(sessionQueryOptions());
  return client;
};

const countRequests = (path: string, respond: () => Response) => {
  const counter = { calls: 0 };
  server.use(
    http.get(path, () => {
      counter.calls += 1;
      return respond();
    }),
  );
  return counter;
};

describe('useMySuspension 재시도', () => {
  it('해제 확인 중 세션 다시 읽기가 실패하면 세션 query 재시도만 하고 제한 조회는 다시 보내지 않는다', async () => {
    const client = await retryingSuspendedClient();
    const suspension = countRequests('/api/members/me/suspension', () => ok(null as never));
    const session = countRequests('/api/members/me/onboarding', () => fail(503, 'COMMON_001'));

    const { result } = renderHook(() => useMySuspension(), {
      wrapper: createQueryWrapper(client),
    });

    await waitFor(() => expect(result.current.releaseCheckFailed).toBe(true));
    // 조회는 실패가 아니라 결과 값으로 끝남(재시도·Sentry 보고 없음)
    expect(result.current.isError).toBe(false);
    expect(result.current.data).toBeNull();
    expect(suspension.calls).toBe(1);
    // 세션 query 자체의 5xx 재시도 1회
    expect(session.calls).toBe(2);
  });

  it('제한 정보 조회의 5xx는 앱 기본 정책대로 한 번 다시 시도한다', async () => {
    const client = await retryingSuspendedClient();
    const suspension = countRequests('/api/members/me/suspension', () => fail(503, 'AUTH_018'));

    const { result } = renderHook(() => useMySuspension(), {
      wrapper: createQueryWrapper(client),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(suspension.calls).toBe(2);
  });
});
