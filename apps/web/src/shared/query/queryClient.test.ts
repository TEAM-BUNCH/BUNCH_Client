import { ApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { describe, expect, it, vi } from 'vitest';
import { memberSuspension } from '../lib/memberSuspension';
import { createQueryClient } from './queryClient';

const captureRequestFailure = vi.hoisted(() => vi.fn());
vi.mock('../config/posthog', () => ({ captureRequestFailure }));
vi.mock('../lib/reportApiError', () => ({ reportApiError: vi.fn() }));
vi.mock('@app/design-system', () => ({ toast: vi.fn() }));

const retryOf = () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry;
  if (typeof retry !== 'function') throw new Error('retry 함수가 아님');
  return retry;
};

describe('createQueryClient', () => {
  it('끊긴 연결은 세 번, 5xx는 한 번만 재시도한다', () => {
    const retry = retryOf();
    const network = new ApiError({
      message: 'offline',
      category: 'network',
      cause: new TypeError('x'),
    });
    const server = new ApiError({ message: 'down', category: 'server', status: 503 });

    expect(retry(2, network)).toBe(true);
    expect(retry(3, network)).toBe(false);
    expect(retry(0, server)).toBe(true);
    expect(retry(1, server)).toBe(false);
  });

  it('4xx와 알 수 없는 오류는 재시도하지 않는다', () => {
    const retry = retryOf();

    expect(retry(0, new ApiError({ message: 'bad', category: 'validation', status: 400 }))).toBe(
      false,
    );
    expect(retry(0, new ApiError({ message: 'auth', category: 'auth', status: 401 }))).toBe(false);
    expect(retry(0, new Error('boom'))).toBe(false);
  });

  it('mutation은 재시도하지 않는다', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
  });
});

describe('요청 실패 측정', () => {
  it('조회·mutation의 최종 실패를 종류·상태 코드·시도 횟수만으로 센다', async () => {
    const client = createQueryClient();
    client.setDefaultOptions({ queries: { retry: false } });
    const server = new ApiError({ message: 'down', category: 'server', status: 503 });

    await client
      .fetchQuery({ queryKey: ['failing'], queryFn: () => Promise.reject(server) })
      .catch(() => undefined);
    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () =>
          Promise.reject(
            new ApiError({ message: 'offline', category: 'network', cause: new TypeError('x') }),
          ),
      })
      .execute(undefined)
      .catch(() => undefined);

    expect(captureRequestFailure).toHaveBeenNthCalledWith(1, {
      operation: 'query',
      kind: 'server',
      status: 503,
      failure_count: 1,
      background: false,
    });
    expect(captureRequestFailure).toHaveBeenNthCalledWith(2, {
      operation: 'mutation',
      kind: 'connection',
      status: null,
    });
  });
});

describe('createQueryClient mutation 실패 토스트', () => {
  const runFailingMutation = async (error: ApiError) => {
    vi.mocked(toast).mockClear();
    const client = createQueryClient();
    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () => Promise.reject(error),
        meta: { errorMessage: '실패했어요' },
      })
      .execute(undefined)
      .catch(() => undefined);
  };

  it('mutation 실패는 meta.errorMessage 토스트를 띄운다', async () => {
    await runFailingMutation(
      new ApiError({ message: 'x', category: 'server', status: 500, code: 'COMMON_500' }),
    );
    expect(toast).toHaveBeenCalledWith('실패했어요');
  });

  const suspendedError = () =>
    new ApiError({ message: 'x', category: 'forbidden', status: 403, code: 'USER_008' });

  it('이용 제한 거절(403 USER_008)은 안내 창을 띄울 수 있으면 토스트 없이 안내만 맡긴다', async () => {
    memberSuspension.setNoticeEnabled(true);
    await runFailingMutation(suspendedError());
    expect(toast).not.toHaveBeenCalled();
  });

  it('이미 이용 제한 화면들이라 안내를 띄우지 않으면 공통 실패 토스트로 알린다', async () => {
    memberSuspension.setNoticeEnabled(false);
    await runFailingMutation(suspendedError());
    expect(toast).toHaveBeenCalledWith('실패했어요');
  });
});
