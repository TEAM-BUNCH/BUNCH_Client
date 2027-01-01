import { FollowListItem } from '@app/design-system/web';
import type { RecommendedBunch } from '../lib/types';
import { BUNCH_SEARCH_MESSAGES as text } from '../constants/messages';
import { type FollowControls, SearchFollowButton } from './SearchFollowButton';

type RecommendedBunchListProps = {
  /** 「추천 번치」(검색어 없음) 또는 「이런 번치는 어때요?」(결과 없음) */
  title: string;
  bunches: readonly RecommendedBunch[];
  onOpenBunch: (_bunch: RecommendedBunch) => void;
  follow: FollowControls;
};

/** 추천 번치(6.4.3): 서버 순서 그대로 최대 3개, 추천 이유와 팔로우 버튼. 비었으면 부르는 쪽이 그리지 않음 */
export function RecommendedBunchList({
  title,
  bunches,
  onOpenBunch,
  follow,
}: RecommendedBunchListProps) {
  return (
    <section aria-labelledby="bunch-search-recommend" className="gap-s8 flex flex-col">
      <h2
        id="bunch-search-recommend"
        className="typography-body-2-medium text-text-primary px-padding-p8"
      >
        {title}
      </h2>
      <ul className="px-padding-p8 flex flex-col">
        {bunches.map((bunch) => (
          <li key={bunch.id}>
            <FollowListItem
              name={bunch.name}
              imageSrc={bunch.imageSrc}
              isPrivate={bunch.isPrivate}
              privateLabel={text.privateBunch}
              metaStyle="description"
              meta={bunch.reason || undefined}
              onProfileClick={() => onOpenBunch(bunch)}
              action={<SearchFollowButton bunch={bunch} follow={follow} />}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
