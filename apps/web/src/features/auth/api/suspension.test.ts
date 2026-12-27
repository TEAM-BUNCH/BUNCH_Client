import { http } from 'msw';
import { describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { getMySuspension } from './suspension';

const respondWith = (data: unknown) =>
  server.use(http.get('/api/members/me/suspension', () => ok(data as never)));

describe('getMySuspension', () => {
  it('기간제 제한은 사유·시작·종료 일시를 돌려준다', async () => {
    respondWith({
      type: 'TEMPORARY',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: '2026-12-30T14:59:59Z',
    });

    await expect(getMySuspension()).resolves.toEqual({
      type: 'TEMPORARY',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: '2026-12-30T14:59:59Z',
    });
  });

  it('영구 제한은 종료 일시를 null로 돌려준다', async () => {
    respondWith({
      type: 'PERMANENT',
      reason: 'OTHER',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    });

    await expect(getMySuspension()).resolves.toEqual({
      type: 'PERMANENT',
      reason: 'OTHER',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: null,
    });
  });

  it('제한 중이 아니면(data null) null', async () => {
    respondWith(null);

    await expect(getMySuspension()).resolves.toBeNull();
  });

  it.each([
    ['기간제인데 종료 일시가 없음', { type: 'TEMPORARY', endsAt: null }],
    ['영구인데 종료 일시가 있음', { type: 'PERMANENT', endsAt: '2026-12-30T14:59:59Z' }],
    ['모르는 사유', { reason: 'UNKNOWN' }],
    ['모르는 유형', { type: 'UNKNOWN' }],
  ])('계약 위반(%s)은 ApiError로 던진다', async (_name, override) => {
    respondWith({
      type: 'TEMPORARY',
      reason: 'SPAM',
      startedAt: '2026-12-01T05:00:00Z',
      endsAt: '2026-12-30T14:59:59Z',
      ...override,
    });

    await expect(getMySuspension()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('제한 정보 조회 실패(503 AUTH_018)는 코드와 함께 던진다', async () => {
    server.use(http.get('/api/members/me/suspension', () => fail(503, 'AUTH_018')));

    await expect(getMySuspension()).rejects.toMatchObject({ status: 503, code: 'AUTH_018' });
  });
});
