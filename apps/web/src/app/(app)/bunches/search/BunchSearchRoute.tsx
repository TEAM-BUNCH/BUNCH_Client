'use client';

import { useQuery } from '@tanstack/react-query';
import type { FollowChange } from '@/shared/lib/followStatus';
import { CurrentBunchGate } from '@/features/bunch-home/components';
import { BUNCH_HOME_PATHS } from '@/features/bunch-home/constants/paths';
import { useFollowBunchMutation } from '@/features/bunch-home/queries/otherBunch';
import { BunchSearch } from '@/features/bunch-search/components';
import { FEED_PATHS } from '@/features/feed/constants/paths';
import { myProfileQueryOptions } from '@/shared/query/myProfile';

// 번치 검색에서 다른 기능 화면으로 가는 주소(기능끼리 직접 import하지 않고 route에서 조합)
const links = {
  feed: FEED_PATHS.home,
  bunchHome: BUNCH_HOME_PATHS.home,
  otherBunch: BUNCH_HOME_PATHS.otherBunch,
};

export function BunchSearchRoute({ initialQuery }: { initialQuery: string }) {
  // 팔로우는 번치 쪽 기능(지금 번치 명의, 실패 안내·번치 화면 갱신 포함)으로 보냄(멤버 프로필과 같은 조합)
  const { data: me } = useQuery(myProfileQueryOptions());
  const followBunch = useFollowBunchMutation(me === undefined ? undefined : (me.bunch?.id ?? null));
  const follow = (targetId: string, change: FollowChange) =>
    followBunch.mutateAsync({ targetId, change });
  return (
    <CurrentBunchGate outsideTabs>
      <BunchSearch initialQuery={initialQuery} links={links} follow={follow} />
    </CurrentBunchGate>
  );
}
