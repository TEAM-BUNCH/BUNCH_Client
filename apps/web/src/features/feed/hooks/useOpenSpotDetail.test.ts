import { act, renderHook } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import type { FeedAd } from '../lib/types';
import { clearSpotPreviews, getSpotPreview, spotHeroKey } from '../lib/spotPreview';
import { feedKeys } from '../queries/keys';
import { useOpenSpotDetail } from './useOpenSpotDetail';

const push = vi.fn();
const prefetch = vi.fn();
const toast = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, prefetch }) }));
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: (...args: unknown[]) => {
    toast(...args);
  },
}));

const ad: FeedAd = {
  id: '71',
  title: '플로디스튜디오',
  imageSrc: '/ad.jpg',
  photos: ['/ad.jpg'],
  picked: false,
  liked: false,
  likeCount: 0,
};

const setup = () => {
  const client = createTestQueryClient();
  client.setQueryData(sharedKeys.me(), { memberId: 'me', bunch: { id: 'b', name: '여행가조' } });
  const { result } = renderHook(() => useOpenSpotDetail(), { wrapper: createQueryWrapper(client) });
  return { result, client };
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  push.mockClear();
  prefetch.mockClear();
  toast.mockClear();
  clearSpotPreviews();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useOpenSpotDetail', () => {
  it('누르면 누른 자리의 hero 키와 카드 데이터를 남기고 상세로 이동하며, 0.4초 안의 둘째 탭은 무시한다', () => {
    server.use(http.get('/api/feed/advertisements/:id', () => ok(null)));
    const { result } = setup();
    const slotKey = spotHeroKey('ad-71-0-12');

    let first = false;
    let second = true;
    act(() => {
      first = result.current.open(ad, slotKey);
      second = result.current.open(ad, slotKey);
    });

    expect([first, second]).toEqual([true, false]);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/bunch-spots/71');
    expect(getSpotPreview('71', 'b')).toEqual({ ad, heroKey: slotKey, viewerId: 'b' });
    // 다른 명의(번치를 바꾼 뒤)에는 카드 데이터를 주지 않음(콕 여부가 명의마다 다름)
    expect(getSpotPreview('71', 'other')).toBeUndefined();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    act(() => {
      expect(result.current.open(ad, slotKey)).toBe(true);
    });
  });

  it('미리 받은 결과가 이미 「볼 수 없음」이면 이동하지 않고 안내하며, 다시 누르면 새로 확인한다', async () => {
    server.use(http.get('/api/feed/advertisements/:id', () => fail(404, 'RESOURCE_001')));
    const { result, client } = setup();

    act(() => result.current.prefetch(ad));
    await vi.waitFor(() => expect(prefetch).toHaveBeenCalled());
    // 미리 받기 실패가 상세 query 상태에 남을 때까지(이 상태로 이동을 막음)
    await vi.waitFor(() =>
      expect(client.getQueryState(feedKeys.spot('71', 'b'))?.status).toBe('error'),
    );

    let opened = true;
    act(() => {
      opened = result.current.open(ad, spotHeroKey('slot'));
    });
    expect(opened).toBe(false);
    expect(push).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('삭제되었거나 볼 수 없는 내용이에요');

    // 실패 결과를 지워, 연타 간격이 지난 뒤 다시 누르면 이동(상세가 다시 확인)
    act(() => {
      vi.advanceTimersByTime(400);
    });
    act(() => {
      expect(result.current.open(ad, spotHeroKey('slot'))).toBe(true);
    });
    expect(push).toHaveBeenCalledWith('/bunch-spots/71');
  });
});
