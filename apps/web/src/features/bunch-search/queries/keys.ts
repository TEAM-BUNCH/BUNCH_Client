import { sharedKeys } from '@/shared/query/keys';

// 응답을 바꾸는 입력은 모두 key에 포함(docs/architecture/data-layer.md)
// 팔로우 상태·최근 검색·추천이 지금 번치(명의)에 따라 달라 명의를 key에 둠, 소속 번치가 없으면 null
export const bunchSearchKeys = {
  all: ['bunch-search'] as const,
  viewer: (viewerId: string | null) => [...bunchSearchKeys.all, viewerId] as const,
  // 이 명의의 모든 검색어 결과(팔로우 상태를 한꺼번에 바꿀 때). 다른 기능의 팔로우가 무효화하도록 shared에 둔 key
  allResults: (viewerId: string | null) => sharedKeys.bunchSearchResults(viewerId),
  // 검색 결과(쪽 단위). query는 앞뒤 공백을 뺀 NFC 검색어
  results: (viewerId: string | null, query: string) =>
    [...bunchSearchKeys.allResults(viewerId), query] as const,
  recent: (viewerId: string | null) => [...bunchSearchKeys.viewer(viewerId), 'recent'] as const,
  recommendations: (viewerId: string | null) =>
    [...bunchSearchKeys.viewer(viewerId), 'recommendations'] as const,
};
