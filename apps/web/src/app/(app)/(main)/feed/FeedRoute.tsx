'use client';

import { CurrentBunchGate } from '@/features/bunch-home/components';
import { BUNCH_HOME_PATHS } from '@/features/bunch-home/constants/paths';
import { usePrefetchOtherBunchHome } from '@/features/bunch-home/queries/otherBunch';
import { BUNCH_SEARCH_PATHS } from '@/features/bunch-search/constants/paths';
import { Feed } from '@/features/feed/components';

// 피드에서 번치 검색·번치 홈 쪽 화면으로 가는 주소(기능끼리 직접 import하지 않고 route에서 조합)
const links = {
  search: BUNCH_SEARCH_PATHS.home,
  notifications: BUNCH_HOME_PATHS.notifications,
  bunchHome: BUNCH_HOME_PATHS.home,
  otherBunch: BUNCH_HOME_PATHS.otherBunch,
};

export function FeedRoute() {
  // 번들 상세가 쓰는 번치 이름(번치 홈 응답)을 미리 받음. 상세 route와 같은 query
  const prefetchBunch = usePrefetchOtherBunchHome();
  return (
    <CurrentBunchGate>
      <Feed links={links} prefetchBunch={prefetchBunch} />
    </CurrentBunchGate>
  );
}
