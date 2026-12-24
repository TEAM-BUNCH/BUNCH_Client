// 화면이 받는 번치 검색 모델. 서버 응답은 model/의 변환 함수만 거쳐 이 모양이 됨(계약이 바뀌면 변환·가짜 서버만 고침)

/** 지금 번치 기준 팔로우 상태 */
export type SearchFollowStatus = 'none' | 'requested' | 'following';

type SearchBunchBase = {
  id: string;
  name: string;
  imageSrc: string;
  isPrivate: boolean;
};

/** 최근 검색 한 줄 */
export type RecentSearchBunch = SearchBunchBase & { introduction: string };

/** 검색 결과 한 줄. `isCurrent`면 지금 번치(버튼 없이 번치 메인으로) */
export type SearchResultBunch = SearchBunchBase & {
  introduction: string;
  followStatus: SearchFollowStatus;
  followId: string | undefined;
  isCurrent: boolean;
};

/** 추천 번치 한 줄. `reason`은 보여 줄 추천 이유 문장 */
export type RecommendedBunch = SearchBunchBase & {
  reason: string;
  followStatus: SearchFollowStatus;
  followId: string | undefined;
};

export type SearchResultPage = { items: SearchResultBunch[]; hasNext: boolean };
