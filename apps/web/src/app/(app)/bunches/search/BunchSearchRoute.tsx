'use client';

import { BUNCH_HOME_PATHS } from '@/features/bunch-home/constants/paths';
import { BunchSearch } from '@/features/bunch-search/components';
import { FEED_PATHS } from '@/features/feed/constants/paths';

// 번치 검색에서 다른 기능 화면으로 가는 주소(기능끼리 직접 import하지 않고 route에서 조합)
const links = {
  feed: FEED_PATHS.home,
  bunchHome: BUNCH_HOME_PATHS.home,
  otherBunch: BUNCH_HOME_PATHS.otherBunch,
};

export function BunchSearchRoute({ initialQuery }: { initialQuery: string }) {
  return <BunchSearch initialQuery={initialQuery} links={links} />;
}
