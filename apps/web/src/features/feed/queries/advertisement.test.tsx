import { act, renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { useAdKokMutation, useAdRecords } from './advertisement';
import { feedKeys } from './keys';

let requests: string[];
beforeEach(() => {
  requests = [];
  server.use(
    http.post('/api/feed/advertisements/:id/:kind', ({ params }) => {
      requests.push(`${String(params.kind)} ${String(params.id)}`);
      return params.id === '404' ? fail(404, 'RESOURCE_001') : ok(null);
    }),
  );
});

const setup = () =>
  renderHook(() => useAdRecords(), { wrapper: createQueryWrapper(createTestQueryClient()) }).result;

describe('useAdRecords', () => {
  it('노출은 같은 화면에서 광고마다 한 번만, 클릭은 누를 때마다 보낸다', async () => {
    const records = setup();
    records.current.seen('71');
    records.current.seen('71');
    records.current.seen('72');
    records.current.clicked('71');
    records.current.clicked('71');

    await waitFor(() => expect(requests).toHaveLength(4));
    expect([...requests].sort()).toEqual([
      'clicks 71',
      'clicks 71',
      'impressions 71',
      'impressions 72',
    ]);
  });

  it('실패해도 한 번만 보내고 다시 보내지 않는다', async () => {
    const records = setup();
    records.current.seen('404');
    await waitFor(() => expect(requests).toEqual(['impressions 404']));
    // 재시도 없이 그대로
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toEqual(['impressions 404']);
  });
});

describe('useAdKokMutation', () => {
  const ad = (kok: { pinned: boolean; pinId: number | null }) => ({
    id: 71,
    name: '플로디스튜디오',
    introduction: '도자기 원데이 클래스',
    photoUrl: '/ad.jpg',
    tags: [],
    place: { provider: 'kakao', externalId: 'ad-71', name: '플로디스튜디오' },
    canPin: true,
    ...kok,
  });

  it('실패하면 피드·상세 캐시를 각자 누르기 전 값으로 되돌린다(상세가 더 새 값이어도 콕 ID를 잃지 않음)', async () => {
    server.use(http.delete('/api/pinned-places/:pinId', () => fail(500, 'COMMON_500')));
    const client = createTestQueryClient();
    // 피드는 예전 값(콕 안 함), 상세는 진입 때 새로 받은 값(그사이 콕함)
    client.setQueryData(feedKeys.list('b'), {
      pages: [
        { items: [{ type: 'ADVERTISEMENT', advertisement: ad({ pinned: false, pinId: null }) }] },
      ],
      pageParams: [undefined],
    });
    client.setQueryData(feedKeys.spot('71', 'b'), ad({ pinned: true, pinId: 7 }));
    const { result } = renderHook(() => useAdKokMutation(), {
      wrapper: createQueryWrapper(client),
    });

    act(() => {
      result.current.mutate({ adId: '71', viewerId: 'b', pin: false, pinId: 7 });
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(feedKeys.spot('71', 'b'))).toMatchObject({ pinned: true, pinId: 7 });
    const feed = client.getQueryData<{ pages: { items: { advertisement: object }[] }[] }>(
      feedKeys.list('b'),
    );
    expect(feed?.pages[0]?.items[0]?.advertisement).toMatchObject({ pinned: false, pinId: null });
  });
});
