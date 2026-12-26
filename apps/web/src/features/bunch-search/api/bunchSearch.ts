import { z } from 'zod';
import { bffApi, requestData } from '@/shared/api/client/bffApi';
import { requireWireId } from '@/shared/api/client/ids';
import {
  recentSearchesSchema,
  recommendationsSchema,
  searchPageSchema,
} from '../model/bunchSearch';

// 데이터 없는 성공 응답은 data가 빠지거나 null
const unitSchema = z.null().optional();

// 검색 한 쪽 크기(서버 상한 50 안에서 한 화면 반 정도)
const SEARCH_PAGE_SIZE = 20;

const recentPath = (bunchId: string) =>
  `bunches/recent-searches/${requireWireId(bunchId, '번치 ID가 올바르지 않습니다.')}`;

/** 번치 이름 검색 한 쪽(0부터). `query`는 앞뒤 공백을 뺀 NFC 검색어(1~12자) */
export const searchBunches = (query: string, page: number, signal?: AbortSignal) =>
  requestData(
    bffApi.get('bunches/search', {
      searchParams: { query, page, size: SEARCH_PAGE_SIZE },
      signal: signal ?? null,
    }),
    searchPageSchema,
    'bunch search',
  );

/** 최근 검색(사용자 + 지금 번치) */
export const getRecentSearches = (signal?: AbortSignal) =>
  requestData(
    bffApi.get('bunches/recent-searches', { signal: signal ?? null }),
    recentSearchesSchema,
    'recent searches',
  );

/** 최근 검색에 넣음(결과 줄을 눌러 프로필로 갈 때, 이미 있으면 맨 위로) */
export const saveRecentSearch = async (bunchId: string) => {
  await requestData(bffApi.put(recentPath(bunchId)), unitSchema, 'save recent search');
};

/** 최근 검색 한 줄 삭제 */
export const deleteRecentSearch = async (bunchId: string) => {
  await requestData(bffApi.delete(recentPath(bunchId)), unitSchema, 'delete recent search');
};

/** 최근 검색 모두 지우기 */
export const clearRecentSearches = async () => {
  await requestData(bffApi.delete('bunches/recent-searches'), unitSchema, 'clear recent searches');
};

/** 추천 번치(최대 3개, 서버 순서) */
export const getRecommendedBunches = (signal?: AbortSignal) =>
  requestData(
    bffApi.get('bunches/recommendations', { signal: signal ?? null }),
    recommendationsSchema,
    'bunch recommendations',
  );
