import { APP_PATHS } from '@/shared/constants/paths';

export const BUNCH_SEARCH_PATHS = {
  /** 번치 검색(전환 등록 이름도 이 경로) */
  home: APP_PATHS.bunchSearch,
  /** 검색어가 있는 번치 검색(새로고침·공유가 지금 검색어를 가리키게) */
  withQuery: (query: string) =>
    query ? `${APP_PATHS.bunchSearch}?q=${encodeURIComponent(query)}` : APP_PATHS.bunchSearch,
} as const;
