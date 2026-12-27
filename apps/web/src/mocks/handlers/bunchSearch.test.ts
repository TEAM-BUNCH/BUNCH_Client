import { describe, expect, it } from 'vitest';
import { mockDb } from '../db';
import { MOCK_BUNCH_ID, MOCK_EXTERNAL_BUNCH_IDS, MOCK_MEMBER_IDS } from '../db/seed';
// handler 변경 때 PR CI(`--changed`)가 이 테스트를 고르게 서버를 import
import '@/mocks/server';

type Envelope<T> = { data: T; error: { code: string } | null };
type SearchItem = {
  bunch: { id: number; name: string };
  followState: string;
  followId: number | null;
  current: boolean;
};

const call = async <T>(path: string, method = 'GET') => {
  const response = await fetch(path, { method });
  const body = (await response.json()) as Envelope<T>;
  return { status: response.status, data: body.data, code: body.error?.code };
};

const search = (query: string, page = 0, size = 20) =>
  call<{ items: SearchItem[]; hasNext: boolean }>(
    `/api/bunches/search?query=${encodeURIComponent(query)}&page=${page}&size=${size}`,
  );

const recentIds = async () =>
  (
    await call<{ items: { bunch: { id: number } }[] }>('/api/bunches/recent-searches')
  ).data.items.map((item) => item.bunch.id);

describe('가짜 서버 번치 검색', () => {
  it('같은 이름 → 시작 → 포함 순이고 대소문자·앞뒤 공백을 무시한다', async () => {
    // 「산책」: 산책클럽(시작)·책방산책(포함), 주말산책(11)은 여행쥬아가 차단해 빠짐
    const { status, data } = await search('  산책 ');
    expect(status).toBe(200);
    expect(data.items.map((item) => item.bunch.name)).toEqual(['산책클럽', '책방산책']);
  });

  it('팔로우 상태는 지금 번치 기준이고 지금 번치는 current다', async () => {
    const { data } = await search('여행');
    expect(data.items[0]).toMatchObject({ bunch: { id: MOCK_BUNCH_ID }, current: true });
    const camping = (await search('캠핑')).data.items[0];
    expect(camping).toMatchObject({ followState: 'NONE', followId: null, current: false });
    const walk = (await search('산책클럽')).data.items[0];
    expect(walk).toMatchObject({ followState: 'FOLLOWING' });
    expect(walk?.followId).toEqual(expect.any(Number));
  });

  it('코드포인트 12자를 넘거나 공백뿐이면 400이다', async () => {
    expect(await search('   ')).toMatchObject({ status: 400 });
    expect(await search('가'.repeat(13))).toMatchObject({ status: 400 });
    // 이모지는 코드포인트 하나(UTF-16으로는 2)
    expect(await search('😀'.repeat(12))).toMatchObject({ status: 200 });
  });

  it('쪽 단위로 이어서 준다', async () => {
    const first = await search('클', 0, 1);
    expect(first.data.items).toHaveLength(1);
    expect(first.data.hasNext).toBe(true);
    const second = await search('클', 1, 1);
    expect(second.data.items[0]?.bunch.id).not.toBe(first.data.items[0]?.bunch.id);
  });
});

describe('가짜 서버 최근 검색', () => {
  it('최근에 누른 순으로 주고, 저장하면 맨 위로 온다', async () => {
    expect(await recentIds()).toEqual([
      MOCK_EXTERNAL_BUNCH_IDS.private,
      MOCK_EXTERNAL_BUNCH_IDS.public,
    ]);
    expect(
      await call(`/api/bunches/recent-searches/${MOCK_EXTERNAL_BUNCH_IDS.public}`, 'PUT'),
    ).toMatchObject({ status: 200 });
    expect(await recentIds()).toEqual([
      MOCK_EXTERNAL_BUNCH_IDS.public,
      MOCK_EXTERNAL_BUNCH_IDS.private,
    ]);
  });

  it('없는 번치 저장은 BUNCH_PROFILE_UNAVAILABLE(404)이다', async () => {
    expect(await call('/api/bunches/recent-searches/99999', 'PUT')).toMatchObject({
      status: 404,
      code: 'BUNCH_009',
    });
  });

  it('지금 번치 자신은 저장하지 않고 성공한다', async () => {
    expect(await call(`/api/bunches/recent-searches/${MOCK_BUNCH_ID}`, 'PUT')).toMatchObject({
      status: 200,
    });
    expect(await recentIds()).not.toContain(MOCK_BUNCH_ID);
  });

  it('소속 번치가 없으면 목록은 비고 저장·삭제는 CURRENT_BUNCH_REQUIRED(409)다', async () => {
    mockDb.update((state) => ({
      ...state,
      memberships: state.memberships.filter((item) => item.memberId !== MOCK_MEMBER_IDS.me),
    }));
    expect(await recentIds()).toEqual([]);
    const required = { status: 409, code: 'BUNCH_010' };
    expect(
      await call(`/api/bunches/recent-searches/${MOCK_EXTERNAL_BUNCH_IDS.public}`, 'PUT'),
    ).toMatchObject(required);
    expect(
      await call(`/api/bunches/recent-searches/${MOCK_EXTERNAL_BUNCH_IDS.public}`, 'DELETE'),
    ).toMatchObject(required);
    expect(await call('/api/bunches/recent-searches', 'DELETE')).toMatchObject(required);
  });

  it('한 줄과 전체를 지운다', async () => {
    await call(`/api/bunches/recent-searches/${MOCK_EXTERNAL_BUNCH_IDS.private}`, 'DELETE');
    expect(await recentIds()).toEqual([MOCK_EXTERNAL_BUNCH_IDS.public]);
    await call('/api/bunches/recent-searches', 'DELETE');
    expect(await recentIds()).toEqual([]);
  });

  it('지금 번치가 바뀌면 그 번치의 최근 검색만 준다', async () => {
    // 내 소속을 두 번째 번치만 남겨 지금 번치를 바꿈
    mockDb.update((state) => ({
      ...state,
      memberships: state.memberships.filter(
        (item) => item.memberId !== MOCK_MEMBER_IDS.me || item.bunchId !== MOCK_BUNCH_ID,
      ),
    }));
    expect(await recentIds()).toEqual([]);
  });
});

describe('가짜 서버 추천 번치', () => {
  it('팔로우하지 않은 공개 번치를 최대 3개, 이유와 함께 준다', async () => {
    const { data } = await call<{
      items: {
        bunch: { id: number };
        followState: string;
        reason: { type: string; count?: number };
      }[];
    }>('/api/bunches/recommendations');
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.length).toBeLessThanOrEqual(3);
    // 캠핑러버(3)는 여행쥬아가 팔로우한 산책클럽·주말등산이 팔로우함
    expect(data.items[0]).toMatchObject({
      bunch: { id: MOCK_EXTERNAL_BUNCH_IDS.public },
      followState: 'NONE',
      reason: { type: 'FOLLOWED_BY_MANY', count: 2 },
    });
    // 비공개 번치(책방산책)와 이미 팔로우한 번치는 빠짐
    expect(data.items.map((item) => item.bunch.id)).not.toContain(MOCK_EXTERNAL_BUNCH_IDS.private);
  });
});
