// 응답을 바꾸는 입력은 모두 key에 포함(docs/architecture/data-layer.md)
// 팔로우 상태·최근 검색·추천이 지금 번치(명의)에 따라 달라 명의를 key에 둠, 소속 번치가 없으면 null
export const bunchSearchKeys = {
  all: ['bunch-search'] as const,
  viewer: (viewerId: string | null) => [...bunchSearchKeys.all, viewerId] as const,
  // 검색 결과(쪽 단위). query는 앞뒤 공백을 뺀 NFC 검색어
  results: (viewerId: string | null, query: string) =>
    [...bunchSearchKeys.viewer(viewerId), 'results', query] as const,
  recent: (viewerId: string | null) => [...bunchSearchKeys.viewer(viewerId), 'recent'] as const,
  recommendations: (viewerId: string | null) =>
    [...bunchSearchKeys.viewer(viewerId), 'recommendations'] as const,
};
