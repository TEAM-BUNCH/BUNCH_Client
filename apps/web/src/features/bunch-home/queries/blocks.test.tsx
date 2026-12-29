import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MOCK_BUNCH_ID, MOCK_EXTERNAL_BUNCH_IDS } from '@/mocks/db/seed';
// 가짜 서버 응답에 기대므로 직접 연결(PR의 `--changed`가 handler 변경 때 이 테스트를 고르게)
import '@/mocks/server';
import { sharedKeys } from '@/shared/query/keys';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { useBlockBunchMutation } from './blocks';

const viewer = String(MOCK_BUNCH_ID);
const target = String(MOCK_EXTERNAL_BUNCH_IDS.public);

describe('useBlockBunchMutation', () => {
  it('차단하면 그 명의의 번치 검색 결과만 오래됨으로 표시한다', async () => {
    const client = createTestQueryClient();
    const searchResultsKey = [...sharedKeys.bunchSearchResults(viewer), '캠핑'];
    const otherViewerKey = [...sharedKeys.bunchSearchResults('2'), '캠핑'];
    client.setQueryData(searchResultsKey, { pages: [], pageParams: [] });
    client.setQueryData(otherViewerKey, { pages: [], pageParams: [] });
    const { result } = renderHook(() => useBlockBunchMutation(viewer), {
      wrapper: createQueryWrapper(client),
    });

    await act(() => result.current.mutateAsync({ targetId: target }));

    expect(client.getQueryState(searchResultsKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(otherViewerKey)?.isInvalidated).toBe(false);
  });
});
