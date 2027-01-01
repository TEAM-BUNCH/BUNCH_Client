import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { type SearchFollowChange, useSaveSearchFollow } from './bunchSearch';
import { bunchSearchKeys } from './keys';

const row = (id: number, name: string, followId: number | null) => ({
  bunch: { id, name, characterType: 'BLUE', visibility: 'PUBLIC' },
  introduction: '',
  followState: 'FOLLOWING',
  followId,
  current: false,
});
const pageOf = () => ({
  pageParams: [0],
  pages: [
    {
      items: [row(3, '캠핑러버', 9), row(7, '산책클럽', 4)],
      page: 0,
      size: 20,
      totalElements: 2,
      hasNext: false,
    },
  ],
});
type Results = ReturnType<typeof pageOf>;

const resultsKey = bunchSearchKeys.results('1', '캠핑');
const otherViewerKey = bunchSearchKeys.results('2', '캠핑');

const setup = (changes: SearchFollowChange[]) => {
  const client = createTestQueryClient();
  client.setQueryData(resultsKey, pageOf());
  client.setQueryData(otherViewerKey, pageOf());
  const ref = { current: new Map(changes.map((change) => [change.bunchId, change])) };
  const { result, unmount } = renderHook(() => useSaveSearchFollow(ref), {
    wrapper: createQueryWrapper(client),
  });
  const rows = (key = resultsKey) => client.getQueryData<Results>(key)?.pages[0]?.items;
  const leave = () => act(async () => (unmount(), await Promise.resolve()));
  return { client, rows, leave, save: result.current };
};

describe('useSaveSearchFollow', () => {
  it('떠날 때 그 명의의 결과에서 바꾼 번치만 쓰고 오래됨으로 표시한다', async () => {
    const { client, rows, leave } = setup([{ viewerId: '1', bunchId: '3', followState: 'NONE' }]);
    expect(rows()?.[0]).toMatchObject({ followState: 'FOLLOWING' });
    await leave();
    // 취소면 관계 ID도 지움
    expect(rows()?.[0]).toMatchObject({ followState: 'NONE', followId: null });
    expect(rows()?.[1]).toMatchObject({ followState: 'FOLLOWING', followId: 4 });
    expect(client.getQueryState(resultsKey)?.isInvalidated).toBe(true);
    // 다른 명의의 결과는 그대로
    expect(rows(otherViewerKey)?.[0]).toMatchObject({ followState: 'FOLLOWING' });
    expect(client.getQueryState(otherViewerKey)?.isInvalidated).toBe(false);
  });

  it('떠난 뒤 끝난 요청은 돌려준 함수로 확정값을 쓰고, 바꾼 번치의 관계 ID는 비운다', () => {
    const { client, rows, save } = setup([]);
    save({ viewerId: '1', bunchId: '3', followState: 'REQUESTED' });
    expect(rows()?.[0]).toMatchObject({ followState: 'REQUESTED', followId: null });
    expect(client.getQueryState(resultsKey)?.isInvalidated).toBe(true);
  });

  it('바꾼 것이 없으면 캐시를 건드리지 않는다', async () => {
    const { client, leave } = setup([]);
    await leave();
    expect(client.getQueryState(resultsKey)?.isInvalidated).toBe(false);
  });
});
