import { describe, expect, it } from 'vitest';
import { mockDb } from '../db';
import { MOCK_BUNCH_ID, MOCK_SECOND_BUNCH_ID } from '../db/seed';
// handler 변경 때 PR CI(`--changed`)가 이 테스트를 고르게 서버를 import
import '@/mocks/server';

type Body<T> = { data: T; error: { code: string } | null };
type Ad = { id: number; pinned: boolean; pinId: number | null; canPin: boolean };

const call = async <T>(method: string, path: string) => {
  const response = await fetch(`/api${path}`, { method });
  const body = (await response.json()) as Body<T>;
  return { status: response.status, data: body.data, code: body.error?.code };
};

const feedAds = async () => {
  const feed = await call<{ items: { type: string; advertisement?: Ad }[] }>(
    'GET',
    '/feed?size=50',
  );
  return feed.data.items.flatMap((item) => (item.advertisement ? [item.advertisement] : []));
};

describe('가짜 서버 피드 광고', () => {
  it('콕하면 광고와 피드가 콕한 상태가 되고, 다시 콕해도 하나이며, 콕 취소로 빠진다', async () => {
    const kokCount = mockDb.get().koks.length;
    const pinned = await call<{ id: number }>('PUT', '/feed/advertisements/71/pin');
    expect(pinned.status).toBe(200);
    expect((await call<{ id: number }>('PUT', '/feed/advertisements/71/pin')).data.id).toBe(
      pinned.data.id,
    );
    expect(mockDb.get().koks).toHaveLength(kokCount + 1);
    expect((await call<Ad>('GET', '/feed/advertisements/71')).data).toMatchObject({
      pinned: true,
      pinId: pinned.data.id,
    });
    expect((await feedAds())[0]).toMatchObject({ pinned: true, pinId: pinned.data.id });

    expect((await call('DELETE', `/pinned-places/${pinned.data.id}`)).status).toBe(200);
    expect((await call<Ad>('GET', '/feed/advertisements/71')).data).toMatchObject({
      pinned: false,
      pinId: null,
    });
  });

  it('숨긴 광고는 피드에서 빠지고, 다시 숨겨도 성공한다', async () => {
    expect((await feedAds()).length).toBeGreaterThan(0);

    expect((await call('PUT', '/feed/advertisements/71/hide')).status).toBe(200);
    expect((await call('PUT', '/feed/advertisements/71/hide')).status).toBe(200);

    expect(await feedAds()).toEqual([]);
    expect(mockDb.get().hiddenAdIds).toEqual([71]);
    // 숨긴 광고는 상세도 볼 수 없음
    expect(await call('GET', '/feed/advertisements/71')).toMatchObject({
      status: 404,
      code: 'RESOURCE_001',
    });
  });

  it('상세 조회는 사진 목록(첫 장이 대표)·소개글·연결 링크를 준다', async () => {
    const { data } = await call<{
      photoUrl: string;
      photoUrls: string[];
      description: string;
      externalLink: string;
    }>('GET', '/feed/advertisements/71');
    expect(data.photoUrls.length).toBeGreaterThan(1);
    expect(data.photoUrls[0]).toBe(data.photoUrl);
    expect(data.description).toContain('\n');
    expect(data.externalLink.startsWith('https://')).toBe(true);
  });

  it('없는 광고는 404, 소속 번치가 없으면 콕할 수 없다', async () => {
    expect(await call('PUT', '/feed/advertisements/1/pin')).toMatchObject({
      status: 404,
      code: 'RESOURCE_001',
    });
    mockDb.update((state) => ({
      ...state,
      memberships: state.memberships.filter(
        (item) => item.bunchId !== MOCK_BUNCH_ID && item.bunchId !== MOCK_SECOND_BUNCH_ID,
      ),
    }));
    expect((await call<Ad>('GET', '/feed/advertisements/71')).data.canPin).toBe(false);
    expect(await call('PUT', '/feed/advertisements/71/pin')).toMatchObject({
      status: 409,
      code: 'BUNCH_010',
    });
  });

  describe('좋아요', () => {
    type Like = { likedByCurrentBunch: boolean; likeCount: number };

    it('지금 번치 명의로 한 번만 반영하고(반복해도 같음), 취소하면 빠지며 피드·상세가 같은 값이다', async () => {
      const start = (await call<Like>('GET', '/feed/advertisements/71')).data;
      expect(start).toMatchObject({ likedByCurrentBunch: false, likeCount: 2 });

      const liked = await call<Like & { advertisementId: number; currentBunchId: number }>(
        'PUT',
        '/feed/advertisements/71/like',
      );
      expect(liked.data).toMatchObject({
        advertisementId: 71,
        currentBunchId: MOCK_BUNCH_ID,
        likedByCurrentBunch: true,
        likeCount: 3,
      });
      expect((await call<Like>('PUT', '/feed/advertisements/71/like')).data.likeCount).toBe(3);
      expect((await call<Like>('GET', '/feed/advertisements/71')).data).toMatchObject({
        likedByCurrentBunch: true,
        likeCount: 3,
      });
      expect((await feedAds())[0]).toMatchObject({ likedByCurrentBunch: true, likeCount: 3 });

      expect((await call<Like>('DELETE', '/feed/advertisements/71/like')).data).toMatchObject({
        likedByCurrentBunch: false,
        likeCount: 2,
      });
      expect((await call<Like>('DELETE', '/feed/advertisements/71/like')).data.likeCount).toBe(2);
    });

    it('없거나 숨긴 광고는 404, 소속 번치가 없으면 409', async () => {
      expect(await call('PUT', '/feed/advertisements/1/like')).toMatchObject({
        status: 404,
        code: 'RESOURCE_001',
      });
      await call('PUT', '/feed/advertisements/71/hide');
      expect(await call('PUT', '/feed/advertisements/71/like')).toMatchObject({ status: 404 });
      mockDb.update((state) => ({
        ...state,
        hiddenAdIds: [],
        memberships: state.memberships.filter(
          (item) => item.bunchId !== MOCK_BUNCH_ID && item.bunchId !== MOCK_SECOND_BUNCH_ID,
        ),
      }));
      // 소속 번치가 없어도 수는 보임
      expect((await call<Like>('GET', '/feed/advertisements/71')).data).toMatchObject({
        likedByCurrentBunch: false,
        likeCount: 2,
      });
      expect(await call('DELETE', '/feed/advertisements/71/like')).toMatchObject({
        status: 409,
        code: 'BUNCH_010',
      });
    });
  });
});
